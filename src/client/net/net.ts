// Online play: batches inputs, predicts our own movement, draws everyone else slightly in the past.
import { DEFAULT_RULES, SIM, type Sim } from '../../server/sim.ts'
import { decodeSnap, type Self } from '../../shared/codec.ts'
import { Layer, place } from '../../shared/build.ts'
import { INPUT_RATE, INTERP_MS, TICK_RATE } from '../../shared/constants.ts'
import type { MovingPlayer } from '../../shared/sim.ts'
import { switched } from '../../shared/guns.ts'
import { BATCH_MAX, CLOSE_ABUSE, CLOSE_LEAVE, PROTOCOL, type ClientMsg, type ServerMsg } from '../../shared/protocol.ts'
import type { MapPick } from '../../shared/maps.ts'
import type { ClassId, GameEvent, Input, ModeId, Piece, Player, Rules, Snapshot, Vec3, Vehicle } from '../../shared/types.ts'
import type { Session } from '../session.ts'
import { hostSocket } from './host.ts'
import { carryOn, distance, Drift, footing, lerp, lerpAngle, lerpSnapshot, lerpVec } from './interp.ts'

const TICK_MS = 1000 / TICK_RATE
const PING_MS = 2000
/** Silence this long means the connection is dead, whatever the socket says. */
const STALL_MS = 6000
/** Prediction errors bigger than this are teleports; smaller ones are blended away. */
const SNAP_DISTANCE = 3

export interface NetOptions {
  code: string
  name: string
  /** Rejoins the same player, if within 30 seconds of dropping. */
  token?: string
  /** Origin of the server. Defaults to the page's own; the wrapped apps must pass the deployed one. */
  server?: string
  /** The class to start as. */
  cls?: ClassId
  sim?: Sim
}

/** Playing on somebody's own device: over plain HTTP, which the internet never is. */
const isLan = (server: string) => /^http:\/\/\d/.test(server)
/** Close code of the apps' own servers when hosting ends (electron/host.cjs, LanPlugin.java). */
const CLOSE_HOST = 4001
const NO_HOST = 'No game answered at that address. Are you both on the same Wi-Fi, and is the host still in the game?'

/** On somebody's own device there is one room, and asking for one gives that. */
export async function createRoom(mode: ModeId, server: string = location.origin, map: MapPick = 'shuffle', rules: Rules = DEFAULT_RULES): Promise<string> {
  const r = await fetch(new URL('/api/rooms', server), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode, map, ...rules }), signal: AbortSignal.timeout(8000) })
    .catch((e) => { throw isLan(server) ? new Error(NO_HOST) : e })
  if (!r.ok) throw new Error(`Could not create a room (${r.status})`)
  return ((await r.json()) as { code: string }).code
}

/** Inputs from earlier messages sent again, so a lost message costs nothing. */
const RESEND = 4

/** Ourselves, our buggy while we drive it, and what we built that the server has not shown yet. */
interface State { player: MovingPlayer; buggy: Vehicle | null; pieces: Piece[] }
/** What moves when we press forward. */
const body = (s: State): Player | Vehicle => s.buggy ?? s.player

export class NetSession implements Session {
  selfId = -1
  readonly code: string
  host = false
  mapPick: MapPick = 'shuffle'
  rules: Rules = DEFAULT_RULES
  private cls: ClassId | undefined
  token: string | undefined

  private ws!: WebSocket
  private sim: Sim
  private seq = 0
  private outbox: Input[] = []
  private sent: Input[] = []
  /** Inputs the server has not acknowledged. */
  private pending: Input[] = []
  private snaps: Snapshot[] = []
  /** The last list the server sent. */
  private pieces: Snapshot['pieces'] = []
  private layer = new Layer()
  /** Predicted pieces that were heard already, by the input that placed them. */
  private heardPieces = 0
  /** Server time minus our clock, ms. */
  private offset = 0
  private self: State | null = null
  /** Buttons of the last input the server has applied: what counts as pressed since. */
  private acked = 0
  private previous: State | null = null
  /** How far the last snapshot moved our prediction, m. */
  private corrected = 0
  private drift = new Drift()
  beat?: Session['beat']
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
    this.cls = o.cls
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

  private get lan() { return isLan(this.o.server ?? location.origin) }
  /** The page did not come from the server it plays on, so reloading it changes nothing. */
  private get away() { return (this.o.server ?? location.origin) !== location.origin }

  private open() {
    const url = new URL(`/api/rooms/${this.code}/ws`, this.o.server ?? location.origin)
    url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:'
    url.searchParams.set('name', this.o.name)
    if (this.token) url.searchParams.set('token', this.token)
    if (this.cls) url.searchParams.set('cls', this.cls)
    const ws = this.ws = hostSocket(url) ?? new WebSocket(url)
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
        if (m.protocol !== PROTOCOL) return this.end(this.away ? 'That game is on another version of Yeet. Open its address in a browser instead.' : 'The game has been updated: reload the page')
        this.host = m.host
        this.mapPick = m.map
        this.rules = m.rules
        if (joined) return
        joined = true
        this.retried = false
        this.selfId = m.id
        this.token = m.token
        // The server may have started over, so nothing from before can be trusted.
        this.outbox = []; this.sent = []; this.pending = []; this.snaps = []; this.self = this.previous = null
        this.send({ t: 'ping', at: performance.now() })
        this.ready?.resolve()
        this.ready = null
      }
    }
    ws.onclose = (e) => { if (ws === this.ws) this.lost(e.code) }
  }

  private lost(code: number) {
    if (this.closed) return
    if (this.ready) return this.end(this.lan ? NO_HOST : 'Could not connect')
    if (code === CLOSE_ABUSE) return this.end('Disconnected by the server')
    if (code === CLOSE_LEAVE) return this.end('Joined from somewhere else')
    if (code === CLOSE_HOST) return this.end('The host ended the game.')
    if (this.retried) return this.end(this.lan ? 'The host stopped answering. Their app may be closed or their phone locked.' : 'Connection lost')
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
    if (this.outbox.length) {
      const fresh = this.outbox.splice(0).slice(RESEND - BATCH_MAX)
      this.send({ t: 'in', inputs: [...this.sent, ...fresh] })
      this.sent = [...this.sent, ...fresh].slice(-RESEND)
    }
    if (now - this.pinged >= PING_MS) {
      this.pinged = now
      this.send({ t: 'ping', at: now })
    }
  }

  private now() { return this.beat?.now ?? performance.now() }

  private renderTick() {
    return (this.now() + this.offset - INTERP_MS) / TICK_MS
  }

  /** The map and event of the newest snapshot, which prediction runs under. */
  private map(own: Piece[]) {
    const s = this.snaps.at(-1)!, map = this.sim.getMap(s.mapId)
    return s.pieces.length || own.length ? this.layer.of(map, own.length ? [...s.pieces, ...own] : s.pieces) : map
  }

  /** We predict walking and driving. Riding and being dead are left to the server. */
  private predicted(s: State) {
    return s.player.alive && (s.player.vehicle === null || s.buggy !== null)
  }

  /** `held` is what was down in the input before. */
  private predict(state: State, input: Input, held: number): State {
    if (!this.predicted(state)) return state
    const { player, buggy, pieces } = state, last = this.snaps.at(-1)!, map = this.map(pieces)
    if (!buggy) {
      const next: MovingPlayer = { ...player, pos: { ...player.pos }, vel: { ...player.vel }, hook: player.hook && { ...player.hook }, move: player.move && { ...player.move } }
      this.sim.movePlayer(next, input, map, last.chaos?.kind, last)
      next.weapon = switched(next.guns, next.weapon, input.buttons & ~held)
      if (next.weapon !== player.weapon) next.reloading = false
      const built = last.build && place({ ...last, players: last.players.map((p) => (p.id === next.id ? next : p)), pieces: [...last.pieces, ...pieces], map }, next, input, -input.seq)
      return { player: next, buggy: null, pieces: built ? [...pieces, built] : pieces }
    }
    const next = { ...buggy, pos: { ...buggy.pos }, vel: { ...buggy.vel } }
    this.sim.driveBuggy(next, input, map, last.chaos?.kind)
    return { player, buggy: next, pieces }
  }

  sendInput(partial: Omit<Input, 'seq' | 'viewTick'>) {
    if (this.closed) return
    this.look = { yaw: partial.yaw, pitch: partial.pitch }
    if (!this.snaps.length) return
    const input: Input = { ...partial, seq: ++this.seq, viewTick: Math.max(0, Math.round(this.renderTick())) }
    this.outbox.push(input)
    const held = this.pending.at(-1)?.buttons ?? this.acked
    this.pending.push(input)
    if (this.pending.length > TICK_RATE * 2) this.pending.shift()
    if (!this.self) return
    this.previous = this.self
    this.self = this.predict(this.self, input, held)
    this.predictedAt = performance.now()
    const built = this.self.pieces.at(-1)
    if (built?.id === -input.seq) {
      this.heardPieces++
      this.tell([{ t: 'built', by: this.selfId, pos: built.pos }])
    }
  }

  private snapshot({ s, ev, self, kept }: { s: Snapshot; ev: GameEvent[]; self?: Self; kept: boolean }) {
    if (kept) s.pieces = this.pieces
    this.pieces = s.pieces
    const now = performance.now()
    const sample = s.tick * TICK_MS - now
    // On a new map nothing predicted or drawn so far means anything. Unanswered inputs stay: the server
    // will apply them there too.
    if (this.snaps.length && this.snaps.at(-1)!.mapId !== s.mapId) {
      this.snaps = []
      this.self = this.previous = null
    }
    const last = this.snaps.at(-1)
    if (!last || s.tick < last.tick || Math.abs(sample - this.offset) > 250) {
      this.snaps = []
      this.offset = sample
    } else this.offset += (sample - this.offset) * 0.05
    this.snaps.push(s)
    if (this.snaps.length > 30) this.snaps.shift()
    if (self) this.reconcile(s, self)
    // Our own pieces were heard when we placed them.
    this.tell(ev.filter((e) => !(e.t === 'built' && e.by === this.selfId && this.heardPieces > 0 && this.heardPieces--)))
  }

  private tell(ev: GameEvent[]) { if (ev.length) for (const cb of this.eventListeners) cb(ev) }

  /** Start again from where the server says we were, and replay the inputs it has not seen yet. */
  private reconcile(s: Snapshot, self: Self) {
    const server = s.players.find((p) => p.id === this.selfId)
    if (!server) return
    server.spare = Object.fromEntries(server.guns.flatMap((g, n) => self.spare[n] == null ? [] : [[g, self.spare[n]]]))
    const before = this.self
    const shown = before && this.selfPosition()
    while (this.pending.length && this.pending[0].seq <= server.lastSeq) this.acked = this.pending.shift()!.buttons
    const mine = self.buggy && s.vehicles.find((v) => v.id === server.vehicle)
    let state: State = {
      player: { ...server, pos: self.pos, vel: self.vel, move: self.move, hook: self.hook, hookWait: self.hookWait, abilityWait: self.abilityWait },
      buggy: mine ? { ...mine, ...self.buggy } : null, pieces: [],
    }
    let previous = state, held = this.acked
    for (const input of this.pending) {
      previous = state
      state = this.predict(state, input, held)
      held = input.buttons
    }
    this.self = state
    this.previous = previous
    // Only a correction of the same thing counts: getting in or out is not one.
    const same = before && this.predicted(state) && this.predicted(before) && !before.buggy === !state.buggy
    this.corrected = same ? distance(body(before).pos, body(state).pos) : 0
    if (same && this.corrected < SNAP_DISTANCE) {
      const fresh = this.selfPosition()
      this.drift.add({ x: shown!.x - fresh.x, y: shown!.y - fresh.y, z: shown!.z - fresh.z })
    } else this.drift.clear()
  }

  /** How far we are between the last two predicted ticks. */
  private progress() {
    return this.beat?.part ?? Math.min(1, (performance.now() - this.predictedAt) / TICK_MS)
  }

  /** Predicted position of us or our buggy between ticks, plus what is left of the last correction. */
  private selfPosition(): Vec3 {
    const to = this.self!, from = this.previous ?? to, part = this.progress(), p = lerpVec(body(from).pos, body(to).pos, part)
    this.drift.run(this.now())
    const { x, y, z } = this.drift.left, up = to.buggy ? 0 : lerp(footing(from.player), footing(to.player), part)
    return { x: p.x + x, y: p.y + y - up, z: p.z + z }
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
    if (at > b.tick) carryOn(out, (at - b.tick) * TICK_MS / 1000)
    // Score, clock and phase are not worth delaying.
    Object.assign(out, { phase: last.phase, timeLeft: last.timeLeft, teamScores: last.teamScores, winner: last.winner })
    // What stands is never drawn late: we already bump into it.
    out.pieces = this.self?.pieces.length ? [...last.pieces, ...this.self.pieces] : last.pieces
    const server = last.players.find((p) => p.id === this.selfId)
    if (server && this.self) {
      const n = out.players.findIndex((p) => p.id === this.selfId)
      const { player, buggy } = this.self
      // The grapple and the gun in hand come from prediction too, so that they feel instant.
      const { pos, vel, grounded, sliding, hook, zip, hookWait, abilityWait, weapon, reloading } = player
      const me: MovingPlayer = { ...server, pos, vel, grounded, sliding, hook, zip, hookWait, abilityWait, weapon, reloading, move: player.move, ...this.look }
      if (buggy) {
        const from = this.previous?.buggy ?? buggy
        const car = { ...buggy, pos: this.selfPosition(), yaw: lerpAngle(from.yaw, buggy.yaw, this.progress()) }
        out.vehicles = out.vehicles.map((v) => (v.id === car.id ? car : v))
        // The driver sits left of the middle, as the simulation seats them.
        me.pos = { x: car.pos.x - Math.cos(car.yaw) * 0.45, y: car.pos.y, z: car.pos.z + Math.sin(car.yaw) * 0.45 }
        me.vel = { ...car.vel }
      } else if (this.predicted(this.self)) me.pos = this.selfPosition()
      // Riding or dead, we are on the same delayed timeline as everyone else.
      else if (n >= 0) me.pos = out.players[n].pos
      if (n < 0) out.players.push(me)
      else out.players[n] = me
    }
    return out
  }

  onEvents(cb: (events: GameEvent[]) => void) { this.eventListeners.push(cb) }
  onClose(cb: (reason: string) => void) { this.closeListeners.push(cb) }
  setMode(mode: ModeId) { this.send({ t: 'mode', mode }) }
  setMap(map: MapPick) { this.send({ t: 'map', map }) }
  setRules(rules: Partial<Rules>) { this.send({ t: 'rules', rules }) }
  setClass(cls: ClassId) {
    this.cls = cls
    this.send({ t: 'class', cls })
  }
  ping() { return Math.round(this.rtt) }
  close() { if (!this.closed) this.shut() }
}
