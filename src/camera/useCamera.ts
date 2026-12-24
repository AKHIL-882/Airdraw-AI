import { useCallback, useEffect, useRef, useState } from 'react'

export type CameraStatus = 'idle' | 'starting' | 'ready' | 'error'

function describeError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError') return 'Camera permission was denied. Allow it in your browser settings, then retry.'
  if (name === 'NotFoundError') return 'No camera found on this device.'
  if (name === 'NotReadableError') return 'The camera is in use by another application.'
  return 'Could not start the camera. A secure (HTTPS or localhost) page is required.'
}

/** Owns the webcam stream. Frames never leave the device. */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const request = useRef(0)
  const [status, setStatus] = useState<CameraStatus>('idle')
  const [error, setError] = useState('')
  const [facing, setFacing] = useState<'user' | 'environment'>('user')

  const stop = useCallback(() => {
    request.current++
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setStatus('idle')
  }, [])

  const start = useCallback(async (mode: 'user' | 'environment') => {
    stop()
    const id = ++request.current
    setStatus('starting')
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      const video = videoRef.current
      if (id !== request.current || !video) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = stream
      video.srcObject = stream
      await video.play()
      setFacing(mode)
      setStatus('ready')
    } catch (err) {
      if (id !== request.current) return
      setError(describeError(err))
      setStatus('error')
    }
  }, [stop])

  useEffect(() => stop, [stop])

  return { videoRef, status, error, facing, start, stop }
}
