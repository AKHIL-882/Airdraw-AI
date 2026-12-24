import type { GestureRecognizer, GestureRecognizerResult } from '@mediapipe/tasks-vision'
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Hand, Vec } from './features'

const MODEL_URL =
  import.meta.env.VITE_GESTURE_MODEL_URL ||
  'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task'

let shared: Promise<GestureRecognizer> | undefined

async function create(): Promise<GestureRecognizer> {
  const { FilesetResolver, GestureRecognizer } = await import('@mediapipe/tasks-vision')
  const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO' as const,
    numHands: 2,
  })
  try {
    return await GestureRecognizer.createFromOptions(fileset, options('GPU'))
  } catch {
    return await GestureRecognizer.createFromOptions(fileset, options('CPU'))
  }
}

function load() {
  shared ??= create().catch((err) => {
    shared = undefined
    throw err
  })
  return shared
}

function toHands(result: GestureRecognizerResult, video: HTMLVideoElement, mirrored: boolean): Hand[] {
  const vw = video.videoWidth
  const vh = video.videoHeight
  const box = video.getBoundingClientRect()
  // Same mapping as CSS object-fit: cover.
  const scale = Math.max(box.width / vw, box.height / vh)
  const flip = mirrored ? -1 : 1
  return result.landmarks.map((landmarks, i) => {
    const points: Vec[] = landmarks.map((p) => ({
      x: (mirrored ? 1 - p.x : p.x) * vw * scale + (box.width - vw * scale) / 2,
      y: p.y * vh * scale + (box.height - vh * scale) / 2,
      z: p.z * vw * scale,
    }))
    const gesture = result.gestures[i]?.[0]
    return {
      // MediaPipe labels handedness for mirrored input; we feed it the raw camera image, so swap.
      side: result.handedness[i]?.[0]?.categoryName === 'Left' ? 'Right' : 'Left',
      points,
      world: result.worldLandmarks[i]?.map((p) => ({ x: p.x * flip, y: p.y, z: p.z })),
      builtin: gesture && gesture.categoryName !== 'None' ? { name: gesture.categoryName, score: gesture.score } : undefined,
    }
  })
}

export function useMagicTracking(videoRef: RefObject<HTMLVideoElement | null>, active: boolean, mirrored: boolean, onHands: (hands: Hand[], time: number) => void) {
  const [status, setStatus] = useState<'off' | 'loading' | 'ready' | 'error'>('off')
  const callback = useRef(onHands)
  callback.current = onHands

  useEffect(() => {
    if (!active) {
      setStatus('off')
      callback.current([], performance.now())
      return
    }
    let cancelled = false
    let raf = 0
    let lastVideoTime = -1
    let cost = 0
    let skip = false
    setStatus('loading')
    load()
      .then((recognizer) => {
        if (cancelled) return
        setStatus('ready')
        const loop = () => {
          raf = requestAnimationFrame(loop)
          const video = videoRef.current
          if (!video || video.readyState < 2 || video.currentTime === lastVideoTime) return
          // On slow devices, analyse every other frame so effects stay smooth.
          if (cost > 30 && (skip = !skip)) return
          lastVideoTime = video.currentTime
          const start = performance.now()
          const result = recognizer.recognizeForVideo(video, start)
          cost = cost * 0.9 + (performance.now() - start) * 0.1
          callback.current(toHands(result, video, mirrored), start)
        }
        loop()
      })
      .catch((err) => {
        console.error('Gesture recognizer failed to load', err)
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [active, mirrored, videoRef])

  return status
}
