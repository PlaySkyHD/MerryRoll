// Visual review of the 3D board without a server (mock data, dev/board.html).
//   npx vite --port 5311 --strictPort &
//   node scripts/boardshots.mjs http://localhost:5311 <outDir> [shot ...]
// Prints draw calls / triangles per shot. Close-ups override the camera via window.__boardDebug (?debug).
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const [base = 'http://localhost:5311', out = 'screenshots', ...only] = process.argv.slice(2)
mkdirSync(out, { recursive: true })

/** cam = [position, target]; without it the regular game framing is used. */
const SHOTS = {
  overview: { q: 'lights=2' },
  finale: { q: 'lights=5&gather=6' },
  figures: { q: 'lights=2&spread', cam: [[0, 4.2, 11.5], [0, 0.6, 4.2]] },
  crowd: { q: 'lights=2&gather=0', cam: [[0, 2.6, 8.6], [0, 0.6, 4.4]] },
  santa: { q: 'spread', cam: 0 },
  elf: { q: 'spread', cam: 1 },
  reindeer: { q: 'spread', cam: 2 },
  snowman: { q: 'spread', cam: 3 },
  gingerbread: { q: 'spread', cam: 4 },
  tree: { q: 'lights=3', cam: [[0, 4.4, 9], [0, 1.4, 0.2]] },
  village: { q: 'lights=2', cam: [[0, 4.5, 6], [0, 1.2, -6]] },
  church: { q: 'lights=2', cam: [[-2, 4.5, 3], [-8, 1.8, -6]] },
  tiles: { q: 'lights=2', cam: [[4, 4, 9], [4.5, 0, 3]] },
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
for (const [name, shot] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue
  const page = await browser.newPage({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => console.log(`[${name}] ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && console.log(`[${name}] ${m.text()}`))
  await page.goto(`${base}/dev/board.html?debug&reduced&${shot.q}`)
  await page.waitForFunction(() => window.__board && window.__boardDebug, null, { timeout: 60000 })
  if (shot.cam !== undefined) {
    await page.evaluate((cam) => {
      const { camera, figure } = window.__boardDebug
      camera.clearViewOffset()
      if (typeof cam === 'number') {
        const p = figure(cam).position
        camera.position.set(p.x, p.y + 2.4, p.z + 3.9)
        camera.lookAt(p.x, p.y + 0.72, p.z)
      } else {
        camera.position.set(...cam[0])
        camera.lookAt(...cam[1])
      }
      camera.updateProjectionMatrix()
    }, shot.cam)
  }
  await page.waitForTimeout(3500)
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 90000 })
  const info = await page.evaluate(() => window.__boardInfo)
  console.log(name, JSON.stringify(info))
  await page.close()
}
await browser.close()
