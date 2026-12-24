import { bounds } from '../drawing/render'
import type { Stroke } from '../drawing/strokes'

export interface ShapeAttributes {
  colors: string[]
  strokes: number
  /** Width divided by height. */
  aspect: number
  outline: 'triangular' | 'round' | 'tall' | 'wide' | 'compact'
  /** Small closed loops inside the drawing: ornaments, windows, buttons. */
  details: number
}

const NAMES: Record<string, string> = { '#20d5ff': 'cyan', '#7c5cff': 'violet', '#ff4fa3': 'pink', '#ffd23f': 'yellow', '#4ade80': 'green', '#ffffff': 'white' }

export function analyzeShape(strokes: Stroke[]): ShapeAttributes {
  const box = bounds(strokes)
  const colors = [...new Set(strokes.map((s) => NAMES[s.color] ?? s.color))]
  if (!box) return { colors, strokes: 0, aspect: 1, outline: 'compact', details: 0 }
  const aspect = box.width / Math.max(box.height, 1)
  const size = Math.max(box.width, box.height, 1)

  const details = strokes.filter((s) => {
    const own = bounds([s])!
    const first = s.points[0]
    const last = s.points[s.points.length - 1]
    const span = Math.max(own.width, own.height)
    return span > 2 && span < size * 0.16 && Math.hypot(first.x - last.x, first.y - last.y) < span * 0.6
  }).length

  // Width of the drawing in horizontal slices, using points interpolated along the strokes.
  const slices = Array.from({ length: 6 }, () => ({ min: Infinity, max: -Infinity }))
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.points.length; i++) {
      const a = stroke.points[i - 1]
      const b = stroke.points[i]
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (size / 60)) || 1
      for (let k = 0; k <= steps; k++) {
        const x = a.x + ((b.x - a.x) * k) / steps
        const y = a.y + ((b.y - a.y) * k) / steps
        const slice = slices[Math.min(5, Math.floor(((y - box.minY) / Math.max(box.height, 1)) * 6))]
        slice.min = Math.min(slice.min, x)
        slice.max = Math.max(slice.max, x)
      }
    }
  }
  const width = slices.map((s) => (s.max >= s.min ? (s.max - s.min) / Math.max(box.width, 1) : 0))
  // Narrow at the top and widening downward, ignoring the bottom slice where a trunk may be.
  // Still widening low down, which rules out circles and diamonds.
  const triangular = width[0] < 0.35 && width[1] < width[3] - 0.1 && width[4] > 0.75 && width[4] >= width[2]

  const outline = triangular ? 'triangular' : aspect > 1.45 ? 'wide' : aspect < 0.65 ? 'tall' : width[0] < 0.75 && width[5] < 0.75 ? 'round' : 'compact'
  return { colors, strokes: strokes.length, aspect: Math.round(aspect * 100) / 100, outline, details }
}
