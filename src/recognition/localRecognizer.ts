import { rasterize, toModelInput } from './rasterize'
import type { Prediction, Recognizer, WorkerRequest, WorkerResponse } from './types'

const MODEL = import.meta.env.VITE_SKETCH_MODEL || 'Xenova/quickdraw-mobilevit-small'

/** Runs the Quick, Draw! classifier (345 classes) in a web worker. The drawing never leaves the device. */
export function createLocalRecognizer(): Recognizer {
  let worker: Worker | undefined
  let loading: Promise<void> | undefined
  let nextId = 0
  const labels: string[] = []
  const pending = new Map<number, { resolve: (p: Prediction[]) => void; reject: (e: Error) => void }>()

  const load = (onProgress?: (percent: number) => void) => {
    loading ??= new Promise<void>((resolve, reject) => {
      const fail = (message: string) => {
        worker?.terminate()
        worker = undefined
        loading = undefined
        const error = new Error(message)
        pending.forEach((p) => p.reject(error))
        pending.clear()
        reject(error)
      }
      worker = new Worker(new URL('./quickdraw.worker.ts', import.meta.url), { type: 'module' })
      worker.onerror = (e) => fail(e.message || 'Recognition worker crashed')
      worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
        if (data.type === 'progress') onProgress?.(data.percent)
        else if (data.type === 'ready') {
          labels.splice(0, labels.length, ...data.labels)
          resolve()
        }
        else if (data.type === 'error' && data.id === undefined) fail(data.message)
        else {
          const job = pending.get(data.id!)
          pending.delete(data.id!)
          if (data.type === 'result') job?.resolve(data.predictions)
          else job?.reject(new Error(data.message))
        }
      }
      worker.postMessage({ type: 'load', model: MODEL } satisfies WorkerRequest)
    })
    return loading
  }

  return {
    name: 'On-device sketch model',
    labels,
    load,
    async recognize(strokes) {
      await load()
      const pixels = toModelInput(rasterize(strokes))
      const id = ++nextId
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject })
        worker!.postMessage({ type: 'run', id, pixels } satisfies WorkerRequest)
      })
    },
  }
}
