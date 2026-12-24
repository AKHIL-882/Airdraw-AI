import { useEffect, useRef, useState, type RefObject } from 'react'
import { loopSound, playSound, unlockAudio } from '../audio/engine'
import { describe, dist2, type Hand } from '../magic/features'
import { ParticleSystem } from '../magic/particles'
import { useMagicTracking } from '../magic/useMagicTracking'
import { useCanvasLoop } from '../shared/useCanvasLoop'
import { BALLS, ballById, drawBall, impactBurst } from './balls'
import { ThrowDetector, type HandSample, type Thrown } from './throwing'

interface Props {
  videoRef: RefObject<HTMLVideoElement | null>
  cameraReady: boolean
  mirrored: boolean
  onStartCamera: () => void
}

interface Target {
  /** Fractions of the screen. */
  x: number
  y: number
  phase: number
  down: number
}

const FLIGHT = 0.65

export const toSamples = (hands: Hand[]): HandSample[] =>
  hands.map((h) => {
    const f = describe(h)
    return { x: f.center.x, y: f.center.y, size: Math.max(dist2(h.points[0], h.points[9]), dist2(h.points[5], h.points[17]) * 1.2), fist: f.ext[1] + f.ext[2] + f.ext[3] + f.ext[4] < 1 }
  })

export default function NinjaView({ videoRef, cameraReady, mirrored, onStartCamera }: Props) {
  const [type, setType] = useState(BALLS[0].id)
  const [score, setScore] = useState({ hits: 0, points: 0, throws: 0 })
  const [hud, setHud] = useState({ charge: 0, phase: 'idle', pulled: false, hands: 0 })

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [detector] = useState(() => new ThrowDetector())
  const [particles] = useState(() => new ParticleSystem())
  const targets = useRef<Target[]>([{ x: 0.22, y: 0.34, phase: 0, down: 0 }, { x: 0.5, y: 0.26, phase: 2, down: 0 }, { x: 0.78, y: 0.34, phase: 4, down: 0 }])
  const shots = useRef<{ fromX: number; fromY: number; toX: number; toY: number; t: number; charge: number; type: string }[]>([])
  const button = useRef<{ charge: number } | null>(null)
  const clock = useRef(0)
  const stopHum = useRef<(() => void) | null>(null)
  const typeRef = useRef(type)
  typeRef.current = type

  const hum = (on: boolean) => {
    if (on && !stopHum.current) stopHum.current = loopSound('charge')
    else if (!on && stopHum.current) {
      stopHum.current()
      stopHum.current = null
    }
  }
  useEffect(() => () => stopHum.current?.(), [])

  /** `toX`/`toY` are screen pixels at the depth of the targets. */
  const launch = (thrown: Thrown, toX: number, toY: number) => {
    hum(false)
    const ball = ballById(typeRef.current)
    playSound(ball.sound)
    shots.current.push({ fromX: thrown.x, fromY: thrown.y, toX, toY, t: 0, charge: thrown.charge, type: ball.id })
    setScore((s) => ({ ...s, throws: s.throws + 1 }))
  }

  const status = useMagicTracking(videoRef, cameraReady, mirrored, (hands, time) => {
    const thrown = detector.update(toSamples(hands), time)
    const canvas = canvasRef.current
    if (thrown && canvas) {
      // Where the ball is relative to the centre aims the throw, with some reach added.
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      launch(thrown, w / 2 + (thrown.x - w / 2) * 1.5, h * 0.3 + (thrown.y - h / 2) * 0.6)
    }
    hum(detector.state.phase === 'charging')
    setHud({ charge: detector.state.charge, phase: detector.state.phase, pulled: detector.state.pulled, hands: hands.length })
  })

  useCanvasLoop(canvasRef, (ctx, width, height, dt) => {
    clock.current += dt
    const time = clock.current
    ctx.clearRect(0, 0, width, height)
    const unit = Math.min(width, height)

    const spots = targets.current.map((target) => {
      target.down = Math.max(0, target.down - dt)
      return { target, x: target.x * width + Math.sin(time * 0.9 + target.phase) * width * 0.06, y: target.y * height + Math.cos(time * 1.3 + target.phase) * height * 0.03, r: unit * 0.075 }
    })
    for (const { target, x, y, r } of spots) {
      ctx.save()
      ctx.translate(x, y)
      // A knocked-down target flips over, then stands up again.
      ctx.scale(1, target.down > 0 ? Math.max(0.1, Math.abs(Math.cos(target.down * 6))) : 1)
      ctx.globalAlpha = target.down > 0 ? 0.45 : 0.95
      for (const [k, color] of [[1, '#ff3b4f'], [0.72, '#ffffff'], [0.46, '#ff3b4f'], [0.2, '#ffd23f']] as const) {
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(0, 0, r * k, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }

    if (button.current) button.current.charge = Math.min(1, button.current.charge + dt * 0.7)
    const held = button.current
      ? { x: width / 2, y: height * 0.62, charge: button.current.charge }
      : detector.state.phase === 'charging'
        ? detector.state
        : null
    if (held) drawBall(ctx, particles, ballById(typeRef.current), held.x, held.y, unit * (0.035 + held.charge * 0.075), time)

    shots.current = shots.current.filter((shot) => {
      shot.t += dt / FLIGHT
      const k = Math.min(shot.t, 1)
      // Shrinks as it travels away from the viewer.
      const x = shot.fromX + (shot.toX - shot.fromX) * k
      const y = shot.fromY + (shot.toY - shot.fromY) * k - Math.sin(k * Math.PI) * height * 0.08
      const radius = unit * (0.04 + shot.charge * 0.08) * (1 - k * 0.55)
      drawBall(ctx, particles, ballById(shot.type), x, y, radius, time)
      if (k < 1) return true
      const hit = spots.find((s) => s.target.down <= 0 && Math.hypot(s.x - x, s.y - y) < s.r + unit * (0.03 + shot.charge * 0.06))
      impactBurst(particles, ballById(shot.type), x, y, shot.charge)
      if (hit) {
        hit.target.down = 1.6
        playSound('cheer')
        setScore((s) => ({ ...s, hits: s.hits + 1, points: s.points + Math.round(50 + shot.charge * 100) }))
      } else playSound('pop')
      return false
    })

    particles.step(dt, width, height, [], 0)
    particles.draw(ctx)
  })

  const startCharge = () => {
    unlockAudio()
    button.current = { charge: 0.15 }
    hum(true)
  }

  const release = (toX?: number, toY?: number) => {
    const canvas = canvasRef.current
    if (!button.current || !canvas) return
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    const target = targets.current.find((t) => t.down <= 0) ?? targets.current[0]
    launch({ x: w / 2, y: h * 0.62, charge: button.current.charge }, toX ?? target.x * w + Math.sin(clock.current * 0.9 + target.phase) * w * 0.06, toY ?? target.y * h)
    button.current = null
  }

  const message = !cameraReady
    ? 'Camera off · use the Charge button or tap a target'
    : status === 'loading'
      ? 'Loading gesture model…'
      : status === 'error'
        ? 'Hand tracking unavailable · use the buttons'
        : hud.phase === 'charging'
          ? hud.pulled ? 'Pulled back! Push toward the camera to throw' : 'Pull back to charge faster, then push forward'
          : hud.hands === 2 ? 'Bring your hands close to form a ball' : 'Show both hands'

  return (
    <div className="absolute inset-0">
      <canvas
        ref={canvasRef}
        aria-label="Ninja arena"
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={(e) => {
          // Without a camera: tap anywhere to throw a quick ball there.
          unlockAudio()
          const box = e.currentTarget.getBoundingClientRect()
          button.current = { charge: 0.45 }
          release(e.clientX - box.left, e.clientY - box.top)
        }}
      />
      <div className="glass pointer-events-none absolute left-3 top-[var(--top,4rem)] rounded-2xl px-3 py-2 text-sm" role="status">
        <p className="text-xs text-white/60">{message}</p>
        <p className="font-bold">
          🎯 {score.hits}/{score.throws} hits · {score.points} points
        </p>
      </div>
      <div className="glass rise absolute inset-x-3 bottom-3 mx-auto max-w-xl rounded-3xl p-3">
        <div className="mb-2 flex items-center gap-2 text-xs">
          Energy
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10" role="meter" aria-label="Energy charge" aria-valuenow={Math.round(hud.charge * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-gradient-to-r from-cyan-400 via-violet-500 to-pink-500" style={{ width: `${hud.charge * 100}%` }} />
          </div>
          <span className="w-9 text-right tabular-nums">{Math.round(hud.charge * 100)}%</span>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Energy ball type">
          {BALLS.map((b) => (
            <button key={b.id} aria-pressed={type === b.id} className={`btn ${type === b.id ? 'btn-primary' : ''}`} onClick={() => setType(b.id)}>
              {b.emoji} {b.name}
            </button>
          ))}
        </div>
        <div className="mt-2 flex justify-center gap-2">
          {!cameraReady && (
            <button className="btn btn-primary" onClick={onStartCamera}>
              📷 Start camera
            </button>
          )}
          <button
            className="btn touch-none"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              startCharge()
            }}
            onPointerUp={() => release()}
            onPointerCancel={() => release()}
            onKeyDown={(e) => !e.repeat && (e.key === 'Enter' || e.key === ' ') && startCharge()}
            onKeyUp={(e) => (e.key === 'Enter' || e.key === ' ') && release()}
          >
            ⚡ Hold to charge, release to throw
          </button>
          <button className="btn" onClick={() => setScore({ hits: 0, points: 0, throws: 0 })}>
            Reset score
          </button>
        </div>
      </div>
    </div>
  )
}
