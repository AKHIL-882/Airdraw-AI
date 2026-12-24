import { AutoModelForImageClassification, env, Tensor, type PreTrainedModel } from '@huggingface/transformers'
import type { WorkerRequest, WorkerResponse } from './types'

env.allowLocalModels = false

let model: PreTrainedModel | undefined
let labels: string[] = []

const post = (message: WorkerResponse) => self.postMessage(message)

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if (data.type === 'load') {
      model = await AutoModelForImageClassification.from_pretrained(data.model, {
        device: 'wasm',
        // Do not use the 8-bit quantized weights: they misclassify most drawings.
        dtype: 'fp16',
        progress_callback: (p) => {
          if (p.status === 'progress' && p.file.endsWith('.onnx')) post({ type: 'progress', percent: p.progress })
        },
      })
      const id2label = (model.config as unknown as { id2label: Record<string, string> }).id2label
      labels = Object.keys(id2label).map((key) => id2label[key])
      post({ type: 'ready', labels })
      return
    }
    if (!model) throw new Error('Model not loaded')
    const { logits } = await model({ pixel_values: new Tensor('float32', data.pixels, [1, 1, 28, 28]) })
    const scores = Array.from(logits.data as Float32Array)
    const max = Math.max(...scores)
    const exp = scores.map((s) => Math.exp(s - max))
    const total = exp.reduce((a, b) => a + b, 0)
    const predictions = exp
      .map((e, i) => ({ label: labels[i], confidence: e / total }))
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 5)
    post({ type: 'result', id: data.id, predictions })
  } catch (err) {
    post({ type: 'error', id: data.type === 'run' ? data.id : undefined, message: String(err) })
  }
}
