// Takes screenshots of /board for visual review.
// Usage: npm run build && npx vite preview --port 4173 &  node scripts/screenshots.mjs [baseUrl] [outDir]
// ONLY=static|interaction|checks limits the run. Clicks use dispatchEvent because software
// WebGL (SwiftShader) renders so slowly that Playwright's stability checks time out.
// Uses the system Chromium (CHROMIUM_PATH, default /usr/bin/chromium) via playwright-core.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const base = process.argv[2] ?? 'http://localhost:4173'
const out = process.argv[3] ?? 'screenshots'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

const sizes = [
  [1024, 768],
  [1180, 820],
]
const variants = [
  { name: 'board', query: '' },
  { name: 'board-2d', query: '?fallback=1' },
]

const only = process.env.ONLY // 'static' | 'interaction' | 'checks' | undefined (all)
const run = (part) => only === undefined || only === part

for (const [width, height] of run('static') ? sizes : []) {
  for (const v of variants) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') console.log(`[${v.name} ${width}] ${m.type()}: ${m.text()}`)
    })
    await page.goto(`${base}/board${v.query}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(v.query ? 300 : 2500)
    const file = `${out}/${v.name}-${width}x${height}.png`
    await page.screenshot({ path: file })
    console.log('wrote', file)
    await page.close()
  }
}

// Interaction check: roll, crowd all figures on one field, light garlands.
if (run('interaction')) {
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1 })
  page.setDefaultTimeout(15000)
  await page.goto(`${base}/board?debug`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2000)
  console.log('interaction: open debug panel')
  await page.getByRole('button', { name: 'Debug', exact: true }).dispatchEvent('click')
  await page.getByRole('button', { name: 'Würfeln 4' }).dispatchEvent('click')
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${out}/roll-midway-1180x820.png` })
  await page.waitForTimeout(3500)
  await page.screenshot({ path: `${out}/roll-done-1180x820.png` })
  await page.getByRole('button', { name: 'Alle auf ein Feld' }).dispatchEvent('click')
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: /Licht \+1/ }).dispatchEvent('click')
  await page.getByRole('button', { name: 'Animation überspringen' }).dispatchEvent('click')
  await page.getByRole('button', { name: 'Debug', exact: true }).dispatchEvent('click')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/crowded-lights-1180x820.png` })
  await page.close()
}

// Behaviour checks: reduced motion, context loss → 2D fallback, /play without three.js.
if (run('checks')) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 })
  page.setDefaultTimeout(15000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${base}/board?debug`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Debug', exact: true }).dispatchEvent('click')
  await page.getByRole('button', { name: 'Würfeln 5' }).dispatchEvent('click')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${out}/reduced-motion-after-roll-1024x768.png` })
  const lost = await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl')
    const ext = gl?.getExtension('WEBGL_lose_context')
    ext?.loseContext()
    return Boolean(ext)
  })
  await page.waitForTimeout(800)
  const has2d = (await page.locator('.board2d').count()) === 1
  const hasCanvas = (await page.locator('canvas').count()) > 0
  console.log(`context loss triggered: ${lost}; 2D fallback shown: ${has2d}; canvas still present: ${hasCanvas}`)
  await page.screenshot({ path: `${out}/after-context-loss-1024x768.png` })
  await page.close()

  const play = await browser.newPage()
  const scripts = []
  play.on('request', (r) => r.resourceType() === 'script' && scripts.push(new URL(r.url()).pathname))
  await play.goto(`${base}/play`, { waitUntil: 'networkidle' })
  console.log(`/play scripts: ${scripts.join(', ')}`)
  console.log(`/play loads three/board3d chunk: ${scripts.some((s) => /board3d|three/i.test(s))}`)
  await play.close()
}

await browser.close()
