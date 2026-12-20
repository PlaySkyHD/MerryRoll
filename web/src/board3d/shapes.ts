import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Procedural geometries for board symbols. Symbols are built in the XY plane
 * (y = "up" of the symbol) and laid flat: after `layFlat` they lie on XZ,
 * extruded towards +y, with the symbol's up pointing away from the camera (-z)
 * so they read upright on screen.
 */

export function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

export function starShape(outer: number, inner: number, points = 5): THREE.Shape {
  const s = new THREE.Shape()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = Math.PI / 2 + (i * Math.PI) / points
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

function circleShape(cx: number, cy: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  s.absarc(cx, cy, r, 0, Math.PI * 2, false)
  return s
}

/** Extrudes shapes into a slab of `depth` and lays it flat (bottom at y = 0). */
export function flatExtrude(shapes: THREE.Shape | THREE.Shape[], depth: number, bevel = 0.02): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  })
  g.rotateX(-Math.PI / 2)
  g.translate(0, bevel, 0)
  return g
}

/** Lays an XY-built (indexed) geometry flat on XZ. */
function layFlat(g: THREE.BufferGeometry, lift: number): THREE.BufferGeometry {
  g.rotateX(-Math.PI / 2)
  g.translate(0, lift, 0)
  return g
}

export function starSymbolGeometry(): THREE.BufferGeometry {
  return flatExtrude(starShape(0.4, 0.17), 0.07, 0.03)
}

export function questionSymbolGeometry(): THREE.BufferGeometry {
  const tube = 0.065
  const hook = new THREE.TorusGeometry(0.15, tube, 8, 28, Math.PI * 1.62)
  hook.rotateZ(-Math.PI / 2)
  hook.translate(0, 0.11, 0)
  const stem = new THREE.CapsuleGeometry(tube, 0.08, 4, 8)
  stem.translate(0, -0.08, 0)
  const dot = new THREE.SphereGeometry(0.08, 12, 8)
  dot.translate(0, -0.27, 0)
  const merged = mergeGeometries([hook, stem, dot])
  hook.dispose()
  stem.dispose()
  dot.dispose()
  if (!merged) throw new Error('question symbol merge failed')
  merged.scale(1.05, 1.05, 0.7)
  return layFlat(merged, 0.035)
}

export function bellSymbolGeometry(): THREE.BufferGeometry {
  const bell = new THREE.Shape()
  bell.moveTo(-0.33, -0.18)
  bell.lineTo(0.33, -0.18)
  bell.bezierCurveTo(0.25, -0.12, 0.21, -0.04, 0.2, 0.07)
  bell.bezierCurveTo(0.19, 0.24, 0.09, 0.27, 0, 0.27)
  bell.bezierCurveTo(-0.09, 0.27, -0.19, 0.24, -0.2, 0.07)
  bell.bezierCurveTo(-0.21, -0.04, -0.25, -0.12, -0.33, -0.18)
  return flatExtrude([bell, circleShape(0, -0.27, 0.075), circleShape(0, 0.31, 0.05)], 0.07, 0.025)
}

/** Elf hat: returns the green hat body and the gold brim/pompom separately. */
export function elfHatGeometries(): { hat: THREE.BufferGeometry; trim: THREE.BufferGeometry } {
  const hat = new THREE.Shape()
  hat.moveTo(-0.27, -0.12)
  hat.bezierCurveTo(-0.24, 0.12, -0.05, 0.3, 0.3, 0.3)
  hat.bezierCurveTo(0.12, 0.18, 0.2, 0.0, 0.27, -0.12)
  hat.closePath()
  const brim = roundedRectShape(0.66, 0.14, 0.06)
  const brimMoved = brim.getPoints(12).map((p) => new THREE.Vector2(p.x, p.y - 0.19))
  const trim = [new THREE.Shape(brimMoved), circleShape(0.32, 0.3, 0.08)]
  return { hat: flatExtrude(hat, 0.06, 0.025), trim: flatExtrude(trim, 0.08, 0.025) }
}

export function snowflakeSymbolGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const t = 0.07
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    const arm = new THREE.BoxGeometry(0.065, 0.36, t)
    arm.translate(0, 0.18, 0)
    arm.rotateZ(a)
    parts.push(arm)
    for (const side of [-1, 1]) {
      const twig = new THREE.BoxGeometry(0.05, 0.13, t)
      twig.translate(0, 0.065, 0)
      twig.rotateZ((side * Math.PI) / 4)
      twig.translate(0, 0.2, 0)
      twig.rotateZ(a)
      parts.push(twig)
    }
  }
  const hub = new THREE.CylinderGeometry(0.09, 0.09, t, 6)
  hub.rotateX(Math.PI / 2)
  parts.push(hub)
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  if (!merged) throw new Error('snowflake merge failed')
  return layFlat(merged, t / 2 + 0.01)
}
