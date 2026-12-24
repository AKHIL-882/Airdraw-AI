import type { Stroke } from '../drawing/strokes'

export interface Prediction {
  label: string
  /** 0 to 1 */
  confidence: number
}

/** Implement this to plug in another model or a vision API. */
export interface Recognizer {
  readonly name: string
  /** Everything the model can name; empty until loaded. */
  readonly labels: string[]
  load(onProgress?: (percent: number) => void): Promise<void>
  recognize(strokes: Stroke[]): Promise<Prediction[]>
}

export type WorkerRequest = { type: 'load'; model: string } | { type: 'run'; id: number; pixels: Float32Array }

export type WorkerResponse =
  | { type: 'progress'; percent: number }
  | { type: 'ready'; labels: string[] }
  | { type: 'result'; id: number; predictions: Prediction[] }
  | { type: 'error'; id?: number; message: string }
