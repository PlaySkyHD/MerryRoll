import * as THREE from 'three'
import type { BoardField, FieldKind } from '../types/views'
import { loopPoints, type LoopShape } from '../board/layout'
import { FIELD_META } from '../board/fields'
import { COLORS, type Materials } from './materials'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { tileBedGeometry } from './tileBed'
import { buildPennant } from './tilePennant'
import { bedMaterial, PLATE } from './tileShading'
import { dipOffset, LANDING_SECONDS } from './motion'
import {
  bellSymbolGeometry,
  elfHatGeometries,
  flatExtrude,
  plateGeometry,
  questionSymbolGeometry,
  roundedRectShape,
  snowflakeSymbolGeometry,
  snowRimGeometry,
  starSymbolGeometry,
} from './shapes'

export const TILE_WIDTH = 1.38
export const TILE_DEPTH = 1.16
const STONE_HEIGHT = 0.3
const STONE_BEVEL = 0.05
/** Crest of the snow rim; it frames the inlaid plate, which lies at TILE_TOP. */
const RIM_TOP = 0.505
/** Symbols lean back towards the camera so they read better from the elevated front view. */
const SYMBOL_TILT = 0.3
/** Height of the walkable surface on top of a tile. */
export const TILE_TOP = 0.44

export interface BoardTiles {
  group: THREE.Group
  /** World position of a field's center on the tile surface. */
  fieldCenter(index: number): THREE.Vector3
  count: number
  /** Something landed on the field: it gives way a little. */
  land(index: number, power: number): void
  /** Current vertical offset of a field (0 at rest). */
  dip(index: number): number
  /** Animates dips and the pennant; allocation-free. */
  update(dt: number, time: number): void
  /** Everything back to the exact rest position. */
  settle(): void
}

/** Builds the 24 raised snowy tiles (carved sides, snow rim, inlaid plate) with embossed symbols, instanced per kind. */
export function buildTiles(fields: readonly BoardField[], mats: Materials, loop: LoopShape): BoardTiles {
  const group = new THREE.Group()
  group.name = 'tiles'
  const pts = loopPoints(fields.length, loop)
  const n = fields.length

  const stoneGeo = flatExtrude(roundedRectShape(TILE_WIDTH - 2 * STONE_BEVEL, TILE_DEPTH - 2 * STONE_BEVEL, 0.2), STONE_HEIGHT, STONE_BEVEL)
  // Side texture: height maps to v, the run around the tile to u.
  const positions = stoneGeo.getAttribute('position')
  const uv = stoneGeo.getAttribute('uv')
  for (let i = 0; i < positions.count; i++) {
    uv.setXY(i, (positions.getX(i) - positions.getZ(i)) * 0.7, positions.getY(i) / (STONE_HEIGHT + 2 * STONE_BEVEL))
  }
  const rimGeo = snowRimGeometry(TILE_WIDTH - 0.02, TILE_DEPTH - 0.02, 0.24, RIM_TOP)
  const plateGeo = plateGeometry(PLATE.width, PLATE.depth, PLATE.corner, PLATE.frame)
  plateGeo.translate(0, TILE_TOP, 0)
  const bedGeo = tileBedGeometry(TILE_WIDTH, TILE_DEPTH, 0.24)
  const bedMat = bedMaterial()

  const stones = new THREE.InstancedMesh(stoneGeo, mats.stone, n)
  const rims = new THREE.InstancedMesh(rimGeo, mats.tileSnow, n)
  const plates = new THREE.InstancedMesh(plateGeo, mats.plate, n)
  const beds = new THREE.InstancedMesh(bedGeo, bedMat, n)
  stones.castShadow = true
  stones.receiveShadow = true
  rims.receiveShadow = true
  plates.receiveShadow = true
  beds.receiveShadow = true

  /** Instances that move with each field. */
  const parts: { mesh: THREE.InstancedMesh; slot: number; y: number }[][] = pts.map(() => [])
  const age = new Float32Array(n).fill(LANDING_SECONDS)
  const force = new Float32Array(n)
  const offset = new Float32Array(n)

  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const one = new THREE.Vector3(1, 1, 1)
  const stoneColor = new THREE.Color(COLORS.stone)
  const plateColor = new THREE.Color()
  const startColor = new THREE.Color(0xa62c3e)
  pts.forEach((p, i) => {
    q.setFromAxisAngle(up, p.heading - Math.PI / 2)
    m.compose(new THREE.Vector3(p.x, 0, p.z), q, one)
    stones.setMatrixAt(i, m)
    plates.setMatrixAt(i, m)
    plates.setColorAt(i, plateColor.set(FIELD_META[fields[i]!.kind].color))
    // Every other rim is turned around, so the overhangs do not repeat.
    q.setFromAxisAngle(up, p.heading + (i % 2 === 0 ? -Math.PI / 2 : Math.PI / 2))
    rims.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0, p.z), q, one))
    // The bank of snow stays put when the tile gives way.
    beds.setMatrixAt(i, m.scale(new THREE.Vector3(1, 0.75 + ((i * 29) % 11) / 20, 1)))
    for (const mesh of [stones, rims, plates]) parts[i]!.push({ mesh, slot: i, y: 0 })
    // Slight per-tile variation so the stones look hand-made; start field in bordeaux.
    const c = i === 0 ? startColor : stoneColor.clone().offsetHSL(((i * 53) % 9) / 400 - 0.01, 0, ((i * 37) % 7) / 50 - 0.09)
    stones.setColorAt(i, c)
  })
  group.add(beds, stones, rims, plates)

  const size = new THREE.Vector3().setScalar(0.96)
  // Symbols, one InstancedMesh per kind (and part).
  const kinds: Record<FieldKind, { geo: THREE.BufferGeometry; mat: THREE.Material }[]> = {
    Star: [{ geo: starSymbolGeometry(), mat: mats.star }],
    Question: [{ geo: questionSymbolGeometry(), mat: mats.question }],
    Action: [{ geo: bellSymbolGeometry(), mat: mats.action }],
    Elf: (() => {
      const { hat, trim } = elfHatGeometries()
      const geo = mergeGeometries([hat, trim])!
      hat.dispose()
      trim.dispose()
      return [{ geo, mat: mats.elf }]
    })(),
    Snow: [{ geo: snowflakeSymbolGeometry(), mat: mats.snowflake }],
  }
  for (const kind of Object.keys(kinds) as FieldKind[]) {
    const indices = fields.filter((f) => f.kind === kind).map((f) => f.index)
    if (indices.length === 0) continue
    for (const part of kinds[kind]) {
      const mesh = new THREE.InstancedMesh(part.geo, part.mat, indices.length)
      mesh.castShadow = true
      mesh.receiveShadow = false
      indices.forEach((fieldIndex, k) => {
        const p = pts[fieldIndex]!
        m.makeRotationX(SYMBOL_TILT).scale(size).setPosition(p.x, TILE_TOP + 0.05, p.z + 0.02)
        mesh.setMatrixAt(k, m)
        parts[fieldIndex]!.push({ mesh, slot: k, y: TILE_TOP + 0.05 })
      })
      mesh.name = `symbol-${kind}`
      group.add(mesh)
    }
  }

  // Start marker next to field 0.
  const p0 = pts[0]!
  const pennant = buildPennant()
  pennant.mesh.position.set(p0.x + TILE_WIDTH / 2 + 0.12, 0, p0.z + 0.35)
  group.add(pennant.mesh)

  function move(field: number, y: number) {
    offset[field] = y
    for (const part of parts[field]!) {
      part.mesh.instanceMatrix.array[part.slot * 16 + 13] = part.y + y
      part.mesh.instanceMatrix.needsUpdate = true
    }
  }
  const wrap = (index: number) => ((index % n) + n) % n

  return {
    group,
    count: n,
    land(index, power) {
      const i = wrap(index)
      age[i] = 0
      force[i] = power
    },
    dip: (index) => offset[wrap(index)]!,
    update(dt, time) {
      for (let i = 0; i < n; i++) {
        if (age[i]! >= LANDING_SECONDS) continue
        age[i] = age[i]! + dt
        move(i, dipOffset(age[i]!, force[i]!))
      }
      pennant.update(time, 1)
    },
    settle() {
      for (let i = 0; i < n; i++) {
        age[i] = LANDING_SECONDS
        if (offset[i] !== 0) move(i, 0)
      }
      pennant.update(0, 0)
    },
    fieldCenter(index: number) {
      const p = pts[((index % n) + n) % n]!
      return new THREE.Vector3(p.x, TILE_TOP, p.z)
    },
  }
}
