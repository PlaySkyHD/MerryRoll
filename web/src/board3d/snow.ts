import * as THREE from 'three'

export const MAX_SNOWFLAKES = 600

export interface Snowfall {
  points: THREE.Points
  /** Pixels per world unit at distance 1 (see `haloScale`). */
  setScale(scale: number): void
  update(dt: number): void
}

const VERTEX = /* glsl */ `
  uniform float scale;
  uniform float time;
  attribute vec4 flake; // fall speed, phase, size, opacity
  varying float vAlpha;
  const vec3 BOX = vec3(36.0, 14.0, 28.0);
  void main() {
    vec3 p = position;
    // Slow gusts carry all flakes, each one sways on its own.
    p.x += time * (0.1 + 0.25 * flake.x) + 0.9 * sin(time * 0.11 + p.z * 0.2);
    p.x += 0.32 * sin(time * 0.7 + flake.y);
    p.z += 0.26 * cos(time * 0.53 + flake.y * 1.7);
    p.y -= time * flake.x;
    p = mod(p, BOX) - vec3(BOX.x * 0.5, 0.0, BOX.z * 0.5);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float px = flake.z * scale / max(0.1, -mv.z);
    gl_PointSize = max(1.5, px);
    // Fade in at the top, melt at the ground, never smear the lens.
    vAlpha = flake.w * smoothstep(0.0, 0.7, p.y) * smoothstep(BOX.y, BOX.y - 2.0, p.y)
      * smoothstep(5.0, 9.0, -mv.z) * min(1.0, px / 1.5);
    gl_Position = projectionMatrix * mv;
  }
`
const FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    gl_FragColor = vec4(0.93, 0.96, 1.0, vAlpha * smoothstep(1.0, 0.15, d));
  }
`

/** Layered snowfall as a single Points object, moved entirely in the shader (≤ 600 flakes). */
export function createSnowfall(count = MAX_SNOWFLAKES): Snowfall {
  const n = Math.min(count, MAX_SNOWFLAKES)
  const positions = new Float32Array(n * 3)
  const flake = new Float32Array(n * 4)
  let seed = 11
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < n; i++) {
    positions[i * 3] = rnd() * 36
    positions[i * 3 + 1] = rnd() * 14
    positions[i * 3 + 2] = rnd() * 28
    // Most flakes are fine powder; one in nine is a large, soft, slow one.
    const large = i % 9 === 0
    flake[i * 4] = large ? 0.3 + rnd() * 0.15 : 0.35 + rnd() * 0.45
    flake[i * 4 + 1] = rnd() * Math.PI * 2
    flake[i * 4 + 2] = large ? 0.17 + rnd() * 0.1 : 0.05 + rnd() * 0.06
    flake[i * 4 + 3] = large ? 0.42 : 0.65 + rnd() * 0.35
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('flake', new THREE.BufferAttribute(flake, 4))
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 400 }, time: { value: 0 } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 5
  points.name = 'snow'
  return {
    points,
    setScale(scale) {
      mat.uniforms.scale!.value = scale
    },
    update(dt) {
      mat.uniforms.time!.value += dt
    },
  }
}
