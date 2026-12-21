/**
 * Layout check on the family's actual phone sizes (iPhone SE is the smallest).
 * Five phones on different viewports in one game: no horizontal overflow, primary buttons
 * fully visible/reachable, all names selectable in "Wer würde eher?". Duel screens (tip,
 * snowball pick, reaction wait/GO/result) are checked on 375×667, 320×568 and 393×852.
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
  { seat: 4, name: '16e', width: 390, height: 844 },
]

/** Sizes the duel screens are checked on: SE, first-gen SE (worst case), 15 Pro. */
const DUEL_SIZES = [
  { name: 'se', width: 375, height: 667 },
  { name: 'se1-worstcase', width: 320, height: 568 },
  { name: '15pro', width: 393, height: 852 },
] as const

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

  const phones: { page: Page; name: string; seat: number }[] = []
  for (const d of DEVICES) {
    const ctx = await browser.newContext({ baseURL, viewport: { width: d.width, height: d.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE' })
    const page = await ctx.newPage()
    await page.goto(`/play?code=${created.joinCode}`)
    await assertFits(page, `${d.name} seats`)
    await page.screenshot({ path: `screenshots/size-${d.name}-seats.png` })
    await page.getByTestId(`seat-${d.seat}`).click()
    await expect(page.getByTestId('conn-dot')).toHaveClass(/online/)
    phones.push({ page, name: d.name, seat: d.seat })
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

  const pageOf = (seat: number) => phones.find((p) => p.seat === seat)!.page
  const restore = async () => {
    for (const d of DEVICES) await pageOf(d.seat).setViewportSize({ width: d.width, height: d.height })
  }

  // mg2 snowball duel: tip screen on the three spectators, pick screen on a duelist – each size.
  const snow = await host.playRoundToMinigame()
  expect(snow.minigame?.format).toBe('SnowballDuel')
  const [a, b] = snow.minigame!.duel!.seats as [number, number]
  const spectators = [0, 1, 2, 3, 4].filter((x) => x !== a && x !== b)
  for (const [i, size] of DUEL_SIZES.entries()) {
    const page = pageOf(spectators[i]!)
    await page.setViewportSize({ width: size.width, height: size.height })
    await expect(page.getByTestId('duel-title')).toHaveText('Wer gewinnt das Duell?')
    await assertFits(page, `${size.name} duel tip`)
    for (const seat of [a, b]) await expect(page.getByTestId(`duel-tip-${seat}`)).toBeInViewport()
    await page.screenshot({ path: `screenshots/size-${size.name}-duel-tip.png` })
  }
  await host.send({ type: 'OpenMinigameInput', taskId: 'mg2' })
  await host.send({ type: 'StartDuelRound', taskId: 'mg2' })
  const pa = pageOf(a)
  for (const size of DUEL_SIZES) {
    await pa.setViewportSize({ width: size.width, height: size.height })
    await expect(pa.getByTestId('snowball-pick')).toBeVisible()
    await pa.getByTestId('snowball-peek-Right').click()
    await pa.getByTestId('snowball-throw-Right').click()
    await assertFits(pa, `${size.name} snowball pick`)
    await pa.screenshot({ path: `screenshots/size-${size.name}-snowball-pick.png`, fullPage: true })
    for (const id of ['peek-Left', 'peek-Top', 'peek-Right', 'throw-Left', 'throw-Top', 'throw-Right', 'submit']) {
      const el = pa.getByTestId(`snowball-${id}`)
      await el.scrollIntoViewIfNeeded()
      await expect(el, `${size.name} ${id}`).toBeInViewport({ ratio: 0.95 })
    }
  }
  await pa.getByTestId('snowball-submit').click()
  await expect(pa.getByTestId('snowball-waiting')).toBeVisible()
  await assertFits(pa, '15pro snowball waiting')
  await host.skipMinigame()
  await restore()
  await host.finishGifts()

  // mg3 "Wer würde eher?" on every phone.
  await host.playRoundToMinigame()
  await host.send({ type: 'OpenMinigameInput', taskId: 'mg3' })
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
  await host.send({ type: 'CloseInput', taskId: 'mg3' })
  await host.send({ type: 'ConfirmMinigame', taskId: 'mg3' })

  // mg4 is the Schneeball-Zielwurf (its layout: e2e/skill.spec.ts); swapped for the reaction duel
  // („Anderes Duell“) to keep checking its full-screen wait/GO/result. Round 1 on SE (and 320 px), round 2 on 15 Pro.
  expect((await host.playRoundToMinigame()).minigame?.format).toBe('TargetThrow')
  await host.send({ type: 'SwapDuel', taskId: 'mg4', kind: 'ReactionDuel' })
  const react = host.view
  expect(react.minigame?.format).toBe('ReactionDuel')
  const [ra, rb] = react.minigame!.duel!.seats.map(pageOf) as [Page, Page]
  await host.send({ type: 'OpenMinigameInput', taskId: 'mg4' })
  await rb.setViewportSize({ width: DUEL_SIZES[1].width, height: DUEL_SIZES[1].height })
  for (const size of [DUEL_SIZES[0], DUEL_SIZES[2]]) {
    await ra.setViewportSize({ width: size.width, height: size.height })
    if (host.view.phase !== 'GroupInput') break
    await host.send({ type: 'StartDuelRound', taskId: 'mg4' })
    const round = host.view.minigame!.duel!.round
    await expect(ra.getByTestId('reaction-wait')).toBeVisible()
    await ra.screenshot({ path: `screenshots/size-${size.name}-reaction-wait.png` })
    for (const [page, label] of [[ra, size.name], [rb, DUEL_SIZES[1].name]] as const) {
      await assertFits(page, `${label} reaction pad`)
      const box = (await page.getByTestId('reaction-pad').boundingBox())!
      const vp = page.viewportSize()!
      expect(box.width, `${label} pad width`).toBeCloseTo(vp.width, 0)
      expect(box.height, `${label} pad height`).toBeCloseTo(vp.height, 0)
    }
    await expect(ra.getByTestId('reaction-go')).toBeVisible({ timeout: 8000 })
    await ra.screenshot({ path: `screenshots/size-${size.name}-reaction-go.png` })
    await expect(rb.getByTestId('reaction-go')).toBeVisible({ timeout: 8000 })
    if (size === DUEL_SIZES[0]) await rb.screenshot({ path: `screenshots/size-${DUEL_SIZES[1].name}-reaction-go.png` })
    await ra.getByTestId('reaction-pad').tap()
    await expect(ra.getByTestId('reaction-time')).toBeVisible()
    await ra.screenshot({ path: `screenshots/size-${size.name}-reaction-sent.png` })
    await rb.getByTestId('reaction-pad').tap()
    await host.waitFor((v) => v.minigame?.duel?.rounds.some((r) => r.round === round) ?? false)
    const result = ra.getByTestId('duel-round-result').or(ra.getByTestId('duel-reveal'))
    await expect(result.first()).toBeVisible()
    await assertFits(ra, `${size.name} reaction result`)
    await ra.screenshot({ path: `screenshots/size-${size.name}-reaction-result.png`, fullPage: true })
  }
  await host.stop()
})
