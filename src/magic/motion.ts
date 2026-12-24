import { dist2, dist3, mid, type HandFeatures, type Vec } from './features'

interface Sample {
  t: number
  hands: HandFeatures[]
}

export interface MotionEvent {
  id: 'boom' | 'clap' | 'wave' | 'snap'
  confidence: number
  at: Vec
}

const openness = (f: HandFeatures) => (f.ext[1] + f.ext[2] + f.ext[3] + f.ext[4]) / 4

/** Recognizes gestures defined by movement, from a short history of frames. */
export class MotionDetector {
  private history: Sample[] = []
  private fists: { t: number; gap: number } | null = null
  private snapArmed = new Map<string, number>()
  private swings = new Map<string, { x: number; dir: number; turns: number[] }>()

  /** How fast a hand has been travelling recently (path length, so back-and-forth counts), in palm sizes per second. */
  speed(f: HandFeatures): number {
    const track = this.history.flatMap((s) => {
      const same = s.hands.find((h) => h.hand.side === f.hand.side)
      return same ? [{ t: s.t, center: same.center }] : []
    })
    const elapsed = track.length > 1 ? track[track.length - 1].t - track[0].t : 0
    if (elapsed < 50) return 0
    const path = track.slice(1).reduce((sum, p, i) => sum + dist2(p.center, track[i].center), 0)
    return path / f.size / (elapsed / 1000)
  }

  update(hands: HandFeatures[], t: number): MotionEvent[] {
    const events: MotionEvent[] = []
    const previous = this.history.at(-1)
    this.history = [...this.history.filter((s) => t - s.t < 300), { t, hands }]

    if (hands.length === 2) {
      const [a, b] = hands
      const size = (a.size + b.size) / 2
      const gap = dist2(a.center, b.center) / size
      const center = mid(a.center, b.center)

      // BOOM: two fists, then both hands open while moving apart.
      if (openness(a) < 0.3 && openness(b) < 0.3) this.fists = { t, gap }
      else if (this.fists && t - this.fists.t < 700 && openness(a) > 0.65 && openness(b) > 0.65 && gap - this.fists.gap > 1) {
        events.push({ id: 'boom', confidence: Math.min(openness(a), openness(b)), at: center })
        this.fists = null
      }

      // Clap: open hands closing on each other fast.
      const old = this.history.find((s) => s.hands.length === 2)!
      const oldGap = dist2(old.hands[0].center, old.hands[1].center) / size
      if (gap < 1.3 && oldGap - gap > 1 && openness(a) > 0.5 && openness(b) > 0.5) {
        events.push({ id: 'clap', confidence: 0.9, at: center })
        this.history = [{ t, hands }]
      }
    } else if (previous?.hands.length === 2) {
      // Touching hands often merge into one detection, so losing one mid-approach also counts.
      const [a, b] = previous.hands
      const size = (a.size + b.size) / 2
      const gap = dist2(a.center, b.center) / size
      const first = this.history.find((s) => s.hands.length === 2)
      const closing = first ? dist2(first.hands[0].center, first.hands[1].center) / size - gap : 0
      if (gap < 2 && closing > 0.8 && openness(a) > 0.5 && openness(b) > 0.5) {
        events.push({ id: 'clap', confidence: 0.75, at: mid(a.center, b.center) })
        this.history = [{ t, hands }]
      }
    }

    for (const f of hands) {
      const side = f.hand.side
      const p = f.hand.points

      // Snap: thumb and middle finger touch, then the middle finger flicks down.
      const contact = dist3(p[4], p[12]) / f.size
      if (contact < 0.3 && f.ext[1] + f.ext[3] > 0.2) this.snapArmed.set(side, t)
      else {
        const armed = this.snapArmed.get(side)
        if (armed !== undefined && t - armed < 250 && contact > 0.75 && f.ext[2] < 0.35) {
          events.push({ id: 'snap', confidence: 0.85, at: p[12] })
          this.snapArmed.delete(side)
        }
      }

      // Wave: an open hand reversing direction several times.
      if (openness(f) < 0.6) {
        this.swings.delete(side)
        continue
      }
      const swing = this.swings.get(side) ?? { x: f.center.x, dir: 0, turns: [] }
      const dx = f.center.x - swing.x
      if (Math.abs(dx) > f.size * 0.35) {
        const dir = Math.sign(dx)
        if (swing.dir && dir !== swing.dir) swing.turns.push(t)
        swing.dir = dir
        swing.x = f.center.x
      }
      swing.turns = swing.turns.filter((turn) => t - turn < 1500)
      if (swing.turns.length >= 3) {
        events.push({ id: 'wave', confidence: 0.9, at: f.center })
        swing.turns = []
      }
      this.swings.set(side, swing)
    }
    return events
  }
}
