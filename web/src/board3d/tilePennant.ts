import * as THREE from 'three'
import { FELT, GOLD, LACQUER, merged, painted, type Finish } from './tileSymbols'
import { symbolMaterial } from './tileShading'

/** Start marker: a painted, gold-ringed pole with a swallow-tailed cloth pennant. One mesh, one draw call. */

export interface Pennant {
  mesh: THREE.Mesh
  /** `time` drives the cloth, `strength` 0 lets it hang still in its folds. */
  update(time: number, strength: number): void
}

const POLE = 1.02
const LENGTH = 0.47
const TOP = 0.965
const DROP = 0.31
const COLS = 18
const ROWS = 8
const CLOTH: Finish = [0.62, 0, 0.24]

/** Half height of the cloth at `u` along its length and how far the tail is cut in. */
const taper = (u: number) => (DROP / 2) * (1 - 0.42 * u)

function clothGeometry(): THREE.BufferGeometry {
  const v: number[] = []
  const index: number[] = []
  for (let j = 0; j <= ROWS; j++) {
    const s = (j / ROWS) * 2 - 1
    for (let i = 0; i <= COLS; i++) {
      const u = i / COLS
      const x = u * LENGTH * (1 - 0.3 * (1 - Math.abs(s)) * u)
      v.push(x, TOP - DROP / 2 + s * taper(u) - 0.03 * u, 0)
      if (i === COLS || j === ROWS) continue
      const a = j * (COLS + 1) + i
      index.push(a, a + 1, a + COLS + 2, a, a + COLS + 2, a + COLS + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Flat star sewn onto the cloth, readable from both sides. */
function emblem(): THREE.BufferGeometry {
  const v: number[] = []
  const [cx, cy] = [0.17, TOP - DROP / 2 - 0.01]
  for (const side of [1, -1]) {
    for (let i = 0; i < 10; i++) {
      const p = (k: number) => {
        const r = k % 2 === 0 ? 0.088 : 0.038
        const a = Math.PI / 2 + (k * Math.PI) / 5
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, side * 0.009]
      }
      const [a, b] = side > 0 ? [i, i + 1] : [i + 1, i]
      // Split once, so the star follows the folds.
      const [m, q, r] = [[cx, cy, side * 0.011], p(a), p(b)]
      const half = (s: number[], t: number[]) => s.map((x, k) => (x + t[k]!) / 2)
      const [mq, qr, rm] = [half(m, q), half(q, r), half(r, m)]
      v.push(...m, ...mq, ...rm, ...mq, ...q, ...qr, ...rm, ...qr, ...r, ...mq, ...qr, ...rm)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.computeVertexNormals()
  return g
}

export function buildPennant(): Pennant {
  const cloth = clothGeometry()
  const red = new THREE.Color(0xb3202e)
  const hem = new THREE.Color(0xffc545)
  let n = 0
  const clothPart = painted(cloth, (_x, _y, _z, out) => {
    const row = Math.floor(n / (COLS + 1))
    const col = n++ % (COLS + 1)
    out.copy(row === 0 || row === ROWS || col >= COLS - 1 ? hem : red)
  }, CLOTH)

  const pole = new THREE.CylinderGeometry(0.036, 0.044, POLE, 14, 34)
  pole.translate(0, POLE / 2, 0)
  const cream = new THREE.Color(0xf6ead6)
  const stripe = new THREE.Color(0x9c2433)
  const polePart = painted(pole, (x, y, z, out) => {
    const turn = Math.atan2(z, x) / (Math.PI * 2) + y * 4.4
    out.copy(cream).lerp(stripe, THREE.MathUtils.smoothstep(Math.abs(((turn % 1) + 1) % 1 - 0.5), 0.2, 0.3))
  }, LACQUER)
  const ring = (y: number, r: number) => new THREE.TorusGeometry(r, 0.016, 6, 16).rotateX(Math.PI / 2).translate(0, y, 0)
  const knob = new THREE.SphereGeometry(0.066, 16, 12).translate(0, POLE + 0.045, 0)
  const snow = new THREE.SphereGeometry(0.115, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 0.6, 1).translate(0, 0.01, 0)
  const gold = 0xf5b433
  const geo = merged([
    clothPart,
    painted(emblem(), 0xffd257, GOLD),
    polePart,
    painted(ring(POLE - 0.02, 0.038), gold, GOLD),
    painted(ring(TOP - DROP - 0.015, 0.04), gold, GOLD),
    painted(knob, gold, GOLD),
    painted(snow, 0xc4cfe8, [FELT[0], 0, 0.1]),
  ])
  // Share of the wind: only what is sewn to the cloth moves.
  const pos = geo.getAttribute('position')
  const moving = clothPart.getAttribute('position').count + 240
  geo.setAttribute('wind', new THREE.Float32BufferAttribute(Array.from({ length: pos.count }, (_, i) => (i < moving ? pos.getX(i) / LENGTH : 0)), 1))

  const mat = symbolMaterial(0xffc9a0, 0.18, { side: THREE.DoubleSide })
  const uniforms = { sway: { value: 0 }, flutter: { value: 0 } }
  const base = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, renderer) => {
    base.call(mat, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    // Folds deepen towards the free end; the slope of the same wave bends the normal.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wind;\nuniform float sway;\nuniform float flutter;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        float phase = wind * 11.0 - position.y * 5.0 - flutter;
        float depth = 0.05 * smoothstep(0.0, 0.45, wind);
        float turned = wind > 0.0 ? sway + 0.22 : 0.0;
        mat2 turn = mat2(cos(turned), sin(turned), -sin(turned), cos(turned));
        if (wind > 0.0) {
          objectNormal = normalize(objectNormal + vec3(-depth * 19.0 * cos(phase), depth * 5.0 * cos(phase), 0.0) * sign(objectNormal.z));
          objectNormal.xz = turn * objectNormal.xz;
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.z += depth * sin(phase);
        transformed.xz = turn * transformed.xz;`,
      )
  }
  mat.customProgramCacheKey = () => 'pennant'
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.name = 'start-pennant'
  return {
    mesh,
    update(time, strength) {
      uniforms.flutter.value = strength * time * 4.2
      uniforms.sway.value = strength * (0.16 * Math.sin(time * 1.9) + 0.07 * Math.sin(time * 4.7))
    },
  }
}
