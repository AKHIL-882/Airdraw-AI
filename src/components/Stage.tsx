import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import type { Stroke } from '../drawing/strokes'
import { loadGlbOverride } from '../three/glb'
import { buildModel, type Model } from '../three/models'
import { clampScale, type Placement, type XRControls } from './placement'

interface StageProps {
  objectId: string
  strokes: Stroke[]
  action: string
  placement: Placement
  onPlacement: (update: (p: Placement) => Placement) => void
  onTap: () => void
  /** Dark preview backdrop instead of the live camera. */
  studio: boolean
  xrRef: RefObject<XRControls | null>
  onXrChange: (active: boolean) => void
}

function ObjectModel({ objectId, strokes, action }: Pick<StageProps, 'objectId' | 'strokes' | 'action'>) {
  // A colour the user deliberately switched to (not the default cyan) carries over to the model.
  const color = strokes[0]?.color
  const tint = color && color !== '#20d5ff' && color !== '#ffffff' ? color : undefined
  const builtIn = useMemo(() => buildModel(objectId, strokes, tint), [objectId, strokes, tint])
  const [override, setOverride] = useState<{ id: string; model: Model } | null>(null)
  const model = override?.id === objectId ? override.model : builtIn
  const started = useRef({ action: '', at: 0 })
  const born = useRef(0)

  useEffect(() => {
    born.current = 0
    let cancelled = false
    loadGlbOverride(objectId).then((m) => !cancelled && m && setOverride({ id: objectId, model: m }))
    return () => {
      cancelled = true
    }
  }, [objectId, builtIn])

  useFrame(({ clock }) => {
    const now = clock.elapsedTime
    if (started.current.action !== action) started.current = { action, at: now }
    born.current ||= now
    model.update(action, now - started.current.at)
    // Pop-in when the object comes to life.
    const k = Math.min((now - born.current) / 0.7, 1)
    model.root.scale.setScalar(Math.max(0.001, 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2))
  })

  return <primitive object={model.root} />
}

/** WebXR session with surface hit testing: tap a detected surface to place the object there. */
function XRBridge({ xrRef, onXrChange, anchor }: { xrRef: StageProps['xrRef']; onXrChange: StageProps['onXrChange']; anchor: RefObject<THREE.Group | null> }) {
  const gl = useThree((s) => s.gl)
  const reticle = useRef<THREE.Mesh>(null)
  const hitSource = useRef<XRHitTestSource | null>(null)
  const session = useRef<XRSession | null>(null)

  useEffect(() => {
    xrRef.current = {
      async enter(overlay) {
        const next = await navigator.xr!.requestSession('immersive-ar', {
          requiredFeatures: ['hit-test'],
          optionalFeatures: ['dom-overlay'],
          domOverlay: { root: overlay },
        })
        session.current = next
        gl.xr.enabled = true
        gl.xr.setReferenceSpaceType('local')
        next.addEventListener('end', () => {
          hitSource.current = null
          session.current = null
          onXrChange(false)
        })
        next.addEventListener('select', () => {
          if (reticle.current?.visible) anchor.current?.position.setFromMatrixPosition(reticle.current.matrix)
        })
        await gl.xr.setSession(next)
        const viewer = await next.requestReferenceSpace('viewer')
        hitSource.current = (await next.requestHitTestSource!({ space: viewer })) ?? null
        onXrChange(true)
      },
      exit: () => void session.current?.end(),
    }
    return () => {
      void session.current?.end()
      xrRef.current = null
    }
  }, [gl, xrRef, onXrChange, anchor])

  useFrame((_state, _delta, frame?: XRFrame) => {
    const marker = reticle.current
    if (!marker) return
    const space = gl.xr.getReferenceSpace()
    const hit = frame && hitSource.current ? frame.getHitTestResults(hitSource.current)[0] : undefined
    const pose = hit && space ? hit.getPose(space) : undefined
    marker.visible = !!pose
    if (pose) marker.matrix.fromArray(pose.transform.matrix)
  })

  return (
    <mesh ref={reticle} matrixAutoUpdate={false} visible={false}>
      <ringGeometry args={[0.07, 0.09, 32]} onUpdate={(g) => g.rotateX(-Math.PI / 2)} />
      <meshBasicMaterial color="#20d5ff" />
    </mesh>
  )
}

/** Pulls the camera back on narrow (portrait) screens so the object and its movements stay visible. */
function Framing() {
  const camera = useThree((s) => s.camera)
  const aspect = useThree((s) => s.size.width / s.size.height)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    if (gl.xr.isPresenting) return
    const pull = 1 / Math.min(Math.max(aspect, 0.6), 1)
    camera.position.set(0, 0.35 + 1.65 * pull, 5.4 * pull)
    camera.lookAt(0, 0.35, 0)
  }, [camera, aspect, gl])
  return null
}

export default function Stage(props: StageProps) {
  const { placement, onPlacement, onTap, studio, xrRef, onXrChange } = props
  const [xr, setXr] = useState(false)
  const anchor = useRef<THREE.Group>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(0)

  const change = useMemo(
    () => (active: boolean) => {
      setXr(active)
      // Room scale is in metres: shrink to tabletop size and start one metre ahead.
      anchor.current?.position.set(0, active ? -0.5 : 0, active ? -1.2 : 0)
      onXrChange(active)
    },
    [onXrChange],
  )

  const pinch = () => {
    const [a, b] = [...pointers.current.values()]
    return { distance: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }
  }

  return (
    <div
      className="absolute inset-0 touch-none"
      style={{ background: studio && !xr ? 'radial-gradient(circle at 50% 55%, #232659, #070814 70%)' : 'transparent' }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pointers.current.size === 1) moved.current = 0
      }}
      onPointerMove={(e) => {
        const last = pointers.current.get(e.pointerId)
        if (!last) return
        const dx = e.clientX - last.x
        const dy = e.clientY - last.y
        moved.current += Math.abs(dx) + Math.abs(dy)
        const before = pointers.current.size === 2 ? pinch() : null
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (before) {
          const after = pinch()
          onPlacement((p) => ({
            ...p,
            scale: clampScale((p.scale * after.distance) / (before.distance || 1)),
            rotation: p.rotation - (after.angle - before.angle),
          }))
        } else if (e.shiftKey || e.buttons === 2) {
          onPlacement((p) => ({ ...p, rotation: p.rotation + dx * 0.01 }))
        } else {
          const unit = 4.2 / e.currentTarget.clientHeight
          onPlacement((p) => ({ ...p, x: p.x + dx * unit, y: p.y - dy * unit }))
        }
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId)
        if (!pointers.current.size && moved.current < 8) onTap()
      }}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      onWheel={(e) => onPlacement((p) => ({ ...p, scale: clampScale(p.scale * Math.exp(-e.deltaY * 0.001)) }))}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        shadows
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0, 2, 5.4], fov: 45 }}
      >
        <Framing />
        <hemisphereLight args={['#ffffff', '#46406b', 1.5]} />
        <directionalLight position={[3, 6, 4]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
        <group ref={anchor}>
          <group
            position={xr ? [0, 0, 0] : [placement.x, placement.y, 0]}
            rotation-y={placement.rotation}
            scale={placement.scale * (xr ? 0.3 : 1)}
          >
            <ObjectModel objectId={props.objectId} strokes={props.strokes} action={props.action} />
            <mesh rotation-x={-Math.PI / 2} receiveShadow>
              <planeGeometry args={[8, 8]} />
              <shadowMaterial opacity={0.35} />
            </mesh>
          </group>
        </group>
        <XRBridge xrRef={xrRef} onXrChange={change} anchor={anchor} />
      </Canvas>
    </div>
  )
}
