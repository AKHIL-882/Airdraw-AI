import { Canvas, useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

function Heart() {
  const mesh = useRef<THREE.Mesh>(null)
  const born = useRef<number | null>(null)
  const geometry = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, -1.3)
    s.bezierCurveTo(-2.2, 0.1, -1.2, 1.8, 0, 0.65)
    s.bezierCurveTo(1.2, 1.8, 2.2, 0.1, 0, -1.3)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelThickness: 0.3, bevelSize: 0.2, bevelSegments: 8, curveSegments: 48 })
    g.center()
    return g
  }, [])

  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    born.current ??= clock.elapsedTime
    const t = clock.elapsedTime - born.current
    // Swell in, beat, then burst outward as the small hearts take over.
    const appear = Math.min(1, t / 0.35)
    const burst = Math.max(0, (t - 0.9) / 0.3)
    m.scale.setScalar(appear * (1 + Math.sin(t * 14) * 0.06 + burst * 1.4))
    m.rotation.y = Math.sin(t * 3) * 0.5
    ;(m.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 1 - burst)
  })

  return (
    <mesh ref={mesh} geometry={geometry}>
      <meshStandardMaterial color="#ff2b6a" emissive="#ff0f55" emissiveIntensity={0.55} roughness={0.25} metalness={0.3} transparent />
    </mesh>
  )
}

export default function Heart3D() {
  return (
    <div className="pointer-events-none absolute inset-0 pb-[8%]" style={{ filter: 'drop-shadow(0 0 40px #ff3d7f)' }}>
      <Canvas gl={{ alpha: true }} camera={{ position: [0, 0, 7], fov: 45 }}>
        <hemisphereLight args={['#ffffff', '#66224d', 1.6]} />
        <directionalLight position={[2, 3, 4]} intensity={2} />
        <Heart />
      </Canvas>
    </div>
  )
}
