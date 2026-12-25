// Binary form of a 'snap' message. Positions and velocities are centimetres in int16, angles 16 bit.
// A trailer carries the receiving player's own state at full precision, for prediction.
import { CHAOS_NAMES, CLASSES } from './constants.ts'
import { ZERO_MOVE, type MoveState } from './movement.ts'
import type { ChaosKind, ClassId, Foe, FoeKind, GadgetKind, GameEvent, Goal, MapId, MissionThing, MatchLength, ModeId, PickupKind, PieceKind, Projectile, Snapshot, Vec3, Warning, WeaponId } from './types.ts'

/** What the receiver needs to predict itself, and nobody else needs. `buggy` only while driving. */
export interface Self {
  move: MoveState
  pos: Vec3
  vel: Vec3
  hook: Vec3 | null
  hookWait: number
  abilityWait: number
  /** Rounds in the pocket for each gun, in the order of `guns`. Null never runs out. */
  spare: (number | null)[]
  buggy?: { pos: Vec3; vel: Vec3; yaw: number }
}

const MODE_IDS: ModeId[] = ['ffa', 'tdm', 'koth', 'ctf', 'zone', 'gungame', 'infection', 'duckball', 'missions']
const MAP_LIST: MapId[] = ['island', 'volcano', 'canyon', 'city']
const CLASS_IDS = Object.keys(CLASSES) as ClassId[]
const CHAOS_IDS = Object.keys(CHAOS_NAMES) as ChaosKind[]
const GADGETS: GadgetKind[] = ['bomb', 'decoy', 'shield', 'turret', 'heal']
const SHELLS: Projectile['kind'][] = ['rocket', 'duck', 'bomb', 'cork', 'egg', 'magma', 'taxi']
const THINGS: MissionThing['kind'][] = ['key', 'generator', 'cart']
const WARNS: Warning['kind'][] = ['spot', 'wave', 'line']
/** Whole ticks that only builders have, sent when there are any. */
const BUILD_KEYS = ['spent', 'buildWait'] as const
const MOVE_KEYS = (Object.keys(ZERO_MOVE) as (keyof MoveState)[]).filter((k) => !(BUILD_KEYS as readonly string[]).includes(k))
const WEAPON_IDS: WeaponId[] = ['rifle', 'shotgun', 'sniper', 'rocket', 'smg', 'lmg', 'burst', 'pistol', 'duck', 'blower', 'claws', 'bonk']
const PICKUPS: PickupKind[] = ['health', 'shotgun', 'sniper', 'rocket', 'duck', 'blower', 'rifle', 'smg', 'lmg', 'burst', 'pistol']
const KILLERS = [...WEAPON_IDS, 'buggy', 'zone', 'fall', 'lava', 'bomb', 'turret', 'foe', 'ball'] as const
const FOE_KINDS: FoeKind[] = ['nipper', 'gunner', 'roller', 'flyer', 'boss', 'nest']
const ACTS: Foe['act'][] = ['walk', 'wind', 'hit', 'stun']
const LENGTHS: MatchLength[] = ['short', 'normal', 'long']
const PIECES: PieceKind[] = ['wall', 'floor', 'ramp']
const EVENTS = ['shot', 'hit', 'kill', 'boom', 'pickup', 'spawn', 'reload', 'jump', 'objective', 'phase', 'hook', 'pad', 'zip', 'ability', 'gone', 'shove', 'chaos', 'foehit', 'foedown', 'foeact', 'built', 'broke', 'bounce', 'goal', 'swing', 'bonk', 'dry'] as const
const BONKS = ['body', 'back', 'thing'] as const
const NONE = 0xffff
const TURN = Math.PI * 2

const utf8 = new TextEncoder()
const text = new TextDecoder()

class Writer {
  private view = new DataView(new ArrayBuffer(16384))
  private n = 0
  private room(size: number) {
    if (this.n + size > this.view.byteLength) {
      const bigger = new Uint8Array(this.view.byteLength * 2 + size)
      bigger.set(new Uint8Array(this.view.buffer))
      this.view = new DataView(bigger.buffer)
    }
    const at = this.n
    this.n += size
    return at
  }
  u8(v: number) { const at = this.room(1); this.view.setUint8(at, v) }
  u16(v: number) { const at = this.room(2); this.view.setUint16(at, v) }
  i16(v: number) { const at = this.room(2); this.view.setInt16(at, Math.max(-32768, Math.min(32767, Math.round(v)))) }
  u32(v: number) { const at = this.room(4); this.view.setUint32(at, v) }
  f32(v: number) { const at = this.room(4); this.view.setFloat32(at, v) }
  str(v: string) {
    const b = utf8.encode(v).slice(0, 255)
    this.u8(b.length)
    const at = this.room(b.length)
    new Uint8Array(this.view.buffer).set(b, at)
  }
  vec(v: Vec3) { this.i16(v.x * 100); this.i16(v.y * 100); this.i16(v.z * 100) }
  yaw(v: number) { this.u16(Math.round((((v % TURN) + TURN) % TURN) / TURN * 65536) % 65536) }
  id(v: number | null | undefined) { this.u16(v ?? NONE) }
  done(): ArrayBuffer { return this.view.buffer.slice(0, this.n) as ArrayBuffer }
}

class Reader {
  private view: DataView
  private n = 0
  constructor(buf: ArrayBuffer) { this.view = new DataView(buf) }
  more() { return this.n < this.view.byteLength }
  u8() { return this.view.getUint8(this.n++) }
  u16() { this.n += 2; return this.view.getUint16(this.n - 2) }
  i16() { this.n += 2; return this.view.getInt16(this.n - 2) }
  u32() { this.n += 4; return this.view.getUint32(this.n - 4) }
  f32() { this.n += 4; return this.view.getFloat32(this.n - 4) }
  str() {
    const len = this.u8()
    this.n += len
    return text.decode(new Uint8Array(this.view.buffer, this.n - len, len))
  }
  vec(): Vec3 { return { x: this.i16() / 100, y: this.i16() / 100, z: this.i16() / 100 } }
  /** -PI..PI */
  yaw() { const a = this.u16() / 65536 * TURN; return a >= Math.PI ? a - TURN : a }
  id(): number | null { const v = this.u16(); return v === NONE ? null : v }
  list<T>(item: () => T): T[] { return Array.from({ length: this.u16() }, item) }
}

/** Coordinates past this do not fit in an int16 of centimetres. */
const FAR = 327
/** The end of a shot, cut short along its line when it would not fit, so long misses keep their direction. */
function shotEnd(from: Vec3, to: Vec3): Vec3 {
  let k = 1
  for (const a of ['x', 'y', 'z'] as const) if (Math.abs(to[a]) > FAR) k = Math.min(k, (Math.sign(to[a]) * FAR - from[a]) / (to[a] - from[a]))
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k }
}

/** Pieces rarely change and there can be many, so `pieces` false leaves them out: the receiver keeps those it has. */
export function encodeSnap(s: Snapshot, ev: GameEvent[], pieces = true): ArrayBuffer {
  const w = new Writer()
  const list = <T>(items: T[], item: (v: T) => void) => { w.u16(items.length); items.forEach(item) }

  w.u32(s.tick)
  w.u8(MAP_LIST.indexOf(s.mapId))
  w.u8(MODE_IDS.indexOf(s.mode))
  w.u8(s.phase === 'results' ? 1 : 0)
  w.f32(s.timeLeft)
  for (const v of s.teamScores) w.f32(v)
  w.u8(s.winner ? 1 : 0)
  if (s.winner) { w.id(s.winner.player); w.u8(s.winner.team ?? 255) }

  list(s.players, (p) => {
    w.u16(p.id)
    w.str(p.name)
    w.u16((p.bot ? 1 : 0) | (p.grounded ? 2 : 0) | (p.sliding ? 4 : 0) | (p.alive ? 8 : 0) | (p.reloading ? 16 : 0) | (p.seat << 5) | (p.team << 6) | (p.hook ? 256 : 0) | (p.zip !== null ? 512 : 0) | (CLASS_IDS.indexOf(p.cls) << 10))
    if (p.hook) w.vec(p.hook)
    if (p.zip !== null) w.u8(p.zip)
    w.u8(Math.min(255, Math.ceil(p.hookWait * 10))); w.u8(Math.min(255, Math.ceil(p.abilityWait * 10)))
    w.vec(p.pos); w.vec(p.vel); w.yaw(p.yaw); w.i16(p.pitch * 10000)
    w.u8(Math.max(0, Math.min(255, Math.ceil(p.hp))))
    if (p.reloading) w.u8(p.reload * 255)
    // Slot order matters, so guns go one by one.
    w.u8(WEAPON_IDS.indexOf(p.weapon) | (p.guns.length << 4))
    for (const id of p.guns) { w.u8(WEAPON_IDS.indexOf(id)); w.u8(p.ammo[id] ?? 0) }
    w.id(p.vehicle)
    w.u16(p.kills); w.u16(p.deaths); w.f32(p.score); w.u32(p.lastSeq)
  })
  list(s.vehicles, (v) => {
    w.u16(v.id); w.vec(v.pos); w.yaw(v.yaw); w.vec(v.vel)
    w.u16(Math.max(0, Math.ceil(v.hp))); w.u8(v.alive ? 1 : 0)
    w.id(v.seats[0]); w.id(v.seats[1])
  })
  list(s.projectiles, (p) => { w.u16(p.id); w.u8(SHELLS.indexOf(p.kind)); w.u16(p.owner); w.vec(p.pos); w.vec(p.vel) })
  list(s.pickups, (p) => { w.u16(p.id); w.u8(PICKUPS.indexOf(p.kind) | (p.available ? 128 : 0) | (p.rounds !== undefined ? 64 : 0)); w.vec(p.pos); if (p.rounds !== undefined) w.u8(p.rounds) })

  list(s.gadgets, (g) => {
    w.u16(g.id); w.u8(GADGETS.indexOf(g.kind)); w.u16(g.owner); w.u8(g.team); w.vec(g.pos); w.yaw(g.yaw)
    w.u16(Math.max(0, Math.ceil(g.hp))); w.u8(Math.min(255, Math.ceil(g.left * 10)))
  })
  list(s.foes, (f) => { w.u16(f.id); w.u8(FOE_KINDS.indexOf(f.kind) | (ACTS.indexOf(f.act) << 4)); w.vec(f.pos); w.yaw(f.yaw); w.u8(Math.ceil(Math.max(0, Math.min(1, f.hp)) * 255)) })
  w.u8((s.build ? 1 : 0) | (pieces ? 2 : 0) | LENGTHS.indexOf(s.length) << 2)
  if (pieces) list(s.pieces, (p) => { w.u16(p.id); w.u8(PIECES.indexOf(p.kind) | (p.rot << 2) | (p.team << 4)); w.u16(p.owner); w.vec(p.pos); w.u8(Math.ceil(Math.max(0, Math.min(1, p.hp)) * 255)) })
  w.u8(s.chaos ? 1 + CHAOS_IDS.indexOf(s.chaos.kind) : 0)
  if (s.chaos) w.f32(s.chaos.left)

  const { hill, flags, zone, ball, mission } = s.objective
  w.u8((hill ? 1 : 0) | (flags ? 2 : 0) | (zone ? 4 : 0) | (ball ? 8 : 0) | (mission ? 16 : 0))
  if (hill) { w.vec(hill.pos); w.f32(hill.radius); w.u8(hill.team); w.u8(hill.contested ? 1 : 0) }
  if (flags) list(flags, (f) => { w.vec(f.pos); w.id(f.carrier); w.u8(f.home ? 1 : 0) })
  if (zone) { w.f32(zone.x); w.f32(zone.z); w.f32(zone.radius) }
  if (ball) {
    w.vec(ball.pos); w.vec(ball.vel); w.f32(ball.radius)
    for (const g of ball.goals) { w.vec(g.pos); w.yaw(g.yaw); w.f32(g.width); w.f32(g.height) }
  }
  if (mission) {
    w.u8(mission.stage); w.u8(mission.stages); w.str(mission.text); w.f32(mission.done); w.u8(mission.lives)
    w.u8((mission.goal ? 1 : 0) | (mission.boss ? 2 : 0) | (mission.things ? 4 : 0) | (mission.warn ? 8 : 0))
    if (mission.goal) { w.vec(mission.goal.pos); w.f32(mission.goal.radius) }
    if (mission.boss) { w.str(mission.boss.name); w.f32(mission.boss.hp) }
    if (mission.things) list(mission.things, (t) => { w.u8(THINGS.indexOf(t.kind)); w.vec(t.pos); w.yaw(t.yaw); w.u8(Math.ceil(Math.max(0, Math.min(1, t.hp)) * 255)); w.id(t.carrier) })
    if (mission.warn) list(mission.warn, (t) => { w.u8(WARNS.indexOf(t.kind)); w.vec(t.pos); w.i16(t.radius * 100); w.yaw(t.yaw); w.u8(Math.max(0, Math.min(1, t.done)) * 255) })
  }

  list(ev, (e) => {
    w.u8(EVENTS.indexOf(e.t))
    switch (e.t) {
      case 'shot': w.u16(e.by); w.u8(WEAPON_IDS.indexOf(e.weapon)); w.vec(e.from); list(e.to, (v) => w.vec(shotEnd(e.from, v))); break
      case 'hit': w.u16(e.by); w.u16(e.to); w.u16(Math.round(e.dmg)); w.u8(e.head ? 1 : 0); w.vec(e.pos); break
      case 'kill': w.id(e.by); w.u16(e.to); w.u8(KILLERS.indexOf(e.weapon)); break
      case 'boom': w.vec(e.pos); break
      case 'pickup': w.u16(e.by); w.u8(PICKUPS.indexOf(e.kind)); w.vec(e.pos); break
      case 'spawn': w.u16(e.id); break
      case 'reload': case 'jump': w.u16(e.by); break
      case 'objective': w.str(e.text); w.u8(e.team); break
      case 'hook': case 'pad': w.u16(e.by); w.vec(e.pos); break
      case 'zip': w.u16(e.by); break
      case 'ability': w.u16(e.by); w.u8(CLASS_IDS.indexOf(e.cls)); w.vec(e.pos); break
      case 'gone': w.u8(GADGETS.indexOf(e.kind)); w.vec(e.pos); break
      case 'shove': w.vec(e.pos); w.vec(e.dir); break
      case 'chaos': w.u8(CHAOS_IDS.indexOf(e.kind)); break
      case 'foehit': w.u16(e.by); w.u16(e.to); w.u16(Math.round(e.dmg)); w.u8(e.head ? 1 : 0); w.vec(e.pos); break
      case 'foedown': w.id(e.by); w.u8(FOE_KINDS.indexOf(e.kind)); w.vec(e.pos); break
      case 'foeact': w.u8(FOE_KINDS.indexOf(e.kind)); w.vec(e.pos); break
      case 'built': w.u16(e.by); w.vec(e.pos); break
      case 'broke': w.vec(e.pos); break
      case 'bounce': w.vec(e.pos); w.f32(e.power); break
      case 'goal': w.u8(e.team); w.id(e.by); w.vec(e.pos); break
      case 'swing': case 'dry': w.u16(e.by); break
      case 'bonk': w.u16(e.by); w.u8(BONKS.indexOf(e.on)); w.vec(e.pos); break
      case 'phase': w.u8(e.phase === 'results' ? 1 : 0); break
    }
  })
  return w.done()
}

/** Appends the trailer to an encoded snapshot, so the rest is encoded once for everyone. */
export function addSelf(snap: ArrayBuffer, self: Self): ArrayBuffer {
  const w = new Writer()
  const exact = (v: Vec3) => { w.f32(v.x); w.f32(v.y); w.f32(v.z) }
  const built = BUILD_KEYS.some((k) => self.move[k] > 0)
  w.u8((self.buggy ? 1 : 0) | (self.hook ? 2 : 0) | (built ? 4 : 0))
  // Most are zero most of the time: a bit for each that is not, then those.
  w.u32(MOVE_KEYS.reduce((bits, k, n) => bits + (self.move[k] ? 2 ** n : 0), 0))
  for (const k of MOVE_KEYS) if (self.move[k]) w.f32(self.move[k])
  if (built) for (const k of BUILD_KEYS) w.u16(self.move[k])
  exact(self.pos); exact(self.vel)
  w.f32(self.hookWait); w.f32(self.abilityWait)
  w.u8(self.spare.length)
  for (const n of self.spare) w.id(n)
  if (self.hook) exact(self.hook)
  if (self.buggy) { exact(self.buggy.pos); exact(self.buggy.vel); w.f32(self.buggy.yaw) }
  const tail = new Uint8Array(w.done())
  const out = new Uint8Array(snap.byteLength + tail.length)
  out.set(new Uint8Array(snap))
  out.set(tail, snap.byteLength)
  return out.buffer
}

/** `kept` is true when the pieces were left out because they have not changed. */
export function decodeSnap(buf: ArrayBuffer): { s: Snapshot; ev: GameEvent[]; kept: boolean; self?: Self } {
  const r = new Reader(buf)
  const team = () => r.u8() as 0 | 1 | 2
  const phase = () => (r.u8() ? 'results' : 'playing') as Snapshot['phase']

  const s: Snapshot = {
    tick: r.u32(), mapId: MAP_LIST[r.u8()], mode: MODE_IDS[r.u8()], phase: phase(), timeLeft: r.f32(),
    teamScores: [r.f32(), r.f32(), r.f32()], winner: null,
    players: [], vehicles: [], projectiles: [], pickups: [], gadgets: [], foes: [], build: false, length: 'normal', pieces: [], chaos: null, objective: {},
  }
  if (r.u8()) {
    const player = r.id(), side = r.u8()
    s.winner = {}
    if (player !== null) s.winner.player = player
    if (side !== 255) s.winner.team = side as 0 | 1 | 2
  }

  s.players = r.list(() => {
    const id = r.u16(), name = r.str(), f = r.u16(), cls = CLASS_IDS[f >> 10]
    const hook = f & 256 ? r.vec() : null, zip = f & 512 ? r.u8() : null, hookWait = r.u8() / 10, abilityWait = r.u8() / 10
    const pos = r.vec(), vel = r.vec(), yaw = r.yaw(), pitch = r.i16() / 10000
    const hp = r.u8(), reload = f & 16 ? r.u8() / 255 : 0, held = r.u8(), weapon = WEAPON_IDS[held & 15]
    const ammo: Partial<Record<WeaponId, number>> = {}, guns = Array.from({ length: held >> 4 }, () => { const id = WEAPON_IDS[r.u8()]; ammo[id] = r.u8(); return id })
    return {
      id, name, cls, hook, zip, hookWait, abilityWait, bot: !!(f & 1), grounded: !!(f & 2), sliding: !!(f & 4), alive: !!(f & 8), reloading: !!(f & 16),
      seat: ((f >> 5) & 1) as 0 | 1, team: ((f >> 6) & 3) as 0 | 1 | 2,
      pos, vel, yaw, pitch, hp, weapon, guns, ammo, spare: {}, reload, vehicle: r.id(),
      kills: r.u16(), deaths: r.u16(), score: r.f32(), lastSeq: r.u32(),
    }
  })
  s.vehicles = r.list(() => ({
    id: r.u16(), pos: r.vec(), yaw: r.yaw(), vel: r.vec(), hp: r.u16(), alive: !!r.u8(),
    seats: [r.id(), r.id()] as [number | null, number | null],
  }))
  s.projectiles = r.list(() => ({ id: r.u16(), kind: SHELLS[r.u8()], owner: r.u16(), pos: r.vec(), vel: r.vec() }))
  s.pickups = r.list(() => {
    const id = r.u16(), k = r.u8()
    return { id, kind: PICKUPS[k & 63], pos: r.vec(), available: k > 127, ...(k & 64 && { rounds: r.u8() }) }
  })

  s.gadgets = r.list(() => ({ id: r.u16(), kind: GADGETS[r.u8()], owner: r.u16(), team: team(), pos: r.vec(), yaw: r.yaw(), hp: r.u16(), left: r.u8() / 10 }))
  s.foes = r.list(() => {
    const id = r.u16(), k = r.u8()
    return { id, kind: FOE_KINDS[k & 15], act: ACTS[k >> 4], pos: r.vec(), yaw: r.yaw(), hp: r.u8() / 255 }
  })
  const building = r.u8(), kept = !(building & 2)
  s.build = !!(building & 1)
  s.length = LENGTHS[building >> 2] ?? 'normal'
  if (!kept) s.pieces = r.list(() => {
    const id = r.u16(), k = r.u8()
    return { id, kind: PIECES[k & 3], rot: ((k >> 2) & 3) as 0 | 1 | 2 | 3, team: (k >> 4) as 0 | 1 | 2, owner: r.u16(), pos: r.vec(), hp: r.u8() / 255 }
  })
  const chaos = r.u8()
  if (chaos) s.chaos = { kind: CHAOS_IDS[chaos - 1], left: r.f32() }

  const has = r.u8()
  if (has & 1) s.objective.hill = { pos: r.vec(), radius: r.f32(), team: team(), contested: !!r.u8() }
  if (has & 2) s.objective.flags = r.list(() => ({ pos: r.vec(), carrier: r.id(), home: !!r.u8() }))
  if (has & 4) s.objective.zone = { x: r.f32(), z: r.f32(), radius: r.f32() }
  if (has & 8) {
    const goal = (): Goal => ({ pos: r.vec(), yaw: r.yaw(), width: r.f32(), height: r.f32() })
    s.objective.ball = { pos: r.vec(), vel: r.vec(), radius: r.f32(), goals: [goal(), goal()] }
  }
  if (has & 16) {
    const stage = r.u8(), stages = r.u8(), text = r.str(), done = r.f32(), lives = r.u8(), f = r.u8()
    s.objective.mission = { stage, stages, text, done, lives, goal: f & 1 ? { pos: r.vec(), radius: r.f32() } : null, boss: f & 2 ? { name: r.str(), hp: r.f32() } : null }
    if (f & 4) s.objective.mission.things = r.list(() => ({ kind: THINGS[r.u8()], pos: r.vec(), yaw: r.yaw(), hp: r.u8() / 255, carrier: r.id() }))
    if (f & 8) s.objective.mission.warn = r.list(() => ({ kind: WARNS[r.u8()], pos: r.vec(), radius: r.i16() / 100, yaw: r.yaw(), done: r.u8() / 255 }))
  }

  const ev = r.list((): GameEvent => {
    const t = EVENTS[r.u8()]
    switch (t) {
      case 'shot': return { t, by: r.u16(), weapon: WEAPON_IDS[r.u8()], from: r.vec(), to: r.list(() => r.vec()) }
      case 'hit': return { t, by: r.u16(), to: r.u16(), dmg: r.u16(), head: !!r.u8(), pos: r.vec() }
      case 'kill': return { t, by: r.id(), to: r.u16(), weapon: KILLERS[r.u8()] }
      case 'boom': return { t, pos: r.vec() }
      case 'pickup': return { t, by: r.u16(), kind: PICKUPS[r.u8()], pos: r.vec() }
      case 'spawn': return { t, id: r.u16() }
      case 'reload': case 'jump': return { t, by: r.u16() }
      case 'objective': return { t, text: r.str(), team: team() }
      case 'hook': case 'pad': return { t, by: r.u16(), pos: r.vec() }
      case 'zip': return { t, by: r.u16() }
      case 'ability': return { t, by: r.u16(), cls: CLASS_IDS[r.u8()], pos: r.vec() }
      case 'gone': return { t, kind: GADGETS[r.u8()], pos: r.vec() }
      case 'shove': return { t, pos: r.vec(), dir: r.vec() }
      case 'chaos': return { t, kind: CHAOS_IDS[r.u8()] }
      case 'foehit': return { t, by: r.u16(), to: r.u16(), dmg: r.u16(), head: !!r.u8(), pos: r.vec() }
      case 'foedown': return { t, by: r.id(), kind: FOE_KINDS[r.u8()], pos: r.vec() }
      case 'foeact': return { t, kind: FOE_KINDS[r.u8()], pos: r.vec() }
      case 'built': return { t, by: r.u16(), pos: r.vec() }
      case 'broke': return { t, pos: r.vec() }
      case 'bounce': return { t, pos: r.vec(), power: r.f32() }
      case 'goal': return { t, team: team(), by: r.id(), pos: r.vec() }
      case 'swing': case 'dry': return { t, by: r.u16() }
      case 'bonk': return { t, by: r.u16(), on: BONKS[r.u8()], pos: r.vec() }
      case 'phase': return { t, phase: phase() }
    }
  })
  if (!r.more()) return { s, ev, kept }
  const exact = (): Vec3 => ({ x: r.f32(), y: r.f32(), z: r.f32() })
  const flags = r.u8()
  const bits = r.u32(), held = MOVE_KEYS.filter((_, n) => bits & (1 << n))
  const self: Self = { move: { ...ZERO_MOVE, ...Object.fromEntries(held.map((k) => [k, r.f32()])), ...(flags & 4 && Object.fromEntries(BUILD_KEYS.map((k) => [k, r.u16()]))) }, pos: exact(), vel: exact(), hookWait: r.f32(), abilityWait: r.f32(), spare: Array.from({ length: r.u8() }, () => r.id()), hook: flags & 2 ? exact() : null }
  if (flags & 1) self.buggy = { pos: exact(), vel: exact(), yaw: r.f32() }
  return { s, ev, kept, self }
}
