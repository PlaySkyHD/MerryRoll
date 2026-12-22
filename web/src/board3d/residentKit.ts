import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Sewing kit for the villagers: painted parts merged into one geometry, dyed per person. */

/** What differs from person to person; everything else has a fixed colour. */
export const DYES = ['coat', 'hat', 'wool', 'hair', 'apron', 'trim'] as const
export type Dye = (typeof DYES)[number]
/** An apron of `null` is not worn. */
export type Outfit = Record<Exclude<Dye, 'apron'>, number> & { apron: number | null }

export type V3 = [number, number, number]
/** Baked light at a point of the finished model, 1 = full. */
export type Shade = (p: THREE.Vector3) => number

export const { clamp, lerp, smoothstep } = THREE.MathUtils

export class Sewing {
  private readonly parts: THREE.BufferGeometry[] = []
  private frame = new THREE.Matrix4()

  /** Builds nested parts turned by `rx` and scaled around `pivot`. */
  within(pivot: V3, rx: number, scale: number, build: () => void) {
    const outer = this.frame
    this.frame = outer
      .clone()
      .multiply(new THREE.Matrix4().makeTranslation(...pivot))
      .multiply(new THREE.Matrix4().makeRotationX(rx).scale(new THREE.Vector3(scale, scale, scale)))
      .multiply(new THREE.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]))
    build()
    this.frame = outer
  }

  add(g: THREE.BufferGeometry, color: number | Dye, shade?: Shade): this {
    const n = g.getAttribute('position').count
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i))
    const c = new THREE.Color(typeof color === 'number' ? color : 0xffffff)
    const colors = new Float32Array(n * 3)
    const p = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      const s = shade ? shade(p.fromBufferAttribute(g.getAttribute('position'), i)) : 1
      colors.set([c.r * s, c.g * s, c.b * s], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.setAttribute('dye', new THREE.BufferAttribute(new Float32Array(n).fill(typeof color === 'number' ? 0 : DYES.indexOf(color) + 1), 1))
    g.deleteAttribute('uv')
    g.applyMatrix4(this.frame)
    this.parts.push(g)
    return this
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts)
    if (!g) throw new Error('merge failed')
    for (const p of this.parts) p.dispose()
    return g
  }
}

/** Felt catches more light at grazing angles, like the soft parts of the player figures. */
const FELT = `
#include <normal_fragment_maps>
float fuzz = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
diffuseColor.rgb = mix(diffuseColor.rgb, sqrt(diffuseColor.rgb) * 0.9, fuzz * 0.4);`

/**
 * One material for all villagers: the instanced attribute `who` picks the
 * outfit, the vertex attribute `dye` the piece of it.
 */
export function createClothMaterial(outfits: readonly Outfit[]): THREE.MeshStandardMaterial {
  const palette = outfits.flatMap((o) =>
    DYES.map((d) => {
      const hex = o[d]
      // Negative = tucked away under the coat.
      return hex === null ? new THREE.Vector3(-1, -1, -1) : new THREE.Vector3(...new THREE.Color(hex).toArray())
    }),
  )
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.palette = { value: palette }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float dye;
        attribute float who;
        uniform vec3 palette[${palette.length}];`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vec3 cloth = dye > 0.5 ? palette[int(who + 0.5) * ${DYES.length} + int(dye + 0.5) - 1] : vec3(1.0);
        vColor.rgb *= max(cloth, 0.0);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (cloth.r < 0.0) transformed.xz *= 0.8;`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', FELT)
  }
  m.customProgramCacheKey = () => `resident-cloth-${palette.length}`
  return m
}
