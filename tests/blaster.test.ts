import { describe, expect, it } from 'vitest'
import { BlasterDetector, shapeOf } from '../src/arena/gestures'
import type { Hand, Vec } from '../src/magic/features'

type Fingers = [thumb: boolean, index: boolean, middle: boolean, ring: boolean, pinky: boolean]

/** A synthetic upright hand with its wrist at (x, 500). `scale` imitates distance to the camera. */
function hand(fingers: Fingers, x = 500, scale = 1): Hand {
  const at = (dx: number, dy: number): Vec => ({ x: x + dx * scale, y: 500 + dy * scale, z: 0 })
  const points: Vec[] = [at(0, 0)]
  points.push(...(fingers[0] ? [at(-35, -20), at(-65, -40), at(-90, -55), at(-115, -70)] : [at(-35, -20), at(-50, -45), at(-30, -65), at(-10, -70)]))
  ;[-30, 0, 28, 55].forEach((fx, i) => {
    points.push(at(fx, -100))
    points.push(...(fingers[i + 1] ? [at(fx, -140), at(fx, -170), at(fx, -195)] : [at(fx, -125), at(fx + 4, -100), at(fx + 6, -75)]))
  })
  return { side: 'Right', points }
}

const GUN: Fingers = [true, true, false, false, false]
const POINT: Fingers = [false, true, false, false, false]
const PALM: Fingers = [true, true, true, true, true]
const FIST: Fingers = [false, false, false, false, false]

function play(detector: BlasterDetector, frames: Hand[][], start = 0) {
  return frames.flatMap((hands, i) => detector.update(hands, start + i * 100)).filter((a) => a.type !== 'aim')
}
const hold = (hands: Hand[], n = 4) => Array.from({ length: n }, () => hands)

describe('blaster gestures', () => {
  it('names each shape', () => {
    expect([GUN, POINT, PALM, FIST].map((f) => shapeOf(hand(f)))).toEqual(['gun', 'point', 'palm', 'fist'])
  })

  it('fires when the thumb drops from a finger gun, not from merely pointing', () => {
    expect(play(new BlasterDetector(), hold([hand(POINT)]))).toEqual([])
    expect(play(new BlasterDetector(), [...hold([hand(GUN)]), ...hold([hand(POINT)])])).toEqual([{ type: 'fire' }])
  })

  it('raises and lowers the shield, and reloads on a fist', () => {
    expect(play(new BlasterDetector(), [...hold([hand(PALM)]), ...hold([hand(FIST)])])).toEqual([
      { type: 'shield', on: true },
      { type: 'shield', on: false },
      { type: 'reload' },
    ])
  })

  it('charges on a pinch and releases when the fingers open', () => {
    const pinch = hand(POINT)
    pinch.points[4] = { ...pinch.points[8] }
    const actions = play(new BlasterDetector(), [...hold([pinch]), ...hold([hand(FIST)])])
    expect(actions.map((a) => a.type)).toEqual(['charge', 'release', 'reload'])
  })

  it('sends a wave when both palms push toward the camera', () => {
    const palms = (scale: number) => [hand(PALM, 200, scale), hand(PALM, 900, scale)]
    const actions = play(new BlasterDetector(), [palms(1), palms(1), palms(1), palms(1.35)])
    expect(actions.filter((a) => a.type === 'wave')).toHaveLength(1)
  })
})
