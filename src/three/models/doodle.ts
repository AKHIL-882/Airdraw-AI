import * as THREE from 'three'
import { bounds } from '../../drawing/render'
import type { Stroke } from '../../drawing/strokes'
import { abs, ball, material, mesh, min, PI, pivot, rig, sin, type Model } from './kit'

/** Turns the user's own strokes into glowing 3D tubes, so anything they draw can come to life. */
export function doodle(strokes: Stroke[]): Model {
  const root = new THREE.Group()
  const body = pivot(root, [0, 1, 0])
  const box = bounds(strokes)
  if (box) {
    const scale = 1.6 / Math.max(box.width, box.height, 1)
    for (const stroke of strokes) {
      const points = stroke.points.map(
        (p) => new THREE.Vector3((p.x - box.minX - box.width / 2) * scale, -(p.y - box.minY - box.height / 2) * scale, 0),
      )
      const skin = material(stroke.color, { emissive: stroke.color, emissiveIntensity: 0.45 })
      const radius = Math.min(Math.max((stroke.size * scale) / 2, 0.025), 0.07)
      for (const end of [points[0], points[points.length - 1]]) ball(body, skin, [end.x, end.y, end.z], radius)
      if (points.length < 2) continue
      const curve = new THREE.CatmullRomCurve3(points)
      mesh(body, new THREE.TubeGeometry(curve, Math.min(points.length * 3, 600), radius, 10), skin)
    }
  }
  return rig(root, (action, t) => {
    body.position.y += sin(t * 1.8) * 0.1
    body.rotation.y += sin(t * 0.9) * 0.45
    body.rotation.z += sin(t * 1.3) * 0.05
    if (action === 'bounce') {
      const hop = abs(sin(t * 4.5))
      body.position.y += hop * 0.55
      body.scale.y *= 0.82 + min(1, hop * 2) * 0.18
    } else if (action === 'spin') body.rotation.y += t * PI * 1.5
  })
}
