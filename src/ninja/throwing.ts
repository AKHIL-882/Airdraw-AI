/** Charge-and-throw detection from hand positions and apparent size (a single camera's only depth cue). */
export interface HandSample {
  x: number
  y: number
  /** Palm size in pixels: grows as the hand approaches the camera. */
  size: number
  fist: boolean
}

export interface ThrowState {
  phase: 'idle' | 'forming' | 'charging'
  /** Ball position between the hands. */
  x: number
  y: number
  /** 0 to 1 */
  charge: number
  pulled: boolean
}

export interface Thrown {
  x: number
  y: number
  charge: number
}

const FORM_MS = 300
const LOST_MS = 1200
const COOLDOWN_MS = 900

export class ThrowDetector {
  state: ThrowState = { phase: 'idle', x: 0, y: 0, charge: 0, pulled: false }
  private since = 0
  private seen = 0
  private last = 0
  private base = 0
  private readyAt = 0
  private sizes: { t: number; size: number }[] = []

  update(hands: HandSample[], t: number): Thrown | null {
    const dt = Math.min(t - this.last, 100) / 1000
    this.last = t
    const s = this.state
    const size = hands.reduce((sum, h) => sum + h.size, 0) / (hands.length || 1)
    const together =
      hands.length === 2 && !hands.every((h) => h.fist) && Math.hypot(hands[0].x - hands[1].x, hands[0].y - hands[1].y) / size < 3.2

    if (s.phase !== 'charging') {
      if (!together || t < this.readyAt) {
        s.phase = 'idle'
        return null
      }
      if (s.phase === 'idle') {
        s.phase = 'forming'
        this.since = t
      }
      this.place(hands)
      if (t - this.since >= FORM_MS) {
        s.phase = 'charging'
        s.charge = 0.15
        s.pulled = false
        this.base = size
        this.seen = t
        this.sizes = []
      }
      return null
    }

    // Charging: one remaining hand is enough to carry the ball.
    if (!hands.length) {
      if (t - this.seen > LOST_MS) this.cancel()
      return null
    }
    this.seen = t
    this.place(hands)
    if (size < this.base * 0.86) s.pulled = true
    s.charge = Math.min(1, s.charge + dt * (size < this.base * 0.86 ? 0.75 : 0.28))

    // The previous sample always counts, so slow devices that analyse few frames can still register a push.
    this.sizes = [...this.sizes.filter((p, i) => t - p.t <= 500 || (i === this.sizes.length - 1 && t - p.t < 1500)), { t, size }]
    const smallest = Math.min(...this.sizes.map((p) => p.size))
    // Throw: the hands rush toward the camera.
    if (size / smallest > 1.24) {
      const thrown = { x: s.x, y: s.y, charge: s.charge }
      this.cancel()
      this.readyAt = t + COOLDOWN_MS
      return thrown
    }
    return null
  }

  cancel() {
    this.state.phase = 'idle'
    this.state.charge = 0
    this.sizes = []
  }

  private place(hands: HandSample[]) {
    this.state.x = hands.reduce((sum, h) => sum + h.x, 0) / hands.length
    this.state.y = hands.reduce((sum, h) => sum + h.y, 0) / hands.length
  }
}
