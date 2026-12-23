/**
 * Watches the 3D board during a long run (EVENING_3D=1): which GPU draws it, live WebGL objects, heap,
 * frame times, lost contexts, the ceremony and how long the board was busy. Test side only.
 */
import type { Page } from '@playwright/test'

export interface ProbeLog {
  gl: Record<string, number>
  lost: number
  /** Ceremonies: performance.now() at start and end (0 = still running). */
  finales: { start: number; end: number }[]
  longestBusyMs: number
}
export interface Sample {
  at: string
  heapMb: number
  nodes: number
  gl: Record<string, number>
  frameMs: { median: number; p95: number; max: number }
}

export async function installProbe(page: Page) {
  await page.addInitScript(() => {
    // Trouble before a reload still counts afterwards.
    const before = JSON.parse(sessionStorage.getItem('probe') ?? '{}') as Partial<ProbeLog>
    const log: ProbeLog = { gl: {}, lost: before.lost ?? 0, finales: [], longestBusyMs: before.longestBusyMs ?? 0 }
    addEventListener('pagehide', () => sessionStorage.setItem('probe', JSON.stringify({ lost: log.lost, longestBusyMs: log.longestBusyMs })))
    ;(window as unknown as { __probe: ProbeLog }).__probe = log
    const proto = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>
    for (const kind of ['Buffer', 'Texture', 'Program', 'Framebuffer', 'Renderbuffer', 'VertexArray']) {
      const alive = new WeakSet<object>() // weak: the probe itself must not keep anything
      const create = proto[`create${kind}`]!
      const remove = proto[`delete${kind}`]!
      log.gl[kind] = 0
      proto[`create${kind}`] = function (...a) {
        const o = create.apply(this, a) as object | null
        if (o) {
          alive.add(o)
          log.gl[kind]!++
        }
        return o
      }
      proto[`delete${kind}`] = function (...a) {
        if (a[0] && alive.delete(a[0] as object)) log.gl[kind]!--
        return remove.apply(this, a)
      }
    }
    addEventListener('webglcontextlost', () => log.lost++, true)
    let busySince = 0
    const look = () => {
      const board = document.querySelector('.board-page')
      const now = performance.now()
      const busy = board?.getAttribute('data-busy') === 'true'
      if (busy) busySince ||= now
      else if (busySince) {
        log.longestBusyMs = Math.max(log.longestBusyMs, now - busySince)
        busySince = 0
      }
      const last = log.finales.at(-1)
      const running = !!last && last.end === 0
      if (board?.hasAttribute('data-finale')) {
        if (!running) log.finales.push({ start: now, end: 0 })
      } else if (running) last.end = now
    }
    new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-busy', 'data-finale'] })
  })
}

export const readProbe = (page: Page) => page.evaluate(() => (window as unknown as { __probe: ProbeLog }).__probe)

/** Unmasked renderer of a fresh context in the same browser, e.g. „ANGLE (NVIDIA, …)“. */
export const rendererName = (page: Page) =>
  page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    const name = gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'none'
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return name
  })

/** Heap after a garbage collection and the frame times of the next three seconds. */
export async function takeSample(page: Page, at: string): Promise<Sample> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  const metric = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0
  await cdp.detach()
  const frameMs = await page.evaluate(
    () =>
      new Promise<Sample['frameMs']>((resolve) => {
        const gaps: number[] = []
        const begin = performance.now()
        let last = 0
        const tick = (now: number) => {
          if (last) gaps.push(now - last)
          last = now
          if (now - begin < 3000) return void requestAnimationFrame(tick)
          gaps.sort((a, b) => a - b)
          const q = (p: number) => Math.round((gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))] ?? 0) * 10) / 10
          resolve({ median: q(0.5), p95: q(0.95), max: q(1) })
        }
        requestAnimationFrame(tick)
      }),
  )
  return { at, heapMb: Math.round(metric('JSHeapUsedSize') / 1e5) / 10, nodes: metric('Nodes'), gl: { ...(await readProbe(page)).gl }, frameMs }
}
