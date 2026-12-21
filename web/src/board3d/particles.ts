import * as THREE from 'three'

/**
 * Short-lived sprites (snow puffs, gold stars) from one fixed pool: one Points
 * object, premultiplied blending so soft snow and additive glints share the
 * draw call. Nothing is allocated after creation; an idle pool is not drawn.
 */

const POOL = 140
const GRAVITY = 3.4

const VERTEX = /* glsl */ `
  uniform float scale;
  attribute vec4 tint;
  attribute float size;
  varying vec4 vTint;
  varying float vGlint;
  void main() {
    vTint = tint;
    vGlint = step(size, 0.0);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = abs(size) * scale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`
const FRAGMENT = /* glsl */ `
  varying vec4 vTint;
  varying float vGlint;
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float d = length(p);
    float soft = pow(max(0.0, 1.0 - d), 1.3);
    // Four-pointed glint: a hot core with thin cross rays.
    float rays = max(0.0, 1.0 - d) * 0.05 / (0.05 + abs(p.x * p.y) * 7.0);
    float glint = min(1.0, rays + pow(max(0.0, 1.0 - d * 2.2), 2.0));
    gl_FragColor = vTint * mix(soft, glint, vGlint);
  }
`

export interface Particles {
  points: THREE.Points
  setScale(scale: number): void
  /** Ring of powder snow kicked up at (x, y, z). */
  puff(x: number, y: number, z: number, power: number): void
  /** Golden stars rising from a star field. */
  stars(x: number, y: number, z: number): void
  update(dt: number): void
  clear(): void
}

export function createParticles(): Particles {
  const position = new Float32Array(POOL * 3)
  const tint = new Float32Array(POOL * 4)
  const size = new Float32Array(POOL)
  const velocity = new Float32Array(POOL * 3)
  const age = new Float32Array(POOL)
  const life = new Float32Array(POOL)
  const base = new Float32Array(POOL)
  const gold = new Uint8Array(POOL)
  let next = 0
  let alive = 0
  let seed = 97
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }

  const geo = new THREE.BufferGeometry()
  const attrs = [
    new THREE.BufferAttribute(position, 3),
    new THREE.BufferAttribute(tint, 4),
    new THREE.BufferAttribute(size, 1),
  ]
  for (const a of attrs) a.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('position', attrs[0]!)
  geo.setAttribute('tint', attrs[1]!)
  geo.setAttribute('size', attrs[2]!)
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 400 } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 4
  points.visible = false
  points.name = 'particles'

  function emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, seconds: number, isGold: number) {
    const i = next
    next = (next + 1) % POOL
    if (life[i] === 0) alive++
    position[i * 3] = x
    position[i * 3 + 1] = y
    position[i * 3 + 2] = z
    velocity[i * 3] = vx
    velocity[i * 3 + 1] = vy
    velocity[i * 3 + 2] = vz
    base[i] = s
    age[i] = 0
    life[i] = seconds
    gold[i] = isGold
    points.visible = true
  }

  function clear() {
    life.fill(0)
    size.fill(0)
    tint.fill(0)
    alive = 0
    points.visible = false
  }

  return {
    points,
    setScale(scale) {
      mat.uniforms.scale!.value = scale
    },
    puff(x, y, z, power) {
      const n = Math.round(8 + 8 * power)
      const spin = rnd() * 6.28
      for (let k = 0; k < n; k++) {
        const a = spin + ((k + rnd() * 0.7) / n) * Math.PI * 2
        const v = (1.1 + rnd() * 1.1) * (0.55 + 0.45 * power)
        const cx = Math.cos(a)
        const cz = Math.sin(a)
        emit(x + cx * 0.34, y + 0.06, z + cz * 0.34, cx * v, 0.6 + rnd() * 1.2 * power, cz * v, (0.16 + rnd() * 0.16) * (0.6 + 0.4 * power), 0.4 + rnd() * 0.3, 0)
      }
    },
    stars(x, y, z) {
      for (let k = 0; k < 18; k++) {
        const a = ((k + rnd() * 0.5) / 18) * Math.PI * 2
        const v = 0.5 + rnd() * 0.9
        emit(x + Math.cos(a) * 0.3, y + 0.1, z + Math.sin(a) * 0.3, Math.cos(a) * v, 2.6 + rnd() * 1.6, Math.sin(a) * v, 0.42 + rnd() * 0.34, 0.8 + rnd() * 0.5, 1)
      }
    },
    update(dt) {
      if (alive === 0) return
      for (let i = 0; i < POOL; i++) {
        if (life[i] === 0) continue
        const t = (age[i] = age[i]! + dt) / life[i]!
        if (t >= 1) {
          life[i] = 0
          size[i] = 0
          tint.fill(0, i * 4, i * 4 + 4)
          alive--
          continue
        }
        const drag = Math.exp(-dt * (gold[i] ? 1.2 : 3.2))
        velocity[i * 3] = velocity[i * 3]! * drag
        velocity[i * 3 + 1] = velocity[i * 3 + 1]! * drag - GRAVITY * (gold[i] ? 1 : 0.45) * dt
        velocity[i * 3 + 2] = velocity[i * 3 + 2]! * drag
        position[i * 3] = position[i * 3]! + velocity[i * 3]! * dt
        position[i * 3 + 1] = position[i * 3 + 1]! + velocity[i * 3 + 1]! * dt
        position[i * 3 + 2] = position[i * 3 + 2]! + velocity[i * 3 + 2]! * dt
        const o = i * 4
        if (gold[i]) {
          const a = (1 - t * t) * (0.7 + 0.3 * Math.sin(age[i]! * 26 + i))
          size[i] = -base[i]! * (1 - 0.4 * t)
          tint[o] = 1.0 * a
          tint[o + 1] = 0.74 * a
          tint[o + 2] = 0.22 * a
          tint[o + 3] = 0.65 * a
        } else {
          const a = 0.95 * (1 - t) * Math.min(1, t * 8 + 0.4)
          size[i] = base[i]! * (1 + 1.5 * t)
          tint[o] = 0.95 * a
          tint[o + 1] = 0.98 * a
          tint[o + 2] = a
          tint[o + 3] = a
        }
      }
      if (alive === 0) points.visible = false
      for (const a of attrs) a.needsUpdate = true
    },
    clear,
  }
}
