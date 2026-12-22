import * as THREE from 'three'
import { gsap } from 'gsap'
import type { Figure } from '../types/views'
import type { Animated } from './anim'
import { layoutGifts, type GiftSpot } from './giftPile'
import { paintTexture } from './textures'
import { col, merge, move, part } from './treeDecor'
import { random } from './treeFir'

/**
 * The family's presents under the tree: one per real present, wrapped in the
 * colours of its owner's figure (giftPile decides where). All of them share one
 * mesh and one draw call; an opened present shrinks away inside the vertex buffer.
 */

/** Paper (atlas cell) and ribbon per figure. */
const WRAPPING: Record<Figure, { paper: number; ribbon: number }> = {
  santa: { paper: 0, ribbon: 0xe8b23a },
  elf: { paper: 3, ribbon: 0xc9182c },
  reindeer: { paper: 5, ribbon: 0x1f6b3a },
  snowman: { paper: 1, ribbon: 0xf4e3b0 },
  gingerbread: { paper: 2, ribbon: 0xc9182c },
}

export interface GiftOwner {
  seat: number
  figure: Figure
  giftsOpened: number
  giftsTotal: number
}

const CELL = 128
/** Paper atlas (4 × 2 cells): six patterns, plain white at cell 6 for vertex-colored parts. */
function paperTexture(): THREE.CanvasTexture {
  return paintTexture(CELL * 4, CELL * 2, (g) => {
    const cell = (i: number, base: string, draw: () => void) => {
      g.save()
      g.translate((i % 4) * CELL, Math.floor(i / 4) * CELL)
      g.beginPath()
      g.rect(0, 0, CELL, CELL)
      g.clip()
      g.fillStyle = base
      g.fillRect(0, 0, CELL, CELL)
      draw()
      g.restore()
    }
    const star = (x: number, y: number, r: number) => {
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2
        const q = i % 2 ? r * 0.42 : r
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
      }
      g.fill()
    }
    const grid = (step: number, draw: (x: number, y: number) => void) => {
      for (let row = 0; row * step <= CELL; row++) {
        for (let x = row % 2 ? step / 2 : 0; x <= CELL; x += step) draw(x, row * step)
      }
    }
    cell(0, '#b3202e', () => {
      g.fillStyle = '#fff3dc'
      for (let x = 0; x < CELL; x += 32) g.fillRect(x, 0, 11, CELL)
    })
    cell(1, '#1d4f96', () => {
      g.fillStyle = '#f4d58a'
      grid(43, (x, y) => star(x, y, 13))
    })
    cell(2, '#f6ead2', () => {
      g.fillStyle = '#b3202e'
      grid(32, (x, y) => {
        g.beginPath()
        g.arc(x, y, 7, 0, Math.PI * 2)
        g.fill()
      })
    })
    cell(3, '#1f6b3a', () => {
      g.fillStyle = 'rgba(255,243,220,0.35)'
      for (let k = 0; k < CELL; k += 43) {
        g.fillRect(k, 0, 15, CELL)
        g.fillRect(0, k, CELL, 15)
      }
      g.fillStyle = '#e0a526'
      for (let k = 7; k < CELL; k += 43) {
        g.fillRect(k - 1, 0, 3, CELL)
        g.fillRect(0, k - 1, CELL, 3)
      }
    })
    cell(4, '#e0a526', () => {
      g.fillStyle = '#fff3dc'
      grid(43, (x, y) => star(x, y, 11))
    })
    cell(5, '#c79a66', () => {
      g.fillStyle = '#f8f2e4'
      grid(43, (x, y) => {
        for (let t = 0; t < 3; t++) {
          g.beginPath()
          g.moveTo(x, y - 15 + t * 8)
          g.lineTo(x + 6 + t * 3, y - 3 + t * 8)
          g.lineTo(x - 6 - t * 3, y - 3 + t * 8)
          g.fill()
        }
      })
    })
    cell(6, '#ffffff', () => {})
  })
}

/** Moves the UVs of a geometry into an atlas cell. */
function paper(geo: THREE.BufferGeometry, cell: number, tile = 0.94): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    const u = 0.03 + uv.getX(i) * tile
    const v = 0.03 + uv.getY(i) * tile
    uv.setXY(i, ((cell % 4) + u) / 4, 1 - (Math.floor(cell / 4) + 1 - v) / 2)
  }
  return geo
}
const plain = (geo: THREE.BufferGeometry) => paper(geo, 6, 0.5)
const WHITE = col(0xffffff)

/** Bow with two full loops, a knot and two notched-looking tails. */
function bow(color: THREE.Color, size: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = []
  const shade = color.clone().multiplyScalar(0.72)
  for (const s of [-1, 1]) {
    const loop = new THREE.TorusGeometry(0.1, 0.034, 5, 10)
    loop.scale(1.15, 0.72, 1.7)
    loop.translate(0.115, 0, 0)
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, s > 0 ? 0 : Math.PI, 0.45, 'YZX'))
    parts.push(part(loop, color, m.setPosition(0, 0.05, 0)))
    const tail = new THREE.BoxGeometry(0.2, 0.014, 0.075)
    const t = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, -Math.PI / 2 + s * 0.6, -0.12, 'YZX'))
    parts.push(part(tail, shade, t.multiply(move(0.13, 0.02, 0))))
  }
  parts.push(part(new THREE.SphereGeometry(0.052, 7, 5), color, move(0, 0.055, 0)))
  const m = new THREE.Matrix4().makeScale(size, size, size)
  return parts.map((g) => plain(g).applyMatrix4(m))
}

/** Lumpy snow patch lying on a lid. */
function dusting(w: number, d: number, rnd: () => number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2)
  const pos = g.getAttribute('position')
  const p = rnd() * 6
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i))
    const k = 0.82 + 0.16 * Math.sin(a * 3 + p) + 0.08 * Math.sin(a * 5 + p * 2)
    pos.setXYZ(i, pos.getX(i) * k * w * 0.5, pos.getY(i) * 0.045, pos.getZ(i) * k * d * 0.5)
  }
  g.computeVertexNormals()
  return plain(part(g, col(0xf4f6fb)))
}


function wrap(p: GiftSpot, figure: Figure, rnd: () => number): THREE.BufferGeometry {
  const style = WRAPPING[figure]
  const ribbon = col(style.ribbon)
  const lid = Math.min(0.09, p.h * 0.28)
  const made: THREE.BufferGeometry[] = []
  const solid = (scale: number, h: number, y: number) =>
    (p.round ? new THREE.CylinderGeometry((p.w / 2) * scale, (p.w / 2) * scale, h, 18) : new THREE.BoxGeometry(p.w * scale, h, p.d * scale)).translate(0, y, 0)
  // Paper darkens towards whatever it stands on (cheap contact shade).
  made.push(part(paper(solid(1, p.h, p.h / 2), style.paper), (_x, y) => (y < p.h / 2 ? col(0x9a94a8) : WHITE)))
  made.push(part(paper(solid(1.07, lid, p.h - lid / 2), style.paper), WHITE))
  const strip = Math.max(0.04, p.w * 0.13)
  if (p.round) {
    made.push(plain(part(solid(1.09, lid * 0.4, p.h - lid * 0.7), ribbon)))
  } else {
    made.push(plain(part(new THREE.BoxGeometry(p.w * 1.1, p.h + 0.008, strip).translate(0, p.h / 2 + 0.004, 0), ribbon)))
    made.push(plain(part(new THREE.BoxGeometry(strip, p.h + 0.008, p.d * 1.1).translate(0, p.h / 2 + 0.004, 0), ribbon)))
  }
  // Only the top of a stack has room for a bow and catches snow.
  if (p.top) {
    for (const g of bow(ribbon, 0.5 + p.w * 0.95)) made.push(g.translate(0, p.h, 0))
    made.push(dusting(p.w * 0.62, p.d * 0.55, rnd).translate(p.w * 0.22, p.h - 0.004, p.d * 0.26))
  }
  return merge(made).applyMatrix4(new THREE.Matrix4().makeRotationY(p.rot).setPosition(p.x, p.y, p.z))
}

interface Wrapped {
  spot: GiftSpot
  first: number
  count: number
  /** Shown size 0..1. */
  size: number
  /** Size it has or is growing towards. */
  target: number
}

export interface GiftPile {
  mesh: THREE.Mesh
  /** Shows exactly the unopened presents of these people. */
  set(owners: readonly GiftOwner[], animate: boolean): Animated | null
}

/** @param bake adds the attributes the material needs (fairy light on the paper) */
export function buildGiftPile(
  material: (map: THREE.Texture) => THREE.Material,
  bake: (geo: THREE.BufferGeometry) => THREE.BufferGeometry,
): GiftPile {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material(paperTexture()))
  mesh.name = 'gifts'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.visible = false
  let wrapped: Wrapped[] = []
  let base = new Float32Array()
  let built = ''

  function rebuild(owners: readonly GiftOwner[]) {
    const rnd = random(5)
    const parts: THREE.BufferGeometry[] = []
    let first = 0
    wrapped = layoutGifts(owners.map((o) => o.giftsTotal)).map((spot) => {
      const geo = wrap(spot, owners[spot.owner]!.figure, rnd)
      const count = geo.getAttribute('position').count
      parts.push(geo)
      first += count
      return { spot, first: first - count, count, size: 1, target: 1 }
    })
    mesh.geometry.dispose()
    mesh.visible = parts.length > 0
    mesh.geometry = parts.length ? bake(merge(parts)) : new THREE.BufferGeometry()
    base = parts.length ? Float32Array.from(mesh.geometry.getAttribute('position').array) : new Float32Array()
  }

  function resize(w: Wrapped, size: number) {
    if (w.size === size) return
    w.size = size
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const { x, y, z } = w.spot
    for (let i = w.first; i < w.first + w.count; i++) {
      position.setXYZ(i, x + (base[i * 3]! - x) * size, y + (base[i * 3 + 1]! - y) * size, z + (base[i * 3 + 2]! - z) * size)
    }
    position.needsUpdate = true
  }

  return {
    mesh,
    set(owners, animate) {
      const key = owners.map((o) => `${o.figure}${o.giftsTotal}`).join()
      const fresh = key !== built
      if (fresh) {
        rebuild(owners)
        built = key
      }
      for (const w of wrapped) w.target = w.spot.number > owners[w.spot.owner]!.giftsOpened ? 1 : 0
      const changed = wrapped.filter((w) => w.size !== w.target).map((w) => ({ w, from: w.size, to: w.target }))
      // Reads the target again: a quick "Rückgängig" may have changed it meanwhile.
      const finish = () => changed.forEach(({ w }) => resize(w, w.target))
      if (!changed.length) return null
      if (!animate || fresh) {
        finish()
        return null
      }
      const t = { value: 0 }
      const pop = gsap.parseEase('back.in(2.2)')
      const anim = gsap.to(t, {
        value: 1,
        duration: 0.6,
        ease: 'none',
        // Vanishes with a small swell; coming back is the same in reverse.
        onUpdate: () => changed.forEach(({ w, from, to }) => resize(w, to > from ? to - (to - from) * pop(1 - t.value) : from + (to - from) * pop(t.value))),
      })
      return { anim, finish }
    },
  }
}
