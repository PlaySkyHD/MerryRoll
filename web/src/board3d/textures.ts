import * as THREE from 'three'

/** Painted color maps use sRGB and Three's default trilinear mipmaps. */
export function paintTexture(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

/** Seamless moonlit drifts with fine grain and occasional bright ice crystals. */
export function powderTexture() {
  const size = 256
  const map = paintTexture(size, size, (g) => {
    const pixels = g.createImageData(size, size)
    let seed = 27
    const random = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let y = 0; y < size; y++) {
      const v = y * Math.PI * 2 / size
      for (let x = 0; x < size; x++) {
        const u = x * Math.PI * 2 / size
        const drift = 5 * Math.sin(2 * v + Math.sin(u)) + 3 * Math.cos(3 * u - 4 * v)
        const light = 232 + drift + (random() - 0.5) * 18
        const i = (y * size + x) * 4
        pixels.data[i] = light
        pixels.data[i + 1] = light + 2
        pixels.data[i + 2] = light + 5
        pixels.data[i + 3] = 255
      }
    }
    g.putImageData(pixels, 0, 0)
    g.fillStyle = '#fff'
    for (let i = 0; i < 180; i++) {
      g.fillRect(random() * size, random() * size, 1.5, 1.5)
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 2
  return map
}

export function windowTexture() {
  return paintTexture(64, 32, (g) => {
    const light = g.createRadialGradient(16, 20, 2, 16, 20, 22)
    light.addColorStop(0, '#fff8c6')
    light.addColorStop(0.65, '#ffbe57')
    light.addColorStop(1, '#e47829')
    g.fillStyle = light
    g.fillRect(0, 0, 32, 32)
    g.fillStyle = '#91411d'
    g.fillRect(15, 0, 2, 32)
    g.fillRect(0, 13, 32, 2)
    g.strokeStyle = '#73351c'
    g.lineWidth = 3
    g.strokeRect(0, 0, 32, 32)

    // The clock shares the window draw call and occupies the right half of the atlas.
    g.fillStyle = '#ffc66a'
    g.fillRect(32, 0, 32, 32)
    g.lineWidth = 2
    g.beginPath()
    g.arc(48, 16, 14, 0, Math.PI * 2)
    g.stroke()
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(41, 12)
    g.lineTo(48, 16)
    g.lineTo(57, 10)
    g.stroke()
  })
}

/** Tile sides: honey-coloured wood with grain, a carved band with gold inlay and a dark foot. */
export function tileEdgeTexture() {
  const [W, H] = [512, 128]
  const map = paintTexture(W, H, (g) => {
    const glaze = g.createLinearGradient(0, 0, 0, H)
    glaze.addColorStop(0, '#f0c48e')
    glaze.addColorStop(0.3, '#cb8754')
    glaze.addColorStop(0.72, '#a86240')
    glaze.addColorStop(0.9, '#7a4029')
    glaze.addColorStop(1, '#3b1e1a')
    g.fillStyle = glaze
    g.fillRect(0, 0, W, H)
    // Grain with whole periods, so the plank repeats without a seam.
    for (let i = 0; i < 34; i++) {
      const y = 2 + i * 3.9
      g.strokeStyle = i % 3 === 0 ? 'rgba(74, 28, 14, 0.38)' : i % 3 === 1 ? 'rgba(255, 220, 160, 0.2)' : 'rgba(96, 40, 20, 0.2)'
      g.lineWidth = 0.8 + (i % 4) * 0.45
      g.beginPath()
      for (let x = 0; x <= W; x += 8) {
        const u = (x / W) * Math.PI * 2
        g.lineTo(x, y + 2.6 * Math.sin(u + i * 0.35) + 1.7 * Math.sin(3 * u + i * 0.21) * Math.sin(i * 0.5))
      }
      g.stroke()
    }
    for (const [x, y] of [[96, 100], [330, 92], [452, 106]] as const) {
      for (let r = 5; r > 0; r--) {
        g.strokeStyle = `rgba(70, 28, 14, ${0.55 - r * 0.08})`
        g.lineWidth = 1.2
        g.beginPath()
        g.ellipse(x, y, r * 3.4, r * 1.3, 0, 0, Math.PI * 2)
        g.stroke()
      }
    }
    g.fillStyle = '#6d3216'
    g.fillRect(0, 38, W, 30)
    g.fillStyle = 'rgba(255, 214, 150, 0.45)'
    g.fillRect(0, 68, W, 1.5)
    g.fillStyle = '#ffd56e'
    g.fillRect(0, 40, W, 5.5)
    g.fillRect(0, 60.5, W, 5.5)
    // One lozenge and one bead per twelfth.
    for (let i = 0; i < 12; i++) {
      const x = (i + 0.5) * (W / 12)
      g.beginPath()
      g.moveTo(x - 12, 53)
      g.lineTo(x, 46)
      g.lineTo(x + 12, 53)
      g.lineTo(x, 60)
      g.fill()
      g.beginPath()
      g.arc(i * (W / 12) + (i === 0 ? W : 0), 53, 3.2, 0, Math.PI * 2)
      g.arc(i * (W / 12), 53, 3.2, 0, Math.PI * 2)
      g.fill()
    }
  })
  map.wrapS = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

export function woodTexture() {
  return paintTexture(128, 64, (g) => {
    for (let i = 0; i < 4; i++) {
      const y = i * 16
      const plank = g.createLinearGradient(0, y, 0, y + 16)
      plank.addColorStop(0, '#ffcb82')
      plank.addColorStop(0.13, '#ca7b42')
      plank.addColorStop(0.88, '#ac562c')
      plank.addColorStop(1, '#4b2011')
      g.fillStyle = plank
      g.fillRect(0, y, 128, 16)
      g.strokeStyle = 'rgba(86, 35, 18, 0.26)'
      for (let j = 0; j < 4; j++) {
        const h = y + 3 + j * 3
        g.beginPath()
        g.moveTo(0, h)
        g.bezierCurveTo(45, h + 5 * Math.sin(i + j), 76, h - 4, 128, h + 1)
        g.stroke()
      }
    }
  })
}

/** One backlit pane per side of the lantern, with narrow dark corner bars. */
export function lanternTexture() {
  return paintTexture(32, 32, (g) => {
    const glass = g.createRadialGradient(16, 18, 3, 16, 18, 22)
    glass.addColorStop(0, '#fffde2')
    glass.addColorStop(0.6, '#ffdc85')
    glass.addColorStop(1, '#e78a32')
    g.fillStyle = '#412622'
    g.fillRect(0, 0, 32, 32)
    g.fillStyle = glass
    g.fillRect(2, 0, 28, 32)
  })
}
