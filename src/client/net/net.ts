// Online play: batches inputs, predicts our own movement, draws everyone else slightly in the past.
import { SIM, type Sim } from '../../server/sim.ts'
import { decodeSnap } from '../../shared/codec.ts'
import { INPUT_RATE, INTERP_MS, TICK_RATE } from '../../shared/constants.ts'
import { BATCH_MAX, CLOSE_ABUSE, CLOSE_LEAVE, PROTOCOL, type ClientMsg, type ServerMsg } from '../../shared/protocol.ts'
import type { GameEvent, Input, ModeId, Player, Snapshot, Vec3 } from '../../shared/types.ts'
import type { Session } from '../session.ts'
import { distance, lerpSnapshot, lerpVec } from './interp.ts'

const TICK_MS = 1000 / TICK_RATE
const PING_MS = 2000
/** Silence this long means the connection is dead, whatever the socket says. */
const STALL_MS = 6000
/** Prediction errors bigger than this are teleports; smaller ones are blended away. */
const SNAP_DISTANCE = 3
/** Time for a prediction error to halve, ms. */
const SMOOTH_MS = 60

export interface NetOptions {
  code: string
  name: string
  /** Rejoins the same player, if within 30 seconds of dropping. */
  token?: string
  /** Origin of the server. Defaults to the page's own; the wrapped apps must pass the deployed one. */
  server?: string
  sim?: Sim
}

export async function createRoom(mode: ModeId, server: string = location.origin): Promise<string> {
  const r = await fetch(new URL('/api/rooms', server), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }) })
  if (!r.ok) throw new Error(`Could not create a room (${r.status})`)
  return ((await r.json()) as { code: string }).code
}

/** A predicted tick: the input and the state it produced, including anything private movePlayer keeps. */
interface Predicted { input: Input; state: Player }

export class NetSession implements Session {
  selfId = -1
  readonly code: string
  host = false
  token: string | undefined

  private ws!: WebSocket
  private sim: Sim
  private seq = 0
  private outbox: Input[] = []
  private pending: Predicted[] = []
  private acked: Predicted | undefined
  private snaps: Snapshot[] = []
  /** Server time minus our clock, ms. */
  private offset = 0
  private self: Player | null = null
  private previous: Vec3 | null = null
  private error: Vec3 = { x: 0, y: 0, z: 0 }
  private errorAt = 0
  private predictedAt = 0
  private look = { yaw: 0, pitch: 0 }
  private rtt = 0
  private heard = 0
  private pinged = 0
  private retried = false
  private closed = false
  private timer: ReturnType<typeof setInterval> | undefined
  private eventListeners: ((events: GameEvent[]) => void)[] = []
  private closeListeners: ((reason: string) => void)[] = []
  private ready: { resolve(): void; reject(e: Error): void } | null = null

  private constructor(private o: NetOptions) {
    this.code = o.code.toUpperCase()
    this.token = o.token
    this.sim = o.sim ?? SIM
  }

  /** Resolves once the server has let us in; rejects with its reason otherwise. */
  static connect(o: NetOptions): Promise<NetSession> {
    const s = new NetSession(o)
    return new Promise((resolve, reject) => {
      s.ready = { resolve: () => resolve(s), reject }
      s.open()
      s.timer = setInterval(() => s.flush(), 1000 / INPUT_RATE)
    })
  }

  private open() {
    const url = new URL(`/api/rooms/${this.code}/ws`, this.o.server ?? location.origin)
    url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:'
    url.searchParams.set('name', this.o.name)
    if (this.token) url.searchParams.set('token', this.token)
    const ws = this.ws = new WebSocket(url)
    ws.binaryType = 'arraybuffer'
    this.heard = performance.now()
    let joined = false
    ws.onmessage = (e) => {
      if (ws !== this.ws || this.closed) return
      this.heard = performance.now()
      if (typeof e.data !== 'string') return this.snapshot(decodeSnap(e.data as ArrayBuffer))
      const m = JSON.parse(e.data) as ServerMsg
      if (m.t === 'pong') {
        const rtt = performance.now() - m.at
        this.rtt = this.rtt ? this.rtt * 0.7 + rtt * 0.3 : rtt
      } else if (m.t === 'no') this.end(m.reason)
      else if (m.t === 'hi') {
        if (m.protocol !== PROTOCOL) return this.end('The game has been updated: reload the page')
        this.host = m.host
        if (joined) return
        joined = true
        this.retried = false
        this.selfId = m.id
        this.token = m.token
        // The server may have started over, so nothing from before can be trusted.
        this.outbox = []; this.pending = []; this.snaps = []; this.acked = undefined; this.self = this.previous = null
        this.send({ t: 'ping', at: performance.now() })
        this.ready?.resolve()
        this.ready = null
      }
    }
    ws.onclose = (e) => { if (ws === this.ws) this.lost(e.code) }
  }

  private lost(code: number) {
    if (this.closed) return
    if (this.ready) return this.end('Could not connect')
    if (code === CLOSE_ABUSE) return this.end('Disconnected by the server')
    if (code === CLOSE_LEAVE) return this.end('Joined from somewhere else')
    if (this.retried) return this.end('Connection lost')
    this.retried = true
    this.open()
  }

  private end(reason: string) {
    if (this.closed) return
    this.shut()
    if (this.ready) this.ready.reject(new Error(reason))
    else for (const cb of this.closeListeners) cb(reason)
    this.ready = null
  }

  private shut() {
    this.closed = true
    clearInterval(this.timer)
    try { this.ws.close(CLOSE_LEAVE) } catch { /* not open yet */ }
  }

  private send(m: ClientMsg) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m))
  }

  /** Runs 20 times a second: at most one input message each time, and now and then a ping. */
  private flush() {
    const now = performance.now()
    if (now - this.heard > STALL_MS) {
      const ws = this.ws
      ws.onclose = null
      ws.close()
      return this.lost(1006)
    }
    if (this.outbox.length) this.send({ t: 'in', inputs: this.outbox.splice(0).slice(-BATCH_MAX) })
    if (now - this.pinged >= PING_MS) {
      this.pinged = now
      this.send({ t: 'ping', at: now })
    }
  }

  private renderTick() {
    return (performance.now() + this.offset - INTERP_MS) / TICK_MS
  }

  /** We only predict walking: the simulation alone drives buggies and the dead. */
  private walking(p: Player) {
    return p.alive && p.vehicle === null && this.snaps.at(-1)?.phase === 'playing'
  }

  private predict(state: Player, input: Input): Player {
    const next = { ...state, pos: { ...state.pos }, vel: { ...state.vel } }
    this.sim.movePlayer(next, input, this.sim.map)
    return next
  }

  sendInput(partial: Omit<Input, 'seq' | 'viewTick'>) {
    if (this.closed) return
    this.look = { yaw: partial.yaw, pitch: partial.pitch }
    if (!this.snaps.length) return
    const input: Input = { ...partial, seq: ++this.seq, viewTick: Math.max(0, Math.round(this.renderTick())) }
    this.outbox.push(input)
    if (!this.self) return
    this.previous = this.self.pos
    if (this.walking(this.self)) this.self = this.predict(this.self, input)
    this.pending.push({ input, state: this.self })
    if (this.pending.length > TICK_RATE * 2) this.pending.shift()
    this.predictedAt = performance.now()
  }

  private snapshot({ s, ev }: { s: Snapshot; ev: GameEvent[] }) {
    const now = performance.now()
    const sample = s.tick * TICK_MS - now
    const last = this.snaps.at(-1)
    if (!last || s.tick < last.tick || Math.abs(sample - this.offset) > 250) {
      this.snaps = []
      this.offset = sample
    } else this.offset += (sample - this.offset) * 0.05
    this.snaps.push(s)
    if (this.snaps.length > 30) this.snaps.shift()
    this.reconcile(s)
    if (ev.length) for (const cb of this.eventListeners) cb(ev)
  }

  /** Start again from where the server says we were, and replay the inputs it has not seen yet. */
  private reconcile(s: Snapshot) {
    const server = s.players.find((p) => p.id === this.selfId)
    if (!server) return
    const shown = this.self && this.selfPosition()
    while (this.pending.length && this.pending[0].input.seq <= server.lastSeq) this.acked = this.pending.shift()
    // Private fields come from our own history, everything the server sends overrides them.
    let state: Player = { ...this.acked?.state, ...server }
    let previous = state.pos
    for (const p of this.pending) {
      previous = state.pos
      if (this.walking(state)) state = this.predict(state, p.input)
      p.state = state
    }
    this.self = state
    this.previous = previous
    this.error = { x: 0, y: 0, z: 0 }
    if (shown && this.walking(state)) {
      const fresh = this.selfPosition()
      if (distance(shown, fresh) < SNAP_DISTANCE) this.error = { x: shown.x - fresh.x, y: shown.y - fresh.y, z: shown.z - fresh.z }
    }
    this.errorAt = performance.now()
  }

  /** Predicted feet position between ticks, plus what is left of the last correction. */
  private selfPosition(): Vec3 {
    const now = performance.now()
    const p = lerpVec(this.previous ?? this.self!.pos, this.self!.pos, Math.min(1, (now - this.predictedAt) / TICK_MS))
    const k = 0.5 ** ((now - this.errorAt) / SMOOTH_MS)
    return { x: p.x + this.error.x * k, y: p.y + this.error.y * k, z: p.z + this.error.z * k }
  }

  view(): Snapshot | null {
    const last = this.snaps.at(-1)
    if (!last) return null
    const at = this.renderTick()
    let i = this.snaps.length - 1
    while (i > 0 && this.snaps[i - 1].tick >= at) i--
    const b = this.snaps[i], a = this.snaps[i - 1] ?? b
    const t = b.tick > a.tick ? Math.max(0, Math.min(1, (at - a.tick) / (b.tick - a.tick))) : 1
    const out = lerpSnapshot(a, b, t)
    // Score, clock and phase are not worth delaying.
    Object.assign(out, { phase: last.phase, timeLeft: last.timeLeft, teamScores: last.teamScores, winner: last.winner })
    const server = last.players.find((p) => p.id === this.selfId)
    const n = out.players.findIndex((p) => p.id === this.selfId)
    if (server && this.self) {
      // In a buggy or dead, our position comes from the same delayed timeline as the buggy.
      const pos = this.walking(this.self) || n < 0 ? this.selfPosition() : out.players[n].pos
      const me: Player = { ...server, pos, vel: this.self.vel, grounded: this.self.grounded, sliding: this.self.sliding, ...this.look }
      if (n < 0) out.players.push(me)
      else out.players[n] = me
    }
    return out
  }

  onEvents(cb: (events: GameEvent[]) => void) { this.eventListeners.push(cb) }
  onClose(cb: (reason: string) => void) { this.closeListeners.push(cb) }
  setMode(mode: ModeId) { this.send({ t: 'mode', mode }) }
  ping() { return Math.round(this.rtt) }
  close() { if (!this.closed) this.shut() }
}
