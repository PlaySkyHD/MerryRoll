import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { starShape } from './shapes'
import { radiusAt, random, TREE_TOP } from './treeFir'

export interface TreeStar {
  group: THREE.Group
  /** `level` = 0..5 lit garlands, `full` = 0..1 finale glow, `flare` = 0..1.5 ceremony (TU-32). */
  setLevel(level: number, full: number, flare: number): void
  update(time: number): void
}

const OUTER = 0.32
const INNER = 0.142

/** Gold frame plus faceted front: alternating facet tones keep the bevel readable while glowing. */
function starGeometry(): THREE.BufferGeometry {
  const paint = (g: THREE.BufferGeometry, color: (i: number) => THREE.Color) => {
    const n = g.getAttribute('position').count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) color(i).toArray(colors, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.deleteAttribute('uv')
    return g
  }
  const frame = new THREE.ExtrudeGeometry(starShape(OUTER, INNER), {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 2,
  })
  frame.translate(0, 0, -0.05)
  const gold = new THREE.Color(0xc98414)
  paint(frame, () => gold)

  const pos: number[] = []
  const tones: THREE.Color[] = []
  const at = (i: number) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const r = (i % 2 ? INNER : OUTER) * 0.9
    return [Math.cos(a) * r, Math.sin(a) * r, 0.027]
  }
  const bright = new THREE.Color(0xffd978)
  const mid = new THREE.Color(0xe08f1c)
  for (let i = 0; i < 10; i++) {
    pos.push(0, 0, 0.115, ...at(i), ...at(i + 1))
    const tone = i % 2 ? bright : mid
    tones.push(tone, tone, tone)
  }
  const facets = new THREE.BufferGeometry()
  facets.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  facets.computeVertexNormals()
  paint(facets, (i) => tones[i]!)
  const merged = mergeGeometries([frame, facets])!
  frame.dispose()
  facets.dispose()
  return merged
}

/** Camera-facing additive halo with ten soft rays (display colors). */
function haloMesh(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, size: { value: 1 }, soft: { value: 0 }, rays: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float size;
      varying vec2 vP;
      void main() {
        vP = position.xy * 2.0;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xyz += vec3(position.xy * size, 0.45);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time, soft, rays;
      varying vec2 vP;
      // Rays repeat every 72 degrees around the star's tips.
      float ray(float angle, float d, float reach, float thin) {
        float a = mod(angle + 0.62831853, 1.25663706) - 0.62831853;
        return exp(-abs(sin(a)) * d * thin) * pow(max(0.0, 1.0 - d / reach), 1.6);
      }
      void main() {
        float d = length(vP);
        float fade = max(0.0, 1.0 - d);
        float angle = atan(vP.x, vP.y);
        float breathe = 0.9 + 0.1 * sin(time * 1.1);
        float glow = pow(fade, 2.6) * smoothstep(-0.12, 0.2, d) * soft;
        float beams = ray(angle, d, 0.98 * breathe, 34.0) + 0.6 * ray(angle + 0.62831853, d, 0.62 / breathe, 38.0);
        gl_FragColor = vec4(vec3(1.0, 0.56, 0.16) * glow + vec3(1.0, 0.76, 0.36) * beams * smoothstep(0.08, 0.26, d) * rays * breathe, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
  mesh.renderOrder = 3
  mesh.frustumCulled = false
  return mesh
}

/** Slow four-pointed glints across the crown, only in the finale. */
function glintPoints(scale: THREE.IUniform): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const rnd = random(91)
  const N = 46
  const pos: number[] = []
  const seed: number[] = []
  for (let i = 0; i < N; i++) {
    const y = 0.5 + 2.4 * Math.pow(rnd(), 1.2)
    const a = -1.5 + 3 * rnd()
    const r = radiusAt(y) + 0.16
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r)
    seed.push(rnd())
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1))
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, amount: { value: 0 }, scale },
    vertexShader: /* glsl */ `
      uniform float time, amount, scale;
      attribute float seed;
      varying float vA;
      void main() {
        float wave = sin(time * (0.7 + seed * 0.6) + seed * 40.0);
        vA = amount * pow(max(0.0, wave), 5.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = vA < 0.02 ? 0.0 : (0.22 + 0.26 * seed) * (0.5 + 0.5 * vA) * scale / max(0.1, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
        float fade = max(0.0, 1.0 - max(p.x, p.y));
        float g = (exp(-p.x * 22.0) + exp(-p.y * 22.0)) * fade * fade * 0.8 + exp(-dot(p, p) * 40.0);
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.74) * g * vA, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const points = new THREE.Points(geo, mat)
  points.renderOrder = 3
  points.visible = false
  return points
}

export function buildStar(scale: THREE.IUniform): TreeStar {
  const group = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.28, emissive: 0xffa630 })
  // The facet tones also tint the emission; otherwise the glow would flatten the star.
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * 1.6;',
    )
  }
  mat.customProgramCacheKey = () => 'tree-star'
  const star = new THREE.Mesh(starGeometry(), mat)
  star.position.y = TREE_TOP + 0.2
  star.rotation.x = -0.22
  star.castShadow = true
  const halo = haloMesh()
  halo.position.copy(star.position)
  const glints = glintPoints(scale)
  group.add(star, halo, glints)
  const u = halo.material.uniforms
  return {
    group,
    setLevel(level, full, flare) {
      mat.emissiveIntensity = 0.22 + 0.04 * level + 0.6 * full + 0.5 * flare
      star.scale.setScalar(1 + 0.06 * full + 0.22 * Math.sin(Math.PI * full) + 0.2 * flare)
      u.size!.value = 1.15 + 1.75 * full + 1.0 * flare
      u.soft!.value = 0.14 + 0.03 * level + 0.3 * full + 0.14 * flare
      u.rays!.value = 0.75 * full + 0.55 * flare
      glints.visible = full > 0
      glints.material.uniforms.amount!.value = full
    },
    update(time) {
      u.time!.value = time
      glints.material.uniforms.time!.value = time
    },
  }
}
