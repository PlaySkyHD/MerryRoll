import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { drapeRadius, radiusAt, type Branch } from './treeFir'

/** Garland base heights, bottom (stage 1) to top (stage 5). */
const GARLAND_Y = [0.62, 1.07, 1.52, 1.95, 2.35]
/** Garlands run around the visible side only (radians left and right of the camera). */
const ARC = 2.15
/** Warm fairy-light colors (display colors, not tone mapped): mostly warm white, some amber. */
const LIT_COLORS = [0xffd68a, 0xffe7b4, 0xffc05a, 0xffdc98, 0xffa648].map((c) => new THREE.Color(c))

export interface Bulb {
  position: THREE.Vector3
  garland: number
  color: THREE.Color
}

/** Swagged cables with sockets (one geometry) and the bulb positions, garland by garland. */
export function layoutGarlands(branches: readonly Branch[]): { bulbs: Bulb[]; cable: THREE.BufferGeometry } {
  const bulbs: Bulb[] = []
  const parts: THREE.BufferGeometry[] = []
  GARLAND_Y.forEach((y0, garland) => {
    const r0 = radiusAt(y0)
    const count = Math.round((ARC * 2 * r0) / 0.155)
    const swags = Math.max(4, Math.round(count / 6))
    // Height swags between the branch tips; the radius rests on the branches, smoothed like a taut cable.
    const height = (f: number) =>
      y0 + 0.06 - 0.12 * Math.abs(Math.sin(f * swags * Math.PI)) + 0.03 * Math.sin(f * 9 + garland * 2)
    const at = (f: number, lift: number, down = 0) => {
      const phi = (f * 2 - 1) * ARC
      const y = height(f) - down
      let r = 0
      for (let k = -2; k <= 2; k++) r += drapeRadius(branches, phi + (k * 0.05) / r0, y) / 5
      r += lift
      return new THREE.Vector3(Math.sin(phi) * r, y, Math.cos(phi) * r)
    }
    const curve: THREE.Vector3[] = []
    for (let k = 0; k <= count * 2; k++) curve.push(at(k / (count * 2), 0.04))
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve), count * 2, 0.0065, 3))
    for (let k = 0; k < count; k++) {
      const f = (k + 0.5) / count
      const p = at(f, 0.045)
      const socket = new THREE.CylinderGeometry(0.014, 0.02, 0.035, 5, 1, true)
      socket.translate(p.x, p.y - 0.012, p.z)
      parts.push(socket)
      bulbs.push({ position: at(f, 0.09, 0.04), garland, color: LIT_COLORS[(bulbs.length * 7) % LIT_COLORS.length]! })
    }
  })
  const cable = mergeGeometries(parts)!
  parts.forEach((g) => g.dispose())
  return { bulbs, cable }
}

/**
 * Small pear-shaped bulbs. `lit` (0..1, per instance) blends from dim frosted
 * glass (normal shading) to a display-color glow with a hot core.
 */
export function buildBulbs(bulbs: readonly Bulb[]): { mesh: THREE.InstancedMesh; lit: THREE.InstancedBufferAttribute } {
  const geo = new THREE.SphereGeometry(0.042, 7, 5)
  geo.scale(1, 1.25, 1)
  const lit = new THREE.InstancedBufferAttribute(new Float32Array(bulbs.length), 1)
  lit.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('lit', lit)
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22 })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lit;\nvarying float vLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit;\ntransformed *= 1.0 + 0.12 * step(0.001, lit);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLit;')
      // Unlit glass is clear grey-blue, whatever its light color would be.
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 lightColor = vColor.rgb;\nfloat rim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));\ndiffuseColor.rgb = mix(vec3(0.07, 0.13, 0.12), vec3(0.62, 0.7, 0.78), rim * rim);')
      .replace(
        '#include <tonemapping_fragment>',
        `#include <tonemapping_fragment>
        float core = pow(clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
        vec3 glowing = mix(lightColor, vec3(1.0, 0.93, 0.74), core * 0.8) * mix(vec3(1.0, 0.72, 0.4), vec3(1.0), core) * vLit;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, glowing, step(0.001, vLit));`,
      )
  }
  mat.customProgramCacheKey = () => 'tree-bulb'
  const mesh = new THREE.InstancedMesh(geo, mat, bulbs.length)
  const m = new THREE.Matrix4()
  bulbs.forEach((b, i) => {
    mesh.setMatrixAt(i, m.makeTranslation(b.position.x, b.position.y, b.position.z))
    mesh.setColorAt(i, b.color)
  })
  return { mesh, lit }
}
