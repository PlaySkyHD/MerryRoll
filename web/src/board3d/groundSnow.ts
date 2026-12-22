import * as THREE from 'three'

/** Snow shading of the ground and the tile rims: wind drifts, tonal variation and ice glitter. */

export interface SnowUniforms {
  /** Warm light spreading from the tree, 0..1. */
  treeGlow: { value: number }
  /** Drives the glitter; constant = still. */
  time: { value: number }
}

/**
 * Seamless wind-packed snow: slope in r/g, height in b, ice grain in a.
 * Steep lee sides and long windward slopes read as drifts, not as water.
 */
export function driftTexture(): THREE.DataTexture {
  const size = 256
  const height = new Float32Array(size * size)
  const data = new Uint8Array(size * size * 4)
  const T = Math.PI * 2
  const ridge = (p: number) => {
    const f = p / T - Math.floor(p / T)
    return f < 0.72 ? THREE.MathUtils.smootherstep(f, 0, 0.72) : 1 - THREE.MathUtils.smootherstep(f, 0.72, 1)
  }
  for (let y = 0; y < size; y++) {
    const v = (y / size) * T
    for (let x = 0; x < size; x++) {
      const u = (x / size) * T
      const bend = 1.1 * Math.sin(u + 0.6 * Math.sin(2 * v)) + 0.55 * Math.sin(3 * u - 2 * v + 1.3)
      const patch = 0.5 + 0.5 * Math.sin(u - v + 1.2 * Math.sin(2 * u + v))
      const large = ridge(3 * v + u + bend)
      const small = ridge(11 * v + 2 * u + 2.1 * bend + 0.8 * Math.sin(5 * u + v))
      height[y * size + x] = 0.62 * large + (0.1 + 0.2 * patch) * small
    }
  }
  let seed = 91
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (dx: number, dy: number) => height[((y + dy + size) % size) * size + ((x + dx + size) % size)]!
      seed = (seed * 16807) % 2147483647
      const i = (y * size + x) * 4
      data[i] = 127.5 + THREE.MathUtils.clamp((at(1, 0) - at(-1, 0)) * 900, -127, 127)
      data[i + 1] = 127.5 + THREE.MathUtils.clamp((at(0, 1) - at(0, -1)) * 900, -127, 127)
      data[i + 2] = 255 * Math.min(1, height[y * size + x]! / 0.92)
      data[i + 3] = (seed / 2147483647) * 255
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 2
  map.needsUpdate = true
  return map
}

/** Ice crystals on a surface grid: many faint points, a few that flash as small stars. */
export const GLITTER = /* glsl */ `
  vec3 crystal(vec2 cell) {
    vec3 h = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.xxy + h.yzz) * h.zyx);
  }
  vec3 glitter(vec2 at, float amount) {
    vec2 grid = at * 13.0;
    vec3 ice = crystal(floor(grid));
    if (ice.z < 1.0 - 0.075 * amount) return vec3(0.0);
    vec2 p = fract(grid) - 0.35 - 0.3 * ice.xy;
    float glint = 0.5 + 0.5 * sin(time * (0.8 + ice.x) + ice.y * 40.0);
    float d = length(p);
    float light = smoothstep(0.2, 0.04, d) * glint * glint;
    if (ice.x > 0.72) light += (0.35 + 0.65 * glint) * smoothstep(0.35, 0.1, d) * 0.004 / (0.004 + abs(p.x * p.y));
    vec3 tint = ice.y > 0.6 ? vec3(1.0, 0.9, 0.74) : vec3(0.82, 0.93, 1.0);
    return tint * light;
  }
`

/** Patches the shared snow ground: drifts, glitter, the glow around the tree and the night beyond the board. */
export function patchGround(mat: THREE.MeshStandardMaterial, uniforms: SnowUniforms, drifts: THREE.Texture): void {
  mat.userData.uniforms = uniforms
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { drifts: { value: drifts } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vGround;
        uniform float treeGlow;
        uniform float time;
        uniform sampler2D drifts;
        ${GLITTER}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float outside = length(vec2(vGround.x / 9.4, (vGround.z - 0.2) / 6.2));
        // Roofs and hills keep their plain snow.
        float open = (1.0 - smoothstep(0.42, 0.62, vGround.y)) * (1.0 - smoothstep(1.7, 2.3, outside));
        vec4 broad = texture2D(drifts, vGround.xz * vec2(0.13, 0.17));
        vec4 close = texture2D(drifts, mat2(0.94, 0.34, -0.34, 0.94) * vGround.xz * 0.47 + 0.31);
        float crest = broad.b * 0.7 + close.b * 0.3;
        diffuseColor.rgb *= mix(vec3(0.68, 0.79, 0.98), vec3(0.13, 0.21, 0.46), smoothstep(0.72, 1.6, outside));
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.8, 0.84, 0.97), vec3(1.2, 1.15, 1.07), smoothstep(0.15, 0.95, crest)), open);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 lean = ((broad.rg - 0.5) * 0.9 + (close.rg - 0.5) * 0.46) * open;
        #ifdef USE_NORMALMAP_TANGENTSPACE
          // Footprints and runners stay readable: they press the drifts flat and hold a little shade.
          float trodden = smoothstep(0.05, 0.3, length(mapN.xy));
          lean *= 1.0 - 0.85 * trodden;
          diffuseColor.rgb *= 1.0 - 0.1 * trodden * open;
        #endif
        normal = normalize(normal - (viewMatrix * vec4(lean.x, 0.0, lean.y, 0.0)).xyz);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float reach = length(vec2(vGround.x, (vGround.z - 0.4) * 1.12));
        float warm = exp(-reach * reach / mix(5.0, 17.0, treeGlow)) * mix(0.24, 1.0, treeGlow);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.55, 0.2) * warm;
        float level = smoothstep(0.5, 0.8, dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
        totalEmissiveRadiance += glitter(vGround.xz, 0.55 + 0.6 * crest) * level * smoothstep(1.9, 0.9, outside);`,
      )
  }
}
