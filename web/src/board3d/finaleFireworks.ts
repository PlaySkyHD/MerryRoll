import * as THREE from 'three'
import { mulberry32 } from '../components/skill/contract'
import { burning, CALM_PERIOD, CALM_ROCKETS, CEREMONY_ROCKETS, type BurstKind, type Rocket } from './finaleTimeline'

/**
 * All fireworks of the finale as one static point set: every spark knows its
 * rocket, direction and delay, the vertex shader places it for the current
 * time. One draw call while something burns, none otherwise; small sprites, so
 * the sky costs little fill rate.
 */

/** Each spark drags this many fading copies behind it. */
const TRAIL = 9
const TRAIL_LAG = 0.026
const RISE_SPARKS = 14

const VERTEX = /* glsl */ `
  uniform vec2 clocks;
  uniform float scale;
  uniform float fade;
  attribute vec3 heading;
  attribute vec3 tint;
  /** launch, burst, delay, drag */
  attribute vec4 timing;
  /** kind: 0 spark, 1 rising, 2 flash; size, life, seed */
  attribute vec4 look;
  attribute float calm;
  varying vec3 vColor;
  void main() {
    float now = mix(clocks.x, clocks.y, calm) - timing.z;
    float age = now - timing.y;
    vec3 p = position;
    float light = 0.0;
    float size = look.y;
    vec3 color = tint;
    if (look.x > 1.5) {
      // A hard flash, then a coloured glow in the haze.
      light = step(0.0, age) * (0.5 * exp(-age * 10.0) + 0.17 * exp(-age * 1.9)) * smoothstep(2.4, 1.2, age);
    } else if (look.x > 0.5) {
      float u = clamp((now - timing.x) / (timing.y - timing.x), 0.0, 1.0);
      float left = 1.0 - u;
      p.y = mix(position.y, 0.6, left * left);
      p.x += 0.1 * sin(u * 9.0 + look.w * 6.0) * left;
      light = step(timing.x, now) * step(age, 0.0) * (1.0 - timing.z * 3.0);
      size *= 1.0 - timing.z * 1.8;
    } else if (age > 0.0 && age < look.z) {
      float t = age / look.z;
      p += heading * (1.0 - exp(-timing.w * age));
      p.y -= 0.42 * age * age;
      float tail = 1.0 - timing.z / ${(TRAIL * TRAIL_LAG).toFixed(3)};
      light = 1.25 * pow(1.0 - t, 1.1) * tail * tail;
      // Embers glitter before they go out.
      light *= mix(1.0, 0.45 + 0.75 * step(0.35, fract(look.w * 17.0 + age * (7.0 + 5.0 * look.w))), smoothstep(0.45, 0.7, t));
      color = mix(vec3(1.0, 0.95, 0.85), tint, smoothstep(0.0, 0.16, t));
      size *= (0.65 + 0.35 * tail) * (1.0 - 0.45 * t);
    }
    light *= mix(fade, 1.0, calm);
    vColor = color * light;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = light > 0.004 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
    gl_PointSize = light > 0.004 ? size * scale / max(0.1, -mv.z) : 0.0;
  }
`
const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float soft = max(0.0, 1.0 - d);
    gl_FragColor = vec4(vColor * soft * (soft + 0.9 * smoothstep(0.6, 1.0, soft)), 1.0);
  }
`

type Dir = readonly [number, number, number, accent: boolean]

/** Where the sparks fly, relative to the radius of the burst. */
export function burstShape(kind: BurstKind, seed: number): Dir[] {
  const rnd = mulberry32(seed)
  const out: Dir[] = []
  const sphere = (n: number, from: number, to: number, accent: (i: number) => boolean) => {
    for (let i = 0; i < n; i++) {
      // Evenly spread over the sphere, slightly shaken.
      const y = 1 - (2 * (i + 0.5)) / n
      const a = i * 2.39996 + rnd() * 0.25
      const r = Math.sqrt(1 - y * y)
      const reach = from + (to - from) * rnd()
      out.push([Math.cos(a) * r * reach, y * reach, Math.sin(a) * r * reach, accent(i)])
    }
  }
  const line = (points: readonly (readonly [number, number])[], per: number) => {
    points.forEach(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]!
      for (let k = 0; k < per; k++) out.push([ax + ((bx - ax) * k) / per, ay + ((by - ay) * k) / per, 0, false])
    })
  }
  switch (kind) {
    case 'peony':
      sphere(84, 0.9, 1.05, () => false)
      sphere(26, 0.4, 0.5, () => true)
      break
    case 'willow':
      sphere(80, 0.6, 1.05, (i) => i % 5 === 0)
      break
    case 'ring': {
      const tilt = 0.5 + rnd() * 0.5
      for (let i = 0; i < 56; i++) {
        const a = (i / 56) * Math.PI * 2
        out.push([Math.cos(a), Math.sin(a) * Math.cos(tilt), Math.sin(a) * Math.sin(tilt), false])
      }
      sphere(30, 0.42, 0.5, () => true)
      break
    }
    case 'star': {
      const tip = Array.from({ length: 10 }, (_, i) => {
        const a = Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 ? 0.45 : 1.08
        return [Math.cos(a) * r, Math.sin(a) * r] as const
      })
      line(tip, 8)
      sphere(18, 0.2, 0.26, () => true)
      break
    }
    case 'snowflake':
      for (let arm = 0; arm < 6; arm++) {
        const a = Math.PI / 2 + (arm * Math.PI) / 3
        const at = (r: number, side: number) => out.push([Math.cos(a) * r - Math.sin(a) * side, Math.sin(a) * r + Math.cos(a) * side, 0, side !== 0])
        for (let k = 1; k <= 9; k++) at((k / 9) * 1.08, 0)
        for (const base of [0.5, 0.78]) {
          for (let k = 1; k <= 3; k++) {
            const b = k * 0.075
            at(base + b, b)
            at(base + b, -b)
          }
        }
      }
      break
  }
  return out
}

export interface Fireworks {
  points: THREE.Points
  /** `ceremony`: seconds since its start; `calm`: seconds since the results opened (negative = not yet). */
  update(ceremony: number, calm: number, fade: number): void
  dispose(): void
}

export function createFireworks(scale: THREE.IUniform<number>): Fireworks {
  const position: number[] = []
  const heading: number[] = []
  const tint: number[] = []
  const timing: number[] = []
  const look: number[] = []
  const calmFlag: number[] = []
  const add = (r: Rocket, calm: boolean) => {
    const point = (dir: readonly [number, number, number, ...unknown[]], color: readonly number[], delay: number, drag: number, kind: number, size: number, life: number, seed: number) => {
      position.push(r.x, r.y, r.z)
      heading.push(dir[0] * r.radius, dir[1] * r.radius, dir[2] * r.radius)
      tint.push(color[0]!, color[1]!, color[2]!)
      timing.push(r.launch, r.burst, delay, drag)
      look.push(kind, size, life, seed)
      calmFlag.push(calm ? 1 : 0)
    }
    const rnd = mulberry32(r.seed + 7)
    for (let i = 0; i < RISE_SPARKS; i++) point([0, 0, 0], [1, 0.72, 0.36], i * 0.022, 1, 1, 0.26, 1, rnd())
    point([0, 0, 0], r.color, 0, 1, 2, r.radius * 2.4, 1, 0)
    const flat = r.kind === 'star' || r.kind === 'snowflake'
    const willow = r.kind === 'willow'
    for (const dir of burstShape(r.kind, r.seed)) {
      const life = (willow ? 2.3 : flat ? 1.75 : 1.55) + rnd() * 0.25
      const seed = rnd()
      for (let k = 0; k < TRAIL; k++) point(dir, dir[3] ? r.accent : r.color, k * TRAIL_LAG, willow ? 2.1 : 3.4, 0, willow ? 0.24 : 0.28, life, seed)
    }
  }
  for (const r of CEREMONY_ROCKETS) add(r, false)
  for (const r of CALM_ROCKETS) add(r, true)

  const geo = new THREE.BufferGeometry()
  const set = (name: string, data: number[], size: number) => geo.setAttribute(name, new THREE.Float32BufferAttribute(data, size))
  set('position', position, 3)
  set('heading', heading, 3)
  set('tint', tint, 3)
  set('timing', timing, 4)
  set('look', look, 4)
  set('calm', calmFlag, 1)
  const clocks = new THREE.Vector2(-1, -1)
  const fadeUniform = { value: 1 }
  const mat = new THREE.ShaderMaterial({
    uniforms: { clocks: { value: clocks }, scale, fade: fadeUniform },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const points = new THREE.Points(geo, mat)
  points.name = 'fireworks'
  points.frustumCulled = false
  points.renderOrder = 1
  points.visible = false
  return {
    points,
    update(ceremony, calm, fade) {
      const loop = calm < 0 ? -1 : calm % CALM_PERIOD
      clocks.set(ceremony, loop)
      fadeUniform.value = fade
      points.visible = (fade > 0 && burning(CEREMONY_ROCKETS, ceremony)) || burning(CALM_ROCKETS, loop)
    },
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}
