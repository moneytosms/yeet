// One running room: who is connected, bots, the 30 Hz loop. No Cloudflare APIs, so it runs in tests.
import { addSelf, encodeSnap } from '../shared/codec.ts'
import { botLevels } from '../shared/bots.ts'
import { MAX_PLAYERS, MODES, SNAPSHOT_RATE, TICK_RATE } from '../shared/constants.ts'
import type { MapPick } from '../shared/maps.ts'
import { BATCH_MAX, CLOSE_ABUSE, CLOSE_LEAVE, MESSAGE_MAX, NAME_MAX, PROTOCOL, REJOIN_MS, type ServerMsg } from '../shared/protocol.ts'
import { ZERO_MOVE } from '../shared/movement.ts'
import { snapshot, type Bot, type MovingPlayer, type World } from '../shared/sim.ts'
import { Button, type ClassId, type GameEvent, type Input, type MapId, type ModeId, type Rules } from '../shared/types.ts'
import { advance, applyRules, BOT_NAMES, botInput, chooseClass, cleanRules, crewOf, DEFAULT_RULES, firstMap, idleInput, isClass, isMapPick, makeBot, pickMap, randomClass, type Sim } from './sim.ts'

export interface Conn {
  send(data: string | ArrayBuffer): void
  close(code: number, reason: string): void
}

/** What survives of a dropped player. */
export interface Saved { token: string; name: string; cls?: ClassId; kills: number; deaths: number; score: number; until: number }

interface Seat {
  token: string
  name: string
  /** Chosen class; none yet means the simulation's default. */
  cls?: ClassId
  id: number
  /** Null while dropped and waiting to rejoin. */
  conn: Conn | null
  until: number
  queue: Input[]
  /** Highest seq accepted, and the seq of the last input given to the simulation. */
  seq: number
  applied: number
  /**
   * The simulation moves a player even on ticks with no input. So the client is told `applied + drift`: the
   * number of ticks its position really contains. A missed tick adds one, a discarded input takes one away.
   */
  drift: number
  /** Ticks since an input arrived. */
  silent: number
  /** Flood budget: messages available, when last refilled, and how many were refused. */
  budget: number
  refilled: number
  refused: number
}

const TICK_MS = 1000 / TICK_RATE
/**
 * The queue is a jitter buffer. A newcomer's inputs are used once START have arrived, so there is slack from
 * the outset, and a late input leaves it one deeper, which makes the next miss less likely.
 * Above KEEP, inputs standing for ticks already simulated are discarded; above MAX, any.
 */
const QUEUE_START = 3
const QUEUE_KEEP = 4
const QUEUE_MAX = 8
const DRIFT_MAX = 6
/** A press must not be lost with a discarded input. */
const PRESSES = Button.Fire | Button.Jump | Button.Reload | Button.Use | Button.Next | Button.Grapple | Button.Ability | Button.Build | Button.Slot1 | Button.Slot2 | Button.Slot3 | Button.Prev
/** What a press of Build builds goes with it. */
const BUILDS = Button.Build | Button.PieceA | Button.PieceB | Button.TurnA | Button.TurnB
const ALL = Object.values(Button).reduce((all, b) => all | b, 0)
const SILENT_TICKS = TICK_RATE / 2
const BURST = 60
const PER_SECOND = 40
const REFUSED_MAX = 100

export function cleanName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/[\p{C}<>]/gu, '').trim() : ''
  return [...s].slice(0, NAME_MAX).join('').trim() || 'Player'
}

export const isMode = (m: unknown): m is ModeId => typeof m === 'string' && Object.hasOwn(MODES, m)

function parseInput(v: unknown): Input | null {
  if (typeof v !== 'object' || v === null) return null
  const i = v as Record<keyof Input, number>
  for (const k of ['seq', 'moveX', 'moveZ', 'yaw', 'pitch', 'buttons', 'viewTick'] as const) if (!Number.isFinite(i[k])) return null
  if (!Number.isInteger(i.seq) || i.seq < 0 || i.seq > 0xffffffff) return null
  const clamp = (n: number, max: number) => Math.max(-max, Math.min(max, n))
  return {
    seq: i.seq, moveX: clamp(i.moveX, 1), moveZ: clamp(i.moveZ, 1), yaw: i.yaw % (Math.PI * 2),
    pitch: clamp(i.pitch, Math.PI / 2), buttons: i.buttons & ALL, viewTick: Math.max(0, Math.floor(i.viewTick)),
  }
}

export class Match {
  readonly world: World
  private seats: Seat[] = []
  private bots = new Map<number, Bot | null>()
  private events: GameEvent[] = []
  /** Which version of the pieces everyone has. -1 sends them again. */
  private sentPieces = -1
  private timer: ReturnType<typeof setTimeout> | null = null
  private next = 0
  private host: Seat | null = null
  private botCount = 0
  private seed: number
  private players: number
  private dice: { rng: number }
  /** What the host chose to play. */
  pick: MapPick

  constructor(
    private sim: Sim,
    private o: {
      code: string; mode: ModeId; seed: number; saved?: Saved[]
      /** Defaults to 'shuffle'. */
      pick?: MapPick
      /** The map a stored room was on; otherwise the pick decides. */
      mapId?: MapId
      rules?: Rules
      /** The last person left and the loop has stopped. A later join starts it again. */
      onEmpty(saved: Saved[]): void
    },
  ) {
    this.seed = o.seed
    this.players = o.rules?.players ?? MAX_PLAYERS
    this.dice = { rng: o.seed | 0 }
    this.pick = o.pick ?? 'shuffle'
    this.world = sim.createWorld({ mode: o.mode, seed: o.seed, map: sim.getMap(o.mapId ?? firstMap(this.pick, o.seed)), ...(o.rules ?? DEFAULT_RULES) })
    for (const s of o.saved ?? []) if (s.until > Date.now()) this.seats.push(this.seat(s.token, s.name, -1, null, s))
  }

  private seat(token: string, name: string, id: number, conn: Conn | null, kept?: Saved): Seat & Partial<Saved> {
    return { token, name, id, conn, until: kept?.until ?? 0, queue: [], seq: 0, applied: 0, drift: 0, silent: 0, budget: BURST, refilled: Date.now(), refused: 0, ...(kept && { cls: kept.cls, kills: kept.kills, deaths: kept.deaths, score: kept.score }) }
  }

  get people() { return this.seats.filter((s) => s.conn).length }

  join(conn: Conn, rawName: unknown, token?: string | null, cls?: string | null): boolean {
    this.expire()
    let seat: (Seat & Partial<Saved>) | undefined = token ? this.seats.find((s) => s.token === token) : undefined
    if (seat) {
      // A half-dead socket may still hold the place: the new one takes over.
      seat.conn?.close(CLOSE_LEAVE, 'rejoined elsewhere')
      Object.assign(seat, { conn, queue: [], seq: 0, applied: 0, drift: 0, silent: 0, budget: BURST, refilled: Date.now(), refused: 0 })
    } else {
      if (this.people >= MAX_PLAYERS) {
        this.send(conn, { t: 'no', reason: 'Room is full' })
        conn.close(1000, 'full')
        return false
      }
      // A newcomer outranks someone who dropped, when there is no other place.
      while (this.seats.length >= MAX_PLAYERS) this.drop(this.seats.find((s) => !s.conn)!)
      seat = this.seat(crypto.randomUUID(), cleanName(rawName), -1, conn)
      this.seats.push(seat)
    }
    if (isClass(cls)) seat.cls = cls
    if (seat.id < 0) this.enter(seat)
    else if (seat.cls) chooseClass(this.world, seat.id, seat.cls)
    this.host ??= seat
    this.fill()
    this.greet(seat)
    this.start()
    return true
  }

  private enter(seat: Seat & Partial<Saved>) {
    while (this.world.players.length >= MAX_PLAYERS && this.bots.size) {
      const id = [...this.bots.keys()].pop()!
      this.bots.delete(id)
      this.sim.removePlayer(this.world, id)
    }
    seat.id = this.sim.addPlayer(this.world, { name: seat.name, bot: false })
    if (seat.cls) chooseClass(this.world, seat.id, seat.cls, true)
    const p = this.world.players.find((p) => p.id === seat.id)
    if (p && seat.score !== undefined) Object.assign(p, { kills: seat.kills, deaths: seat.deaths, score: seat.score })
  }

  /** Bots up to what the mode wants, and none beyond that. */
  private fill(mode = this.world.mode) {
    const crew = crewOf(mode, this.players)
    for (const id of [...this.bots.keys()].reverse()) {
      if (this.world.players.length <= crew) break
      this.bots.delete(id)
      this.sim.removePlayer(this.world, id)
    }
    while (this.world.players.length < crew) {
      const n = this.botCount++
      const id = this.sim.addPlayer(this.world, { name: BOT_NAMES[n % BOT_NAMES.length], bot: true })
      chooseClass(this.world, id, randomClass(this.dice), true)
      this.bots.set(id, makeBot(this.sim, this.seed + n + 1, botLevels(this.world.skill)[n % 7]))
    }
  }

  get rules(): Rules { return { build: this.world.build, skill: this.world.skill, players: this.players, length: this.world.length } }

  private greet(seat: Seat) {
    this.sentPieces = -1
    if (seat.conn) this.send(seat.conn, { t: 'hi', protocol: PROTOCOL, id: seat.id, code: this.o.code, host: seat === this.host, token: seat.token, map: this.pick, rules: this.rules })
  }

  private send(conn: Conn, msg: ServerMsg) { this.raw(conn, JSON.stringify(msg)) }

  private raw(conn: Conn, data: string | ArrayBuffer) {
    try { conn.send(data) } catch { /* closing: its close event removes it */ }
  }

  message(conn: Conn, data: unknown) {
    const seat = this.seats.find((s) => s.conn === conn)
    if (!seat) return
    const now = Date.now()
    seat.budget = Math.min(BURST, seat.budget + (now - seat.refilled) / 1000 * PER_SECOND)
    seat.refilled = now
    if (seat.budget < 1) return this.refuse(seat)
    seat.budget--

    if (typeof data !== 'string' || data.length > MESSAGE_MAX) return this.refuse(seat)
    let m: any
    try { m = JSON.parse(data) } catch { return this.refuse(seat) }
    if (m?.t === 'in' && Array.isArray(m.inputs) && m.inputs.length <= BATCH_MAX) {
      for (const raw of m.inputs) {
        const input = parseInput(raw)
        if (!input || input.seq <= seat.seq) continue
        seat.seq = input.seq
        seat.silent = 0
        input.viewTick = Math.min(input.viewTick, this.world.tick)
        seat.queue.push(input)
      }
      while (seat.queue.length > QUEUE_MAX) this.discard(seat)
    } else if (m?.t === 'ping' && Number.isFinite(m.at)) {
      this.send(conn, { t: 'pong', at: m.at })
    } else if (m?.t === 'mode' && isMode(m.mode)) {
      if (seat !== this.host || m.mode === this.world.mode) return
      this.fill(m.mode)
      this.sim.setMode(this.world, m.mode)
    } else if (m?.t === 'map' && isMapPick(m.map)) {
      if (seat !== this.host) return
      this.pick = m.map
      pickMap(this.sim, this.world, m.map)
      for (const s of this.seats) this.greet(s)
    } else if (m?.t === 'rules') {
      if (seat !== this.host) return
      const rules = cleanRules(m.rules)
      applyRules(this.sim, this.world, rules, this.bots, this.seed)
      if (rules.players !== undefined) { this.players = rules.players; this.fill() }
      for (const s of this.seats) this.greet(s)
    } else if (m?.t === 'class' && isClass(m.cls)) {
      seat.cls = m.cls
      chooseClass(this.world, seat.id, m.cls)
    } else this.refuse(seat)
  }

  /** Drops the oldest queued input, keeping its presses. */
  private discard(seat: Seat) {
    const old = seat.queue.shift()!
    const next = seat.queue[0]
    if (old.buttons & Button.Build) next.buttons = (next.buttons & ~BUILDS) | (old.buttons & BUILDS)
    next.buttons |= old.buttons & PRESSES
    seat.applied = old.seq
    seat.drift = Math.max(-DRIFT_MAX, seat.drift - 1)
  }

  /** This tick's input for a person, or none to let the simulation repeat the last one. */
  private take(s: Seat): Input | null {
    while (s.drift > 0 && s.queue.length > QUEUE_KEEP) this.discard(s)
    if (!s.applied && s.queue.length && s.queue.length < QUEUE_START) return null
    const input = s.queue.shift()
    if (input) {
      s.applied = input.seq
      return input
    }
    // Stop someone who dropped or stopped sending from running on for ever.
    if (!s.conn || ++s.silent > SILENT_TICKS) {
      s.drift = 0
      const p = this.world.players.find((p) => p.id === s.id)
      if (p) return idleInput(s.applied, p.yaw, p.pitch, this.world.tick)
    } else if (s.applied) s.drift = Math.min(DRIFT_MAX, s.drift + 1)
    return null
  }

  private refuse(seat: Seat) {
    if (++seat.refused <= REFUSED_MAX) return
    const conn = seat.conn!
    this.leave(conn, CLOSE_ABUSE)
    conn.close(CLOSE_ABUSE, 'too many bad messages')
  }

  /** The socket closed with this code. */
  leave(conn: Conn, code: number) {
    const seat = this.seats.find((s) => s.conn === conn)
    if (!seat) return
    seat.conn = null
    seat.queue = []
    seat.until = Date.now() + REJOIN_MS
    if (code === CLOSE_LEAVE || code === CLOSE_ABUSE) this.drop(seat)
    if (this.host === seat) {
      this.host = this.seats.find((s) => s.conn) ?? null
      if (this.host) this.greet(this.host)
    }
    if (this.people) return this.fill()
    this.stop()
    this.o.onEmpty(this.seats.map((s) => {
      const p: Partial<Saved> = this.world.players.find((p) => p.id === s.id) ?? (s as Partial<Saved>)
      return { token: s.token, name: s.name, cls: s.cls, kills: p.kills ?? 0, deaths: p.deaths ?? 0, score: p.score ?? 0, until: s.until }
    }))
  }

  /** Frees the places of those who did not come back in time. */
  private expire(): boolean {
    const gone = this.seats.filter((s) => !s.conn && s.until <= Date.now())
    for (const s of gone) this.drop(s)
    return gone.length > 0
  }

  private drop(seat: Seat) {
    this.seats.splice(this.seats.indexOf(seat), 1)
    if (seat.id >= 0) this.sim.removePlayer(this.world, seat.id)
  }

  private start() {
    if (this.timer !== null) return
    this.next = Date.now() + TICK_MS
    this.timer = setTimeout(this.loop, TICK_MS)
  }

  stop() {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  /** Runs every tick that is due, then sleeps until the next one, so timer lateness does not add up. */
  private loop = () => {
    const now = Date.now()
    // After a long stall, skip ahead instead of replaying it.
    if (now - this.next > 8 * TICK_MS) this.next = now
    try {
      while (this.next <= now + 1) {
        this.next += TICK_MS
        this.tick()
      }
    } catch (e) {
      console.error('tick failed', e)
    }
    this.timer = setTimeout(this.loop, Math.max(0, this.next - Date.now()))
  }

  private tick() {
    if (this.expire()) this.fill()
    const inputs = new Map<number, Input>()
    for (const [id, bot] of this.bots) {
      const input = botInput(bot, this.world, id)
      if (input) inputs.set(id, input)
    }
    for (const s of this.seats) {
      if (s.id < 0) continue
      const input = this.take(s)
      if (input) inputs.set(s.id, input)
    }
    this.events.push(...advance(this.sim, this.world, inputs, this.pick))
    for (const s of this.seats) {
      const p = this.world.players.find((p) => p.id === s.id)
      if (p) p.lastSeq = Math.max(0, s.applied + s.drift)
    }
    if (this.world.tick % (TICK_RATE / SNAPSHOT_RATE) === 0) this.broadcast()
  }

  /** Encoded at once, because the snapshot shares objects with the world. */
  private broadcast() {
    const data = encodeSnap(snapshot(this.world), this.events, this.sentPieces !== this.world.piecesRev)
    this.sentPieces = this.world.piecesRev
    this.events = []
    for (const s of this.seats) {
      const p: MovingPlayer | undefined = this.world.players.find((p) => p.id === s.id)
      if (!s.conn || !p) continue
      const buggy = p.seat === 0 ? this.world.vehicles.find((v) => v.id === p.vehicle) : undefined
      this.raw(s.conn, addSelf(data, { move: p.move ?? ZERO_MOVE, pos: p.pos, vel: p.vel, hook: p.hook, hookWait: p.hookWait, abilityWait: p.abilityWait, spare: p.guns.map((g) => p.spare[g] ?? null), buggy }))
    }
  }
}
