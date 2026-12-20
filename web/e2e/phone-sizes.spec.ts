/**
 * Layout check on the family's actual phone sizes (iPhone SE is the smallest).
 * Four phones on different viewports in one game: no horizontal overflow, primary buttons
 * fully visible/reachable, all names selectable in "Wer würde eher?".
 */
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { HostDriver } from './phoneHost'
import type { CreatedSession } from '../src/net/api'

mkdirSync('screenshots', { recursive: true })

const DEVICES = [
  { seat: 0, name: 'se', width: 375, height: 667 },
  { seat: 1, name: 'se1-worstcase', width: 320, height: 568 },
  { seat: 2, name: '15pro', width: 393, height: 852 },
  { seat: 3, name: '16promax', width: 440, height: 956 },
]

async function assertFits(page: Page, label: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `${label}: horizontal overflow`).toBeLessThanOrEqual(0)
  const buttons = page.locator('button:visible')
  for (let i = 0; i < (await buttons.count()); i++) {
    const box = await buttons.nth(i).boundingBox()
    if (!box) continue
    const vw = page.viewportSize()!.width
    expect(box.x, `${label}: button ${i} left`).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, `${label}: button ${i} right`).toBeLessThanOrEqual(vw + 0.5)
    expect(box.height, `${label}: button ${i} height`).toBeGreaterThanOrEqual(44)
  }
}

test.setTimeout(360_000)
test('phone layout on the family devices', async ({ browser, request, baseURL }) => {
  const created = (await (await request.post('/api/sessions', { data: { replaceExisting: true } })).json()) as CreatedSession
  const host = await HostDriver.attach(baseURL!, created.sessionId, created.hostToken)
  await host.send({
    type: 'ConfigurePlayers',
    players: [
      { name: 'Papa', figure: 'santa', giftCount: 5 },
      { name: 'Mama', figure: 'elf', giftCount: 6 },
      { name: 'Nic', figure: 'reindeer', giftCount: 5 },
      { name: 'Bruder', figure: 'snowman', giftCount: 6 },
      { name: 'Schwester', figure: 'gingerbread', giftCount: 5 },
    ],
    missionsEnabled: true,
  })

  const phones: { page: Page; name: string }[] = []
  for (const d of DEVICES) {
    const ctx = await browser.newContext({ baseURL, viewport: { width: d.width, height: d.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE' })
    const page = await ctx.newPage()
    await page.goto(`/play?code=${created.joinCode}`)
    await assertFits(page, `${d.name} seats`)
    await page.screenshot({ path: `screenshots/size-${d.name}-seats.png` })
    await page.getByTestId(`seat-${d.seat}`).click()
    await expect(page.getByTestId('conn-dot')).toHaveClass(/online/)
    phones.push({ page, name: d.name })
  }

  await host.send({ type: 'StartGame' })
  for (const p of phones) {
    await assertFits(p.page, `${p.name} waiting`)
    await p.page.screenshot({ path: `screenshots/size-${p.name}-waiting.png` })
  }

  await host.playRoundToMinigame()
  await host.send({ type: 'OpenMinigameInput', taskId: 'mg1' })
  for (const p of phones) {
    const input = p.page.getByRole('textbox').or(p.page.locator('input')).first()
    await expect(input).toBeVisible()
    await assertFits(p.page, `${p.name} estimate`)
    await p.page.screenshot({ path: `screenshots/size-${p.name}-estimate.png`, fullPage: true })
    await input.fill('1440')
    const submit = p.page.getByRole('button', { name: 'Abgeben' })
    await submit.scrollIntoViewIfNeeded()
    await expect(submit).toBeInViewport()
    await submit.click()
    await expect(p.page.getByText(/Abgegeben/)).toBeVisible()
  }
  await host.send({ type: 'CloseInput', taskId: 'mg1' })
  await host.send({ type: 'ConfirmMinigame', taskId: 'mg1' })

  await host.playRoundToMinigame()
  await host.send({ type: 'OpenMinigameInput', taskId: 'mg2' })
  for (const p of phones) {
    await assertFits(p.page, `${p.name} would-rather`)
    await p.page.screenshot({ path: `screenshots/size-${p.name}-wouldrather.png`, fullPage: true })
    const schwester = p.page.getByRole('radio', { name: /Schwester/ })
    await schwester.scrollIntoViewIfNeeded()
    await expect(schwester).toBeInViewport()
    await schwester.click()
    const submit = p.page.getByRole('button', { name: 'Abgeben' })
    await submit.scrollIntoViewIfNeeded()
    await submit.click()
    await expect(p.page.getByText(/Abgegeben/)).toBeVisible()
  }
  await host.stop()
})
