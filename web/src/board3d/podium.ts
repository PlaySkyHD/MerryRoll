import * as THREE from 'three'
import { podiumRise, STEP, STEP_HEIGHT, type StageSpot } from './finaleStage'
import { flatExtrude, roundedRectShape } from './shapes'
import { symbolMaterial } from './tileShading'
import { FELT, GOLD, LACQUER, merged, painted, type Finish } from './tileSymbols'

/** The podium of the finale (TU-35): lacquered steps with snow, garland and a medal carrying the rank. One mesh per step. */

const MEDALS: Readonly<Record<number, { face: number; rim: number; digit: number }>> = {
  1: { face: 0xf7b52c, rim: 0xffd873, digit: 0x6b2410 },
  2: { face: 0xb9c6d8, rim: 0xe9f1fb, digit: 0x24324f },
  3: { face: 0xc4763a, rim: 0xeba868, digit: 0x4a1d0e },
}
const SNOW: Finish = [FELT[0], 0, 0.12]
const CAP = 0.07

type P = readonly [number, number]
/** Centre lines of the numbers in a box of about 1 × 1.3, written with a round pen. */
const DIGITS: Readonly<Record<number, readonly (readonly P[])[]>> = {
  1: [[[-0.27, 0.36], [0.05, 0.62], [0.05, 0], [0.05, -0.62]]],
  2: [[[-0.36, 0.3], [-0.2, 0.57], [0.08, 0.63], [0.34, 0.42], [0.28, 0.1], [-0.05, -0.28], [-0.38, -0.6]], [[-0.38, -0.6], [0, -0.6], [0.4, -0.6]]],
  3: [[[-0.33, 0.46], [-0.08, 0.63], [0.24, 0.55], [0.3, 0.25], [0.12, 0.04], [-0.06, 0.02]], [[-0.06, 0.02], [0.2, -0.02], [0.38, -0.28], [0.24, -0.56], [-0.08, -0.64], [-0.36, -0.46]]],
}

function digit(rank: number, size: number, z: number): THREE.BufferGeometry[] {
  const pen = 0.13 * size
  return DIGITS[rank]!.flatMap((line) => {
    const points = line.map(([x, y]) => new THREE.Vector3(x * size, y * size, z))
    // The 1 keeps its corner, the others are round.
    const path: THREE.Curve<THREE.Vector3> = new THREE.CatmullRomCurve3(points, false, 'catmullrom', rank === 1 ? 0 : 0.5)
    return [
      new THREE.TubeGeometry(path, 28, pen, 8),
      ...[points[0]!, points[points.length - 1]!].map((p) => new THREE.SphereGeometry(pen, 10, 8).translate(p.x, p.y, p.z)),
    ]
  })
}

function stepGeometry(rank: number): THREE.BufferGeometry {
  const h = STEP_HEIGHT[rank]!
  const { width, depth } = STEP
  const front = depth / 2 - 0.05
  const medal = MEDALS[rank]!
  const top = h - CAP
  const parts: THREE.BufferGeometry[] = []

  const dark = new THREE.Color(0x4f0f1c)
  const red = new THREE.Color(0xa32233)
  parts.push(
    painted(flatExtrude(roundedRectShape(width - 0.08, depth - 0.1, 0.07), top + 0.3, 0.015).translate(0, -0.33, 0), (_x, y, _z, out) => out.copy(dark).lerp(red, THREE.MathUtils.clamp(y / top, 0, 1)), LACQUER),
  )
  // Gold ledge below the snow.
  parts.push(painted(flatExtrude(roundedRectShape(width - 0.03, depth - 0.05, 0.08), 0.03, 0.012).translate(0, top - 0.055, 0), 0xf5b433, GOLD))
  // The snow cap ends exactly at the height of the step.
  parts.push(painted(flatExtrude(roundedRectShape(width - 0.04, depth - 0.05, 0.12), CAP - 0.05, 0.025).translate(0, top, 0), 0xd3ddf2, SNOW))

  // Medal with the rank on the front.
  const r = Math.min(0.25, top * 0.36)
  // High up, where the front fields do not hide it.
  const y = top - 0.1 - r * 1.1
  parts.push(painted(new THREE.CylinderGeometry(r, r, 0.05, 36).rotateX(Math.PI / 2).translate(0, y, front + 0.01), medal.face, GOLD))
  parts.push(painted(new THREE.TorusGeometry(r, r * 0.11, 10, 36).translate(0, y, front + 0.03), medal.rim, GOLD))
  for (const g of digit(rank, r * 0.92, front + 0.04)) parts.push(painted(g.translate(0, y, 0), medal.digit, LACQUER))

  // Fir garland hanging from the ledge on both sides of the medal, with a bauble each.
  const swag = 0.11
  for (const side of [-1, 1]) {
    const from = r + 0.05
    const span = width / 2 - 0.08 - from
    for (let i = 0; i <= 8; i++) {
      const u = i / 8
      const tuft = new THREE.IcosahedronGeometry(0.042 + 0.008 * ((i * 7) % 3), 0)
      tuft.rotateZ(i * 1.3).translate(side * (from + span * u), top - 0.07 - swag * 4 * u * (1 - u), front + 0.02)
      parts.push(painted(tuft, i % 2 ? 0x2f7a45 : 0x1f5c36, FELT))
    }
    parts.push(painted(new THREE.SphereGeometry(0.045, 12, 10).translate(side * (from + span / 2), top - 0.12 - swag, front + 0.04), 0xf5b433, GOLD))
  }
  return merged(parts)
}

export interface Podium {
  group: THREE.Group
  /** Puts up the steps for these spots, still below the snow. */
  build(spots: Iterable<StageSpot>): void
  update(t: number): void
  hide(): void
  dispose(): void
}

export function createPodium(): Podium {
  const group = new THREE.Group()
  group.name = 'podium'
  group.visible = false
  const material = symbolMaterial(0xffd9b0, 0.16)
  const shapes = new Map<number, THREE.BufferGeometry>()
  return {
    group,
    build(spots) {
      group.clear()
      for (const s of spots) {
        if (s.step === null) continue
        let shape = shapes.get(s.step)
        if (!shape) shapes.set(s.step, (shape = stepGeometry(s.step)))
        const mesh = new THREE.Mesh(shape, material)
        mesh.position.set(s.x, 0, s.z)
        mesh.userData.height = s.y
        group.add(mesh)
      }
      this.update(0)
    },
    update(t) {
      const up = podiumRise(t)
      group.visible = up > 0 && group.children.length > 0
      for (const m of group.children) m.position.y = (up - 1) * ((m.userData.height as number) + 0.05)
    },
    hide() {
      group.visible = false
    },
    dispose() {
      group.removeFromParent()
      group.clear()
      for (const g of shapes.values()) g.dispose()
      shapes.clear()
      material.dispose()
    },
  }
}
