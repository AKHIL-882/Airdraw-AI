import { bounds, drawStroke } from '../drawing/render'
import type { Stroke } from '../drawing/strokes'
import type { ClipRequest, ClipResponse } from './clip.worker'
import type { Prediction } from './types'

/** About 150 MB, downloaded once and cached by the browser. */
const MODEL = import.meta.env.VITE_SMART_MODEL || 'Xenova/clip-vit-base-patch32'

/** Dark lines on white, the way a sketch looks on paper, which is what CLIP has seen most. */
export function sketchImage(strokes: Stroke[], size = 224): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, size, size)
  const box = bounds(strokes)
  if (box) {
    const pad = size * 0.1
    const scale = (size - pad * 2) / Math.max(box.width, box.height, 1)
    for (const stroke of strokes) {
      const points = stroke.points.map((p) => ({ x: (p.x - box.minX) * scale + (size - box.width * scale) / 2, y: (p.y - box.minY) * scale + (size - box.height * scale) / 2 }))
      drawStroke(ctx, { ...stroke, points }, '#111', size * 0.018)
    }
  }
  return canvas.toDataURL('image/png')
}

let worker: Worker | undefined
let nextId = 0
const pending = new Map<number, { resolve: (p: Prediction[]) => void; reject: (e: Error) => void }>()
let progress: (percent: number) => void = () => {}

function start() {
  if (worker) return worker
  const next = new Worker(new URL('./clip.worker.ts', import.meta.url), { type: 'module' })
  next.onmessage = ({ data }: MessageEvent<ClipResponse>) => {
    if (data.type === 'progress') return progress(data.percent)
    const job = pending.get(data.id)
    pending.delete(data.id)
    if (data.type === 'result') job?.resolve(data.predictions)
    else job?.reject(new Error(data.message))
  }
  next.onerror = (e) => {
    pending.forEach((job) => job.reject(new Error(e.message || 'Smart recognition crashed')))
    pending.clear()
    next.terminate()
    worker = undefined
  }
  return (worker = next)
}

export function smartRecognize(strokes: Stroke[], onProgress: (percent: number) => void): Promise<Prediction[]> {
  progress = onProgress
  const id = ++nextId
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    start().postMessage({ id, image: sketchImage(strokes), model: MODEL, dtype: 'q8' } satisfies ClipRequest)
  })
}
