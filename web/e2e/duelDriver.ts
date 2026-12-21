/**
 * Plays duels at the iPad only (TU-11 … TU-15): tips for the three spectators, snowball choices via the
 * protected hand-over, the split iPad for the reaction duel, the host decision for the table duel.
 * Shared by table.spec.ts and evening.spec.ts.
 */
import { expect, type Locator, type Page } from '@playwright/test'

type Spot = 'Links' | 'Rechts' | 'Oben'
export interface SnowballPick {
  peek: Spot
  throw: Spot
}
/** One snowball round: picks of the left (`seats[0]`) and right duelist. */
export type SnowballRound = [SnowballPick, SnowballPick]
/** One reaction round on the split iPad. */
export type ReactionRound = 'leftFaster' | 'rightFaster' | 'leftEarly' | 'rightEarly'

export interface DuelPlan {
  /** Tip of each spectator (in list order): index of the duelist (0 = left, 1 = right). */
  tips?: (0 | 1)[]
  snowball?: SnowballRound[]
  reaction?: ReactionRound[]
  /** Table duel: winner index or 'draw'. */
  table?: 0 | 1 | 'draw'
  /**
   * Skill duel per side (0 = left): a number = the host enters that total („Punkte eintragen“),
   * 'ipad' = the duelist plays the real game at the iPad (hand-over). Default: [18, 13].
   */
  skill?: [SkillSide, SkillSide]
  /** „Anderes Duell“ in the tipping stage before playing (then the plan for the new format applies). */
  swapTo?: 'ReactionDuel' | 'TableDuel' | 'TargetThrow' | 'CookieFlick' | 'BaublePong' | 'SledGolf' | 'SnowballDuel'
  /** Stop after the planned rounds even if the duel is not decided yet. */
  partial?: boolean
  /** Called at interesting moments (intro is the caller's job). */
  shot?: (name: string) => Promise<void>
}

/** `{ peek: n }` = open the real game at the iPad, check it renders, abort, then the host enters n points. */
export type SkillSide = number | 'ipad' | { peek: number }

export interface DuelInfo {
  format: 'ReactionDuel' | 'SnowballDuel' | 'TableDuel' | 'TargetThrow' | 'CookieFlick' | 'BaublePong' | 'SledGolf'
  duelists: [string, string]
  spectators: string[]
}

const board = (page: Page) => page.locator('.board-page')
const btn = (scope: Page | Locator, name: string | RegExp) => scope.getByRole('button', { name, exact: typeof name === 'string' })

async function settled(page: Page, before?: string | null) {
  if (before !== undefined) await expect(board(page)).not.toHaveAttribute('data-version', before ?? '')
  await expect(board(page)).toHaveAttribute('data-busy', 'false')
}

async function act(page: Page, target: Locator) {
  const before = await board(page).getAttribute('data-version')
  await target.click()
  await settled(page, before)
}

export async function duelInfo(page: Page): Promise<DuelInfo> {
  const panel = page.locator('.duel')
  await expect(panel).toBeVisible()
  const format = (await panel.getAttribute('data-format')) as DuelInfo['format']
  const duelists = (await panel.locator('.versus .name').allTextContents()).map((s) => s.trim()) as [string, string]
  const rows = panel.getByRole('list', { name: 'Tipps' }).getByRole('listitem')
  const spectators: string[] = []
  for (let i = 0; i < (await rows.count()); i++) spectators.push((await rows.nth(i).getAttribute('data-name')) ?? '')
  expect(spectators).toHaveLength(3)
  return { format, duelists, spectators }
}

/** Player stars from the strip, by seat. */
export async function stripStars(page: Page): Promise<number[]> {
  const chips = page.getByRole('list', { name: 'Spieler' }).getByRole('listitem')
  const out: number[] = []
  for (let i = 0; i < (await chips.count()); i++) {
    const label = await chips.nth(i).locator('.stat').first().getAttribute('aria-label')
    out.push(Number(label!.match(/\d+/)![0]))
  }
  return out
}

export async function stripNames(page: Page): Promise<string[]> {
  const chips = page.getByRole('list', { name: 'Spieler' }).getByRole('listitem')
  return (await chips.locator('.name').allTextContents()).map((s) => s.trim())
}

/** Host enters the tips for all spectators (TU-11). */
export async function setTips(page: Page, info: DuelInfo, tips: (0 | 1)[]) {
  for (const [i, spectator] of info.spectators.entries()) {
    const target = info.duelists[tips[i] ?? 0]!
    const b = btn(page, `${spectator} tippt auf ${target}`)
    await act(page, b)
    await expect(b).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText(`${spectator} tippt auf ${target}`, { exact: true })).toBeVisible()
  }
}

/** Protected hand-over: one duelist chooses in secret, then the iPad is covered again (TU-13). */
export async function snowballChoice(page: Page, name: string, pick: SnowballPick, shot?: (n: string) => Promise<void>) {
  await btn(page, `Für ${name} wählen`).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: `Gib das iPad an ${name}` })).toBeVisible()
  await shot?.('snowball-handover-guard')
  await btn(dialog, `Ich bin ${name} – wählen`).click()
  await btn(dialog, `Rauskommen ${pick.peek}`).click()
  await btn(dialog, `Werfen auf ${pick.throw}`).click()
  await shot?.('snowball-handover-pick')
  await act(page, btn(dialog, 'Festlegen'))
  await expect(dialog).toBeHidden()
  // Only the status is visible afterwards, never the choice.
  const row = page.getByRole('list', { name: 'Wahlen' }).getByRole('listitem').filter({ hasText: name })
  if (await page.getByRole('list', { name: 'Wahlen' }).isVisible()) {
    await expect(row.getByText('hat gewählt ✓')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Wahlen' })).not.toContainText(/Links|Rechts|Oben/)
  }
}

async function nextRound(page: Page) {
  const start = btn(page, 'Duell starten').or(btn(page, 'Nächste Runde').and(page.locator('.dock button')))
  await act(page, start.first())
}

/** Waits until the duel is in the reveal or between rounds. */
async function afterRound(page: Page) {
  await expect(async () => {
    const phase = await board(page).getAttribute('data-phase')
    const duel = page.locator('.duel')
    const stage = phase === 'GroupInput' && (await duel.count()) > 0 ? await duel.getAttribute('data-stage', { timeout: 1000 }) : null
    expect(phase === 'GroupReveal' || stage === 'BetweenRounds').toBe(true)
  }).toPass({ timeout: 15_000 })
  await settled(page)
}

async function playSnowball(page: Page, info: DuelInfo, rounds: SnowballRound[], shot?: (n: string) => Promise<void>) {
  for (const [i, [a, b]] of rounds.entries()) {
    await nextRound(page)
    await expect(page.locator('.duel')).toHaveAttribute('data-stage', 'RoundOpen')
    if (i === 0) await shot?.('snowball-round-open')
    await snowballChoice(page, info.duelists[0], a, i === 0 ? shot : undefined)
    if (i === 0) await shot?.('snowball-one-chosen')
    await snowballChoice(page, info.duelists[1], b)
    await afterRound(page)
    if ((await board(page).getAttribute('data-phase')) === 'GroupReveal') return
    // The round animation plays, then „Nächste Runde“ appears.
    const scene = page.locator('.duel .scene')
    await expect(scene).toBeVisible()
    if (i === 0) {
      await page.waitForTimeout(1300)
      await shot?.('snowball-animation')
    }
    await expect(btn(page, 'Nächste Runde')).toBeVisible({ timeout: 6000 })
    if (i === 0) await shot?.('snowball-between')
  }
}

async function waitGo(half: Locator) {
  // Only the big display: the hint below („erst bei „JETZT!“ tippen“) contains the word too.
  await expect(half.locator('.big')).toHaveText('JETZT!', { timeout: 8000 })
}

async function playReaction(page: Page, rounds: ReactionRound[], shot?: (n: string) => Promise<void>) {
  const split = page.getByRole('region', { name: 'Reaktionsduell am iPad' })
  const left = page.getByTestId('reaction-half-0')
  const right = page.getByTestId('reaction-half-1')
  for (const [i, r] of rounds.entries()) {
    const before = await board(page).getAttribute('data-version')
    if (await split.isVisible()) await btn(split, 'Nächste Runde').click()
    else await nextRound(page)
    await settled(page, before)
    await expect(split).toBeVisible()
    await expect(split).toHaveAttribute('data-stage', 'RoundOpen')
    await expect(left).toContainText('Warte …')
    // Screenshots take seconds on the Pi: before an early tap „JETZT!“ would already be there.
    if (i === 0 && !r.endsWith('Early')) await shot?.('reaction-wait')
    if (r === 'leftEarly' || r === 'rightEarly') {
      const early = r === 'leftEarly' ? left : right
      const late = r === 'leftEarly' ? right : left
      await early.tap()
      await expect(early).toContainText('Zu früh!')
      await waitGo(late)
      await late.tap()
    } else {
      const first = r === 'leftFaster' ? left : right
      const second = r === 'leftFaster' ? right : left
      await waitGo(first)
      if (i === 0) await shot?.('reaction-go')
      await first.tap()
      await page.waitForTimeout(250)
      await second.tap()
    }
    await afterRound(page)
    if ((await board(page).getAttribute('data-phase')) === 'GroupReveal') return
    await expect(split).toHaveAttribute('data-stage', 'BetweenRounds')
    await expect(split).toContainText(/ms|Fehlstart/)
    if (i === 0) await shot?.('reaction-result')
  }
}

const skillLane = (page: Page, name: string) => page.locator('[data-testid^="skill-lane-"]').filter({ hasText: name })

/** Host enters a skill duel total for one duelist (TU-18 „Punkte eintragen“). */
export async function enterSkillPoints(page: Page, name: string, points: number) {
  await skillLane(page, name).getByRole('button', { name: /^Punkte (eintragen|ändern)$/ }).click()
  const dialog = page.getByTestId('skill-score-dialog')
  await dialog.getByTestId('skill-score-input').fill(String(points))
  await act(page, dialog.getByTestId('skill-score-save'))
  await expect(dialog).toBeHidden()
}

/**
 * Plays the shown skill game until it reports the result: Schneeball-Zielwurf by swiping up
 * (slowly enough to count as a throw), any other game through the temporary placeholder.
 */
/**
 * A realistic flick on the field: pointer events dispatched inside the page every 15 ms over 150 ms
 * (Playwright's mouse moves arrive ~150 ms apart on the Pi, far slower than a finger).
 * `slope` = dx/dy, `height` = upward distance in field heights.
 */
export async function flick(field: Locator, slope: number, height: number) {
  await field.evaluate(
    async (el, { slope, height }) => {
      const r = el.getBoundingClientRect()
      const x0 = r.left + r.width / 2
      const y0 = r.top + r.height * 0.86
      const opts = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true })
      el.dispatchEvent(new PointerEvent('pointerdown', opts(x0, y0)))
      for (let k = 1; k <= 10; k++) {
        // Busy-wait instead of setTimeout: on the Pi, canvas frames delay timers so much that
        // the flick would read as far too slow. Holding the main thread keeps the 15 ms spacing.
        const until = performance.now() + 15
        while (performance.now() < until) {
          /* spin */
        }
        const dy = r.height * height * (k / 10)
        el.dispatchEvent(new PointerEvent('pointermove', opts(x0 + slope * dy, y0 - dy)))
      }
      const dy = r.height * height
      el.dispatchEvent(new PointerEvent('pointerup', opts(x0 + slope * dy, y0 - dy)))
    },
    { slope, height },
  )
}

/** Aim factor per throw (1 = perfect wind compensation) so the scores differ a bit. */
const aim = [1, 0.4, 1.6]

export async function playSkillGame(page: Page, attempts: number, from = 0, shell = 'skill-play') {
  const play = page.getByTestId(shell)
  await expect(play).toBeVisible()
  const game = await play.getAttribute('data-game')
  // The game is an async component: wait until it (or the placeholder) is mounted.
  await expect(play.getByTestId('target-throw').or(play.getByTestId('skill-placeholder-points'))).toBeVisible()
  for (let i = from; i < attempts; i++) {
    if ((await play.getByTestId('target-throw').count()) > 0 && game === 'targetThrow') {
      const field = play.getByTestId('target-throw')
      await expect(field).toHaveAttribute('data-phase', 'aim', { timeout: 8000 })
      // Aim against the wind like a person would (slope = −wind·drift/side, see targetThrow.ts PHYSICS).
      const label = (await play.getByTestId('target-throw-wind').textContent()) ?? ''
      const w = Number(label.match(/\d+,\d/)?.[0]?.replace(',', '.') ?? 0) * (label.includes('←') ? -1 : 1)
      // A busy Pi can stretch the in-page timers so much that the flick reads as too slow
      // („Etwas kräftiger …“, the game stays in aim) – then flick again like a person would.
      for (let tries = 0; ; tries++) {
        await flick(field, (-(w * 0.7) / 2.6) * (aim[i % aim.length] ?? 1), 0.36)
        try {
          await expect(field).toHaveAttribute('data-throw', String(i + 1), { timeout: 3000 })
          break
        } catch (e) {
          if ((await field.getAttribute('data-phase')) !== 'aim') {
            await expect(field).toHaveAttribute('data-throw', String(i + 1), { timeout: 8000 })
            break
          }
          if (tries >= 3) throw e
        }
      }
    } else {
      await play.getByTestId('skill-placeholder-points').fill(String(3 + i))
      await play.getByTestId('skill-placeholder-next').click()
    }
  }
}

async function playSkill(page: Page, info: DuelInfo, sides: [SkillSide, SkillSide], shot?: (n: string) => Promise<void>) {
  await nextRound(page)
  await expect(page.locator('.duel')).toHaveAttribute('data-stage', 'RoundOpen')
  await expect(page.getByTestId('skill-live')).toBeVisible()
  await shot?.('skill-live')
  const attempts = Number((await page.locator('.duel .title-row .t-badge').last().textContent())!.match(/\d+/)![0])
  for (const [i, side] of sides.entries()) {
    const name = info.duelists[i]!
    if (side === 'ipad') {
      await skillLane(page, name).getByRole('button', { name: 'Am iPad spielen' }).click()
      await btn(page, `${name} spielt jetzt`).click()
      await expect(page.getByTestId('skill-play-who')).toHaveText(`Es spielt: ${name}`)
      await playSkillGame(page, attempts)
      // The second result decides the duel: the reveal replaces the panel (and the overlay), so the
      // „fertig“ overlay may only flash – wait for it on the first player only.
      if (i === 0) {
        await expect(page.getByTestId('skill-play-done')).toBeVisible()
        await shot?.(`skill-handover-done-${i}`)
        await page.getByTestId('skill-play-close').click()
        await expect(page.getByTestId('skill-play')).toHaveCount(0)
        await expect(skillLane(page, name)).toContainText('fertig ✓')
      }
    } else if (typeof side === 'object') {
      await skillLane(page, name).getByRole('button', { name: 'Am iPad spielen' }).click()
      await btn(page, `${name} spielt jetzt`).click()
      const play = page.getByTestId('skill-play')
      // The real game (not the placeholder) is mounted and draws something.
      await expect(play.locator('canvas, svg').first()).toBeVisible({ timeout: 15_000 })
      await expect(play.getByTestId('skill-placeholder-points')).toHaveCount(0)
      await page.waitForTimeout(300)
      await shot?.(`skill-${(await play.getAttribute('data-game')) ?? 'game'}-ipad`)
      await play.getByTestId('skill-play-abort').click()
      await expect(page.getByTestId('skill-play')).toHaveCount(0)
      await enterSkillPoints(page, name, side.peek)
    } else {
      await enterSkillPoints(page, name, side)
    }
  }
}

/**
 * Plays the current duel from GroupInput (Tipping) to the reveal at the iPad only.
 * Returns the duel info for the caller's checks.
 */
export async function playDuel(page: Page, plan: DuelPlan = {}): Promise<DuelInfo> {
  const info = await duelInfo(page)
  await expect(page.locator('.duel')).toHaveAttribute('data-stage', 'Tipping')
  await setTips(page, info, plan.tips ?? [0, 0, 1])
  await plan.shot?.(`${info.format.toLowerCase()}-tips`)

  if (plan.swapTo) {
    await btn(page, 'Anderes Duell').click()
    await act(page, page.getByTestId(`swap-to-${plan.swapTo}`))
    await expect(page.locator('.duel')).toHaveAttribute('data-format', plan.swapTo)
    await expect(page.locator('.duel')).toHaveAttribute('data-stage', 'Tipping')
    info.format = plan.swapTo
    // Pairing and tips stay.
    for (const [i, spectator] of info.spectators.entries())
      await expect(btn(page, `${spectator} tippt auf ${info.duelists[(plan.tips ?? [0, 0, 1])[i] ?? 0]}`)).toHaveAttribute('aria-pressed', 'true')
  }

  if (info.format === 'SnowballDuel') {
    await playSnowball(page, info, plan.snowball ?? [[{ peek: 'Links', throw: 'Oben' }, { peek: 'Oben', throw: 'Rechts' }]], plan.shot)
  } else if (['TargetThrow', 'CookieFlick', 'BaublePong', 'SledGolf'].includes(info.format)) {
    await playSkill(page, info, plan.skill ?? [18, 13], plan.shot)
  } else if (info.format === 'ReactionDuel') {
    // Phones for both duelists: play on the iPad anyway.
    if (await btn(page, 'Am iPad spielen').isVisible()) await btn(page, 'Am iPad spielen').click()
    await playReaction(page, plan.reaction ?? ['leftFaster', 'leftFaster'], plan.shot)
  } else {
    await nextRound(page)
    await expect(page.locator('.duel')).toHaveAttribute('data-stage', 'RoundOpen')
    // Tips are locked once the duel started.
    await expect(page.getByRole('button', { name: / tippt auf / })).toHaveCount(0)
    await expect(page.getByRole('article', { name: 'Tischduell-Karte' })).toBeVisible()
    await plan.shot?.('tableduel')
    const t = plan.table ?? 0
    await act(page, t === 'draw' ? btn(page, 'Unentschieden') : btn(page, `${info.duelists[t]} gewinnt`))
  }
  if (!plan.partial) await expect(board(page)).toHaveAttribute('data-phase', 'GroupReveal')
  return info
}

/**
 * Checks the duel reveal against the plan's tips and confirms it; returns the expected star delta per name
 * (and verifies the strip afterwards).
 */
export async function confirmDuel(page: Page, info: DuelInfo, tips: (0 | 1)[] = [0, 0, 1]) {
  const headline = page.locator('.reveal .headline')
  const text = (await headline.textContent())!.trim()
  const names = await stripNames(page)
  const doubled = (await page.getByText('doppelt durch Schneesturm').count()) > 0
  const m = doubled ? 2 : 1
  const delta = new Map<string, number>()
  if (text === 'Unentschieden!') {
    for (const d of info.duelists) delta.set(d, 1 * m)
    await expect(page.locator('.reveal .winners')).toContainText('Unentschieden.')
  } else {
    const winner = text.replace(/ gewinnt das Duell!$/, '')
    expect(info.duelists).toContain(winner)
    delta.set(winner, 2 * m)
    for (const [i, s] of info.spectators.entries()) if (info.duelists[tips[i] ?? 0] === winner) delta.set(s, 1 * m)
    await expect(page.locator('.reveal .winners')).toContainText(`+${2 * m} ★ ${winner}`)
  }
  const before = await stripStars(page)
  await act(page, btn(page, 'Wertung bestätigen'))
  const after = await stripStars(page)
  for (const [seat, n] of names.entries()) expect(after[seat]! - before[seat]!, `stars of ${n}`).toBe(delta.get(n) ?? 0)
  return delta
}
