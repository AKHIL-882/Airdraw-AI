import { lazy, Suspense, useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { unlockAudio } from '../audio/engine'
import { updateSettings, useSettings } from '../settings'
import { clampScale, placementFor, type Placement, type XRControls } from '../components/placement'
import { CATALOG } from '../objects/catalog'
import { EFFECT_NAMES, GESTURE_BY_ID, GESTURES, type EffectId } from './catalog'
import { loadCustom, saveCustom, type CustomGesture } from './custom'
import { Effects, PORTAL_SCENES, TOUCH_STYLES, type EffectSettings, type TouchStyle } from './effects'
import { GestureEngine, type EngineFrame } from './engine'
import { dist2, mid, type Hand, type Vec } from './features'
import Studio from './Studio'
import { useMagicTracking } from './useMagicTracking'

const Stage = lazy(() => import('../components/Stage'))
const Heart3D = lazy(() => import('./Heart3D'))

const SKELETON = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]]
const SETTINGS_KEY = 'airdraw.magic.v1'

interface Settings extends EffectSettings {
  sensitivity: number
  volume: number
  disabled: string[]
  skeleton: boolean
}

const DEFAULTS: Settings = {
  intensity: 1, sensitivity: 0.5, volume: 0.6, touch: 'sparkles', portal: 'space', message: "BOOOOOOM! LET'S CELEBRATE!", disabled: [], skeleton: true,
}

function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') }
  } catch {
    return DEFAULTS
  }
}

interface Grab {
  one: Vec | null
  two: { gap: number; angle: number } | null
}

interface Props {
  videoRef: RefObject<HTMLVideoElement | null>
  cameraReady: boolean
  mirrored: boolean
  onStartCamera: () => void
}

const EMPTY_FRAME: EngineFrame = { features: [], current: null, held: null, triggered: [] }

export default function MagicView({ videoRef, cameraReady, mirrored, onStartCamera }: Props) {
  const app = useSettings()
  const [settings, setSettings] = useState(loadSettings)
  const [custom, setCustom] = useState<CustomGesture[]>(loadCustom)
  const [panel, setPanel] = useState(() => window.innerWidth >= 900)
  const [studio, setStudio] = useState(false)
  const [object, setObject] = useState('')
  const [action, setAction] = useState('idle')
  const [placement, setPlacement] = useState<Placement>(() => placementFor(''))
  const [heart, setHeart] = useState(0)
  const [log, setLog] = useState<{ key: number; text: string; time: string }[]>([])
  const [view, setView] = useState({ name: '—', confidence: 0, effect: 'None', hands: '', banner: '', frozen: false, seen: null as { id: string; confidence: number } | null })

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const xrRef = useRef<XRControls>(null)
  const frameRef = useRef<EngineFrame>(EMPTY_FRAME)
  const handsRef = useRef<Hand[]>([])
  const grab = useRef<Grab>({ one: null, two: null })
  const [engine] = useState(() => new GestureEngine())
  const [effects] = useState(() => new Effects(settings))
  const latest = useRef({ settings, custom, object, studio })
  latest.current = { settings, custom, object, studio }

  useEffect(() => {
    effects.settings = settings
    // Volume is shared with the rest of the app.
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch {
      // Preferences are optional.
    }
  }, [settings, effects])

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings((s) => ({ ...s, [key]: value }))

  const addLog = useCallback((text: string) => {
    setLog((entries) => [{ key: performance.now(), text, time: new Date().toLocaleTimeString() }, ...entries].slice(0, 12))
  }, [])

  const transform = useCallback(() => {
    if (!latest.current.object) return
    const others = CATALOG.filter((o) => o.id !== latest.current.object)
    const next = others[Math.floor(Math.random() * others.length)]
    setObject(next.id)
    setAction('idle')
    setPlacement((p) => ({ ...p, rotation: placementFor(next.id).rotation }))
  }, [])

  const perform = useCallback(
    (effect: EffectId, at: { x: number; y: number }) => {
      effects.fire(effect, at)
      if (effect === 'transform') transform()
    },
    [effects, transform],
  )

  useEffect(() => {
    effects.onHeart3d = () => setHeart((n) => n + 1)
  }, [effects])

  useEffect(() => {
    if (!heart) return
    const timer = setTimeout(() => setHeart(0), 1400)
    return () => clearTimeout(timer)
  }, [heart])

  /** Pinching hands move, resize and rotate the 3D object. */
  const manipulate = (frame: EngineFrame) => {
    const state = grab.current
    const height = canvasRef.current?.clientHeight || 1
    const pinching = frame.features.filter((f) => dist2(f.hand.points[4], f.hand.points[8]) < f.size * 0.35)
    const at = pinching.map((f) => mid(f.hand.points[4], f.hand.points[8]))
    if (!latest.current.object || !pinching.length) {
      state.one = state.two = null
      return
    }
    if (at.length === 2) {
      const [a, b] = [...at].sort((p, q) => p.x - q.x)
      const gap = dist2(a, b)
      const angle = Math.atan2(b.y - a.y, b.x - a.x)
      const last = state.two
      if (last && gap > 1) {
        const ratio = gap / last.gap
        const turn = angle - last.angle
        setPlacement((p) => ({ ...p, scale: clampScale(p.scale * ratio), rotation: p.rotation - turn * 2 }))
      }
      state.two = { gap, angle }
      state.one = null
    } else {
      const last = state.one
      if (last) {
        const unit = 4.2 / height
        const dx = (at[0].x - last.x) * unit
        const dy = (at[0].y - last.y) * unit
        setPlacement((p) => ({ ...p, x: p.x + dx, y: p.y - dy }))
      }
      state.one = at[0]
      state.two = null
    }
  }

  const onHands = (hands: Hand[], time: number) => {
    const { settings: s, custom: own, studio: recording } = latest.current
    handsRef.current = hands
    const frame = engine.update(hands, time, {
      sensitivity: s.sensitivity,
      disabled: new Set(s.disabled),
      custom: own,
      screenHeight: canvasRef.current?.clientHeight || window.innerHeight,
    })
    frameRef.current = frame
    manipulate(frame)
    for (const match of frame.triggered) {
      const mine = match.id.startsWith('custom:') ? own.find((g) => `custom:${g.id}` === match.id) : undefined
      const def = GESTURE_BY_ID.get(match.id)
      const effect = mine?.effect ?? def?.effect
      if (!effect) continue
      addLog(`${def?.emoji ?? '⭐'} ${def?.name ?? mine!.name}`)
      // While recording in the studio, effects would only get in the way.
      if (!recording || mine) perform(effect, match.at)
    }
  }

  const tracking = useMagicTracking(videoRef, cameraReady, mirrored, onHands)

  // Effects render on their own loop, so they stay smooth even when tracking is slower.
  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    let raf = 0
    let last = performance.now()
    let published = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5)
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio)
        canvas.height = Math.round(height * ratio)
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const frame = frameRef.current
      effects.render(ctx, width, height, dt, frame)
      if (latest.current.settings.skeleton) drawSkeleton(ctx, frame)

      if (now - published < 120) return
      published = now
      const match = frame.current
      const mine = match?.id.startsWith('custom:') ? latest.current.custom.find((g) => `custom:${g.id}` === match.id) : undefined
      setView({
        name: match ? (mine?.name ?? GESTURE_BY_ID.get(match.id)?.name ?? '—') : '—',
        confidence: match?.confidence ?? 0,
        effect: effects.current.name,
        hands: frame.features.map((f) => f.hand.side).sort().join(' + '),
        banner: effects.banner?.text ?? '',
        frozen: effects.frozen,
        seen: mine ? { id: mine.id, confidence: match!.confidence } : null,
      })
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [effects])

  const preview = (effect: EffectId) => {
    unlockAudio()
    const canvas = canvasRef.current!
    perform(effect, { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 })
  }

  const slider = (label: string, value: number, min: number, max: number, set: (v: number) => void) => (
    <label className="block text-xs text-white/70">
      {label}
      <input type="range" className="w-full accent-cyan-400" min={min} max={max} step={0.05} value={value} onChange={(e) => set(Number(e.target.value))} />
    </label>
  )
  const select = 'w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1.5 text-sm text-white'
  const trackingText = !cameraReady
    ? 'Camera off'
    : tracking === 'loading'
      ? 'Loading gesture model…'
      : tracking === 'error'
        ? 'Gesture tracking unavailable on this device'
        : view.hands
          ? `Tracking: ${view.hands}`
          : 'Show your hands'

  return (
    <div ref={rootRef} className="absolute inset-0" onPointerDown={unlockAudio}>
      {object && (
        <Suspense fallback={null}>
          <Stage objectId={object} strokes={[]} action={action} placement={placement} onPlacement={setPlacement} onTap={() => setAction((a) => (a === 'idle' ? CATALOG.find((o) => o.id === object)!.tap : 'idle'))} studio={false} xrRef={xrRef} onXrChange={() => {}} />
        </Suspense>
      )}
      <canvas ref={canvasRef} aria-label="Magic effects" className="pointer-events-none absolute inset-0 h-full w-full" />
      {heart > 0 && (
        <Suspense fallback={null}>
          <Heart3D key={heart} />
        </Suspense>
      )}

      {view.banner && (
        <p className="rise pointer-events-none absolute inset-x-4 top-[28%] z-30 bg-gradient-to-r from-amber-300 via-pink-500 to-cyan-300 bg-clip-text text-center text-4xl font-black uppercase text-transparent drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] sm:text-6xl">
          {view.banner}
        </p>
      )}

      <div className="glass pointer-events-none absolute left-3 top-[var(--top,4rem)] rounded-2xl px-3 py-2 text-sm" role="status">
        <p className="text-xs text-white/60">
          <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${view.hands ? 'bg-emerald-400' : 'bg-white/30'}`} />
          {trackingText}
        </p>
        <p className="font-bold">
          {view.name} {view.confidence > 0 && <span className="text-cyan-300">{Math.round(view.confidence * 100)}%</span>}
        </p>
        <p className="text-xs text-white/60">
          Effect: {view.effect}
          {view.frozen && ' · ❄️ time frozen'}
        </p>
      </div>

      <div className="absolute bottom-3 left-3 flex flex-wrap gap-2">
        {!cameraReady && (
          <button className="btn btn-primary" onClick={onStartCamera}>
            📷 Start camera
          </button>
        )}
        <button className="btn glass" onClick={() => setPanel((v) => !v)}>
          🎛 {panel ? 'Hide controls' : 'Controls'}
        </button>
        <button className="btn glass" onClick={() => setStudio((v) => !v)}>
          ✨ Gesture Studio
        </button>
        <button
          className="btn glass"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen()
            else void document.documentElement.requestFullscreen?.().then(() => setPanel(false), () => {})
          }}
        >
          ⛶ Full screen
        </button>
        <button className="btn glass" onClick={() => effects.clear()}>
          Clear effects
        </button>
      </div>

      {studio && <Studio gestures={custom} hands={handsRef} seen={view.seen} cameraReady={cameraReady && tracking === 'ready'} onClose={() => setStudio(false)} onChange={(next) => {
        setCustom(next)
        saveCustom(next)
      }} />}

      {panel && (
        <aside className="glass rise absolute bottom-16 right-3 top-[var(--top,4rem)] flex w-72 max-w-[calc(100%-1.5rem)] flex-col gap-3 overflow-y-auto rounded-3xl p-4" aria-label="Gesture Magic controls">
          <h2 className="font-bold">🪄 Gesture Magic</h2>
          <div>
            <label className="block text-xs text-white/70">
              Volume
              <input type="range" className="w-full accent-cyan-400" min={0} max={1} step={0.05} value={app.volume} onChange={(e) => updateSettings({ volume: Number(e.target.value) })} />
            </label>
            {slider('Effect intensity', settings.intensity, 0.25, 2, (v) => update('intensity', v))}
            {slider('Gesture sensitivity', settings.sensitivity, 0, 1, (v) => update('sensitivity', v))}
          </div>
          <label className="text-xs text-white/70">
            Magic touch
            <select className={select} value={settings.touch} onChange={(e) => update('touch', e.target.value as TouchStyle)}>
              {Object.keys(TOUCH_STYLES).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-white/70">
            Portal view
            <select className={select} value={settings.portal} onChange={(e) => update('portal', e.target.value as Settings['portal'])}>
              {PORTAL_SCENES.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-white/70">
            3D object (pinch to grab, two pinches to resize and rotate)
            <select
              className={select}
              value={object}
              onChange={(e) => {
                setObject(e.target.value)
                setAction('idle')
                setPlacement(placementFor(e.target.value))
              }}
            >
              <option value="">none</option>
              {CATALOG.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.emoji} {o.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-white/70">
            Celebration message
            <input className={select} value={settings.message} maxLength={60} onChange={(e) => update('message', e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-xs text-white/70">
            <input type="checkbox" checked={settings.skeleton} onChange={(e) => update('skeleton', e.target.checked)} />
            Show hand skeleton
          </label>
          <button className="btn" onClick={() => preview('butterflies')}>
            🦋 Release butterflies
          </button>

          <div>
            <h3 className="text-xs uppercase tracking-widest text-cyan-300">Gestures</h3>
            <p className="mb-1 text-[11px] text-white/45">Tick to enable. ▶ previews the effect without a camera.</p>
            {GESTURES.map((g) => (
              <div key={g.id} className="flex items-center gap-2 py-0.5 text-sm" title={g.howTo}>
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!settings.disabled.includes(g.id)}
                    disabled={['pinch', 'apart', 'together', 'rotate'].includes(g.id)}
                    onChange={(e) => update('disabled', e.target.checked ? settings.disabled.filter((d) => d !== g.id) : [...settings.disabled, g.id])}
                  />
                  <span className="truncate">
                    {g.emoji} {g.name}
                  </span>
                </label>
                {!['grab', 'expand', 'shrink', 'rotate', 'beam'].includes(g.effect) && (
                  <button className="btn !px-2 !py-0.5" aria-label={`Preview ${g.name}`} title={EFFECT_NAMES[g.effect]} onClick={() => preview(g.effect)}>
                    ▶
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <h3 className="text-xs uppercase tracking-widest text-cyan-300">History</h3>
            {!log.length && <p className="text-xs text-white/50">Recognized gestures appear here.</p>}
            {log.map((e) => (
              <p key={e.key} className="flex justify-between text-xs">
                <span>{e.text}</span>
                <span className="text-white/40">{e.time}</span>
              </p>
            ))}
          </div>
        </aside>
      )}
    </div>
  )
}

function drawSkeleton(ctx: CanvasRenderingContext2D, frame: EngineFrame) {
  for (const { hand } of frame.features) {
    const color = hand.side === 'Left' ? '#ff4fa3' : '#20d5ff'
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.lineWidth = 2
    ctx.globalAlpha = 0.6
    for (const chain of SKELETON) {
      ctx.beginPath()
      chain.forEach((i, k) => ctx[k ? 'lineTo' : 'moveTo'](hand.points[i].x, hand.points[i].y))
      ctx.stroke()
    }
    for (const p of hand.points) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
}
