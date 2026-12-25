export interface Placement {
  x: number
  y: number
  scale: number
  rotation: number
}

export const initialPlacement: Placement = { x: 0, y: 0, scale: 1, rotation: 0 }

/** Flat-faced things look best head-on; everything else gets a three-quarter view. */
const HEAD_ON = new Set(['mountain', 'phone', 'clock', 'house', 'sun', 'flower', 'butterfly', 'rainbow', 'stocking', 'tulip', 'rose', 'sunflower'])

export const placementFor = (objectId: string): Placement => ({ ...initialPlacement, rotation: HEAD_ON.has(objectId) || objectId.includes(':') ? 0 : -0.6 })

export const clampScale = (s: number) => Math.min(Math.max(s, 0.3), 3)

export interface XRControls {
  enter(overlay: HTMLElement): Promise<void>
  exit(): void
}
