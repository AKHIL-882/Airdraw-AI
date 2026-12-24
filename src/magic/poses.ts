import { clamp01, dist2, mid, segmentsCross, type HandFeatures, type Vec } from './features'

export interface Match {
  id: string
  confidence: number
  /** Where on screen the effect should appear. */
  at: Vec
}

/** How well a distance (in palm units) satisfies "close": 1 when touching, 0 at twice the limit. */
const near = (d: number, limit: number) => clamp01(1.5 - d / limit / 1.25)

const out = (f: HandFeatures, i: number) => f.ext[i]
const curled = (f: HandFeatures, i: number) => 1 - f.ext[i]
const all = (...scores: number[]) => Math.min(...scores)

const BUILTIN: Record<string, string> = {
  Closed_Fist: 'fist', Open_Palm: 'openPalm', Pointing_Up: 'point', Thumb_Down: 'thumbsDown',
  Thumb_Up: 'thumbsUp', Victory: 'peace', ILoveYou: 'iLoveYou',
}

/** Thumb tip crossing (or nearly crossing) another fingertip, with that fingertip held away from the palm. */
function fingerCross(f: HandFeatures, tip: number) {
  const p = f.hand.points
  const crosses = segmentsCross(p[2], p[3], p[tip - 2], p[tip - 1]) || segmentsCross(p[3], p[4], p[tip - 2], p[tip - 1]) ||
    segmentsCross(p[3], p[4], p[tip - 1], p[tip]) || segmentsCross(p[2], p[3], p[tip - 1], p[tip])
  const reach = dist2(p[tip], p[0]) / f.size
  return crosses && dist2(p[4], p[tip]) / f.size < 0.65 && reach > (tip === 8 ? 1.15 : 0.95)
}

export function singleHand(f: HandFeatures): Match | null {
  const p = f.hand.points
  const tips = dist2(p[4], p[8]) / f.size
  const reach = dist2(p[8], p[0]) / f.size
  const lastThree = (score: (f: HandFeatures, i: number) => number) => all(score(f, 2), score(f, 3), score(f, 4))
  const thumbDir = { x: p[4].x - p[2].x, y: p[4].y - p[2].y }
  const vertical = Math.abs(thumbDir.y) > Math.abs(thumbDir.x) * 1.1
  const match = (id: string, confidence: number, at: Vec = f.center): Match => ({ id, confidence, at })

  // Contact shapes first: they are more specific than finger counting.
  if (lastThree(curled) > 0.5 && fingerCross(f, 8)) return match('fingerHeart', 0.6 + 0.4 * lastThree(curled), mid(p[4], p[8]))
  if (all(curled(f, 1), curled(f, 2), curled(f, 3)) > 0.5 && fingerCross(f, 20)) return match('miniHeart', 0.8, mid(p[4], p[20]))
  if (tips < 0.3 && lastThree(out) > 0.5) return match('ok', all(near(tips, 0.3), lastThree(out)), mid(p[4], p[8]))
  if (tips < 0.25 && reach > 1.2 && lastThree(curled) > 0.5) return match('pinch', all(near(tips, 0.25), lastThree(curled)), mid(p[4], p[8]))

  const candidates: Match[] = [
    match('openPalm', all(out(f, 0), out(f, 1), out(f, 2), out(f, 3), out(f, 4))),
    match('fist', all(curled(f, 1), curled(f, 2), curled(f, 3), curled(f, 4), curled(f, 0) * 0.5 + 0.5)),
    match('iLoveYou', all(out(f, 0), out(f, 1), curled(f, 2), curled(f, 3), out(f, 4))),
    match('rock', all(curled(f, 0), out(f, 1), curled(f, 2), curled(f, 3), out(f, 4)), mid(p[8], p[20])),
    match('peace', all(out(f, 1), out(f, 2), curled(f, 3), curled(f, 4)), mid(p[8], p[12])),
    match('point', all(out(f, 1), curled(f, 2), curled(f, 3), curled(f, 4)), p[8]),
  ]
  if (vertical) {
    const up = thumbDir.y < 0
    const score = all(out(f, 0), curled(f, 1), curled(f, 2), curled(f, 3), curled(f, 4))
    candidates.push(match(up ? 'thumbsUp' : 'thumbsDown', score * 1.02, p[4]))
  }
  let best = candidates.reduce((a, b) => (b.confidence > a.confidence ? b : a))

  // Blend in MediaPipe's built-in classifier where it has a matching category.
  const builtin = f.hand.builtin && BUILTIN[f.hand.builtin.name]
  if (builtin && f.hand.builtin!.score > Math.max(best.confidence, 0.5)) {
    best = match(builtin, f.hand.builtin!.score, builtin === 'point' ? p[8] : f.center)
  }
  return best.confidence > 0.3 ? best : null
}

export function twoHands(a: HandFeatures, b: HandFeatures): Match | null {
  const size = (a.size + b.size) / 2
  const pa = a.hand.points
  const pb = b.hand.points
  const d = (i: number, j = i) => dist2(pa[i], pb[j]) / size
  const center = mid(a.center, b.center)

  // Namaste: palms pressed together with fingers pointing up.
  const upright = (f: HandFeatures) => f.hand.points[0].y - f.hand.points[12].y > f.size * 1.2
  const straight = (f: HandFeatures) => all(out(f, 1), out(f, 2), out(f, 3))
  if (upright(a) && upright(b) && d(12) < 0.55 && d(0) < 1.1 && straight(a) > 0.5 && straight(b) > 0.5) {
    return { id: 'namaste', confidence: all(near(d(12), 0.55), straight(a), straight(b)), at: center }
  }

  // Hearts: index tips meet at the top, thumb tips meet below them.
  const top = mid(pa[8], pb[8])
  const bottom = mid(pa[4], pb[4])
  const opening = (bottom.y - top.y) / size
  if (d(8) < 0.55 && d(4) < 0.65 && opening > 0.3) {
    const contact = all(near(d(8), 0.55), near(d(4), 0.65))
    const tucked = all(curled(a, 2), curled(a, 3), curled(b, 2), curled(b, 3))
    const id = tucked > 0.5 ? 'thumbIndexHeart' : opening > 1.35 ? 'heartFrame' : 'twoHandHeart'
    return { id, confidence: 0.5 + 0.5 * contact, at: mid(top, bottom) }
  }

  const one = singleHand(a)
  const two = singleHand(b)
  if (one?.id === 'fingerHeart' && two?.id === 'fingerHeart') {
    return { id: 'doubleHeart', confidence: all(one.confidence, two.confidence), at: center }
  }
  return null
}

/** Both open hands held high on the screen. */
export function handsUp(a: HandFeatures, b: HandFeatures, screenHeight: number): Match | null {
  const open = (f: HandFeatures) => all(out(f, 1), out(f, 2), out(f, 3), out(f, 4))
  const high = a.center.y < screenHeight * 0.45 && b.center.y < screenHeight * 0.45
  const score = all(open(a), open(b))
  return high && score > 0.5 ? { id: 'handsUp', confidence: score, at: mid(a.center, b.center) } : null
}
