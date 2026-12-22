import * as THREE from 'three'
import type { Bulb } from './treeGarlands'

/**
 * Fairy light on the tree without real lights: every vertex knows how close it
 * is to the bulbs of each garland (baked once), the shader multiplies that with
 * the current garland levels and adds warm light in the surface's own color.
 */
export interface TreeGlow {
  /** Brightness of garlands 1–4 and 5 (0..1). */
  levels: { value: THREE.Vector4 }
  top: { value: number }
}

export const createTreeGlow = (): TreeGlow => ({ levels: { value: new THREE.Vector4() }, top: { value: 0 } })

/** Adds the baked garland light to a standard material. */
export function receiveGlow<M extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(mat: M, glow: TreeGlow, strength = 1): M {
  const uniforms = { garlandLevels: glow.levels, garlandTop: glow.top, glowStrength: { value: strength } }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 glowA;
        attribute vec4 glowB;
        uniform vec4 garlandLevels;
        uniform float garlandTop;
        varying float vGlow;`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = dot(glowA, garlandLevels) + glowB.x * garlandTop;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;\nuniform float glowStrength;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Snow would clip to white and swallow the bulbs: pale surfaces take less, but warmer light.
        float pale = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.0, 0.62, 0.27), vec3(0.6, 0.25, 0.05), pale) * vGlow * glowStrength;`,
      )
  }
  mat.customProgramCacheKey = () => 'tree-glow'
  return mat
}

/** Bakes the distance to the bulbs into the attributes `glowA` / `glowB`. */
export function bakeGlow(geo: THREE.BufferGeometry, bulbs: readonly Bulb[]): THREE.BufferGeometry {
  const pos = geo.getAttribute('position')
  const a = new Uint8Array(pos.count * 4)
  const b = new Uint8Array(pos.count * 4)
  const sum = new Float32Array(5)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    sum.fill(0)
    for (const bulb of bulbs) {
      const dy = y - bulb.position.y
      if (dy > 0.7 || dy < -0.7) continue
      const d2 = dy * dy + (x - bulb.position.x) ** 2 + (z - bulb.position.z) ** 2
      // A tight pool around the bulb plus a wide soft spill.
      if (d2 < 0.5) sum[bulb.garland]! += 0.5 * Math.exp(-d2 * 90) + 0.13 * Math.exp(-d2 * 13)
    }
    for (let g = 0; g < 4; g++) a[i * 4 + g] = Math.min(255, sum[g]! * 255)
    b[i * 4] = Math.min(255, sum[4]! * 255)
  }
  geo.setAttribute('glowA', new THREE.BufferAttribute(a, 4, true))
  geo.setAttribute('glowB', new THREE.BufferAttribute(b, 4, true))
  return geo
}
