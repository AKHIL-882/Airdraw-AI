import { describe, expect, it } from 'vitest'
import { ThrowDetector, type HandSample } from '../src/ninja/throwing'

const pair = (size: number, gap = 150): HandSample[] => [
  { x: 400 - gap / 2, y: 400, size, fist: false },
  { x: 400 + gap / 2, y: 400, size, fist: false },
]

function play(frames: HandSample[][]) {
  const detector = new ThrowDetector()
  const thrown = frames.map((hands, i) => detector.update(hands, i * 33)).filter(Boolean)
  return { detector, thrown }
}
const repeat = (hands: HandSample[], n: number) => Array.from({ length: n }, () => hands)

describe('ninja throw', () => {
  it('forms a ball between close hands and throws it on a forward push', () => {
    const { thrown } = play([...repeat(pair(100), 20), ...[108, 118, 130, 142].map((s) => pair(s))])
    expect(thrown).toHaveLength(1)
    expect(thrown[0]!.x).toBe(400)
  })

  it('charges faster when pulled back', () => {
    const still = play(repeat(pair(100), 40)).detector.state.charge
    const pulled = play([...repeat(pair(100), 12), ...repeat(pair(75), 28)]).detector.state
    expect(pulled.pulled).toBe(true)
    expect(pulled.charge).toBeGreaterThan(still)
  })

  it('needs both hands together, and does not throw on slow movement', () => {
    expect(play(repeat(pair(100, 600), 30)).detector.state.phase).toBe('idle')
    const slow = Array.from({ length: 60 }, (_, i) => pair(100 + i * 0.5))
    expect(play(slow).thrown).toHaveLength(0)
  })

  it('drops the ball when the hands disappear', () => {
    expect(play([...repeat(pair(100), 20), ...repeat([], 45)]).detector.state.phase).toBe('idle')
  })
})

describe('ninja throw on a slow device', () => {
  it('still registers a push with one frame a second and a missed frame', () => {
    const detector = new ThrowDetector()
    const frames = [pair(100), pair(100), pair(100), [], pair(135)]
    const thrown = frames.map((hands, i) => detector.update(hands, i * 500)).filter(Boolean)
    expect(thrown).toHaveLength(1)
  })
})
