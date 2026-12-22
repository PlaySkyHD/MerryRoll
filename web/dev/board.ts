/**
 * Dev-only stage for the 3D board: mock data, no server, not part of the build
 * (Vite only bundles index.html). Query: lights=0..5, gather=<field>, spread, reduced, debug,
 * gifts=5,6,5,6,5 (per seat), opened=0..n (everybody).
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
const board = createBoardScene(document.getElementById('c') as HTMLCanvasElement, {
  reducedMotion: q.has('reduced'),
  viewInsets: { top: 64, bottom: 172 },
})
board.setState(view, { instant: true })
Object.assign(window, { __board: board, __view: view })
