import * as THREE from 'three'
import { addFarTree, type Foliage } from './villageFoliage'
import { Batch, randomizer, surface, type Kit } from './villageKit'
import { snowTone } from './villageNature'

/** Everything behind the village: snowy ridges with mist between them, forest edges, a hamlet, the night sky. */

const { lerp, smoothstep } = THREE.MathUtils

interface Ridge {
  /** Mean depth and height of the crest, widths of its front and back slope. */
  z: number
  h: number
  front: number
  back: number
  wave: number
}

/** Low and close at first: the game camera sees the ground only down to about z = -11.6. */
const RIDGES: readonly Ridge[] = [
  { z: -9.75, h: 0.34, front: 1.35, back: 0.9, wave: 0.16 },
  { z: -11.6, h: 0.72, front: 1.5, back: 1.2, wave: 0.22 },
  { z: -15.5, h: 1.35, front: 3.2, back: 2.4, wave: 0.4 },
  { z: -22, h: 2.2, front: 5.4, back: 4, wave: 0.65 },
  { z: -32, h: 3.3, front: 8, back: 7, wave: 1.0 },
]
const START = -8.35

const crestZ = (r: Ridge, i: number, x: number) => r.z + 0.35 * r.front * Math.sin(x * (0.42 / (1 + i * 0.35)) + i * 1.9)
const crestH = (r: Ridge, i: number, x: number) =>
  r.h + r.wave * (0.65 * Math.sin(x * (0.55 / (1 + i * 0.7)) + i * 2.3) + 0.35 * Math.sin(x * (1.3 / (1 + i * 0.6)) + i))

/** Height of the land behind the village, and how much crest (1) or valley (0) a place is. */
export function landAt(x: number, z: number): { y: number; crest: number } {
  let y = 0
  let crest = 0
  RIDGES.forEach((r, i) => {
    const zc = crestZ(r, i, x)
    const s = z > zc ? 1 - (z - zc) / r.front : 1 - (zc - z) / r.back
    if (s <= 0) return
    const k = z > zc ? s * s * (3 - 2 * s) : Math.sqrt(s)
    // Later ridges stand on a rising plain.
    const h = crestH(r, i, x) * (i ? lerp(0.35, 1, k) : k) * smoothstep(s, 0, 0.35)
    if (h > y) {
      y = h
      crest = k
    }
  })
  return { y: y * smoothstep(-z, -START, -START + 0.8), crest }
}

const ROWS = [START, -8.7, -9.0, -9.3, -9.55, -9.8, -10.05, -10.3, -10.6, -10.9, -11.2, -11.5, -11.8, -12.2, -12.8, -13.5, -14.3, -15.1, -15.9, -17, -18.5, -20, -21.5, -23, -25, -27.5, -30, -32, -34.5]

/** Snowy ridges: pale moonlit crests, blue slopes, mist lying in the hollows. */
export function landGeometry(): THREE.BufferGeometry {
  const batch = new Batch('top', 0.2)
  const cols = 84
  const crests: number[] = []
  const g = surface(cols, ROWS.length - 1, (u, v, out) => {
    const z = ROWS[Math.round(v * (ROWS.length - 1))]!
    const s = u * 2 - 1
    const x = s * lerp(13, 46, Math.abs(s) ** 3)
    const l = landAt(x, z)
    crests.push(l.crest)
    out.set(x, z === START ? -0.06 : l.y + 0.04, z)
  })
  // Rows run away from the camera: turn the faces up.
  const index = g.index!.array
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!]
  g.computeVertexNormals()
  let i = 0
  const near = new THREE.Color()
  batch.add(g, (x, _y, z, out) => {
    const crest = crests[i++]!
    out.copy(HOLLOW).lerp(SLOPE, smoothstep(crest, 0.05, 0.5)).lerp(CREST, smoothstep(crest, 0.62, 1))
    // The front edge matches the ground it starts from.
    snowTone(x, z, near)
    out.lerp(near, 1 - smoothstep(-z, -START, 9.5))
  })
  return batch.build()
}
// The snow shader darkens everything out here, so these are factors, not colors.
const HOLLOW = new THREE.Color(0.62, 0.66, 0.58)
const SLOPE = new THREE.Color(0.36, 0.42, 0.5)
const CREST = new THREE.Color(1.22, 1.1, 0.84)

const MIST = new THREE.Color(0x24376f)

/** Forest edges on the back slopes, dense in patches, with open snow between them. */
export function plantForest(f: Foliage) {
  const rnd = randomizer(21)
  RIDGES.forEach((r, i) => {
    const count = [26, 44, 58, 60, 54][i]!
    const span = [12.5, 14, 19, 27, 38][i]!
    for (let k = 0; k < count; k++) {
      const x = (((k + rnd()) / count) * 2 - 1) * span
      // Clearings.
      if (Math.sin(x * (1.15 / (1 + i * 0.35)) + i * 2.1) + 0.5 * rnd() < (i < 2 ? -0.15 : -0.3)) continue
      const z = crestZ(r, i, x) - (0.05 + rnd() * 0.75) * r.back * 0.8
      const h = (i < 2 ? 0.85 + 0.75 * rnd() : (1.15 + rnd()) * (1 + (i - 2) * 0.25))
      if (hamletNear(x, z)) continue
      addFarTree(f, x, landAt(x, z).y - 0.08, z, h, 17 + k * 3 + i * 101, MIST, [0.1, 0.2, 0.34, 0.5, 0.64][i]!, i < 2 ? 4 : 3)
    }
  })
}

/** Tiny lit houses far out: two groups near the edge of the game view, one on the high ridge. */
const HAMLET: readonly { x: number; z: number; size: number; tower?: boolean }[] = [
  { x: 1.95, z: -9.75, size: 0.2 },
  { x: 2.32, z: -9.85, size: 0.18, tower: true },
  { x: -5.45, z: -9.7, size: 0.2 },
  { x: -5.1, z: -9.85, size: 0.18 },
  { x: 6.35, z: -9.9, size: 0.19 },
  { x: -7.2, z: -20.4, size: 0.62 },
  { x: -6.1, z: -20.9, size: 0.55, tower: true },
  { x: -5.0, z: -20.5, size: 0.6 },
  { x: 6.4, z: -20.6, size: 0.6 },
  { x: 7.5, z: -20.2, size: 0.56 },
]
const hamletNear = (x: number, z: number) => HAMLET.some((h) => Math.abs(x - h.x) < h.size * 1.5 && z > h.z - h.size && z < h.z + h.size * 5)

export function buildHamlet(f: Foliage, k: Kit) {
  const wall = new THREE.Color(0x4a4a72)
  const roof = new THREE.Color(0x8fa3d6)
  HAMLET.forEach((h, i) => {
    const y = landAt(h.x, h.z).y + 0.03
    const s = h.size
    const yaw = (i % 3) * 0.35 - 0.3
    const place = (g: THREE.BufferGeometry) => g.scale(s, s, s).rotateY(yaw).translate(h.x, y, h.z)
    f.add(place(new THREE.BoxGeometry(1.1, 0.75, 0.8).translate(0, 0.37, 0)), wall)
    f.add(place(new THREE.CylinderGeometry(0.02, 0.86, 0.62, 4, 1, true).rotateY(Math.PI / 4).scale(1.1, 1, 0.85).translate(0, 1.02, 0)), roof)
    if (h.tower) {
      f.add(place(new THREE.BoxGeometry(0.4, 1.5, 0.4).translate(0.75, 0.75, 0)), wall)
      f.add(place(new THREE.ConeGeometry(0.34, 0.95, 4).rotateY(Math.PI / 4).translate(0.75, 1.95, 0)), roof)
    }
    for (const x of i % 2 ? [-0.25] : [-0.28, 0.22]) {
      const pane = new THREE.PlaneGeometry(0.2, 0.26)
      const uv = pane.getAttribute('uv')
      for (let j = 0; j < uv.count; j++) uv.setXY(j, 0.09, 0.45)
      k.glass.add(place(pane.translate(x, 0.4, 0.415)), new THREE.Color(0.95, 0.72, 0.45))
    }
    k.halos.push({ position: new THREE.Vector3(h.x, y + 0.4 * s, h.z + 0.6 * s), color: 0x4a2c10, size: 2.1 * s })
  })
}

/** Star sky with a faint band and moon glow above the ridges. Opaque and drawn behind everything. */
export function createSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      vec3 hash(vec2 p) {
        vec3 h = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        h += dot(h, h.yxz + 33.33);
        return fract((h.xxy + h.yzz) * h.zyx);
      }
      float stars(vec2 a, float cells, float share) {
        vec2 g = a * cells;
        vec3 h = hash(floor(g) + 71.0);
        float d = length(fract(g) - 0.2 - 0.6 * h.xy);
        float px = fwidth(g.y);
        float size = px * (0.7 + 0.9 * h.z * h.z);
        return h.z > share ? (1.0 - smoothstep(size * 0.4, size + px * 0.5, d)) * (h.z - share) / (1.0 - share) : 0.0;
      }
      void main() {
        vec3 d = normalize(vDir);
        vec2 a = vec2(atan(d.x, -d.z), asin(d.y));
        float h = clamp(a.y / 0.8, 0.0, 1.0);
        vec3 color = mix(vec3(0.1, 0.165, 0.35), vec3(0.025, 0.045, 0.13), pow(h, 0.4));
        float band = exp(-pow((a.y - 0.42 - 0.35 * a.x) * 4.5, 2.0));
        color += vec3(0.035, 0.045, 0.075) * band * (0.7 + 0.3 * sin(a.x * 9.0 + 3.0 * sin(a.y * 11.0)));
        vec2 m = (a - vec2(-0.42, 0.1)) * vec2(1.0, 1.7);
        color += vec3(0.16, 0.2, 0.28) * exp(-dot(m, m) * 14.0);
        float clear = smoothstep(-0.02, 0.16, a.y);
        color += vec3(0.78, 0.86, 1.0) * clear * (stars(a, 38.0, 0.72) + 0.6 * stars(a + 3.7, 85.0, 0.7 - 0.15 * band));
        color += (hash(gl_FragCoord.xy).x - 0.5) / 160.0;
        gl_FragColor = vec4(color, 1.0);
      }`,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(85, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat)
  sky.name = 'sky'
  // After the solid village: only pixels that really show sky are shaded.
  sky.renderOrder = 0.5
  return sky
}
