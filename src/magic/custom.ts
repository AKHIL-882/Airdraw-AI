import type { EffectId } from './catalog'
import { dist2, type Hand } from './features'

export interface CustomGesture {
  id: string
  name: string
  effect: EffectId
  samples: number[][]
}

/**
 * Position and size independent description of one or two hands. A single left hand is mirrored,
 * so a gesture recorded with one hand also works with the other.
 */
export function vectorize(hands: Hand[]): number[] {
  const sorted = [...hands].sort((a, b) => a.points[0].x - b.points[0].x).slice(0, 2)
  if (!sorted.length) return []
  const size = Math.max(dist2(sorted[0].points[0], sorted[0].points[9]), 1)
  const flip = sorted.length === 1 && sorted[0].side === 'Left' ? -1 : 1
  const vector = sorted.flatMap((hand) => {
    const wrist = hand.points[0]
    const own = Math.max(dist2(wrist, hand.points[9]), 1)
    return hand.points.slice(1).flatMap((p) => [((p.x - wrist.x) / own) * flip, (p.y - wrist.y) / own])
  })
  if (sorted.length === 2) {
    // Where the second hand is relative to the first.
    vector.push((sorted[1].points[0].x - sorted[0].points[0].x) / size, (sorted[1].points[0].y - sorted[0].points[0].y) / size)
  }
  return vector
}

/** Root mean square distance per value. Vectors for different hand counts never match. */
function distance(a: number[], b: number[]) {
  if (a.length !== b.length || !a.length) return Infinity
  return Math.sqrt(a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0) / a.length)
}

/** Nearest neighbours: confidence falls from 1 (identical) to 0 (very different). */
export function matchCustom(vector: number[], gestures: CustomGesture[]): { gesture: CustomGesture; confidence: number } | null {
  let best: { gesture: CustomGesture; confidence: number } | null = null
  for (const gesture of gestures) {
    const nearest = gesture.samples.map((s) => distance(vector, s)).sort((a, b) => a - b).slice(0, 3)
    if (!nearest.length) continue
    const mean = nearest.reduce((a, b) => a + b, 0) / nearest.length
    const confidence = Math.max(0, 1 - mean / 0.6)
    if (!best || confidence > best.confidence) best = { gesture, confidence }
  }
  return best && best.confidence > 0.4 ? best : null
}

const KEY = 'airdraw.gestures.v1'

export function loadCustom(): CustomGesture[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

export function saveCustom(gestures: CustomGesture[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(gestures))
    return true
  } catch {
    return false
  }
}
