import { env, pipeline, type ZeroShotImageClassificationPipeline } from '@huggingface/transformers'
import { SUBJECTS } from './taxonomy'

env.allowLocalModels = false

let classifier: Promise<ZeroShotImageClassificationPipeline> | undefined

export type ClipRequest = { id: number; image: string; model: string; dtype: 'q8' | 'uint8' | 'fp16' | 'fp32' }
export type ClipResponse =
  | { type: 'progress'; percent: number }
  | { type: 'result'; id: number; predictions: { label: string; confidence: number }[] }
  | { type: 'error'; id: number; message: string }

const post = (message: ClipResponse) => self.postMessage(message)
const files = new Map<string, { loaded: number; total: number }>()

self.onmessage = async ({ data }: MessageEvent<ClipRequest>) => {
  try {
    classifier ??= pipeline('zero-shot-image-classification', data.model, {
      device: 'wasm',
      dtype: data.dtype,
      progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status !== 'progress' || !p.file?.endsWith('.onnx')) return
        files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 1 })
        const sum = [...files.values()].reduce((a, f) => ({ loaded: a.loaded + f.loaded, total: a.total + f.total }), { loaded: 0, total: 0 })
        post({ type: 'progress', percent: (sum.loaded / sum.total) * 100 })
      },
    }) as Promise<ZeroShotImageClassificationPipeline>
    const run = await classifier
    const output = (await run(data.image, SUBJECTS.map((s) => s.prompt), { hypothesis_template: 'a simple line drawing of {}' })) as { label: string; score: number }[]
    post({
      type: 'result',
      id: data.id,
      predictions: output.slice(0, 5).map((o) => ({ label: SUBJECTS.find((s) => s.prompt === o.label)!.label, confidence: o.score })),
    })
  } catch (err) {
    classifier = undefined
    post({ type: 'error', id: data.id, message: String(err) })
  }
}
