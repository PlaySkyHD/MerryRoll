/** Vue wrapper: reactive connection state, auto start/stop, wake on visibility/online. */
import { onBeforeUnmount, onMounted, reactive } from 'vue'
import { GameConnection, type ConnectionState, type HubFactory, type Role } from './connection'

export function useGameConnection(role: Role, factory?: HubFactory) {
  const conn = new GameConnection(role, factory)
  const state = reactive<ConnectionState>({ ...conn.state })
  const off = conn.subscribe((s) => Object.assign(state, s))
  const wake = () => {
    if (document.visibilityState === 'visible') conn.wake()
  }
  onMounted(() => {
    void conn.start()
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    window.addEventListener('pageshow', wake)
  })
  onBeforeUnmount(() => {
    off()
    document.removeEventListener('visibilitychange', wake)
    window.removeEventListener('online', wake)
    window.removeEventListener('pageshow', wake)
    void conn.stop()
  })
  return { state, send: conn.send.bind(conn), requestSecret: conn.requestSecret.bind(conn), connection: conn }
}
