import type { Stroke } from './strokes'

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, color = stroke.color, size = stroke.size) {
  const p = stroke.points
  if (!p.length) return
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineWidth = size
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  if (p.length === 1) {
    ctx.arc(p[0].x, p[0].y, size / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  ctx.moveTo(p[0].x, p[0].y)
  // Quadratic curves through midpoints give smooth lines from sampled points.
  for (let i = 1; i < p.length - 1; i++) {
    ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2)
  }
  ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y)
  ctx.stroke()
}

export function bounds(strokes: Stroke[]) {
  const xs = strokes.flatMap((s) => s.points.map((p) => p.x))
  const ys = strokes.flatMap((s) => s.points.map((p) => p.y))
  if (!xs.length) return null
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { minX, minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY }
}
