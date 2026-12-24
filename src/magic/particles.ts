import { quality } from '../shared/quality'

export type ParticleKind =
  | 'heart' | 'star' | 'sparkle' | 'flower' | 'petal' | 'snow' | 'firefly' | 'butterfly' | 'confetti' | 'dot' | 'balloon' | 'emoji'

export interface Particle {
  kind: ParticleKind
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number
  max: number
  gravity: number
  /** Fraction of velocity kept after one second. */
  drag: number
  rot: number
  spin: number
  /** Sideways flutter strength in px/s². */
  sway: number
  emoji?: string
  /** Butterflies steer toward the nearest target. */
  follow: boolean
  /** Additive blending for light-like particles. */
  glow: boolean
}

export type Spawn = Partial<Particle> & Pick<Particle, 'kind' | 'x' | 'y'>

export const PINKS = ['#ff3d7f', '#ff6fae', '#ff2b4e', '#b96bff', '#ffd23f']
export const PARTY = ['#ff3d7f', '#20d5ff', '#ffd23f', '#4ade80', '#b96bff', '#ff8a3d']
export const GOLD = ['#ffd23f', '#ffb703', '#fff1a8', '#ffa62b']

export const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]
export const rand = (min: number, max: number) => min + Math.random() * (max - min)

const SPRITE = 64
const sprites = new Map<string, HTMLCanvasElement>()

/** Shapes are drawn once with their glow, then stamped, which is what makes thousands of particles cheap. */
function sprite(kind: ParticleKind, color: string, emoji = ''): HTMLCanvasElement {
  const key = `${kind}|${color}|${emoji}`
  const cached = sprites.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SPRITE
  const ctx = canvas.getContext('2d')!
  ctx.translate(SPRITE / 2, SPRITE / 2)
  ctx.fillStyle = ctx.strokeStyle = color
  ctx.shadowColor = color
  ctx.shadowBlur = 8
  const r = SPRITE * 0.36
  const ellipse = (x: number, y: number, rx: number, ry: number, angle = 0) => {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2)
    ctx.fill()
  }
  const star = (points: number, inner: number) => {
    ctx.beginPath()
    for (let i = 0; i < points * 2; i++) {
      const a = (i * Math.PI) / points - Math.PI / 2
      const d = i % 2 ? r * inner : r
      ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d)
    }
    ctx.fill()
  }

  if (kind === 'heart') {
    ctx.beginPath()
    ctx.moveTo(0, r * 0.95)
    ctx.bezierCurveTo(-r * 1.6, -r * 0.1, -r * 0.8, -r * 1.3, 0, -r * 0.4)
    ctx.bezierCurveTo(r * 0.8, -r * 1.3, r * 1.6, -r * 0.1, 0, r * 0.95)
    ctx.fill()
  } else if (kind === 'star') star(5, 0.45)
  else if (kind === 'sparkle') star(4, 0.14)
  else if (kind === 'flower') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.45, r * 0.28, a)
    }
    ctx.fillStyle = '#ffe566'
    ellipse(0, 0, r * 0.3, r * 0.3)
  } else if (kind === 'petal') ellipse(0, 0, r * 0.45, r * 0.9)
  else if (kind === 'snow') {
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(0, -r)
      ctx.moveTo(-r * 0.28, -r * 0.82)
      ctx.lineTo(0, -r * 0.55)
      ctx.lineTo(r * 0.28, -r * 0.82)
      ctx.stroke()
    }
  } else if (kind === 'firefly' || kind === 'dot') {
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
    gradient.addColorStop(0, '#ffffff')
    gradient.addColorStop(0.3, color)
    gradient.addColorStop(1, `${color}00`)
    ctx.fillStyle = gradient
    ellipse(0, 0, r, r)
  } else if (kind === 'butterfly') {
    for (const s of [-1, 1]) {
      ellipse(s * r * 0.5, -r * 0.3, r * 0.55, r * 0.42, s * -0.5)
      ellipse(s * r * 0.38, r * 0.35, r * 0.38, r * 0.32, s * 0.5)
    }
    ctx.fillStyle = '#2b1d3a'
    ellipse(0, 0, r * 0.1, r * 0.7)
  } else if (kind === 'confetti') ctx.fillRect(-r * 0.35, -r * 0.8, r * 0.7, r * 1.6)
  else if (kind === 'balloon') {
    ellipse(0, -r * 0.3, r * 0.55, r * 0.68)
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, r * 0.38)
    ctx.quadraticCurveTo(r * 0.25, r * 0.7, -r * 0.05, r * 1.15)
    ctx.stroke()
    ctx.fillStyle = '#ffffff99'
    ellipse(-r * 0.2, -r * 0.55, r * 0.1, r * 0.18, 0.5)
  } else {
    ctx.shadowBlur = 0
    ctx.font = `${r * 1.8}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(emoji, 0, 3)
  }
  sprites.set(key, canvas)
  return canvas
}

export class ParticleSystem {
  particles: Particle[] = []
  limit = 1800
  frozen = false

  /** Dead particles are reused, so long effects do not keep the garbage collector busy. */
  private pool: Particle[] = []

  add(spawn: Spawn) {
    // Weaker devices keep fewer particles on screen.
    while (this.particles.length >= this.limit * quality()) this.pool.push(this.particles.shift()!)
    const max = spawn.max ?? 3
    const particle = this.pool.pop() ?? ({} as Particle)
    Object.assign(
      particle,
      { vx: 0, vy: 0, size: 24, color: '#ff3d7f', gravity: 0, drag: 0.8, rot: 0, spin: 0, sway: 0, follow: false, glow: false, emoji: undefined },
      spawn,
      { max, life: max },
    )
    this.particles.push(particle)
  }

  /** Particles flying outward from a point. */
  burst(count: number, x: number, y: number, speed: number, make: () => Partial<Particle> & Pick<Particle, 'kind'>) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const v = speed * Math.sqrt(Math.random())
      this.add({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, ...make() })
    }
  }

  /** Positive strength pulls particles toward the point, negative pushes them away. */
  attract(x: number, y: number, radius: number, strength: number, dt: number) {
    for (const p of this.particles) {
      const dx = x - p.x
      const dy = y - p.y
      const d = Math.hypot(dx, dy)
      if (d > radius || d < 1) continue
      p.vx += (dx / d) * strength * dt
      p.vy += (dy / d) * strength * dt
    }
  }

  step(dt: number, width: number, height: number, targets: { x: number; y: number }[], wind: number) {
    if (this.frozen) return
    let alive = 0
    for (const p of this.particles) {
      p.life -= dt
      if (p.life <= 0 || p.x < -150 || p.x > width + 150 || p.y > height + 150 || p.y < -height * 0.5) {
        this.pool.push(p)
        continue
      }
      if (p.follow) {
        const target = targets.length ? targets[alive % targets.length] : { x: width / 2 + Math.cos(p.life + p.max) * width * 0.3, y: height / 2 + Math.sin(p.life * 1.7) * height * 0.25 }
        p.vx += (target.x - p.x) * 1.8 * dt + rand(-500, 500) * dt
        p.vy += (target.y - p.y) * 1.8 * dt + rand(-500, 500) * dt
      }
      const keep = p.drag ** dt
      p.vx = p.vx * keep + (Math.sin(p.life * 3 + p.max * 7) * p.sway + (p.gravity > 0 ? wind : 0)) * dt
      p.vy = p.vy * keep + p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.spin * dt
      this.particles[alive++] = p
    }
    this.particles.length = alive
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const glow of [false, true]) {
      ctx.globalCompositeOperation = glow ? 'lighter' : 'source-over'
      for (const p of this.particles) {
        if (p.glow !== glow) continue
        const fade = Math.min(1, p.life / 0.6, (p.max - p.life) / 0.12 + 0.15)
        ctx.globalAlpha = p.kind === 'firefly' ? fade * (0.55 + 0.45 * Math.sin(p.life * 6 + p.max * 9)) : fade
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        // Wing flaps and tumbling confetti are a horizontal squash.
        if (p.kind === 'butterfly') ctx.scale(0.25 + 0.75 * Math.abs(Math.sin(p.life * 14)), 1)
        else if (p.kind === 'confetti') ctx.scale(Math.cos(p.life * 9 + p.max * 5), 1)
        ctx.drawImage(sprite(p.kind, p.color, p.emoji), -p.size / 2, -p.size / 2, p.size, p.size)
        ctx.restore()
      }
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  clear() {
    this.particles = []
    this.frozen = false
  }
}
