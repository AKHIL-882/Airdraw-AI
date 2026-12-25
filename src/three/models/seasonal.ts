import * as THREE from 'three'
import { abs, ball, box, cone, cyl, material, max, mesh, min, PI, pivot, rig, rod, sin, type Model } from './kit'

const glow = (color: string, power = 0.7) => material(color, { emissive: color, emissiveIntensity: power })
const gold = () => material('#ffd23f', { metalness: 0.6, roughness: 0.3, emissive: '#ffb300', emissiveIntensity: 0.35 })

function starShape(outer: number, inner: number) {
  const shape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2 + PI / 2
    const r = i % 2 ? inner : outer
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r)
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false })
}

export function christmasTree(): Model {
  const root = new THREE.Group()
  ball(root, '#f4f8ff', [0, 0.02, 0], [0.9, 0.05, 0.9])
  cyl(root, '#7a4a25', [0, 0.18, 0], 0.14, 0.17, 0.36)
  const crown = pivot(root, [0, 0.3, 0])
  const tiers = [[0.78, 0.7, 0.35], [0.62, 0.62, 0.75], [0.45, 0.55, 1.13]] // radius, height, centre
  for (const [r, h, y] of tiers) cone(crown, '#1f7a3a', [0, y, 0], r, h, undefined, 14)
  const star = mesh(crown, starShape(0.19, 0.085), gold(), [0, 1.55, -0.035])
  // Baubles and lights spiral around the surface of the tiers.
  const colors = ['#ff3b4f', '#ffd23f', '#20d5ff', '#b96bff']
  const lights: THREE.Mesh[] = []
  tiers.forEach(([r, h, y], tier) => {
    const around = 9 - tier * 2
    for (let i = 0; i < around; i++) {
      const a = (i / around) * PI * 2 + tier * 0.7
      const k = 0.2 + (i % 3) * 0.14
      const radius = r * (1 - k) + 0.02
      const height = y - h / 2 + h * k
      ball(crown, material(colors[(i + tier) % 4], { metalness: 0.5, roughness: 0.2 }), [sin(a) * radius, height, Math.cos(a) * radius], 0.065)
      lights.push(ball(crown, glow('#fff3b0', 1), [sin(a + 0.35) * (radius + 0.01), height + 0.09, Math.cos(a + 0.35) * (radius + 0.01)], 0.025))
    }
  })
  const gifts = [['#e5243f', -0.55, 0.42, 0.26], ['#2f6bff', 0.55, 0.38, 0.22], ['#b96bff', 0.2, 0.68, 0.18]] as const
  for (const [color, x, z, size] of gifts) {
    box(root, color, [x, size / 2 + 0.04, z], [size, size, size])
    box(root, gold(), [x, size / 2 + 0.04, z], [size * 0.18, size + 0.01, size + 0.01])
    box(root, gold(), [x, size + 0.07, z], [size * 0.45, 0.04, size * 0.18])
  }
  return rig(root, (action, t) => {
    const party = action === 'lights'
    lights.forEach((l, i) => l.scale.multiplyScalar(party ? (sin(t * 9 + i * 1.7) > 0 ? 2.2 : 0.5) : 1 + sin(t * 2.5 + i) * 0.35))
    star.rotation.y += sin(t * 1.5) * 0.4
    star.scale.multiplyScalar(1 + abs(sin(t * (party ? 6 : 2))) * 0.12)
    if (action === 'spin') crown.rotation.y += t * 1.8
  })
}

export function birthdayCake(): Model {
  const root = new THREE.Group()
  cyl(root, material('#dfe4f2', { metalness: 0.5, roughness: 0.25 }), [0, 0.04, 0], 0.98, 0.98, 0.06)
  const cake = pivot(root)
  const icing = '#ffe9f1'
  for (const [radius, height, y, sponge] of [[0.78, 0.44, 0.29, '#f4a7b9'], [0.52, 0.36, 0.69, '#ffd59e']] as const) {
    cyl(cake, sponge, [0, y, 0], radius, radius, height)
    cyl(cake, icing, [0, y + height / 2, 0], radius + 0.02, radius + 0.02, 0.07)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * PI * 2
      rod(cake, icing, [sin(a) * radius, y + height / 2 - 0.06 - (i % 3) * 0.025, Math.cos(a) * radius], 0.035, 0.07 + (i % 3) * 0.04)
      ball(cake, ['#ff3d7f', '#20d5ff', '#ffd23f'][i % 3], [sin(a) * (radius + 0.02), y - height / 2 + 0.08, Math.cos(a) * (radius + 0.02)], 0.035)
    }
  }
  const flames = [0, 1, 2, 3, 4].map((i) => {
    const a = (i / 5) * PI * 2
    const x = sin(a) * 0.3
    const z = Math.cos(a) * 0.3
    cyl(cake, ['#20d5ff', '#ff3d7f', '#b96bff', '#4ade80', '#ffd23f'][i], [x, 1.07, z], 0.032, 0.032, 0.32)
    const flame = pivot(cake, [x, 1.25, z])
    ball(flame, glow('#ff9d00', 1), [0, 0.06, 0], [0.045, 0.09, 0.045])
    ball(flame, glow('#fff3b0', 1), [0, 0.04, 0], [0.022, 0.045, 0.022])
    return flame
  })
  return rig(root, (action, t) => {
    // Blow out the candles, then they relight.
    const out = action === 'blow' && t % 4 > 0.5 && t % 4 < 3
    flames.forEach((f, i) => {
      f.visible = !out
      f.scale.y *= 1 + sin(t * 17 + i * 2) * 0.18
      f.rotation.z += sin(t * 11 + i) * 0.12
    })
    if (action === 'party') {
      cake.position.y += abs(sin(t * 5)) * 0.14
      cake.rotation.y += t * 1.4
    }
  })
}

export function santa(): Model {
  const root = new THREE.Group()
  const body = pivot(root)
  const red = '#d91f2c'
  const fur = '#f7f8fc'
  ball(body, red, [0, 0.82, 0], [0.48, 0.52, 0.42])
  mesh(body, new THREE.TorusGeometry(0.44, 0.06, 10, 36), '#17141f', [0, 0.66, 0], [1, 0.9, 1], [PI / 2, 0, 0])
  box(body, gold(), [0, 0.66, 0.42], [0.18, 0.14, 0.05])
  for (const y of [0.88, 1.04]) ball(body, fur, [0, y, 0.42 - (y - 0.88) * 0.25], 0.045)
  const head = pivot(body, [0, 1.28, 0])
  ball(head, '#f2b48c', [0, 0.17, 0], 0.27)
  for (const s of [-1, 1]) {
    ball(head, '#17141f', [0.09 * s, 0.21, 0.25], 0.032)
    ball(head, fur, [0.09 * s, 0.085, 0.27], [0.11, 0.045, 0.05], [0, 0, 0.3 * s])
  }
  ball(head, '#e8806a', [0, 0.13, 0.28], 0.05)
  for (const [x, y, z, r] of [[0, -0.07, 0.2, 0.17], [-0.15, 0.02, 0.17, 0.12], [0.15, 0.02, 0.17, 0.12], [0, -0.2, 0.19, 0.11]]) ball(head, fur, [x, y, z], r)
  cyl(head, fur, [0, 0.38, -0.02], 0.27, 0.28, 0.1)
  cone(head, red, [0.07, 0.6, -0.04], 0.25, 0.42, [0, 0, -0.35])
  ball(head, fur, [0.2, 0.79, -0.04], 0.08)
  const arms = [-1, 1].map((s) => {
    const shoulder = pivot(body, [0.42 * s, 1.08, 0])
    rod(shoulder, red, [0.08 * s, -0.2, 0], 0.11, 0.3, [0, 0, 0.35 * s])
    ball(shoulder, fur, [0.15 * s, -0.4, 0], 0.11)
    ball(shoulder, '#17141f', [0.18 * s, -0.5, 0], 0.11)
    return shoulder
  })
  for (const s of [-1, 1]) {
    rod(body, red, [0.2 * s, 0.33, 0], 0.14, 0.2)
    ball(body, '#17141f', [0.2 * s, 0.12, 0.09], [0.17, 0.13, 0.25])
  }
  const sack = pivot(body, [-0.5, 0.72, -0.28])
  ball(sack, '#8a5a2b', [0, 0, 0], [0.3, 0.36, 0.28])
  ball(sack, '#6d451f', [0.06, 0.36, 0], 0.09)
  return rig(root, (action, t) => {
    body.position.y += sin(t * 2) * 0.012
    if (action === 'wave') {
      arms[1].rotation.z += min(1, t * 3) * (2.2 + sin(t * 9) * 0.35)
      head.rotation.z -= 0.12
    } else if (action === 'laugh') {
      // Ho ho ho: a belly shake.
      body.position.y += abs(sin(t * 9)) * 0.07
      head.rotation.x -= abs(sin(t * 4.5)) * 0.18
      arms.forEach((a, i) => (a.rotation.z += (i ? 1 : -1) * 0.35))
    } else if (action === 'walk') {
      body.position.x += sin(t * 0.9) * 0.55
      body.rotation.y += Math.cos(t * 0.9) * 0.9
      body.rotation.z += sin(t * 7) * 0.07
      body.position.y += abs(sin(t * 7)) * 0.06
    }
  })
}

export function snowman(): Model {
  const root = new THREE.Group()
  ball(root, '#eaf2ff', [0, 0.02, 0], [0.95, 0.05, 0.95])
  const body = pivot(root)
  const snow = '#f6f9ff'
  ball(body, snow, [0, 0.46, 0], 0.47)
  ball(body, snow, [0, 1.07, 0], 0.33)
  const head = pivot(body, [0, 1.38, 0])
  ball(head, snow, [0, 0.14, 0], 0.24)
  for (const s of [-1, 1]) ball(head, '#17141f', [0.08 * s, 0.2, 0.22], 0.032)
  cone(head, '#ff7a1a', [0, 0.13, 0.36], 0.045, 0.26, [PI / 2, 0, 0])
  for (let i = 0; i < 5; i++) ball(head, '#17141f', [(i - 2) * 0.045, 0.035 + Math.abs(i - 2) * 0.018, 0.22], 0.017)
  for (const y of [0.86, 1.02, 1.18]) ball(body, '#17141f', [0, y, y === 0.86 ? 0.4 : 0.31], 0.035)
  // Scarf.
  mesh(body, new THREE.TorusGeometry(0.22, 0.065, 12, 32), '#e5243f', [0, 1.34, 0], undefined, [PI / 2, 0, 0])
  box(body, '#e5243f', [0.13, 1.16, 0.29], [0.13, 0.36, 0.05], [-0.15, 0, 0.18])
  // Hat.
  const hat = pivot(head, [0, 0.33, 0])
  cyl(hat, '#17141f', [0, 0, 0], 0.29, 0.29, 0.04)
  cyl(hat, '#17141f', [0, 0.17, 0], 0.18, 0.19, 0.32)
  cyl(hat, '#e5243f', [0, 0.06, 0], 0.195, 0.195, 0.07)
  const arms = [-1, 1].map((s) => {
    const arm = pivot(body, [0.29 * s, 1.14, 0])
    rod(arm, '#6b4226', [0.27 * s, 0.07, 0], 0.028, 0.5, [0, 0, (PI / 2 - 0.25) * -s])
    rod(arm, '#6b4226', [0.45 * s, 0.2, 0], 0.018, 0.13)
    return arm
  })
  const flakes = Array.from({ length: 24 }, (_, i) =>
    ball(root, glow('#ffffff', 0.5), [sin(i * 2.4) * (0.4 + (i % 5) * 0.16), 2.1, Math.cos(i * 1.7) * 0.6], 0.022),
  )
  return rig(root, (action, t) => {
    flakes.forEach((f, i) => {
      f.visible = action === 'snow'
      f.position.y = 2.2 - ((t * 0.45 + i * 0.087) % 1) * 2.1
    })
    body.rotation.z += sin(t * 1.6) * 0.03
    if (action === 'wave') arms[1].rotation.z += min(1, t * 3) * (0.6 + sin(t * 8) * 0.35)
    else if (action === 'hat') {
      const up = max(0, sin((t % 2) * PI))
      hat.position.y += up * 0.45
      hat.rotation.y += t * 6
    }
  })
}

export function stocking(): Model {
  const root = new THREE.Group()
  const swing = pivot(root, [0, 2, 0])
  const shape = new THREE.Shape()
  shape.moveTo(-0.33, 0)
  shape.lineTo(0.33, 0)
  shape.lineTo(0.33, -0.95)
  shape.quadraticCurveTo(0.34, -1.38, -0.08, -1.5)
  shape.lineTo(-0.42, -1.6)
  shape.quadraticCurveTo(-0.78, -1.62, -0.76, -1.3)
  shape.quadraticCurveTo(-0.74, -1.08, -0.45, -1.02)
  shape.lineTo(-0.33, -0.86)
  const sock = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 5 })
  mesh(swing, sock, '#c81d2b', [0.12, -0.28, -0.12])
  box(swing, '#f7f8fc', [0.12, -0.33, 0], [0.82, 0.26, 0.46])
  mesh(swing, new THREE.TorusGeometry(0.09, 0.018, 8, 24), gold(), [0.12, -0.1, 0])
  for (const [x, y] of [[0.12, -0.68], [0.28, -0.95], [-0.05, -1.08], [0.18, -1.32], [-0.3, -1.62]]) {
    mesh(swing, starShape(0.085, 0.038), gold(), [x, y, 0.19])
  }
  for (let i = 0; i < 6; i++) ball(swing, '#f7f8fc', [-0.19 + i * 0.125, -0.55, 0.2], 0.028)
  const goodies = pivot(swing, [0.12, -0.2, 0])
  box(goodies, '#1f9e55', [-0.15, 0.06, 0], [0.22, 0.24, 0.2])
  box(goodies, gold(), [-0.15, 0.06, 0], [0.05, 0.25, 0.21])
  rod(goodies, '#ffffff', [0.18, 0.12, 0], 0.035, 0.36)
  mesh(goodies, new THREE.TorusGeometry(0.075, 0.035, 8, 20, PI), '#e5243f', [0.105, 0.3, 0])
  return rig(root, (action, t) => {
    swing.rotation.z += sin(t * 1.8) * (action === 'swing' ? 0.35 : 0.06)
    if (action === 'surprise') goodies.position.y += max(0, sin((t % 1.8) * PI * 0.85)) * 0.45
  })
}

export function rocket(): Model {
  const root = new THREE.Group()
  const ship = pivot(root)
  const hull = material('#eef1fa', { metalness: 0.5, roughness: 0.25 })
  cyl(ship, hull, [0, 0.95, 0], 0.32, 0.36, 1)
  cone(ship, '#e5243f', [0, 1.72, 0], 0.32, 0.55, undefined, 32)
  mesh(ship, new THREE.TorusGeometry(0.15, 0.04, 12, 32), '#2f6bff', [0, 1.13, 0.33])
  ball(ship, material('#9fdcff', { metalness: 0.6, roughness: 0.1 }), [0, 1.13, 0.29], [0.14, 0.14, 0.08])
  for (let i = 0; i < 3; i++) {
    const fin = pivot(ship)
    fin.rotation.y = (i / 3) * PI * 2
    box(fin, '#e5243f', [0, 0.55, 0.45], [0.07, 0.5, 0.26], [0.55, 0, 0])
  }
  cyl(ship, '#3a3f52', [0, 0.38, 0], 0.22, 0.27, 0.14)
  const flame = pivot(ship, [0, 0.31, 0])
  cone(flame, glow('#ff7a1a', 1), [0, -0.22, 0], 0.2, 0.46, [PI, 0, 0])
  cone(flame, glow('#ffe566', 1), [0, -0.14, 0], 0.11, 0.3, [PI, 0, 0])
  return rig(root, (action, t) => {
    const thrust = action === 'launch' || action === 'orbit'
    flame.visible = thrust || sin(t * 3) > 0.6
    flame.scale.y *= (thrust ? 1.25 : 0.4) + sin(t * 37) * 0.18
    ship.position.y += sin(t * 2) * 0.05
    if (action === 'launch') {
      const k = t % 3.2
      ship.position.y += max(0, k - 0.6) ** 2 * 0.75
      ship.position.x += k < 0.8 ? sin(t * 60) * 0.02 : 0
    } else if (action === 'orbit') {
      ship.position.x += sin(t * 1.6) * 0.8
      ship.position.z += Math.cos(t * 1.6) * 0.5 - 0.5
      ship.position.y += 0.25
      ship.rotation.z -= Math.cos(t * 1.6) * 0.7
      ship.rotation.y += t
    }
  })
}

export function rainbow(): Model {
  const root = new THREE.Group()
  const arc = pivot(root, [0, 0.3, 0])
  const bands = ['#ff3b4f', '#ff8a3d', '#ffd23f', '#4ade80', '#20b6ff', '#4f6bff', '#a55cff'].map((color, i) =>
    mesh(arc, new THREE.TorusGeometry(1.2 - i * 0.095, 0.05, 12, 80, PI), glow(color, 0.45)),
  )
  const clouds = [-1, 1].map((s) => {
    const cloud = pivot(root, [0.93 * s, 0.33, 0.08])
    for (const [x, y, r] of [[0, 0, 0.27], [-0.25, -0.06, 0.19], [0.26, -0.05, 0.2], [0.08, 0.16, 0.18]]) ball(cloud, '#f4f8ff', [x, y, 0], r)
    return cloud
  })
  return rig(root, (action, t) => {
    clouds.forEach((c, i) => (c.position.y += sin(t * 1.7 + i * 2) * 0.05))
    bands.forEach((b, i) => {
      if (action === 'shine') b.scale.multiplyScalar(1 + max(0, sin(t * 5 - i * 0.6)) * 0.07)
      // Grow: each band sweeps into the sky one after another.
      if (action === 'grow') b.visible = t * 3 > i
    })
    arc.rotation.y += sin(t * 0.7) * 0.2
  })
}

export function umbrella(tint = '#ff3d7f'): Model {
  const root = new THREE.Group()
  const all = pivot(root)
  const canopy = pivot(all, [0, 1.45, 0])
  const colors = [tint, '#ffd23f']
  for (let i = 0; i < 8; i++) {
    mesh(canopy, new THREE.SphereGeometry(0.95, 8, 12, (i / 8) * PI * 2, PI / 4, 0, PI / 2.6), material(colors[i % 2], { side: THREE.DoubleSide }), [0, -0.38, 0])
    const a = (i / 8) * PI * 2
    ball(canopy, '#e8ecf8', [-Math.cos(a) * 0.89, -0.05, sin(a) * 0.89], 0.03)
  }
  ball(canopy, '#8b90a0', [0, 0.6, 0], 0.05)
  cyl(all, material('#c9ccd8', { metalness: 0.7, roughness: 0.3 }), [0, 1.15, 0], 0.025, 0.025, 1.7)
  mesh(all, new THREE.TorusGeometry(0.13, 0.04, 10, 24, PI), '#6b3f22', [0.13, 0.3, 0], undefined, [PI, 0, 0])
  const drops = Array.from({ length: 30 }, (_, i) => rod(root, glow('#7fd4ff', 0.5), [sin(i * 2.4) * (0.2 + (i % 6) * 0.2), 2.3, Math.cos(i * 1.3) * 0.7], 0.012, 0.09))
  return rig(root, (action, t) => {
    drops.forEach((d, i) => {
      d.visible = action === 'rain'
      const fall = (t * 1.1 + i * 0.137) % 1
      d.position.y = 2.4 - fall * 2.35
      // Drops stop on the canopy.
      if (Math.hypot(d.position.x, d.position.z) < 0.9 && d.position.y < 1.75) d.visible = false
    })
    all.rotation.z += sin(t * 1.4) * 0.08
    if (action === 'spin') canopy.rotation.y += t * 4
    if (action === 'open') {
      const k = min(1, (t % 2.4) / 1)
      canopy.scale.set(0.25 + 0.75 * k, 1.7 - 0.7 * k, 0.25 + 0.75 * k)
    }
  })
}

export function iceCream(): Model {
  const root = new THREE.Group()
  const all = pivot(root)
  cone(all, '#d9a05b', [0, 0.6, 0], 0.38, 1.1, [PI, 0, 0], 24)
  for (let i = 0; i < 5; i++) {
    const y = 0.35 + i * 0.18
    mesh(all, new THREE.TorusGeometry(0.38 * ((y - 0.05) / 1.1), 0.014, 6, 32), '#b37a38', [0, y, 0], undefined, [PI / 2, 0, 0])
  }
  const scoops = pivot(all, [0, 1.2, 0])
  const flavors = ['#ff9ec4', '#fff0c9', '#8b5a3c']
  const balls = flavors.map((color, i) => {
    const scoop = pivot(scoops, [0, i * 0.34, 0])
    ball(scoop, color, [0, 0.04, 0], 0.38 - i * 0.05)
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * PI * 2
      ball(scoop, color, [sin(a) * (0.33 - i * 0.05), -0.1, Math.cos(a) * (0.33 - i * 0.05)], 0.09)
    }
    return scoop
  })
  ball(scoops, material('#e5243f', { roughness: 0.2 }), [0, 1.0, 0], 0.11)
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4
    const h = 0.55 + (i % 5) * 0.05
    rod(scoops, ['#20d5ff', '#ffd23f', '#4ade80', '#b96bff'][i % 4], [sin(a) * 0.25 * (1.3 - h), h + 0.18, Math.cos(a) * 0.25 * (1.3 - h)], 0.012, 0.05, [a, 0, a * 2])
  }
  return rig(root, (action, t) => {
    all.rotation.z += sin(t * 1.5) * 0.05
    if (action === 'wobble') balls.forEach((b, i) => (b.position.x += sin(t * 8 - i) * 0.07 * i))
    if (action === 'spin') {
      all.rotation.y += t * 3
      all.position.y += abs(sin(t * 3)) * 0.2
    }
  })
}

function blossom(petals: (head: THREE.Group) => ((open: number, t: number) => void), height = 0.95): Model {
  const root = new THREE.Group()
  cyl(root, '#c4633b', [0, 0.2, 0], 0.32, 0.24, 0.4)
  cyl(root, '#4a2c1c', [0, 0.41, 0], 0.29, 0.29, 0.03)
  const stem = pivot(root, [0, 0.4, 0])
  cyl(stem, '#3f9e45', [0, height / 2, 0], 0.035, 0.045, height)
  for (const s of [-1, 1]) ball(stem, '#4fba52', [0.17 * s, 0.32 + s * 0.08, 0], [0.19, 0.03, 0.08], [0, 0, 0.55 * s])
  const head = pivot(stem, [0, height, 0])
  const open = petals(head)
  return rig(root, (action, t) => {
    stem.rotation.z += sin(t * 1.5) * 0.07
    open(action === 'bloom' ? min(1, t / 1.6) : 1, t)
    if (action === 'bloom') head.rotation.y += t * 0.6
  })
}

export function tulip(tint = '#ff3d5f'): Model {
  return blossom((head) => {
    const petals = Array.from({ length: 6 }, (_, i) => {
      const turn = pivot(head)
      turn.rotation.y = (i / 6) * PI * 2
      const petal = pivot(turn)
      ball(petal, material(tint, { emissive: tint, emissiveIntensity: i % 2 ? 0.25 : 0.1 }), [0, 0.22, 0.12], [0.14, 0.27, 0.06])
      return petal
    })
    return (k) => petals.forEach((p) => (p.rotation.x += 0.08 + (k - 0.8) * 0.5))
  })
}

export function rose(tint = '#d81b45'): Model {
  return blossom((head) => {
    const layers = [0, 1, 2, 3].map((layer) => {
      const count = 3 + layer * 2
      return Array.from({ length: count }, (_, i) => {
        const turn = pivot(head, [0, 0.14 - layer * 0.035, 0])
        turn.rotation.y = (i / count) * PI * 2 + layer * 0.5
        const petal = pivot(turn)
        ball(petal, material(tint, { emissive: tint, emissiveIntensity: 0.05 + layer * 0.06 }), [0, 0.08, 0.04 + layer * 0.055], [0.09 + layer * 0.012, 0.13, 0.03])
        return petal
      })
    })
    ball(head, tint, [0, 0.17, 0], 0.07)
    return (k) => layers.forEach((petals, layer) => petals.forEach((p) => (p.rotation.x += 0.05 + layer * 0.22 * k)))
  })
}

export function sunflower(): Model {
  return blossom((head) => {
    const face = pivot(head, [0, 0.1, 0.05])
    const petals = Array.from({ length: 20 }, (_, i) => {
      const spoke = pivot(face)
      spoke.rotation.z = (i / 20) * PI * 2
      const petal = pivot(spoke)
      ball(petal, i % 2 ? '#ffc61a' : '#ffa91a', [0, 0.36, i % 2 ? -0.02 : 0], [0.065, 0.2, 0.025])
      return petal
    })
    ball(face, '#5a3416', [0, 0, 0.02], [0.24, 0.24, 0.08])
    for (let i = 0; i < 40; i++) {
      const r = 0.033 * Math.sqrt(i)
      ball(face, '#35200d', [Math.cos(i * 2.4) * r, sin(i * 2.4) * r, 0.1 - r * 0.15], 0.018)
    }
    return (k) => petals.forEach((p) => (p.rotation.x += (1 - k) * 1.4))
  }, 1.15)
}

export function palmTree(): Model {
  const root = new THREE.Group()
  ball(root, '#f1d48a', [0, 0.02, 0], [0.95, 0.08, 0.95])
  let joint = pivot(root)
  const trunk: THREE.Group[] = []
  for (let i = 0; i < 7; i++) {
    cyl(joint, i % 2 ? '#9a6b35' : '#8a5a2b', [0, 0.11, 0], 0.085, 0.11, 0.23)
    trunk.push(joint)
    joint = pivot(joint, [0, 0.21, 0])
    joint.rotation.z = -0.045
  }
  const fronds = Array.from({ length: 7 }, (_, i) => {
    const turn = pivot(joint)
    turn.rotation.y = (i / 7) * PI * 2
    const frond = pivot(turn)
    ball(frond, '#2f9e45', [0, 0.05, 0.36], [0.13, 0.025, 0.4], [0.12, 0, 0])
    ball(frond, '#46b957', [0, -0.12, 0.84], [0.09, 0.02, 0.27], [0.55, 0, 0])
    return frond
  })
  for (const a of [0, 2.1, 4.2]) ball(joint, '#6b4226', [sin(a) * 0.11, -0.08, Math.cos(a) * 0.11], 0.11)
  return rig(root, (action, t) => {
    const wind = action === 'storm' ? 3 : 1
    trunk.forEach((s) => (s.rotation.z += sin(t * 1.3 * wind) * 0.012 * wind))
    fronds.forEach((f, i) => (f.rotation.x += sin(t * 2.2 * wind + i) * 0.08 * wind))
  })
}

export function mountain(): Model {
  const root = new THREE.Group()
  cyl(root, '#3f8f4a', [0, 0.04, 0], 1.25, 1.25, 0.08)
  const peaks = pivot(root, [0, 0.08, 0])
  // x, z, radius, height, rock colour
  for (const [x, z, r, h, rock] of [[0, -0.1, 0.8, 1.5, '#6f7d96'], [-0.66, 0.24, 0.5, 0.92, '#8391aa'], [0.67, 0.3, 0.46, 0.8, '#5f6c85']] as const) {
    cone(peaks, rock, [x, h / 2, z], r, h, undefined, 7)
    // The snow cap is the tip of the same cone, a little wider so it does not flicker.
    cone(peaks, '#f7faff', [x, h * 0.85, z], r * 0.31, h * 0.3, undefined, 7)
  }
  for (const [x, z] of [[-0.9, 0.55], [-0.3, 0.75], [0.25, 0.82], [0.95, 0.5], [-0.05, 0.98]]) {
    cyl(root, '#7a4a25', [x, 0.13, z], 0.025, 0.025, 0.1)
    cone(root, '#1f6b36', [x, 0.3, z], 0.11, 0.3, undefined, 10)
  }
  const sunball = ball(root, glow('#ffd23f', 1), [0.62, 1.45, -0.6], 0.19)
  const clouds = [0, 1].map((i) => {
    const cloud = pivot(root, [i ? 0.6 : -0.65, 1.1 + i * 0.25, 0.3 - i * 0.2])
    for (const [x, y, s] of [[0, 0, 0.14], [-0.15, -0.03, 0.1], [0.15, -0.02, 0.11]]) ball(cloud, '#f4f8ff', [x, y, 0], s)
    return cloud
  })
  return rig(root, (action, t) => {
    clouds.forEach((c, i) => (c.position.x += sin(t * 0.6 + i * 3) * 0.3))
    if (action === 'sunrise') sunball.position.y += min(1, (t % 5) / 3) * 1.1 - 1
    else if (action === 'spin') peaks.rotation.y += t * 0.9
  })
}
