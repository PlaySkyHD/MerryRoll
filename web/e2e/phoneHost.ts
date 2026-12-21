/**
 * Drives the HOST through the real hub (no iPad UI needed): AttachBoard with the host token,
 * send command envelopes, wait for board views.
 */
import * as signalR from '@microsoft/signalr'
import { randomUUID } from 'node:crypto'
import type { GameCommand, CommandResult } from '../src/net/commands'
import type { BoardView, HostSecretView } from '../src/types/views'

export class HostDriver {
  board: BoardView | null = null
  private waiters = new Set<() => void>()

  private constructor(private conn: signalR.HubConnection) {
    conn.on('Board', (v: BoardView) => {
      this.board = v
      for (const w of [...this.waiters]) w()
    })
  }

  static async attach(baseURL: string, sessionId: string, hostToken: string): Promise<HostDriver> {
    const conn = new signalR.HubConnectionBuilder()
      .withUrl(`${baseURL}/hub`)
      .configureLogging(signalR.LogLevel.Error)
      .build()
    const host = new HostDriver(conn)
    await conn.start()
    const r = await conn.invoke<{ ok: boolean; error: string | null }>('AttachBoard', sessionId, hostToken)
    if (!r.ok) throw new Error(`AttachBoard failed: ${r.error}`)
    await host.waitFor(() => true)
    return host
  }

  get view(): BoardView {
    if (!this.board) throw new Error('no board view yet')
    return this.board
  }

  /** Resolves once the predicate holds for the latest board view. */
  waitFor(pred: (b: BoardView) => boolean, timeoutMs = 10_000): Promise<BoardView> {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (this.board && pred(this.board)) {
          this.waiters.delete(check)
          clearTimeout(timer)
          resolve(this.board)
        }
      }
      const timer = setTimeout(() => {
        this.waiters.delete(check)
        reject(new Error(`timeout waiting for board (phase ${this.board?.phase}, v${this.board?.version})`))
      }, timeoutMs)
      this.waiters.add(check)
      check()
    })
  }

  /** Sends a command with the latest version; retries on StaleVersion (phones also bump the version). */
  async send(command: GameCommand): Promise<CommandResult> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const envelope = { commandId: randomUUID(), expectedVersion: this.view.version, command }
      const r = await this.conn.invoke<CommandResult>('Send', envelope)
      if (r.accepted) {
        await this.waitFor((b) => b.version >= r.version)
        return r
      }
      if (r.error !== 'StaleVersion') throw new Error(`${command.type} rejected: ${r.error} ${r.message}`)
      await this.waitFor((b) => b.version >= r.version)
    }
    throw new Error(`${command.type}: still stale after retries`)
  }

  /** Plays turns (Roll + ResolveField Skip) until the next minigame intro. */
  async playRoundToMinigame(): Promise<BoardView> {
    while (this.view.phase === 'AwaitRoll' || this.view.phase === 'ResolveField') {
      const turnId = this.view.turnId!
      if (this.view.phase === 'AwaitRoll') await this.send({ type: 'Roll', turnId })
      await this.send({ type: 'ResolveField', turnId, outcome: 'Skip' })
    }
    return this.waitFor((b) => b.phase === 'MinigameIntro')
  }

  /** Skips the current minigame without inputs (duels via the escape hatch „Ohne Wertung beenden“). */
  async skipMinigame(): Promise<void> {
    const taskId = this.view.minigame!.taskId
    if (this.view.phase === 'MinigameIntro') await this.send({ type: 'OpenMinigameInput', taskId })
    if (this.view.phase === 'GroupInput') await this.send({ type: 'CloseInput', taskId })
    await this.send({ type: 'ConfirmMinigame', taskId })
  }

  /** Confirms every gift of the running gift opening and finishes it. */
  async finishGifts(): Promise<void> {
    while (this.view.phase === 'GiftOpening') {
      const g = this.view.gifts!
      const next = g.order[g.openedCount]
      if (next) await this.send({ type: 'ConfirmGift', giftId: next.giftId })
      else await this.send({ type: 'FinishGifting' })
    }
  }

  /** Plays turns, skips minigames and gift openings until the intro of `taskId`. */
  async advanceTo(taskId: string): Promise<BoardView> {
    for (let guard = 0; guard < 40; guard++) {
      const v = this.view
      if (v.phase === 'MinigameIntro' && v.minigame?.taskId === taskId) return v
      if (v.phase === 'AwaitRoll' || v.phase === 'ResolveField') await this.playRoundToMinigame()
      else if (v.phase === 'GiftOpening') await this.finishGifts()
      else if (v.minigame) await this.skipMinigame()
      else throw new Error(`advanceTo(${taskId}): stuck in ${v.phase}`)
    }
    throw new Error(`advanceTo(${taskId}): not reached`)
  }

  secret(seat: number): Promise<HostSecretView | null> {
    return this.conn.invoke<HostSecretView | null>('RequestSecret', seat)
  }

  stop(): Promise<void> {
    return this.conn.stop()
  }
}
