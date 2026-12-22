import * as THREE from 'three'
import { DOOR } from './houses'
import { wreath } from './villageHouses'
import { Batch, Kit, type DoorSpec } from './villageKit'

/** Moving front doors: planks tinted per house, plus wreath and knob, one instanced mesh each. */

/** How far a door swings open (radians). */
const SWING = 1.8

export interface Doors {
  group: THREE.Group
  /** Opens door `i` by `amount` 0..1. */
  open(i: number, amount: number): void
}

export function createDoors(specs: readonly DoorSpec[]): Doors {
  const { width: w, height: h } = DOOR
  const planks = new Batch('faces')
  for (let i = 0; i < 4; i++) {
    const g = new THREE.BoxGeometry(w / 4 - 0.006, h, 0.03).translate((i + 0.5) * (w / 4), h / 2, 0)
    planks.add(g, new THREE.Color(1, 1, 1).multiplyScalar(i % 2 ? 0.86 : 1))
  }
  for (const y of [0.13, h - 0.1]) planks.add(new THREE.BoxGeometry(w - 0.03, 0.04, 0.042).translate(w / 2, y, 0), new THREE.Color(0.62, 0.62, 0.62))
  const trim = new Kit()
  wreath(trim, new THREE.Matrix4(), w / 2, h * 0.68, 0.035, 0.08)
  trim.paint.add(new THREE.SphereGeometry(0.02, 8, 6).translate(w - 0.045, h * 0.42, 0.03), 0xe0a526)

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 })
  const group = new THREE.Group()
  group.name = 'doors'
  const meshes = [planks, trim.paint].map((batch, i) => {
    const mesh = new THREE.InstancedMesh(batch.build(), material, specs.length)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.castShadow = i === 0
    mesh.receiveShadow = true
    mesh.name = i === 0 ? 'door-leaves' : 'door-trim'
    group.add(mesh)
    return mesh
  })
  const color = new THREE.Color()
  specs.forEach((s, i) => meshes[0]!.setColorAt(i, color.set(s.color)))

  const m = new THREE.Matrix4()
  const shown: number[] = []
  const open = (i: number, amount: number) => {
    if (shown[i] === amount) return
    shown[i] = amount
    m.makeRotationY(-SWING * amount).premultiply(specs[i]!.hinge)
    for (const mesh of meshes) {
      mesh.setMatrixAt(i, m)
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  specs.forEach((_, i) => open(i, 0))
  // Bounds with every door shut; the leaves swing within a hand's breadth of them.
  for (const mesh of meshes) {
    mesh.computeBoundingSphere()
    mesh.boundingSphere!.radius += 0.5
  }
  return { group, open }
}
