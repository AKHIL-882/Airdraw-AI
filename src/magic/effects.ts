import { playSound, type SoundId } from '../audio/engine'
import { EFFECT_NAMES, type EffectId } from './catalog'
import type { EngineFrame } from './engine'
import { dist2, mid } from './features'
import { GOLD, PARTY, ParticleSystem, pick, PINKS, rand, type ParticleKind } from './particles'

export type TouchStyle = 'off' | 'hearts' | 'butterflies' | 'stars' | 'flowers' | 'fireflies' | 'snowflakes' | 'sparkles'

export const TOUCH_STYLES: Record<TouchStyle, { kind: ParticleKind; colors: string[] } | null> = {
  off: null,
  hearts: { kind: 'heart', colors: PINKS },
  butterflies: { kind: 'butterfly', colors: ['#20d5ff', '#ff9f1c', '#b96bff', '#ff5fa8'] },
  stars: { kind: 'star', colors: ['#ffd23f', '#ffffff', '#20d5ff'] },
  flowers: { kind: 'flower', colors: ['#ff5fa8', '#ff8a3d', '#b96bff', '#ffffff'] },
  fireflies: { kind: 'firefly', colors: ['#d9ff5a', '#ffe566'] },
  snowflakes: { kind: 'snow', colors: ['#ffffff', '#cdeeff'] },
  sparkles: { kind: 'sparkle', colors: GOLD },
}

export const PORTAL_SCENES = ['space', 'ocean', 'sunset'] as const

export interface EffectSettings {
  /** 0.25 to 2: how many particles. */
  intensity: number
  touch: TouchStyle
  portal: (typeof PORTAL_SCENES)[number]
  message: string
}

const SOUND: Partial<Record<EffectId, SoundId>> = {
  hearts: 'romantic', heartExplosion: 'romantic', glowHearts: 'romantic', thumbsUp: 'cheer', thumbsDown: 'womp',
  peace: 'chime', burst: 'release', energy: 'charge', trails: 'magic', confetti: 'applause', fireworks: 'firework',
  portal: 'magic', beam: 'laser', transform: 'magic', flowers: 'chime', lightning: 'thunder', boom: 'celebrate',
  butterflies: 'sparkle',
}

interface Point {
  x: number
  y: number
}

interface Rocket extends Point {
  vx: number
  vy: number
  fuse: number
  color: string
}

/** Draws every magic effect on one canvas and reacts to what the gesture engine reports. */
export class Effects {
  private particles = new ParticleSystem()
  private rockets: Rocket[] = []
  private width = 0
  private height = 0
  private time = 0
  private flash = 0
  private wind = 0
  private rain = 0
  private rainPower = 1
  private fountain: { until: number; spawn: () => void; rate: number; carry: number } | null = null
  private energy: (Point & { charge: number }) | null = null
  private portal: (Point & { radius: number; until: number }) | null = null
  private beam: { from: Point; to: Point } | null = null
  private bolts: { from: Point; until: number } | null = null
  private trails: { until: number; points: (Point & { t: number })[][] } = { until: 0, points: [[], []] }
  private nextRocket = 0
  private steer = 0
  private targets: Point[] = []
  private lastSound = new Map<SoundId, number>()

  /** Latest thing that happened, for the dashboard. */
  current: { name: string; until: number } = { name: 'None', until: 0 }
  banner: { text: string; until: number } | null = null
  onHeart3d: (() => void) | null = null

  constructor(public settings: EffectSettings) {}

  get frozen() {
    return this.particles.frozen
  }

  get count() {
    return this.particles.particles.length
  }

  private amount(n: number) {
    return Math.round(n * this.settings.intensity)
  }

  private sound(effect: EffectId) {
    const id = SOUND[effect]
    if (!id || this.time - (this.lastSound.get(id) ?? -9) < 0.6) return
    this.lastSound.set(id, this.time)
    playSound(id)
  }

  private stream(seconds: number, perSecond: number, spawn: () => void) {
    this.fountain = { until: this.time + seconds, spawn, rate: perSecond * this.settings.intensity, carry: 0 }
  }

  private fallingFrom(kind: ParticleKind, colors: string[], size: [number, number], extra: { emoji?: string; sway?: number; glow?: boolean } = {}) {
    return () =>
      this.particles.add({
        kind, x: rand(0, this.width), y: -30, vx: rand(-30, 30), vy: rand(60, 180), gravity: 60, drag: 0.7, color: pick(colors),
        size: rand(...size), spin: rand(-2, 2), sway: 80, max: 6, ...extra,
      })
  }

  /** One-shot response to a recognized gesture. */
  fire(effect: EffectId, at: Point) {
    const { particles: ps, width, height } = this
    const { x, y } = at
    this.current = { name: EFFECT_NAMES[effect], until: this.time + 4 }
    this.sound(effect)
    const rising = (kind: ParticleKind, colors: string[], count: number, emoji?: string) => {
      for (let i = 0; i < this.amount(count); i++) {
        ps.add({
          kind, emoji, x: x + rand(-60, 60), y: y + rand(-30, 30), vx: rand(-90, 90), vy: rand(-260, -60), drag: 0.6, gravity: -25,
          color: pick(colors), size: rand(20, 48), rot: rand(-0.4, 0.4), sway: 120, max: rand(2, 3.8),
        })
      }
    }

    switch (effect) {
      case 'hearts':
        this.rain = 9
        rising('heart', PINKS, 26)
        break
      case 'glowHearts':
        this.rain = 6
        rising('heart', PINKS, 45)
        ps.burst(this.amount(160), x, y, 420, () => ({ kind: 'sparkle', color: pick(PINKS), size: rand(8, 22), max: rand(0.8, 2), glow: true, drag: 0.3 }))
        break
      case 'heartExplosion':
        this.onHeart3d?.()
        this.rain = 10
        this.flash = 0.35
        // Let the 3D heart show, then shatter it.
        setTimeout(() => {
          ps.burst(this.amount(450), width / 2, height * 0.42, 800, () => ({ kind: 'heart', color: pick(PINKS), size: rand(10, 36), max: rand(1.5, 3.5), gravity: 160, drag: 0.35, spin: rand(-3, 3) }))
          ps.burst(this.amount(220), width / 2, height * 0.42, 700, () => ({ kind: 'dot', color: pick(PINKS), size: rand(8, 20), max: rand(1, 2.5), glow: true, drag: 0.3 }))
        }, 900)
        break
      case 'thumbsUp':
        rising('emoji', ['#ffd23f'], 30, '👍')
        break
      case 'thumbsDown':
        this.stream(2.2, 16, this.fallingFrom('emoji', ['#ffffff'], [30, 54], { emoji: '👎' }))
        break
      case 'peace':
        rising('emoji', ['#4ade80'], 26, '✌️')
        rising('emoji', ['#4ade80'], 14, '☮️')
        break
      case 'burst':
        ps.attract(x, y, 500, -900, 1)
        ps.burst(this.amount(320), x, y, 750, () => ({ kind: pick(['dot', 'sparkle'] as ParticleKind[]), color: pick(PARTY), size: rand(8, 24), max: rand(0.8, 2.2), glow: true, drag: 0.25 }))
        break
      case 'energy':
        this.energy = { x, y, charge: 0.3 }
        break
      case 'trails':
        this.trails.until = this.time + 8
        break
      case 'confetti':
        this.stream(2.5, 220, this.fallingFrom('confetti', PARTY, [10, 22], { sway: 200 }))
        this.poppers(0.5)
        break
      case 'fireworks':
        this.launch(this.amount(5))
        break
      case 'portal':
        this.portal = { x, y, radius: this.portal?.radius ?? 0, until: this.time + 4 }
        break
      case 'beam':
      case 'grab':
      case 'expand':
      case 'shrink':
      case 'rotate':
        break
      case 'transform':
        this.flash = 0.5
        ps.burst(this.amount(260), x, y, 500, () => ({ kind: 'sparkle', color: pick(GOLD), size: rand(10, 30), max: rand(0.6, 1.8), glow: true, drag: 0.2, spin: 4 }))
        break
      case 'flowers':
        this.stream(5, 45, this.fallingFrom('flower', ['#ffd23f', '#ff8a3d', '#ff5fa8', '#ffffff', '#b96bff'], [18, 46]))
        ps.burst(this.amount(150), x, y, 300, () => ({ kind: 'petal', color: pick(GOLD), size: rand(12, 24), max: rand(1.5, 3), gravity: 80, spin: rand(-4, 4), drag: 0.4, glow: true }))
        break
      case 'lightning':
        this.bolts = { from: at, until: this.time + 1.8 }
        this.flash = 0.25
        break
      case 'boom':
        this.flash = 1
        this.energy = null
        this.banner = { text: this.settings.message, until: this.time + 4.5 }
        ps.burst(this.amount(30), x, y, 500, () => ({ kind: 'emoji', emoji: '💥', size: rand(50, 130), max: rand(0.5, 1.1), drag: 0.1 }))
        ps.burst(this.amount(200), x, y, 900, () => ({ kind: pick(['star', 'sparkle'] as ParticleKind[]), color: pick(PARTY), size: rand(12, 40), max: rand(1, 2.5), drag: 0.25, spin: 5, glow: true }))
        this.poppers(1)
        this.stream(4, 180, this.fallingFrom('confetti', PARTY, [10, 24], { sway: 220 }))
        for (let i = 0; i < this.amount(18); i++) {
          ps.add({ kind: 'balloon', x: rand(0, width), y: height + rand(20, 140), vx: rand(-20, 20), vy: rand(-260, -150), drag: 1, sway: 40, color: pick(PARTY), size: rand(60, 110), max: 8 })
        }
        this.launch(this.amount(8))
        break
      case 'butterflies':
        for (let i = 0; i < this.amount(24); i++) {
          ps.add({ kind: 'butterfly', x: x + rand(-80, 80), y: y + rand(-80, 80), vx: rand(-200, 200), vy: rand(-200, 200), drag: 0.2, follow: true, color: pick(TOUCH_STYLES.butterflies!.colors), size: rand(30, 56), max: rand(8, 12) })
        }
        break
    }
  }

  private poppers(strength: number) {
    for (const [px, direction] of [[0, 1], [this.width, -1]]) {
      for (let i = 0; i < this.amount(110 * strength); i++) {
        this.particles.add({
          kind: 'confetti', x: px, y: this.height * 0.85, vx: direction * rand(100, 800), vy: rand(-1100, -300), gravity: 550, drag: 0.4,
          color: pick(PARTY), size: rand(10, 20), spin: rand(-8, 8), max: rand(2, 4),
        })
      }
    }
  }

  private launch(count: number) {
    for (let i = 0; i < count; i++) {
      this.rockets.push({
        x: this.width * rand(0.2, 0.8), y: this.height + i * 60, vx: this.steer * 320 + rand(-60, 60),
        vy: -this.height * rand(0.85, 1.15), fuse: rand(0.65, 0.95) + i * 0.07, color: pick(PARTY),
      })
    }
  }

  private explode(rocket: Rocket) {
    const color = rocket.color
    this.particles.burst(this.amount(110), rocket.x, rocket.y, 380, () => ({ kind: 'dot', color, size: rand(8, 16), max: rand(0.9, 1.8), gravity: 110, drag: 0.3, glow: true }))
    playSound('firework')
  }

  /** Continuous behavior driven by the live hands. */
  private interact(frame: EngineFrame, dt: number) {
    const { features, held } = frame
    const ps = this.particles
    this.targets = features.flatMap((f) => [f.center, f.hand.points[8]])
    this.beam = null

    if (features.length) {
      // Where the hands are leaning steers falling particles and fireworks.
      const x = features.reduce((sum, f) => sum + f.center.x, 0) / features.length
      this.steer = (x / this.width) * 2 - 1
      this.wind = this.steer * 260
    } else this.wind *= 0.95

    const openHands = features.filter((f) => f.ext[1] + f.ext[2] + f.ext[3] + f.ext[4] > 2.8).length
    const fists = features.filter((f) => f.ext[1] + f.ext[2] + f.ext[3] + f.ext[4] < 1).length
    if (this.rain > 0) {
      // Love rain: both hands open makes it heavier, both closed stops it.
      if (features.length === 2 && fists === 2) this.rain = 0
      this.rainPower = openHands === 2 ? 3 : 1
    }

    // Time stays frozen until a fist, however the palm got there.
    if (held?.id === 'openPalm' && held.duration > 700) ps.frozen = true
    else if (fists) ps.frozen = false

    const single = features.length === 1 ? features[0] : null
    if (this.energy) {
      const closed = single && single.ext[1] + single.ext[2] + single.ext[3] + single.ext[4] < 1.3
      if (closed) {
        const e = this.energy
        e.x += (single.center.x - e.x) * Math.min(1, dt * 18)
        e.y += (single.center.y - e.y) * Math.min(1, dt * 18)
        e.charge = Math.min(1, e.charge + dt * 0.45)
        ps.attract(e.x, e.y, 600, 2200, dt)
        for (let i = 0; i < this.amount(3); i++) {
          const angle = rand(0, Math.PI * 2)
          const distance = rand(90, 220)
          ps.add({ kind: 'dot', x: e.x + Math.cos(angle) * distance, y: e.y + Math.sin(angle) * distance, vx: -Math.cos(angle) * distance * 2.4, vy: -Math.sin(angle) * distance * 2.4, drag: 1, size: rand(6, 16), color: pick(['#20d5ff', '#7c5cff', '#ffffff']), max: 0.42, glow: true })
        }
        this.sound('energy')
      } else if (single && openHands === 1) {
        const { x, y, charge } = this.energy
        this.energy = null
        ps.frozen = false
        this.flash = 0.4 * charge
        ps.burst(this.amount(200 + 400 * charge), x, y, 500 + 500 * charge, () => ({ kind: pick(['dot', 'sparkle'] as ParticleKind[]), color: pick(['#20d5ff', '#7c5cff', '#ffffff', '#4ade80']), size: rand(10, 28), max: rand(0.8, 2.2), glow: true, drag: 0.25 }))
        this.current = { name: 'Energy release', until: this.time + 3 }
        playSound('release')
      } else {
        this.energy.charge -= dt * 0.8
        if (this.energy.charge <= 0) this.energy = null
      }
    }

    if (held?.id === 'fist' && !this.energy && single) this.energy = { x: single.center.x, y: single.center.y, charge: 0.2 }

    if (held?.id === 'point' && features.length) {
      const f = features.find((h) => h.ext[1] > 0.5) ?? features[0]
      const tip = f.hand.points[8]
      const base = f.hand.points[5]
      const length = dist2(tip, base) || 1
      const reach = Math.hypot(this.width, this.height)
      this.beam = { from: tip, to: { x: tip.x + ((tip.x - base.x) / length) * reach, y: tip.y + ((tip.y - base.y) / length) * reach } }
      for (let i = 0; i < this.amount(2); i++) ps.add({ kind: 'sparkle', x: tip.x, y: tip.y, vx: rand(-200, 200), vy: rand(-200, 200), size: rand(8, 18), color: '#20d5ff', max: 0.5, glow: true })
      this.current = { name: EFFECT_NAMES.beam, until: this.time + 0.5 }
      this.sound('beam')
    }

    if (held?.id === 'ok') {
      this.portal = { x: held.at.x, y: held.at.y, radius: this.portal?.radius ?? 0, until: this.time + 2.5 }
      this.current = { name: EFFECT_NAMES.portal, until: this.time + 0.5 }
    }

    if (held?.id === 'handsUp') {
      this.current = { name: EFFECT_NAMES.fireworks, until: this.time + 1 }
      if (this.time > this.nextRocket) {
        this.nextRocket = this.time + 0.45 / this.settings.intensity
        this.launch(1)
      }
    }

    // Magic touch: particles follow the fingertips.
    const style = TOUCH_STYLES[this.settings.touch]
    features.forEach((f, handIndex) => {
      const trail = this.trails.points[handIndex]
      if (this.time < this.trails.until) trail.push({ ...f.hand.points[8], t: this.time })
      if (!style || held?.id === 'fist') return
      for (const tip of [4, 8, 12, 16, 20]) {
        const finger = (tip - 4) / 4
        const chance = style.kind === 'butterfly' ? 0.012 : 0.16
        if (f.ext[finger] < 0.5 || Math.random() > chance * this.settings.intensity) continue
        const p = f.hand.points[tip]
        const butterfly = style.kind === 'butterfly'
        ps.add({
          kind: style.kind, x: p.x, y: p.y, vx: rand(-50, 50), vy: rand(-60, 30), gravity: style.kind === 'snow' ? 70 : 0, drag: 0.4,
          color: pick(style.colors), size: rand(butterfly ? 30 : 12, butterfly ? 52 : 30), sway: 90, follow: butterfly,
          max: butterfly ? rand(5, 8) : rand(0.8, 1.8), glow: style.kind === 'firefly' || style.kind === 'sparkle',
        })
      }
    })

    // Hands brushing through particles push them aside.
    for (const f of features) if (!this.energy && this.portal === null) ps.attract(f.center.x, f.center.y, f.size * 0.9, -500, dt)
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number, dt: number, frame: EngineFrame) {
    this.width = width
    this.height = height
    this.time += dt
    this.particles.limit = Math.round(1600 * Math.max(this.settings.intensity, 0.5))
    this.interact(frame, dt)
    const ps = this.particles

    if (!ps.frozen) {
      if (this.rain > 0) {
        this.rain -= dt
        const expected = 14 * this.rainPower * this.settings.intensity * dt
        for (let i = 0; i < Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0); i++) this.fallingFrom('heart', PINKS, [14, 40])()
      }
      const stream = this.fountain
      if (stream && this.time < stream.until) {
        stream.carry += stream.rate * dt
        for (; stream.carry >= 1; stream.carry--) stream.spawn()
      }
      this.rockets = this.rockets.filter((r) => {
        r.fuse -= dt
        r.x += r.vx * dt
        r.y += r.vy * dt
        if (r.y < height) ps.add({ kind: 'dot', x: r.x, y: r.y, vy: 30, size: 10, color: r.color, max: 0.4, glow: true })
        if (r.fuse > 0) return true
        this.explode(r)
        return false
      })
    }
    ps.step(dt, width, height, this.targets, this.wind)

    ctx.clearRect(0, 0, width, height)
    this.drawPortal(ctx, dt)
    ps.draw(ctx)
    this.drawTrails(ctx)
    this.drawEnergy(ctx)
    this.drawBeam(ctx)
    this.drawBolts(ctx)
    if (this.flash > 0.01) {
      ctx.fillStyle = `rgba(255, 250, 235, ${this.flash * 0.85})`
      ctx.fillRect(0, 0, width, height)
      this.flash *= 0.02 ** dt
    }
    if (this.banner && this.time > this.banner.until) this.banner = null
    if (this.time > this.current.until) this.current = { name: 'None', until: Infinity }
  }

  private drawPortal(ctx: CanvasRenderingContext2D, dt: number) {
    const portal = this.portal
    if (!portal) return
    const target = this.time < portal.until ? Math.min(this.width, this.height) * 0.22 : 0
    portal.radius += (target - portal.radius) * Math.min(1, dt * 7)
    const { x, y, radius } = portal
    if (!target && radius < 4) {
      this.portal = null
      return
    }
    const t = this.time
    const scene = this.settings.portal
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.clip()
    const sky = ctx.createLinearGradient(0, y - radius, 0, y + radius)
    const stops = { space: ['#05041a', '#2a0f5c'], ocean: ['#0aa3c2', '#021833'], sunset: ['#2b1055', '#ff8a3d'] }[scene]
    sky.addColorStop(0, stops[0])
    sky.addColorStop(1, stops[1])
    ctx.fillStyle = sky
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    ctx.fillStyle = '#fff'
    for (let i = 0; i < 90; i++) {
      // Deterministic pseudo-random positions so the scenery holds still while drifting.
      const a = (Math.sin(i * 12.9898) * 43758.5453) % 1
      const b = (Math.sin(i * 78.233) * 12543.123) % 1
      const px = x + (((Math.abs(a) * 2 + t * (scene === 'space' ? 0.02 : 0.05) * (1 + (i % 3))) % 2) - 1) * radius
      const rise = scene === 'ocean' ? (((Math.abs(b) * 2 - t * 0.15) % 2) + 2) % 2 : Math.abs(b) * 2
      const py = y + (rise - 1) * radius
      ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * 2 + i))
      ctx.beginPath()
      ctx.arc(px, py, scene === 'ocean' ? 1 + (i % 5) : scene === 'space' ? 0.6 + (i % 4) * 0.5 : i % 9 ? 0 : 1.5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    if (scene === 'sunset') {
      ctx.fillStyle = '#ffd23f'
      ctx.beginPath()
      ctx.arc(x, y + radius * 0.25, radius * 0.32, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#1b0b30'
      ctx.beginPath()
      ctx.moveTo(x - radius, y + radius)
      for (let i = 0; i <= 8; i++) ctx.lineTo(x - radius + (radius / 4) * i, y + radius * (i % 2 ? 0.25 : 0.6))
      ctx.lineTo(x + radius, y + radius)
      ctx.fill()
    }
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = ['#ffb703', '#20d5ff', '#b96bff'][i % 3]
      ctx.shadowColor = ctx.strokeStyle
      ctx.shadowBlur = 24
      ctx.lineWidth = 7 - i
      const spin = t * (i % 2 ? -2.4 : 3) + i
      ctx.beginPath()
      ctx.arc(x, y, radius + i * 3, spin, spin + Math.PI * 1.4)
      ctx.stroke()
    }
    ctx.restore()
  }

  private drawTrails(ctx: CanvasRenderingContext2D) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    this.trails.points = this.trails.points.map((points, hand) => {
      const recent = points.filter((p) => this.time - p.t < 0.7)
      for (let i = 1; i < recent.length; i++) {
        const fresh = 1 - (this.time - recent[i].t) / 0.7
        ctx.strokeStyle = `hsla(${(this.time * 160 + i * 8 + hand * 140) % 360}, 95%, 65%, ${fresh})`
        ctx.lineWidth = 4 + fresh * 18
        ctx.beginPath()
        ctx.moveTo(recent[i - 1].x, recent[i - 1].y)
        ctx.lineTo(recent[i].x, recent[i].y)
        ctx.stroke()
      }
      return recent
    })
    ctx.restore()
  }

  private drawEnergy(ctx: CanvasRenderingContext2D) {
    if (!this.energy) return
    const { x, y, charge } = this.energy
    const radius = (24 + 56 * charge) * (1 + Math.sin(this.time * 18) * 0.07)
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius * 1.8)
    gradient.addColorStop(0, '#ffffff')
    gradient.addColorStop(0.3, '#7ee8ff')
    gradient.addColorStop(0.6, 'rgba(124, 92, 255, 0.7)')
    gradient.addColorStop(1, 'rgba(124, 92, 255, 0)')
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(x, y, radius * 1.8, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    for (let i = 0; i < 3; i++) this.zap(ctx, { x, y }, { x: x + rand(-radius, radius) * 1.8, y: y + rand(-radius, radius) * 1.8 }, '#bdf3ff', 2)
  }

  private drawBeam(ctx: CanvasRenderingContext2D) {
    if (!this.beam) return
    const { from, to } = this.beam
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    ctx.shadowColor = '#20d5ff'
    ctx.shadowBlur = 30
    for (const [width, color] of [[22, 'rgba(32,213,255,0.25)'], [9, 'rgba(126,232,255,0.8)'], [3, '#ffffff']] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width * (1 + Math.sin(this.time * 30) * 0.15)
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()
    }
    ctx.restore()
  }

  /** A jagged bolt between two points. */
  private zap(ctx: CanvasRenderingContext2D, from: Point, to: Point, color: string, width: number) {
    let points = [from, to]
    for (let depth = 0; depth < 4; depth++) {
      points = points.flatMap((p, i) => {
        if (i === points.length - 1) return [p]
        const m = mid({ ...p, z: 0 }, { ...points[i + 1], z: 0 })
        const jitter = dist2({ ...p, z: 0 }, { ...points[i + 1], z: 0 }) * 0.22
        return [p, { x: m.x + rand(-jitter, jitter), y: m.y + rand(-jitter, jitter) }]
      })
    }
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = color
    ctx.shadowColor = color
    ctx.shadowBlur = 18
    ctx.lineWidth = width
    ctx.beginPath()
    points.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x, p.y))
    ctx.stroke()
    ctx.restore()
  }

  private drawBolts(ctx: CanvasRenderingContext2D) {
    if (!this.bolts || this.time > this.bolts.until) return
    const { from } = this.bolts
    for (let i = 0; i < 5; i++) {
      this.zap(ctx, from, { x: rand(0, this.width), y: i < 3 ? 0 : this.height }, pick(['#39ff14', '#ff2bd6', '#20d5ff']), rand(2, 6))
    }
  }

  clear() {
    this.particles.clear()
    this.rockets = []
    this.fountain = this.energy = this.portal = this.beam = this.bolts = this.banner = null
    this.rain = this.flash = 0
    this.trails = { until: 0, points: [[], []] }
    this.current = { name: 'None', until: Infinity }
  }
}
