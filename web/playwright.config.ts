import { defineConfig, devices } from '@playwright/test'

// Runs against the real server serving the production build (same origin as on the Pi).
// Default viewport = the family's iPad Pro 12.9" (4th gen) in landscape.
// Uses the system Chromium on the Raspberry Pi (Playwright's bundled browsers are not available for ARM64 Debian).
const port = Number(process.env.E2E_PORT ?? 5180)
const dataDir = process.env.E2E_DATA_DIR ?? `${process.env.TMPDIR ?? '/tmp'}/merryroll-e2e-${Date.now()}`
const executablePath = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium'

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    launchOptions: { executablePath, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'ipad', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true } },
  ],
  webServer: {
    command: `npm run build && cd .. && dotnet run --project src/MerryRoll.Server --urls http://127.0.0.1:${port}`,
    url: `http://127.0.0.1:${port}/health`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: { MERRYROLL_WEB_DIR: `${process.cwd()}/dist`, MERRYROLL_DATA_DIR: dataDir },
  },
})
