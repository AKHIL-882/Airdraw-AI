import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { Model } from './models'

let manifest: Promise<Record<string, string>> | undefined
const cache = new Map<string, Promise<Model>>()

async function load(url: string): Promise<Model> {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)
  const root = new THREE.Group()
  // Normalize to 1.6 units, standing on the ground.
  const bounds = new THREE.Box3().setFromObject(gltf.scene)
  const size = bounds.getSize(new THREE.Vector3())
  const center = bounds.getCenter(new THREE.Vector3())
  const scale = 1.6 / Math.max(size.x, size.y, size.z)
  gltf.scene.scale.setScalar(scale)
  gltf.scene.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale)
  gltf.scene.traverse((o) => (o.castShadow = true))
  root.add(gltf.scene)

  const mixer = new THREE.AnimationMixer(gltf.scene)
  let current = ''
  return {
    root,
    update(action, time) {
      if (action !== current) {
        current = action
        mixer.stopAllAction()
        const clip = gltf.animations.find((c) => c.name.toLowerCase() === action) ?? gltf.animations[0]
        if (clip) mixer.clipAction(clip).play()
      }
      mixer.setTime(time)
    },
  }
}

/** Returns a user-supplied GLB model listed in public/models/manifest.json, or null to keep the built-in one. */
export async function loadGlbOverride(id: string): Promise<Model | null> {
  manifest ??= fetch('/models/manifest.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
  const url = (await manifest)[id]
  if (!url) return null
  if (!cache.has(url)) cache.set(url, load(url))
  return cache.get(url)!.catch((err) => {
    console.warn(`Could not load ${url}, using the built-in model`, err)
    cache.delete(url)
    return null
  })
}
