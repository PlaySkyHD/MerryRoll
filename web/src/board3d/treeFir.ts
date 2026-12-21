import * as THREE from 'three'

export const TREE_TOP = 2.98

/** Deterministic pseudo-random sequence. */
export function random(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

/** Radius of the branch tips at height `y`. */
export function radiusAt(y: number): number {
  return 0.09 + 1.55 * Math.pow(Math.max(0, (2.98 - y) / 2.64), 0.94)
}

const NEEDLE_DARK = new THREE.Color(0x0b2c1b)
const NEEDLE = new THREE.Color(0x1b5f37)
const NEEDLE_TIP = new THREE.Color(0x4a9455)
const SNOW = new THREE.Color(0xe4ebf7)
const SNOW_EDGE = new THREE.Color(0x8ea4cf)

/** Growing triangle list with explicit normals and vertex colors. */
class Soup {
  readonly position: number[] = []
  readonly normal: number[] = []
  readonly color: number[] = []
  vertex(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) {
    this.position.push(p.x, p.y, p.z)
    this.normal.push(n.x, n.y, n.z)
    this.color.push(c.r, c.g, c.b)
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    return g
  }
}

export interface Branch {
  angle: number
  /** Radius and height of root and tip. */
  r0: number
  y0: number
  r1: number
  y1: number
  /** Half width of the frond. */
  width: number
  twigs: number
  /** 0 = bare … 1 = heavy snow. */
  snow: number
  shade: number
}

/** Point on the spine as [radius, height]: leaves the trunk flat, droops towards the tip. */
function spineAt(b: Branch, t: number): [number, number] {
  return [b.r0 + (b.r1 - b.r0) * t, b.y0 - (b.y0 - b.y1) * (0.45 * t + 0.55 * t * t * t)]
}

/** Where a cable resting on the branches touches them, for an angle and height. */
export function drapeRadius(branches: readonly Branch[], angle: number, y: number): number {
  let best = radiusAt(y) * 0.86
  for (const b of branches) {
    const across = Math.abs(Math.atan2(Math.sin(angle - b.angle), Math.cos(angle - b.angle))) * b.r1
    if (across > b.width || y > b.y0 || y < b.y1) continue
    let t = 1
    while (t > 0 && spineAt(b, t)[1] < y) t -= 0.05
    best = Math.max(best, spineAt(b, t)[0] - across * 0.35)
  }
  return best
}

/**
 * One drooping frond: twigs as folded blades left and right of a curved spine
 * (dark at the root, light at the tips), with a lumpy snow pad on its back.
 */
function addBranch(soup: Soup, b: Branch, rnd: () => number) {
  const out = new THREE.Vector3(Math.sin(b.angle), 0, Math.cos(b.angle))
  const side = new THREE.Vector3(Math.cos(b.angle), 0, -Math.sin(b.angle))
  const up = new THREE.Vector3(0, 1, 0)
  const spine = (t: number) => {
    const [r, y] = spineAt(b, t)
    return out.clone().multiplyScalar(r).setY(y)
  }
  const slope = new THREE.Vector3().subVectors(spine(0.9), spine(0.3)).normalize()
  const lift = new THREE.Vector3().crossVectors(slope, side).normalize()
  if (lift.y < 0) lift.negate()
  // Foliage shading: facet normals bend towards the crown's outward direction.
  const soft = out.clone().multiplyScalar(0.55).addScaledVector(up, 0.75).normalize()

  const c = new THREE.Color()
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  const n = new THREE.Vector3()
  const face = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, cp: THREE.Color, cq: THREE.Color, cr: THREE.Color) => {
    n.crossVectors(e1.subVectors(q, p), e2.subVectors(r, p)).normalize()
    if (n.dot(lift) < 0) n.negate()
    n.lerp(soft, 0.4).normalize()
    soup.vertex(p, n, cp)
    soup.vertex(q, n, cq)
    soup.vertex(r, n, cr)
  }
  const blade = (root: THREE.Vector3, dir: THREE.Vector3, length: number, half: number, t: number, snowy: boolean) => {
    const tip = root.clone().addScaledVector(dir, length).addScaledVector(up, -length * 0.22)
    const across = new THREE.Vector3().crossVectors(dir, lift).normalize()
    const mid = root.clone().lerp(tip, 0.4)
    const left = mid.clone().addScaledVector(across, half)
    const right = mid.clone().addScaledVector(across, -half)
    const ridge = mid.clone().addScaledVector(lift, half * 0.75)
    const light = (0.35 + 0.65 * t) * b.shade * (0.85 + rnd() * 0.3)
    const cr = c.copy(NEEDLE_DARK).lerp(NEEDLE, t * 0.5).clone()
    const cm = c.copy(NEEDLE_DARK).lerp(NEEDLE, 0.25 + 0.75 * t).multiplyScalar(light).clone()
    const ct = c.copy(NEEDLE).lerp(NEEDLE_TIP, 0.25 + 0.75 * t).multiplyScalar(light).clone()
    const ch = cm.clone().lerp(ct, 0.6)
    if (snowy) {
      ch.lerp(SNOW, 0.8)
      ct.lerp(SNOW, 0.25)
    }
    face(root, left, ridge, cr, cm, ch)
    face(left, tip, ridge, cm, ct, ch)
    face(root, ridge, right, cr, ch, cm)
    face(right, ridge, tip, cm, ch, ct)
  }

  const profile = (t: number) => Math.pow(1 - t, 0.62) * (0.45 + 0.55 * Math.min(1, t * 4))
  for (let i = 0; i < b.twigs; i++) {
    const t = 0.1 + (0.86 * (i + rnd() * 0.5)) / b.twigs
    const root = spine(t)
    for (const s of [-1, 1]) {
      const spread = 0.95 - 0.35 * t + (rnd() - 0.5) * 0.3
      const dir = new THREE.Vector3().addScaledVector(slope, Math.cos(spread)).addScaledVector(side, s * Math.sin(spread)).normalize()
      const length = (b.width * profile(t) * (0.85 + rnd() * 0.35)) / Math.sin(spread) + 0.05
      blade(root, dir, length, 0.014 + 0.045 * b.width, t, rnd() < b.snow * 0.24)
    }
  }
  blade(spine(0.86), slope, 0.1 + b.width * 0.25, 0.016 + 0.045 * b.width, 1, rnd() < b.snow * 0.5)

  if (b.snow < 0.25) return
  // Snow pad: a soft ridge with a wavy outline, thickest in the middle.
  const rows = 7
  const cols = 4
  const from = 0.42 + rnd() * 0.22
  const to = 0.88 + rnd() * 0.1
  const phase = rnd() * 6
  const grid: { p: THREE.Vector3; n: THREE.Vector3; c: THREE.Color }[][] = []
  for (let i = 0; i <= rows; i++) {
    const f = i / rows
    const t = from + (to - from) * f
    const round = Math.sin(Math.PI * (0.06 + f * 0.88))
    const half = b.width * b.snow * (0.3 + 0.5 * profile(t)) * Math.pow(round, 0.7) * (i % 2 ? 1.12 : 0.84)
    const thick = (0.025 + 0.13 * b.width) * round
    const row = []
    for (let k = 0; k <= cols; k++) {
      const u = (k / cols) * 2 - 1
      const wave = 0.03 * b.width * Math.sin(phase + i * 2.4 + k * 1.7)
      const p = spine(t)
        .addScaledVector(side, u * half + wave)
        .addScaledVector(lift, 0.022 + thick * (1 - u * u))
        .addScaledVector(up, -Math.abs(u) * half * 0.2)
      const normal = lift
        .clone()
        .addScaledVector(side, u * 1.3)
        .addScaledVector(slope, (f - 0.45) * 0.9)
        .normalize()
      row.push({ p, n: normal, c: SNOW.clone().lerp(SNOW_EDGE, Math.min(1, u * u * 0.9 + (f < 0.1 ? 0.5 : 0))) })
    }
    grid.push(row)
  }
  const put = (v: { p: THREE.Vector3; n: THREE.Vector3; c: THREE.Color }) => soup.vertex(v.p, v.n, v.c)
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < cols; k++) {
      const [p00, p01, p10, p11] = [grid[i]![k]!, grid[i]![k + 1]!, grid[i + 1]![k]!, grid[i + 1]![k + 1]!]
      ;[p00, p10, p11, p00, p11, p01].forEach(put)
    }
  }
}

/** The branches of the crown (one merged, vertex-colored geometry) and their layout. */
export function buildFir(): { geometry: THREE.BufferGeometry; branches: Branch[] } {
  const rnd = random(23)
  const soup = new Soup()
  const branches: Branch[] = []
  const add = (b: Branch) => {
    branches.push(b)
    addBranch(soup, b, rnd)
  }
  const TIERS = 8
  for (let i = 0; i < TIERS; i++) {
    const f = i / (TIERS - 1)
    const y = 0.36 + 2.34 * Math.pow(f, 0.94)
    for (const layer of [0, 1]) {
      const yy = y + layer * 0.12
      const r = radiusAt(yy) * (layer ? 0.86 : 1)
      const count = Math.max(6, Math.round(r * 11.5 + 2))
      const phase = rnd() * Math.PI * 2
      for (let k = 0; k < count; k++) {
        const angle = phase + ((k + (rnd() - 0.5) * 0.45) / count) * Math.PI * 2
        const facing = Math.cos(angle)
        // The far side is never seen; every other branch keeps the outline.
        if (facing < -0.45 && k % 2) continue
        const tip = r * (0.92 + rnd() * 0.15)
        const length = 0.24 + 0.5 * r * (0.9 + rnd() * 0.2)
        const root = Math.max(0.02, tip - length)
        const y1 = yy - 0.05 + (rnd() - 0.5) * 0.08
        add({
          angle,
          r0: root,
          r1: tip,
          y1,
          y0: y1 + 0.1 + (tip - root) * 0.52,
          width: 0.1 + 0.13 * r + rnd() * 0.03,
          twigs: facing < -0.2 ? 5 : r > 0.8 ? 10 : 8,
          snow: rnd() < 0.45 ? 0.1 : 0.35 + rnd() * 0.6,
          shade: (layer ? 0.72 : 1) * (0.85 + rnd() * 0.3),
        })
      }
    }
  }
  // Upright leader shoots right under the star.
  for (let k = 0; k < 7; k++) {
    const angle = (k / 7) * Math.PI * 2 + 0.3
    add({ angle, r0: 0, r1: 0.12 + rnd() * 0.05, y0: TREE_TOP + 0.02, y1: 2.74, width: 0.09, twigs: 5, snow: k % 2 ? 0.7 : 0.1, shade: 1.05 })
  }
  return { geometry: soup.build(), branches }
}

/** Dark, slightly smaller tiers inside the crown: hide the gaps and cast the shadow. */
export function coreGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [new THREE.Vector2(0.01, 0.42)]
  for (let i = 0; i < 8; i++) {
    const y = 0.38 + i * 0.31
    profile.push(new THREE.Vector2(radiusAt(y) * 0.8, y), new THREE.Vector2(radiusAt(y + 0.3) * 0.62, y + 0.27))
  }
  profile.push(new THREE.Vector2(0, TREE_TOP))
  return new THREE.LatheGeometry(profile, 20)
}
