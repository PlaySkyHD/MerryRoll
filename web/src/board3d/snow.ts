import * as THREE from 'three'

export const MAX_SNOWFLAKES = 600

export interface Snowfall {
  points: THREE.Points
  update(dt: number): void
}

function flakeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.7)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 32, 32)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Gentle snowfall as a single Points object (CPU-updated, ≤ 600 flakes). */
export function createSnowfall(count = 450): Snowfall {
  const n = Math.min(count, MAX_SNOWFLAKES)
  const W = 30
  const H = 12
  const D = 24
  const positions = new Float32Array(n * 3)
  const speed = new Float32Array(n)
  const phase = new Float32Array(n)
  let seed = 11
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < n; i++) {
    positions[i * 3] = (rnd() - 0.5) * W
    positions[i * 3 + 1] = rnd() * H
    positions[i * 3 + 2] = (rnd() - 0.5) * D
    speed[i] = 0.35 + rnd() * 0.45
    phase[i] = rnd() * Math.PI * 2
  }
  const geo = new THREE.BufferGeometry()
  const attr = new THREE.BufferAttribute(positions, 3)
  attr.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('position', attr)
  const mat = new THREE.PointsMaterial({
    size: 0.13,
    map: flakeTexture(),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    sizeAttenuation: true,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.name = 'snow'
  let t = 0

  return {
    points,
    update(dt: number) {
      t += dt
      for (let i = 0; i < n; i++) {
        let y = positions[i * 3 + 1]! - speed[i]! * dt
        if (y < 0) y += H
        positions[i * 3 + 1] = y
        positions[i * 3] = positions[i * 3]! + Math.sin(t * 0.6 + phase[i]!) * 0.15 * dt
      }
      attr.needsUpdate = true
    },
  }
}
