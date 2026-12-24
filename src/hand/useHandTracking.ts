import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { classifyGesture, GestureDebouncer, type Gesture } from './gestures'
import { OneEuro } from './oneEuro'

const MODEL_URL =
  import.meta.env.VITE_HAND_MODEL_URL ||
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export interface HandFrame {
  /** Index fingertip in screen pixels, or null when no hand is visible. */
  tip: { x: number; y: number } | null
  gesture: Gesture
}

export type TrackerStatus = 'loading' | 'ready' | 'error'

let shared: Promise<HandLandmarker> | undefined

/** Created once and reused, so returning to drawing is instant. A failed load can be retried. */
function getLandmarker() {
  shared ??= createLandmarker().catch((err) => {
    shared = undefined
    throw err
  })
  return shared
}

async function createLandmarker(): Promise<HandLandmarker> {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
  const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO' as const,
    numHands: 1,
  })
  try {
    return await HandLandmarker.createFromOptions(fileset, options('GPU'))
  } catch {
    return await HandLandmarker.createFromOptions(fileset, options('CPU'))
  }
}

export function useHandTracking(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
  mirrored: boolean,
  onFrame: (frame: HandFrame) => void,
) {
  const [status, setStatus] = useState<TrackerStatus>('loading')
  const [handVisible, setHandVisible] = useState(false)
  const callback = useRef(onFrame)
  callback.current = onFrame

  useEffect(() => {
    if (!active) return
    let cancelled = false
    let raf = 0
    let landmarker: HandLandmarker | undefined
    let lastVideoTime = -1
    const debounce = new GestureDebouncer()
    const fx = new OneEuro()
    const fy = new OneEuro()

    const loop = () => {
      raf = requestAnimationFrame(loop)
      const video = videoRef.current
      if (!landmarker || !video || video.readyState < 2 || video.currentTime === lastVideoTime) return
      lastVideoTime = video.currentTime
      const now = performance.now()
      const hand = landmarker.detectForVideo(video, now).landmarks[0]
      setHandVisible(!!hand)
      if (!hand) {
        debounce.reset()
        fx.reset()
        fy.reset()
        callback.current({ tip: null, gesture: 'idle' })
        return
      }
      // Map normalized video coordinates onto the screen, matching CSS object-fit: cover.
      const vw = video.videoWidth
      const vh = video.videoHeight
      const box = video.getBoundingClientRect()
      const scale = Math.max(box.width / vw, box.height / vh)
      const nx = mirrored ? 1 - hand[8].x : hand[8].x
      const x = nx * vw * scale + (box.width - vw * scale) / 2
      const y = hand[8].y * vh * scale + (box.height - vh * scale) / 2
      // Joint distances need square units, so restore the video aspect ratio.
      const square = hand.map((p) => ({ x: p.x * vw, y: p.y * vh, z: p.z * vw }))
      callback.current({
        tip: { x: fx.filter(x, now), y: fy.filter(y, now) },
        gesture: debounce.push(classifyGesture(square)),
      })
    }

    setStatus('loading')
    getLandmarker()
      .then((created) => {
        if (cancelled) return
        landmarker = created
        setStatus('ready')
        loop()
      })
      .catch((err) => {
        console.error('Hand tracker failed to load', err)
        if (!cancelled) setStatus('error')
      })

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      callback.current({ tip: null, gesture: 'idle' })
      setHandVisible(false)
    }
  }, [active, mirrored, videoRef])

  return { status, handVisible }
}
