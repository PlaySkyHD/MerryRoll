import * as THREE from 'three'
import { GLITTER, type SnowUniforms } from './groundSnow'

/** Patched standard materials of the tiles. Per-tile variation comes from the tile's position, so it needs no extra attributes. */

/** Outer size of the inlaid plate, used for its distance field. */
export const PLATE = { width: 1.15, depth: 0.93, corner: 0.2, frame: 0.1 }

/** 0..1, fixed per tile (the sinking animation only moves y). */
const TILE_SEED = /* glsl */ `
  float tileSeed(mat4 m) { return fract(sin(dot(m[3].xz, vec2(12.9898, 78.233))) * 4375.5453); }
`

/** Painted parts: `color` and `finish` (roughness, metalness, glow) per vertex, plus a soft light edge. */
export function symbolMaterial(rim: THREE.ColorRepresentation, strength: number, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, ...extra })
  const edge = { value: new THREE.Color(rim).multiplyScalar(strength) }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.edge = edge
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 finish;\nvarying vec3 vFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFinish;\nuniform vec3 edge;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float graze = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        // A crisp window of light on everything glazed or polished.
        float gleam = smoothstep(0.93, 0.975, dot(reflect(-normalize(vViewPosition), normal), vec3(-0.3, 0.62, 0.725)));
        totalEmissiveRadiance += vec3(1.0, 0.96, 0.9) * gleam * max(0.0, 0.62 - 1.4 * vFinish.x);
        totalEmissiveRadiance += diffuseColor.rgb * vFinish.z + edge * graze * (1.0 - 0.6 * vFinish.y);`,
      )
  }
  return mat
}

/** Seamless hoarfrost: feathery crystals in r, soft cloud in g. */
export function frostTexture(): THREE.DataTexture {
  const size = 256
  const frost = new Float32Array(size * size)
  let seed = 53
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const dab = (x: number, y: number, light: number) => {
    const i = ((Math.round(y) % size) + size) % size * size + (((Math.round(x) % size) + size) % size)
    frost[i] = Math.min(1, frost[i]! + light)
  }
  /** One fern: a stem with side needles at 60 degrees. */
  const needle = (x: number, y: number, a: number, length: number, depth: number) => {
    for (let s = 0; s < length; s++) {
      const px = x + Math.cos(a) * s
      const py = y + Math.sin(a) * s
      const light = 0.75 * (1 - s / length)
      dab(px, py, light)
      dab(px + 1, py, light * 0.4)
      dab(px, py + 1, light * 0.4)
      if (depth > 0 && s % 5 === 3) for (const side of [-1, 1]) needle(px, py, a + side * 1.047, (length - s) * 0.42, depth - 1)
    }
  }
  for (let i = 0; i < 20; i++) needle(random() * size, random() * size, random() * 6.28, 50 + random() * 60, 1)
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [u, v] = [(x / size) * Math.PI * 2, (y / size) * Math.PI * 2]
      const i = y * size + x
      data[i * 4] = frost[i]! * 255
      data[i * 4 + 1] = 127.5 + 62 * Math.sin(2 * u + Math.sin(3 * v)) * Math.cos(2 * v - Math.sin(u)) + 60 * Math.sin(5 * u - 3 * v + 2 * Math.sin(v))
      data[i * 4 + 3] = 255
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

/** Inlay: enamel frame in the field's colour, a gilded fillet and frosted glass over engraved rays. */
export function plateMaterial(frost: THREE.Texture): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.frost = { value: frost }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vPlate;\nvarying float vSeed;\n${TILE_SEED}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlate = position.xz;\nvSeed = tileSeed(instanceMatrix);')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vPlate;
        varying float vSeed;
        uniform sampler2D frost;
        const vec2 HALF = vec2(${(PLATE.width / 2).toFixed(4)}, ${(PLATE.depth / 2).toFixed(4)});
        const float FRAME = ${PLATE.frame.toFixed(4)};`,
      )
      .replace(
        '#include <color_fragment>',
        `vec2 q = abs(vPlate) - HALF + ${PLATE.corner.toFixed(4)};
        // Distance from the outer edge of the plate inwards.
        float inward = ${PLATE.corner.toFixed(4)} - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
        float soft = fwidth(inward);
        float enamel = 1.0 - smoothstep(FRAME - soft, FRAME + soft, inward);
        float fillet = smoothstep(FRAME - soft, FRAME + soft, inward) * (1.0 - smoothstep(FRAME + 0.02 - soft, FRAME + 0.02 + soft, inward));
        vec4 ice = texture2D(frost, vPlate * 0.8 + vSeed * vec2(3.7, 9.1));
        float ray = sin(atan(vPlate.y * 1.12, vPlate.x) * 16.0);
        float spread = length(vPlate / HALF);
        ray = smoothstep(-0.3, 0.3, ray) * smoothstep(0.1, 0.45, spread);
        float rime = smoothstep(0.24, 0.0, inward - FRAME - 0.05 * ice.g);
        vec3 glass = mix(vec3(0.96, 0.94, 0.9), vColor.rgb, 0.13 + 0.2 * ray + 0.13 * smoothstep(0.35, 1.0, spread));
        glass = mix(glass, vec3(0.97, 0.98, 1.0), clamp(ice.r * (0.12 + 0.85 * rime) + 0.3 * rime * ice.g, 0.0, 0.85));
        vec3 glaze = vColor.rgb * (0.86 + 0.3 * smoothstep(0.0, FRAME, inward) + 0.1 * ice.g);
        diffuseColor.rgb = mix(mix(glass, glaze, enamel), vec3(1.0, 0.68, 0.18), fillet);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.3 + 0.4 * ice.r, 0.16, enamel), 0.24, fillet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.4 * fillet;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(0.16, 0.34, fillet);')
  }
  return mat
}

/** Wooden tile sides; the gold inlay keeps its metal look under any tint. */
export function stoneMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 0.4 })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${TILE_SEED}`)
      // Every tile shows another stretch of the plank; whole ornaments only.
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x += floor(tileSeed(instanceMatrix) * 12.0) / 12.0;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `float gilt = smoothstep(0.42, 0.55, diffuseColor.r - diffuseColor.b) * smoothstep(0.36, 0.5, diffuseColor.g) * step(0.45, vMapUv.y) * step(vMapUv.y, 0.72);
        diffuseColor.rgb = mix(diffuseColor.rgb * vColor.rgb, vec3(1.0, 0.66, 0.16), gilt);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.24, gilt);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.4 * gilt;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.36 * gilt;')
  }
  return mat
}

/** Drifted snow around the foot of a tile: grainy, with a ragged outer edge that melts into the ground. */
export function bedMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, transparent: true, depthWrite: false })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBed;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBed = (instanceMatrix * vec4(position, 1.0)).xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBed;\nfloat grit(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 4375.5453); }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float ragged = 0.5 + 0.25 * sin(vBed.x * 23.0 + 3.0 * sin(vBed.y * 11.0)) + 0.25 * sin(vBed.y * 27.0 + 2.0 * sin(vBed.x * 13.0));
        diffuseColor.rgb *= 0.93 + 0.1 * grit(floor(vBed * 70.0)) + 0.12 * (ragged - 0.5);
        diffuseColor.a *= mix(0.55 + 0.45 * ragged, 1.0, diffuseColor.a);`,
      )
  }
  return mat
}

/** Snow on the tiles: every rim hangs down differently, hollows are blue, crests glitter. */
export function rimMaterial(color: THREE.ColorRepresentation, uniforms: SnowUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.82, emissive: 0x5a6688, emissiveIntensity: 0.34 })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.time = uniforms.time
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 hang;\nvarying vec3 vRim;\nvarying float vShade;\nvarying float vUp;\n${TILE_SEED}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float seed = tileSeed(instanceMatrix) * 6.2832;
        // Rounded tongues of snow, a few of them longer.
        float tongue = pow(0.5 + 0.5 * sin(hang.x * 7.0 + seed * 3.0 + 1.3 * sin(hang.x * 2.0 + seed)), 3.0) * (0.45 + 0.55 * sin(hang.x * 2.0 + seed * 5.0));
        transformed.y -= hang.y * 0.105 * max(0.0, tongue);
        transformed.y += (1.0 - hang.y) * 0.002 * sin(hang.x * 5.0 + seed * 2.0);
        vShade = hang.z;
        vUp = normal.y;
        vRim = (instanceMatrix * vec4(transformed, 1.0)).xyz;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRim;\nvarying float vShade;\nvarying float vUp;\nuniform float time;\n${GLITTER}`)
      .replace(
        '#include <color_fragment>',
        `float grain = crystal(floor(vRim.xz * 60.0) + floor(vRim.y * 60.0)).x;
        diffuseColor.rgb *= mix(vec3(0.6, 0.7, 0.95), vec3(1.0), vShade) * (0.96 + 0.06 * grain);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance *= vShade;
        totalEmissiveRadiance += glitter(vRim.xz * 1.35, 1.3) * smoothstep(0.55, 0.85, vUp);`,
      )
  }
  return mat
}
