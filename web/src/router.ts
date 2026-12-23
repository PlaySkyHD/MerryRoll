import { createRouter, createWebHistory } from 'vue-router'
import StartView from './views/StartView.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'start', component: StartView },
    // Lazy: the board chunk (and, inside it, the three.js chunk) loads only on /board.
    { path: '/board', name: 'board', component: () => import('./views/BoardPage.vue') },
    { path: '/play', name: 'play', component: () => import('./views/PlayView.vue') },
    // Practice the skill games alone (TU-20); local only, no session.
    { path: '/ueben', name: 'practice', component: () => import('./views/PracticeView.vue') },
    // The game explained, optionally read aloud (TU-39); local only.
    { path: '/hilfe', name: 'help', component: () => import('./views/HelpView.vue') },
  ],
})
