import { bounds, drawStroke } from '../drawing/render'
import type { Stroke } from '../drawing/strokes'

export const INPUT_SIZE = 28

/** White strokes on black, cropped square around the drawing: the format of the Quick, Draw! training data. */
export function rasterize(strokes: Stroke[], size = INPUT_SIZE * 10): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  const box = bounds(strokes)
  if (!box) return canvas
  const pad = size * 0.05
  const scale = (size - pad * 2) / Math.max(box.width, box.height, 1)
  const offsetX = (size - box.width * scale) / 2
  const offsetY = (size - box.height * scale) / 2
  for (const stroke of strokes) {
    const points = stroke.points.map((p) => ({
      x: (p.x - box.minX) * scale + offsetX,
      y: (p.y - box.minY) * scale + offsetY,
    }))
    drawStroke(ctx, { ...stroke, points }, '#fff', size * 0.057)
  }
  return canvas
}

/** Averages each block of pixels down to one model pixel (grayscale in [0, 1]). */
export function toModelInput(source: HTMLCanvasElement): Float32Array {
  const { width } = source
  const block = width / INPUT_SIZE
  const { data } = source.getContext('2d')!.getImageData(0, 0, width, width)
  const out = new Float32Array(INPUT_SIZE * INPUT_SIZE)
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      out[Math.floor(y / block) * INPUT_SIZE + Math.floor(x / block)] += data[(y * width + x) * 4] / (255 * block * block)
    }
  }
  return out
}
