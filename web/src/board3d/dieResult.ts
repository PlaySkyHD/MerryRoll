import * as THREE from 'three'

const SIZE = 128

/** Big golden number that pops up over the die once it lies still. */
export interface DieResult {
  sprite: THREE.Sprite
  /** `pop` 0..1 grows it in (with a little overshoot by the caller), `fade` 1 = visible. */
  show(value: number, pop: number, fade: number): void
  hide(): void
}

export function createDieResult(): DieResult {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const g = canvas.getContext('2d')!
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  // Drawn over the scene: neither tree nor hats may hide the number.
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, fog: false, toneMapped: false }))
  sprite.renderOrder = 10
  sprite.visible = false
  let drawn = 0

  function draw(value: number) {
    g.clearRect(0, 0, SIZE, SIZE)
    g.font = `800 ${SIZE * 0.78}px Georgia, 'Times New Roman', serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = SIZE * 0.13
    g.strokeStyle = '#14213d'
    g.strokeText(String(value), SIZE / 2, SIZE * 0.54)
    const gold = g.createLinearGradient(0, SIZE * 0.2, 0, SIZE * 0.85)
    gold.addColorStop(0, '#fff3c4')
    gold.addColorStop(1, '#f0b32c')
    g.fillStyle = gold
    g.fillText(String(value), SIZE / 2, SIZE * 0.54)
    map.needsUpdate = true
    drawn = value
  }

  return {
    sprite,
    show(value, pop, fade) {
      if (drawn !== value) draw(value)
      sprite.visible = pop > 0 && fade > 0
      sprite.scale.setScalar(Math.max(0.001, 1.25 * pop))
      sprite.material.opacity = fade
    },
    hide() {
      sprite.visible = false
    },
  }
}
