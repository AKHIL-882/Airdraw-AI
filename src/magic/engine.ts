import { matchCustom, vectorize, type CustomGesture } from './custom'
import { describe, type Hand, type HandFeatures, type Vec } from './features'
import { MotionDetector } from './motion'
import { handsUp, singleHand, twoHands, type Match } from './poses'

export interface EngineOptions {
  /** 0 strict and slow, 1 eager. */
  sensitivity: number
  disabled: Set<string>
  custom: CustomGesture[]
  screenHeight: number
}

export interface EngineFrame {
  features: HandFeatures[]
  /** What the camera currently sees, whether or not it has triggered yet. */
  current: Match | null
  /** A static pose that has been stable long enough, for as long as it stays. */
  held: (Match & { duration: number }) | null
  /** Gestures that fired on this frame. Each fires once per performance. */
  triggered: Match[]
}

const COOLDOWN_MS = 1500
/** Detection can drop for a few frames without ending a pose. */
const GAP_MS = 180

export class GestureEngine {
  private motion = new MotionDetector()
  private pose: { id: string; since: number; seen: number; fired: boolean; match: Match } | null = null
  private lastFired = new Map<string, number>()
  private quietUntil = 0

  update(hands: Hand[], t: number, options: EngineOptions): EngineFrame {
    const features = hands.map(describe)
    const enabled = (id: string) => !options.disabled.has(id)
    const ready = (id: string) => t - (this.lastFired.get(id) ?? -Infinity) >= COOLDOWN_MS
    const triggered: Match[] = []

    for (const event of this.motion.update(features, t)) {
      if (!enabled(event.id) || !ready(event.id)) continue
      this.lastFired.set(event.id, t)
      // The pose at the end of a movement (open hands after BOOM) must not fire too.
      this.quietUntil = t + 900
      this.pose = null
      triggered.push(event)
    }

    const current = this.classify(features, hands, options)
    const threshold = 0.72 - options.sensitivity * 0.3
    const candidate = current && current.confidence >= threshold && enabled(current.id) ? current : null

    if (candidate && this.pose?.id === candidate.id) {
      this.pose.seen = t
      this.pose.match = candidate
    } else if (candidate) {
      this.pose = { id: candidate.id, since: t, seen: t, fired: false, match: candidate }
    } else if (this.pose && t - this.pose.seen > GAP_MS) {
      this.pose = null
    }

    let held: EngineFrame['held'] = null
    const holdFor = 500 - options.sensitivity * 350
    if (this.pose && t - this.pose.since >= holdFor && t >= this.quietUntil) {
      held = { ...this.pose.match, duration: t - this.pose.since - holdFor }
      if (!this.pose.fired && ready(this.pose.id)) {
        this.pose.fired = true
        this.lastFired.set(this.pose.id, t)
        triggered.push(this.pose.match)
      }
    }
    return { features, current, held, triggered }
  }

  private classify(features: HandFeatures[], hands: Hand[], options: EngineOptions): Match | null {
    if (!features.length) return null
    // The user's own gestures win over built-in ones.
    if (options.custom.length) {
      const found = matchCustom(vectorize(hands), options.custom)
      if (found) return { id: `custom:${found.gesture.id}`, confidence: found.confidence, at: features[0].center }
    }
    if (features.length === 2) {
      const [a, b] = features
      const pair = twoHands(a, b) ?? handsUp(a, b, options.screenHeight)
      if (pair) return pair
    }
    const best = features
      .map((f) => ({ f, match: singleHand(f) }))
      .filter((c): c is { f: HandFeatures; match: Match } => !!c.match)
      .sort((a, b) => b.match.confidence - a.match.confidence)[0]
    if (!best) return null
    // A moving open hand is a wave or a clap in progress, not a still palm.
    if (best.match.id === 'openPalm' && this.motion.speed(best.f) > 1.6) return null
    return best.match
  }
}

export type { Match, Vec }
