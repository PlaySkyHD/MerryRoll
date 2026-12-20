/** Decides whether the board renders in 3D (three.js) or as the 2D SVG fallback. */

export type BoardRenderer = '3d' | '2d'

interface CanvasLike {
  getContext(id: string, options?: unknown): unknown
}

/**
 * True if a WebGL context can be created. `createCanvas` is injectable for tests;
 * by default a detached DOM canvas is used. Any exception counts as "no WebGL".
 */
export function detectWebGL(createCanvas: () => CanvasLike | null = defaultCanvas): boolean {
  try {
    const canvas = createCanvas()
    if (!canvas) return false
    const ctx = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    return ctx != null
  } catch {
    return false
  }
}

function defaultCanvas(): CanvasLike | null {
  if (typeof document === 'undefined') return null
  return document.createElement('canvas')
}

/** `?fallback=1` (or `?board=2d`) forces the 2D board, e.g. for testing. */
export function isFallbackForced(search: string): boolean {
  const params = new URLSearchParams(search)
  const f = params.get('fallback')
  return (f !== null && f !== '0' && f !== 'false') || params.get('board') === '2d'
}

export interface RendererInputs {
  webglAvailable: boolean
  contextLost: boolean
  forced: boolean
}

export function chooseRenderer({ webglAvailable, contextLost, forced }: RendererInputs): BoardRenderer {
  return webglAvailable && !contextLost && !forced ? '3d' : '2d'
}
