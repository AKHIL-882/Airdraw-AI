import { useEffect, useRef, type RefObject } from 'react'
import { measureFrame, quality } from './quality'

/** A render loop on a full-screen canvas, sized in CSS pixels. */
export function useCanvasLoop(canvasRef: RefObject<HTMLCanvasElement | null>, draw: (ctx: CanvasRenderingContext2D, width: number, height: number, dt: number) => void) {
  const callback = useRef(draw)
  callback.current = draw

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const elapsed = (now - last) / 1000
      last = now
      measureFrame(elapsed)
      const ratio = Math.min(window.devicePixelRatio || 1, quality() > 0.7 ? 1.5 : 1)
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio)
        canvas.height = Math.round(height * ratio)
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      callback.current(ctx, width, height, Math.min(elapsed, 0.05))
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [canvasRef])
}
