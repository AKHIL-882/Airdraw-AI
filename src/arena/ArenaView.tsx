import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { playSound, unlockAudio, type SoundId } from '../audio/engine'
import { PARTY, ParticleSystem, pick, rand } from '../magic/particles'
import { useMagicTracking } from '../magic/useMagicTracking'
import { BALLS, ballById, drawBall, impactBurst } from '../ninja/balls'
import { toSamples } from '../ninja/NinjaView'
import { ThrowDetector } from '../ninja/throwing'
import { quality } from '../shared/quality'
import { useCanvasLoop } from '../shared/useCanvasLoop'
import { updateSettings, useSettings } from '../settings'
import { BlasterDetector } from './gestures'
import { online, practice, SERVER_URL, type Connection } from './net'
import { ARENA, AVATARS, newRoomCode, ROOM_CODE, RULES, type ClientMessage, type GameEvent, type ServerMessage, type Snapshot } from './room'

interface Props {
  videoRef: RefObject<HTMLVideoElement | null>
  cameraReady: boolean
  mirrored: boolean
  onStartCamera: () => void
}

const TEAM_COLORS = ['#20d5ff', '#ff4fa3']
const SOUNDS: Partial<Record<GameEvent['type'], SoundId>> = { hit: 'pop', block: 'chime', ko: 'firework', reload: 'release' }

/** Where the arena sits on screen: centred above the controls, keeping its proportions. */
function layout(width: number, height: number) {
  const header = parseFloat(document.documentElement.style.getPropertyValue('--top')) || 64
  const top = header + (width < 640 ? 86 : 56)
  const bottom = Math.min(height * 0.36, 250)
  const scale = Math.min((width - 16) / ARENA.width, Math.max(height - top - bottom, 160) / ARENA.height)
  return { scale, x: (width - ARENA.width * scale) / 2, y: top }
}

export default function ArenaView({ videoRef, cameraReady, mirrored, onStartCamera }: Props) {
  const settings = useSettings()
  const [joinCode, setJoinCode] = useState('')
  const [problem, setProblem] = useState('')
  const [connected, setConnected] = useState(false)
  const [offline, setOffline] = useState(false)
  const [you, setYou] = useState('')
  const [state, setState] = useState<Snapshot | null>(null)
  const [ball, setBall] = useState(BALLS[0].id)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const connection = useRef<Connection | null>(null)
  const latest = useRef<{ state: Snapshot; at: number } | null>(null)
  const youRef = useRef('')
  const ballRef = useRef(ball)
  ballRef.current = ball
  const [particles] = useState(() => new ParticleSystem())
  const [blaster] = useState(() => new BlasterDetector())
  const [thrower] = useState(() => new ThrowDetector())
  const lastAim = useRef(0)
  const buttonCharge = useRef(0)
  const rings = useRef<{ x: number; y: number; t: number; color: string }[]>([])
  const clock = useRef(0)
  const lastPanel = useRef(0)

  const send = useCallback((message: ClientMessage) => connection.current?.send(message), [])

  const leave = useCallback((reason = '') => {
    connection.current?.close()
    connection.current = null
    latest.current = null
    youRef.current = ''
    setConnected(false)
    setState(null)
    setProblem(reason)
  }, [])
  useEffect(() => () => connection.current?.close(), [])

  const burst = (e: GameEvent) => {
    const sound = SOUNDS[e.type]
    if (sound) playSound(sound)
    if (e.type === 'fire') playSound(e.kind === 'wave' ? 'whoosh' : e.kind === 'ball' ? 'release' : 'laser')
    const canvas = canvasRef.current
    if (!canvas) return
    const view = layout(canvas.clientWidth, canvas.clientHeight)
    if (e.type === 'over') {
      const state = latest.current?.state
      const me = state?.players.find((p) => p.id === youRef.current)
      const won = e.winner === youRef.current || e.winner === `team${me?.team}`
      playSound(e.winner === 'draw' ? 'chime' : won ? 'cheer' : 'womp')
      if (won) {
        particles.burst(Math.round(260 * quality()), canvas.clientWidth / 2, canvas.clientHeight * 0.35, 800, () => ({ kind: 'confetti', color: pick(PARTY), size: rand(10, 22), max: rand(1.5, 3), gravity: 300, drag: 0.4, spin: rand(-6, 6) }))
      }
      return
    }
    if (e.type === 'reload' || e.type === 'fire') return
    const x = view.x + e.x * view.scale
    const y = view.y + e.y * view.scale
    if (e.type === 'ko') {
      particles.burst(Math.round(140 * quality()), x, y, 500, () => ({ kind: pick(['star', 'sparkle', 'dot'] as const), color: pick(['#ffd23f', '#ff8a3d', '#ff3b4f', '#ffffff']), size: rand(12, 34), max: rand(0.6, 1.6), drag: 0.2, spin: rand(-5, 5), glow: true }))
      particles.add({ kind: 'emoji', emoji: '💥', x, y, size: view.scale * 0.17, max: 0.9 })
    } else {
      impactBurst(particles, ballById(e.ball), x, y, e.type === 'block' ? 0 : 0.2, 0.3)
      rings.current.push({ x, y, t: 0, color: e.type === 'block' ? '#7fd4ff' : ballById(e.ball).colors[0] })
    }
  }

  const onMessage = (message: ServerMessage) => {
    if (message.t === 'welcome') {
      youRef.current = message.you
      setYou(message.you)
      setConnected(true)
    } else if (message.t === 'state') {
      latest.current = { state: message.state, at: performance.now() }
      message.events.forEach(burst)
      // The panel only needs a few updates a second; the canvas reads every one.
      const now = performance.now()
      if (now - lastPanel.current > 150 || message.events.length || message.state.phase !== 'playing') {
        lastPanel.current = now
        setState(message.state)
      }
    }
  }

  const enter = (kind: 'practice' | 'create' | 'join') => {
    unlockAudio()
    leave()
    const profile = { name: settings.playerName, avatar: settings.avatar }
    const listeners = { onMessage, onClose: (reason: string) => leave(reason) }
    setOffline(kind === 'practice')
    if (kind === 'practice') {
      connection.current = practice(profile, 1, listeners)
      return
    }
    const code = kind === 'create' ? newRoomCode() : joinCode.trim().toUpperCase()
    if (!ROOM_CODE.test(code)) return setProblem('Room codes are 6 letters and numbers.')
    setProblem('Connecting…')
    connection.current = online(code, kind === 'create', profile, listeners)
  }

  const aimAt = (x: number, y: number) => send({ t: 'aim', x, y })

  const tracking = useMagicTracking(videoRef, cameraReady && connected, mirrored, (hands, time) => {
    const canvas = canvasRef.current
    if (!canvas) return
    // The middle of the camera view covers the whole arena, so edges are easy to reach.
    const toArena = (x: number, y: number) => ({
      x: Math.min(Math.max((x / canvas.clientWidth - 0.15) / 0.7, 0), 1) * ARENA.width,
      y: Math.min(Math.max((y / canvas.clientHeight - 0.2) / 0.55, 0), 1) * ARENA.height,
    })
    const thrown = thrower.update(toSamples(hands), time)
    if (thrown) {
      const at = toArena(thrown.x, thrown.y)
      const me = latest.current?.state.players.find((p) => p.id === youRef.current)
      // Throw toward the far side, steered by where the ball was.
      if (me) aimAt(ARENA.width - me.x, at.y)
      send({ t: 'throw', ball: ballRef.current, power: thrown.charge })
    }
    for (const action of blaster.update(thrower.state.phase === 'charging' ? [] : hands, time)) {
      if (action.type === 'aim') {
        if (time - lastAim.current < 60) continue
        lastAim.current = time
        const at = toArena(action.x, action.y)
        aimAt(at.x, at.y)
      } else if (action.type === 'shield') send({ t: 'shield', on: action.on })
      else send({ t: action.type })
    }
  })

  useCanvasLoop(canvasRef, (ctx, width, height, dt) => {
    clock.current += dt
    ctx.clearRect(0, 0, width, height)
    const current = latest.current
    if (!current) return
    const { state } = current
    const view = layout(width, height)
    const s = view.scale
    const px = (x: number) => view.x + x * s
    const py = (y: number) => view.y + y * s
    const age = Math.min((performance.now() - current.at) / 1000, 0.1)

    ctx.fillStyle = 'rgba(8,10,32,0.62)'
    ctx.strokeStyle = 'rgba(127,212,255,0.55)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(view.x, view.y, ARENA.width * s, ARENA.height * s, 18)
    ctx.fill()
    ctx.stroke()
    if (state.mode === 'team') {
      ctx.setLineDash([8, 10])
      ctx.beginPath()
      ctx.moveTo(px(ARENA.width / 2), view.y)
      ctx.lineTo(px(ARENA.width / 2), py(ARENA.height))
      ctx.stroke()
      ctx.setLineDash([])
    }

    for (const p of state.players) {
      const x = px(p.x)
      const y = py(p.y)
      const r = s * 0.05
      const color = state.mode === 'team' ? TEAM_COLORS[p.team] : p.id === youRef.current ? '#4ade80' : '#ff8a3d'
      ctx.globalAlpha = p.down ? 0.3 : 1
      ctx.fillStyle = `${color}44`
      ctx.strokeStyle = color
      ctx.lineWidth = p.id === youRef.current ? 4 : 2
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `${r * 1.35}px sans-serif`
      ctx.fillStyle = '#fff'
      ctx.fillText(p.down ? '😵' : p.avatar, x, y + 1)
      ctx.font = `600 ${Math.max(10, s * 0.028)}px sans-serif`
      ctx.fillText(p.id === youRef.current ? `${p.name} (you)` : p.name, x, y + r + 10)
      ctx.fillStyle = '#0008'
      ctx.fillRect(x - r, y - r - 12, r * 2, 6)
      ctx.fillStyle = p.hp > 50 ? '#4ade80' : p.hp > 25 ? '#ffd23f' : '#ff3b4f'
      ctx.fillRect(x - r, y - r - 12, (r * 2 * p.hp) / RULES.hp, 6)
      if (p.shielding) {
        const pulse = 1 + Math.sin(clock.current * 10) * 0.04
        const bubble = ctx.createRadialGradient(x, y, r, x, y, r * 1.7 * pulse)
        bubble.addColorStop(0, '#7fd4ff11')
        bubble.addColorStop(0.85, `rgba(127,212,255,${0.2 + p.shield / 250})`)
        bubble.addColorStop(1, '#ffffffcc')
        ctx.fillStyle = bubble
        ctx.beginPath()
        ctx.arc(x, y, r * 1.7 * pulse, 0, Math.PI * 2)
        ctx.fill()
      }
      if (p.charging) drawBall(ctx, particles, BALLS[0], x, y, r * (0.4 + Math.sin(clock.current * 12) * 0.08), clock.current)
      ctx.globalAlpha = 1
    }

    const me = state.players.find((p) => p.id === youRef.current)
    if (me && state.phase === 'playing' && !me.down) {
      const x = px(me.aimX)
      const y = py(me.aimY)
      ctx.strokeStyle = blaster.armed ? '#ffd23f' : '#ffffffaa'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, 12, 0, Math.PI * 2)
      ctx.moveTo(x - 18, y)
      ctx.lineTo(x + 18, y)
      ctx.moveTo(x, y - 18)
      ctx.lineTo(x, y + 18)
      ctx.stroke()
    }

    for (const shot of state.shots) {
      const x = px(shot.x + shot.vx * age)
      const y = py(shot.y + shot.vy * age)
      const length = Math.hypot(shot.vx, shot.vy) || 1
      if (shot.kind === 'laser') {
        ctx.lineCap = 'round'
        for (const [w, color] of [[9, '#ff2fd666'], [3, '#ffffff']] as const) {
          ctx.lineWidth = w
          ctx.strokeStyle = color
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x - (shot.vx / length) * s * 0.08, y - (shot.vy / length) * s * 0.08)
          ctx.stroke()
        }
        if (Math.random() < 0.5 * quality()) particles.add({ kind: 'dot', color: '#ff7ae6', x, y, size: 6, max: 0.3, glow: true })
      } else if (shot.kind === 'wave') {
        const angle = Math.atan2(shot.vy, shot.vx)
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = `rgba(32,213,255,${0.8 - i * 0.25})`
          ctx.lineWidth = 7 - i * 2
          ctx.beginPath()
          ctx.arc(x - Math.cos(angle) * i * 14, y - Math.sin(angle) * i * 14, shot.r * s, angle - 1.2, angle + 1.2)
          ctx.stroke()
        }
      } else {
        drawBall(ctx, particles, ballById(shot.ball), x, y, Math.max(6, shot.r * s * 0.6), clock.current)
      }
    }

    rings.current = rings.current.filter((ring) => {
      ring.t += dt
      ctx.strokeStyle = ring.color
      ctx.globalAlpha = Math.max(0, 1 - ring.t / 0.4)
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(ring.x, ring.y, 10 + ring.t * s * 0.3, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
      return ring.t < 0.4
    })
    particles.step(dt, width, height, [], 0)
    particles.draw(ctx)
  })

  const pointer = (e: React.PointerEvent<HTMLCanvasElement>, shoot: boolean) => {
    const box = e.currentTarget.getBoundingClientRect()
    const view = layout(box.width, box.height)
    aimAt((e.clientX - box.left - view.x) / view.scale, (e.clientY - box.top - view.y) / view.scale)
    if (shoot) send({ t: 'fire' })
  }

  useEffect(() => {
    if (!connected) return
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const down = (e: KeyboardEvent) => {
      const move = moves[e.key]
      if (move) send({ t: 'move', dx: move[0], dy: move[1] })
      else if (e.key === 'f') send({ t: 'fire' })
      else if (e.key === 'r') send({ t: 'reload' })
      else if (e.key === 's' && !e.repeat) send({ t: 'shield', on: true })
      else return
      e.preventDefault()
    }
    const up = (e: KeyboardEvent) => e.key === 's' && send({ t: 'shield', on: false })
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [connected, send])

  /** Press and hold behaviour for mouse, touch and keyboard alike. */
  const hold = (start: () => void, end: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      start()
    },
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown: (e: React.KeyboardEvent) => !e.repeat && (e.key === 'Enter' || e.key === ' ') && start(),
    onKeyUp: (e: React.KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && end(),
  })

  const me = state?.players.find((p) => p.id === you)
  const host = state?.host === you
  const ranked = state ? [...state.players].sort((a, b) => b.score - a.score) : []
  const winnerName =
    state?.winner === 'draw'
      ? 'It is a draw!'
      : state?.winner.startsWith('team')
        ? state.winner === `team${me?.team}` ? '🏆 Your team wins!' : 'Defeat. The other team wins.'
        : state?.winner === you ? '🏆 Victory!' : `Defeat. ${state?.players.find((p) => p.id === state.winner)?.name ?? 'Someone'} wins.`

  return (
    <div className="absolute inset-0">
      <canvas
        ref={canvasRef}
        aria-label="Battle arena"
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={(e) => {
          unlockAudio()
          pointer(e, true)
        }}
        onPointerMove={(e) => e.pointerType === 'mouse' && connected && pointer(e, false)}
      />

      {!connected && (
        <div className="absolute inset-0 grid place-items-center overflow-y-auto p-3 pt-16">
          <div className="glass rise w-full max-w-sm rounded-3xl p-5">
            <h2 className="text-xl font-bold">⚔️ Gesture Battle Arena</h2>
            <p className="mt-1 text-xs text-white/60">A cartoon game: only the on-screen avatars are ever hit.</p>
            <label className="mt-3 block text-xs text-white/70">
              Your name
              <input className="mt-1 w-full rounded-xl bg-white/10 px-3 py-2 text-sm text-white" maxLength={16} value={settings.playerName} onChange={(e) => updateSettings({ playerName: e.target.value })} />
            </label>
            <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Avatar">
              {AVATARS.map((a) => (
                <button key={a} aria-label={`Avatar ${a}`} aria-pressed={a === settings.avatar} className={`btn !px-2 text-xl ${a === settings.avatar ? 'ring-2 ring-cyan-300' : ''}`} onClick={() => updateSettings({ avatar: a })}>
                  {a}
                </button>
              ))}
            </div>
            <button className="btn btn-primary mt-3 w-full" onClick={() => enter('practice')}>
              🤖 Practice against bots
            </button>
            {SERVER_URL ? (
              <>
                <button className="btn mt-2 w-full" onClick={() => enter('create')}>
                  ➕ Create online room
                </button>
                <form
                  className="mt-2 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    enter('join')
                  }}
                >
                  <input aria-label="Room code" className="min-w-0 flex-1 rounded-xl bg-white/10 px-3 py-2 text-sm uppercase text-white" placeholder="Room code" maxLength={6} value={joinCode} onChange={(e) => setJoinCode(e.target.value)} />
                  <button className="btn" type="submit">
                    Join
                  </button>
                </form>
              </>
            ) : (
              <p className="mt-2 rounded-xl bg-white/5 p-2 text-xs text-white/60">
                Online rooms are not set up on this site. They need the free Cloudflare Worker in <code>server/</code> and the VITE_MULTIPLAYER_URL build setting (see README).
              </p>
            )}
            {problem && (
              <p className="mt-2 text-xs text-amber-200" role="alert">
                {problem}
              </p>
            )}
          </div>
        </div>
      )}

      {connected && state && (
        <>
          <div className="glass pointer-events-none absolute left-3 top-[var(--top,4rem)] rounded-2xl px-3 py-2 text-xs" role="status">
            <p className="font-bold">
              {offline ? 'Practice' : `Room ${state.code}`} · {state.mode === 'team' ? 'Teams' : 'Free for all'}
              {state.phase === 'playing' && ` · ⏱ ${Math.ceil(state.timeLeft / 1000)}s`}
            </p>
            {me && (
              <p>
                ❤️ {me.hp} · 🔫 {me.reloading ? 'reloading…' : `${me.ammo}/${RULES.ammo}`} · 🛡 {Math.round(me.shield)}
              </p>
            )}
            {cameraReady && tracking !== 'ready' && <p className="text-white/60">{tracking === 'error' ? 'Hand tracking unavailable' : 'Loading hand tracking…'}</p>}
          </div>
          <ol className="glass pointer-events-none absolute right-3 top-[var(--top,4rem)] min-w-32 rounded-2xl px-3 py-2 text-xs" aria-label="Leaderboard">
            {ranked.map((p, i) => (
              <li key={p.id} className={p.id === you ? 'font-bold text-cyan-200' : ''}>
                {i + 1}. {p.avatar} {p.name} <span className="float-right pl-3 tabular-nums">{p.score} · {p.kos} KO</span>
              </li>
            ))}
          </ol>

          <div className="glass rise absolute inset-x-3 bottom-3 mx-auto max-h-[35%] max-w-2xl overflow-y-auto rounded-3xl p-3">
            {state.phase !== 'playing' ? (
              <div className="text-center">
                <p className="text-lg font-bold" role="status">
                  {state.phase === 'over' ? winnerName : host ? 'Ready when you are' : 'Waiting for the host to start'}
                </p>
                {!offline && <p className="text-xs text-white/60">Friends join with code <b className="select-text tracking-widest text-white">{state.code}</b></p>}
                {host && (
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    <button className="btn btn-primary" disabled={state.players.length < 2} onClick={() => send({ t: 'start' })}>
                      {state.phase === 'over' ? 'Rematch' : 'Start battle'}
                    </button>
                    <button className="btn" onClick={() => send({ t: 'mode', mode: state.mode === 'ffa' ? 'team' : 'ffa' })}>
                      Mode: {state.mode === 'ffa' ? 'Free for all' : 'Team battle'}
                    </button>
                    <button className="btn" disabled={state.players.length >= 8} onClick={() => send({ t: 'bot' })}>
                      Add bot
                    </button>
                  </div>
                )}
                <p className="mt-2 text-[11px] text-white/50">
                  👉 finger gun arms, drop your thumb to fire · ☝️ point to aim · 🤏 pinch to charge, let go to shoot · ✋ shield · ✊ reload · 🙌 push both palms for a wave · 🤲 hands together, then push, to throw a ninja ball
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {([['◀', -1, 0, 'left'], ['▲', 0, -1, 'up'], ['▼', 0, 1, 'down'], ['▶', 1, 0, 'right']] as const).map(([icon, dx, dy, name]) => (
                    <button key={name} className="btn" aria-label={`Move ${name}`} onClick={() => send({ t: 'move', dx, dy })}>
                      {icon}
                    </button>
                  ))}
                  <button className="btn btn-primary" onClick={() => send({ t: 'fire' })}>
                    🔫 Fire
                  </button>
                  <button className="btn touch-none" {...hold(() => send({ t: 'charge' }), () => send({ t: 'release' }))}>
                    🤏 Hold to charge
                  </button>
                  <button className="btn touch-none" {...hold(() => send({ t: 'shield', on: true }), () => send({ t: 'shield', on: false }))}>
                    🛡 Hold shield
                  </button>
                  <button className="btn" onClick={() => send({ t: 'reload' })}>
                    ✊ Reload
                  </button>
                  <button className="btn" onClick={() => send({ t: 'wave' })}>
                    🌊 Wave
                  </button>
                  <button
                    className="btn touch-none"
                    {...hold(
                      () => (buttonCharge.current = performance.now()),
                      () => send({ t: 'throw', ball: ballRef.current, power: Math.min((performance.now() - buttonCharge.current) / RULES.chargeMs, 1) }),
                    )}
                  >
                    {ballById(ball).emoji} Throw ball
                  </button>
                </div>
                <div className="mt-1.5 flex justify-center gap-1" role="group" aria-label="Ninja ball">
                  {BALLS.map((b) => (
                    <button key={b.id} aria-label={b.name} title={b.name} aria-pressed={ball === b.id} className={`btn !px-2 ${ball === b.id ? 'ring-2 ring-cyan-300' : ''}`} onClick={() => setBall(b.id)}>
                      {b.emoji}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="mt-2 flex justify-center gap-2">
              {!cameraReady && (
                <button className="btn" onClick={onStartCamera}>
                  📷 Use gestures
                </button>
              )}
              <button className="btn" onClick={() => leave()}>
                🚪 Leave {offline ? 'practice' : 'room'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
