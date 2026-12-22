import * as THREE from 'three'

/**
 * Cheap light effects without real lights: additive point halos (one draw call
 * per set, procedural falloff in the shader) and warm light pools on the ground
 * (one InstancedMesh). Halo colors are display colors (not tone mapped).
 */

export interface HaloSpec {
  position: THREE.Vector3
  color: THREE.ColorRepresentation
  /** World-space diameter of the halo. */
  size: number
}

export interface Halos {
  points: THREE.Points
  /** Sets the halo color of point `i` (black = invisible). Call `commit()` afterwards. */
  setColor(i: number, r: number, g: number, b: number): void
  commit(): void
}

const VERTEX = /* glsl */ `
  uniform float scale;
  attribute float size;
  attribute vec3 haloColor;
  varying vec3 vColor;
  void main() {
    vColor = haloColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`
const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 2.4);
    gl_FragColor = vec4(vColor * a, 1.0);
  }
`

/** Shared material for all halo point sets; `scale` is updated on resize. */
export function createHaloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { scale: { value: 400 } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

/** Pixels per world unit at distance 1, for the halo shader. */
export function haloScale(drawingBufferHeight: number, fovDeg: number): number {
  return drawingBufferHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2))
}

export function createHalos(specs: readonly HaloSpec[], material: THREE.ShaderMaterial): Halos {
  const n = specs.length
  const pos = new Float32Array(n * 3)
  const col = new Float32Array(n * 3)
  const size = new Float32Array(n)
  const c = new THREE.Color()
  specs.forEach((s, i) => {
    s.position.toArray(pos, i * 3)
    c.set(s.color)
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
    size[i] = s.size
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const colorAttr = new THREE.BufferAttribute(col, 3)
  colorAttr.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('haloColor', colorAttr)
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1))
  const points = new THREE.Points(geo, material)
  points.renderOrder = 2
  points.name = 'halos'
  return {
    points,
    setColor(i, r, g, b) {
      col[i * 3] = r
      col[i * 3 + 1] = g
      col[i * 3 + 2] = b
    },
    commit() {
      colorAttr.needsUpdate = true
    },
  }
}

/** Radial white-to-transparent canvas texture. */
export function radialTexture(size = 128, falloff: readonly [number, number, number] = [0.9, 0.35, 0]): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const h = size / 2
  const grad = g.createRadialGradient(h, h, 0, h, h, h)
  grad.addColorStop(0, `rgba(255,255,255,${falloff[0]})`)
  grad.addColorStop(0.45, `rgba(255,255,255,${falloff[1]})`)
  grad.addColorStop(1, `rgba(255,255,255,${falloff[2]})`)
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export interface PoolSpec {
  x: number
  z: number
  /** Diameter in world units. */
  size: number
  color: THREE.ColorRepresentation
}

/** Warm light pools on the ground (additive decals), one draw call. */
export function createLightPools(specs: readonly PoolSpec[]): THREE.InstancedMesh {
  const geo = new THREE.PlaneGeometry(1, 1)
  geo.rotateX(-Math.PI / 2)
  const mat = new THREE.MeshBasicMaterial({
    map: radialTexture(128, [0.75, 0.28, 0]),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  const mesh = new THREE.InstancedMesh(geo, mat, specs.length)
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  specs.forEach((s, i) => {
    m.makeScale(s.size, 1, s.size).setPosition(s.x, 0.03, s.z)
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, c.set(s.color))
  })
  mesh.renderOrder = 1
  mesh.name = 'light-pools'
  return mesh
}

export interface ContactShadows {
  mesh: THREE.InstancedMesh
  /** Places blob `i`; `size` 0 hides it. */
  set(i: number, x: number, y: number, z: number, size: number): void
  commit(): void
}

/** Soft dark blobs that ground figures and die where the shadow map is too coarse. */
export function createContactShadows(count: number): ContactShadows {
  const geo = new THREE.PlaneGeometry(1, 1)
  geo.rotateX(-Math.PI / 2)
  const mat = new THREE.MeshBasicMaterial({
    map: radialTexture(64, [0.85, 0.45, 0]),
    color: 0x101a3c,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  })
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.name = 'contact-shadows'
  const m = new THREE.Matrix4()
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, m.makeScale(0, 0, 0))
  return {
    mesh,
    set(i, x, y, z, size) {
      mesh.setMatrixAt(i, m.makeScale(size, 1, size).setPosition(x, y, z))
    },
    commit() {
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

/** Large, faint warm halo in the air around the tree; grows with the lit garlands. `near` 0..1 shrinks it for a close camera, where it would cover the screen. */
export function createTreeAura(): { sprite: THREE.Sprite; setLevel(level: number, near?: number): void } {
  const mat = new THREE.SpriteMaterial({
    map: radialTexture(128, [0.8, 0.22, 0]),
    color: 0xff9a3c,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    fog: false,
  })
  const sprite = new THREE.Sprite(mat)
  sprite.renderOrder = 2
  sprite.name = 'tree-aura'
  return {
    sprite,
    setLevel(level, near = 0) {
      sprite.scale.setScalar((6 + 3 * level) * (1 - 0.4 * near))
      mat.opacity = 0.05 + 0.2 * level
    },
  }
}
