import { expect, test } from '@playwright/test'

test('server serves the app and health', async ({ page, request }) => {
  const health = await request.get('/health')
  expect(health.ok()).toBeTruthy()
  await page.goto('/')
  await expect(page.locator('body')).toBeVisible()
})
