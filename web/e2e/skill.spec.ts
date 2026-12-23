/**
 * Skill duels (openspec/changes/add-skill-duels): the Schneeball-Zielwurf of the Proberunde with two
 * phones (375×667, iPhone SE) and a spectator phone, while the iPad shows the live score (TU-18, CO-08).
 * The iPad hand-over and the host's manual points are covered in table.spec.ts / evening.spec.ts.
 * Screenshots for review go to /tmp/merryroll-skill (SKILL_SHOTS).
 */
import { mkdirSync } from 'node:fs'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { airLog, Line, OwnServer, watchAir } from './disturb'
import { enterSkillPoints, flick, playSkillGame } from './duelDriver'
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

  async function openRound(page: Page, browser: Browser, baseURL: string, format: Format, prepare?: (p: Page) => Promise<unknown>, ways = { ipad: baseURL, phone: baseURL }) {
    const created = (await (await page.request.post(`${baseURL}/api/sessions/trial`)).json()) as CreatedSession
    await page.addInitScript((c) => {
      localStorage.setItem('merryroll.host.trial', JSON.stringify({ sessionId: c.sessionId, hostToken: c.hostToken, joinCode: c.joinCode, kind: 'Trial' }))
    }, created)
    const host = await HostDriver.attach(baseURL, created.sessionId, created.hostToken)
    const intro = await host.playRoundToMinigame()
    const taskId = intro.minigame!.taskId
    const [a, b] = intro.minigame!.duel!.seats as [number, number]
    await page.goto(`${ways.ipad}/board?kind=Trial&fallback=1`)
    const pa = await phone(browser, ways.phone, 375, 667)
    await prepare?.(pa)
    await join(pa, created.joinCode, a)
    await host.send({ type: 'OpenMinigameInput', taskId })
    if (format !== 'TargetThrow') await host.send({ type: 'SwapDuel', taskId, kind: format })
    for (const seat of [0, 1, 2, 3, 4].filter((s) => s !== a && s !== b)) await host.send({ type: 'SubmitDuelTip', taskId, seat, tipSeat: a })
    await host.send({ type: 'StartDuelRound', taskId })
    await expect(page.getByTestId(`skill-stage-${a}`)).toHaveAttribute('data-mode', 'waiting')
    const points = () => host.view.minigame!.duel!.skill!.lanes.find((l) => l.seat === a)!.attemptPoints
    return { created, host, a, b, pa, points, stage: page.getByTestId(`skill-stage-${a}`), names: host.view.players.map((p) => p.name) }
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

  /** Something goes wrong exactly while a throw flies on the iPad (evening of 24.12.). */
  test.describe('disturbances while a throw is in the air', () => {
    type Case = {
      /** Opened before the throw, so that one tap is enough while it flies. */
      ready?: (d: Duel) => Promise<unknown>
      /** The host taps this button … */
      tap?: (d: Duel) => Locator
      /** … or something else happens. */
      hit?: (d: Duel) => Promise<unknown>
      /** The iPad page itself goes away. */
      leaves?: boolean
      then: (d: Duel) => Promise<unknown>
    }
    type Duel = Awaited<ReturnType<typeof openRound>> & { page: Page; last: boolean; ipad: Line; phone: Line; server: OwnServer | null }

    const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
    const pips = (d: Duel, seat = d.a) => d.page.getByTestId(`skill-lane-${seat}`).locator('.pips li.filled')
    /** Everything the host needs works again. */
    const usable = async (d: Duel) => {
      await expect(board(d.page)).toHaveAttribute('data-busy', 'false', { timeout: 15_000 })
      await expect(d.page.locator('p.offline')).toHaveCount(0)
    }
    /** Nothing of before shows up in a round that has just begun. */
    async function quiet(d: Duel, ms = 3000) {
      const from = Date.now()
      await d.page.waitForTimeout(ms)
      const later = (await airLog(d.page)).filter((e) => e.t > from)
      expect(later.filter((e) => e.flying || e.text.includes('reveal'))).toEqual([])
      expect(d.points()).toEqual([])
      await expect(pips(d)).toHaveCount(0)
    }
    /** The rest of the duel: `a` at the phone from wherever the game stands there, `b` by the host. */
    async function finish(d: Duel) {
      const field = d.pa.getByTestId('target-throw')
      if (d.host.view.phase === 'GroupInput' && !d.host.view.minigame!.duel!.skill!.lanes.find((l) => l.seat === d.a)!.finished) {
        await expect(d.pa.getByTestId('conn-dot')).toHaveClass(/online/, { timeout: 15_000 })
        await expect(field).toHaveAttribute('data-phase', /aim|done/)
        await playSkillGame(d.pa, 3, Number(await field.getAttribute('data-throw')))
      }
      if (!d.last) await enterSkillPoints(d.page, d.names[d.b]!, 5)
      await expect(d.page.locator('.reveal')).toBeVisible({ timeout: 20_000 })
      const sent = (await airLog(d.pa)).filter((e) => e.what === 'sent')
      await result(d, sent.at(-1)!.text.split(',').map(Number))
    }
    /** One result, exactly the points the phone reported, booked once. */
    async function result(d: Duel, throws: number[]) {
      await usable(d)
      const rounds = d.host.view.minigame!.duel!.rounds.filter((r) => r.outcome !== 'Aborted')
      expect(rounds).toHaveLength(1)
      const entry = (seat: number) => rounds[0]!.entries.find((e) => e.seat === seat)!
      expect(entry(d.a).attemptPoints).toEqual(throws)
      const total = throws.reduce((x, y) => x + y, 0)
      expect([entry(d.a).score, entry(d.b).score]).toEqual([total, 5])
      await expect(d.page.getByTestId(`skill-score-${d.a}`)).toContainText(String(total))
      await book(d, total === 5 ? 1 : total > 5 ? 2 : 0)
    }
    async function book(d: Duel, stars: number) {
      const double = d.host.view.minigame!.doubled ? 2 : 1
      const before = d.host.view.players[d.a]!.stars
      await d.page.getByRole('button', { name: /^(Wertung bestätigen|Weiter)$/ }).click()
      await expect(board(d.page)).not.toHaveAttribute('data-phase', 'GroupReveal')
      await expect.poll(() => d.host.view.players[d.a]!.stars - before).toBe(stars * double)
      await usable(d)
    }
    const accepted = (d: Duel) => (d.last ? 2 : 1)

    const CASES: Record<string, Case> = {
      'pause and resume': {
        tap: (d) => button(d.page, 'Pause'),
        async then(d) {
          await expect(d.page.getByRole('heading', { name: 'Pause' })).toBeVisible()
          await d.page.waitForTimeout(2500)
          await expect(d.page.locator('.reveal')).toHaveCount(0)
          expect(d.points()).toHaveLength(accepted(d))
          await button(d.page, 'Weiterspielen').click()
          await expect(d.page.getByRole('heading', { name: 'Pause' })).toHaveCount(0)
          expect(d.points()).toHaveLength(accepted(d))
          await expect(pips(d)).toHaveCount(accepted(d))
          await finish(d)
        },
      },
      'round restarted': {
        tap: (d) => button(d.page, 'Runde neu starten'),
        async then(d) {
          await expect(d.page.locator('.duel')).toHaveAttribute('data-round', '2')
          await quiet(d)
          d.last = false // the other result is gone as well
          await finish(d)
        },
      },
      'another duel': {
        async ready(d) {
          await button(d.page, 'Anderes Duell').click()
          await expect(d.page.getByTestId('swap-duel-dialog')).toBeVisible()
        },
        tap: (d) => d.page.getByTestId('swap-to-CookieFlick'),
        async then(d) {
          await expect(d.page.locator('.duel')).toHaveAttribute('data-stage', 'Tipping')
          await d.page.waitForTimeout(2000)
          await expect(d.page.locator('.reveal')).toHaveCount(0)
          await button(d.page, 'Duell starten').click()
          await expect(d.stage).toHaveAttribute('data-mode', 'waiting')
          await quiet(d, 1500)
          await expect(d.pa.getByTestId('cookie-flick')).toHaveAttribute('data-phase', 'aim')
          await swipe(d.pa, '[data-testid=cookie-flick]', 0.8, 0, -150, 110)
          await expect(d.stage).toHaveAttribute('data-flying', 'true')
          await expect.poll(() => d.points().length).toBe(1)
          await expect(d.stage).toHaveAttribute('data-replayed', d.points().join(','))
          await enterSkillPoints(d.page, d.names[d.a]!, 7)
          await enterSkillPoints(d.page, d.names[d.b]!, 5)
          await expect(d.page.locator('.reveal')).toBeVisible()
          await book(d, 2)
        },
      },
      'ended without a result': {
        async ready(d) {
          await button(d.page, 'Ohne Wertung beenden').click()
          await expect(button(d.page, 'Ja, ohne Wertung beenden')).toBeVisible()
        },
        tap: (d) => button(d.page, 'Ja, ohne Wertung beenden'),
        async then(d) {
          await expect(d.page.locator('.reveal')).toBeVisible({ timeout: 1500 })
          await d.page.waitForTimeout(2500)
          expect(d.host.view.minigame!.duel!.outcome).toBe('Cancelled')
          await expect(d.pa.getByTestId('skill-play')).toHaveCount(0)
          await book(d, 0)
        },
      },
      'iPad loses the connection': {
        hit: async (d) => d.ipad.cut(),
        async then(d) {
          await expect(d.page.locator('p.offline')).toBeVisible()
          await d.page.waitForTimeout(3000)
          await expect(d.page.locator('.reveal')).toHaveCount(0)
          d.ipad.restore()
          await usable(d)
          if (!d.last) await expect(pips(d)).toHaveCount(2)
          await finish(d)
        },
      },
      'phone loses the connection': {
        hit: async (d) => d.phone.cut(),
        async then(d) {
          await expect(d.pa.getByTestId('conn-dot')).not.toHaveClass(/online/)
          await d.page.waitForTimeout(3000)
          expect(d.points()).toHaveLength(accepted(d))
          d.phone.restore()
          await finish(d)
        },
      },
      'phone is away for half a minute': {
        hit: async (d) => d.phone.cut(),
        async then(d) {
          await d.page.waitForTimeout(25_000)
          d.phone.restore()
          await finish(d)
        },
      },
      'phone page reloads': {
        hit: (d) => d.pa.reload(),
        async then(d) {
          expect(d.points()).toHaveLength(accepted(d))
          await expect(d.pa.getByTestId('skill-play-count')).toHaveText('Wurf 1/3') // CO-08
          await finish(d)
        },
      },
      'iPad page reloads': {
        hit: (d) => d.page.reload(),
        leaves: true,
        async then(d) {
          await usable(d)
          await finish(d)
        },
      },
      'server dies and comes back': {
        hit: (d) => d.server!.kill(),
        async then(d) {
          await expect(d.page.locator('p.offline')).toBeVisible()
          await d.server!.up()
          d.host = await HostDriver.attach(d.server!.url, d.created.sessionId, d.created.hostToken)
          expect(d.points().length).toBeGreaterThanOrEqual(accepted(d))
          await usable(d)
          await finish(d)
        },
      },
    }

    for (const last of [false, true])
      for (const [name, c] of Object.entries(CASES))
        test(`${last ? 'deciding' : 'normal'} throw: ${name}`, async ({ page, browser, baseURL }) => {
          const server = c === CASES['server dies and comes back'] ? await OwnServer.start() : null
          const target = server?.url ?? baseURL!
          const [ipad, phoneLine] = [await Line.to(target), await Line.to(target)]
          const errors: string[] = []
          page.on('pageerror', (e) => errors.push(e.message))
          await watchAir(page)
          try {
            const opened = await openRound(page, browser, target, 'TargetThrow', watchAir, { ipad: ipad.url, phone: phoneLine.url })
            const { host, pa, stage, points } = opened
            // Getters of openRound look at its own host; after a restart there is a new one.
            const d: Duel = { ...opened, page, last, ipad, phone: phoneLine, server }
            d.points = () => d.host.view.minigame!.duel!.skill!.lanes.find((l) => l.seat === d.a)!.attemptPoints
            pa.on('pageerror', (e) => errors.push(`phone: ${e.message}`))

            await playSkillGame(pa, accepted(d))
            await expect.poll(() => points().length).toBe(accepted(d))
            if (last) await enterSkillPoints(page, d.names[d.b]!, 5)
            await expect(stage).toHaveAttribute('data-flying', 'false')
            await c.ready?.(d)
            const field = pa.getByTestId('target-throw')
            await expect(field).toHaveAttribute('data-phase', 'aim')

            // Measured before the throw: the tap itself has to be quick.
            const box = await c.tap?.(d).boundingBox()
            const takeoff = page.waitForFunction((id) => document.querySelector(`[data-testid=${id}]`)?.getAttribute('data-flying') === 'true', `skill-stage-${d.a}`)
            const threwAt = Date.now()
            await flick(field, 0, 0.36)
            await takeoff
            const hitAt = Date.now()
            if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
            await c.hit?.(d)

            // Proof from inside the iPad page that the throw was still flying at that moment.
            const log = (await airLog(page)).filter((e) => e.t >= threwAt)
            const what = c.leaves ? 'leave' : box ? 'click' : null
            const at = what ? log.find((e) => e.what === what) : { t: hitAt, flying: log.filter((e) => e.t <= hitAt).at(-1)?.flying }
            const off = log.find((e) => e.what === 'state' && e.flying)!.t
            expect(at?.flying, JSON.stringify(log)).toBe(true)
            console.log(`${last ? 'deciding' : 'normal'} | ${name} | hit ${at!.t - off} ms after take-off`)

            await c.then(d)
            expect(errors).toEqual([])
            await d.host.stop()
            await host.stop()
          } finally {
            ipad.close()
            phoneLine.close()
            await server?.kill()
          }
        })
  })
})
