import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { installSoundUnlock } from './audio'
import './styles.css'

installSoundUnlock()
createApp(App).use(router).mount('#app')
