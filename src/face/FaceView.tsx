import { useRef, useState, type RefObject } from 'react'
import { PARTY, ParticleSystem, pick, rand } from '../magic/particles'
import { quality } from '../shared/quality'
import { useCanvasLoop } from '../shared/useCanvasLoop'
import { EXPRESSIONS, ExpressionTracker, NEUTRAL, type ExpressionDef } from './expressions'
import { useFaceTracking, type Face } from './useFaceTracking'

interface Props {
  videoRef: RefObject<HTMLVideoElement | null>
  cameraReady: boolean
  mirrored: boolean
  onStartCamera: () => void
}

interface TrackedFace extends Face {
  active: string[]
}

const byId = new Map(EXPRESSIONS.map((e) => [e.id, e]))

export default function FaceView({ videoRef, cameraReady, mirrored, onStartCamera }: Props) {
  const [enabled, setEnabled] = useState(true)
  const [size, setSize] = useState(1)
  const [sensitivity, setSensitivity] = useState(0.5)
  const [showers, setShowers] = useState(true)
  const [shown, setShown] = useState<ExpressionDef[]>([])
  const [faceCount, setFaceCount] = useState(0)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const faces = useRef<TrackedFace[]>([])
  const trackers = useRef([new ExpressionTracker(), new ExpressionTracker()])
  const [particles] = useState(() => new ParticleSystem())

  const shower = (emoji: string, count = 36) => {
    const width = canvasRef.current?.clientWidth ?? 800
    for (let i = 0; i < count * quality(); i++) {
      particles.add({ kind: 'emoji', emoji, x: rand(0, width), y: rand(-220, -20), vy: rand(80, 240), gravity: 90, drag: 0.7, sway: 90, spin: rand(-1.5, 1.5), size: rand(24, 52) * size, color: pick(PARTY), max: 5 })
    }
  }

  const status = useFaceTracking(videoRef, cameraReady && enabled, mirrored, (found, time) => {
    faces.current = found.map((face, i) => {
      const result = trackers.current[i].update(face.shapes, time, sensitivity)
      if (showers) for (const id of result.started) shower(byId.get(id)!.emoji, 24)
      return { ...face, active: result.active }
    })
    trackers.current.slice(found.length).forEach((t) => t.reset())
    setFaceCount(found.length)
    const ids = new Set(faces.current.flatMap((f) => f.active))
    const next = EXPRESSIONS.filter((e) => ids.has(e.id))
    setShown(found.length && !next.length ? [NEUTRAL] : next)
  })

  useCanvasLoop(canvasRef, (ctx, width, height, dt) => {
    ctx.clearRect(0, 0, width, height)
    const now = performance.now() / 1000
    for (const face of faces.current) {
      const emojiSize = Math.max(36, face.width * 0.45) * size
      face.active.forEach((id, i) => {
        const x = face.top.x + (i - (face.active.length - 1) / 2) * emojiSize * 1.05
        const y = face.top.y - emojiSize * 0.75 + Math.sin(now * 4 + i) * emojiSize * 0.1
        ctx.font = `${emojiSize}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#fff'
        ctx.fillText(byId.get(id)!.emoji, x, y)
        // Small copies drift up from the head while the expression lasts.
        if (Math.random() < dt * 4 * quality()) {
          particles.add({ kind: 'emoji', emoji: byId.get(id)!.emoji, x: x + rand(-30, 30), y, vx: rand(-60, 60), vy: rand(-140, -60), gravity: -15, sway: 60, size: emojiSize * rand(0.25, 0.45), max: rand(1.5, 2.5) })
        }
      })
    }
    particles.step(dt, width, height, [], 0)
    particles.draw(ctx)
  })

  const slider = (label: string, value: number, min: number, max: number, set: (v: number) => void) => (
    <label className="block text-xs text-white/70">
      {label}
      <input type="range" className="w-full accent-cyan-400" min={min} max={max} step={0.05} value={value} onChange={(e) => set(Number(e.target.value))} />
    </label>
  )
  const message = !enabled
    ? 'Facial recognition is off'
    : !cameraReady
      ? 'Camera off'
      : status === 'loading'
        ? 'Loading face model…'
        : status === 'error'
          ? 'Face tracking unavailable on this device'
          : faceCount
            ? `${faceCount} face${faceCount > 1 ? 's' : ''} tracked`
            : 'Look at the camera'

  return (
    <div className="absolute inset-0">
      <canvas ref={canvasRef} aria-label="Face emoji overlay" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="glass pointer-events-none absolute left-3 top-[var(--top,4rem)] rounded-2xl px-3 py-2 text-sm" role="status">
        <p className="text-xs text-white/60">{message}</p>
        <p className="font-bold">{shown.length ? shown.map((e) => `${e.emoji} ${e.name}`).join(' · ') : '—'}</p>
      </div>
      <aside className="glass rise absolute inset-x-3 bottom-3 mx-auto max-h-[45%] max-w-lg overflow-y-auto rounded-3xl p-4" aria-label="Face Emoji Studio controls">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-bold">😊 Face Emoji Studio</h2>
          {!cameraReady && (
            <button className="btn btn-primary" onClick={onStartCamera}>
              📷 Start camera
            </button>
          )}
          <button className="btn" aria-pressed={enabled} onClick={() => setEnabled((v) => !v)}>
            {enabled ? 'Disable face recognition' : 'Enable face recognition'}
          </button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {slider('Emoji size', size, 0.4, 2.2, setSize)}
          {slider('Expression sensitivity', sensitivity, 0, 1, setSensitivity)}
        </div>
        <label className="mt-1 flex items-center gap-2 text-xs text-white/70">
          <input type="checkbox" checked={showers} onChange={(e) => setShowers(e.target.checked)} />
          Emoji showers when an expression starts
        </label>
        <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Preview emoji showers">
          {EXPRESSIONS.map((e) => (
            <button key={e.id} className="btn !px-2 !py-1 text-base" title={`Preview ${e.name} shower`} aria-label={`Preview ${e.name} shower`} onClick={() => shower(e.emoji)}>
              {e.emoji}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-white/45">
          Faces are analysed on this device and never saved or uploaded. Emojis mirror face shapes; they do not tell how anyone actually feels.
        </p>
      </aside>
    </div>
  )
}
