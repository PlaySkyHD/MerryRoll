import * as THREE from 'three'
import type { BoardField, FieldKind } from '../types/views'
import { loopPoints, type LoopShape } from '../board/layout'
import { COLORS, type Materials } from './materials'
import {
  bellSymbolGeometry,
  elfHatGeometries,
  flatExtrude,
  questionSymbolGeometry,
  roundedRectShape,
  snowflakeSymbolGeometry,
  starSymbolGeometry,
} from './shapes'

export const TILE_WIDTH = 1.38
export const TILE_DEPTH = 1.16
const STONE_HEIGHT = 0.26
const STONE_BEVEL = 0.05
const CAP_HEIGHT = 0.04
const CAP_BEVEL = 0.03
/** Symbols lean back towards the camera so they read better from the elevated front view. */
const SYMBOL_TILT = 0.3
/** Height of the walkable snow surface on top of a tile. */
export const TILE_TOP = STONE_HEIGHT + 2 * STONE_BEVEL + CAP_HEIGHT + CAP_BEVEL * 2 - 0.02

export interface BoardTiles {
  group: THREE.Group
  /** World position of a field's center on the tile surface. */
  fieldCenter(index: number): THREE.Vector3
  count: number
}

/** Builds the 24 raised snowy stone tiles with embossed symbols, instanced per kind. */
export function buildTiles(fields: readonly BoardField[], mats: Materials, loop: LoopShape): BoardTiles {
  const group = new THREE.Group()
  group.name = 'tiles'
  const pts = loopPoints(fields.length, loop)
  const n = fields.length

  const stoneGeo = flatExtrude(roundedRectShape(TILE_WIDTH - 2 * STONE_BEVEL, TILE_DEPTH - 2 * STONE_BEVEL, 0.2), STONE_HEIGHT, STONE_BEVEL)
  // Project the same glaze band around the entire bevel, including rounded corners.
  const positions = stoneGeo.getAttribute('position')
  const uv = stoneGeo.getAttribute('uv')
  for (let i = 0; i < positions.count; i++) {
    uv.setXY(i, 0.5, positions.getY(i) / (STONE_HEIGHT + 2 * STONE_BEVEL))
  }
  const capGeo = flatExtrude(roundedRectShape(TILE_WIDTH - 0.2, TILE_DEPTH - 0.2, 0.16), CAP_HEIGHT, CAP_BEVEL)
  capGeo.translate(0, STONE_HEIGHT + 2 * STONE_BEVEL - 0.03, 0)

  const stones = new THREE.InstancedMesh(stoneGeo, mats.stone, n)
  const caps = new THREE.InstancedMesh(capGeo, mats.tileSnow, n)
  stones.castShadow = true
  stones.receiveShadow = true
  caps.receiveShadow = true

  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const one = new THREE.Vector3(1, 1, 1)
  const stoneColor = new THREE.Color(COLORS.stone)
  const startColor = new THREE.Color(COLORS.bordeaux)
  pts.forEach((p, i) => {
    q.setFromAxisAngle(up, p.heading - Math.PI / 2)
    m.compose(new THREE.Vector3(p.x, 0, p.z), q, one)
    stones.setMatrixAt(i, m)
    caps.setMatrixAt(i, m)
    // Slight per-tile variation so the stones look hand-laid; start field in bordeaux.
    const c = i === 0 ? startColor : stoneColor.clone().offsetHSL(0, 0, ((i * 37) % 7) / 100 - 0.03)
    stones.setColorAt(i, c)
  })
  group.add(stones, caps)

  // Symbols, one InstancedMesh per kind (and part).
  const kinds: Record<FieldKind, { geo: THREE.BufferGeometry; mat: THREE.Material }[]> = {
    Star: [{ geo: starSymbolGeometry(), mat: mats.star }],
    Question: [{ geo: questionSymbolGeometry(), mat: mats.question }],
    Action: [{ geo: bellSymbolGeometry(), mat: mats.action }],
    Elf: (() => {
      const g = elfHatGeometries()
      return [
        { geo: g.hat, mat: mats.elf },
        { geo: g.trim, mat: mats.gold },
      ]
    })(),
    Snow: [{ geo: snowflakeSymbolGeometry(), mat: mats.snowflake }],
  }
  for (const kind of Object.keys(kinds) as FieldKind[]) {
    const indices = fields.filter((f) => f.kind === kind).map((f) => f.index)
    if (indices.length === 0) continue
    for (const part of kinds[kind]) {
      const mesh = new THREE.InstancedMesh(part.geo, part.mat, indices.length)
      mesh.castShadow = true
      indices.forEach((fieldIndex, k) => {
        const p = pts[fieldIndex]!
        m.makeRotationX(SYMBOL_TILT).setPosition(p.x, TILE_TOP + 0.05, p.z + 0.02)
        mesh.setMatrixAt(k, m)
      })
      mesh.name = `symbol-${kind}`
      group.add(mesh)
    }
  }

  // Start marker: a small gold-capped post with a bordeaux pennant in front of field 0.
  const p0 = pts[0]!
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.0, 8), mats.wood)
  post.position.set(p0.x + TILE_WIDTH / 2 + 0.12, 0.5, p0.z + 0.35)
  post.castShadow = true
  const pennantShape = new THREE.Shape()
  pennantShape.moveTo(0, 0)
  pennantShape.lineTo(0.42, -0.12)
  pennantShape.lineTo(0, -0.26)
  pennantShape.closePath()
  const pennant = new THREE.Mesh(
    new THREE.ShapeGeometry(pennantShape),
    new THREE.MeshStandardMaterial({ color: COLORS.red, roughness: 0.7, side: THREE.DoubleSide }),
  )
  pennant.position.set(post.position.x, 0.98, post.position.z)
  pennant.castShadow = true
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mats.gold)
  knob.position.set(post.position.x, 1.03, post.position.z)
  group.add(post, pennant, knob)

  return {
    group,
    count: n,
    fieldCenter(index: number) {
      const p = pts[((index % n) + n) % n]!
      return new THREE.Vector3(p.x, TILE_TOP, p.z)
    },
  }
}
