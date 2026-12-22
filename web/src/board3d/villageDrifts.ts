import * as THREE from 'three'
import { at, heapGeometry, surface, wobble, type Batch } from './villageKit'
import { snowTone } from './villageNature'

/** Snow banked against walls: high at the back and the corners, swept low where people walk. */

export interface Footprint {
  /** Width (x) and depth (z) of the building in its own frame, front towards +z. */
  w: number
  d: number
  /** Center of the footprint along z. */
  z?: number
  /** Kept free on the front side (door). */
  gap?: { x: number; half: number }
  high?: number
  wide?: number
}

const { smoothstep } = THREE.MathUtils

export function bankSnow(batch: Batch, m: THREE.Matrix4, p: Footprint, seed: number) {
  const [hw, hd] = [p.w / 2, p.d / 2]
  const length = 4 * (hw + hd)
  const cols = Math.ceil(length / 0.17)
  const [high, wide] = [p.high ?? 0.24, p.wide ?? 0.46]
  const frame = m.clone().multiply(at(0, 0, p.z ?? 0))
  const offset = [-0.05, 0.05, 0.16, 0.34, 0.62, 1]
  const height = [1, 0.92, 0.66, 0.33, 0.1, -0.06]
  const g = surface(cols, offset.length - 1, (u, v, out) => {
    // Once around the walls, starting in the middle of the back.
    let s = (1 - u) * length
    let [x, z, nx, nz] = [0, 0, 0, 0]
    if (s < hw) [x, z, nz] = [s, -hd, -1]
    else if ((s -= hw) < 2 * hd) [x, z, nx] = [hw, s - hd, 1]
    else if ((s -= 2 * hd) < 2 * hw) [x, z, nz] = [hw - s, hd, 1]
    else if ((s -= 2 * hw) < 2 * hd) [x, z, nx] = [-hw, hd - s, -1]
    else [x, z, nz] = [s - 2 * hd - hw, -hd, -1]
    const front = nz > 0 ? 1 : nx ? smoothstep(z, hd - 0.5, hd) : 0
    let load = (1 - 0.5 * front) * (0.8 + 0.3 * wobble(x * 2.1 + z * 2.7, seed))
    if (p.gap && nz > 0) load *= smoothstep(Math.abs(x - p.gap.x), p.gap.half, p.gap.half + 0.22)
    const i = Math.round(v * (offset.length - 1))
    const o = offset[i]!
    // Push the corners out diagonally to round them.
    const cx = nx ? nx : smoothstep(Math.abs(x), hw - 0.2, hw) * Math.sign(x) * 0.7
    const cz = nz ? nz : smoothstep(Math.abs(z), hd - 0.2, hd) * Math.sign(z) * 0.7
    const reach = wide * (0.35 + 0.65 * load) * o
    out.set(x + cx * reach, height[i]! * high * load + (i > 3 ? 0 : 0.004), z + cz * reach)
  })
  g.applyMatrix4(frame)
  g.computeVertexNormals()
  // The color of the open snow, so the bank melts into the ground.
  batch.add(g, (x, _y, z, out) => snowTone(x, z, out))
}

/** Low mound around a post or against a prop. */
export function mound(batch: Batch, m: THREE.Matrix4, x: number, z: number, w: number, h: number, d: number, seed: number) {
  const g = heapGeometry(w, h + 0.03, d, seed, 12, 0.9).translate(x, -0.03, z).applyMatrix4(m)
  batch.add(g, (px, _y, pz, out) => snowTone(px, pz, out))
}
