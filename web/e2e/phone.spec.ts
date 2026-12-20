/**
 * iPhone controller (/play) against the real server. The host is driven through the hub
 * (HostDriver), the phones are independent mobile browser contexts (390×844, touch).
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { HostDriver } from './phoneHost'
import type { CreatedSession } from '../src/net/api'
import type { Figure } from '../src/types/views'

const SHOTS = 'screenshots'
mkdirSync(SHOTS, { recursive: true })

const PLAYERS: { name: string; figure: Figure }[] = [
  { name: 'Papa', figure: 'santa' },
  { name: 'Mama', figure: 'elf' },
  { name: 'Lena', figure: 'reindeer' },
  { name: 'Tim', figure: 'snowman' },
  { name: 'Oma', figure: 'gingerbread' },
]

interface Phone {
  context: BrowserContext
  page: Page
  /** Every chunk URL the phone requested (bundle check). */
  requests: string[]
  /** Text snapshots of the whole page over time (privacy check). */
  texts: string[]
}

async function newPhone(browser: Browser, baseURL: string): Promise<Phone> {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
  })
  const page = await context.newPage()
  const phone: Phone = { context, page, requests: [], texts: [] }
  page.on('request', (r) => phone.requests.push(r.url()))
  return phone
}

async function record(...phones: Phone[]) {
  for (const p of phones) p.texts.push(await p.page.locator('body').innerText())
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

async function joinSeat(phone: Phone, code: string, seat: number) {
  await phone.page.goto(`/play?code=${code}`)
  await phone.page.getByTestId(`seat-${seat}`).click()
  await expect(phone.page.getByTestId('my-name')).toHaveText(PLAYERS[seat]?.name ?? /.+/)
  await expect(phone.page.getByTestId('conn-dot')).toHaveClass(/online/)
}

test.describe('phone controller', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('T08: join, estimate, change, offline, seat taken, release', async ({ browser, request, baseURL }) => {
    const created = (await (await request.post('/api/sessions', { data: { replaceExisting: true } })).json()) as CreatedSession
    const host = await HostDriver.attach(baseURL!, created.sessionId, created.hostToken)
    await host.send({
      type: 'ConfigurePlayers',
      players: PLAYERS.map((p) => ({ ...p, giftCount: 4 })),
      missionsEnabled: true,
    })
    const code = created.joinCode

    const phones = [await newPhone(browser, baseURL!), await newPhone(browser, baseURL!), await newPhone(browser, baseURL!)]
    const [p0, p1, p2] = phones as [Phone, Phone, Phone]

    // Join screen (code input) and seat list.
    await p0.page.goto('/play')
    await expect(p0.page.getByTestId('join-code')).toBeVisible()
    await p0.page.getByTestId('join-code').fill(code.toLowerCase())
    await expect(p0.page.getByTestId('join-code')).toHaveValue(code)
    await shot(p0.page, 'phone-01-join')
    await p0.page.getByTestId('join-code-submit').click()
    await expect(p0.page.getByTestId('seat-list')).toBeVisible()
    await expect(p0.page.getByTestId('seat-4')).toContainText('Oma')
    await shot(p0.page, 'phone-02-seats')
    await p0.page.getByTestId('seat-0').click()
    await expect(p0.page.getByTestId('my-name')).toHaveText('Papa')

    await joinSeat(p1, code, 1)
    await joinSeat(p2, code, 2)
    await host.waitFor((b) => b.players.filter((p) => p.connected).length === 3)
    await expect(p0.page.getByTestId('waiting-title')).toHaveText('Gleich geht’s los')

    // Second phone tries an already taken seat.
    const intruder = await newPhone(browser, baseURL!)
    await intruder.page.goto(`/play?code=${code}`)
    await expect(intruder.page.getByTestId('seat-0')).toContainText('belegt')
    await intruder.page.getByTestId('seat-0').click()
    await expect(intruder.page.getByTestId('join-error')).toContainText(
      'Dieser Platz ist schon mit einem Handy verbunden. Die Spielleitung kann ihn am iPad unter „Handys verbinden“ freigeben.',
    )
    await shot(intruder.page, 'phone-03-seat-taken')
    await intruder.context.close()

    // Play the first round up to mg1 (Estimate). Missions are dealt at the start.
    await host.send({ type: 'StartGame' })
    // Own mission only (press-and-hold).
    await expect(p0.page.getByTestId('mission')).toBeVisible()
    const missions = await Promise.all([0, 1, 2, 3, 4].map(async (s) => (await host.secret(s))?.mission ?? null))
    expect(missions[0]).toBeTruthy()
    await p0.page.getByTestId('mission').locator('summary').click()
    await expect(p0.page.getByTestId('mission').getByTestId('hold-secret')).toHaveCount(0)
    await p0.page.getByTestId('mission').getByTestId('hold-toggle').click()
    await expect(p0.page.getByTestId('mission').getByTestId('hold-secret')).toHaveText(missions[0]!)
    await shot(p0.page, 'phone-04-mission')
    await p0.page.getByTestId('mission').getByTestId('hold-toggle').click()
    await p0.page.getByTestId('mission').locator('summary').click()

    await expect(p1.page.getByTestId('waiting-title')).toHaveText('Papa ist dran')
    await expect(p0.page.getByTestId('waiting-title')).toHaveText('Du bist dran!')
    await shot(p1.page, 'phone-05-waiting-turn')
    await record(...phones)
    const intro = await host.playRoundToMinigame()
    expect(intro.minigame?.taskId).toBe('mg1')
    expect(intro.minigame?.format).toBe('Estimate')
    await expect(p0.page.getByTestId('waiting-title')).toHaveText('Minispiel!')
    await host.send({ type: 'OpenMinigameInput', taskId: 'mg1' })

    // Phones submit (German thousands separator accepted).
    const values = ['1.440', '2777', '3999']
    for (const [i, p] of phones.entries()) {
      await expect(p.page.getByTestId('estimate')).toBeVisible()
      await expect(p.page.getByTestId('estimate')).toHaveAttribute('inputmode', 'numeric')
      await p.page.getByTestId('estimate').fill(values[i]!)
      if (i === 0) await shot(p.page, 'phone-06-estimate')
      await p.page.getByTestId('submit').click()
      await expect(p.page.getByTestId('submitted')).toContainText('Abgegeben ✓ – du kannst bis zur Auflösung noch ändern')
    }
    await expect(p0.page.getByTestId('my-value')).toHaveText('1.440')
    await shot(p0.page, 'phone-07-submitted')
    await host.waitFor((b) => b.minigame?.submitted.slice(0, 3).every(Boolean) === true)

    // CO-02: Lena changes her estimate; only the new one counts.
    await p2.page.getByTestId('change').click()
    await expect(p2.page.getByTestId('estimate')).toHaveValue('3999')
    await p2.page.getByTestId('estimate').fill('4321')
    await p2.page.getByTestId('submit').click()
    await expect(p2.page.getByTestId('my-value')).toHaveText('4.321')

    // Host types the paper answers of seats 3 and 4.
    await host.send({ type: 'SubmitAnswer', taskId: 'mg1', seat: 3, value: '5555' })
    await host.send({ type: 'SubmitAnswer', taskId: 'mg1', seat: 4, value: '6666' })
    await record(...phones)

    // T08: Mama's phone loses the network; inputs disabled, banner shown.
    await p1.context.setOffline(true)
    await expect(p1.page.getByTestId('offline-banner')).toHaveText('Keine Verbindung – verbinde neu …', { timeout: 40_000 })
    await expect(p1.page.getByTestId('change')).toBeDisabled()
    await shot(p1.page, 'phone-08-offline')

    // The round is not blocked: the host closes the input meanwhile.
    await host.send({ type: 'CloseInput', taskId: 'mg1' })
    const reveal = host.view.minigame!.reveal!
    expect(reveal.estimates?.find((e) => e.seat === 2)?.value).toBe(4321)
    expect(reveal.estimates?.find((e) => e.seat === 0)?.value).toBe(1440)

    await p1.context.setOffline(false)
    await expect(p1.page.getByTestId('offline-banner')).toBeHidden({ timeout: 30_000 })
    await expect(p1.page.getByTestId('waiting-title')).toHaveText('Auflösung')
    for (const p of phones) await expect(p.page.getByTestId('waiting-title')).toHaveText('Auflösung')
    await shot(p0.page, 'phone-09-waiting-reveal')
    await record(...phones)

    await host.send({ type: 'ConfirmMinigame', taskId: 'mg1' })
    await expect(p0.page.getByTestId('waiting-title')).toHaveText('Du bist dran!')
    await record(...phones)

    // mg2 "Wer würde eher?": all names (including self) as big buttons, choose, then submit.
    const mg2 = await host.playRoundToMinigame()
    expect(mg2.minigame?.format).toBe('WouldRather')
    await host.send({ type: 'OpenMinigameInput', taskId: 'mg2' })
    for (const [i, name] of PLAYERS.map((p) => p.name).entries()) {
      await expect(p0.page.getByTestId(`choice-${i}`)).toHaveText(name)
    }
    await expect(p0.page.getByTestId('submit')).toBeDisabled()
    await p0.page.getByTestId('choice-1').click()
    await shot(p0.page, 'phone-13-would-rather')
    await p0.page.getByTestId('submit').click()
    await expect(p0.page.getByTestId('my-value')).toHaveText('Mama')
    await host.send({ type: 'CloseInput', taskId: 'mg2' })
    await host.send({ type: 'ConfirmMinigame', taskId: 'mg2' })
    await expect(p0.page.getByTestId('waiting-title')).toHaveText('Bescherung läuft')

    // Privacy: no phone ever showed another seat's value or mission.
    const ownValue = ['1.440', '2.777', '4.321']
    const allValues = ['1.440', '1440', '2.777', '2777', '3.999', '3999', '4.321', '4321', '5.555', '5555', '6.666', '6666']
    for (const [i, p] of phones.entries()) {
      const text = p.texts.join('\n')
      for (const v of allValues) {
        if (v.replace('.', '') === ownValue[i]!.replace('.', '') || v === ownValue[i]) continue
        if (i === 2 && (v === '3999' || v === '3.999')) continue // Lena's own earlier estimate
        expect(text, `phone ${i} must not show ${v}`).not.toContain(v)
      }
      for (const [s, m] of missions.entries()) if (s !== i && m) expect(text).not.toContain(m)
    }

    // Quiet cues (CO-04): only recorded under automation, never played.
    const log = await p0.page.evaluate(() => ((window as unknown as { __soundLog?: { sound: string }[] }).__soundLog ?? []).map((c) => c.sound))
    expect(log).toEqual(expect.arrayContaining(['phone.turn', 'phone.inputOpen', 'phone.sent']))
    expect(log.every((s) => s.startsWith('phone.'))).toBe(true)
    // Mute in the menu survives a reload.
    await p1.page.getByTestId('menu').click()
    await expect(p1.page.getByTestId('phone-sound')).toHaveText('Töne aus')
    await p1.page.getByTestId('phone-sound').click()
    await expect(p1.page.getByTestId('phone-sound')).toHaveText('Töne an')
    await p1.page.reload()
    await p1.page.getByTestId('menu').click()
    await expect(p1.page.getByTestId('phone-sound')).toHaveText('Töne an')
    await p1.page.getByTestId('menu').click()

    // Bundle: /play never loads the 3D board chunk.
    for (const p of phones) {
      const js = p.requests.filter((u) => u.endsWith('.js'))
      expect(js.some((u) => /PlayView/.test(u))).toBe(true)
      expect(js.filter((u) => /board3d|BoardPage|three/i.test(u))).toEqual([])
    }

    // Host releases Lena's seat: her phone gets back to the join screen with a friendly note.
    const rel = await request.post(`/api/sessions/${created.sessionId}/seats/2/release`, {
      headers: { 'X-Host-Token': created.hostToken },
    })
    expect(rel.status()).toBe(204)
    await p2.page.reload()
    await expect(p2.page.getByTestId('join-notice')).toContainText('Dein Platz wurde freigegeben')
    await expect(p2.page.getByTestId('seat-list')).toBeVisible()
    await p2.page.getByTestId('seat-2').click()
    await expect(p2.page.getByTestId('my-name')).toHaveText('Lena')

    // "Anderen Platz wählen" clears the stored credentials.
    await p2.page.getByTestId('menu').click()
    await p2.page.getByTestId('leave-seat').click()
    await expect(p2.page.getByTestId('seat-list')).toBeVisible()
    expect(await p2.page.evaluate(() => localStorage.getItem('merryroll.device'))).toBeNull()

    await host.stop()
    for (const p of phones) await p.context.close()
  })

  test('pantomime: only the performer sees the term', async ({ browser, request, baseURL }) => {
    const created = (await (await request.post('/api/sessions/trial')).json()) as CreatedSession
    const host = await HostDriver.attach(baseURL!, created.sessionId, created.hostToken)
    const performer = await newPhone(browser, baseURL!)
    const guesser = await newPhone(browser, baseURL!)
    for (const [seat, p] of [performer, guesser].entries()) {
      await p.page.goto(`/play?code=${created.joinCode}`)
      await p.page.getByTestId(`seat-${seat}`).click()
      await expect(p.page.getByTestId('conn-dot')).toHaveClass(/online/)
    }

    // Trial: mg1 Estimate (skip through), then mg2 Pantomime with performer seat 0.
    await host.playRoundToMinigame()
    await host.send({ type: 'OpenMinigameInput', taskId: 'mg1' })
    await host.send({ type: 'CloseInput', taskId: 'mg1' })
    await host.send({ type: 'ConfirmMinigame', taskId: 'mg1' })
    const intro = await host.playRoundToMinigame()
    expect(intro.minigame?.format).toBe('Pantomime')
    expect(intro.minigame?.performerSeat).toBe(0)
    const term = (await host.secret(0))?.pantomimeTerm
    expect(term).toBeTruthy()

    const page = performer.page
    await expect(page.getByTestId('pantomime')).toContainText('Du bist dran mit Pantomime!')
    await expect(page.getByTestId('hold-card')).toContainText('Tippen und halten zum Anzeigen')
    await expect(page.getByTestId('pantomime-term')).toHaveCount(0)
    await shot(page, 'phone-10-pantomime-hidden')

    // Press and hold reveals, releasing hides again.
    const box = (await page.getByTestId('hold-card').boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await expect(page.getByTestId('pantomime-term')).toHaveText(term!)
    await shot(page, 'phone-11-pantomime-revealed')
    await page.mouse.up()
    await expect(page.getByTestId('pantomime-term')).toHaveCount(0)

    // Accessible toggle.
    await page.getByTestId('hold-toggle').click()
    await expect(page.getByTestId('pantomime-term')).toHaveText(term!)
    await page.getByTestId('hold-toggle').click()

    await expect(guesser.page.getByTestId('waiting-title')).toHaveText('Minispiel!')
    await host.send({ type: 'OpenMinigameInput', taskId: 'mg2' })
    await expect(guesser.page.getByTestId('waiting-title')).toHaveText('Pantomime läuft')
    await expect(page.getByTestId('pantomime')).toBeVisible()
    await shot(guesser.page, 'phone-12-pantomime-guesser')
    expect(await guesser.page.locator('body').innerText()).not.toContain(term!)
    expect(await guesser.page.content()).not.toContain(term!)

    await host.stop()
    await performer.context.close()
    await guesser.context.close()
  })
})
