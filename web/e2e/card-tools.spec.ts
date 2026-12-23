/** Timer on cards that name a time (TU-36) and counter (TU-37). Cards are shuffled, so trial games are started until one shows up. */
import { expect, test, type Page } from '@playwright/test'

const field = (page: Page) => page.locator('.field')

async function startTrial(page: Page) {
  await page.goto('/?fallback=1&instant=1')
  await page.getByRole('button', { name: 'Proberunde', exact: true }).click()
}

/** Plays the first round; true as soon as a card with a matching text is open. */
async function findTimedCard(page: Page, wanted: RegExp): Promise<boolean> {
  for (let turn = 0; turn < 5; turn++) {
    const roll = page.getByRole('button', { name: 'Würfeln', exact: true })
    await expect(roll).toBeEnabled({ timeout: 20_000 })
    await roll.click()
    await expect(field(page)).toBeVisible({ timeout: 20_000 })
    const timed = /k-(Action|Question)/.test((await field(page).getAttribute('class')) ?? '')
    const text = timed ? await field(page).locator('.t-text').innerText() : ''
    const trivia = await page.getByRole('button', { name: 'Lösung zeigen' }).isVisible()
    const has = /\d+ (Sekunde|Minute)/.test(text) && !trivia
    await expect(page.getByTestId('card-timer')).toHaveCount(has ? 1 : 0)
    if (has && wanted.test(text)) return true
    await field(page).getByRole('button', { name: /^(Weiter|Überspringen)$/ }).click()
    await expect(field(page)).toBeHidden()
  }
  return false
}

async function openCard(page: Page, wanted: RegExp) {
  for (let i = 0; i < 25; i++) {
    await startTrial(page)
    if (await findTimedCard(page, wanted)) return
  }
  throw new Error('no matching card in 25 trial games')
}

test('a card with a time offers a timer that judges nothing', async ({ page }) => {
  test.setTimeout(400_000)
  await openCard(page, /\d+ Sekunden/)

  const timer = page.getByTestId('card-timer')
  const seconds = Number(/Timer (\d+) s/.exec(await timer.innerText())![1])
  await page.screenshot({ path: 'test-results/card-timer-idle.png' })

  // Start, reset, start again.
  await timer.click()
  await expect(timer).toHaveText(String(seconds - 2), { timeout: 5_000 })
  await page.screenshot({ path: 'test-results/card-timer-running.png' })
  await timer.click()
  await expect(timer).toHaveText(`Timer ${seconds} s`)
  await timer.click()
  await expect(timer).toHaveText('Zeit um!', { timeout: (seconds + 5) * 1000 })
  await page.screenshot({ path: 'test-results/card-timer-over.png' })

  const cues = await page.evaluate(() => (window as unknown as { __soundLog: { sound: string }[] }).__soundLog.map((c) => c.sound))
  expect(cues.filter((c) => c === 'tick').length).toBeGreaterThanOrEqual(9)
  expect(cues.filter((c) => c === 'timeUp')).toHaveLength(1)

  // The card is still open and judged by the table, not by the clock.
  await field(page).getByRole('button', { name: /^(Geschafft|Erzählt)$/ }).click()
  await expect(timer).toBeHidden()
})

test('the counter stops the timer at the number and lets it go on below', async ({ page }) => {
  test.setTimeout(400_000)
  await openCard(page, /Nenne in \d+ Sekunden/)
  const timer = page.getByTestId('card-timer')
  const counter = page.getByTestId('card-counter')
  const plus = counter.getByRole('button', { name: 'Eins mehr' })
  const minus = counter.getByRole('button', { name: 'Eins weniger' })
  const goal = Number(/von (\d+)/.exec(await counter.innerText())![1])
  await expect(minus).toBeDisabled()

  await timer.click()
  for (let i = 1; i <= goal; i++) {
    await plus.click()
    await expect(counter).toContainText(`${i} von ${goal}`)
  }
  await expect(plus).toBeDisabled()
  const held = await timer.innerText()
  await page.waitForTimeout(2_500)
  await expect(timer).toHaveText(held)
  await page.screenshot({ path: 'test-results/card-counter-full.png' })

  await minus.click()
  await expect(counter).toContainText(`${goal - 1} von ${goal}`)
  await expect(timer).toHaveText(String(Number(held) - 2), { timeout: 5_000 })
  await field(page).getByRole('button', { name: /^(Geschafft|Erzählt)$/ }).click()
  await expect(counter).toBeHidden()
})
