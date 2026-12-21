/**
 * Skill duels (openspec/changes/add-skill-duels): the Schneeball-Zielwurf of the Proberunde with two
 * phones (375×667, iPhone SE) and a spectator phone, while the iPad shows the live score (TU-18, CO-08).
 * The iPad hand-over and the host's manual points are covered in table.spec.ts / evening.spec.ts.
 * Screenshots for review go to /tmp/merryroll-skill (SKILL_SHOTS).
 */
import { mkdirSync } from 'node:fs'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { playSkillGame } from './duelDriver'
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
    await expect(ps.getByTestId('skill-lanes')).toContainText(`${names[a]}: ${first} ${first === 1 ? 'Punkt' : 'Punkte'} (1/3)`)
    await page.screenshot({ path: `${SHOTS}/ipad-live.png` })

    // a finishes, then b plays all three.
    await playSkillGame(pa, 3, 1)
    await expect(pa.getByTestId('skill-waiting')).toContainText(`warte auf ${names[b]} …`, { timeout: 10_000 })
    await pa.screenshot({ path: `${SHOTS}/phone-se-waiting.png` })
    await expect(page.getByTestId(`skill-lane-${a}`)).toContainText('fertig ✓')
    await playSkillGame(pb, 3)

    await expect(board(page)).toHaveAttribute('data-phase', 'GroupReveal', { timeout: 15_000 })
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
