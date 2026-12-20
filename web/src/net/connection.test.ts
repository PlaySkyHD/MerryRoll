import { describe, expect, it } from 'vitest'
import { GameConnection, type HubLike } from './connection'
import type { CommandEnvelope } from './commands'

class FakeHub implements HubLike {
  state = 'Disconnected'
  handlers = new Map<string, (a: never) => void>()
  reconnected: () => void = () => {}
  sent: CommandEnvelope[] = []
  failNextSends = 0
  attachOk = true
  async start() {
    this.state = 'Connected'
  }
  async stop() {
    this.state = 'Disconnected'
  }
  async invoke<T>(method: string, ...args: unknown[]): Promise<T> {
    if (method.startsWith('Attach')) {
      this.handlers.get('Board')?.({ version: 7 } as never)
      return { ok: this.attachOk, error: this.attachOk ? null : 'Forbidden', seat: null } as T
    }
    if (method === 'Send') {
      const env = args[0] as CommandEnvelope
      this.sent.push(env)
      if (this.failNextSends-- > 0) throw new Error('transport')
      return { accepted: true, error: null, message: null, version: env.expectedVersion + 1 } as T
    }
    return null as T
  }
  on(m: string, h: (a: never) => void) {
    this.handlers.set(m, h)
  }
  onreconnecting() {}
  onreconnected(cb: () => void) {
    this.reconnected = cb
  }
  onclose() {}
}

const role = { kind: 'board' as const, sessionId: 's', hostToken: 't' }

describe('GameConnection', () => {
  it('attaches and uses the latest view version as expectedVersion', async () => {
    const hub = new FakeHub()
    const c = new GameConnection(role, () => hub, 1)
    await c.start()
    expect(c.state.status).toBe('online')
    const r = await c.send({ type: 'StartGame' })
    expect(r.accepted).toBe(true)
    expect(hub.sent[0]!.expectedVersion).toBe(7)
  })

  it('retries a failed send with the same commandId', async () => {
    const hub = new FakeHub()
    hub.failNextSends = 1
    const c = new GameConnection(role, () => hub, 1)
    await c.start()
    const r = await c.send({ type: 'Roll', turnId: 's1-r1-p0' })
    expect(r.accepted).toBe(true)
    expect(hub.sent).toHaveLength(2)
    expect(hub.sent[0]!.commandId).toBe(hub.sent[1]!.commandId)
  })

  it('refuses to send while offline', async () => {
    const hub = new FakeHub()
    const c = new GameConnection(role, () => hub, 1)
    const r = await c.send({ type: 'StartGame' })
    expect(r.error).toBe('Offline')
    expect(hub.sent).toHaveLength(0)
  })

  it('reports unauthorized tokens', async () => {
    const hub = new FakeHub()
    hub.attachOk = false
    const c = new GameConnection(role, () => hub, 1)
    await c.start()
    expect(c.state.status).toBe('unauthorized')
  })
})
