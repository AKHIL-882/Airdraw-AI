import { describe, expect, it } from 'vitest'
import { matchCustom, vectorize, type CustomGesture } from '../src/magic/custom'
import { GestureEngine, type EngineOptions } from '../src/magic/engine'
import { describe as features, type Hand, type Vec } from '../src/magic/features'
import { singleHand, twoHands } from '../src/magic/poses'

type Fingers = [thumb: boolean, index: boolean, middle: boolean, ring: boolean, pinky: boolean]

/** A synthetic upright hand with its wrist at (x, y). Palm size is 100 px. */
function hand(fingers: Fingers, x = 500, y = 500, side: Hand['side'] = 'Right'): Hand {
  const at = (dx: number, dy: number): Vec => ({ x: x + dx, y: y + dy, z: 0 })
  const points: Vec[] = [at(0, 0)]
  points.push(...(fingers[0] ? [at(-35, -20), at(-65, -40), at(-90, -55), at(-115, -70)] : [at(-35, -20), at(-50, -45), at(-30, -65), at(-10, -70)]))
  ;[-30, 0, 28, 55].forEach((fx, i) => {
    points.push(at(fx, -100))
    points.push(...(fingers[i + 1] ? [at(fx, -140), at(fx, -170), at(fx, -195)] : [at(fx, -125), at(fx + 4, -100), at(fx + 6, -75)]))
  })
  return { side, points }
}

/** Rotates a hand about its wrist. */
function turn(h: Hand, degrees: number): Hand {
  const [w, a] = [h.points[0], (degrees * Math.PI) / 180]
  const points = h.points.map((p) => ({
    x: w.x + (p.x - w.x) * Math.cos(a) - (p.y - w.y) * Math.sin(a),
    y: w.y + (p.x - w.x) * Math.sin(a) + (p.y - w.y) * Math.cos(a),
    z: p.z,
  }))
  return { ...h, points }
}

const ALL: Fingers = [true, true, true, true, true]
const NONE: Fingers = [false, false, false, false, false]
const id = (h: Hand) => singleHand(features(h))?.id
const options = (extra: Partial<EngineOptions> = {}): EngineOptions => ({ sensitivity: 0.5, disabled: new Set(), custom: [], screenHeight: 800, ...extra })

/** Feeds frames every 33 ms and returns every gesture that fired. */
function play(engine: GestureEngine, frames: Hand[][], start = 0, opts = options()) {
  return frames.flatMap((hands, i) => engine.update(hands, start + i * 33, opts).triggered.map((m) => m.id))
}
const hold = (hands: Hand[], count: number) => Array.from({ length: count }, () => hands)

describe('single hand poses', () => {
  it.each([
    ['openPalm', ALL],
    ['fist', NONE],
    ['point', [false, true, false, false, false]],
    ['peace', [false, true, true, false, false]],
    ['rock', [false, true, false, false, true]],
    ['iLoveYou', [true, true, false, false, true]],
  ] as [string, Fingers][])('recognizes %s', (expected, fingers) => {
    expect(id(hand(fingers))).toBe(expected)
  })

  it('tells thumbs up from thumbs down by direction', () => {
    const thumb = hand([true, false, false, false, false])
    expect(id(turn(thumb, 60))).toBe('thumbsUp')
    expect(id(turn(thumb, 240))).toBe('thumbsDown')
  })

  it('works whichever way the hand is rotated', () => {
    for (const degrees of [-90, 45, 180]) expect(id(turn(hand([false, true, true, false, false]), degrees))).toBe('peace')
  })

  it('separates OK, pinch and finger heart, which all join thumb and index', () => {
    const join = (fingers: Fingers, thumb: [number, number][], index: [number, number][]) => {
      const h = hand(fingers)
      thumb.forEach(([x, y], i) => (h.points[2 + i] = { x: 500 + x, y: 500 + y, z: 0 }))
      index.forEach(([x, y], i) => (h.points[6 + i] = { x: 500 + x, y: 500 + y, z: 0 }))
      return h
    }
    const ring = [[-55, -60], [-65, -100], [-55, -135]] as [number, number][]
    const curve = [[-45, -145], [-55, -145], [-58, -138]] as [number, number][]
    expect(id(join([false, false, true, true, true], ring, curve))).toBe('ok')
    expect(id(join(NONE, ring, curve))).toBe('pinch')
    expect(id(join(NONE, [[-60, -60], [-60, -110], [-25, -165]], [[-35, -140], [-42, -155], [-52, -172]]))).toBe('fingerHeart')
  })
})

describe('two hand poses', () => {
  it('recognizes a heart and namaste', () => {
    const half = (dir: 1 | -1) => {
      const h = hand([true, true, false, false, false], 500 - 90 * dir, 500, dir > 0 ? 'Left' : 'Right')
      h.points[8] = { x: 500 - 8 * dir, y: 330, z: 0 }
      h.points[4] = { x: 500 - 8 * dir, y: 450, z: 0 }
      return features(h)
    }
    expect(twoHands(half(1), half(-1))?.id).toBe('thumbIndexHeart')
    const flat: Fingers = [false, true, true, true, true]
    expect(twoHands(features(hand(flat, 485)), features(hand(flat, 515)))?.id).toBe('namaste')
  })
})

describe('engine', () => {
  it('fires a held pose once, and again only after release and cooldown', () => {
    const engine = new GestureEngine()
    const peace = [hand([false, true, true, false, false])]
    expect(play(engine, hold(peace, 60))).toEqual(['peace'])
    play(engine, hold([], 10), 2000)
    expect(play(engine, hold(peace, 30), 4000)).toEqual(['peace'])
  })

  it('ignores a brief flash and disabled gestures', () => {
    const peace = [hand([false, true, true, false, false])]
    expect(play(new GestureEngine(), [...hold(peace, 3), ...hold([], 20)])).toEqual([])
    expect(play(new GestureEngine(), hold(peace, 40), 0, options({ disabled: new Set(['peace']) }))).toEqual([])
  })

  it('detects BOOM, clap and wave from motion, without firing the end pose', () => {
    const pair = (fingers: Fingers, gap: number) => [hand(fingers, 500 - gap / 2, 500, 'Left'), hand(fingers, 500 + gap / 2)]
    expect(play(new GestureEngine(), [...hold(pair(NONE, 250), 5), ...[300, 360, 420, 480].map((g) => pair(ALL, g)), ...hold(pair(ALL, 480), 15)])).toEqual(['boom'])
    expect(play(new GestureEngine(), [500, 420, 340, 260, 180, 110].map((g) => pair(ALL, g)))).toContain('clap')
    const wave = Array.from({ length: 45 }, (_, i) => [hand(ALL, 500 + Math.sin(i / 2.2) * 110)])
    const fired = play(new GestureEngine(), wave)
    expect(fired).toContain('wave')
    expect(fired).not.toContain('openPalm')
  })
})

describe('custom gestures', () => {
  it('matches a recorded pose anywhere on screen, with either hand, and rejects others', () => {
    const three: Fingers = [false, true, true, true, false]
    const gesture: CustomGesture = { id: 'g1', name: 'Three', effect: 'confetti', samples: [vectorize([hand(three)])] }
    const mirrored = hand(three, 200, 300, 'Left')
    mirrored.points = mirrored.points.map((p) => ({ ...p, x: 400 - p.x }))
    expect(matchCustom(vectorize([hand(three, 150, 700)]), [gesture])?.confidence).toBeGreaterThan(0.95)
    expect(matchCustom(vectorize([mirrored]), [gesture])?.gesture.id).toBe('g1')
    expect(matchCustom(vectorize([hand(NONE)]), [gesture])).toBeNull()
  })
})
