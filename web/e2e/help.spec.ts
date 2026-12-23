/** Help page /hilfe (TU-39) with a fake voice: headless browsers cannot speak. */
import { expect, test } from '@playwright/test'

test('explains the game and reads it aloud sentence by sentence', async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: { text: string; onend?: () => void }[] = []
    Object.assign(window, { __spoken: spoken })
    Object.defineProperty(window, 'speechSynthesis', {
      value: { getVoices: () => [], speak: (u: { text: string }) => spoken.push(u), cancel: () => {} },
    })
    Object.assign(window, { SpeechSynthesisUtterance: class { constructor(public text: string) {} } })
  })
  const texts = () => page.evaluate(() => (window as unknown as { __spoken: { text: string }[] }).__spoken.map((u) => u.text))
  const finish = () => page.evaluate(() => (window as unknown as { __spoken: { onend: () => void }[] }).__spoken.at(-1)!.onend())

  await page.goto('/')
  await page.screenshot({ path: 'test-results/help-start.png' })
  await page.getByTestId('help-link').click()
  await expect(page).toHaveURL(/\/hilfe$/)
  const now = page.locator('.line.now')
  const read = page.getByTestId('help-read')
  await expect(now).toHaveCount(0)

  await read.click()
  await expect(now).toContainText('sammeln Sterne')
  await page.screenshot({ path: 'test-results/help-ipad.png' })
  await finish()
  await expect(now).toContainText('echten Geschenke')

  await read.click()
  await expect(read).toHaveText('Weiterlesen')
  await read.click()
  await expect(read).toHaveText('Anhalten')
  const heard = await texts()
  expect(heard).toHaveLength(3)
  expect(heard[2]).toBe(heard[1])

  await page.getByRole('button', { name: '„Die Bescherung“ vorlesen' }).click()
  await expect(now).toContainText('Lichterkette')
  await expect(now).toBeInViewport()

  await page.getByRole('link', { name: 'Zurück' }).click()
  await expect(page.getByTestId('help-link')).toBeVisible()
})

test('stays readable on a small phone without speech output', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.addInitScript(() => {
    // `'speechSynthesis' in window` must be false.
    delete (Window.prototype as unknown as Record<string, unknown>).speechSynthesis
    delete (window as unknown as Record<string, unknown>).speechSynthesis
  })
  await page.goto('/hilfe')
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(8)
  await expect(page.getByTestId('help-read')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /vorlesen/ })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.screenshot({ path: 'test-results/help-phone.png', fullPage: true })
})
