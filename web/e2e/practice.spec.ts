/**
 * Practice page /ueben (TU-20): every skill game opens on an iPhone SE sized phone, the Zielwurf can be
 * played to the end with „Nochmal“ and its sounds (in test mode only logged), and the page never talks to the game API.
 * Screenshots for review go to /tmp/merryroll-skill (SKILL_SHOTS).
 */
import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { playSkillGame } from './duelDriver'

const SHOTS = process.env.SKILL_SHOTS ?? '/tmp/merryroll-skill'
mkdirSync(SHOTS, { recursive: true })

test.use({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE' })

test('practice the skill games alone on a phone', async ({ page }) => {
  test.setTimeout(180_000)
  const apiCalls: string[] = []
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname
    if (path.startsWith('/api/') && !['/api/sessions/main', '/api/secure-address'].includes(path)) apiCalls.push(`${r.method()} ${path}`)
  })

  await page.goto('/')
  await page.getByTestId('practice-link').click()
  await expect(page).toHaveURL(/\/ueben$/)
  await expect(page.getByTestId('practice')).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/practice-375-list.png` })

  for (const id of ['cookieFlick', 'baublePong', 'sledGolf']) {
    await page.getByTestId(`practice-${id}`).click()
    const play = page.getByTestId('practice-play')
    await expect(play).toHaveAttribute('data-game', id)
    await expect(play.locator('canvas, svg').filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 })
    await expect(play.getByTestId('skill-placeholder-points')).toHaveCount(0)
    await page.screenshot({ path: `${SHOTS}/practice-375-${id}.png` })
    await page.getByTestId('practice-close').click()
    await expect(page.getByTestId('practice')).toBeVisible()
  }

  await page.getByTestId('practice-targetThrow').click()
  await playSkillGame(page, 3, 0, 'practice-play')
  await expect(page.getByTestId('practice-done')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('practice-done')).toContainText('Fertig!')
  await page.screenshot({ path: `${SHOTS}/practice-375-done.png` })
  const sounds = await page.evaluate(() => (window.__soundLog ?? []).map((c) => c.sound))
  expect(sounds).toEqual(expect.arrayContaining(['skill.whoosh', 'skill.splat', 'skill.finish']))
  await page.getByTestId('practice-again').click()
  await expect(page.getByTestId('practice-done')).toHaveCount(0)
  await expect(page.getByTestId('practice-score')).toHaveText('0 Punkte')

  expect(apiCalls).toEqual([])
})
