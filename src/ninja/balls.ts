import type { SoundId } from '../audio/engine'
import type { ParticleKind, ParticleSystem } from '../magic/particles'
import { pick, rand } from '../magic/particles'
import { quality } from '../shared/quality'

export interface BallType {
  id: string
  name: string
  emoji: string
  colors: string[]
  trail: ParticleKind
  /** Vertical drift of trail particles: flames rise, ice falls. */
  gravity: number
  glow: boolean
  sound: SoundId
}

export const BALLS: BallType[] = [
  { id: 'blue', name: 'Blue Ninja Ball', emoji: '🔵', colors: ['#20d5ff', '#4f6bff', '#ffffff'], trail: 'dot', gravity: 0, glow: true, sound: 'release' },
  { id: 'fire', name: 'Fire Ball', emoji: '🔥', colors: ['#ff5a1f', '#ffb300', '#ffe566'], trail: 'dot', gravity: -260, glow: true, sound: 'whoosh' },
  { id: 'ice', name: 'Ice Ball', emoji: '❄️', colors: ['#cdeeff', '#7fd4ff', '#ffffff'], trail: 'snow', gravity: 160, glow: false, sound: 'sparkle' },
  { id: 'thunder', name: 'Thunder Ball', emoji: '⚡', colors: ['#fff27a', '#b8f2ff', '#ffffff'], trail: 'sparkle', gravity: 0, glow: true, sound: 'thunder' },
  { id: 'rainbow', name: 'Rainbow Ball', emoji: '🌈', colors: ['#ff3b4f', '#ff8a3d', '#ffd23f', '#4ade80', '#20b6ff', '#a55cff'], trail: 'star', gravity: 60, glow: true, sound: 'harp' },
  { id: 'shadow', name: 'Shadow Ball', emoji: '🟣', colors: ['#7c2bd9', '#4b1a8f', '#b96bff'], trail: 'dot', gravity: -60, glow: false, sound: 'growl' },
]

export const ballById = (id: string) => BALLS.find((b) => b.id === id) ?? BALLS[0]

/** Draws a ball and leaves a little of its trail behind. */
export function drawBall(ctx: CanvasRenderingContext2D, particles: ParticleSystem, ball: BallType, x: number, y: number, radius: number, time: number) {
  const color = ball.id === 'rainbow' ? ball.colors[Math.floor(time * 10) % ball.colors.length] : ball.colors[0]
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius * 1.9)
  gradient.addColorStop(0, ball.id === 'shadow' ? '#1a0630' : '#ffffff')
  gradient.addColorStop(0.35, color)
  gradient.addColorStop(0.6, `${color}aa`)
  gradient.addColorStop(1, `${color}00`)
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(x, y, radius * 1.9 * (1 + Math.sin(time * 20) * 0.04), 0, Math.PI * 2)
  ctx.fill()
  if (ball.id === 'thunder') {
    ctx.strokeStyle = '#fff27a'
    ctx.lineWidth = 2
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      let px = x
      let py = y
      ctx.moveTo(px, py)
      const angle = rand(0, Math.PI * 2)
      for (let k = 0; k < 4; k++) {
        px += Math.cos(angle) * radius * 0.45 + rand(-radius, radius) * 0.3
        py += Math.sin(angle) * radius * 0.45 + rand(-radius, radius) * 0.3
        ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
  }
  if (Math.random() < quality()) {
    for (let i = 0; i < 2; i++) {
      particles.add({ kind: ball.trail, x: x + rand(-radius, radius) * 0.6, y: y + rand(-radius, radius) * 0.6, vx: rand(-60, 60), vy: rand(-60, 60), gravity: ball.gravity, drag: 0.3, size: rand(0.25, 0.65) * radius + 4, color: pick(ball.colors), max: rand(0.35, 0.8), glow: ball.glow })
    }
  }
}

export function impactBurst(particles: ParticleSystem, ball: BallType, x: number, y: number, charge: number, scale = 1) {
  particles.burst(Math.round((90 + 220 * charge) * quality() * scale), x, y, (300 + 500 * charge) * scale, () => ({
    kind: ball.id === 'shadow' ? 'dot' : pick([ball.trail, 'sparkle'] as ParticleKind[]),
    color: pick(ball.colors), size: rand(10, 30) * Math.sqrt(scale), max: rand(0.6, 1.8) * Math.sqrt(scale), gravity: ball.gravity, drag: 0.2, spin: rand(-4, 4), glow: ball.glow,
  }))
}
