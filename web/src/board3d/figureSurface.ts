import * as THREE from 'three'

/**
 * One material for everything on a figure except gold. What a part is made of
 * travels with its vertices: `grain` weighs the four relief patterns of a small
 * procedural texture, `coat` holds roughness, sheen, sparkle and pattern scale.
 */

export type Finish =
  | 'felt' | 'fur' | 'hair' | 'knit' | 'hide' | 'snow' | 'dough' | 'icing'
  | 'skin' | 'wood' | 'leather' | 'gloss' | 'gold'

interface Coat {
  /** Relief strength: felt fibres, fur strands, knitted stitches, crumb. */
  grain: [number, number, number, number]
  roughness: number
  sheen: number
  sparkle: number
  /** Pattern repeats per figure unit. */
  scale: number
}

const coat = (grain: Coat['grain'], roughness: number, sheen: number, scale: number, sparkle = 0): Coat =>
  ({ grain, roughness, sheen, scale, sparkle })

export const COATS: Record<Exclude<Finish, 'gold'>, Coat> = {
  felt: coat([0.55, 0, 0, 0.12], 0.95, 0.75, 6),
  fur: coat([0.25, 0.12, 0, 0], 0.98, 0.9, 6),
  hair: coat([0, 0.5, 0, 0], 0.72, 0.6, 7),
  knit: coat([0.12, 0, 0.85, 0], 0.95, 0.7, 6),
  hide: coat([0.26, 0.17, 0, 0], 0.86, 0.75, 7),
  snow: coat([0.1, 0, 0, 0.16], 0.86, 0.5, 5, 1),
  dough: coat([0, 0, 0, 0.8], 0.82, 0.4, 7),
  icing: coat([0, 0, 0, 0.06], 0.42, 0.3, 9, 0.3),
  skin: coat([0, 0, 0, 0.03], 0.58, 0.4, 8),
  wood: coat([0, 0.6, 0, 0.15], 0.72, 0.4, 6),
  leather: coat([0, 0, 0, 0.08], 0.34, 0.35, 11),
  gloss: coat([0, 0, 0, 0], 0.2, 0.15, 8),
}

// ---------- relief texture ----------

const SIZE = 256
const TAU = Math.PI * 2

function reliefPixels(): Uint8Array {
  let seed = 4711
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const wrap = (v: number, n: number) => ((v % n) + n) % n

  /** Tileable value noise with `nx` by `ny` cells. */
  const lattice = (nx: number, ny: number) => {
    const cells = Float32Array.from({ length: nx * ny }, () => random() * 2 - 1)
    const ease = (t: number) => t * t * (3 - 2 * t)
    return (x: number, y: number) => {
      const fx = wrap(x / SIZE, 1) * nx, fy = wrap(y / SIZE, 1) * ny
      const xi = Math.floor(fx) % nx, yi = Math.floor(fy) % ny
      const u = ease(fx - Math.floor(fx)), v = ease(fy - Math.floor(fy))
      const at = (i: number, k: number) => cells[((yi + k) % ny) * nx + (xi + i) % nx]!
      return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v
    }
  }
  const plane = () => new Float32Array(SIZE * SIZE)
  const fill = (paint: (x: number, y: number) => number) => {
    const out = plane()
    for (let i = 0; i < out.length; i++) out[i] = paint(i % SIZE, Math.floor(i / SIZE))
    return out
  }

  // Felt: matted short fibres over soft lumps.
  const lumps = lattice(14, 14), fuzz = lattice(90, 90)
  const felt = fill((x, y) => 0.5 * lumps(x, y) + 0.35 * fuzz(x, y))
  for (let i = 0; i < 1500; i++) {
    let x = random() * SIZE, y = random() * SIZE, a = random() * TAU
    const bend = (random() - 0.5) * 0.22, lift = random() < 0.35 ? -0.5 : 0.5
    for (let k = 0; k < 16; k++) {
      const at = Math.floor(wrap(y, SIZE)) * SIZE + Math.floor(wrap(x, SIZE))
      felt[at] = felt[at]! + lift
      x += Math.cos(a)
      y += Math.sin(a)
      a += bend
    }
  }

  // Fur: wavy strands gathered into clumps, running along v.
  const clump = lattice(12, 5), strand = lattice(40, 5), hair = lattice(110, 9), sway = lattice(5, 5)
  const fur = fill((x, y) => {
    const q = x + 9 * sway(x, y)
    return 0.55 * clump(q, y) + 0.6 * strand(q, y) + 0.4 * hair(q, y)
  })

  // Knit: columns of V-shaped stitches.
  const yarn = lattice(100, 100)
  const knit = fill((x, y) => {
    const across = Math.abs(((x / SIZE * 8) % 1) - 0.5) * 2
    const along = (y / SIZE * 10 + across * 0.8) % 1
    return 1.3 * Math.sqrt(Math.sin(along * Math.PI)) * Math.sin(Math.min(1, across * 1.15 + 0.05) * Math.PI) ** 0.4 + 0.12 * yarn(x, y)
  })

  // Crumb: grainy crust with pits of different sizes.
  const crust = lattice(18, 18), grit = lattice(64, 64), dust = lattice(128, 128)
  const crumb = fill((x, y) => 0.4 * crust(x, y) + 0.4 * grit(x, y) + 0.3 * dust(x, y))
  for (let i = 0; i < 230; i++) {
    const cx = random() * SIZE, cy = random() * SIZE, r = 1.3 + 5 * random() ** 3
    for (let y = -Math.ceil(r); y <= r; y++) {
      for (let x = -Math.ceil(r); x <= r; x++) {
        const d = Math.hypot(x, y) / r
        if (d > 1) continue
        const at = Math.floor(wrap(cy + y, SIZE)) * SIZE + Math.floor(wrap(cx + x, SIZE))
        crumb[at] = crumb[at]! - 1.5 * (1 - d * d)
      }
    }
  }

  // Every pattern gets the same mean and spread, so it fades to nothing in the small mip levels.
  const pixels = new Uint8Array(SIZE * SIZE * 4)
  for (const [channel, field] of [felt, fur, knit, crumb].entries()) {
    const mean = field.reduce((a, b) => a + b) / field.length
    const spread = Math.sqrt(field.reduce((a, b) => a + (b - mean) ** 2, 0) / field.length)
    field.forEach((v, i) => {
      pixels[i * 4 + channel] = Math.max(0, Math.min(255, Math.round(128 + (v - mean) / spread * 46)))
    })
  }
  return pixels
}

let relief: Uint8Array | undefined

export function createReliefTexture(): THREE.DataTexture {
  const map = new THREE.DataTexture((relief ??= reliefPixels()), SIZE, SIZE)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// ---------- material ----------

export function createFigureMaterial(relief: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.reliefMap = { value: relief }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 grain;
        attribute vec4 coat;
        varying vec4 vGrain;
        varying vec4 vCoat;
        varying vec3 vSpot;
        varying vec3 vFacing;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGrain = grain;
        vCoat = coat;
        vSpot = position;
        vFacing = normal;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D reliefMap;
        varying vec4 vGrain;
        varying vec4 vCoat;
        varying vec3 vSpot;
        varying vec3 vFacing;`)
      // The pattern is projected from three sides, so the sculpted parts need no uv seams.
      .replace('#include <roughnessmap_fragment>', `
        vec3 side = pow(abs(vFacing), vec3(4.0));
        side /= side.x + side.y + side.z + 1e-4;
        vec3 spot = vSpot * vCoat.w;
        vec4 pattern = texture2D(reliefMap, spot.zy) * side.x
          + texture2D(reliefMap, spot.xz) * side.y
          + texture2D(reliefMap, spot.xy) * side.z;
        float bump = dot(pattern - 0.502, vGrain);
        diffuseColor.rgb *= clamp(1.0 + 0.85 * bump, 0.35, 1.5);
        float roughnessFactor = clamp(vCoat.x - 0.35 * bump, 0.05, 1.0);`)
      .replace('#include <normal_fragment_maps>', `
        {
          float height = bump * 0.085 / vCoat.w;
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 rx = cross(dy, normal), ry = cross(normal, dx);
          float det = dot(dx, rx) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(height) * rx + dFdy(height) * ry));
        }
        float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        // Fibres catch light at grazing angles.
        diffuseColor.rgb = mix(diffuseColor.rgb, sqrt(diffuseColor.rgb) * 0.92, pow(edge, 2.5) * 0.6 * vCoat.y);`)
      // Rim: lantern glow from behind the figures, strongest on edges that face up.
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rim = edge * edge * edge * smoothstep(-0.45, 0.75, normal.y);
        totalEmissiveRadiance += (0.35 * vec3(1.0, 0.8, 0.56) + diffuseColor.rgb) * rim * 0.85 * vCoat.y;
        if (vCoat.z > 0.0) {
          vec3 cell = vSpot * 85.0;
          vec3 ice = fract(sin(vec3(
            dot(floor(cell), vec3(127.1, 311.7, 74.7)),
            dot(floor(cell), vec3(269.5, 183.3, 246.1)),
            dot(floor(cell), vec3(113.5, 271.9, 124.6)))) * 43758.5453);
          float far = max(length(dFdx(cell)), length(dFdy(cell)));
          float facet = pow(saturate(dot(normalize(ice - 0.5), normalize(vViewPosition))), 6.0);
          float flake = smoothstep(0.32, 0.0, length(fract(cell) - 0.5));
          totalEmissiveRadiance += vec3(0.85, 0.94, 1.0) * facet * flake * vCoat.z * 1.6 * smoothstep(1.2, 0.3, far);
        }`)
  }
  m.customProgramCacheKey = () => 'figure'
  return m
}
