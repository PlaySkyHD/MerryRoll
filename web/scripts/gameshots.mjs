// Visual review of the skill games on /ueben without a server.
//   npx vite --port 5311 --strictPort &
//   node scripts/gameshots.mjs http://localhost:5311 <outDir> [game ...]
// Shoots each game idle, while aiming and after a swipe, on an iPhone SE and an iPad.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const [base = 'http://localhost:5311', out = 'screenshots', ...only] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const GAMES = ['targetThrow', 'cookieFlick', 'baublePong', 'sledGolf']
const SIZES = { se: { width: 375, height: 667 }, ipad: { width: 1366, height: 1024 } }

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium' })
for (const [size, viewport] of Object.entries(SIZES)) {
  for (const id of GAMES) {
    if (only.length && !only.includes(id)) continue
    const page = await browser.newPage({ viewport, deviceScaleFactor: size === 'se' ? 2 : 1, hasTouch: true })
    page.on('pageerror', (e) => console.log(`[${id}] ${e.message}`))
    await page.addInitScript(() => {
      Math.random = () => 0.42 // same course every time
      Element.prototype.setPointerCapture = () => {} // synthetic pointers cannot be captured
    })
    await page.goto(`${base}/ueben`)
    await page.getByTestId(`practice-${id}`).click()
    await page.waitForTimeout(1500)
    const shot = (name) => page.screenshot({ path: `${out}/${id}-${size}-${name}.png` })
    await shot('idle')
    // One swipe inside the page, 15 ms per step (Playwright's own moves are too slow on the Pi).
    // Sled golf pulls back (down), the others flick up.
    const swipe = (release) =>
      page.evaluate(({ id, release }) => {
        const el = document.querySelector('[data-testid="practice-play"]')
        const r = el.getBoundingClientRect()
        const golf = id === 'sledGolf'
        const x = r.left + r.width / 2
        const y = r.top + r.height * (golf ? 0.8 : 0.84)
        const target = document.elementFromPoint(x, y)
        const fire = (type, py) =>
          target.dispatchEvent(new PointerEvent(type, { clientX: x + (py - y) * 0.04, clientY: py, pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true }))
        fire('pointerdown', y)
        const dy = r.height * (golf ? 0.12 : -0.34)
        for (let k = 1; k <= 10; k++) {
          const until = performance.now() + 15
          while (performance.now() < until);
          fire('pointermove', y + (dy * k) / 10)
        }
        if (release) fire('pointerup', y + dy)
        else window.__release = () => fire('pointerup', y + dy)
      }, { id, release })
    await swipe(id !== 'sledGolf')
    if (id === 'sledGolf') {
      await page.waitForTimeout(200)
      await shot('aim')
      await page.evaluate(() => window.__release())
    }
    for (const [i, ms] of [250, 400, 500, 1200].entries()) {
      await page.waitForTimeout(ms)
      await shot(`play${i + 1}`)
    }
    await page.close()
  }
}
await browser.close()
