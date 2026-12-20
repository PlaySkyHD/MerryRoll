/**
 * 3D board scene (three.js + GSAP). Pure presentation, independent of Vue.
 * Import this module only via dynamic `import()` so three.js stays in its own
 * chunk and the controller route (/play) never downloads it.
 *
 * Optional: `BoardScene.setFocusInset(bottomPx)` tells the scene how many CSS px
 * an open bottom panel covers; the view then eases up just enough to keep the
 * active figure visible. Never calling it (or passing 0) keeps the regular
 * framing from `viewInsets`. Under `?debug` the scene logs renderer.info
 * (draw calls, triangles) every 2 s and exposes it as `window.__boardInfo`.
 */
export { createBoardScene, CONTEXT_LOST_EVENT } from './scene'
export type { BoardScene, BoardSceneOptions, SetStateOptions, ViewInsets } from './scene'
