export interface Point {
  x: number
  y: number
  z?: number
}

export type Gesture = 'draw' | 'palm' | 'idle'

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0))

/** A finger is extended when its tip is clearly farther from the wrist than its middle joint. Rotation and handedness independent. */
function extended(hand: Point[], tip: number, pip: number): boolean {
  return dist(hand[tip], hand[0]) > dist(hand[pip], hand[0]) * 1.12
}

/** Index alone = pen down. Open palm = pen up (hold to finish). Anything else = pen up. */
export function classifyGesture(hand: Point[]): Gesture {
  if (hand.length < 21) return 'idle'
  const index = extended(hand, 8, 6)
  const middle = extended(hand, 12, 10)
  const ring = extended(hand, 16, 14)
  const pinky = extended(hand, 20, 18)
  if (index && middle && ring && pinky) return 'palm'
  if (index && !middle && !ring) return 'draw'
  return 'idle'
}

/** Requires a few consecutive frames before changing state, so one noisy frame cannot break a stroke. */
export class GestureDebouncer {
  private current: Gesture = 'idle'
  private candidate: Gesture = 'idle'
  private count = 0

  constructor(private readonly frames = 3) {}

  push(next: Gesture): Gesture {
    if (next === this.current) {
      this.count = 0
      return this.current
    }
    this.count = next === this.candidate ? this.count + 1 : 1
    this.candidate = next
    if (this.count >= this.frames) {
      this.current = next
      this.count = 0
    }
    return this.current
  }

  reset() {
    this.current = this.candidate = 'idle'
    this.count = 0
  }
}
