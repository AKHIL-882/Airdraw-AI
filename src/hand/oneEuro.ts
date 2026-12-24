/** One Euro filter: heavy smoothing when slow (less jitter), light when fast (less lag). */
export class OneEuro {
  private x: number | null = null
  private dx = 0
  private t = 0

  constructor(
    private readonly minCutoff = 1.4,
    private readonly beta = 0.008,
  ) {}

  private alpha(cutoff: number, dt: number) {
    return 1 / (1 + 1 / (2 * Math.PI * cutoff * dt))
  }

  filter(value: number, timeMs: number): number {
    if (this.x === null) {
      this.x = value
      this.t = timeMs
      return value
    }
    const dt = Math.max((timeMs - this.t) / 1000, 1e-3)
    this.t = timeMs
    this.dx += this.alpha(1, dt) * ((value - this.x) / dt - this.dx)
    this.x += this.alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (value - this.x)
    return this.x
  }

  reset() {
    this.x = null
    this.dx = 0
  }
}
