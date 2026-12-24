import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { toScreen } from '../shared/screen'
import type { Blendshapes } from './expressions'

const MODEL_URL =
  import.meta.env.VITE_FACE_MODEL_URL ||
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

export interface Face {
  /** Top of the forehead and face width, in screen pixels. */
  top: { x: number; y: number }
  width: number
  shapes: Blendshapes
}

let shared: Promise<FaceLandmarker> | undefined

async function create() {
  const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision')
  const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO' as const,
    numFaces: 2,
    outputFaceBlendshapes: true,
  })
  try {
    return await FaceLandmarker.createFromOptions(fileset, options('GPU'))
  } catch {
    return await FaceLandmarker.createFromOptions(fileset, options('CPU'))
  }
}

/** Its own loop at about 15 frames a second: faces move slowly and the model is heavy. Nothing is stored. */
export function useFaceTracking(videoRef: RefObject<HTMLVideoElement | null>, active: boolean, mirrored: boolean, onFaces: (faces: Face[], time: number) => void) {
  const [status, setStatus] = useState<'off' | 'loading' | 'ready' | 'error'>('off')
  const callback = useRef(onFaces)
  callback.current = onFaces

  useEffect(() => {
    if (!active) {
      setStatus('off')
      callback.current([], performance.now())
      return
    }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    let lastVideoTime = -1
    setStatus('loading')
    shared ??= create()
    shared
      .then((landmarker) => {
        if (cancelled) return
        setStatus('ready')
        const tick = () => {
          const start = performance.now()
          const video = videoRef.current
          if (video && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime
            const result = landmarker.detectForVideo(video, start)
            const map = toScreen(video, mirrored)
            callback.current(
              result.faceLandmarks.map((points, i) => {
                const [left, right, top] = [map(points[234]), map(points[454]), map(points[10])]
                return {
                  top,
                  width: Math.hypot(right.x - left.x, right.y - left.y),
                  shapes: Object.fromEntries((result.faceBlendshapes[i]?.categories ?? []).map((c) => [c.categoryName, c.score])),
                }
              }),
              start,
            )
          }
          timer = setTimeout(tick, Math.max(10, 66 - (performance.now() - start)))
        }
        tick()
      })
      .catch((err) => {
        shared = undefined
        console.error('Face landmarker failed to load', err)
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [active, mirrored, videoRef])

  return status
}
