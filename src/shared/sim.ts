import { clearPieces, stepPieces, useBuild } from './build.ts'
import { armRockets, endChaos, stepChaos } from './chaos.ts'
import { damage, damageVehicle, record, stepProjectiles, unseat, useWeapon, type Track } from './combat.ts'
import { BUGGY, CHAOS, CLASSES, DT, goalOf, MATCH_SECONDS, MAX_PLAYERS, MODES, PLAYER, RESULTS_SECONDS, TICK_RATE, WEAPONS } from './constants.ts'
import { stepFoes, type LiveFoe } from './foes.ts'
import { stepPickups, swapGun } from './guns.ts'
import { removeGadgets, stepGadgets, useAbility, type LiveGadget } from './gadgets.ts'
import { RULES, type ModeState } from './modes/index.ts'
import { cleanInput, letGo, Moved, movePlayer, ZERO_MOVE, type MoveState } from './movement.ts'
import { random } from './rng.ts'
import { cold, reloadShare, type Trigger } from './trigger.ts'
import { startTug, stepTugs } from './tug.ts'
import { Button, type BotSkill, MatchLength, type ChaosKind, type ClassId, type GameEvent, type Input, type MapDef, type ModeId, type Pickup, type Player, type Projectile, type Snapshot, type Team, type Vehicle, type WeaponId } from './types.ts'
import { resetVehicle, stepVehicles, useBuggy } from './vehicles.ts'

export { aimDir, canSee, eyeOf, rayWorld } from './combat.ts'
/** Movement only, for client prediction. Changes pos, vel, yaw, pitch, grounded and sliding. */
export { movePlayer, type MoveState } from './movement.ts'
export { driveBuggy } from './vehicles.ts'

/** What someone carries. */
export type Kit = Pick<Player, 'weapon' | 'ammo' | 'spare'>

/** Per-player state clients never see. Times in seconds unless named a tick. */
export interface Secret extends Trigger {
  /** Last input, repeated when none arrives. */
  input: Input
  /** Buttons of the last input that really arrived, to spot new presses. */
  held: number
  respawnAt: number
  ramAfter: number
  /** The class to spawn as. */
  cls: ClassId
  /** Own guns, put away during the rockets event. */
  kit: Kit | null
  /** Who last threw this player about, and the tick that stops mattering. */
  shover: { id: number; until: number } | null
  /** Tick lava can bite again. */
  burnAfter: number
}

/** `held` counts down the ticks a boss still has it in hand. */
export interface Shell extends Projectile { bounces?: number; held?: number }
/** `until` is the tick a dropped gun is cleared away, `spare` the rounds that came with it. */
export interface LivePickup extends Pickup { until?: number; spare?: number }

/** Snapshot plus private simulation state. Use `snapshot` to get only the public part. */
export interface World extends Snapshot {
  map: MapDef
  /** The map the next match starts on. Null stays here. */
  nextMap: MapDef | null
  rng: number
  /** Tick this phase ends. */
  phaseEnds: number
  nextPlayer: number
  nextProjectile: number
  nextGadget: number
  nextDrop: number
  /** Teams have changed ends: team 1 plays from where the map puts team 2. */
  swapped: boolean
  pickups: LivePickup[]
  projectiles: Shell[]
  gadgets: LiveGadget[]
  foes: LiveFoe[]
  nextFoe: number
  nextPiece: number
  /** Goes up whenever pieces change: clients only get them then. */
  piecesRev: number
  /** How good the bots are, for modes that bring their own enemies. */
  skill: BotSkill
  /** Tick the next chaos event starts, and the kind that ran last. */
  chaosAt: number
  lastChaos: ChaosKind | null
  secrets: Map<number, Secret>
  /** Recent positions for lag compensation. */
  tracks: { players: Map<number, Track[]>; vehicles: Map<number, Track[]>; gadgets: Map<number, Track[]>; foes: Map<number, Track[]> }
  /** Tick each destroyed buggy or taken pickup returns. */
  vehicleBack: Map<number, number>
  pickupBack: Map<number, number>
  /** Events raised between steps, sent with the next one. */
  pending: GameEvent[]
  /** Per-mode state the rules keep between ticks. */
  modeState: ModeState
}
export interface Bot { think(world: World, id: number): Input }

const DROWN_DEPTH = 1.1
/** `gap` in ticks. */
const LAVA = { damage: 28, toss: 14, gap: 10 }
/** What a player keeps doing when their input is late. */
const REPEATED = Button.Sprint | Button.Slide | Button.Aim | Button.Grapple

export function createWorld(o: { mode: ModeId; seed: number; map: MapDef; build?: boolean; skill?: BotSkill; length?: MatchLength }): World {
  const w: World = {
    tick: 0, mapId: o.map.id, mode: o.mode, phase: 'playing', timeLeft: MATCH_SECONDS, teamScores: [0, 0, 0], winner: null,
    players: [], projectiles: [], gadgets: [], foes: [], build: o.build ?? false, length: o.length ?? 'normal', pieces: [], chaos: null, objective: {}, vehicles: [], pickups: [],
    nextFoe: 1, nextPiece: 1, piecesRev: 0, skill: o.skill ?? 'normal',
    map: o.map, nextMap: o.map, rng: o.seed | 0, phaseEnds: 0, nextPlayer: 1, nextProjectile: 1, nextGadget: 1, nextDrop: 0, swapped: (o.seed & 1) === 1, chaosAt: 0, lastChaos: null, secrets: new Map(),
    tracks: { players: new Map(), vehicles: new Map(), gadgets: new Map(), foes: new Map() }, vehicleBack: new Map(), pickupBack: new Map(), pending: [], modeState: {},
  }
  startMatch(w)
  w.pending = []
  return w
}

/** The public part of the world. Shares objects with it, so encode or copy before the next step. */
export function snapshot(w: World): Snapshot {
  const { tick, mapId, gadgets, foes, build, length, pieces, chaos, mode, phase, timeLeft, teamScores, winner, players, vehicles, projectiles, pickups, objective } = w
  return { tick, mapId, gadgets, foes, build, length, pieces, chaos, mode, phase, timeLeft, teamScores, winner, players, vehicles, projectiles, pickups, objective }
}

export function addPlayer(w: World, o: { name: string; bot: boolean; cls?: ClassId }): number {
  if (w.players.length >= MAX_PLAYERS) throw new Error('Room is full')
  const id = w.nextPlayer++
  const p: Player = {
    id, name: o.name.trim().slice(0, 16) || 'Player', bot: o.bot, team: 0, cls: 'trooper', hook: null, zip: null, hookWait: 0, abilityWait: 0,
    pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: false, sliding: false,
    hp: PLAYER.hp, alive: false, weapon: 'rifle', guns: [], ammo: {}, spare: {}, reloading: false, reload: 0, vehicle: null, seat: 0,
    kills: 0, deaths: 0, score: 0, lastSeq: 0,
  }
  p.team = pickTeam(w, p)
  w.players.push(p)
  w.secrets.set(id, { input: cleanInput({ seq: 0, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: 0, viewTick: 0 }), held: 0, ...cold(), respawnAt: 0, ramAfter: 0, cls: o.cls ?? 'trooper', kit: null, shover: null, burnAfter: 0 })
  // With one life each, latecomers wait for the next match unless the mode still lets them in.
  if (RULES[w.mode].respawns || w.phase === 'results' || RULES[w.mode].joinable?.(w)) spawn(w, w.pending, p)
  return id
}

export function removePlayer(w: World, id: number): void {
  const p = w.players.find(p => p.id === id)
  if (!p) return
  unseat(w, p)
  removeGadgets(w, w.pending, id)
  w.players = w.players.filter(q => q !== p)
  w.secrets.delete(id)
  w.tracks.players.delete(id)
}

/** Switches mode and starts a new match at once. */
export function setMode(w: World, mode: ModeId): void {
  if (!Object.hasOwn(MODES, mode)) return
  w.mode = mode
  startMatch(w)
}

/** Switches map and starts a new match at once. */
export function setMap(w: World, map: MapDef): void {
  w.nextMap = map
  startMatch(w)
}

/** Allows or forbids building. Forbidding takes everything down. */
export function setBuild(w: World, on: boolean): void {
  w.build = on
  if (!on) clearPieces(w)
}

/** Takes effect at once for someone who has not yet done anything with their class, else at the next spawn. `now` skips that check. */
export function setClass(w: World, id: number, cls: ClassId, now = false): void {
  const s = w.secrets.get(id), p = w.players.find(p => p.id === id)
  if (!s || !p || !Object.hasOwn(CLASSES, cls)) return
  s.cls = cls
  if (!p.alive) return
  if (now) return dress(w, p, s)
  const unused = p.vehicle === null && p.abilityWait === 0 && (Object.entries(p.ammo) as [WeaponId, number][]).every(([g, n]) => n === WEAPONS[g].mag && (p.spare[g] ?? Infinity) >= WEAPONS[g].spare)
  if (!unused || w.chaos?.kind === 'rockets') return
  // Wounds stay, so changing is no way to heal.
  const health = p.hp / CLASSES[p.cls].hp
  dress(w, p, s)
  p.hp = Math.max(1, Math.round(p.hp * health))
}

/** Full health and guns of the class picked, or a rocket launcher while everyone has one. */
function dress(w: World, p: Player, s: Secret) {
  p.cls = s.cls
  const { hp } = CLASSES[p.cls], guns = RULES[w.mode].guns?.(w, p) ?? CLASSES[p.cls].guns
  p.hp = hp; p.weapon = guns[0]; p.guns = [...guns]; p.ammo = Object.fromEntries(guns.map(g => [g, WEAPONS[g].mag])); p.spare = RULES[w.mode].endless ? {} : Object.fromEntries(guns.map(g => [g, WEAPONS[g].spare])); p.reloading = false; p.reload = 0
  Object.assign(s, cold())
  s.kit = null
  if (w.chaos?.kind === 'rockets') armRockets(p, s)
}

/** Puts the world on a map: its buggies and pickups replace the old ones. */
function enterMap(w: World, map: MapDef) {
  w.map = map
  w.mapId = map.id
  w.vehicles = map.vehicleSpawns.map((s, n) => ({ id: n + 1, pos: { ...s.pos }, yaw: s.yaw, vel: { x: 0, y: 0, z: 0 }, hp: BUGGY.hp, alive: true, seats: [null, null] }))
  w.pickups = map.pickups.map((p, n) => ({ id: n + 1, kind: p.kind, pos: { ...p.pos }, available: true }))
  for (const p of w.players) { p.vehicle = null; p.seat = 0 }
  w.tracks.players.clear(); w.tracks.vehicles.clear(); w.tracks.gadgets.clear(); w.tracks.foes.clear(); w.vehicleBack.clear(); w.pickupBack.clear()
}

/** The smaller team, or the one with fewer humans. */
function pickTeam(w: World, p: Player): Team {
  const own = RULES[w.mode].team
  if (own) return own(w, p)
  if (!MODES[w.mode].teams) return 0
  const weight = (t: Team) => w.players.reduce((n, p) => n + (p.team === t ? (p.bot ? 100 : 101) : 0), 0)
  return weight(2) < weight(1) ? 2 : 1
}

function balanceTeams(w: World) {
  const own = RULES[w.mode].team
  if (own) { for (const p of w.players) p.team = own(w, p); return }
  if (!MODES[w.mode].teams) { for (const p of w.players) p.team = 0; return }
  for (const p of w.players) if (p.team === 0) p.team = pickTeam(w, p)
  for (;;) {
    const one = w.players.filter(p => p.team === 1), two = w.players.filter(p => p.team === 2)
    if (Math.abs(one.length - two.length) < 2) return
    const big = one.length > two.length ? one : two
    // Bots move first, then whoever joined last.
    const mover = big.findLast(p => p.bot) ?? big[big.length - 1]
    mover.team = mover.team === 1 ? 2 : 1
  }
}

function startMatch(w: World) {
  if (w.nextMap) { enterMap(w, w.nextMap); w.nextMap = null }
  w.phase = 'playing'
  // The seed tosses for ends, then they change every match, so no ground favours anyone for long.
  w.swapped = !w.swapped
  const { seconds } = goalOf(w.mode, w.length)
  w.phaseEnds = w.tick + seconds * TICK_RATE
  w.timeLeft = seconds
  w.teamScores = [0, 0, 0]
  w.winner = null
  w.projectiles = []
  w.gadgets = []
  w.foes = []
  w.pickups = w.pickups.filter(k => k.until === undefined)
  clearPieces(w)
  w.chaos = null
  w.chaosAt = w.tick + CHAOS.first * TICK_RATE
  w.objective = {}
  const vSpawns = RULES[w.mode].vehicleSpawns?.(w) ?? w.map.vehicleSpawns
  w.vehicles = vSpawns.map((s, n) => ({ id: n + 1, pos: { ...s.pos }, yaw: s.yaw, vel: { x: 0, y: 0, z: 0 }, hp: BUGGY.hp, alive: true, seats: [null, null] }))
  w.vehicles.forEach(v => resetVehicle(w, v))
  for (const k of w.pickups) k.available = k.kind === 'health' || RULES[w.mode].gunPickups !== false
  for (const p of w.players) { p.kills = p.deaths = p.score = 0; p.alive = false }
  w.pending.push({ t: 'phase', phase: 'playing' })
  RULES[w.mode].start?.(w)
  balanceTeams(w)
  for (const p of w.players) spawn(w, w.pending, p)
}

/** A player as the simulation holds them: public fields plus movement timers. */
export type MovingPlayer = Player & { move?: MoveState }

/** How far from the closest enemy people best come back: out of sight, but not out of the match. */
const SPAWN_NEAR = 38
function spawn(w: World, ev: GameEvent[], p: Player) {
  const special = RULES[w.mode].spawns?.(w), spawns = special ?? w.map.spawns, turned = !special && w.swapped && !RULES[w.mode].team
  // With flags to guard, people come back at their own end, however far the fight is.
  const [own, pull] = w.mode === 'ctf' ? [80, 0] : [15, 0.4]
  let best = spawns[0], top = -Infinity
  for (const s of spawns) {
    let foe = 200, crowd = 0
    for (const q of w.players) {
      if (!q.alive || q === p) continue
      const d = Math.hypot(q.pos.x - s.pos.x, q.pos.y - s.pos.y, q.pos.z - s.pos.z)
      if (p.team === 0 || q.team !== p.team) foe = Math.min(foe, d)
      if (d < 1.5) crowd = 40
    }
    const side = p.team === 0 || s.team === 0 ? 0 : (s.team === p.team) !== turned ? own : -own
    // A little chance keeps spawns from being predictable.
    const score = (foe > SPAWN_NEAR ? SPAWN_NEAR - (foe - SPAWN_NEAR) * pull : foe) + side - crowd + random(w) * 8
    if (score > top) { top = score; best = s }
  }
  best = RULES[w.mode].spawnAt?.(w, p) ?? best
  p.pos = { ...best.pos, y: Math.max(best.pos.y, w.map.heightAt(best.pos.x, best.pos.z)) }
  p.vel = { x: 0, y: 0, z: 0 }
  p.yaw = best.yaw; p.pitch = 0
  p.grounded = true; p.sliding = false
  ;(p as MovingPlayer).move = { ...ZERO_MOVE }
  letGo(p); p.hookWait = 0; p.abilityWait = 0
  p.alive = true
  p.vehicle = null; p.seat = 0
  const s = w.secrets.get(p.id)!
  dress(w, p, s)
  s.shover = null
  s.input = { ...s.input, moveX: 0, moveZ: 0, yaw: best.yaw, pitch: 0 }
  w.tracks.players.delete(p.id)
  ev.push({ t: 'spawn', id: p.id })
}

/** Movement counts these down on foot; riders get their hook and dash back too. */
function rest(p: Player) {
  p.hookWait = Math.max(0, p.hookWait - DT)
  if (p.cls === 'scout') p.abilityWait = Math.max(0, p.abilityWait - DT)
}

/** Lava bites and throws its victim up, high enough to steer or hook out. */
function stepLava(w: World, ev: GameEvent[]) {
  const inside = (o: Player | Vehicle) => w.map.lava.some(l => o.pos.y <= l.pos.y + 0.05 && Math.hypot(o.pos.x - l.pos.x, o.pos.z - l.pos.z) < l.radius)
  for (const p of w.players) {
    const s = w.secrets.get(p.id)!
    if (!p.alive || p.vehicle !== null || w.tick < s.burnAfter || !inside(p)) continue
    s.burnAfter = w.tick + LAVA.gap
    p.vel.y = LAVA.toss; p.grounded = false; p.sliding = false
    damage(w, ev, p, null, LAVA.damage, 'lava')
  }
  for (const v of w.vehicles) {
    if (!v.alive || w.tick % LAVA.gap !== 0 || !inside(v)) continue
    v.vel.y = LAVA.toss / 2
    damageVehicle(w, ev, v, null, LAVA.damage * 2, 'lava')
  }
}

/** Advances one tick. A player with no input repeats their last movement without firing. */
export function step(w: World, inputs: Map<number, Input>): GameEvent[] {
  const ev = w.pending
  w.pending = []
  w.tick++
  const pressed = new Map<number, number>()
  if (w.phase === 'playing' && RULES[w.mode].chaos !== false) stepChaos(w, ev)

  for (const p of w.players) {
    const s = w.secrets.get(p.id)!, raw = inputs.get(p.id)
    if (raw) {
      s.input = cleanInput(raw)
      pressed.set(p.id, s.input.buttons & ~s.held)
      s.held = s.input.buttons
      p.lastSeq = s.input.seq
    } else s.input = { ...s.input, buttons: s.input.buttons & REPEATED }
    if (!p.alive) continue
    if ((pressed.get(p.id) ?? 0) & Button.Use && !swapGun(w, ev, p)) useBuggy(w, p)
    // A mode can bar the driver's seat: the rider moves to the gunner's seat, or gets out if that is taken.
    if (p.vehicle !== null && p.seat === 0 && RULES[w.mode].canDrive?.(w, p) === false) {
      const v = w.vehicles.find(v => v.id === p.vehicle)!
      if (v.seats[1] === null) { v.seats[0] = null; v.seats[1] = p.id; p.seat = 1 }
      else useBuggy(w, p)
    }
    if (p.vehicle !== null) { p.yaw = s.input.yaw; p.pitch = s.input.pitch; rest(p); continue }
    const did = movePlayer(p, s.input, w.map, w.chaos?.kind, w), at = { by: p.id, pos: { ...p.pos } }
    if (did & Moved.Jump) ev.push({ t: 'jump', by: p.id })
    if (did & Moved.Hook) ev.push({ t: 'hook', by: p.id, pos: { ...(p.hook ?? p.pos) } })
    if (did & Moved.Tug) startTug(w, p, (p as MovingPlayer).move!.hookLen)
    if (did & Moved.Pad) ev.push({ t: 'pad', ...at })
    if (did & Moved.Zip) ev.push({ t: 'zip', by: p.id })
    if (did & Moved.Dash) ev.push({ t: 'ability', cls: 'scout', ...at })
  }
  stepVehicles(w, ev)

  // Everyone has moved: remember where, then let everyone shoot. Who goes first rotates, so join order gives no edge.
  for (const p of w.players) if (p.alive) record(w.tracks.players, p.id, w.tick, p)
  for (const v of w.vehicles) if (v.alive) record(w.tracks.vehicles, v.id, w.tick, v)
  for (let n = 0; n < w.players.length; n++) {
    const p = w.players[(n + w.tick) % w.players.length], s = w.secrets.get(p.id)!
    if (!p.alive || (p.vehicle !== null && p.seat === 0)) continue
    useAbility(w, ev, p, s.input, pressed.get(p.id) ?? 0)
    if (w.build && p.vehicle === null) useBuild(w, ev, p, s.input, pressed.get(p.id) ?? 0)
    useWeapon(w, ev, p, s, s.input, pressed.get(p.id) ?? 0)
  }
  stepFoes(w, ev)
  stepPieces(w, ev)
  stepGadgets(w, ev)
  stepProjectiles(w, ev)
  stepTugs(w)
  stepPickups(w, ev)
  stepLava(w, ev)

  for (const p of w.players) {
    if (p.alive) {
      if (w.map.waterY - p.pos.y > DROWN_DEPTH && w.tick % 10 === 0) damage(w, ev, p, null, 14, 'fall')
    } else if (w.tick >= w.secrets.get(p.id)!.respawnAt && RULES[w.mode].respawns && RULES[w.mode].mayRespawn?.(w, p) !== false) spawn(w, ev, p)
  }

  const rules = RULES[w.mode]
  if (w.phase === 'playing') {
    rules.tick?.(w, ev)
    if (w.tick >= w.phaseEnds || rules.finished(w)) {
      w.phase = 'results'
      endChaos(w)
      w.phaseEnds = w.tick + RESULTS_SECONDS * TICK_RATE
      w.winner = rules.winner(w)
      ev.push({ t: 'phase', phase: 'results' })
    }
  } else if (w.tick >= w.phaseEnds) {
    startMatch(w)
    ev.push(...w.pending)
    w.pending = []
  }
  w.timeLeft = (w.phaseEnds - w.tick) * DT
  for (const p of w.players) {
    p.guns = Object.keys(p.ammo) as WeaponId[]
    p.reload = reloadShare(p, w.secrets.get(p.id)!)
  }
  return ev
}
