/**
 * Skill duels (openspec/changes/add-skill-duels): the Schneeball-Zielwurf of the Proberunde with two
 * phones (375×667, iPhone SE) and a spectator phone, while the iPad shows the live score (TU-18, CO-08).
 * The iPad hand-over and the host's manual points are covered in table.spec.ts / evening.spec.ts.
 * Screenshots for review go to /tmp/merryroll-skill (SKILL_SHOTS).
 */
import { mkdirSync } from 'node:fs'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { flick, playSkillGame } from './duelDriver'
import { HostDriver } from './phoneHost'
import type { CreatedSession } from '../src/net/api'

const SHOTS = process.env.SKILL_SHOTS ?? '/tmp/merryroll-skill'
mkdirSync(SHOTS, { recursive: true })

async function phone(browser: Browser, baseURL: string, width: number, height: number): Promise<Page> {
  const context = await browser.newContext({ baseURL, viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE' })
  return context.newPage()
}

async function join(page: Page, code: string, seat: number) {
  await page.goto(`/play?code=${code}`)
  await page.getByTestId(`seat-${seat}`).click()
  await expect(page.getByTestId('conn-dot')).toHaveClass(/online/)
}

const board = (page: Page) => page.locator('.board-page')

test.describe('skill duels', () => {
  test('Schneeball-Zielwurf with two phones and the live score on the iPad', async ({ page, browser, request, baseURL }) => {
    test.setTimeout(300_000)
    const created = (await (await request.post('/api/sessions/trial')).json()) as CreatedSession
    // The iPad page uses the same host credentials the start page would store.
    await page.addInitScript((c) => {
      localStorage.setItem('merryroll.host.trial', JSON.stringify({ sessionId: c.sessionId, hostToken: c.hostToken, joinCode: c.joinCode, kind: 'Trial' }))
    }, created)
    await page.goto('/board?kind=Trial&fallback=1')
    await expect(board(page)).toBeVisible()

    const host = await HostDriver.attach(baseURL!, created.sessionId, created.hostToken)
    const intro = await host.playRoundToMinigame()
    expect(intro.minigame?.format).toBe('TargetThrow')
    const [a, b] = intro.minigame!.duel!.seats as [number, number]
    const watcher = [0, 1, 2, 3, 4].find((x) => x !== a && x !== b)!
    const names = host.view.players.map((p) => p.name)

    const pa = await phone(browser, baseURL!, 375, 667)
    const pb = await phone(browser, baseURL!, 375, 667)
    const ps = await phone(browser, baseURL!, 390, 844)
    await join(pa, created.joinCode, a)
    await join(pb, created.joinCode, b)
    await join(ps, created.joinCode, watcher)

    // Intro: the iPad offers „Anderes Duell“; the duelist phone explains the game.
    await expect(page.getByRole('heading', { name: 'Schneeball-Zielwurf' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Anderes Duell' })).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/ipad-intro.png` })
    await expect(pa.getByTestId('duel-title')).toHaveText(`Du bist im Duell gegen ${names[b]}`)
    await expect(pa.getByTestId('skill-rules')).toContainText('Zielscheibe')
    await ps.getByTestId(`duel-tip-${a}`).click()
    await expect(ps.getByTestId('duel-my-tip')).toHaveText(`Dein Tipp: ${names[a]} ✓`)

    await page.getByRole('button', { name: 'Weiter zu den Tipps' }).click()
    await expect(page.locator('.duel')).toHaveAttribute('data-stage', 'Tipping')
    await page.getByRole('button', { name: 'Duell starten' }).click()
    await expect(page.locator('.duel')).toHaveAttribute('data-stage', 'RoundOpen')
    await expect(page.getByTestId('skill-live')).toBeVisible()
    for (const s of [a, b]) await expect(page.getByTestId(`skill-stage-${s}`)).toHaveAttribute('data-mode', 'waiting')

    // Both phones get the same game (same seed) full screen.
    for (const p of [pa, pb]) {
      await expect(p.getByTestId('skill-play')).toBeVisible()
      await expect(p.getByTestId('skill-play-count')).toHaveText('Wurf 1/3')
    }
    const seed = host.view.minigame!.duel!.skill!.seed
    expect(seed).not.toBeNull()
    await expect(pa.getByTestId('target-throw-wind')).toHaveText(await pb.getByTestId('target-throw-wind').textContent() as string)
    // The game fills the SE screen without scrolling.
    const fits = await pa.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1)
    expect(fits).toBe(true)
    await pa.waitForTimeout(400)
    await pa.screenshot({ path: `${SHOTS}/phone-se-target-throw-aim.png` })

    // First throw of a: live score on the iPad and the spectator phone.
    await playSkillGame(pa, 1)
    await expect(pa.getByTestId('target-throw-popup')).toBeVisible()
    await pa.waitForTimeout(150)
    await pa.screenshot({ path: `${SHOTS}/phone-se-target-throw-splat.png` })
    const first = Number((await pa.getByTestId('skill-play-score').textContent())!.match(/\d+/)![0])
    await expect(page.getByTestId(`skill-score-${a}`)).toContainText(String(first), { timeout: 10_000 })
    await expect(page.getByTestId(`skill-lane-${a}`).locator('.pips li.filled')).toHaveCount(1)
    // TU-33: that very throw was replayed in the lane of a, nothing happened in the other one.
    await expect(page.getByTestId(`skill-stage-${a}`)).toHaveAttribute('data-mode', 'live')
    await expect(page.getByTestId(`skill-stage-${a}`)).toHaveAttribute('data-replayed', String(first))
    await expect(page.getByTestId(`skill-stage-${b}`)).toHaveAttribute('data-mode', 'waiting')
    await expect(ps.getByTestId('skill-lanes')).toContainText(`${names[a]}: ${first} ${first === 1 ? 'Punkt' : 'Punkte'} (1/3)`)
    await page.screenshot({ path: `${SHOTS}/ipad-live.png` })

    // a finishes, then b plays all three.
    await playSkillGame(pa, 3, 1)
    await expect(pa.getByTestId('skill-waiting')).toContainText(`warte auf ${names[b]} …`, { timeout: 10_000 })
    await pa.screenshot({ path: `${SHOTS}/phone-se-waiting.png` })
    await expect(page.getByTestId(`skill-lane-${a}`)).toContainText('fertig ✓')
    // Noted inside the page: from out here the last moment is easily missed.
    await page.evaluate((id) => {
      const log = { shown: 0, landed: 0, opened: 0 }
      ;(window as unknown as { lastThrow: typeof log }).lastThrow = log
      new MutationObserver(() => {
        const n = document.querySelector(`[data-testid=${id}]`)?.getAttribute('data-replayed')?.split(',').filter(Boolean).length ?? 0
        if (n > log.shown) Object.assign(log, { shown: n, landed: performance.now() })
        if (!log.opened && document.querySelector('.reveal')) log.opened = performance.now()
      }).observe(document.body, { subtree: true, childList: true, attributes: true })
    }, `skill-stage-${b}`)
    await playSkillGame(pb, 3)

    await expect(board(page)).toHaveAttribute('data-phase', 'GroupReveal', { timeout: 15_000 })
    // TU-33: the deciding throw was shown to its end, with a moment to read it, before the result opened.
    await expect(page.locator('.reveal')).toBeVisible()
    const last = await page.evaluate(() => (window as unknown as { lastThrow: { shown: number; landed: number; opened: number } }).lastThrow)
    console.log('Letzter Wurf (ms von Landung bis Auflösung):', Math.round(last.opened - last.landed))
    expect(last.shown).toBe(3)
    expect(last.opened - last.landed).toBeGreaterThan(1000)
    expect(last.opened - last.landed).toBeLessThan(5000)
    const duel = host.view.minigame!.duel!
    const [sa, sb] = duel.rounds.at(-1)!.entries.map((e) => e.score!) as [number, number]
    expect(duel.rounds.at(-1)!.entries.every((e) => e.attemptPoints!.length === 3)).toBe(true)
    const headline = page.locator('.reveal .headline')
    if (sa === sb) await expect(headline).toHaveText('Unentschieden!')
    else await expect(headline).toHaveText(`${names[sa > sb ? a : b]} gewinnt das Duell!`)
    await expect(page.getByTestId(`skill-score-${a}`)).toContainText(String(sa))
    await expect(page.getByTestId(`skill-score-${b}`)).toContainText(String(sb))
    await page.screenshot({ path: `${SHOTS}/ipad-reveal.png` })
    await expect(pa.getByTestId('duel-reveal')).toBeVisible()
    await pa.screenshot({ path: `${SHOTS}/phone-se-reveal.png` })

    await page.getByRole('button', { name: 'Wertung bestätigen' }).click()
    await expect(board(page)).not.toHaveAttribute('data-phase', 'GroupReveal')
    await host.stop()
  })
})

/** Live replay on the iPad (TU-33, openspec/changes/live-duel-replay). */
test.describe('live replay', () => {
  type Format = 'TargetThrow' | 'CookieFlick' | 'BaublePong' | 'SledGolf'

  async function openRound(page: Page, browser: Browser, baseURL: string, format: Format, prepare?: (p: Page) => Promise<void>) {
    const created = (await (await page.request.post('/api/sessions/trial')).json()) as CreatedSession
    await page.addInitScript((c) => {
      localStorage.setItem('merryroll.host.trial', JSON.stringify({ sessionId: c.sessionId, hostToken: c.hostToken, joinCode: c.joinCode, kind: 'Trial' }))
    }, created)
    const host = await HostDriver.attach(baseURL, created.sessionId, created.hostToken)
    const intro = await host.playRoundToMinigame()
    const taskId = intro.minigame!.taskId
    const [a, b] = intro.minigame!.duel!.seats as [number, number]
    await page.goto('/board?kind=Trial&fallback=1')
    const pa = await phone(browser, baseURL, 375, 667)
    await prepare?.(pa)
    await join(pa, created.joinCode, a)
    await host.send({ type: 'OpenMinigameInput', taskId })
    if (format !== 'TargetThrow') await host.send({ type: 'SwapDuel', taskId, kind: format })
    for (const seat of [0, 1, 2, 3, 4].filter((s) => s !== a && s !== b)) await host.send({ type: 'SubmitDuelTip', taskId, seat, tipSeat: a })
    await host.send({ type: 'StartDuelRound', taskId })
    await expect(page.getByTestId(`skill-stage-${a}`)).toHaveAttribute('data-mode', 'waiting')
    const points = () => host.view.minigame!.duel!.skill!.lanes.find((l) => l.seat === a)!.attemptPoints
    return { host, a, b, pa, points, stage: page.getByTestId(`skill-stage-${a}`), names: host.view.players.map((p) => p.name) }
  }

  /** One swipe in real time inside the page. */
  const swipe = (p: Page, selector: string, y: number, dx: number, dy: number, ms: number) =>
    p.locator(selector).evaluate(
      (el, { y, dx, dy, ms }) => {
        const r = el.getBoundingClientRect()
        const at = (k: number) => ({ clientX: r.left + r.width / 2 + dx * k, clientY: r.top + r.height * y + dy * k, pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, button: 0 })
        el.dispatchEvent(new PointerEvent('pointerdown', at(0)))
        const t0 = performance.now()
        for (let k = 1; k <= 10; k++) {
          while (performance.now() < t0 + (ms * k) / 10);
          el.dispatchEvent(new PointerEvent('pointermove', at(k / 10)))
        }
        el.dispatchEvent(new PointerEvent('pointerup', at(1)))
      },
      { y, dx, dy, ms },
    )

  for (const [format, field, y, dy, ms] of [
    ['CookieFlick', '[data-testid=cookie-flick]', 0.8, -150, 110],
    ['BaublePong', '[data-testid=bauble-pong]', 0.8, -108, 100],
    ['SledGolf', '.golf', 0.5, 70, 260],
  ] as const)
    test(`${format}: a shot on the phone appears on the iPad`, async ({ page, browser, baseURL }) => {
      const { host, pa, stage, points } = await openRound(page, browser, baseURL!, format)
      // One shot; a hole of the sled can take up to four.
      for (let n = 0; n < 4 && points().length === 0; n++) {
        if (format === 'SledGolf') await expect(pa.locator('.golf footer')).toContainText(/Zieh|Schade|drüber|Zu schnell/, { timeout: 20_000 })
        else await expect(pa.locator(field)).toHaveAttribute('data-phase', 'aim', { timeout: 20_000 })
        await swipe(pa, field, y, 0, dy, ms)
        await expect(stage).toHaveAttribute('data-mode', 'live')
        await expect(stage).toHaveAttribute('data-flying', 'true')
        await expect(stage).toHaveAttribute('data-flying', 'false', { timeout: 25_000 })
        await pa.waitForTimeout(700)
      }
      await expect.poll(() => points().length, { timeout: 15_000 }).toBeGreaterThan(0)
      await expect(stage).toHaveAttribute('data-replayed', points().join(','))
      await expect(stage).toHaveAttribute('data-mode', 'live')
      await host.stop()
    })

  test('reload of the iPad, hand-over and manual points in the middle of the duel', async ({ page, browser, baseURL }) => {
    const { host, a, b, pa, stage, points, names } = await openRound(page, browser, baseURL!, 'TargetThrow')
    await playSkillGame(pa, 1)
    await expect(stage).toHaveAttribute('data-replayed', /^\d+$/)
    await expect.poll(() => points().length).toBe(1)

    // The course of before is gone: score and pips as always, then the next throw is replayed again.
    await page.reload()
    await expect(stage).toHaveAttribute('data-mode', 'plain')
    await expect(page.getByTestId(`skill-score-${a}`)).toContainText(String(points()[0]))
    await expect(page.getByTestId(`skill-lane-${a}`).locator('.pips li.filled')).toHaveCount(1)
    await playSkillGame(pa, 2, 1)
    await expect(stage).toHaveAttribute('data-mode', 'live')
    await expect(page.getByTestId(`skill-lane-${a}`).locator('.pips li.filled')).toHaveCount(2)

    // The other one plays at the iPad while the last throw of the phone comes in.
    await page.getByTestId(`skill-handover-${b}`).click()
    await page.getByRole('button', { name: `${names[b]} spielt jetzt` }).click()
    await expect(page.getByTestId('skill-play')).toBeVisible()
    await playSkillGame(pa, 3, 2)
    await expect(pa.getByTestId('skill-waiting')).toBeVisible({ timeout: 15_000 })
    await page.getByTestId('skill-play-abort').click()
    await expect(page.getByTestId(`skill-lane-${a}`)).toContainText('fertig ✓')
    await expect(stage).toHaveAttribute('data-mode', 'done')
    await expect(page.getByTestId(`skill-score-${a}`)).toContainText(String(points().reduce((x, y) => x + y, 0)))
    await expect(page.getByTestId(`skill-enter-${b}`)).toBeEnabled()
    await host.stop()
  })

  test('a round restarted while a shot is in the air begins at zero', async ({ page, browser, baseURL }) => {
    const { host, a, b, pa, stage, points } = await openRound(page, browser, baseURL!, 'TargetThrow')
    const pips = page.getByTestId(`skill-lane-${a}`).locator('.pips li.filled')
    await playSkillGame(pa, 1)
    await expect(pips).toHaveCount(1)
    await expect(stage).toHaveAttribute('data-flying', 'false')

    const taskId = host.view.minigame!.taskId
    const inAir = page.waitForFunction((id) => document.querySelector(`[data-testid=${id}]`)?.getAttribute('data-flying') === 'true', `skill-stage-${a}`)
    // A single throw: the next one would clean up.
    const field = pa.getByTestId('target-throw')
    await expect(field).toHaveAttribute('data-phase', 'aim')
    await flick(field, 0, 0.36)
    await inAir
    await host.send({ type: 'ReplayDuelRound', taskId })
    await expect(page.locator('.duel')).toHaveAttribute('data-round', '2')
    expect(points()).toEqual([])
    await expect(pips).toHaveCount(0)
    await expect(page.getByTestId(`skill-score-${a}`)).toContainText(/^0/)

    // Nothing is in the air any more, so the result does not wait for a landing either.
    await page.waitForTimeout(1500)
    for (const seat of [a, b]) await host.send({ type: 'SubmitSkillResult', taskId, round: 2, seat, score: 5, attemptPoints: [] })
    await expect(page.locator('.reveal')).toBeVisible({ timeout: 2000 })
    await host.stop()
  })

  test('reduced motion shows the outcome, a phone without shots keeps the plain score', async ({ page, browser, baseURL }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const { host, a, pa, stage, points } = await openRound(page, browser, baseURL!, 'TargetThrow', (p) =>
      // From the second throw on this phone behaves like an older page.
      p.addInitScript(() => {
        const send = WebSocket.prototype.send
        let shots = 0
        WebSocket.prototype.send = function (data) {
          if (typeof data === 'string' && data.includes('"ShareShot"') && ++shots > 1) return
          send.call(this, data)
        }
      }),
    )
    await playSkillGame(pa, 1)
    await expect.poll(() => points().length).toBe(1)
    await expect(stage).toHaveAttribute('data-replayed', String(points()[0]))
    await expect(stage).toHaveAttribute('data-flying', 'false')
    await playSkillGame(pa, 2, 1)
    await expect.poll(() => points().length).toBe(2)
    await expect(stage).toHaveAttribute('data-mode', 'plain')
    await expect(page.getByTestId(`skill-score-${a}`)).toContainText(String(points()[0]! + points()[1]!))
    await host.stop()
  })
})
