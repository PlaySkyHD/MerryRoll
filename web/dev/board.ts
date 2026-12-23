/**
 * Dev-only stage for the 3D board: mock data, no server, not part of the build
 * (Vite only bundles index.html). Query: lights=0..5, gather=<field>, spread, reduced, debug,
 * gifts=5,6,5,6,5 (per seat), opened=0..n (everybody).
 * stars=20,25,18,20,9 sets the stars per seat instead and with them all ranks of the podium.
 * finale=1 plays the ceremony with title and results panel, winners=2,4 (seats 0..4) decides who wins,
 * finale=wait only prepares it (`__finale.start()`).
 * Driven by scripts/boardshots.mjs.
 */
import { createBoardScene } from '../src/board3d/scene'
import { createMockBoardView, mockGather } from '../src/dev/mockBoard'

const q = new URLSearchParams(location.search)
let view = { ...createMockBoardView(), lightsLit: Number(q.get('lights') ?? 2) }
if (q.has('gather')) view = mockGather(view, Number(q.get('gather')))
if (q.has('spread')) {
  view = { ...view, players: view.players.map((p, i) => ({ ...p, position: [0, 2, 22, 4, 20][i]! })) }
}
const gifts = q.get('gifts')?.split(',').map(Number)
if (gifts) {
  const opened = Number(q.get('opened') ?? 0)
  view = { ...view, players: view.players.map((p, i) => ({ ...p, giftsTotal: gifts[i]!, giftsOpened: Math.min(opened, gifts[i]!) })) }
}
if (q.has('finale')) void showFinale()
else showBoard()

async function showFinale() {
  const given = q.get('stars')?.split(',').map(Number)
  const top = given ? given.flatMap((s, i) => (s === Math.max(...given) ? [i] : [])) : null
  const winners = top ?? (q.get('winners') ?? '1').split(',').map(Number)
  const stars = given ?? view.players.map((p) => (winners.includes(p.seat) ? 23 : 12 + ((p.seat * 3) % 7)))
  const standings = view.players
    .map((p) => ({
      seat: p.seat,
      stars: stars[p.seat]!,
      rank: 1 + stars.filter((s) => s > stars[p.seat]!).length,
      sixes: 1 + (p.seat % 3),
      minigameWins: p.seat % 2,
      duelWins: (p.seat + 1) % 3,
      duelTipsCorrect: 2,
      elfStarsGiven: p.seat % 2,
      quizCorrect: 1,
    }))
    .sort((a, b) => a.rank - b.rank || a.seat - b.seat)
  view = { ...view, phase: 'Finished', activeSeat: null, turnId: null, results: { standings, winners, timeline: [] } }
  const [{ createApp }, { default: FinaleDemo }] = await Promise.all([import('vue'), import('./FinaleDemo.vue')])
  document.getElementById('c')!.remove()
  const root = document.body.appendChild(document.createElement('div'))
  createApp(FinaleDemo, { view }).mount(root)
}

function showBoard() {
  const board = createBoardScene(document.getElementById('c') as HTMLCanvasElement, {
    reducedMotion: q.has('reduced'),
    viewInsets: { top: 64, bottom: 172 },
  })
  board.setState(view, { instant: true })
  Object.assign(window, { __board: board, __view: view })
}
