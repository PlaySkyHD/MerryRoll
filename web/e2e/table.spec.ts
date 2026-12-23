import { mkdirSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { confirmDuel, playDuel, type DuelPlan } from './duelDriver'

/**
 * iPad-only flows against the real server. The full run uses the 2D board (`?fallback=1`) because
 * SwiftShader renders the 3D scene too slowly on the Pi; the 3D board gets its own screenshot test.
 * Screenshots land in web/screenshots/ (gitignored) for visual review.
 */

const SHOTS = 'screenshots'
mkdirSync(SHOTS, { recursive: true })
const SIZES = [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
] as const

const board = (page: Page) => page.locator('.board-page')
const phase = (page: Page) => board(page).getAttribute('data-phase')
const btn = (page: Page | Locator, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })

/** Waits until the board shows a new server version and no command is in flight. */
async function settled(page: Page, previousVersion?: string | null) {
  if (previousVersion !== undefined) {
    await expect(board(page)).not.toHaveAttribute('data-version', previousVersion ?? '')
  }
  await expect(board(page)).toHaveAttribute('data-busy', 'false')
}

/** Click and wait for the server to apply the command. */
async function act(page: Page, name: string | RegExp) {
  const before = await board(page).getAttribute('data-version')
  await btn(page, name).click()
  await settled(page, before)
}

/** Panels must stay inside the viewport, between top bar and player strip, without clipped buttons. */
async function expectLayoutOk(page: Page, label: string) {
  const problems = await page.evaluate(() => {
    const out: string[] = []
    const vw = window.innerWidth
    const vh = window.innerHeight
    const top = document.querySelector('.hud.top')?.getBoundingClientRect()
    const strip = document.querySelector('.hud.bottom .players')?.getBoundingClientRect()
    const panels = [...document.querySelectorAll('.dock > *, .t-modal-backdrop > .t-panel')]
    for (const p of panels) {
      const r = p.getBoundingClientRect()
      if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) out.push(`panel outside viewport ${JSON.stringify(r)}`)
      if (p.closest('.dock')) {
        if (top && r.top < top.bottom - 8) out.push('panel overlaps top bar')
        if (strip && r.bottom > strip.top + 1) out.push('panel overlaps player strip')
      }
      for (const b of p.querySelectorAll('button')) {
        const br = b.getBoundingClientRect()
        if (br.width === 0) continue
        if (b.scrollWidth > b.clientWidth + 2) out.push(`clipped button "${b.textContent?.trim()}"`)
        if (br.height < 44) out.push(`small touch target "${b.textContent?.trim()}" ${br.height}px`)
      }
    }
    if (top && strip && top.bottom > strip.top) out.push('top bar overlaps strip')
    return out
  })
  expect(problems, label).toEqual([])
}

/** Screenshot at both iPad sizes (plus the family iPad 1366×1024 with `ipad`), checking layout at each. */
async function shoot(page: Page, name: string, ipad = false) {
  const original = page.viewportSize()
  for (const s of ipad ? [{ width: 1366, height: 1024 }, ...SIZES] : SIZES) {
    await page.setViewportSize(s)
    await page.waitForTimeout(150)
    await expectLayoutOk(page, `${name} ${s.width}x${s.height}`)
    await page.screenshot({ path: `${SHOTS}/table-${name}-${s.width}x${s.height}.png` })
  }
  if (original) await page.setViewportSize(original)
}

async function newMainGame(page: Page, query = '?fallback=1') {
  await page.goto(`/${query}`)
  await btn(page, 'Neues Spiel').click()
  const confirm = btn(page, 'Ja, neues Spiel')
  const lobby = page.getByRole('heading', { name: 'Wer spielt mit?' })
  await expect(confirm.or(lobby)).toBeVisible()
  if (await confirm.isVisible()) await confirm.click()
  await expect(lobby).toBeVisible()
}

/** Resolves whatever field panel is shown, preferring the paths that award stars. */
async function resolveField(page: Page, shots: Set<string>) {
  const kind = await page.locator('.field').getAttribute('class')
  const key = kind?.match(/k-(\w+)/)?.[1] ?? 'unknown'
  if (!shots.has(key)) {
    shots.add(key)
    await shoot(page, `field-${key.toLowerCase()}`)
  }
  if (key === 'Question') {
    if (await btn(page, 'Lösung zeigen').isVisible()) {
      await btn(page, 'Lösung zeigen').click()
      await expect(page.getByText('Lösung:')).toBeVisible()
    }
    // „Erzähl mal“ cards have no solution and only „Erzählt“.
    await act(page, (await btn(page, 'Erzählt').isVisible()) ? 'Erzählt' : 'Richtig')
  } else if (key === 'Action') {
    await act(page, 'Geschafft')
  } else if (key === 'Elf') {
    await page.locator('.t-chooser button').first().click()
    await act(page, /^Stern an /)
  } else {
    await act(page, 'Weiter')
  }
}

async function enterForEveryone(page: Page, name: string, enter: (i: number) => Promise<void>) {
  const entries = page.getByRole('button', { name: /^Für .+ eintragen$/ })
  const n = await entries.count()
  for (let i = 0; i < n; i++) {
    await entries.nth(i).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await enter(i)
    if (i === 0) await shoot(page, `${name}-entry`)
    const before = await board(page).getAttribute('data-version')
    await btn(page, 'Speichern').click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await settled(page, before)
  }
  await expect(page.getByText(`${n} von ${n} abgegeben`)).toBeVisible()
}

/**
 * Plays the game at the iPad by always taking the primary path, until `Finished` or until `stop`
 * returns true. Takes screenshots of each kind of panel on the way.
 */
async function drive(page: Page, stop: () => Promise<boolean> = async () => false, duelPlan: (n: number) => DuelPlan = () => ({})) {
  const fieldShots = new Set<string>()
  let rolls = 0
  let minigames = 0
  let gifts = 0
  let shotRoll = false
  let shotReveal = false
  let undone = false
  let phaseSeen: string | null = null
  let duels = 0
  let duelInfo: Awaited<ReturnType<typeof playDuel>> | null = null
  let duelTips: DuelPlan['tips'] = undefined

  for (let guard = 0; guard < 200; guard++) {
    await settled(page)
    const p = await phase(page)
    phaseSeen = p
    if (p === 'Finished' || (await stop())) break
    switch (p) {
      case 'AwaitRoll': {
        const who = await page.locator('.turn .name').textContent()
        await expect(page.getByText(`${who} ist dran`)).toBeVisible()
        if (!shotRoll) {
          shotRoll = true
          await shoot(page, 'roll')
        }
        await act(page, 'Würfeln')
        rolls++
        break
      }
      case 'ResolveField':
        await resolveField(page, fieldShots)
        break
      case 'MinigameIntro': {
        minigames++
        const duel = await btn(page, 'Weiter zu den Tipps').isVisible()
        await shoot(page, `minigame${minigames}-intro`, duel)
        await act(page, duel ? 'Weiter zu den Tipps' : 'Eingabe starten')
        break
      }
      case 'GroupInput': {
        if (await page.locator('.duel').isVisible()) {
          duels++
          const plan = duelPlan(duels)
          duelTips = plan.tips
          duelInfo = await playDuel(page, { shot: (n) => shoot(page, `duel${duels}-${n}`, true), ...plan })
        } else if (await btn(page, 'Stimmen auf Papier').isVisible()) {
          // Wer würde eher …?: everybody votes for the next seat at the iPad.
          await enterForEveryone(page, 'wouldrather', async (i) => {
            await page.getByRole('dialog').locator('.t-chooser button').nth((i + 1) % 5).click()
          })
          await act(page, 'Auflösen')
        } else if (await btn(page, 'Begriff geheim zeigen').isVisible()) {
          // Pantomime: protected hand-over, timer, first correct guesser.
          await shoot(page, 'pantomime')
          await btn(page, 'Begriff geheim zeigen').click()
          await expect(page.getByRole('heading', { name: /^Nur .+ schaut hin$/ })).toBeVisible()
          await shoot(page, 'handover-guard')
          await btn(page, /^Ich bin .+ – zeigen$/).click()
          await expect(btn(page, 'Verdecken')).toBeVisible()
          await expect(page.locator('.secret')).not.toHaveText('Kein Begriff verfügbar.')
          await shoot(page, 'handover-secret')
          await btn(page, 'Verdecken').click()
          await act(page, 'Timer starten')
          await expect(btn(page, 'Timer anhalten')).toBeVisible()
          await page.waitForTimeout(1200)
          await expect(page.getByRole('timer')).not.toHaveText('0:45')
          await page.locator('.t-chooser button').first().click()
          await act(page, 'Auflösen')
        } else if ((await page.locator('.options').count()) > 0) {
          await shoot(page, 'quiz-input')
          await enterForEveryone(page, 'quiz', async (i) => {
            await page.getByRole('dialog').locator('.t-chooser button').nth(i % 2).click()
          })
          await act(page, 'Auflösen')
        } else {
          await shoot(page, 'estimate-input')
          await enterForEveryone(page, 'estimate', async (i) => {
            for (const d of String(10 + i * 7)) await page.getByRole('dialog').getByRole('button', { name: d, exact: true }).click()
          })
          await shoot(page, 'estimate-all-submitted')
          await act(page, 'Auflösen')
        }
        break
      }
      case 'GroupReveal':
        if (duelInfo) {
          await shoot(page, `duel${duels}-reveal`, true)
          await confirmDuel(page, duelInfo, duelTips)
          duelInfo = null
          break
        }
        if (!shotReveal || (await page.getByText('Richtige Antwort:').count()) > 0) {
          shotReveal = true
          await shoot(page, `reveal-${minigames}-${rolls}`)
        }
        await act(page, 'Sterne vergeben')
        break
      case 'GiftOpening':
        if (await btn(page, 'Geschenk geöffnet').isVisible()) {
          if (gifts === 1 && !undone) {
            // Mistap once: undo the last confirmation, then confirm again.
            undone = true
            await act(page, 'Rückgängig')
            gifts--
          }
          if (gifts === 2) await shoot(page, 'gift-opening')
          await expect(page.getByText(/öffnet ein Geschenk$/)).toBeVisible()
          await act(page, 'Geschenk geöffnet')
          gifts++
        } else {
          await shoot(page, 'gift-done')
          await act(page, (await btn(page, 'Weiter zum Finale').isVisible()) ? 'Weiter zum Finale' : 'Weiter zur nächsten Etappe')
        }
        break
      case 'MissionReveal':
        await act(page, 'Weiter zum Quiz')
        break
      case 'FinalQuiz':
        await shoot(page, 'finale-intro')
        await act(page, 'Abschlussquiz starten')
        break
      default:
        throw new Error(`unexpected phase ${p}`)
    }
  }
  return { phaseSeen, rolls, minigames, gifts, duels }
}

test.describe('iPad table', () => {
  test('plays a complete Proberunde on the iPad only', async ({ page }) => {
    test.setTimeout(300_000)
    await page.goto('/?fallback=1')
    await btn(page, 'Proberunde').click()
    await expect(page).toHaveURL(/\/board\?kind=Trial/)
    await expect(page.getByText('Proberunde', { exact: true })).toBeVisible()

    // The trial starts with the Schneeball-Zielwurf, played at the iPad only: both duelists play the
    // real game one after the other (hand-over, TU-18).
    const { phaseSeen, rolls, minigames, gifts, duels } = await drive(page, undefined, () => ({
      tips: [0, 0, 1],
      skill: ['ipad', 'ipad'],
      shot: (n) => shoot(page, `trial-${n}`, true),
    }))

    expect(phaseSeen).toBe('Finished')
    expect(rolls).toBe(10)
    expect(minigames).toBe(2)
    expect(duels).toBe(1)
    expect(gifts).toBe(5)
    await expect(page.getByText('Siegerehrung')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Rangliste' }).getByRole('listitem')).toHaveCount(5)
    await expect(page.getByText(/Sechsen: \d+/).first()).toBeVisible()
    await shoot(page, 'finale-results')
    await btn(page, 'Zur Startseite').click()
    await expect(page).toHaveURL(/\/(\?.*)?$/)
  })

  test('„Neues Spiel“ asks for confirmation while a game is running', async ({ page, browser }) => {
    await newMainGame(page)
    await shoot(page, 'lobby')
    // Edit one name and swap a figure, then start.
    await page.getByLabel('Name Platz 1').fill('Opa')
    await page.getByRole('radiogroup', { name: 'Figur für Opa' }).getByRole('radio', { name: 'Elf' }).click()
    await btn(page, "Los geht's!").click()
    await expect(page.getByText('Opa ist dran')).toBeVisible()
    const sessionBefore = (await (await page.request.get('/api/sessions/main')).json()).sessionId as string

    await page.goto('/?fallback=1')
    await expect(btn(page, 'Fortsetzen')).toBeVisible()
    await btn(page, 'Neues Spiel').click()
    await expect(page.getByText('Es läuft schon ein Spiel. Wirklich ein neues Spiel beginnen? Das alte bleibt gespeichert.')).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/table-start-confirm-1180x820.png` })
    await btn(page, 'Abbrechen').click()
    await expect(page.getByRole('alertdialog')).toBeHidden()
    expect((await (await page.request.get('/api/sessions/main')).json()).sessionId).toBe(sessionBefore)

    // Another device sees the running game but cannot continue it.
    const other = await browser.newPage()
    await other.goto('/')
    await expect(other.getByText(/Nur das iPad, auf dem es begonnen hat/)).toBeVisible()
    await expect(other.getByRole('button', { name: 'Fortsetzen' })).toHaveCount(0)
    await other.close()

    await btn(page, 'Neues Spiel').click()
    await btn(page, 'Ja, neues Spiel').click()
    await expect(page.getByRole('heading', { name: 'Wer spielt mit?' })).toBeVisible()
    expect((await (await page.request.get('/api/sessions/main')).json()).sessionId).not.toBe(sessionBefore)
  })

  test('reload in the middle of a turn shows the same state (Fortsetzen)', async ({ page }) => {
    // Count AudioContexts: under automation the game must never create one (TU-10).
    await page.addInitScript(() => {
      const w = window as unknown as { __audioContexts: number; AudioContext: typeof AudioContext }
      w.__audioContexts = 0
      const Original = w.AudioContext
      w.AudioContext = class extends Original {
        constructor(o?: AudioContextOptions) {
          super(o)
          w.__audioContexts++
        }
      }
    })
    const soundLog = () => page.evaluate(() => ((window as unknown as { __soundLog?: { sound: string }[] }).__soundLog ?? []).map((c) => c.sound))
    await newMainGame(page)
    await act(page, "Los geht's!")
    await act(page, 'Würfeln')
    await expect(board(page)).toHaveAttribute('data-phase', 'ResolveField')
    const version = await board(page).getAttribute('data-version')
    const panelText = await page.locator('.field .t-title').textContent()
    // TU-06: the roll is recorded with die and a field sound; 2D board = no hops.
    const cues = await soundLog()
    expect(cues).toEqual(expect.arrayContaining(['turn', 'dieShake', 'dieLand']))
    expect(cues.some((s) => s.startsWith('field'))).toBe(true)
    expect(cues).not.toContain('hop')
    expect(await page.evaluate(() => (window as unknown as { __audioContexts: number }).__audioContexts)).toBe(0)

    // TU-07: „Ton aus“ in the HUD survives a reload.
    const soundBtn = page.locator('.sound-btn')
    await expect(soundBtn).toHaveText('Ton an')
    await soundBtn.click()
    // TU-25: the carols have their own switch; the whole panel is visible.
    const music = page.getByRole('checkbox', { name: 'Weihnachtsmusik' })
    await expect(music).toBeChecked()
    await music.uncheck()
    // TU-38: the clock has its own level.
    await page.getByRole('slider', { name: 'Lautstärke der Uhr' }).fill('90')
    expect(await soundLog()).toContain('tick')
    expect((await page.getByRole('dialog', { name: 'Ton' }).boundingBox())!.height).toBeGreaterThan(250)
    await page.getByRole('dialog', { name: 'Ton' }).getByRole('button', { name: 'Ton aus', exact: true }).click()
    await expect(soundBtn).toHaveText('Ton aus')
    await btn(page, 'Fertig').click()

    await page.reload()
    await expect(board(page)).toHaveAttribute('data-version', version!)
    await expect(board(page)).toHaveAttribute('data-phase', 'ResolveField')
    await expect(page.locator('.field .t-title')).toHaveText(panelText!)
    await expect(page.locator('.sound-btn')).toHaveText('Ton aus')
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('merryroll.sound.board')!).music)).toBe(false)
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('merryroll.sound.board')!).clockVolume)).toBe(0.9)
    // The first view after a reload is silent.
    expect(await soundLog()).toEqual([])

    await page.goto('/?fallback=1')
    await btn(page, 'Fortsetzen').click()
    await expect(board(page)).toHaveAttribute('data-version', version!)
    await expect(page.locator('.field .t-title')).toHaveText(panelText!)
  })

  // SwiftShader renders so slowly that Playwright's stability checks time out: dispatch clicks directly.
  test('3D board renders live state and the phone panel opens', async ({ page }) => {
    test.setTimeout(420_000)
    page.setDefaultTimeout(60_000)
    await page.goto('/')
    await btn(page, 'Proberunde').dispatchEvent('click')
    // Connecting plus building the 3D scene in software rendering can take >10 s when the Pi is busy.
    await expect(page.locator('canvas.board3d')).toBeVisible({ timeout: 45_000 })
    await page.waitForTimeout(4000)
    for (const s of SIZES) {
      await page.setViewportSize(s)
      await page.waitForTimeout(2500)
      await page.screenshot({ path: `${SHOTS}/table-3d-await-${s.width}x${s.height}.png` })
    }
    await btn(page, 'Würfeln').dispatchEvent('click')
    // Either the roll animation runs (skippable) or the field panel is already there.
    const skip = btn(page, 'Überspringen').and(page.locator('.rolling button'))
    await expect(skip.or(page.locator('.field')).first()).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/table-3d-rolling-1024x768.png` })
    if (await skip.isVisible()) await skip.dispatchEvent('click').catch(() => undefined)
    await expect(page.locator('.field')).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/table-3d-field-1024x768.png` })

    await btn(page, 'Handys verbinden').dispatchEvent('click')
    await expect(page.getByRole('heading', { name: 'Handys verbinden' })).toBeVisible()
    await expect(page.locator('.qr svg')).toBeVisible()
    await expect(page.locator('.code')).toHaveText(/^[A-Z0-9]{6}$/)
    await page.screenshot({ path: `${SHOTS}/table-join-1024x768.png` })
    await btn(page, 'Schließen').dispatchEvent('click')

    await btn(page, 'Pause').dispatchEvent('click')
    await expect(page.getByRole('heading', { name: 'Pause' })).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/table-pause-1024x768.png` })
    await btn(page, 'Weiterspielen').dispatchEvent('click')
    await expect(page.locator('.field')).toBeVisible()
  })

  test('„Wer würde eher …?“ with phone-less votes and paper totals', async ({ page }) => {
    test.setTimeout(300_000)
    await newMainGame(page)
    await act(page, "Los geht's!")
    // Main game: minigame 1 = Schätzfrage, 2 = Schneeballduell, 3 = Wer würde eher …? (stage 2, round 1).
    const atWouldRather = async () => (await phase(page)) === 'GroupInput' && (await btn(page, 'Stimmen auf Papier').isVisible())
    await drive(page, atWouldRather)
    expect(await atWouldRather()).toBe(true)

    // Two people vote at the iPad (secret: only the status is shown) ...
    for (const i of [0, 1]) {
      await page.getByRole('button', { name: /^Für .+ eintragen$/ }).nth(i).click()
      await page.getByRole('dialog').locator('.t-chooser button').nth(2).click()
      await shoot(page, 'wouldrather-entry')
      const before = await board(page).getAttribute('data-version')
      await btn(page, 'Speichern').click()
      await settled(page, before)
    }
    await expect(page.getByText('2 von 5 abgegeben')).toBeVisible()
    await expect(page.locator('.t-badge.ok')).toHaveCount(2)

    // ... then the table switches to paper: totals per person, winners picked by hand.
    await btn(page, 'Stimmen auf Papier').click()
    await btn(page, /Eine Stimme mehr für/).nth(2).click()
    await btn(page, /Eine Stimme mehr für/).nth(2).click()
    await btn(page, /Eine Stimme mehr für/).nth(0).click()
    await shoot(page, 'wouldrather-paper')
    await act(page, 'Stimmen speichern')
    await expect(page.getByText(/Jetzt die Gewinner antippen/)).toBeVisible()
    // Nobody picked yet: the iPad asks first, cancelling changes nothing (TU-28).
    await expect(page.getByText('Noch niemand gewählt')).toBeVisible()
    await btn(page, 'Auflösen').click()
    const ask = page.getByRole('alertdialog', { name: 'Noch keine Gewinner gewählt' })
    await expect(ask).toBeVisible()
    await shoot(page, 'wouldrather-no-winner')
    await ask.getByRole('button', { name: 'Abbrechen' }).click()
    await expect(ask).toHaveCount(0)
    await expect(board(page)).toHaveAttribute('data-phase', 'GroupInput')
    // Check each tap landed, so a flaky run points at the exact tap instead of the reveal text.
    for (const i of [0, 1]) {
      const winner = page.getByRole('button', { name: /gewinnt$/ }).nth(i)
      await winner.click()
      await expect(winner).toHaveAttribute('aria-pressed', 'true')
    }
    await expect(page.getByRole('button', { name: /gewinnt$/, pressed: true })).toHaveCount(2)
    await expect(page.getByText('2 Gewinner gewählt')).toBeVisible()
    await act(page, 'Auflösen')

    await expect(board(page)).toHaveAttribute('data-phase', 'GroupReveal')
    // A snowstorm on the way here doubles the minigame.
    const eachWins = (await page.getByText('doppelt durch Schneesturm').count()) ? /je \+4 Sterne/ : /je \+2 Sterne/
    const totals = page.getByRole('list', { name: 'Stimmen' })
    await expect(totals.getByRole('listitem')).toHaveCount(2)
    await expect(totals.getByRole('listitem').first()).toContainText('2 Stimmen')
    await expect(page.getByText(eachWins)).toBeVisible()
    await shoot(page, 'wouldrather-reveal')

    // Correction: back to input keeps the game in the same minigame.
    await act(page, 'Zurück zur Eingabe')
    await expect(board(page)).toHaveAttribute('data-phase', 'GroupInput')
    // The iPad still knows the paper totals and the chosen winners.
    const winnerBtn = (i: number) => page.getByRole('button', { name: /gewinnt$/ }).nth(i)
    await expect(winnerBtn(0)).toHaveAttribute('aria-pressed', 'true')
    await expect(winnerBtn(1)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.votes').nth(2)).toContainText('2')
    await winnerBtn(0).click()
    await act(page, 'Auflösen')
    await expect(page.getByText(eachWins)).toHaveCount(0)
    await act(page, 'Sterne vergeben')
    // Stage 2 continues with round 2.
    await expect(board(page)).toHaveAttribute('data-phase', 'AwaitRoll')
  })

  test('Reaktionsduell on the split iPad, with escape hatch and correction', async ({ page }) => {
    test.setTimeout(420_000)
    await newMainGame(page)
    await act(page, "Los geht's!")
    // Minigame 4 is the Schneeball-Zielwurf; „Anderes Duell“ in the intro swaps it for the reaction duel (TU-19).
    const atTargetThrow = async () =>
      (await phase(page)) === 'MinigameIntro' && (await page.getByRole('heading', { name: 'Schneeball-Zielwurf' }).isVisible())
    const before = await drive(page, atTargetThrow)
    expect(before.minigames).toBe(3)
    expect(await atTargetThrow()).toBe(true)
    await btn(page, 'Anderes Duell').click()
    await shoot(page, 'swap-duel-dialog', true)
    const vSwap = await board(page).getAttribute('data-version')
    await page.getByTestId('swap-to-ReactionDuel').click()
    await settled(page, vSwap)
    await expect(page.getByRole('heading', { name: 'Reaktionsduell' })).toBeVisible()
    await shoot(page, 'reaction-intro', true)
    await act(page, 'Weiter zu den Tipps')

    // Nobody has a phone: the iPad splits without asking.
    await expect(page.getByText(/kein Handy – beide spielen am iPad/)).toBeVisible()
    await expect(btn(page, 'Am iPad spielen')).toHaveCount(0)
    const info = await playDuel(page, { tips: [1, 0, 1], reaction: ['leftEarly'], partial: true, shot: (n) => shoot(page, n, true) })
    expect(await phase(page)).toBe('GroupInput')
    // Round 1: the left half tapped too early, the right half wins.
    const split = page.getByRole('region', { name: 'Reaktionsduell am iPad' })
    await expect(page.getByTestId('reaction-half-0')).toContainText('Fehlstart')
    await expect(page.getByTestId('reaction-half-1')).toContainText(/\d+ ms/)
    await expect(split).toContainText('Stand 0 : 1')

    // Escape hatch: end without stars – then take it back.
    await btn(split, 'Übersicht').click()
    await expect(split).toBeHidden()
    await expect(page.getByRole('list', { name: 'Runden' })).toContainText(`${info.duelists[0]} Fehlstart`)
    await btn(page, 'Ohne Wertung beenden').click()
    await act(page, 'Ja, ohne Wertung beenden')
    await expect(page.getByText('Duell ohne Wertung beendet.').first()).toBeVisible()
    await shoot(page, 'duel-cancelled')
    await act(page, 'Korrigieren')
    await expect(page.locator('.duel')).toHaveAttribute('data-stage', 'BetweenRounds')

    // Round 2 is restarted once, then the left half is faster twice: 2 : 1.
    const v = await board(page).getAttribute('data-version')
    // After the correction the halves show the last result again; start the next round there.
    await expect(split).toBeVisible()
    await btn(split, 'Nächste Runde').click()
    await settled(page, v)
    await expect(split).toHaveAttribute('data-stage', 'RoundOpen')
    const roundBefore = Number(await split.getAttribute('data-round'))
    await btn(split, 'Runde neu starten').click()
    await expect(split).toHaveAttribute('data-round', String(roundBefore + 1))
    await expect(page.getByTestId('reaction-half-1').locator('.big')).toHaveText('JETZT!', { timeout: 8000 })
    await page.getByTestId('reaction-half-0').tap()
    await page.waitForTimeout(200)
    await page.getByTestId('reaction-half-1').tap()
    await expect(split).toHaveAttribute('data-stage', 'BetweenRounds')
    await expect(split).toContainText('Stand 1 : 1')
    await btn(split, 'Nächste Runde').click()
    await expect(split).toHaveAttribute('data-stage', 'RoundOpen')
    await expect(page.getByTestId('reaction-half-0').locator('.big')).toHaveText('JETZT!', { timeout: 8000 })
    await page.getByTestId('reaction-half-0').tap()
    await page.waitForTimeout(200)
    await page.getByTestId('reaction-half-1').tap()

    await expect(board(page)).toHaveAttribute('data-phase', 'GroupReveal')
    await expect(page.locator('.reveal .headline')).toHaveText(`${info.duelists[0]} gewinnt das Duell!`)
    const rounds = page.getByRole('list', { name: 'Runden' })
    await expect(rounds).toContainText('Fehlstart')
    await expect(rounds).toContainText('wurde neu gestartet')
    await expect(rounds.getByText(/ms – /)).toHaveCount(3)
    await shoot(page, 'reaction-reveal', true)
    // Tips [1, 0, 1]: only the second spectator was right.
    await confirmDuel(page, info, [1, 0, 1])
  })
})
