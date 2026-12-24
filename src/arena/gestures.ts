import { describe, dist2, type Hand } from '../magic/features'

export type BlasterShape = 'gun' | 'point' | 'pinch' | 'palm' | 'fist' | 'other'

export function shapeOf(hand: Hand): BlasterShape {
  const f = describe(hand)
  // Extension is 0 to 1; a finger counts as straight past halfway.
  const [thumb, index, middle, ring, pinky] = f.ext.map((v) => v > 0.5)
  const curled = !middle && !ring && !pinky
  if (dist2(hand.points[4], hand.points[8]) < f.size * 0.32 && (middle || ring || index)) return 'pinch'
  if (index && middle && ring && pinky) return 'palm'
  if (index && curled) return thumb ? 'gun' : 'point'
  if (!index && curled) return 'fist'
  return 'other'
}

export type BlasterAction =
  | { type: 'aim'; x: number; y: number }
  | { type: 'fire' | 'charge' | 'release' | 'reload' | 'wave' }
  | { type: 'shield'; on: boolean }

const STABLE_FRAMES = 3

/**
 * Turns hand shapes into game actions. Finger gun arms the blaster and dropping the thumb fires it;
 * pinch charges and releasing shoots; open palm shields; fist reloads; two palms pushed forward send a wave.
 */
export class BlasterDetector {
  shape: BlasterShape = 'other'
  armed = false
  private pending: BlasterShape = 'other'
  private frames = 0
  private sizes: { t: number; size: number }[] = []
  private waveAt = 0

  update(hands: Hand[], t: number): BlasterAction[] {
    const actions: BlasterAction[] = []
    const shapes = hands.map(shapeOf)

    if (hands.length === 2) {
      const size = (describe(hands[0]).size + describe(hands[1]).size) / 2
      const apart = dist2(describe(hands[0]).center, describe(hands[1]).center) > size * 3.2
      if (apart && shapes.every((s) => s === 'palm')) {
        // The previous sample always counts, so slow devices that analyse few frames can still register a push.
          this.sizes = [...this.sizes.filter((p, i) => t - p.t <= 500 || (i === this.sizes.length - 1 && t - p.t < 1500)), { t, size }]
        if (size / Math.min(...this.sizes.map((p) => p.size)) > 1.24 && t > this.waveAt) {
          this.waveAt = t + 1500
          this.sizes = []
          actions.push({ type: 'wave' })
        }
      } else this.sizes = []
    } else this.sizes = []

    const hand = hands[0]
    const next = shapes[0] ?? 'other'
    if (next !== this.pending) {
      this.pending = next
      this.frames = 0
    }
    if (++this.frames >= STABLE_FRAMES && next !== this.shape) {
      const previous = this.shape
      this.shape = next
      if (previous === 'palm') actions.push({ type: 'shield', on: false })
      if (previous === 'pinch') actions.push({ type: 'release' })
      if (next === 'palm') actions.push({ type: 'shield', on: true })
      if (next === 'pinch') actions.push({ type: 'charge' })
      if (next === 'fist') actions.push({ type: 'reload' })
      if (next === 'gun') this.armed = true
      else if (next === 'point' && this.armed && previous === 'gun') actions.push({ type: 'fire' })
      else if (next !== 'point') this.armed = false
    }
    if (hand && (this.shape === 'gun' || this.shape === 'point' || this.shape === 'pinch')) {
      // Aim along the finger, extended beyond the tip so the whole arena is reachable.
      const tip = hand.points[8]
      const base = hand.points[5]
      actions.push({ type: 'aim', x: tip.x + (tip.x - base.x) * 0.8, y: tip.y + (tip.y - base.y) * 0.8 })
    }
    return actions
  }
}
