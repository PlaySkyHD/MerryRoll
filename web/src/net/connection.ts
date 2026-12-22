/**
 * Realtime connection to the game hub for the board (host) or a controller (phone seat).
 *
 * - Attaches with the stored token and re-attaches after every reconnect (standby, WLAN hiccup).
 * - Commands carry a fresh commandId and the last known version; on transport errors the SAME
 *   envelope is retried, so the server returns the known outcome instead of applying twice.
 * - Exposes a tiny observable state so Vue (or tests) can subscribe.
 */
import * as signalR from '@microsoft/signalr'
import type { BoardView, HostSecretView, PlayerView } from '../types/views'
import type { LiveShot, ShotMessage } from '../components/skill/replay'
import { newCommandId, type CommandEnvelope, type CommandResult, type GameCommand } from './commands'

export type ConnectionStatus = 'connecting' | 'online' | 'offline' | 'unauthorized'

export type Role = { kind: 'board'; sessionId: string; hostToken: string } | { kind: 'controller'; sessionId: string; deviceToken: string }

export interface ConnectionState {
  status: ConnectionStatus
  board: BoardView | null
  player: PlayerView | null
  /** True while a command is in flight (buttons should be disabled). */
  busy: boolean
  lastError: string | null
}

/** Minimal hub surface so tests can inject a fake. */
export interface HubLike {
  start(): Promise<void>
  stop(): Promise<void>
  invoke<T>(method: string, ...args: unknown[]): Promise<T>
  /** Fire and forget. */
  send?(method: string, ...args: unknown[]): Promise<void>
  on(method: string, handler: (arg: never) => void): void
  onreconnecting(cb: () => void): void
  onreconnected(cb: () => void): void
  onclose(cb: () => void): void
  readonly state: string
}

export type HubFactory = () => HubLike

const alwaysRetry: signalR.IRetryPolicy = {
  nextRetryDelayInMilliseconds: (ctx) => Math.min(5000, 500 * 2 ** Math.min(ctx.previousRetryCount, 4)),
}

export const defaultHubFactory: HubFactory = () =>
  new signalR.HubConnectionBuilder()
    .withUrl('/hub')
    .withAutomaticReconnect(alwaysRetry)
    .configureLogging(signalR.LogLevel.Warning)
    .build() as unknown as HubLike

interface AttachResult {
  ok: boolean
  error: string | null
  seat: number | null
}

export class GameConnection {
  private hub: HubLike
  private listeners = new Set<(s: ConnectionState) => void>()
  private shotListeners = new Set<(s: LiveShot) => void>()
  private stopped = false
  private restartTimer: ReturnType<typeof setTimeout> | null = null
  readonly state: ConnectionState = { status: 'connecting', board: null, player: null, busy: false, lastError: null }

  constructor(
    private role: Role,
    factory: HubFactory = defaultHubFactory,
    private retryDelayMs = 1000,
  ) {
    this.hub = factory()
    this.hub.on('Board', (v: never) => this.patch({ board: v as BoardView }))
    this.hub.on('Player', (v: never) => this.patch({ player: v as PlayerView }))
    this.hub.on('Shot', (v: never) => {
      for (const l of this.shotListeners) l(v as LiveShot)
    })
    this.hub.onreconnecting(() => this.patch({ status: 'offline' }))
    this.hub.onreconnected(() => void this.attach())
    this.hub.onclose(() => {
      if (this.stopped) return
      this.patch({ status: 'offline' })
      this.scheduleRestart()
    })
  }

  subscribe(fn: (s: ConnectionState) => void): () => void {
    this.listeners.add(fn)
    fn(this.state)
    return () => this.listeners.delete(fn)
  }

  private patch(p: Partial<ConnectionState>) {
    Object.assign(this.state, p)
    for (const l of this.listeners) l(this.state)
  }

  async start(): Promise<void> {
    this.stopped = false
    try {
      if (this.hub.state === 'Disconnected') await this.hub.start()
      await this.attach()
    } catch {
      this.patch({ status: 'offline' })
      this.scheduleRestart()
    }
  }

  /** Call when the page becomes visible again (iOS may have killed the socket in standby). */
  wake(): void {
    if (!this.stopped && this.hub.state === 'Disconnected') void this.start()
  }

  private scheduleRestart() {
    if (this.stopped || this.restartTimer) return
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null
      void this.start()
    }, this.retryDelayMs)
  }

  private async attach(): Promise<void> {
    const r =
      this.role.kind === 'board'
        ? await this.hub.invoke<AttachResult>('AttachBoard', this.role.sessionId, this.role.hostToken)
        : await this.hub.invoke<AttachResult>('AttachController', this.role.sessionId, this.role.deviceToken)
    this.patch({ status: r.ok ? 'online' : 'unauthorized', lastError: r.ok ? null : r.error })
  }

  private get version(): number {
    return this.state.board?.version ?? this.state.player?.version ?? 0
  }

  async send(command: GameCommand, attempts = 3): Promise<CommandResult> {
    if (this.state.status !== 'online') {
      return { accepted: false, error: 'Offline', message: 'Keine Verbindung – bitte kurz warten.', version: this.version }
    }
    const envelope: CommandEnvelope = { commandId: newCommandId(), expectedVersion: this.version, command }
    this.patch({ busy: true, lastError: null })
    try {
      for (let i = 1; ; i++) {
        try {
          const result = await this.hub.invoke<CommandResult>('Send', envelope)
          if (!result.accepted && result.error !== 'StaleVersion') this.patch({ lastError: result.message })
          return result
        } catch {
          if (i >= attempts) {
            const msg = 'Keine Verbindung – bitte nochmal tippen.'
            this.patch({ lastError: msg })
            return { accepted: false, error: 'Offline', message: msg, version: this.version }
          }
          await this.waitOnline(10_000)
        }
      }
    } finally {
      this.patch({ busy: false })
    }
  }

  /** Live replay on the iPad (TU-33): cosmetic, so nobody waits for it and every problem is ignored. */
  shareShot(shot: ShotMessage): void {
    if (this.state.status !== 'online') return
    try {
      this.hub.send?.('ShareShot', shot).catch(() => undefined)
    } catch {
      /* the points take their own way */
    }
  }

  /** Board only: shots of both duelists as they happen. */
  onShot(fn: (s: LiveShot) => void): () => void {
    this.shotListeners.add(fn)
    return () => this.shotListeners.delete(fn)
  }

  async requestSecret(seat: number): Promise<HostSecretView | null> {
    return this.hub.invoke<HostSecretView | null>('RequestSecret', seat)
  }

  private waitOnline(timeoutMs: number): Promise<void> {
    if (this.state.status === 'online') return new Promise((r) => setTimeout(r, this.retryDelayMs))
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        off()
        resolve()
      }, timeoutMs)
      const off = this.subscribe((s) => {
        if (s.status === 'online') {
          clearTimeout(t)
          queueMicrotask(() => off())
          resolve()
        }
      })
    })
  }

  async stop(): Promise<void> {
    this.stopped = true
    if (this.restartTimer) clearTimeout(this.restartTimer)
    this.listeners.clear()
    this.shotListeners.clear()
    await this.hub.stop().catch(() => undefined)
  }
}
