/**
 * The whole evening through the real UIs: one complete MAIN game (5 stages, 50 rolls, 10 minigames,
 * 5 Bescherungen, Missionen, Abschlussquiz, Siegerehrung) driven at the iPad (`/` → „Neues Spiel“),
 * with two phones (seats 1 and 3) joined via QR link / code. Seats 0, 2, 4 play on paper (iPad input).
 * Midway the iPad reloads and continues via „Fortsetzen“; one phone goes offline for a while.
 * All five duels are played at the iPad (tips by the host, snowball hand-over, skill duel points
 * entered by the host – one of them a draw –, and two skill duels swapped via „Anderes Duell“ for the
 * split-iPad reaction duel and the table duel).
 *
 * Uses the 2D board (`?fallback=1`) for speed – SwiftShader renders the 3D scene too slowly on the Pi.
 * EVENING_3D=1 plays the same evening on the 3D board with the real GPU (for a PC, not for the Pi), including
 * the grand finale; EVENING_RELOAD=0 leaves out the reload midway, so that memory is comparable throughout.
 * Step timings are automation timings (how long the clicks took), not a real-time claim for the evening.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { installProbe, readProbe, rendererName, takeSample, type Sample } from './boardProbe'
import { confirmDuel, playDuel, type DuelInfo, type DuelPlan } from './duelDriver'

const BOARD_3D = process.env.EVENING_3D === '1'
const RELOAD = process.env.EVENING_RELOAD !== '0'
const START = BOARD_3D ? '/' : '/?fallback=1'
if (BOARD_3D)
  test.use({
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
      args: ['--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
    },
  })

const SHOTS = process.env.EVENING_SHOTS ?? 'screenshots'
const TIMELINE_SHOTS = process.env.TIMELINE_SHOTS ?? '/tmp/merryroll-timeline'
mkdirSync(SHOTS, { recursive: true })

const GIFTS = [5, 6, 5, 6, 5] as const
const PHONE_SEATS = [1, 3] as const
const PAPER_SEATS = [0, 2, 4] as const
/** Fixed minigame order (MG-07): one group game and one duel per stage. */
const ORDER = [
  'Estimate',
  'SnowballDuel',
  'WouldRather',
  'TargetThrow',
  'Pantomime',
  'CookieFlick',
  'Estimate',
  'BaublePong',
  'Pantomime',
  'SledGolf',
] as const
const isDuel = (f: string) => f.endsWith('Duel') || ['TargetThrow', 'CookieFlick', 'BaublePong', 'SledGolf'].includes(f)
/** Pantomime performer = PantomimesPlayed mod 5: minigame 5 → seat 0, minigame 9 → seat 1. */
const PERFORMER: Record<number, number> = { 5: 0, 9: 1 }
/**
 * How each duel is played at the iPad (minigame number → plan). Minigame 6 ends in a draw (equal points);
 * minigames 8 and 10 are swapped via „Anderes Duell“ for the reaction duel and the table duel.
 */
const DUEL_PLANS: Record<number, DuelPlan> = {
  2: {
    tips: [0, 0, 1],
    snowball: [
      [{ peek: 'Links', throw: 'Oben' }, { peek: 'Links', throw: 'Rechts' }],
      [{ peek: 'Oben', throw: 'Links' }, { peek: 'Links', throw: 'Rechts' }],
    ],
  },
  // Zielwurf is played for real in skill.spec; here „Anderes Duell“ swaps it for the reaction duel.
  4: { tips: [1, 1, 0], swapTo: 'ReactionDuel', reaction: ['rightFaster', 'rightFaster'] },
  // The other three real games are opened once at the iPad, then the host enters the points.
  6: { tips: [0, 1, 1], skill: [{ peek: 7 }, 7] },
  8: { tips: [1, 0, 0], skill: [{ peek: 4 }, 2] },
  10: { tips: [0, 1, 0], skill: [{ peek: 6 }, 3] },
}

const board = (page: Page) => page.locator('.board-page')
const phase = (page: Page) => board(page).getAttribute('data-phase')
const btn = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })

async function settled(page: Page, previousVersion?: string | null) {
  if (previousVersion !== undefined) await expect(board(page)).not.toHaveAttribute('data-version', previousVersion ?? '')
  await expect(board(page)).toHaveAttribute('data-busy', 'false')
}

/** Click and wait until the server applied the command. */
async function act(page: Page, target: string | RegExp | Locator) {
  const before = await board(page).getAttribute('data-version')
  await (typeof target === 'string' || target instanceof RegExp ? btn(page, target) : target).click()
  await settled(page, before)
}

/** Panels must stay inside the viewport, between top bar and player strip, without clipped/small buttons. */
async function expectLayoutOk(page: Page, label: string) {
  const problems = await page.evaluate(() => {
    const out: string[] = []
    const vw = window.innerWidth
    const vh = window.innerHeight
    const top = document.querySelector('.hud.top')?.getBoundingClientRect()
    const strip = document.querySelector('.hud.bottom .players')?.getBoundingClientRect()
    for (const p of document.querySelectorAll('.dock > *, .t-modal-backdrop > .t-panel')) {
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
    return out
  })
  expect(problems, label).toEqual([])
}

/** iPad screenshot (1366×1024) with layout check; each name only once. */
const shotsTaken = new Set<string>()
async function shot(page: Page, name: string) {
  if (shotsTaken.has(name)) return
  shotsTaken.add(name)
  await expectLayoutOk(page, name)
  await page.screenshot({ path: `${SHOTS}/evening-${name}.png` })
}

/** Phone screenshot; the page content must fit the phone width (no horizontal scrolling). */
async function phoneShot(p: Phone, name: string) {
  const overflow = await p.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `phone ${p.seat} ${name} horizontal overflow`).toBeLessThanOrEqual(0)
  await p.page.screenshot({ path: `${SHOTS}/evening-phone${p.seat}-${name}.png` })
}

class StepTimer {
  private started = new Map<string, number>()
  readonly done: { step: string; seconds: number }[] = []
  start(step: string) {
    this.started.set(step, Date.now())
  }
  stop(step: string) {
    const t = this.started.get(step)
    if (t === undefined) return
    this.started.delete(step)
    this.done.push({ step, seconds: Math.round((Date.now() - t) / 100) / 10 })
  }
}

interface Phone {
  seat: number
  context: BrowserContext
  page: Page
}

/** Real family phones: iPhone SE (375×667) on seat 1, iPhone 16 Pro Max (440×956) on seat 3. */
const PHONE_SIZES: Record<number, { width: number; height: number; scale: number }> = {
  1: { width: 375, height: 667, scale: 2 },
  3: { width: 440, height: 956, scale: 3 },
}

async function newPhone(browser: Browser, baseURL: string, seat: number): Promise<Phone> {
  const size = PHONE_SIZES[seat]!
  const context = await browser.newContext({
    baseURL,
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.scale,
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
  })
  return { seat, context, page: await context.newPage() }
}

/** Phone answers the pending input: a number (estimate) or a choice index (vote / quiz). */
async function phoneAnswer(p: Phone, answer: { number: string } | { choice: number }) {
  const pg = p.page
  await expect(pg.getByTestId('phone-input')).toBeVisible()
  if ('number' in answer) await pg.getByTestId('estimate').fill(answer.number)
  else await pg.getByTestId(`choice-${answer.choice}`).click()
  await pg.getByTestId('submit').click()
  await expect(pg.getByTestId('submitted')).toBeVisible()
}

test.describe('Heiligabend', () => {
  // The family iPad: iPad Pro 12.9" (4th gen), landscape.
  test.use({ viewport: { width: 1366, height: 1024 } })

  test('a complete main evening with two phones, reload and an offline phone', async ({ page, browser, baseURL }) => {
    test.setTimeout(45 * 60_000)
    const timer = new StepTimer()
    timer.start('Gesamt')
    timer.start('Start + Lobby + Handys')

    const problems: string[] = []
    const samples: Sample[] = []
    if (BOARD_3D) {
      await installProbe(page)
      page.on('console', (m) => {
        // 404 of the start page = there is no main game yet.
        if (m.type() === 'error' && !m.location().url.endsWith('/api/sessions/main')) problems.push(`console: ${m.text()} ${m.location().url}`)
      })
      page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
    }

    // ---------- Start page → Neues Spiel → Lobby ----------
    await page.goto(START)
    if (BOARD_3D) {
      const gpu = await rendererName(page)
      console.log(`3D-Brett auf: ${gpu}`)
      expect(gpu, 'hardware WebGL').not.toMatch(/SwiftShader|llvmpipe|Basic Render|^none$/i)
    }
    await btn(page, 'Neues Spiel').click()
    const confirmNew = btn(page, 'Ja, neues Spiel')
    const lobby = page.getByRole('heading', { name: 'Wer spielt mit?' })
    await expect(confirmNew.or(lobby)).toBeVisible()
    if (await confirmNew.isVisible()) await confirmNew.click()
    await expect(lobby).toBeVisible()

    const names: string[] = []
    for (let i = 0; i < 5; i++) names.push(await page.getByLabel(`Name Platz ${i + 1}`).inputValue())
    expect(new Set(names).size).toBe(5)
    const name = (seat: number) => names[seat]!

    for (const [i, want] of GIFTS.entries()) {
      const group = page.getByRole('group', { name: `Geschenke für ${name(i)}` })
      for (let guard = 0; guard < 4; guard++) {
        const have = Number((await group.locator('.count').textContent())?.match(/\d+/)?.[0])
        if (have === want) break
        await btn(group, have < want ? `Ein Geschenk mehr für ${name(i)}` : `Ein Geschenk weniger für ${name(i)}`).click()
      }
      await expect(group.locator('.count')).toContainText(String(want))
    }
    await page.locator('.missions input').check()
    await shot(page, 'lobby')

    // „Handys verbinden“ saves the setup and shows QR + code.
    await act(page, 'Handys verbinden')
    const joinDialog = page.getByRole('dialog', { name: 'Handys verbinden' })
    await expect(joinDialog).toBeVisible()
    const qr = joinDialog.getByRole('img', { name: /^QR-Code für / })
    await expect(qr).toBeVisible()
    const qrLabel = await qr.getAttribute('aria-label')
    const joinUrl = new URL(qrLabel!.replace(/^QR-Code für /, ''))
    const code = (await joinDialog.locator('.code').textContent())!.trim()
    expect(code).toMatch(/^[A-Z0-9]{6}$/)
    expect(joinUrl.searchParams.get('code')).toBe(code)

    const phones = [await newPhone(browser, baseURL!, 1), await newPhone(browser, baseURL!, 3)] as const
    const [p1, p3] = phones
    const phoneOf = (seat: number) => phones.find((p) => p.seat === seat)!
    // Seat 1: the QR link (same path/query, against the test server).
    await p1.page.goto(`${joinUrl.pathname}${joinUrl.search}`)
    await p1.page.getByTestId(`seat-1`).click()
    // Seat 3: types the code.
    await p3.page.goto('/play')
    await p3.page.getByTestId('join-code').fill(code.toLowerCase())
    await p3.page.getByTestId('join-code-submit').click()
    await p3.page.getByTestId('seat-3').click()
    for (const p of phones) {
      await expect(p.page.getByTestId('my-name')).toHaveText(name(p.seat))
      await expect(p.page.getByTestId('conn-dot')).toHaveClass(/online/)
      await expect(p.page.getByTestId('waiting-title')).toHaveText('Gleich geht’s los')
    }
    await expect(joinDialog.locator('.t-badge.ok')).toHaveCount(2)
    await shot(page, 'join')
    for (const p of phones) await phoneShot(p, 'waiting')
    await btn(joinDialog, 'Schließen').click()
    await expect(joinDialog).toBeHidden()

    await act(page, "Los geht's!")
    timer.stop('Start + Lobby + Handys')

    // Phones: own gift count and the own mission (only).
    for (const p of phones) {
      await expect(p.page.getByText(`Geschenke 0/${GIFTS[p.seat]}`)).toBeVisible()
      await expect(p.page.getByTestId('mission')).toBeVisible()
    }

    // ---------- Play loop ----------
    const strip = page.getByRole('list', { name: 'Spieler' })
    const chip = (seat: number) => strip.getByRole('listitem').nth(seat)

    let rolls = 0
    let fields = 0
    let elfCount = 0
    let minigame = 0
    let quiz = 0
    let giftsConfirmed = 0
    let undone = false
    let reloaded = false
    let paused = false
    const giftsPerStage: number[] = []
    const sixes = [0, 0, 0, 0, 0]
    const elfGiven = [0, 0, 0, 0, 0]
    const quizCorrect = [0, 0, 0, 0, 0]
    const duelWins = [0, 0, 0, 0, 0]
    const tipsCorrect = [0, 0, 0, 0, 0]
    /** Expected timeline sentence per duel, e.g. „Papa gegen Mama: Papa gewinnt 1:0.“ (without the score). */
    const duelLines: string[] = []
    const outcomes: Record<string, number> = {}
    const count = (k: string) => (outcomes[k] = (outcomes[k] ?? 0) + 1)
    let expectedFinalStars: number[] | null = null
    /** Background expectations while seat 3's phone is offline (errors are collected, not thrown early). */
    let offline: { banner: Promise<unknown>; strip: Promise<unknown> } | null = null
    const later = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e)
    const onlinePhones = () => phones.filter((ph) => !(ph.seat === 3 && offline))
    let missionsSeen = 0
    let duelInfo: DuelInfo | null = null
    const duelResults: string[] = []

    const estimateValue = (seat: number) => String(50 + ((minigame * 37 + seat * 211) % 4000))

    for (let guard = 0; guard < 400; guard++) {
      await settled(page)
      const p = await phase(page)
      if (BOARD_3D) await expect(page.locator('canvas.board3d')).toHaveCount(1) // never fell back to 2D
      if (p === 'Finished') break

      switch (p) {
        case 'AwaitRoll': {
          const stage = Math.floor(rolls / 10) + 1
          const round = Math.floor((rolls % 10) / 5) + 1
          const seat = rolls % 5
          if (rolls % 10 === 0) timer.start(`Etappe ${stage}`)
          await expect(page.locator('.hud-title .sub')).toHaveText(`Etappe ${stage}/5 · Runde ${round}/2`)
          await expect(page.locator('.turn .name')).toHaveText(name(seat))
          await expect(chip(seat)).toHaveAttribute('aria-current', 'step')

          // Stage 2: seat 3's phone loses the network (until minigame 4).
          if (rolls === 10) {
            await p3.context.setOffline(true)
            timer.start('Handy offline (Etappe 2 bis Minispiel 4)')
            offline = {
              banner: later(
                expect(p3.page.getByTestId('offline-banner')).toHaveText('Keine Verbindung – verbinde neu …', {
                  timeout: 90_000,
                }),
              ),
              strip: later(expect(chip(3).getByRole('img', { name: 'Handy verbunden' })).toHaveCount(0, { timeout: 90_000 })),
            }
          }
          // Stage 4: a short pause.
          if (rolls === 31 && !paused) {
            paused = true
            await act(page, 'Pause')
            await expect(page.getByRole('heading', { name: 'Pause' })).toBeVisible()
            await expect(p1.page.getByTestId('waiting-title')).toHaveText('Pause')
            await act(page, 'Weiterspielen')
            await expect(page.locator('.turn .name')).toHaveText(name(seat))
          }
          await shot(page, 'roll')
          if (BOARD_3D && rolls % 5 === 0) samples.push(await takeSample(page, `Wurf ${rolls}`))
          await act(page, 'Würfeln')
          rolls++
          break
        }

        case 'ResolveField': {
          const seat = (rolls - 1) % 5
          const field = page.locator('.field')
          const kind = (await field.getAttribute('class'))?.match(/k-(\w+)/)?.[1] ?? 'unknown'
          const kicker = await field.locator('.t-kicker').innerText()
          const m = kicker.match(/(.+) hat eine (\d) gewürfelt/)
          expect(m, kicker).not.toBeNull()
          expect(m![1]).toBe(name(seat))
          const die = Number(m![2])
          if (die === 6) {
            sixes[seat]!++
            await expect(field.getByText('Sechs! +1 Bonusstern')).toBeVisible()
          }
          fields++
          await shot(page, `field-${kind.toLowerCase()}`)
          if (kind === 'Question') {
            const k = outcomes.Question ?? 0
            count('Question')
            if (await btn(page, 'Erzählt').isVisible()) {
              // „Erzähl mal“ card: nothing to judge, only „Erzählt“ or „Überspringen“.
              await act(page, k % 3 === 2 ? 'Überspringen' : 'Erzählt')
            } else if (k % 3 === 0) {
              if (await btn(page, 'Lösung zeigen').isVisible()) {
                await btn(page, 'Lösung zeigen').click()
                await expect(page.getByText('Lösung:')).toBeVisible()
              }
              await act(page, 'Richtig')
            } else if (k % 3 === 1) await act(page, 'Daneben')
            else await act(page, 'Überspringen')
          } else if (kind === 'Action') {
            count('Action')
            await act(page, (outcomes.Action ?? 0) % 2 === 1 ? 'Geschafft' : 'Überspringen')
          } else if (kind === 'Elf') {
            count('Elf')
            elfCount++
            if (elfCount % 5 === 0) {
              await act(page, 'Überspringen')
            } else {
              const others = [0, 1, 2, 3, 4].filter((s) => s !== seat)
              const target = others[elfCount % others.length]!
              await page.getByRole('group', { name: 'Person wählen' }).getByRole('button', { name: name(target), exact: true }).click()
              await act(page, `Stern an ${name(target)}`)
              elfGiven[seat]!++
            }
          } else {
            count(kind)
            await act(page, 'Weiter')
          }
          break
        }

        case 'MinigameIntro': {
          minigame++
          const format = ORDER[minigame - 1]!
          await expect(page.locator('.t-kicker').first()).toContainText(`Minispiel ${minigame}`)
          // Duels: the phone screens belong to the phone UI (CO-05 … CO-07) and are not checked here.
          for (const ph of isDuel(format) ? [] : onlinePhones()) {
            if (format === 'Pantomime' && ph.seat === PERFORMER[minigame]) continue
            await expect(ph.page.getByTestId('waiting-title')).toHaveText('Minispiel!')
          }
          // Minigame 4: seat 3's phone comes back.
          if (minigame === 4 && offline) {
            for (const err of [await offline.banner, await offline.strip]) if (err) throw err
            await p3.page.screenshot({ path: `${SHOTS}/evening-phone-offline.png` })
            await p3.context.setOffline(false)
            await expect(p3.page.getByTestId('offline-banner')).toBeHidden({ timeout: 60_000 })
            await expect(chip(3).getByRole('img', { name: 'Handy verbunden' })).toHaveCount(1, { timeout: 30_000 })
            offline = null
            timer.stop('Handy offline (Etappe 2 bis Minispiel 4)')
          }
          // Minigame 9: seat 1 performs the pantomime with the term on the own phone.
          if (minigame === 9) {
            const perf = p1.page.getByTestId('pantomime')
            await expect(perf).toContainText('Du bist dran mit Pantomime!')
            await perf.getByTestId('hold-toggle').click()
            await expect(perf.getByTestId('pantomime-term')).not.toBeEmpty()
          }
          await shot(page, `intro-${format.toLowerCase()}`)
          await act(page, isDuel(format) ? 'Weiter zu den Tipps' : 'Eingabe starten')
          break
        }

        case 'GroupInput': {
          const isQuiz = (await page.locator('.t-kicker').first().textContent())?.includes('Abschlussquiz') ?? false
          if (isQuiz) {
            quiz++
            await expect(page.locator('.t-kicker').first()).toContainText(`Frage ${quiz}`)
            const nOptions = await page.locator('.options li').count()
            expect(nOptions).toBeGreaterThan(1)
            for (const ph of phones) {
              await expect(ph.page.getByTestId('phone-input')).toContainText('Finalfrage')
              if (quiz === 1) await phoneShot(ph, 'quiz')
              await phoneAnswer(ph, { choice: (quiz + ph.seat) % nOptions })
            }
            for (const seat of PAPER_SEATS) {
              await enterOnIpad(page, name(seat), (d) => d.locator('.t-chooser button').nth((quiz + seat) % nOptions).click())
            }
            await expect(page.getByText('5 von 5 abgegeben')).toBeVisible()
            if (quiz === 1) await shot(page, 'quiz-input')
            await act(page, 'Auflösen')
            break
          }

          const format = ORDER[minigame - 1]!
          if (isDuel(format)) {
            await expect(page.locator('.duel')).toHaveAttribute('data-format', format) // before a possible swap
            duelInfo = await playDuel(page, { ...DUEL_PLANS[minigame], shot: (n) => shot(page, `duel-${n}`) })
          } else if (format === 'Estimate') {
            for (const ph of phones) {
              if (minigame === 1) {
                await expect(ph.page.getByTestId('estimate')).toBeVisible()
                await phoneShot(ph, 'estimate')
              }
              await phoneAnswer(ph, { number: estimateValue(ph.seat) })
            }
            // Minigame 7 (the last estimate): one paper player is missing – „Trotzdem auflösen“.
            const paper = minigame === 7 ? PAPER_SEATS.slice(0, 2) : PAPER_SEATS
            for (const seat of paper) {
              await enterOnIpad(page, name(seat), async (d) => {
                for (const digit of estimateValue(seat)) await btn(d, digit).click()
              })
            }
            const submitted = page.getByRole('list', { name: 'Abgaben' }).getByText('abgegeben ✓')
            await expect(submitted).toHaveCount(paper.length + phones.length)
            await shot(page, 'estimate-input')
            if (minigame === 7) {
              await btn(page, 'Auflösen').click()
              await expect(page.getByRole('alertdialog')).toContainText('Erst 4 von 5 haben abgegeben.')
              await act(page, 'Trotzdem auflösen')
            } else {
              await act(page, 'Auflösen')
            }
            await expect(page.getByRole('list', { name: 'Tipps' }).getByRole('listitem')).toHaveCount(paper.length + phones.length)
          } else if (format === 'WouldRather') {
            // (Paper votes with correction are covered in table.spec.ts.)
            // Minigame 3 falls into seat 3's offline time: the iPad enters that vote as well.
            const online = onlinePhones()
            for (const ph of online) {
              await expect(ph.page.getByTestId('choice-0')).toBeVisible()
              await phoneShot(ph, 'wouldrather')
              await phoneAnswer(ph, { choice: 2 })
            }
            const offlineSeats = phones.filter((ph) => !online.includes(ph)).map((ph) => ph.seat)
            for (const seat of [...PAPER_SEATS, ...offlineSeats]) {
              await enterOnIpad(page, name(seat), (d) => btn(d, name(seat === 2 ? 4 : 2)).click())
            }
            await expect(page.getByText('5 von 5 abgegeben')).toBeVisible()
            await act(page, 'Auflösen')
            // Votes: seat 2 gets 4, seat 4 gets 1 → all who voted for seat 2 win, but not seat 2 itself.
            const totals = page.getByRole('list', { name: 'Stimmen' }).getByRole('listitem')
            await expect(totals).toHaveCount(2)
            await expect(totals.filter({ hasText: name(2) })).toContainText('4 Stimmen')
            await expect(page.getByRole('status').filter({ hasText: 'Sterne:' })).toContainText(
              `${name(0)}, ${name(1)}, ${name(3)} und ${name(4)}`,
            )
          } else {
            await playPantomime(page, onlinePhones(), names, minigame, PERFORMER[minigame]!)
          }
          break
        }

        case 'GroupReveal': {
          const isQuiz = (await page.locator('.t-kicker').first().textContent())?.includes('Abschlussquiz') ?? false
          if (isQuiz) {
            await expect(page.getByText('Richtige Antwort:')).toBeVisible()
            const text = (await page.locator('.reveal .t-text').last().textContent()) ?? ''
            const right = [0, 1, 2, 3, 4].filter((s) => text.startsWith('Richtig:') && text.includes(name(s)))
            for (const s of right) quizCorrect[s]!++
            if (quiz === 3) {
              // Final stars = strip stars now + the quiz star of this question.
              expectedFinalStars = []
              for (let s = 0; s < 5; s++) {
                const label = await chip(s).locator('.stat').first().getAttribute('aria-label')
                expectedFinalStars.push(Number(label!.match(/\d+/)![0]) + (right.includes(s) ? 1 : 0))
              }
              await shot(page, 'quiz-reveal')
            }
            for (const ph of phones) await expect(ph.page.getByTestId('waiting-title')).toHaveText('Auflösung')
          }
          await shot(page, isQuiz ? 'quiz-reveal' : `reveal-${ORDER[minigame - 1]!.toLowerCase()}`)
          if (!isQuiz && duelInfo) {
            const headline = (await page.locator('.reveal .headline').textContent())!.trim()
            duelResults.push(headline)
            const versus = `${duelInfo.duelists[0]} gegen ${duelInfo.duelists[1]}`
            const won = headline.match(/^(.+) gewinnt das Duell!$/)?.[1]
            if (won) {
              const wi = duelInfo.duelists.indexOf(won)
              duelWins[names.indexOf(won)]!++
              const tips = DUEL_PLANS[minigame]!.tips ?? []
              duelInfo.spectators.forEach((spectator, i) => {
                if (tips[i] === wi) tipsCorrect[names.indexOf(spectator)]!++
              })
              duelLines.push(`${versus}: ${won} gewinnt`)
            } else {
              duelLines.push(`${versus}: Unentschieden.`)
            }
            await confirmDuel(page, duelInfo, DUEL_PLANS[minigame]!.tips)
            duelInfo = null
            break
          }
          await act(page, 'Sterne vergeben')
          break
        }

        case 'GiftOpening': {
          const panel = page.locator('section.gifts')
          const stage = Number((await panel.locator('.t-kicker').textContent())!.match(/Etappe (\d)/)![1])
          await expect(panel.locator('.lights')).toContainText(`Lichterketten ${stage}/5`)
          const total = stage === 5 ? 7 : 5
          await expect(panel.getByText(new RegExp(`\\d+ von ${total} geöffnet`))).toBeVisible()
          if (await btn(page, 'Geschenk geöffnet').isVisible()) {
            const opened = Number((await panel.locator('.count').textContent())!.match(/^(\d+)/)![1])
            if (opened === 1) await shot(page, 'gift')
            if (opened === 0) {
              // Rotating start: stage s begins at seat (s-1) mod 5.
              await expect(panel.getByRole('heading')).toHaveText(`${name((stage - 1) % 5)} öffnet ein Geschenk`)
              for (const ph of phones) await expect(ph.page.getByTestId('waiting-title')).toHaveText('Bescherung läuft')
            }
            if (stage === 1 && opened === 2 && !undone) {
              undone = true
              await act(page, 'Rückgängig')
              giftsConfirmed--
              await expect(panel.getByText(`1 von ${total} geöffnet`)).toBeVisible()
              break
            }
            if (RELOAD && stage === 3 && opened === 2 && !reloaded) {
              reloaded = true
              const version = await board(page).getAttribute('data-version')
              const heading = await panel.getByRole('heading').textContent()
              timer.start('Neuladen + Fortsetzen')
              await page.reload()
              await expect(board(page)).toHaveAttribute('data-version', version!)
              await page.goto(START)
              await btn(page, 'Fortsetzen').click()
              await expect(board(page)).toHaveAttribute('data-version', version!)
              await expect(board(page)).toHaveAttribute('data-phase', 'GiftOpening')
              await expect(panel.getByRole('heading')).toHaveText(heading!)
              await expect(panel.getByText(`2 von 5 geöffnet`)).toBeVisible()
              timer.stop('Neuladen + Fortsetzen')
              break
            }
            const seat = names.indexOf((await panel.getByRole('heading').textContent())!.replace(/ öffnet ein Geschenk$/, ''))
            const phone = phones.find((ph) => ph.seat === seat)
            const before = Number((await chip(seat).locator('.gifts').getAttribute('aria-label'))!.match(/^(\d+)/)![1])
            await act(page, 'Geschenk geöffnet')
            giftsConfirmed++
            await expect(chip(seat).locator('.gifts')).toHaveAttribute(
              'aria-label',
              `${before + 1} von ${GIFTS[seat]} Geschenken geöffnet`,
            )
            if (phone) await expect(phone.page.getByText(`Geschenke ${before + 1}/${GIFTS[seat]}`)).toBeVisible()
          } else {
            await expect(panel.getByText('Alle Geschenke dieser Runde sind offen!')).toBeVisible()
            await shot(page, 'gift-done')
            giftsPerStage.push(total)
            await act(page, stage === 5 ? 'Weiter zum Finale' : 'Weiter zur nächsten Etappe')
            timer.stop(`Etappe ${stage}`)
            if (stage === 5) timer.start('Finale')
          }
          break
        }

        case 'MissionReveal': {
          // All 27 gifts are open: 5/5, 6/6, 5/5, 6/6, 5/5.
          for (const [seat, n] of GIFTS.entries()) {
            await expect(chip(seat).locator('.gifts')).toHaveAttribute('aria-label', `${n} von ${n} Geschenken geöffnet`)
          }
          await shot(page, 'missions')
          for (const ph of phones) await expect(ph.page.getByTestId('waiting-title')).toHaveText('Missionen')
          for (let seat = 0; seat < 5; seat++) {
            await btn(page, `Mission von ${name(seat)} zeigen`).click()
            await expect(page.getByRole('heading', { name: `Nur ${name(seat)} schaut hin` })).toBeVisible()
            await btn(page, `Ich bin ${name(seat)} – zeigen`).click()
            const secret = page.locator('.handover .secret')
            await expect(secret).not.toBeEmpty()
            const mission = (await secret.textContent())!.trim()
            expect(mission).not.toBe(`${name(seat)} hat keine Mission.`)
            const phone = phones.find((ph) => ph.seat === seat)
            if (phone) {
              // The phone shows the same mission – only to its own seat.
              const box = phone.page.getByTestId('mission')
              await box.locator('summary').click()
              await box.getByTestId('hold-toggle').click()
              await expect(box.getByTestId('hold-secret')).toHaveText(mission)
              await box.getByTestId('hold-toggle').click()
            }
            await btn(page, 'Verdecken').click()
            await expect(page.locator('.handover')).toBeHidden()
            missionsSeen++
          }
          await act(page, 'Weiter zum Quiz')
          break
        }

        case 'FinalQuiz':
          for (const ph of phones) await expect(ph.page.getByTestId('waiting-title')).toHaveText('Großes Finale!')
          await act(page, 'Abschlussquiz starten')
          break

        default:
          throw new Error(`unexpected phase ${p}`)
      }
    }
    timer.stop('Finale')

    // ---------- Siegerehrung ----------
    await expect(board(page)).toHaveAttribute('data-phase', 'Finished')
    expect(rolls).toBe(50)
    expect(minigame).toBe(10)
    expect(quiz).toBe(3)
    expect(giftsConfirmed).toBe(27)
    expect(giftsPerStage).toEqual([5, 5, 5, 5, 7])
    expect(missionsSeen).toBe(5)
    // Five duels, one of them (Plätzchen-Schnippen, equal points) a draw.
    expect(duelResults).toHaveLength(5)
    expect(duelResults[2]).toBe('Unentschieden!')
    expect(duelResults.filter((r) => r.endsWith('gewinnt das Duell!'))).toHaveLength(4)
    expect(undone && (reloaded || !RELOAD) && paused).toBe(true)

    if (BOARD_3D) await watchFinale(page)

    await expect(page.getByText('Siegerehrung')).toBeVisible()
    const ranking = page.getByRole('list', { name: 'Rangliste' }).getByRole('listitem')
    await expect(ranking).toHaveCount(5)
    for (let seat = 0; seat < 5; seat++) {
      const row = ranking.filter({ has: page.locator('.name', { hasText: new RegExp(`^${name(seat)}$`) }) })
      await expect(row).toHaveCount(1)
      await expect(row).toContainText(`Sechsen: ${sixes[seat]}`)
      await expect(row).toContainText(`Wichtelsterne verschenkt: ${elfGiven[seat]}`)
      await expect(row).toContainText(`Quiz richtig: ${quizCorrect[seat]}`)
      await expect(row).toContainText(`Duellsiege: ${duelWins[seat]}`)
      await expect(row).toContainText(`Tipps richtig: ${tipsCorrect[seat]}`)
      await expect(row.locator('.stars')).toHaveText(`${expectedFinalStars![seat]} ★`)
    }
    const best = Math.max(...expectedFinalStars!)
    const winners = [0, 1, 2, 3, 4].filter((s) => expectedFinalStars![s] === best)
    await expect(page.locator('.results .headline')).toContainText(winners.length > 1 ? 'Gemeinsame Sieger' : 'Gewonnen hat')
    for (const w of winners) await expect(page.locator('.results .headline')).toContainText(name(w))
    for (const ph of phones) await expect(ph.page.getByTestId('waiting-title')).toHaveText('Siegerehrung')
    // TU-16: five duels, four with a winner; the compact rows do not wrap at 1366×1024.
    expect(duelWins.reduce((a, b) => a + b, 0)).toBe(4)
    for (const h of await ranking.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeLessThan(64)
    await expect(page.locator('.timeline')).toHaveCount(0)
    await shot(page, 'results')
    for (const p of phones) await phoneShot(p, 'results')

    if (BOARD_3D) await reloadAndReplayFinale(page)

    // ---------- Abendverlauf (TU-17, FR-07) ----------
    await btn(page, 'Ganzen Abend anzeigen').click()
    const timeline = page.locator('section.timeline')
    await expect(timeline.getByRole('heading', { name: 'Der ganze Abend' })).toBeVisible()
    await expect(timeline.locator('h4')).toHaveText(['Etappe 1', 'Etappe 2', 'Etappe 3', 'Etappe 4', 'Etappe 5', 'Finale'])
    const items = timeline.locator('li.item')
    // 50 turns + 10 minigames + 5 lights + 5 Bescherungen + 3 quiz questions.
    await expect(items).toHaveCount(73)
    await expect(items.first()).toContainText(`${name(0)} würfelt eine`)
    await expect(items.first()).toContainText('Start → Feld')
    await expect(timeline.locator('.ititle', { hasText: /^Bescherung$/ })).toHaveCount(5)
    // Minigame 4 was swapped to the table duel; the timeline shows what was played.
    await expect(timeline.locator('.ititle', { hasText: /^Minispiel 4: Reaktionsduell$/ })).toHaveCount(1)
    await expect(timeline.locator('.ititle', { hasText: /^Minispiel 10: Rodel-Golf$/ })).toHaveCount(1)
    for (const line of new Set(duelLines)) {
      await expect(timeline.locator('.itext', { hasText: line })).toHaveCount(duelLines.filter((l) => l === line).length)
    }
    await expect(timeline.locator('.itext', { hasText: 'Die 5. Lichterkette am Baum leuchtet.' })).toHaveCount(1)
    await expect(timeline.locator('.ititle', { hasText: /^Quizfrage \d$/ })).toHaveCount(3)
    // Every sixer shows its bonus star chip.
    expect(await timeline.locator('.itext', { hasText: 'Sechser-Bonus' }).count()).toBe(sixes.reduce((a, b) => a + b, 0))
    await expectLayoutOk(page, 'timeline')
    mkdirSync(TIMELINE_SHOTS, { recursive: true })
    await page.waitForTimeout(600) // smooth scroll into view
    await page.screenshot({ path: `${TIMELINE_SHOTS}/timeline-top.png` })
    await timeline.locator('h4', { hasText: 'Etappe 5' }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${TIMELINE_SHOTS}/timeline-stage5.png` })

    // Filter per person: only entries with Mama (seat 1); lights involve nobody in particular.
    const filter = timeline.getByRole('group', { name: 'Verlauf filtern' })
    await btn(filter, name(1)).click()
    await expect(btn(filter, name(1))).toHaveAttribute('aria-pressed', 'true')
    const filtered = await items.count()
    expect(filtered).toBeGreaterThan(10)
    expect(filtered).toBeLessThan(73)
    await expect(timeline.locator('.itext', { hasText: 'Lichterkette am Baum' })).toHaveCount(0)
    await timeline.locator('h4').first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${TIMELINE_SHOTS}/timeline-filter-${name(1)}.png` })
    await btn(filter, 'Alle').click()
    await expect(items).toHaveCount(73)

    await btn(page, 'Verlauf ausblenden').click()
    await expect(timeline).toHaveCount(0)

    if (BOARD_3D) {
      samples.push(await takeSample(page, 'Ende'))
      const probe = await readProbe(page)
      writeFileSync(`${SHOTS}/evening-3d.json`, JSON.stringify({ samples, probe, problems }, null, 2))
      for (const s of samples) console.log(`  ${s.at.padEnd(9)} ${JSON.stringify(s)}`)
      console.log(`  längste Sperre ${Math.round(probe.longestBusyMs)} ms, Kontextverluste ${probe.lost}`)
      expect(probe.lost).toBe(0)
      expect(problems).toEqual([])
    }

    await btn(page, 'Zur Startseite').click()
    await expect(page).toHaveURL(/\/(\?.*)?$/)
    await expect(page.getByRole('heading', { name: 'Markforts Weihnachtswelt' })).toBeVisible()
    await expect(btn(page, 'Neues Spiel')).toBeVisible()
    timer.stop('Gesamt')

    const report = { rolls, fields, outcomes, sixes, elfGiven, quizCorrect, duelWins, tipsCorrect, finalStars: expectedFinalStars, timings: timer.done }
    writeFileSync(`${SHOTS}/evening-timings.json`, JSON.stringify(report, null, 2))
    console.log('Abend-Automation (Sekunden):')
    for (const t of timer.done) console.log(`  ${t.step.padEnd(42)} ${t.seconds.toFixed(1)} s`)
    console.log(`  Felder: ${JSON.stringify(outcomes)}; Sechsen: ${sixes}; Wichtel: ${elfGiven}; Quiz: ${quizCorrect}`)
    test.info().annotations.push({ type: 'timings', description: JSON.stringify(timer.done) })

    for (const ph of phones) await ph.context.close()
  })
})

/** The ceremony of TU-32 runs to its own end on the 3D board, then the results open. */
async function watchFinale(page: Page) {
  const ceremony = page.locator('section.finale')
  await expect(board(page)).toHaveAttribute('data-finale', 'true')
  await expect(page.locator('.results')).toHaveCount(0)
  await expect(page.locator('.dock > *, .t-modal-backdrop, .hud.bottom')).toHaveCount(0) // nothing covers the board
  const { start } = (await readProbe(page)).finales.at(-1)!
  for (const second of [1.5, 3.6, 5.5, 7.5, 9.5]) {
    await page.waitForFunction((t) => performance.now() >= t, start + second * 1000)
    await expect(ceremony).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/evening-finale-${second}s.png` })
  }
  await expect(page.locator('.results')).toBeVisible({ timeout: 6000 })
  await expect(ceremony).toHaveCount(0)
  const shown = (await readProbe(page)).finales.at(-1)!
  console.log(`Finale: ${Math.round(shown.end - shown.start)} ms`)
  // By itself (10.8 s), not through the guard (12.3 s).
  expect(shown.end - shown.start).toBeGreaterThan(10_000)
  expect(shown.end - shown.start).toBeLessThan(12_000)
}

/** Reload during and after the ceremony: the results are there at once (TU-32); showing it again and skipping work. */
async function reloadAndReplayFinale(page: Page) {
  const again = btn(page, 'Finale nochmal ansehen')
  const results = page.locator('.results')
  for (const during of [true, false]) {
    if (during) {
      await again.click()
      await expect(board(page)).toHaveAttribute('data-finale', 'true')
      await page.waitForTimeout(4000)
      await page.screenshot({ path: `${SHOTS}/evening-finale-again.png` })
      await expect(board(page)).toHaveAttribute('data-finale', 'true')
    }
    await page.reload()
    await expect(results).toBeVisible()
    await expect(board(page)).toHaveAttribute('data-busy', 'false')
    expect((await readProbe(page)).finales).toEqual([])
  }
  await again.click()
  await expect(results).toHaveCount(0)
  await btn(page, 'Zur Siegerehrung').click()
  await expect(results).toBeVisible()
  await expect(board(page)).not.toHaveAttribute('data-finale', 'true')
}

/** Opens the paper entry for one person at the iPad, fills it and saves. */
async function enterOnIpad(page: Page, who: string, fill: (dialog: Locator) => Promise<unknown>) {
  await btn(page, `Für ${who} eintragen`).click()
  const dialog = page.getByRole('dialog', { name: `Für ${who} eintragen` })
  await expect(dialog).toBeVisible()
  await fill(dialog)
  const before = await board(page).getAttribute('data-version')
  await btn(dialog, 'Speichern').click()
  await expect(dialog).toBeHidden()
  await settled(page, before)
}

/**
 * Pantomime 5 / 9 with performer seat 0 / 1. Seat 0 uses the protected hand-over at the iPad, seat 1 has
 * the term on the phone (checked against the hand-over). Minigame 9 is not guessed.
 */
async function playPantomime(page: Page, phones: readonly Phone[], names: string[], minigame: number, performer: number) {
  await expect(page.getByRole('heading', { name: `Pantomime: ${names[performer]} stellt dar` })).toBeVisible()
  const phone = phones.find((p) => p.seat === performer)
  for (const p of phones) {
    if (p !== phone) {
      await expect(p.page.getByTestId('waiting-title')).toHaveText('Pantomime läuft')
      await expect(p.page.getByTestId('pantomime-term')).toHaveCount(0)
    }
  }

  await shot(page, 'pantomime')
  if (phone) await phoneShot(phone, 'pantomime')
  await btn(page, 'Begriff geheim zeigen').click()
  await expect(page.getByRole('heading', { name: `Nur ${names[performer]} schaut hin` })).toBeVisible()
  await shot(page, 'handover-guard')
  await btn(page, `Ich bin ${names[performer]} – zeigen`).click()
  const secret = page.locator('.handover .secret')
  await expect(secret).not.toHaveText('Kein Begriff verfügbar.')
  await expect(secret).not.toBeEmpty()
  if (phone) await expect(phone.page.getByTestId('pantomime-term')).toHaveText((await secret.textContent())!.trim())
  const term = (await secret.textContent())!.trim()
  await btn(page, 'Verdecken').click()
  // Nobody else's phone shows the term.
  for (const p of phones) if (p !== phone) expect(await p.page.content()).not.toContain(term)

  await act(page, 'Timer starten')
  await expect(btn(page, 'Timer anhalten')).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(page.getByRole('timer')).not.toHaveText('0:45')
  await act(page, 'Timer anhalten')
  await expect(btn(page, 'Timer fortsetzen')).toBeVisible()

  const chooser = page.getByRole('group', { name: 'Wer hat es erraten?' })
  const guesser = minigame === 5 ? 3 : null
  if (guesser === null) await btn(chooser, 'Nicht erraten').click()
  else await btn(chooser, names[guesser]!).click()
  await act(page, 'Auflösen')
  if (guesser === null) await expect(page.getByText('Diesmal nicht erraten.')).toBeVisible()
  else await expect(page.getByText(`${names[guesser]} hat die Pantomime von ${names[performer]} erraten.`)).toBeVisible()
  await expect(page.getByText(/^Begriff:/)).toBeVisible()
}
