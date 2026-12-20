/**
 * 3D board scene (three.js + GSAP). Pure presentation, independent of Vue.
 * Import this module only via dynamic `import()` so three.js stays in its own
 * chunk and the controller route (/play) never downloads it.
 */
export { createBoardScene, CONTEXT_LOST_EVENT } from './scene'
export type { BoardScene, BoardSceneOptions, SetStateOptions, ViewInsets } from './scene'
