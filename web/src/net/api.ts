/** REST calls (same origin). */
import type { Figure, Phase, SessionKind } from '../types/views'

export interface SessionInfo {
  sessionId: string
  kind: SessionKind
  phase: Phase
  version: number
  updatedAt: string
}

export interface CreatedSession {
  sessionId: string
  hostToken: string
  joinCode: string
  kind: SessionKind
}

export interface JoinInfo {
  joinUrl: string
  shortUrl: string
  joinCode: string
  qrSvg: string
  claimedSeats: number[]
  isLocalhost: boolean
}

export interface JoinSeats {
  sessionId: string
  seats: { seat: number; name: string; figure: Figure; taken: boolean }[]
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string | null,
    message: string,
  ) {
    super(message)
  }
}

async function call<T>(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Offline', 'Keine Verbindung zum Spielserver.')
  }
  if (res.status === 204) return undefined as T
  const data = (await res.json().catch(() => null)) as { error?: string; message?: string } | null
  if (!res.ok) throw new ApiError(res.status, data?.error ?? null, data?.message ?? `Fehler ${res.status}`)
  return data as T
}

export const api = {
  async getMain(): Promise<SessionInfo | null> {
    try {
      return await call<SessionInfo>('GET', '/api/sessions/main')
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null
      throw e
    }
  },
  secureAddress: () => call<{ url: string | null }>('GET', '/api/secure-address'),
  newGame: (replaceExisting: boolean) => call<CreatedSession>('POST', '/api/sessions', { replaceExisting }),
  newTrial: () => call<CreatedSession>('POST', '/api/sessions/trial'),
  joinInfo: (sessionId: string, hostToken: string) =>
    call<JoinInfo>('GET', `/api/sessions/${sessionId}/join-info`, undefined, { 'X-Host-Token': hostToken }),
  releaseSeat: (sessionId: string, hostToken: string, seat: number) =>
    call<void>('POST', `/api/sessions/${sessionId}/seats/${seat}/release`, undefined, { 'X-Host-Token': hostToken }),
  joinSeats: (code: string) => call<JoinSeats>('GET', `/api/join/${encodeURIComponent(code.trim().toUpperCase())}`),
  join: (code: string, seat: number) =>
    call<{ sessionId: string; deviceToken: string; seat: number }>('POST', '/api/join', { code: code.trim().toUpperCase(), seat }),
}
