import * as THREE from 'three'

/**
 * Ambient occlusion for a finished figure: the surface is written into a small
 * voxel grid, then every vertex looks around. Runs once per figure.
 */

const CELL = 0.0125
const REACH = 0.17
const RAYS = 32

/** Evenly spread directions (golden spiral). */
const DIRECTIONS = Array.from({ length: RAYS }, (_, i) => {
  const y = 1 - 2 * (i + 0.5) / RAYS
  const r = Math.sqrt(1 - y * y), a = i * 2.399963
  return [Math.cos(a) * r, y, Math.sin(a) * r] as const
})

/**
 * Openness (0 buried .. 1 free) per vertex of `geometry`; `parts` are all surfaces that block light.
 * `hidden` marks vertices that lie inside another part.
 */
export function bakeOcclusion(geometry: THREE.BufferGeometry, parts: readonly THREE.BufferGeometry[]) {
  const box = new THREE.Box3()
  for (const g of parts) box.union(new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute))
  const nx = Math.ceil((box.max.x - box.min.x) / CELL) + 1
  const ny = Math.ceil((box.max.y - box.min.y) / CELL) + 1
  const nz = Math.ceil((box.max.z - box.min.z) / CELL) + 1
  const { x: ox, y: oy, z: oz } = box.min
  const grid = new Uint8Array(nx * ny * nz)
  const index3 = (x: number, y: number, z: number) => {
    const i = Math.floor((x - ox) / CELL), j = Math.floor((y - oy) / CELL), k = Math.floor((z - oz) / CELL)
    return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : (k * ny + j) * nx + i
  }

  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (const g of parts) {
    const p = g.getAttribute('position')
    const index = g.index!
    for (let t = 0; t < index.count; t += 3) {
      a.fromBufferAttribute(p, index.getX(t))
      b.fromBufferAttribute(p, index.getX(t + 1)).sub(a)
      c.fromBufferAttribute(p, index.getX(t + 2)).sub(a)
      const steps = Math.ceil(Math.max(b.length(), c.length(), b.distanceTo(c)) / (CELL * 0.8))
      for (let i = 0; i <= steps; i++) {
        for (let k = 0; k <= steps - i; k++) {
          const u = i / steps, v = k / steps
          const at = index3(a.x + b.x * u + c.x * v, a.y + b.y * u + c.y * v, a.z + b.z * u + c.z * v)
          if (at >= 0) grid[at] = 1
        }
      }
    }
  }

  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const open = new Float32Array(position.count)
  for (let i = 0; i < position.count; i++) {
    const vx = normal.getX(i), vy = normal.getY(i), vz = normal.getZ(i)
    const px = position.getX(i) + vx * CELL * 1.7
    const py = position.getY(i) + vy * CELL * 1.7
    const pz = position.getZ(i) + vz * CELL * 1.7
    let total = 0, blocked = 0
    for (const [dx, dy, dz] of DIRECTIONS) {
      const facing = dx * vx + dy * vy + dz * vz
      if (facing < 0.2) continue
      total += facing
      for (let d = CELL * 0.6; d < REACH; d += CELL * 0.9) {
        const y = py + dy * d
        // The field below the feet blocks light as well.
        if (y < 0) {
          blocked += facing * 0.6 * (1 - d / REACH)
          break
        }
        const at = index3(px + dx * d, y, pz + dz * d)
        if (at >= 0 && grid[at]) {
          blocked += facing * (1 - (d / REACH) ** 2)
          break
        }
      }
    }
    open[i] = total > 0 ? 1 - blocked / total : 1
  }

  const index = geometry.index!
  // Crevices are dark as well, so only vertices two steps away from any light count as hidden.
  let hidden = Uint8Array.from(open, (free) => free < 0.06 ? 1 : 0)
  for (let pass = 0; pass < 2; pass++) {
    const inner = hidden.slice()
    for (let t = 0; t < index.count; t += 3) {
      const corners = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
      if (corners.some((i) => !hidden[i])) for (const i of corners) inner[i] = 0
    }
    hidden = inner
  }

  // Two smoothing passes along the surface hide the voxel steps.
  for (let pass = 0; pass < 2; pass++) {
    const sum = open.slice()
    const count = new Float32Array(open.length).fill(1)
    for (let t = 0; t < index.count; t++) {
      const from = index.getX(t), to = index.getX(t % 3 === 2 ? t - 2 : t + 1)
      sum[from] = sum[from]! + open[to]!
      sum[to] = sum[to]! + open[from]!
      count[from] = count[from]! + 1
      count[to] = count[to]! + 1
    }
    for (let i = 0; i < open.length; i++) open[i] = sum[i]! / count[i]!
  }
  return { open, hidden }
}
