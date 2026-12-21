import * as THREE from 'three'
import type { PlumeSpec } from './villageKit'

/** Cheap ambient motion: smoke, steam and sparks in one point set, the camp fire, twinkling bulbs. */

const PLUME = {
  smoke: { count: 9, rise: 1.15, spread: 0.3, size: [0.2, 0.62], speed: 0.11, color: 0xb4bfdc, alpha: 0.34 },
  steam: { count: 5, rise: 0.42, spread: 0.07, size: [0.09, 0.26], speed: 0.3, color: 0xfff0dc, alpha: 0.2 },
  spark: { count: 9, rise: 0.95, spread: 0.2, size: [0.05, 0.025], speed: 0.42, color: 0xffa640, alpha: 0.95 },
} as const

/** `scale` is the shared halo uniform (pixels per world unit at distance 1). */
export function createPlumes(specs: readonly PlumeSpec[], scale: THREE.IUniform): { points: THREE.Points; time: THREE.IUniform<number> } {
  const pos: number[] = []
  const tint: number[] = []
  const motion: number[] = []
  const shape: number[] = []
  const c = new THREE.Color()
  specs.forEach((s, k) => {
    const p = PLUME[s.kind]
    c.set(p.color).convertLinearToSRGB()
    for (let i = 0; i < p.count; i++) {
      pos.push(...s.position.toArray())
      tint.push(c.r, c.g, c.b, p.alpha)
      motion.push((i + 0.37 * k) / p.count, p.speed * (s.kind === 'spark' ? 0.75 + 0.5 * ((i * 0.618) % 1) : 1), p.rise, p.spread)
      shape.push(p.size[0], p.size[1], k * 2.1 + i * 2.4)
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 4))
  geo.setAttribute('motion', new THREE.Float32BufferAttribute(motion, 4))
  geo.setAttribute('shape', new THREE.Float32BufferAttribute(shape, 3))
  const time: THREE.IUniform<number> = { value: 0 }
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale, time },
    vertexShader: /* glsl */ `
      uniform float scale;
      uniform float time;
      attribute vec4 tint;
      attribute vec4 motion;
      attribute vec3 shape;
      varying vec4 vTint;
      void main() {
        float t = fract(motion.x + time * motion.y);
        vec3 p = position;
        p.y += motion.z * (t * 1.3 - 0.3 * t * t);
        p.x += motion.w * (t * t * 1.4 + 0.35 * t * sin(t * 5.0 + shape.z));
        p.z += motion.w * 0.5 * t * cos(t * 4.0 + shape.z);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vTint = vec4(tint.rgb, tint.a * smoothstep(0.0, 0.12, t) * (1.0 - t) * (1.0 - 0.4 * t));
        gl_PointSize = mix(shape.x, shape.y, sqrt(t)) * scale / max(0.1, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vTint;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vTint.rgb, vTint.a * smoothstep(1.0, 0.1, d));
      }`,
    transparent: true,
    depthWrite: false,
  })
  const points = new THREE.Points(geo, mat)
  points.name = 'plumes'
  points.frustumCulled = false
  points.renderOrder = 3
  return { points, time }
}

/** Licking flame on one plane that leans towards the elevated camera. */
export function createFlame(position: THREE.Vector3): { mesh: THREE.Mesh; time: THREE.IUniform<number> } {
  const time: THREE.IUniform<number> = { value: 0 }
  const mat = new THREE.ShaderMaterial({
    uniforms: { time },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      float tongue(vec2 p, float x, float h, float w, float phase) {
        float sway = 0.09 * p.y * sin(p.y * 7.0 - time * 7.0 + phase) + 0.05 * p.y * sin(time * 3.1 + phase * 2.0);
        float height = h * (0.9 + 0.12 * sin(time * 5.3 + phase) + 0.07 * sin(time * 11.7 + phase * 3.0));
        float t = clamp(p.y / height, 0.0, 1.0);
        float half_ = w * pow(1.0 - t, 0.75) * (0.55 + 1.5 * sqrt(t) * (1.0 - t));
        return smoothstep(0.0, 0.09, half_ - abs(p.x - x - sway)) * smoothstep(0.0, 0.08, p.y);
      }
      void main() {
        vec2 p = vec2(vUv.x - 0.5, vUv.y);
        float outer = max(tongue(p, 0.0, 0.98, 0.3, 0.0), max(tongue(p, -0.17, 0.62, 0.19, 2.0), tongue(p, 0.18, 0.7, 0.19, 4.1)));
        float inner = max(tongue(p, 0.0, 0.62, 0.17, 0.4), max(tongue(p, -0.15, 0.36, 0.1, 2.3), tongue(p, 0.16, 0.42, 0.1, 4.4)));
        vec3 color = mix(vec3(0.93, 0.32, 0.07), vec3(1.0, 0.62, 0.16), smoothstep(0.75, 0.1, p.y));
        color = mix(color, vec3(1.0, 0.93, 0.6), inner);
        gl_FragColor = vec4(color, outer * 0.94);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.72).translate(0, 0.36, 0).rotateX(-0.45), mat)
  mesh.position.copy(position)
  mesh.renderOrder = 2
  mesh.name = 'flame'
  return { mesh, time }
}

const BULB_COLORS = [0xffcf74, 0xfff0c8, 0xffb04a].map((c) => new THREE.Color(c))

/** Fairy lights as one instanced mesh; every bulb twinkles slowly in its own rhythm. */
export function createBulbs(places: readonly THREE.Vector3[], material: THREE.Material) {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 6, 4), material, places.length)
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  places.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)))
  mesh.name = 'village-bulbs'
  const twinkle = (time: number) => {
    for (let i = 0; i < places.length; i++) {
      const wave = Math.sin(time * (0.9 + 0.23 * (i % 5)) + i * 2.4)
      mesh.setColorAt(i, c.copy(BULB_COLORS[i % 3]!).multiplyScalar(0.8 + 0.24 * wave))
    }
    mesh.instanceColor!.needsUpdate = true
  }
  twinkle(0)
  mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage)
  return { mesh, twinkle }
}
