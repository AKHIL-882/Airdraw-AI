export interface Vec {
  x: number
  y: number
  z: number
}

export interface Hand {
  side: 'Left' | 'Right'
  /** 21 landmarks in screen pixels (mirrored like the preview). z uses the same scale as x. */
  points: Vec[]
  /** Metric landmarks, independent of distance to the camera. Used for shape when available. */
  world?: Vec[]
  /** MediaPipe's built-in category, if it recognized one. */
  builtin?: { name: string; score: number }
}

export interface HandFeatures {
  hand: Hand
  /** Extension of thumb, index, middle, ring, pinky: 0 curled, 1 straight. */
  ext: [number, number, number, number, number]
  /** Palm size in screen pixels: the unit for all screen distances. */
  size: number
  center: Vec
}

export const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)
export const dist2 = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y)
export const dist3 = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const mid = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 })

/** Bend in degrees between segment a→b and segment b→c. 0 is straight. */
function bend(a: Vec, b: Vec, c: Vec) {
  const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
  const v = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z }
  const length = Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z) || 1
  return (Math.acos(Math.min(Math.max((u.x * v.x + u.y * v.y + u.z * v.z) / length, -1), 1)) * 180) / Math.PI
}

export function describe(hand: Hand): HandFeatures {
  const s = hand.world ?? hand.points
  const palm = dist3(s[0], s[9]) || 1
  // Sum of the two joint bends: under 40° is straight, over 130° is curled.
  const finger = (mcp: number) => clamp01((130 - (bend(s[mcp], s[mcp + 1], s[mcp + 2]) + bend(s[mcp + 1], s[mcp + 2], s[mcp + 3]))) / 90)
  // The thumb also has to stick out away from the palm.
  const thumbStraight = clamp01((100 - (bend(s[1], s[2], s[3]) + bend(s[2], s[3], s[4]))) / 60)
  const thumbAway = clamp01((dist3(s[4], s[5]) / palm - 0.45) / 0.35)
  const p = hand.points
  return {
    hand,
    ext: [Math.min(thumbStraight, thumbAway), finger(5), finger(9), finger(13), finger(17)],
    size: Math.max(dist2(p[0], p[9]), dist2(p[5], p[17]) * 1.2, 1),
    center: { x: (p[0].x + p[5].x + p[17].x) / 3, y: (p[0].y + p[5].y + p[17].y) / 3, z: 0 },
  }
}

function cross(o: Vec, a: Vec, b: Vec) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
}

export const segmentsCross = (a: Vec, b: Vec, c: Vec, d: Vec) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
