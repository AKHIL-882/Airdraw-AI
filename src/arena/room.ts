/**
 * Authoritative rules for one battle room. The Cloudflare Worker and the offline practice mode both run
 * this, so clients only ever send intentions and never positions of hits, damage or scores.
 */
export const ARENA = { width: 1.6, height: 0.9 }
export const MAX_PLAYERS = 8
export const AVATARS = ['🦊', '🐼', '🐸', '🤖', '🐯', '🐙', '🦄', '🐧']
export const BALL_IDS = ['blue', 'fire', 'ice', 'thunder', 'rainbow', 'shadow']
export const RULES = {
  hp: 100,
  ammo: 8,
  reloadMs: 1200,
  fireMs: 300,
  chargeMs: 1500,
  waveMs: 8000,
  throwMs: 2000,
  respawnMs: 3000,
  matchMs: 120_000,
  winKos: 5,
  step: 0.06,
}

export type Mode = 'ffa' | 'team'
export type Phase = 'lobby' | 'playing' | 'over'
export type ShotKind = 'laser' | 'charged' | 'wave' | 'ball'

export interface Player {
  id: string
  name: string
  avatar: string
  team: 0 | 1
  bot: boolean
  x: number
  y: number
  hp: number
  kos: number
  score: number
  ammo: number
  shield: number
  shielding: boolean
  charging: boolean
  reloading: boolean
  down: boolean
  aimX: number
  aimY: number
}

export interface Shot {
  id: number
  from: string
  kind: ShotKind
  ball: string
  power: number
  x: number
  y: number
  vx: number
  vy: number
  r: number
}

export interface Snapshot {
  code: string
  mode: Mode
  phase: Phase
  host: string
  players: Player[]
  shots: Shot[]
  timeLeft: number
  winner: string
}

export type GameEvent =
  | { type: 'fire'; kind: ShotKind; from: string }
  | { type: 'hit' | 'block'; x: number; y: number; to: string; ball: string; kind: ShotKind }
  | { type: 'ko'; x: number; y: number; to: string; by: string }
  | { type: 'reload'; from: string }
  | { type: 'over'; winner: string }

export type ClientMessage =
  | { t: 'start' }
  | { t: 'mode'; mode: Mode }
  | { t: 'bot' }
  | { t: 'aim'; x: number; y: number }
  | { t: 'move'; dx: number; dy: number }
  | { t: 'fire' }
  | { t: 'charge' }
  | { t: 'release' }
  | { t: 'wave' }
  | { t: 'throw'; ball: string; power: number }
  | { t: 'shield'; on: boolean }
  | { t: 'reload' }

export type ServerMessage =
  | { t: 'welcome'; you: string }
  | { t: 'state'; state: Snapshot; events: GameEvent[] }
  | { t: 'error'; message: string }

interface Timers {
  fire: number
  wave: number
  throw: number
  reloadDone: number
  chargeStart: number
  respawn: number
  think: number
}

const clamp = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, min), max) : min)

export const cleanName = (name: unknown) =>
  String(name ?? '')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .trim()
    .slice(0, 16) || 'Player'

export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/

export function newRoomCode(random: (n: number) => Uint32Array = (n) => crypto.getRandomValues(new Uint32Array(n))) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return [...random(6)].map((v) => alphabet[v % alphabet.length]).join('')
}

export class Room {
  mode: Mode = 'ffa'
  phase: Phase = 'lobby'
  host = ''
  winner = ''
  private players = new Map<string, Player>()
  private timers = new Map<string, Timers>()
  private shots: Shot[] = []
  private events: GameEvent[] = []
  private nextShot = 1
  private nextBot = 1
  private endsAt = 0
  private last = 0

  readonly code: string
  private random: () => number

  constructor(code: string, random: () => number = Math.random) {
    this.code = code
    this.random = random
  }

  get size() {
    return this.players.size
  }

  /** Number of people, not counting bots. */
  get humans() {
    return [...this.players.values()].filter((p) => !p.bot).length
  }

  join(id: string, name: unknown, avatar: unknown, bot = false): string | null {
    if (this.players.size >= MAX_PLAYERS) return 'This room is full.'
    const teams = [...this.players.values()].filter((p) => p.team === 0).length
    const player: Player = {
      id,
      name: cleanName(name),
      avatar: AVATARS.includes(avatar as string) ? (avatar as string) : AVATARS[0],
      team: teams <= this.players.size / 2 ? 0 : 1,
      bot,
      x: 0,
      y: 0,
      hp: RULES.hp,
      kos: 0,
      score: 0,
      ammo: RULES.ammo,
      shield: 100,
      shielding: false,
      charging: false,
      reloading: false,
      down: false,
      aimX: ARENA.width / 2,
      aimY: ARENA.height / 2,
    }
    this.players.set(id, player)
    this.timers.set(id, { fire: 0, wave: 0, throw: 0, reloadDone: 0, chargeStart: 0, respawn: 0, think: 0 })
    if (!this.host && !bot) this.host = id
    this.place(player)
    return null
  }

  leave(id: string) {
    this.players.delete(id)
    this.timers.delete(id)
    this.shots = this.shots.filter((s) => s.from !== id)
    if (this.host === id) this.host = [...this.players.values()].find((p) => !p.bot)?.id ?? ''
  }

  handle(id: string, message: ClientMessage, now: number) {
    const p = this.players.get(id)
    const t = this.timers.get(id)
    if (!p || !t || typeof message !== 'object' || !message) return

    if (message.t === 'start' || message.t === 'mode' || message.t === 'bot') {
      if (id !== this.host || this.phase === 'playing') return
      if (message.t === 'mode') {
        if (message.mode !== 'ffa' && message.mode !== 'team') return
        this.mode = message.mode
        this.arrange()
      } else if (message.t === 'bot') {
        const n = this.nextBot++
        this.join(`bot${n}`, `Bot ${n}`, AVATARS[(n + 2) % AVATARS.length], true)
        this.arrange()
      } else this.start(now)
      return
    }
    if (message.t === 'aim') {
      p.aimX = clamp(message.x, 0, ARENA.width)
      p.aimY = clamp(message.y, 0, ARENA.height)
      return
    }
    if (this.phase !== 'playing' || p.down) return

    switch (message.t) {
      case 'move': {
        const half = this.mode === 'team'
        const minX = half && p.team === 1 ? ARENA.width / 2 + 0.06 : 0.06
        const maxX = half && p.team === 0 ? ARENA.width / 2 - 0.06 : ARENA.width - 0.06
        p.x = clamp(p.x + clamp(message.dx, -1, 1) * RULES.step, minX, maxX)
        p.y = clamp(p.y + clamp(message.dy, -1, 1) * RULES.step, 0.08, ARENA.height - 0.08)
        break
      }
      case 'fire':
        if (p.shielding || p.reloading || p.ammo < 1 || now < t.fire) return
        p.ammo--
        t.fire = now + RULES.fireMs
        this.shoot(p, 'laser', 8, 1.5, 0.012)
        break
      case 'charge':
        if (p.shielding || p.reloading || p.ammo < 2 || p.charging) return
        p.charging = true
        t.chargeStart = now
        break
      case 'release': {
        if (!p.charging) return
        p.charging = false
        const k = clamp((now - t.chargeStart) / RULES.chargeMs, 0, 1)
        p.ammo -= 2
        this.shoot(p, 'charged', 10 + 25 * k, 1.2, 0.018 + 0.03 * k)
        break
      }
      case 'wave':
        if (now < t.wave) return
        t.wave = now + RULES.waveMs
        this.shoot(p, 'wave', 25, 0.8, 0.14)
        break
      case 'throw':
        if (now < t.throw || !BALL_IDS.includes(message.ball)) return
        t.throw = now + RULES.throwMs
        this.shoot(p, 'ball', 12 + 23 * clamp(message.power, 0, 1), 0.9, 0.03 + 0.03 * clamp(message.power, 0, 1), message.ball)
        break
      case 'shield':
        p.shielding = message.on === true && p.shield > 10
        if (p.shielding) p.charging = false
        break
      case 'reload':
        if (p.reloading || p.ammo >= RULES.ammo) return
        p.reloading = true
        p.charging = false
        t.reloadDone = now + RULES.reloadMs
        this.events.push({ type: 'reload', from: id })
        break
    }
  }

  /** Advances the simulation and returns what happened since the previous call. */
  tick(now: number): GameEvent[] {
    const dt = Math.min(Math.max(now - this.last, 0), 100) / 1000
    this.last = now
    if (this.phase === 'playing') {
      for (const p of this.players.values()) {
        const t = this.timers.get(p.id)!
        if (p.down && now >= t.respawn) {
          Object.assign(p, { down: false, hp: RULES.hp, ammo: RULES.ammo, shield: 100 })
        }
        if (p.reloading && now >= t.reloadDone) {
          p.reloading = false
          p.ammo = RULES.ammo
        }
        p.shield = clamp(p.shield + (p.shielding ? -35 : 12) * dt, 0, 100)
        if (p.shield <= 0) p.shielding = false
        if (p.bot && !p.down) this.think(p, t, now)
      }
      this.moveShots(dt, now)
      if (now >= this.endsAt) this.finish()
    }
    return this.events.splice(0)
  }

  snapshot(now: number): Snapshot {
    return {
      code: this.code,
      mode: this.mode,
      phase: this.phase,
      host: this.host,
      players: [...this.players.values()].map((p) => ({ ...p })),
      shots: this.shots.map((s) => ({ ...s })),
      timeLeft: this.phase === 'playing' ? Math.max(0, this.endsAt - now) : 0,
      winner: this.winner,
    }
  }

  private start(now: number) {
    if (this.players.size < 2) return
    this.phase = 'playing'
    this.winner = ''
    this.shots = []
    this.endsAt = now + RULES.matchMs
    this.last = now
    for (const p of this.players.values()) {
      Object.assign(p, { hp: RULES.hp, kos: 0, score: 0, ammo: RULES.ammo, shield: 100, shielding: false, charging: false, reloading: false, down: false })
      Object.assign(this.timers.get(p.id)!, { fire: 0, wave: 0, throw: 0, reloadDone: 0, respawn: 0, think: now + 1000 })
    }
    this.arrange()
  }

  private arrange() {
    const counts = [0, 0]
    let i = 0
    for (const p of this.players.values()) {
      p.team = (i++ % 2) as 0 | 1
      this.place(p, counts[p.team]++)
    }
  }

  private place(p: Player, row = Math.floor((this.players.size - 1) / 2)) {
    p.x = p.team === 0 ? 0.18 + (row % 2) * 0.2 : ARENA.width - 0.18 - (row % 2) * 0.2
    p.y = 0.2 + ((row * 0.27) % 0.65)
    p.aimX = ARENA.width - p.x
    p.aimY = p.y
  }

  private shoot(p: Player, kind: ShotKind, power: number, speed: number, r: number, ball = 'blue') {
    const dx = p.aimX - p.x
    const dy = p.aimY - p.y
    const length = Math.hypot(dx, dy) || 1
    this.shots.push({ id: this.nextShot++, from: p.id, kind, ball, power, x: p.x, y: p.y, vx: (dx / length) * speed, vy: (dy / length) * speed, r })
    if (this.shots.length > 60) this.shots.shift()
    this.events.push({ type: 'fire', kind, from: p.id })
  }

  private moveShots(dt: number, now: number) {
    this.shots = this.shots.filter((shot) => {
      const owner = this.players.get(shot.from)
      // Small steps so fast shots cannot skip over a player.
      const steps = Math.max(1, Math.ceil((Math.hypot(shot.vx, shot.vy) * dt) / 0.02))
      for (let i = 0; i < steps; i++) {
        shot.x += (shot.vx * dt) / steps
        shot.y += (shot.vy * dt) / steps
        for (const p of this.players.values()) {
          if (p.id === shot.from || p.down || (this.mode === 'team' && p.team === owner?.team)) continue
          if (Math.hypot(p.x - shot.x, p.y - shot.y) > 0.05 + shot.r) continue
          this.strike(shot, p, now)
          return false
        }
      }
      return shot.x > -0.2 && shot.x < ARENA.width + 0.2 && shot.y > -0.2 && shot.y < ARENA.height + 0.2
    })
  }

  private strike(shot: Shot, target: Player, now: number) {
    const at = { x: target.x, y: target.y, to: target.id, ball: shot.ball, kind: shot.kind }
    if (target.shielding) {
      target.shield = Math.max(0, target.shield - shot.power)
      this.events.push({ type: 'block', ...at })
      return
    }
    const damage = Math.min(target.hp, Math.round(shot.power))
    target.hp -= damage
    const by = this.players.get(shot.from)
    if (by) by.score += damage
    this.events.push({ type: 'hit', ...at })
    if (target.hp > 0) return
    Object.assign(target, { down: true, shielding: false, charging: false, reloading: false })
    this.timers.get(target.id)!.respawn = now + RULES.respawnMs
    if (by) {
      by.kos++
      by.score += 50
    }
    this.events.push({ type: 'ko', x: target.x, y: target.y, to: target.id, by: shot.from })
    if (this.total(by) >= RULES.winKos) this.finish()
  }

  private total(p: Player | undefined, key: 'kos' | 'score' = 'kos') {
    if (!p) return 0
    if (this.mode === 'ffa') return p[key]
    return [...this.players.values()].filter((o) => o.team === p.team).reduce((sum, o) => sum + o[key], 0)
  }

  private finish() {
    if (this.phase !== 'playing') return
    this.phase = 'over'
    this.shots = []
    const ranked = [...this.players.values()].sort((a, b) => this.total(b, 'score') - this.total(a, 'score'))
    const [first] = ranked
    const rival = ranked.find((p) => (this.mode === 'team' ? p.team !== first.team : p !== first))
    const draw = rival && this.total(rival, 'score') === this.total(first, 'score')
    this.winner = draw ? 'draw' : this.mode === 'team' ? `team${first.team}` : first.id
    this.events.push({ type: 'over', winner: this.winner })
  }

  private think(p: Player, t: Timers, now: number) {
    if (now < t.think) return
    t.think = now + 500 + this.random() * 700
    const enemies = [...this.players.values()].filter((o) => o !== p && !o.down && (this.mode === 'ffa' || o.team !== p.team))
    const target = enemies[Math.floor(this.random() * enemies.length)]
    if (!target) return
    p.shielding = false
    const roll = this.random()
    // Deliberately imperfect aim.
    this.handle(p.id, { t: 'aim', x: target.x + (this.random() - 0.5) * 0.3, y: target.y + (this.random() - 0.5) * 0.3 }, now)
    if (p.ammo < 2) this.handle(p.id, { t: 'reload' }, now)
    else if (roll < 0.55) this.handle(p.id, { t: 'fire' }, now)
    else if (roll < 0.65) this.handle(p.id, { t: 'throw', ball: BALL_IDS[Math.floor(this.random() * BALL_IDS.length)], power: this.random() }, now)
    else if (roll < 0.75) this.handle(p.id, { t: 'shield', on: true }, now)
    else this.handle(p.id, { t: 'move', dx: this.random() * 2 - 1, dy: this.random() * 2 - 1 }, now)
  }
}
