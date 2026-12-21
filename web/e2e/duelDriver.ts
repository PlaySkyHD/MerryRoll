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
  /** Stop after the planned rounds even if the duel is not decided yet. */
  partial?: boolean
  /** Called at interesting moments (intro is the caller's job). */
  shot?: (name: string) => Promise<void>
}

export interface DuelInfo {
  format: 'ReactionDuel' | 'SnowballDuel' | 'TableDuel'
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
    if (i === 0) await shot?.('reaction-wait')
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

/**
 * Plays the current duel from GroupInput (Tipping) to the reveal at the iPad only.
 * Returns the duel info for the caller's checks.
 */
export async function playDuel(page: Page, plan: DuelPlan = {}): Promise<DuelInfo> {
  const info = await duelInfo(page)
  await expect(page.locator('.duel')).toHaveAttribute('data-stage', 'Tipping')
  await setTips(page, info, plan.tips ?? [0, 0, 1])
  await plan.shot?.(`${info.format.toLowerCase()}-tips`)

  if (info.format === 'SnowballDuel') {
    await playSnowball(page, info, plan.snowball ?? [[{ peek: 'Links', throw: 'Oben' }, { peek: 'Oben', throw: 'Rechts' }]], plan.shot)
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
