import * as THREE from 'three'
import { abs, ball, circle, cone, max, mesh, material, min, PI, pivot, rig, rod, sin, type Model } from './kit'

interface Quadruped {
  fur: string
  belly: string
  ears: 'pointed' | 'floppy' | 'round'
  muzzle: number
  tail: number
  mane?: string
  tuft?: string
  collar?: string
}

function quadruped(spec: Quadruped) {
  const root = new THREE.Group()
  const body = pivot(root)
  const torso = pivot(body, [0, 0.72, 0])
  rod(torso, spec.fur, [0, 0, 0], 0.33, 0.62, [PI / 2, 0, 0])
  ball(torso, spec.belly, [0, -0.1, 0.1], [0.26, 0.24, 0.4])

  const head = pivot(torso, [0, 0.32, 0.55])
  ball(head, spec.fur, [0, 0.12, 0.08], 0.33)
  ball(head, spec.belly, [0, 0.02, 0.32], [0.17, 0.13, spec.muzzle])
  ball(head, '#2a1a1f', [0, 0.08, 0.33 + spec.muzzle * 0.85], [0.055, 0.04, 0.04])
  for (const side of [-1, 1]) {
    ball(head, '#ffffff', [0.13 * side, 0.19, 0.35], 0.07)
    ball(head, '#171221', [0.13 * side, 0.19, 0.41], 0.038)
    if (spec.ears === 'pointed') {
      cone(head, spec.fur, [0.19 * side, 0.45, 0.02], 0.13, 0.26, [0, 0, -0.3 * side], 4)
      cone(head, '#ff9bb0', [0.185 * side, 0.43, 0.07], 0.07, 0.16, [0, 0, -0.3 * side], 4)
    } else if (spec.ears === 'floppy') {
      ball(head, '#6b4226', [0.33 * side, 0.14, 0.02], [0.09, 0.23, 0.14], [0, 0, 0.35 * side])
    } else {
      ball(head, spec.fur, [0.24 * side, 0.4, 0.02], [0.11, 0.11, 0.06])
    }
    if (spec.ears === 'pointed') {
      for (const tilt of [-0.15, 0.1]) {
        rod(head, '#f5f0e8', [0.28 * side, 0.02 + tilt * 0.3, 0.33], 0.006, 0.22, [0, 0, PI / 2 + tilt * side])
      }
    }
  }
  const mouth = ball(head, '#7a2233', [0, -0.08, 0.34], [0.08, 0.01, 0.07])
  if (spec.mane) {
    const mane = pivot(head, [0, 0.12, -0.06])
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * PI * 2
      ball(mane, spec.mane, [sin(a) * 0.34, Math.cos(a) * 0.34, i % 2 ? -0.03 : 0.04], 0.17)
    }
    ball(mane, spec.mane, [0, 0, -0.14], 0.38)
  }
  if (spec.collar) mesh(torso, new THREE.TorusGeometry(0.24, 0.035, 12, 32), spec.collar, [0, 0.24, 0.46], undefined, [PI / 2.6, 0, 0])

  const legs = [
    [-0.21, 0.34],
    [0.21, 0.34],
    [-0.21, -0.34],
    [0.21, -0.34],
  ].map(([x, z]) => {
    const hip = pivot(body, [x, 0.62, z])
    rod(hip, spec.fur, [0, -0.24, 0], 0.1, 0.3)
    ball(hip, spec.belly, [0, -0.54, 0.05], [0.12, 0.08, 0.15])
    return hip
  })

  const tail: THREE.Group[] = []
  let joint = pivot(torso, [0, 0.14, -0.58])
  joint.rotation.x = -0.6
  for (let i = 0; i < 4; i++) {
    tail.push(joint)
    rod(joint, spec.fur, [0, 0, -spec.tail / 2], 0.075 - i * 0.008, spec.tail, [PI / 2, 0, 0])
    joint = pivot(joint, [0, 0, -spec.tail])
    joint.rotation.x = -0.25
  }
  if (spec.tuft) ball(joint, spec.tuft, [0, 0, 0], 0.12)

  return { root, body, torso, head, mouth, legs, tail }
}

type Parts = ReturnType<typeof quadruped>

const breathe = ({ torso, head }: Parts, t: number) => {
  torso.scale.y *= 1 + sin(t * 2.4) * 0.025
  head.rotation.z += sin(t * 0.9) * 0.08
}

const gait = ({ body, legs, head }: Parts, t: number, rate: number, swing: number) => {
  legs.forEach((leg, i) => (leg.rotation.x += sin(t * rate + (i === 0 || i === 3 ? 0 : PI)) * swing))
  body.position.y += abs(sin(t * rate)) * swing * 0.09
  head.rotation.x += sin(t * rate * 2) * 0.05
}

const leap = ({ body, legs, torso }: Parts, t: number) => {
  const phase = (t % 1.4) / 1.4
  const height = max(0, sin(phase * PI * 1.4 - 0.3))
  body.position.y += height * 0.8
  torso.rotation.x -= sin(phase * PI * 2) * 0.25
  legs.forEach((leg, i) => (leg.rotation.x += (i < 2 ? -0.9 : 0.9) * height))
}

const swish = ({ tail }: Parts, t: number, rate: number, amount: number) =>
  tail.forEach((joint, i) => (joint.rotation.y += sin(t * rate - i * 0.6) * amount))

export function cat(): Model {
  const p = quadruped({ fur: '#f29a3f', belly: '#ffe7c7', ears: 'pointed', muzzle: 0.09, tail: 0.22 })
  return rig(p.root, (action, t) => {
    breathe(p, t)
    swish(p, t, 2, 0.25)
    if (action === 'walk') {
      gait(p, t, 7, 0.5)
      circle(p.body, t, 0.9)
    } else if (action === 'jump') leap(p, t)
    else if (action === 'sit') {
      const k = min(1, t * 3)
      p.torso.rotation.x -= 0.6 * k
      p.torso.position.y -= 0.2 * k
      p.head.rotation.x += 0.55 * k
      p.legs.slice(2).forEach((leg) => {
        leg.rotation.x -= 1.45 * k
        leg.position.y -= 0.42 * k
      })
    } else if (action === 'look') {
      p.head.rotation.y += sin(t * 2.2) * 0.9
      p.head.rotation.x += sin(t * 4.4) * 0.15
    }
  })
}

export function dog(): Model {
  const p = quadruped({ fur: '#b9793f', belly: '#f4dfc0', ears: 'floppy', muzzle: 0.17, tail: 0.14, collar: '#e23b4e' })
  return rig(p.root, (action, t) => {
    breathe(p, t)
    swish(p, t, action === 'wag' ? 18 : 7, action === 'wag' ? 0.55 : 0.25)
    if (action === 'walk') {
      gait(p, t, 7, 0.5)
      circle(p.body, t, 0.9)
    } else if (action === 'run') {
      gait(p, t, 13, 0.85)
      circle(p.body, t, 2.2, 0.9)
    } else if (action === 'jump') leap(p, t)
    else if (action === 'wag') p.torso.rotation.y += sin(t * 18) * 0.06
    else if (action === 'growl') {
      p.head.rotation.x += 0.35
      p.head.position.x += sin(t * 60) * 0.008
      p.torso.rotation.x += 0.12
    }
    if (action === 'run' || action === 'jump' || action === 'wag') p.mouth.scale.y *= 1 + abs(sin(t * 9)) * 5
  })
}

export function lion(): Model {
  const p = quadruped({ fur: '#dba448', belly: '#f6dca6', ears: 'round', muzzle: 0.13, tail: 0.24, mane: '#8a4b1f', tuft: '#8a4b1f' })
  return rig(p.root, (action, t) => {
    breathe(p, t)
    swish(p, t, 1.6, 0.3)
    if (action === 'walk') {
      gait(p, t, 5.5, 0.45)
      circle(p.body, t, 0.65)
    } else if (action === 'roar') {
      const open = max(0, sin((t % 4) * 1.6))
      p.head.rotation.x -= open * 0.45
      p.mouth.scale.y *= 1 + open * 11
      p.mouth.position.y -= open * 0.07
      p.head.position.x += sin(t * 55) * 0.012 * open
    }
  })
}

export function bird(): Model {
  const root = new THREE.Group()
  const body = pivot(root)
  const trunk = pivot(body, [0, 0.75, 0])
  ball(trunk, '#2f8cff', [0, 0, 0], [0.34, 0.36, 0.5], [-0.35, 0, 0])
  ball(trunk, '#ffd166', [0, -0.08, 0.2], [0.27, 0.27, 0.32])
  const head = pivot(trunk, [0, 0.36, 0.3])
  ball(head, '#2f8cff', [0, 0.05, 0.03], 0.24)
  cone(head, '#ff8c1a', [0, 0.02, 0.33], 0.08, 0.22, [PI / 2, 0, 0])
  for (const s of [-1, 1]) {
    ball(head, '#ffffff', [0.12 * s, 0.11, 0.19], 0.06)
    ball(head, '#111111', [0.14 * s, 0.11, 0.23], 0.033)
  }
  const wings = [-1, 1].map((s) => {
    const wing = pivot(trunk, [0.28 * s, 0.08, 0])
    ball(wing, '#1b63c9', [0.3 * s, 0, -0.05], [0.38, 0.05, 0.24])
    ball(wing, '#58b0ff', [0.62 * s, 0, -0.1], [0.24, 0.03, 0.14])
    return wing
  })
  for (const x of [-0.12, 0, 0.12]) ball(trunk, '#1b63c9', [x, -0.1, -0.6], [0.07, 0.025, 0.28], [-0.3, x * 1.4, 0])
  const legs = pivot(body)
  for (const s of [-1, 1]) {
    rod(legs, '#e0701a', [0.12 * s, 0.24, 0.02], 0.025, 0.34)
    ball(legs, '#e0701a', [0.12 * s, 0.03, 0.09], [0.07, 0.025, 0.13])
  }
  return rig(root, (action, t) => {
    const flying = action === 'fly'
    wings.forEach((w, i) => {
      const s = i ? 1 : -1
      w.rotation.z += flying ? sin(t * 14) * 0.9 * s : -1.15 * s
    })
    head.rotation.y += sin(t * 2.6) * 0.35
    if (flying) {
      circle(body, t, 1.5, 0.85)
      body.position.y += 0.6 * min(1, t) + sin(t * 3) * 0.15
      body.rotation.z += 0.2
      legs.position.y += 0.2
      legs.scale.y *= 0.6
    } else if (action === 'hop') {
      body.position.y += abs(sin(t * 7)) * 0.25
      wings.forEach((w, i) => (w.rotation.z += sin(t * 14) * 0.3 * (i ? 1 : -1)))
    } else {
      head.rotation.x += max(0, sin(t * 3.3)) * 0.2
    }
  })
}

function wingShape(points: [number, number][]) {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  for (let i = 0; i < points.length; i += 2) shape.quadraticCurveTo(...points[i], ...points[i + 1])
  return new THREE.ShapeGeometry(shape, 24)
}

export function butterfly(): Model {
  const root = new THREE.Group()
  const body = pivot(root, [0, 1, 0])
  const trunk = pivot(body)
  trunk.rotation.x = 0.5
  rod(trunk, '#2b1d3a', [0, 0, 0], 0.07, 0.5)
  ball(trunk, '#2b1d3a', [0, 0.38, 0], 0.11)
  for (const s of [-1, 1]) {
    rod(trunk, '#2b1d3a', [0.11 * s, 0.6, 0], 0.012, 0.34, [0, 0, -0.45 * s])
    ball(trunk, '#ffcf4d', [0.19 * s, 0.77, 0], 0.035)
    ball(trunk, '#ffffff', [0.06 * s, 0.42, 0.08], 0.03)
  }
  const upper = wingShape([[0.2, 0.75], [0.85, 0.72], [1.15, 0.6], [0.85, 0.15], [0.6, -0.08], [0, 0]])
  const lower = wingShape([[0.7, 0.05], [0.75, -0.35], [0.75, -0.75], [0.35, -0.65], [0.05, -0.55], [0, 0]])
  const skin = (color: string) => material(color, { side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.25 })
  const wings = [-1, 1].map((s) => {
    const wing = pivot(trunk, [0.04 * s, 0.05, 0])
    const flip = pivot(wing)
    flip.scale.x = s
    mesh(flip, upper, skin('#ff4fa3'))
    mesh(flip, lower, skin('#8f5bff'))
    for (const [x, y, r] of [[0.72, 0.42, 0.11], [0.47, -0.4, 0.09]]) {
      ball(flip, '#ffe27a', [x, y, 0], [r, r, 0.012])
      ball(flip, '#2b1d3a', [x, y, 0], [r / 2, r / 2, 0.018])
    }
    return wing
  })
  return rig(root, (action, t) => {
    const rate = action === 'idle' ? 4 : 13
    wings.forEach((w, i) => (w.rotation.y += (0.35 + sin(t * rate) * 0.75) * (i ? -1 : 1)))
    body.position.y += sin(t * 2) * 0.12
    if (action === 'fly') {
      circle(body, t, 1.3, 0.9)
      body.position.y += sin(t * 3.7) * 0.3
    } else if (action === 'spin') {
      body.rotation.y += t * 6
      body.position.y += abs(sin(t * 2)) * 0.4
    }
  })
}

export function fish(): Model {
  const root = new THREE.Group()
  const body = pivot(root, [0, 0.95, 0])
  const trunk = pivot(body)
  ball(trunk, '#ff7a29', [0, 0, 0], [0.3, 0.45, 0.65])
  ball(trunk, '#fff1d6', [0, -0.13, 0.1], [0.27, 0.3, 0.48])
  for (const s of [-1, 1]) {
    ball(trunk, '#ffffff', [0.22 * s, 0.1, 0.4], 0.1)
    ball(trunk, '#111111', [0.3 * s, 0.1, 0.43], 0.05)
  }
  mesh(trunk, new THREE.TorusGeometry(0.07, 0.025, 10, 20), '#d94f3d', [0, -0.04, 0.65])
  cone(trunk, '#ffb02e', [0, 0.5, -0.08], 0.2, 0.34, [-0.5, 0, 0], 4).scale.x = 0.15
  const tail = pivot(trunk, [0, 0, -0.58])
  for (const s of [-1, 1]) ball(tail, '#ffb02e', [0, 0.17 * s, -0.25], [0.035, 0.16, 0.32], [0.55 * s, 0, 0])
  const fins = [-1, 1].map((s) => {
    const fin = pivot(trunk, [0.28 * s, -0.12, 0.08])
    ball(fin, '#ffb02e', [0.12 * s, -0.06, -0.08], [0.17, 0.03, 0.12], [0, 0, -0.4 * s])
    return fin
  })
  return rig(root, (action, t) => {
    const rate = action === 'swim' ? 10 : 3.5
    tail.rotation.y += sin(t * rate) * 0.55
    trunk.rotation.y += sin(t * rate - 1) * 0.08
    fins.forEach((f, i) => (f.rotation.z += sin(t * 5) * 0.35 * (i ? 1 : -1)))
    body.position.y += sin(t * 1.7) * 0.08
    if (action === 'swim') circle(body, t, 1.2, 0.85)
    else if (action === 'flip') {
      const p = min(1, (t % 2) / 1.2)
      body.position.y += sin(p * PI) * 0.7
      body.rotation.x -= p * PI * 2
    }
  })
}
