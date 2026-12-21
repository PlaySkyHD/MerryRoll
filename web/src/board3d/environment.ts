import * as THREE from 'three'

/**
 * Small procedural reflection environment: a night sky over snow with warm
 * window and lantern strips around the horizon and a soft moon. It gives gold,
 * glazed symbols and the figures' paint something to reflect. Rendered once
 * into a PMREM cube; the source scene is thrown away.
 */

const SKY_TOP = new THREE.Color(0x31508f)
const SKY_HORIZON = new THREE.Color(0x5f78b8)
const SNOW_NEAR = new THREE.Color(0x8b9cc8)

export interface NightEnvironment {
  texture: THREE.Texture
  dispose(): void
}

export function createNightEnvironment(renderer: THREE.WebGLRenderer): NightEnvironment {
  const source = new THREE.Scene()
  const disposables: { dispose(): void }[] = []

  const dome = new THREE.SphereGeometry(20, 24, 16)
  const pos = dome.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 20
    if (h >= 0) c.copy(SKY_HORIZON).lerp(SKY_TOP, Math.pow(h, 0.6))
    else c.copy(SKY_HORIZON).lerp(SNOW_NEAR, Math.min(1, -h * 3))
    c.toArray(colors, i * 3)
  }
  dome.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })
  source.add(new THREE.Mesh(dome, domeMat))
  disposables.push(dome, domeMat)

  // Light panels; colors above 1 survive in the half-float target and make crisp highlights.
  const panelGeo = new THREE.PlaneGeometry(1, 1)
  disposables.push(panelGeo)
  const panel = (color: number, strength: number, azimuth: number, y: number, w: number, h: number) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide })
    disposables.push(mat)
    const mesh = new THREE.Mesh(panelGeo, mat)
    mesh.position.set(Math.sin(azimuth) * 12, y, Math.cos(azimuth) * 12)
    mesh.scale.set(w, h, 1)
    mesh.lookAt(0, 0, 0)
    source.add(mesh)
  }
  // Moon softbox high on the left, a broad warm room glow behind the players, village windows at the back.
  panel(0xdfe8ff, 9, -2.2, 11, 6, 5)
  panel(0xffd3a0, 4, 0.35, 8, 11, 4)
  panel(0xffb45e, 5, 2.6, 2.6, 5, 2.4)
  panel(0xffb45e, 5, -2.7, 2.6, 5, 2.4)
  panel(0xffc078, 4, 1.6, 3, 3, 3.5)
  panel(0xffc078, 4, -1.5, 3, 3, 3.5)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(source, 0.03, 0.1, 50)
  pmrem.dispose()
  for (const d of disposables) d.dispose()
  return { texture: target.texture, dispose: () => target.dispose() }
}
