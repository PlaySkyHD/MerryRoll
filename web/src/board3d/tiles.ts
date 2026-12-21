import * as THREE from 'three'
import type { BoardField, FieldKind } from '../types/views'
import { loopPoints, type LoopShape } from '../board/layout'
import { FIELD_META } from '../board/fields'
import { COLORS, type Materials } from './materials'
import { dipOffset, LANDING_SECONDS } from './motion'
import { paintTexture } from './textures'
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

/** Blurred rounded rectangle: the dark seam where a tile sits in the snow. */
function seamTexture(): THREE.CanvasTexture {
  return paintTexture(128, 128, (g) => {
    // Stacked shapes instead of canvas blur, which Safari lacks.
    for (let i = 0; i < 16; i++) {
      const inset = 2 + i * 1.6
      g.fillStyle = `rgba(255,255,255,${0.025 + i * 0.006})`
      g.beginPath()
      g.roundRect(inset, inset, 128 - 2 * inset, 128 - 2 * inset, 34 - i)
      g.fill()
    }
  })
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
  const plateGeo = plateGeometry(TILE_WIDTH - 0.23, TILE_DEPTH - 0.23, 0.2, 0.095)
  plateGeo.translate(0, TILE_TOP, 0)
  const seamGeo = new THREE.PlaneGeometry(TILE_WIDTH + 0.62, TILE_DEPTH + 0.62)
  seamGeo.rotateX(-Math.PI / 2)
  const seamMat = new THREE.MeshBasicMaterial({ map: seamTexture(), color: 0x14204a, transparent: true, opacity: 0.9, depthWrite: false })

  const stones = new THREE.InstancedMesh(stoneGeo, mats.stone, n)
  const rims = new THREE.InstancedMesh(rimGeo, mats.tileSnow, n)
  const plates = new THREE.InstancedMesh(plateGeo, mats.plate, n)
  const seams = new THREE.InstancedMesh(seamGeo, seamMat, n)
  stones.castShadow = true
  stones.receiveShadow = true
  rims.receiveShadow = true
  plates.receiveShadow = true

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
    m.setPosition(p.x, 0.025, p.z)
    seams.setMatrixAt(i, m)
    // Every other rim is turned around, so the overhangs do not repeat.
    q.setFromAxisAngle(up, p.heading + (i % 2 === 0 ? -Math.PI / 2 : Math.PI / 2))
    rims.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0, p.z), q, one))
    for (const mesh of [stones, rims, plates]) parts[i]!.push({ mesh, slot: i, y: 0 })
    // Slight per-tile variation so the stones look hand-laid; start field in bordeaux.
    const c = i === 0 ? startColor : stoneColor.clone().offsetHSL(0, 0, ((i * 37) % 7) / 100 - 0.03)
    stones.setColorAt(i, c)
  })
  group.add(seams, stones, rims, plates)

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
      mesh.receiveShadow = false
      indices.forEach((fieldIndex, k) => {
        const p = pts[fieldIndex]!
        m.makeRotationX(SYMBOL_TILT).setPosition(p.x, TILE_TOP + 0.05, p.z + 0.02)
        mesh.setMatrixAt(k, m)
        parts[fieldIndex]!.push({ mesh, slot: k, y: TILE_TOP + 0.05 })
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
      pennant.rotation.y = 0.2 * Math.sin(time * 1.9) + 0.09 * Math.sin(time * 4.7)
    },
    settle() {
      for (let i = 0; i < n; i++) {
        age[i] = LANDING_SECONDS
        if (offset[i] !== 0) move(i, 0)
      }
      pennant.rotation.y = 0
    },
    fieldCenter(index: number) {
      const p = pts[((index % n) + n) % n]!
      return new THREE.Vector3(p.x, TILE_TOP, p.z)
    },
  }
}
