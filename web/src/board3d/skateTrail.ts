import * as THREE from 'three'
import type { ResidentPose } from './residentPose'
import { POND } from './villageNature'

/** The skates' own trail on the ice: drawn behind the skater, fades and vanishes. */

/** Seconds until a stretch has faded away; shorter than one round, so the pattern never closes. */
export const TRAIL_LIFE = 4.2
const SPACING = 0.025
/** Higher than this the skater is in the air. */
const TOUCH = 0.045
/** Distance of the blades from the middle, and width of a line. */
const BLADE = 0.034
const WIDTH = 0.015

export interface TrailPoint {
  x: number
  z: number
  yaw: number
  born: number
  /** First point after a gap: not joined to the one before. */
  starts: boolean
}

export class SkateTrail {
  static readonly MAX = 180
  points: TrailPoint[] = []
  private gap = true

  record(time: number, p: ResidentPose): void {
    // The clock was set back: whatever was drawn belongs to another picture.
    if (this.points.some((q) => q.born > time)) this.clear()
    this.points = this.points.filter((q) => time - q.born <= TRAIL_LIFE)
    const onIce = Math.hypot((p.x - POND.x) / POND.rx, (p.z - POND.z) / POND.rz) < 0.95 && p.lift < TOUCH
    if (!onIce) {
      this.gap = true
      return
    }
    const last = this.points.at(-1)
    if (!this.gap && last && Math.hypot(p.x - last.x, p.z - last.z) < SPACING) return
    this.points.push({ x: p.x, z: p.z, yaw: p.yaw, born: time, starts: this.gap || !last })
    this.gap = false
    if (this.points.length > SkateTrail.MAX) this.points.shift()
  }

  /** 1 = freshly cut, 0 = gone. */
  strength(q: TrailPoint, time: number): number {
    return Math.max(0, 1 - (time - q.born) / TRAIL_LIFE)
  }

  clear(): void {
    this.points = []
    this.gap = true
  }
}

export interface TrailMesh {
  mesh: THREE.Mesh
  /** Records the pose and redraws the lines. */
  update(time: number, p: ResidentPose): void
  clear(): void
}

export function createSkateTrail(): TrailMesh {
  const trail = new SkateTrail()
  // One more than recorded: the lines always reach up to the skates.
  const count = SkateTrail.MAX + 1
  const position = new THREE.BufferAttribute(new Float32Array(count * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage)
  const color = new THREE.BufferAttribute(new Float32Array(count * 4 * 4).fill(1), 4).setUsage(THREE.DynamicDrawUsage)
  const index = new THREE.BufferAttribute(new Uint16Array(count * 12), 1).setUsage(THREE.DynamicDrawUsage)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color)
  geometry.setIndex(index)
  const material = new THREE.MeshBasicMaterial({ color: 0xf4faff, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'skate-trail'
  mesh.frustumCulled = false

  return {
    mesh,
    clear: () => trail.clear(),
    update(time, p) {
      trail.record(time, p)
      const last = trail.points.at(-1)
      const skating = last && Math.hypot(p.x - last.x, p.z - last.z) < 0.1 && p.lift < TOUCH
      const points = skating ? [...trail.points, { x: p.x, z: p.z, yaw: p.yaw, born: time, starts: false }] : trail.points
      let n = 0
      points.forEach((q, i) => {
        const [rx, rz] = [Math.cos(q.yaw), -Math.sin(q.yaw)]
        const alpha = 0.9 * trail.strength(q, time)
        ;[-BLADE - WIDTH / 2, -BLADE + WIDTH / 2, BLADE - WIDTH / 2, BLADE + WIDTH / 2].forEach((d, k) => {
          position.setXYZ(i * 4 + k, q.x + rx * d, 0.022, q.z + rz * d)
          color.setW(i * 4 + k, alpha)
        })
        if (i === 0 || q.starts) return
        for (const k of [0, 2]) {
          const [a, b] = [(i - 1) * 4 + k, i * 4 + k]
          for (const v of [a, a + 1, b, b, a + 1, b + 1]) index.setX(n++, v)
        }
      })
      geometry.setDrawRange(0, n)
      position.needsUpdate = color.needsUpdate = index.needsUpdate = true
    },
  }
}
