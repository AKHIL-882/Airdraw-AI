import { lazy, Suspense, useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { loopSound, playSound, setMuted, unlockAudio } from './audio/engine'
import { useCamera } from './camera/useCamera'
import { clampScale, initialPlacement, placementFor, type Placement, type XRControls } from './components/placement'
import ResultPanel from './components/ResultPanel'
import Gallery from './dashboard/Gallery'
import { MODULES, type ModuleId } from './dashboard/modules'
import Playground from './dashboard/Playground'
import Settings from './dashboard/Settings'
import { drawStroke } from './drawing/render'
import { drawingReducer, emptyDrawing, type Stroke } from './drawing/strokes'
import { useHandTracking, type HandFrame } from './hand/useHandTracking'
import { addHistory, clearHistory, loadHistory, type HistoryEntry } from './history/history'
import { resolveObject, type ObjectDef } from './objects/catalog'
import { recognizer, type Prediction } from './recognition'
import { smartRecognize } from './recognition/clipRecognizer'
import { refine } from './recognition/semantic'
import { analyzeShape, type ShapeAttributes } from './recognition/shape'
import { getSettings, updateSettings, useSettings } from './settings'

// Three.js is only needed once something comes to life.
const Stage = lazy(() => import('./components/Stage'))
const MagicView = lazy(() => import('./magic/MagicView'))
const FaceView = lazy(() => import('./face/FaceView'))
const NinjaView = lazy(() => import('./ninja/NinjaView'))
const ArenaView = lazy(() => import('./arena/ArenaView'))

const COLORS = ['#20d5ff', '#7c5cff', '#ff4fa3', '#ffd23f', '#4ade80', '#ffffff']
const SIZES = [4, 8, 14]
/** Holding an open palm this long finishes the drawing. */
const PALM_HOLD_MS = 1300

interface Life {
  object: ObjectDef
  label: string
  strokes: Stroke[]
}

export default function App() {
  const camera = useCamera()
  const [mode, setMode] = useState<ModuleId>('draw')
  const [drawing, dispatch] = useReducer(drawingReducer, emptyDrawing)
  const [color, setColor] = useState(COLORS[0])
  const [size, setSize] = useState(SIZES[1])
  const [modelState, setModelState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ predictions: Prediction[]; error: string; shape: ShapeAttributes; id: number } | null>(null)
  const [smartProgress, setSmartProgress] = useState<number | null>(null)
  const settings = useSettings()
  const recognition = useRef(0)
  const [life, setLife] = useState<Life | null>(null)
  const [action, setAction] = useState('idle')
  const [placement, setPlacement] = useState<Placement>(initialPlacement)
  const [studio, setStudio] = useState(false)
  const [muted, setMutedState] = useState(false)
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory)
  const [showHistory, setShowHistory] = useState(false)
  const [xrSupported, setXrSupported] = useState(false)
  const [inXr, setInXr] = useState(false)
  const [notice, setNotice] = useState('')
  const [palm, setPalm] = useState(0)

  const headerRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const xrRef = useRef<XRControls>(null)
  const live = useRef<Stroke | null>(null)
  const palmSince = useRef(0)
  const resumeCamera = useRef(false)
  const strokesRef = useRef<Stroke[]>([])
  strokesRef.current = drawing.strokes

  const cameraOn = camera.status === 'ready'
  const drawMode = mode === 'draw'
  const drawingMode = drawMode && !life && !result && !busy

  const redraw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ratio = window.devicePixelRatio || 1
    const width = Math.round(canvas.clientWidth * ratio)
    const height = Math.round(canvas.clientHeight * ratio)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)
    ctx.shadowBlur = 12
    for (const stroke of [...strokesRef.current, ...(live.current ? [live.current] : [])]) {
      ctx.shadowColor = stroke.color
      drawStroke(ctx, stroke)
    }
  }, [])

  useEffect(redraw, [drawing.strokes, life, drawMode, redraw])
  useEffect(() => {
    window.addEventListener('resize', redraw)
    return () => window.removeEventListener('resize', redraw)
  }, [redraw])

  const extend = useCallback(
    (x: number, y: number) => {
      const stroke = (live.current ??= { points: [], color, size })
      const last = stroke.points.at(-1)
      if (last && Math.hypot(x - last.x, y - last.y) < 2) return
      stroke.points.push({ x, y })
      redraw()
    },
    [color, size, redraw],
  )

  const penUp = useCallback(() => {
    const stroke = live.current
    if (!stroke) return
    live.current = null
    // A lone point from tracking is noise, not a stroke.
    if (stroke.points.length > 1) dispatch({ type: 'add', stroke })
    else redraw()
  }, [redraw])

  const loadModel = useCallback(() => {
    setModelState('loading')
    recognizer
      .load(setProgress)
      .then(() => setModelState('ready'))
      .catch((err) => {
        console.error('Sketch model failed to load', err)
        setModelState('error')
      })
  }, [])

  useEffect(() => {
    loadModel()
    navigator.xr?.isSessionSupported('immersive-ar').then(setXrSupported, () => {})
  }, [loadModel])

  /** Second opinion from the vision model, merged into the result that is already showing. */
  const askSmart = useCallback(async (strokes: Stroke[], base: Prediction[], shape: ShapeAttributes, id: number) => {
    setSmartProgress(0)
    try {
      const smart = await smartRecognize(strokes, (p) => recognition.current === id && setSmartProgress(p))
      setResult((r) => (r && r.id === id ? { ...r, predictions: refine(base, smart, shape), error: '' } : r))
    } catch (err) {
      console.error('Smart recognition failed', err)
      setResult((r) => (r && r.id === id ? { ...r, error: 'Smart AI could not load. Showing the fast model result.' } : r))
    } finally {
      if (recognition.current === id) setSmartProgress(null)
    }
  }, [])

  const baseResult = useRef<Prediction[]>([])

  const finish = useCallback(async () => {
    penUp()
    const strokes = strokesRef.current
    if (!strokes.length) return
    unlockAudio()
    setBusy(true)
    setSmartProgress(null)
    const id = ++recognition.current
    const shape = analyzeShape(strokes)
    let base: Prediction[] = []
    let error = ''
    try {
      base = await recognizer.recognize(strokes)
      setModelState('ready')
    } catch (err) {
      console.error('Recognition failed', err)
      setModelState('error')
      error = 'The recognition model is unavailable (are you offline on a first visit?). Type the name instead.'
    }
    baseResult.current = base
    setResult({ predictions: refine(base, [], shape), error, shape, id })
    setBusy(false)
    if (getSettings().smart) void askSmart(strokes, base, shape, id)
  }, [penUp, askSmart])

  const enableSmart = () => {
    updateSettings({ smart: true })
    if (result) void askSmart(strokesRef.current, baseResult.current, result.shape, result.id)
  }

  const onHand = useCallback(
    ({ tip, gesture }: HandFrame) => {
      const cursor = cursorRef.current
      if (cursor) {
        cursor.style.display = tip ? 'block' : 'none'
        if (tip) {
          cursor.style.transform = `translate(${tip.x}px, ${tip.y}px)`
          cursor.dataset.drawing = String(gesture === 'draw')
        }
      }
      if (tip && gesture === 'draw') extend(tip.x, tip.y)
      else penUp()

      if (gesture !== 'palm' || !strokesRef.current.length) {
        palmSince.current = 0
        setPalm(0)
        return
      }
      const now = performance.now()
      palmSince.current ||= now
      const held = (now - palmSince.current) / PALM_HOLD_MS
      setPalm(Math.min(held, 1))
      if (held >= 1) {
        palmSince.current = 0
        setPalm(0)
        void finish()
      }
    },
    [extend, penUp, finish],
  )

  const tracking = useHandTracking(camera.videoRef, cameraOn && drawingMode, camera.facing === 'user', onHand)

  const bringToLife = (label: string, strokes: Stroke[]) => {
    const object = resolveObject(label)
    setLife({ object, label, strokes })
    setAction(object.tap)
    setPlacement(placementFor(object.id))
    setResult(null)
    setShowHistory(false)
  }

  const confirm = (label: string, confidence: number | null) => {
    unlockAudio()
    const strokes = drawing.strokes
    setHistory(addHistory({ label, objectId: resolveObject(label).id, confidence, strokes }))
    bringToLife(label, strokes)
  }

  const current = life?.object.actions.find((a) => a.id === action)
  const sound = current?.sound

  useEffect(() => {
    if (!life || !sound || muted) return
    return loopSound(sound)
  }, [life, action, sound, muted])

  const tap = useCallback(() => {
    if (!life) return
    unlockAudio()
    const { object } = life
    setAction((a) => (a === object.tap ? object.actions[0].id : object.tap))
  }, [life])

  const playCurrent = () => {
    if (!life) return
    unlockAudio()
    const target = sound ?? life.object.actions.find((a) => a.id === life.object.tap)?.sound
    if (target) playSound(target)
  }

  const backToDrawing = () => {
    xrRef.current?.exit()
    setLife(null)
    dispatch({ type: 'reset' })
  }

  const reset = () => {
    live.current = null
    dispatch({ type: 'reset' })
    setResult(null)
    redraw()
  }

  const enterAr = async () => {
    setNotice('')
    resumeCamera.current = cameraOn
    // WebXR needs exclusive use of the camera.
    camera.stop()
    try {
      await xrRef.current!.enter(overlayRef.current!)
      setStudio(false)
    } catch (err) {
      console.error('Could not start AR', err)
      setNotice('AR could not start on this device. Camera view and 3D preview still work.')
      if (resumeCamera.current) void camera.start(camera.facing)
    }
  }

  const onXrChange = useCallback(
    (active: boolean) => {
      setInXr(active)
      if (!active && resumeCamera.current) void camera.start(camera.facing)
    },
    [camera.start, camera.facing],
  )

  const openModule = (next: ModuleId) => {
    backToDrawing()
    setResult(null)
    setShowHistory(false)
    setNotice('')
    setMode(next)
  }
  const cameraViews = { videoRef: camera.videoRef, cameraReady: cameraOn, mirrored: camera.facing === 'user', onStartCamera: () => void camera.start(camera.facing) }

  // The navigation wraps differently on every screen, so panels below it are placed from its real height.
  useEffect(() => {
    const header = headerRef.current!
    const observer = new ResizeObserver(() => document.documentElement.style.setProperty('--top', `${header.offsetHeight}px`))
    observer.observe(header)
    return () => observer.disconnect()
  }, [])

  const pointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    extend(e.clientX - box.left, e.clientY - box.top)
  }

  const status = !cameraOn
    ? 'Camera off · draw with mouse or touch'
    : tracking.status === 'loading'
      ? 'Loading hand tracking…'
      : tracking.status === 'error'
        ? 'Hand tracking unavailable · use mouse or touch'
        : tracking.handVisible
          ? 'Hand detected'
          : 'Show your hand'

  return (
    <main className="relative h-full w-full select-none">
      <video
        ref={camera.videoRef}
        className={`absolute inset-0 h-full w-full object-cover ${camera.facing === 'user' ? '-scale-x-100' : ''} ${cameraOn ? '' : 'invisible'}`}
        playsInline
        muted
      />
      {!cameraOn && <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,#1d1b52,#070814_60%)]" />}

      {!life && drawMode && (
        <canvas
          ref={canvasRef}
          aria-label="Drawing canvas"
          className="absolute inset-0 h-full w-full touch-none"
          onPointerDown={(e) => {
            if (!drawingMode) return
            e.currentTarget.setPointerCapture(e.pointerId)
            pointer(e)
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pointer(e)}
          onPointerUp={penUp}
          onPointerCancel={penUp}
        />
      )}
      <div
        ref={cursorRef}
        className="pointer-events-none absolute left-0 top-0 hidden"
        style={{ display: 'none' }}
      >
        <div className="-ml-3 -mt-3 h-6 w-6 rounded-full border-2 border-white shadow-[0_0_16px_#20d5ff]" style={{ background: color }} />
      </div>

      <Suspense fallback={<p className="absolute inset-0 grid place-items-center animate-pulse">Loading…</p>}>
        {mode === 'magic' && <MagicView {...cameraViews} />}
        {mode === 'face' && <FaceView {...cameraViews} />}
        {mode === 'ninja' && <NinjaView {...cameraViews} />}
        {mode === 'arena' && <ArenaView {...cameraViews} />}
      </Suspense>
      {mode === 'playground' && !life && <Playground onOpen={(o) => bringToLife(o.name, [])} />}
      {mode === 'gallery' && <Gallery onTry={openModule} />}
      {mode === 'settings' && <Settings onCleared={() => setHistory([])} />}

      <div ref={overlayRef} className="pointer-events-none absolute inset-0 flex flex-col">
        {life && (
          <Suspense fallback={<p className="m-auto animate-pulse">Bringing it to life…</p>}>
            <div className="pointer-events-auto absolute inset-0">
              <Stage
                objectId={life.object.id}
                strokes={life.strokes}
                action={action}
                placement={placement}
                onPlacement={setPlacement}
                onTap={tap}
                studio={studio || !cameraOn}
                xrRef={xrRef}
                onXrChange={onXrChange}
              />
            </div>
          </Suspense>
        )}

        <header ref={headerRef} className="relative flex flex-wrap items-center gap-2 p-3">
          <h1 className="glass pointer-events-auto rounded-2xl px-3 py-2 text-sm font-bold">
            ✨ AirDraw <span className="bg-gradient-to-r from-violet-400 to-cyan-300 bg-clip-text text-transparent">AI</span>
          </h1>
          {!life && drawMode && (
            <div className="glass rounded-2xl px-3 py-2 text-xs" role="status">
              <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${tracking.handVisible ? 'bg-emerald-400' : 'bg-white/30'}`} />
              {status}
              <span className="ml-2 text-white/50">
                AI: {modelState === 'ready' ? 'ready' : modelState === 'error' ? 'offline' : `loading ${progress ? `${Math.round(progress)}%` : '…'}`}
              </span>
              {modelState === 'error' && (
                <button className="pointer-events-auto ml-2 underline" onClick={loadModel}>
                  retry
                </button>
              )}
            </div>
          )}
          <div className="pointer-events-auto ml-auto flex gap-1.5">
            {cameraOn && (
              <button className="btn glass" title="Switch camera" onClick={() => camera.start(camera.facing === 'user' ? 'environment' : 'user')}>
                🔄
              </button>
            )}
            {cameraOn && (
              <button className="btn glass" title="Turn camera off" onClick={camera.stop}>
                📷
              </button>
            )}
            <button
              className="btn glass"
              title={muted ? 'Unmute' : 'Mute'}
              onClick={() => {
                setMuted(!muted)
                setMutedState(!muted)
              }}
            >
              {muted ? '🔇' : '🔊'}
            </button>
            {drawMode && (
              <button className="btn glass" title="History" onClick={() => setShowHistory((v) => !v)}>
                🕘
              </button>
            )}
          </div>
          <nav className="pointer-events-auto flex w-full gap-1.5 overflow-x-auto sm:flex-wrap" aria-label="Sections">
            {MODULES.map((m) => (
              <button
                key={m.id}
                title={m.about}
                aria-current={m.id === mode ? 'page' : undefined}
                className={`btn shrink-0 whitespace-nowrap ${m.id === mode ? 'btn-primary' : 'glass'}`}
                onClick={(e) => {
                  e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                  openModule(m.id)
                }}
              >
                {m.icon} {m.name}
              </button>
            ))}
          </nav>
        </header>


        {showHistory && (
          <aside className="glass rise pointer-events-auto relative z-10 mx-3 ml-auto max-h-[55%] w-64 overflow-y-auto rounded-2xl p-3">
            <div className="mb-2 flex items-center justify-between text-sm font-bold">
              History
              <button
                className="btn"
                disabled={!history.length}
                onClick={() => {
                  clearHistory()
                  setHistory([])
                }}
              >
                Clear
              </button>
            </div>
            {!history.length && <p className="text-xs text-white/60">Nothing yet. Saved only on this device.</p>}
            {history.map((h) => (
              <button key={h.id} className="btn mb-1 flex w-full justify-between capitalize" onClick={() => bringToLife(h.label, h.strokes)}>
                <span>
                  {resolveObject(h.label).emoji} {h.label}
                </span>
                <span className="font-normal opacity-50">{new Date(h.createdAt).toLocaleDateString()}</span>
              </button>
            ))}
          </aside>
        )}

        <div className="relative mt-auto flex flex-col items-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {(notice || camera.error) && <p className="glass rounded-xl px-3 py-2 text-xs text-amber-200">{notice || camera.error}</p>}

          {!cameraOn && drawMode && !life && !result && !drawing.strokes.length && (
            <div className="glass rise pointer-events-auto mb-2 max-w-sm rounded-3xl p-5 text-center">
              <h2 className="text-xl font-bold">Whatever you draw in the air, AI brings it to life</h2>
              <p className="mt-2 text-sm text-white/70">
                Raise your index finger to draw, curl it to stop, and hold an open palm to finish. Camera video is processed on your
                device and is never uploaded or recorded.
              </p>
              <button
                className="btn btn-primary mt-4 w-full"
                disabled={camera.status === 'starting'}
                onClick={() => {
                  unlockAudio()
                  void camera.start(camera.facing)
                }}
              >
                {camera.status === 'starting' ? 'Starting camera…' : camera.status === 'error' ? 'Retry camera' : '📷 Start camera'}
              </button>
              <p className="mt-2 text-xs text-white/50">No camera? Just draw with your mouse or finger.</p>
            </div>
          )}

          {busy && <p className="glass animate-pulse rounded-2xl px-4 py-3 text-sm">🧠 Recognizing your drawing…</p>}
          {palm > 0 && (
            <p className="glass rounded-2xl px-4 py-2 text-sm">✋ Hold to finish… {Math.round(palm * 100)}%</p>
          )}

          {result && (
            <ResultPanel
              // Remount when the vision model changes the ranking, so the new best guess is selected.
              key={result.predictions.map((p) => p.label).join()}
              shape={result.shape}
              smart={settings.smart}
              smartProgress={smartProgress}
              onSmart={enableSmart}
              predictions={result.predictions}
              error={result.error}
              labels={recognizer.labels}
              onConfirm={confirm}
              onCancel={() => setResult(null)}
            />
          )}

          {drawingMode && (
            <nav className="glass pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-3xl p-2.5">
              <div className="flex gap-1.5" role="group" aria-label="Color">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    aria-label={`Color ${c}`}
                    aria-pressed={c === color}
                    className={`h-7 w-7 cursor-pointer rounded-full ${c === color ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''}`}
                    style={{ background: c }}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
              <div className="flex gap-1" role="group" aria-label="Brush size">
                {SIZES.map((s) => (
                  <button key={s} aria-label={`Brush ${s}`} aria-pressed={s === size} className={`btn grid h-8 w-8 place-items-center !p-0 ${s === size ? 'ring-2 ring-cyan-300' : ''}`} onClick={() => setSize(s)}>
                    <span className="rounded-full bg-white" style={{ width: s, height: s }} />
                  </button>
                ))}
              </div>
              <button className="btn" disabled={!drawing.past.length} onClick={() => dispatch({ type: 'undo' })}>
                Undo
              </button>
              <button className="btn" disabled={!drawing.future.length} onClick={() => dispatch({ type: 'redo' })}>
                Redo
              </button>
              <button className="btn" disabled={!drawing.strokes.length} onClick={() => dispatch({ type: 'clear' })}>
                Clear
              </button>
              <button className="btn" disabled={!drawing.strokes.length && !drawing.past.length} onClick={reset}>
                Reset
              </button>
              <button className="btn btn-primary" disabled={!drawing.strokes.length} onClick={finish}>
                Finish Drawing
              </button>
            </nav>
          )}

          {life && (
            <nav className="glass rise pointer-events-auto flex max-w-xl flex-col gap-2 rounded-3xl p-3">
              <p className="text-center text-sm font-bold capitalize">
                {life.object.emoji} {life.label}
                <span className="ml-2 font-normal normal-case text-white/50">
                  {inXr ? 'Tap a surface to place it' : 'Tap to interact · drag to move · scroll or pinch to resize'}
                </span>
              </p>
              <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Animations">
                {life.object.actions.map((a) => (
                  <button
                    key={a.id}
                    aria-pressed={a.id === action}
                    className={`btn ${a.id === action ? 'btn-primary' : ''}`}
                    onClick={() => {
                      unlockAudio()
                      setAction(a.id)
                    }}
                  >
                    ▶ {a.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                <button className="btn" onClick={playCurrent}>
                  🔊 Play Sound
                </button>
                <button className="btn" title="Rotate left" onClick={() => setPlacement((p) => ({ ...p, rotation: p.rotation - Math.PI / 8 }))}>
                  ⟲
                </button>
                <button className="btn" title="Rotate right" onClick={() => setPlacement((p) => ({ ...p, rotation: p.rotation + Math.PI / 8 }))}>
                  ⟳
                </button>
                <button className="btn" title="Smaller" onClick={() => setPlacement((p) => ({ ...p, scale: clampScale(p.scale / 1.2) }))}>
                  −
                </button>
                <button className="btn" title="Bigger" onClick={() => setPlacement((p) => ({ ...p, scale: clampScale(p.scale * 1.2) }))}>
                  +
                </button>
                <button className="btn" onClick={() => setPlacement(placementFor(life.object.id))}>
                  Center
                </button>
                {!inXr && (
                  <button
                    className="btn"
                    onClick={() => {
                      if (studio || !cameraOn) {
                        setStudio(false)
                        if (!cameraOn) void camera.start(camera.facing)
                      } else setStudio(true)
                    }}
                  >
                    {studio || !cameraOn ? '📷 Camera view' : '🧊 3D preview'}
                  </button>
                )}
                {xrSupported && (
                  <button className="btn" onClick={inXr ? () => xrRef.current?.exit() : enterAr}>
                    {inXr ? 'Exit AR' : '🌍 Enter AR Mode'}
                  </button>
                )}
                <button className="btn btn-primary" onClick={backToDrawing}>
                  {mode === 'playground' ? '← All objects' : '✏️ Draw again'}
                </button>
              </div>
              {!xrSupported && (
                <p className="text-center text-[11px] text-white/40">
                  Surface-anchored AR needs a WebXR device (e.g. Chrome on an ARCore Android phone). Camera view works here.
                </p>
              )}
            </nav>
          )}
        </div>
      </div>
    </main>
  )
}
