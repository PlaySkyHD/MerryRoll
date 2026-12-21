import * as THREE from 'three'
import { DIE_SIZE } from '../board/dieThrow'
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

const FACE = 256
const COLS = 3
const ROWS = 2

/** All six faces in one atlas (cell order = DIE_FACE_VALUES), so the die is a single draw call. */
function facesTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = FACE * COLS
  c.height = FACE * ROWS
  const g = c.getContext('2d')!
  DIE_FACE_VALUES.forEach((value, cell) => {
    const x0 = (cell % COLS) * FACE
    const y0 = Math.floor(cell / COLS) * FACE
    const mid = FACE / 2
    const ivory = g.createRadialGradient(x0 + mid, y0 + mid, FACE * 0.2, x0 + mid, y0 + mid, FACE * 0.72)
    ivory.addColorStop(0, '#fffaf0')
    ivory.addColorStop(0.7, '#fbf1de')
    ivory.addColorStop(1, '#ecd9b8')
    g.fillStyle = ivory
    g.fillRect(x0, y0, FACE, FACE)
    const radius = value === 1 ? 37 : 26
    for (const [col, row] of PIPS[value]!) {
      const x = x0 + mid + (col - 1) * 64
      const y = y0 + mid + (row - 1) * 64
      // Drilled cup: bright lower lip, dark upper wall, glossy paint at the bottom.
      g.fillStyle = 'rgba(120, 84, 60, 0.35)'
      g.beginPath()
      g.arc(x, y - 2, radius + 4, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#ffffff'
      g.beginPath()
      g.arc(x, y + 4, radius + 1, 0, Math.PI * 2)
      g.fill()
      const cup = g.createLinearGradient(x, y - radius, x, y + radius)
      cup.addColorStop(0, '#2a0a12')
      cup.addColorStop(0.55, value === 1 ? '#b8152a' : '#6d1426')
      cup.addColorStop(1, value === 1 ? '#f0525a' : '#a8344a')
      g.fillStyle = cup
      g.beginPath()
      g.arc(x, y, radius, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = 'rgba(255, 235, 225, 0.75)'
      g.beginPath()
      g.ellipse(x - radius * 0.3, y + radius * 0.42, radius * 0.24, radius * 0.13, -0.5, 0, Math.PI * 2)
      g.fill()
    }
  })
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Rounded ivory die with bordeaux pips. Face order follows DIE_FACE_VALUES (BoxGeometry groups). */
export function buildDie(size = DIE_SIZE): THREE.Mesh {
  const geo = new RoundedBoxGeometry(size, size, size, 5, size * 0.2)
  const uv = geo.getAttribute('uv')
  geo.groups.forEach((group, cell) => {
    const col = cell % COLS
    const row = Math.floor(cell / COLS)
    for (let i = group.start; i < group.start + group.count; i++) {
      uv.setXY(i, (col + uv.getX(i)) / COLS, (ROWS - 1 - row + uv.getY(i)) / ROWS)
    }
  })
  geo.clearGroups()
  const die = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: facesTexture(), roughness: 0.22 }))
  die.castShadow = true
  die.name = 'die'
  return die
}
