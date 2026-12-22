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
    const ivory = g.createRadialGradient(x0 + mid, y0 + mid, FACE * 0.15, x0 + mid, y0 + mid, FACE * 0.72)
    ivory.addColorStop(0, '#fffcf6')
    ivory.addColorStop(0.66, '#fdf6ea')
    ivory.addColorStop(1, '#f1e2c8')
    g.fillStyle = ivory
    g.fillRect(x0, y0, FACE, FACE)
    g.save()
    g.beginPath()
    g.rect(x0, y0, FACE, FACE)
    g.clip()
    // Growth lines of ivory, faint enough to vanish in the game view.
    for (let i = 0; i < 15; i++) {
      g.strokeStyle = i % 2 ? 'rgba(190, 160, 120, 0.06)' : 'rgba(255, 255, 255, 0.4)'
      g.lineWidth = 1.5 + (i % 3)
      g.beginPath()
      g.arc(x0 - 60 + cell * 23, y0 + FACE + 90, 90 + i * 24 + 5 * Math.sin(i * 2.3 + cell), 0, Math.PI * 2)
      g.stroke()
    }
    g.restore()
    const radius = value === 1 ? 38 : 27
    const red = value === 1
    for (const [col, row] of PIPS[value]!) {
      const x = x0 + mid + (col - 1) * 64
      const y = y0 + mid + (row - 1) * 64
      const disc = (dy: number, r: number, fill: string | CanvasGradient) => {
        g.fillStyle = fill
        g.beginPath()
        g.arc(x, y + dy, r, 0, Math.PI * 2)
        g.fill()
      }
      // Drilled cup: shaded chamfer, bright lower lip, dark upper wall, glossy paint at the bottom.
      disc(-1.5, radius + 4, 'rgba(120, 84, 60, 0.4)')
      disc(3, radius + 2, '#ffffff')
      disc(0, radius + 0.5, '#3a0812')
      const cup = g.createRadialGradient(x, y + radius * 0.5, radius * 0.1, x, y + radius * 0.15, radius * 1.05)
      cup.addColorStop(0, red ? '#f04a55' : '#b83a50')
      cup.addColorStop(0.5, red ? '#c41c30' : '#7f1a2e')
      cup.addColorStop(1, red ? '#5c0a18' : '#340a16')
      disc(0.5, radius - 1.5, cup)
      g.fillStyle = 'rgba(255, 238, 228, 0.85)'
      g.beginPath()
      g.ellipse(x - radius * 0.34, y + radius * 0.44, radius * 0.25, radius * 0.12, -0.6, 0, Math.PI * 2)
      g.fill()
    }
  })
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Ivory: polished, with light that seems to come from inside along the silhouette. */
function dieMaterial(): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({ map: facesTexture(), vertexColors: true, roughness: 0.36, clearcoat: 0.7, clearcoatRoughness: 0.12 })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float graze = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.82, 0.62) * (0.03 + 0.2 * graze);`,
    )
  }
  return mat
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
  // Handled edges: the rounding is polished pale, a thin honey line marks where it starts.
  const pos = geo.getAttribute('position')
  const wear = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  const [honey, pale] = [new THREE.Color(0xf0dfc2), new THREE.Color(0xfffaee)]
  for (let i = 0; i < pos.count; i++) {
    const [, middle] = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((x) => Math.abs(x) / (size / 2)).sort((a, b) => b - a) as [number, number, number]
    const k = THREE.MathUtils.smoothstep(middle, 0.58, 0.66)
    c.setRGB(1, 1, 1).lerp(honey, k).lerp(pale, THREE.MathUtils.smoothstep(middle, 0.68, 0.86))
    c.toArray(wear, i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(wear, 3))
  const die = new THREE.Mesh(geo, dieMaterial())
  die.castShadow = true
  die.name = 'die'
  return die
}
