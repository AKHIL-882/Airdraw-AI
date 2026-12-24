import { describe, expect, it } from 'vitest'
import type { Stroke } from '../src/drawing/strokes'
import { resolveObject } from '../src/objects/catalog'
import { refine } from '../src/recognition/semantic'
import { analyzeShape } from '../src/recognition/shape'
import { SUBJECTS } from '../src/recognition/taxonomy'
import { BUILDERS } from '../src/three/models'

const stroke = (...points: [number, number][]): Stroke => ({ color: '#4ade80', size: 8, points: points.map(([x, y]) => ({ x, y })) })
const loop = (x: number, y: number) => stroke([x, y - 8], [x + 8, y], [x, y + 8], [x - 8, y], [x, y - 8])
const xmas = [stroke([200, 0], [100, 150], [150, 150], [50, 300], [350, 300], [250, 150], [300, 150], [200, 0]), stroke([180, 300], [180, 360], [220, 360], [220, 300])]

describe('exact subtypes', () => {
  it('reads the shape of a decorated tree', () => {
    const shape = analyzeShape([...xmas, loop(180, 130), loop(230, 230)])
    expect(shape).toMatchObject({ outline: 'triangular', details: 2, colors: ['green'] })
    expect(analyzeShape([loop(0, 0)]).outline).not.toBe('triangular')
  })

  it('turns a triangular "tree" into a Christmas tree', () => {
    expect(refine([{ label: 'tree', confidence: 0.7 }], [], analyzeShape(xmas))[0].label).toBe('Decorated Christmas tree')
    expect(refine([{ label: 'tree', confidence: 0.7 }], [], analyzeShape([loop(0, 0)]))[0].label).toBe('Tree')
  })

  it('lets the vision model name things the sketch model cannot', () => {
    const out = refine([{ label: 'stitches', confidence: 0.4 }], [{ label: 'Space rocket', confidence: 0.9 }], analyzeShape(xmas))
    expect(out[0].label).toBe('Space rocket')
  })

  it('has a dedicated model for every subject, never a generic stand-in', () => {
    for (const s of SUBJECTS) {
      expect(BUILDERS[s.model], s.label).toBeDefined()
      expect(resolveObject(s.label).id, s.label).toBe(s.model)
    }
  })
})
