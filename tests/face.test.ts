import { describe, expect, it } from 'vitest'
import { ExpressionTracker, type Blendshapes } from '../src/face/expressions'

const both = (name: string, v: number) => ({ [`${name}Left`]: v, [`${name}Right`]: v })
const run = (shapes: Blendshapes, ms = 1500, tracker = new ExpressionTracker()) => {
  let out = { active: [] as string[], started: [] as string[] }
  for (let t = 0; t <= ms; t += 66) out = tracker.update(shapes, t, 0.5)
  return out.active
}

describe('expressions', () => {
  it.each([
    ['smile', both('mouthSmile', 0.8)],
    ['laugh', { ...both('mouthSmile', 0.8), jawOpen: 0.5 }],
    ['happy', { ...both('mouthSmile', 0.8), ...both('eyeSquint', 0.6) }],
    ['surprise', { jawOpen: 0.5, browInnerUp: 0.7 }],
    ['sad', { ...both('mouthFrown', 0.25), browInnerUp: 0.3 }],
    ['angry', both('browDown', 0.7)],
    ['wink', { eyeBlinkLeft: 0.8, eyeBlinkRight: 0.1 }],
    ['eyesClosed', both('eyeBlink', 0.85)],
    ['browsRaised', { browInnerUp: 0.8 }],
    ['mouthOpen', { jawOpen: 0.6 }],
  ] as [string, Blendshapes][])('reads %s on its own', (expected, shapes) => {
    expect(run(shapes)).toEqual([expected])
  })

  it('reports nothing for a relaxed face and ignores a blink', () => {
    expect(run({})).toEqual([])
    expect(run(both('eyeBlink', 0.9), 200)).toEqual([])
  })

  it('allows two expressions at once', () => {
    expect(run({ eyeBlinkLeft: 0.8, ...both('mouthSmile', 0.8) }).sort()).toEqual(['smile', 'wink'])
  })

  it('does not flicker when the score wobbles', () => {
    const tracker = new ExpressionTracker()
    let changes = 0
    let before = false
    for (let t = 0; t < 4000; t += 66) {
      const on = tracker.update(both('mouthSmile', 0.52 + (t % 132 ? 0.14 : -0.14)), t, 0.5).active.includes('smile')
      if (on !== before) changes++
      before = on
    }
    expect(changes).toBe(1)
  })
})
