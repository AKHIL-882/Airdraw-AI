import * as THREE from 'three'
import { abs, ball, box, circle, cone, cyl, material, max, mesh, min, PI, pivot, rig, rod, sin, type Model } from './kit'

const glass = () => material('#9fdcff', { metalness: 0.6, roughness: 0.1 })
const metal = (color: string) => material(color, { metalness: 0.55, roughness: 0.3 })

export function car(): Model {
  const root = new THREE.Group()
  const body = pivot(root)
  const shell = pivot(body)
  const paint = metal('#e5243f')
  box(shell, paint, [0, 0.55, 0], [1.05, 0.38, 2])
  rod(shell, paint, [0, 0.55, 0.98], 0.19, 0.67, [0, 0, PI / 2])
  rod(shell, paint, [0, 0.55, -0.98], 0.19, 0.67, [0, 0, PI / 2])
  box(shell, glass(), [0, 0.95, -0.15], [0.94, 0.42, 1])
  box(shell, paint, [0, 1.2, -0.15], [0.98, 0.1, 0.9])
  for (const z of [-0.65, -0.15, 0.35]) box(shell, paint, [0, 0.95, z], [0.97, 0.44, 0.07])
  const lamps: THREE.Mesh[] = []
  for (const s of [-1, 1]) {
    lamps.push(ball(shell, material('#fff6c2', { emissive: '#fff09a', emissiveIntensity: 0.4 }), [0.33 * s, 0.57, 1.16], 0.1))
    box(shell, material('#ff2b2b', { emissive: '#ff0000', emissiveIntensity: 0.5 }), [0.33 * s, 0.6, -1.17], [0.2, 0.09, 0.04])
  }
  const wheels = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => {
      const wheel = pivot(body, [0.56 * sx, 0.3, 0.68 * sz])
      cyl(wheel, '#1b1b22', [0, 0, 0], 0.3, 0.3, 0.22, [0, 0, PI / 2])
      cyl(wheel, metal('#d8dbe6'), [0, 0, 0], 0.15, 0.15, 0.24, [0, 0, PI / 2])
      box(wheel, '#8b90a0', [0, 0, 0], [0.26, 0.24, 0.05])
      box(wheel, '#8b90a0', [0, 0, 0], [0.26, 0.05, 0.24])
      return wheel
    }),
  )
  body.scale.setScalar(0.85)
  return rig(root, (action, t) => {
    shell.position.y += sin(t * 38) * 0.004
    if (action === 'drive') {
      wheels.forEach((w) => (w.rotation.x += t * 9))
      circle(body, t, 1.2, 0.9)
    } else if (action === 'horn') {
      const honk = abs(sin(t * 7))
      shell.position.y += honk * 0.06
      lamps.forEach((l) => l.scale.multiplyScalar(1 + honk * 0.5))
    }
  })
}

export function human(): Model {
  const root = new THREE.Group()
  const body = pivot(root)
  const skin = '#e8a97e'
  rod(body, '#5b4bd6', [0, 1.02, 0], 0.26, 0.34)
  const head = pivot(body, [0, 1.48, 0])
  ball(head, skin, [0, 0.18, 0], 0.27)
  ball(head, '#3a2316', [0, 0.27, -0.04], [0.29, 0.22, 0.29])
  for (const s of [-1, 1]) ball(head, '#171221', [0.09 * s, 0.19, 0.25], 0.033)
  const mouth = ball(head, '#8f2d3d', [0, 0.07, 0.25], [0.075, 0.018, 0.025])
  const arms = [-1, 1].map((s) => {
    const shoulder = pivot(body, [0.34 * s, 1.27, 0])
    rod(shoulder, '#5b4bd6', [0.03 * s, -0.14, 0], 0.085, 0.2)
    rod(shoulder, skin, [0.05 * s, -0.42, 0], 0.07, 0.22)
    ball(shoulder, skin, [0.06 * s, -0.62, 0], 0.09)
    return shoulder
  })
  const legs = [-1, 1].map((s) => {
    const hip = pivot(body, [0.14 * s, 0.72, 0])
    rod(hip, '#27314f', [0, -0.3, 0], 0.11, 0.42)
    ball(hip, '#f4f4f8', [0, -0.64, 0.08], [0.13, 0.09, 0.2])
    return hip
  })
  return rig(root, (action, t) => {
    body.position.y += sin(t * 2) * 0.012
    arms.forEach((a, i) => (a.rotation.z += (i ? 1 : -1) * 0.1))
    if (action === 'walk') {
      legs.forEach((l, i) => (l.rotation.x += sin(t * 6 + i * PI) * 0.55))
      arms.forEach((a, i) => (a.rotation.x += sin(t * 6 + (i + 1) * PI) * 0.5))
      circle(body, t, 0.8)
    } else if (action === 'wave') {
      arms[1].rotation.z += min(1, t * 3) * (2.4 + sin(t * 9) * 0.35)
      head.rotation.z -= 0.1
    } else if (action === 'talk') {
      mouth.scale.y *= 1 + abs(sin(t * 11)) * 3
      head.rotation.x += sin(t * 3) * 0.08
      arms.forEach((a, i) => (a.rotation.x -= 0.5 + sin(t * 2.5 + i * 2) * 0.35))
    }
  })
}

export function tree(): Model {
  const root = new THREE.Group()
  ball(root, '#4f9d3a', [0, 0.02, 0], [0.8, 0.05, 0.8])
  cyl(root, '#7a4a25', [0, 0.55, 0], 0.13, 0.24, 1.1)
  const crown = pivot(root, [0, 1.05, 0])
  const blobs: [number, number, number, number, string][] = [
    [0, 0.55, 0, 0.6, '#3fae4e'], [-0.45, 0.3, 0.1, 0.42, '#2f9444'], [0.47, 0.34, 0, 0.44, '#54c05a'],
    [0.05, 0.3, 0.4, 0.4, '#48b552'], [-0.1, 0.34, -0.42, 0.42, '#2f9444'], [0, 1.02, 0.02, 0.36, '#62cc66'],
  ]
  for (const [x, y, z, r, color] of blobs) ball(crown, color, [x, y, z], r)
  const apples = [[-0.5, 0.25, 0.46], [0.42, 0.55, 0.42], [0.1, 0.25, 0.79], [0.75, 0.3, 0.2], [-0.2, 0.9, 0.5]].map(
    ([x, y, z]) => ball(crown, '#ff3b4f', [x, y, z], 0.09),
  )
  return rig(root, (action, t) => {
    crown.rotation.z += sin(t * 1.3) * 0.035
    if (action !== 'shake') return
    crown.rotation.z += sin(t * 17) * 0.09 * max(0, 1 - (t % 2.6))
    apples.forEach((a, i) => {
      const fall = max(0, (t % 2.6) - 0.3 - i * 0.12)
      a.position.y = max(-0.96, a.position.y - fall * fall * 2.5)
    })
  })
}

export function flower(): Model {
  const root = new THREE.Group()
  cyl(root, '#c4633b', [0, 0.2, 0], 0.32, 0.24, 0.4)
  cyl(root, '#4a2c1c', [0, 0.41, 0], 0.29, 0.29, 0.03)
  const stem = pivot(root, [0, 0.4, 0])
  cyl(stem, '#3f9e45', [0, 0.45, 0], 0.035, 0.045, 0.9)
  for (const s of [-1, 1]) ball(stem, '#4fba52', [0.18 * s, 0.35 + s * 0.08, 0], [0.2, 0.03, 0.09], [0, 0, 0.45 * s])
  const bloom = pivot(stem, [0, 0.95, 0])
  const petals = Array.from({ length: 10 }, (_, i) => {
    const spoke = pivot(bloom)
    spoke.rotation.z = (i / 10) * PI * 2
    const petal = pivot(spoke)
    ball(petal, i % 2 ? '#ff5fa8' : '#ff86c0', [0, 0.28, 0], [0.13, 0.27, 0.035])
    return petal
  })
  ball(bloom, '#ffd23f', [0, 0, 0.04], [0.17, 0.17, 0.1])
  return rig(root, (action, t) => {
    stem.rotation.z += sin(t * 1.5) * 0.07
    if (action === 'bloom') {
      const open = min(1, t / 1.6)
      petals.forEach((p) => (p.rotation.x += (1 - open) * 1.35))
      bloom.scale.multiplyScalar(0.7 + open * 0.45)
      bloom.rotation.z += open * sin(t) * 0.3
    }
  })
}

export function house(): Model {
  const root = new THREE.Group()
  ball(root, '#57a844', [0, 0.01, 0], [1.2, 0.04, 1])
  box(root, '#f6d7a7', [0, 0.55, 0], [1.4, 1, 1.05])
  cone(root, '#c2413b', [0, 1.45, 0], 1.12, 0.8, [0, PI / 4, 0], 4)
  box(root, '#8e5138', [0.4, 1.55, -0.1], [0.2, 0.55, 0.2])
  const smoke = [0, 1, 2].map(() => ball(root, material('#e8e8f0', { transparent: true, opacity: 0.6 }), [0.4, 1.9, -0.1], 0.1))
  const lit = () => material('#ffe9a3', { emissive: '#ffcc4d', emissiveIntensity: 0.7 })
  const windows = [-0.45, 0.45].map((x) => {
    const pane = box(root, lit(), [x, 0.66, 0.53], [0.3, 0.3, 0.02])
    box(root, '#8e5138', [x, 0.66, 0.545], [0.32, 0.03, 0.01])
    box(root, '#8e5138', [x, 0.66, 0.545], [0.03, 0.32, 0.01])
    return pane
  })
  box(root, '#2b1a12', [0, 0.38, 0.527], [0.34, 0.65, 0.01])
  const hinge = pivot(root, [-0.17, 0.38, 0.545])
  box(hinge, '#7b3f22', [0.17, 0, 0], [0.34, 0.65, 0.04])
  ball(hinge, '#ffd23f', [0.28, 0, 0.04], 0.028)
  return rig(root, (action, t) => {
    smoke.forEach((s, i) => {
      const life = (t * 0.45 + i / 3) % 1
      s.position.y += life * 0.7
      s.position.x += sin(life * 5) * 0.08
      s.scale.multiplyScalar(0.5 + life)
    })
    if (action === 'door') hinge.rotation.y -= min(1, t * 1.4) * 1.7
    if (action === 'bell') windows.forEach((w) => w.scale.setScalar(1 + abs(sin(t * 6)) * 0.12))
  })
}

export function sun(): Model {
  const root = new THREE.Group()
  const orb = pivot(root, [0, 1.2, 0])
  const glow = (color: string) => material(color, { emissive: color, emissiveIntensity: 0.85 })
  ball(orb, glow('#ffc61a'), [0, 0, 0], 0.55)
  for (const s of [-1, 1]) ball(orb, '#5a2d00', [0.18 * s, 0.1, 0.52], [0.055, 0.08, 0.035])
  mesh(orb, new THREE.TorusGeometry(0.22, 0.03, 10, 32, PI), '#5a2d00', [0, -0.08, 0.52], undefined, [0, 0, PI])
  const wheel = pivot(orb)
  const rays = Array.from({ length: 12 }, (_, i) => {
    const spoke = pivot(wheel)
    spoke.rotation.z = (i / 12) * PI * 2
    return cone(spoke, glow('#ff9d00'), [0, 0.85, 0], 0.1, 0.36)
  })
  return rig(root, (action, t) => {
    wheel.rotation.z += t * (action === 'flare' ? 2.5 : 0.35)
    orb.position.y += sin(t * 1.4) * 0.08
    const pulse = action === 'flare' ? abs(sin(t * 5)) * 0.8 : sin(t * 3) * 0.12
    rays.forEach((r, i) => (r.scale.y *= 1 + pulse * (i % 2 ? 1 : 0.5)))
  })
}

export function airplane(): Model {
  const root = new THREE.Group()
  const body = pivot(root, [0, 1, 0])
  const frame = pivot(body)
  const white = metal('#eef1fa')
  const blue = metal('#2f6bff')
  rod(frame, white, [0, 0, 0], 0.24, 1.5, [PI / 2, 0, 0])
  ball(frame, glass(), [0, 0.11, 0.74], [0.17, 0.13, 0.24])
  for (const s of [-1, 1]) {
    box(frame, blue, [0.7 * s, -0.03, -0.05], [1.15, 0.06, 0.42], [0, 0.28 * s, 0])
    box(frame, blue, [0.34 * s, 0.03, -0.9], [0.55, 0.05, 0.25], [0, 0.3 * s, 0])
    cyl(frame, white, [0.55 * s, -0.18, 0.08], 0.11, 0.09, 0.36, [PI / 2, 0, 0])
    for (let i = 0; i < 4; i++) ball(frame, '#27314f', [0.232 * s, 0.05, 0.4 - i * 0.24], 0.045)
  }
  box(frame, blue, [0, 0.35, -0.9], [0.06, 0.55, 0.32], [-0.35, 0, 0])
  return rig(root, (action, t) => {
    body.position.y += sin(t * 1.8) * 0.08
    frame.rotation.z += sin(t * 1.1) * 0.08
    if (action === 'fly') {
      circle(body, t, 1.1, 1)
      frame.rotation.z += 0.3
    } else if (action === 'roll') frame.rotation.z += min(1, (t % 2) / 1.3) * PI * 2
  })
}

export function helicopter(): Model {
  const root = new THREE.Group()
  const body = pivot(root)
  const paint = metal('#ffb300')
  ball(body, paint, [0, 0.8, 0.1], [0.46, 0.48, 0.66])
  ball(body, glass(), [0, 0.87, 0.42], [0.37, 0.35, 0.4])
  cyl(body, paint, [0, 0.9, -0.9], 0.13, 0.07, 1.1, [-PI / 2, 0, 0])
  box(body, paint, [0, 1.12, -1.4], [0.05, 0.42, 0.2])
  for (const s of [-1, 1]) {
    rod(body, '#2b2f3d', [0.36 * s, 0.1, 0.1], 0.035, 1.1, [PI / 2, 0, 0])
    rod(body, '#2b2f3d', [0.3 * s, 0.27, 0.1], 0.025, 0.36, [0, 0, 0.35 * s])
  }
  cyl(body, '#2b2f3d', [0, 1.37, 0.05], 0.05, 0.05, 0.2)
  const rotor = pivot(body, [0, 1.48, 0.05])
  box(rotor, '#2b2f3d', [0, 0, 0], [2.3, 0.025, 0.13])
  box(rotor, '#2b2f3d', [0, 0, 0], [0.13, 0.025, 2.3])
  const tailRotor = pivot(body, [0.11, 0.92, -1.42])
  box(tailRotor, '#2b2f3d', [0, 0, 0], [0.02, 0.5, 0.06])
  box(tailRotor, '#2b2f3d', [0, 0, 0], [0.02, 0.06, 0.5])
  return rig(root, (action, t) => {
    rotor.rotation.y += t * 28
    tailRotor.rotation.x += t * 34
    body.position.y += 0.2 + sin(t * 2) * 0.08
    if (action === 'fly') {
      circle(body, t, 1, 0.9)
      body.position.y += 0.3 * min(1, t)
      body.rotation.x += 0.14
    } else if (action === 'spin') body.rotation.y += t * 3
  })
}

export function clock(): Model {
  const root = new THREE.Group()
  const body = pivot(root)
  cyl(body, metal('#18b7a6'), [0, 0.85, 0], 0.68, 0.68, 0.3, [PI / 2, 0, 0])
  cyl(body, '#fdfaf0', [0, 0.85, 0.16], 0.57, 0.57, 0.02, [PI / 2, 0, 0])
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2
    ball(body, '#27314f', [sin(a) * 0.47, 0.85 + Math.cos(a) * 0.47, 0.18], i % 3 ? 0.018 : 0.035)
  }
  const hand = (length: number, width: number, color: string, z: number) => {
    const g = pivot(body, [0, 0.85, z])
    box(g, color, [0, length / 2, 0], [width, length, 0.015])
    return g
  }
  const hours = hand(0.27, 0.05, '#27314f', 0.2)
  const minutes = hand(0.42, 0.035, '#27314f', 0.22)
  const seconds = hand(0.46, 0.015, '#e5243f', 0.24)
  const bells = [-1, 1].map((s) => ball(body, metal('#ffcf4d'), [0.42 * s, 1.52, 0], [0.24, 0.17, 0.24], [0, 0, -0.5 * s]))
  const hammer = ball(body, metal('#c9ccd8'), [0, 1.66, 0], 0.08)
  for (const s of [-1, 1]) rod(body, metal('#c9ccd8'), [0.42 * s, 0.14, 0], 0.05, 0.24, [0, 0, 0.45 * s])
  return rig(root, (action, t) => {
    const now = new Date()
    hours.rotation.z = -(((now.getHours() % 12) + now.getMinutes() / 60) / 12) * PI * 2
    minutes.rotation.z = -(now.getMinutes() / 60) * PI * 2
    seconds.rotation.z = -(now.getSeconds() / 60) * PI * 2
    if (action === 'alarm') {
      body.rotation.z += sin(t * 42) * 0.07
      body.position.y += abs(sin(t * 9)) * 0.08
      hammer.position.x += sin(t * 50) * 0.2
      bells.forEach((b) => b.scale.multiplyScalar(1 + abs(sin(t * 25)) * 0.08))
    }
  })
}

export function phone(): Model {
  const root = new THREE.Group()
  const body = pivot(root, [0, 0.95, 0])
  box(body, metal('#2b2f3d'), [0, 0, 0], [0.84, 1.66, 0.12])
  const screen = material('#3552ff', { emissive: '#3552ff', emissiveIntensity: 0.5 })
  box(body, screen, [0, 0, 0.065], [0.74, 1.52, 0.01])
  box(body, '#0d0f18', [0, 0.69, 0.075], [0.24, 0.07, 0.01])
  const answer = ball(body, '#27d86b', [-0.18, -0.5, 0.08], [0.12, 0.12, 0.03])
  const decline = ball(body, '#ff3b4f', [0.18, -0.5, 0.08], [0.12, 0.12, 0.03])
  ball(body, '#ffffff', [0, 0.26, 0.075], [0.19, 0.19, 0.012])
  const waves = [0.62, 0.82].map((r) => {
    const group = pivot(body)
    for (const s of [-1, 1]) mesh(group, new THREE.TorusGeometry(r, 0.022, 8, 24, PI / 3), '#7ee8ff', [0, 0, 0], undefined, [0, 0, s > 0 ? -PI / 6 : PI - PI / 6])
    return group
  })
  return rig(root, (action, t) => {
    body.position.y += sin(t * 1.6) * 0.05
    body.rotation.y += sin(t * 0.8) * 0.25
    const ringing = action === 'ring'
    waves.forEach((w, i) => (w.visible = ringing && sin(t * 9 - i * 1.5) > 0))
    if (ringing) {
      body.rotation.z += sin(t * 45) * 0.08
      for (const b of [answer, decline]) b.scale.multiplyScalar(1 + abs(sin(t * 6)) * 0.3)
    }
  })
}
