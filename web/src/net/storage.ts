/** Credentials kept on the device. Host token = iPad (game master); device token = phone seat. */
import type { SessionKind } from '../types/views'

export interface HostCredentials {
  sessionId: string
  hostToken: string
  joinCode: string
  kind: SessionKind
}

export interface DeviceCredentials {
  sessionId: string
  deviceToken: string
  seat: number
  joinCode: string
}

const hostKey = (kind: SessionKind) => `merryroll.host.${kind.toLowerCase()}`
const DEVICE_KEY = 'merryroll.device'

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export const credentials = {
  getHost: (kind: SessionKind) => read<HostCredentials>(hostKey(kind)),
  setHost: (c: HostCredentials) => localStorage.setItem(hostKey(c.kind), JSON.stringify(c)),
  clearHost: (kind: SessionKind) => localStorage.removeItem(hostKey(kind)),
  getDevice: () => read<DeviceCredentials>(DEVICE_KEY),
  setDevice: (c: DeviceCredentials) => localStorage.setItem(DEVICE_KEY, JSON.stringify(c)),
  clearDevice: () => localStorage.removeItem(DEVICE_KEY),
}
