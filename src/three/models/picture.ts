import * as THREE from 'three'
import { abs, min, PI, pivot, rig, sin, type Model } from './kit'

const SIZE = 256
const LAYERS = 16
const DEPTH = 0.22

/** Draws the emoji and trims the empty border, so the cut-out stands on the ground. */
function draw(emoji: string): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.font = `${SIZE * 0.78}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#20d5ff'
  ctx.fillText(emoji, SIZE / 2, SIZE / 2)
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE)
  let minX = SIZE
  let minY = SIZE
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (data[(y * SIZE + x) * 4 + 3] < 128) continue
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
  }
  if (maxX < 0) return null
  const trimmed = document.createElement('canvas')
  trimmed.width = maxX - minX + 1
  trimmed.height = maxY - minY + 1
  trimmed.getContext('2d')!.drawImage(canvas, minX, minY, trimmed.width, trimmed.height, 0, 0, trimmed.width, trimmed.height)
  return trimmed
}

/** A name plate, for a word that has no picture at all. */
function plate(word: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 320
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 512, 320)
  gradient.addColorStop(0, '#7c5cff')
  gradient.addColorStop(1, '#20d5ff')
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.roundRect(0, 0, 512, 320, 40)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '96px sans-serif'
  ctx.fillText('✨', 256, 100)
  ctx.font = 'bold 64px sans-serif'
  ctx.fillText(word, 256, 220, 470)
  return canvas
}

export const picture = (emoji: string) => cutout(draw(emoji))
export const card = (word: string) => cutout(plate(word))!

/** Stacked copies of the picture give it thickness; the inner ones are shaded to look like its side. */
function cutout(art: HTMLCanvasElement | null): Model | null {
  if (!art) return null
  const map = new THREE.CanvasTexture(art)
  map.colorSpace = THREE.SRGBColorSpace
  const scale = 1.7 / Math.max(art.width, art.height)
  const geometry = new THREE.PlaneGeometry(art.width * scale, art.height * scale)
  const face = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false })
  const edge = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, color: '#777788' })
  const root = new THREE.Group()
  const body = pivot(root, [0, (art.height * scale) / 2 + 0.15, 0])
  for (let i = 0; i < LAYERS; i++) {
    const layer = new THREE.Mesh(geometry, i === 0 || i === LAYERS - 1 ? face : edge)
    layer.position.z = (i / (LAYERS - 1) - 0.5) * DEPTH
    // Only the middle layer casts a shadow; sixteen identical shadows would add nothing.
    layer.castShadow = i === LAYERS / 2
    body.add(layer)
  }
  return rig(root, (action, t) => {
    body.position.y += sin(t * 1.8) * 0.08
    body.rotation.y += sin(t * 0.9) * 0.5
    body.rotation.z += sin(t * 1.3) * 0.04
    if (action === 'bounce') {
      const hop = abs(sin(t * 4.5))
      body.position.y += hop * 0.55
      body.scale.y *= 0.82 + min(1, hop * 2) * 0.18
    } else if (action === 'spin') body.rotation.y += t * PI * 1.5
  })
}
