import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { DIE_FACE_VALUES } from '../board/dice'

const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
}

function faceTexture(value: number): THREE.CanvasTexture {
  const size = 128
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = '#fbf6ea'
  g.fillRect(0, 0, size, size)
  const radius = value === 1 ? 17 : 12
  for (const [col, row] of PIPS[value]!) {
    const x = 28 + col * 36
    const y = 28 + row * 36
    const inset = g.createLinearGradient(x, y - radius, x, y + radius)
    inset.addColorStop(0, '#36151d')
    inset.addColorStop(0.65, value === 1 ? '#c62432' : '#601523')
    inset.addColorStop(1, '#a44a38')
    g.fillStyle = inset
    g.beginPath()
    g.arc(x, y, radius, 0, Math.PI * 2)
    g.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Ivory die with bordeaux pips. Face order follows DIE_FACE_VALUES (BoxGeometry groups). */
export function buildDie(size = 0.62): THREE.Mesh {
  const geo = new RoundedBoxGeometry(size, size, size, 3, size * 0.14)
  const mats = DIE_FACE_VALUES.map(
    (v) => new THREE.MeshStandardMaterial({ map: faceTexture(v), roughness: 0.45 }),
  )
  const die = new THREE.Mesh(geo, mats)
  die.castShadow = true
  die.name = 'die'
  return die
}
