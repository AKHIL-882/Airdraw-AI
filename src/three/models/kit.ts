import * as THREE from 'three'

export interface Model {
  root: THREE.Group
  /** `time` is seconds since the current action began. */
  update(action: string, time: number): void
}

type Vec = [number, number, number]

export const material = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra })

export function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: string | THREE.Material, position: Vec = [0, 0, 0], scale: Vec = [1, 1, 1], rotation: Vec = [0, 0, 0]) {
  const m = new THREE.Mesh(geometry, typeof color === 'string' ? material(color) : color)
  m.position.set(...position)
  m.scale.set(...scale)
  m.rotation.set(...rotation)
  m.castShadow = true
  parent.add(m)
  return m
}

export const ball = (parent: THREE.Object3D, color: string | THREE.Material, position: Vec, size: Vec | number, rotation?: Vec) =>
  mesh(parent, new THREE.SphereGeometry(1, 32, 24), color, position, typeof size === 'number' ? [size, size, size] : size, rotation)

export const box = (parent: THREE.Object3D, color: string | THREE.Material, position: Vec, size: Vec, rotation?: Vec) =>
  mesh(parent, new THREE.BoxGeometry(...size), color, position, undefined, rotation)

export const rod = (parent: THREE.Object3D, color: string | THREE.Material, position: Vec, radius: number, length: number, rotation?: Vec) =>
  mesh(parent, new THREE.CapsuleGeometry(radius, length, 6, 16), color, position, undefined, rotation)

export const cyl = (parent: THREE.Object3D, color: string | THREE.Material, position: Vec, top: number, bottom: number, height: number, rotation?: Vec, sides = 32) =>
  mesh(parent, new THREE.CylinderGeometry(top, bottom, height, sides), color, position, undefined, rotation)

export const cone = (parent: THREE.Object3D, color: string | THREE.Material, position: Vec, radius: number, height: number, rotation?: Vec, sides = 24) =>
  mesh(parent, new THREE.ConeGeometry(radius, height, sides), color, position, undefined, rotation)

/** A joint: children rotate around this point. */
export function pivot(parent: THREE.Object3D, position: Vec = [0, 0, 0]) {
  const g = new THREE.Group()
  g.position.set(...position)
  parent.add(g)
  return g
}

/** Restores the rest pose before each frame, so animations only describe offsets. */
export function rig(root: THREE.Group, animate: (action: string, time: number) => void): Model {
  const rest: [THREE.Object3D, THREE.Vector3, THREE.Euler, THREE.Vector3][] = []
  root.traverse((o) => rest.push([o, o.position.clone(), o.rotation.clone(), o.scale.clone()]))
  return {
    root,
    update(action, time) {
      for (const [o, position, rotation, scale] of rest) {
        o.position.copy(position)
        o.rotation.copy(rotation)
        o.scale.copy(scale)
      }
      animate(action, time)
    },
  }
}

export const { sin, cos, abs, max, min, PI } = Math

/** Travels a small circle, facing the direction of motion. */
export function circle(body: THREE.Object3D, time: number, speed: number, radius = 0.7) {
  const a = time * speed
  body.position.x += sin(a) * radius
  body.position.z += cos(a) * radius - radius
  body.rotation.y += a + PI / 2
}
