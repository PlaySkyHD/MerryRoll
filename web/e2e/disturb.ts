/**
 * Real disturbances for the duel tests: a TCP relay whose sockets can be cut (context.setOffline leaves an
 * open WebSocket alone) and a server process of its own that can be killed and started again.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { connect, createServer, type AddressInfo, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Page } from '@playwright/test'

/** The way of one device to the server. */
export class Line {
  private readonly sockets = new Set<Socket>()
  private blocked = false
  private constructor(private readonly relay: Server) {}

  static async to(target: string): Promise<Line> {
    const port = Number(new URL(target).port)
    const relay = createServer((device) => {
      if (line.blocked) return void device.destroy()
      const server = connect(port, '127.0.0.1')
      for (const [from, other] of [[device, server], [server, device]] as const) {
        line.sockets.add(from)
        from.on('error', () => undefined)
        from.on('close', () => {
          line.sockets.delete(from)
          other.destroy()
        })
        from.pipe(other)
      }
    })
    const line = new Line(relay)
    relay.listen(0, '127.0.0.1')
    await once(relay, 'listening')
    return line
  }
  get url() {
    return `http://127.0.0.1:${(this.relay.address() as AddressInfo).port}`
  }
  /** Closes every connection and refuses new ones until `restore`. */
  cut() {
    this.blocked = true
    for (const s of this.sockets) s.destroy()
  }
  restore() {
    this.blocked = false
  }
  close() {
    this.cut()
    this.relay.close()
  }
}

/** The build that playwright.config.ts has just started, on another port with its own data. */
export class OwnServer {
  private process: ChildProcess | null = null
  private readonly dataDir = mkdtempSync(join(tmpdir(), 'merryroll-restart-'))
  private constructor(readonly url: string) {}

  static async start(): Promise<OwnServer> {
    const probe = createServer().listen(0, '127.0.0.1')
    await once(probe, 'listening')
    const { port } = probe.address() as AddressInfo
    probe.close()
    await once(probe, 'close')
    const server = new OwnServer(`http://127.0.0.1:${port}`)
    await server.up()
    return server
  }
  async up() {
    const dll = process.env.E2E_SERVER_DLL ?? resolve('../src/MerryRoll.Server/bin/Debug/net11.0/MerryRoll.Server.dll')
    this.process = spawn('dotnet', [dll, '--urls', this.url], {
      stdio: 'ignore',
      env: {
        ...process.env,
        MERRYROLL_WEB_DIR: process.env.MERRYROLL_WEB_DIR ?? resolve('dist'),
        MERRYROLL_CONTENT_DIR: resolve('../content'),
        MERRYROLL_DATA_DIR: this.dataDir,
      },
    })
    for (let i = 0; i < 150; i++) {
      if (await fetch(`${this.url}/health`).then((r) => r.ok, () => false)) return
      await new Promise((r) => setTimeout(r, 200))
    }
    throw new Error('own server did not start')
  }
  /** Like a power cut: no shutdown, the data directory stays. */
  async kill() {
    const p = this.process
    if (!p || p.exitCode !== null || p.signalCode !== null) return
    const gone = once(p, 'exit')
    p.kill('SIGKILL')
    await gone
  }
}

export interface Seen {
  t: number
  /** What happened: a changed state, a click, the page going away, a result sent by the phone. */
  what: 'state' | 'click' | 'leave' | 'sent'
  flying: boolean
  text: string
}

/** Notes inside the page when a shot is in the air; outlives a reload. */
export async function watchAir(page: Page) {
  await page.addInitScript(() => {
    const flying = () => document.querySelector('[data-testid^=skill-stage-][data-flying=true]') !== null
    const note = (what: Seen['what'], text: string) => {
      const list = JSON.parse(sessionStorage.getItem('air') ?? '[]') as Seen[]
      list.push({ t: Date.now(), what, flying: flying(), text })
      sessionStorage.setItem('air', JSON.stringify(list))
    }
    let before = ''
    new MutationObserver(() => {
      const stages = [...document.querySelectorAll('[data-testid^=skill-stage-]')].map((s) => `${s.getAttribute('data-mode')}[${s.getAttribute('data-replayed')}]${s.getAttribute('data-flying') === 'true' ? '^' : ''}`)
      const now = [
        document.querySelector('.board-page')?.getAttribute('data-phase'),
        `r${document.querySelector('.duel')?.getAttribute('data-round') ?? '-'}`,
        ...stages,
        document.querySelector('p.offline') ? 'offline' : '',
        document.querySelector('.reveal') ? 'reveal' : '',
      ].join(' ').trim()
      if (now !== before) note('state', (before = now))
    }).observe(document, { subtree: true, childList: true, attributes: true })
    addEventListener('click', (e) => note('click', (e.target as HTMLElement).closest('button')?.textContent?.trim() ?? ''), true)
    addEventListener('pagehide', () => note('leave', ''))
    const send = WebSocket.prototype.send
    WebSocket.prototype.send = function (data) {
      if (typeof data === 'string' && data.includes('"SubmitSkillResult"')) note('sent', /"attemptPoints":\[([\d,]*)\]/.exec(data)?.[1] ?? '')
      send.call(this, data)
    }
  })
}
export const airLog = (page: Page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('air') ?? '[]') as Seen[])
