import { rasterize } from './rasterize'
import type { Prediction, Recognizer } from './types'

/** Optional external vision service. API keys belong in that service, never in this bundle. See docs/API.md. */
export function createRemoteRecognizer(endpoint: string, fallback: Recognizer): Recognizer {
  return {
    name: 'Vision API',
    labels: fallback.labels,
    load: (onProgress) => fallback.load(onProgress),
    async recognize(strokes) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: rasterize(strokes).toDataURL('image/png') }),
          signal: AbortSignal.timeout(10_000),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const body = (await response.json()) as { predictions?: Prediction[] }
        if (!body.predictions?.length) throw new Error('Empty response')
        return body.predictions.slice(0, 5)
      } catch (err) {
        console.warn('Vision API unavailable, using the on-device model', err)
        return fallback.recognize(strokes)
      }
    },
  }
}
