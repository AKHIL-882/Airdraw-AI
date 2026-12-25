import labels from './labels.json'
import { describe, expect, it } from 'vitest'
import { drawingReducer, emptyDrawing, type Stroke } from '../src/drawing/strokes'
import { classifyGesture, GestureDebouncer, type Point } from '../src/hand/gestures'
import { CATALOG, resolveObject } from '../src/objects/catalog'
import { BUILDERS, buildModel } from '../src/three/models'

/** A synthetic hand: wrist at the origin, each finger either straight or curled back. */
function hand(open: [index: boolean, middle: boolean, ring: boolean, pinky: boolean]): Point[] {
  const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }))
  open.forEach((extended, finger) => {
    points[6 + finger * 4] = { x: finger, y: -5 }
    points[8 + finger * 4] = { x: finger, y: extended ? -9 : -2 }
  })
  return points
}

const stroke: Stroke = { color: '#fff', size: 8, points: [{ x: 0, y: 0 }, { x: 50, y: 40 }, { x: 90, y: 0 }] }

describe('gestures', () => {
  it('draws with the index finger only', () => {
    expect(classifyGesture(hand([true, false, false, false]))).toBe('draw')
    expect(classifyGesture(hand([false, false, false, false]))).toBe('idle')
    expect(classifyGesture(hand([true, true, false, false]))).toBe('idle')
    expect(classifyGesture(hand([true, true, true, true]))).toBe('palm')
  })

  it('ignores a single noisy frame', () => {
    const d = new GestureDebouncer(3)
    d.push('draw')
    d.push('draw')
    expect(d.push('draw')).toBe('draw')
    expect(d.push('idle')).toBe('draw')
    expect(d.push('draw')).toBe('draw')
  })
})

describe('drawing history', () => {
  it('supports undo, redo and undoable clear', () => {
    let s = drawingReducer(emptyDrawing, { type: 'add', stroke })
    s = drawingReducer(s, { type: 'clear' })
    expect(s.strokes).toHaveLength(0)
    s = drawingReducer(s, { type: 'undo' })
    expect(s.strokes).toHaveLength(1)
    s = drawingReducer(s, { type: 'redo' })
    expect(s.strokes).toHaveLength(0)
    expect(drawingReducer(s, { type: 'reset' })).toEqual(emptyDrawing)
  })
})

describe('objects', () => {
  it('has something real for every word the sketch model can say', () => {
    expect(labels).toHaveLength(345)
    expect(labels.filter((word) => resolveObject(word).id.startsWith('card:'))).toEqual([])
  })

  it('maps labels and aliases, and turns other words into pictures, never the drawing', () => {
    expect(resolveObject('Aeroplane').id).toBe('airplane')
    expect(resolveObject('smiley face').id).toBe('picture:😊')
    expect(resolveObject('banana').id).toBe('picture:🍌')
    expect(resolveObject('big mountain').id).toBe('mountain')
    expect(resolveObject('police car').id).toBe('picture:🚓')
    expect(resolveObject('qwerty').id).toBe('card:qwerty')
  })

  it('has a model and consistent actions for every catalog entry', () => {
    expect(Object.keys(BUILDERS).sort()).toEqual(CATALOG.map((o) => o.id).sort())
    for (const object of CATALOG) {
      const ids = object.actions.map((a) => a.id)
      expect(ids[0]).toBe('idle')
      expect(ids).toContain(object.tap)
      const model = buildModel(object.id)
      for (const id of ids) {
        model.update(id, 0.7)
        model.root.updateMatrixWorld(true)
        model.root.traverse((o) => o.matrixWorld.elements.forEach((v) => expect(Number.isFinite(v)).toBe(true)))
      }
    }
  })
})
