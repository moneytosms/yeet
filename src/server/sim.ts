// The simulation as one object, so tests can swap the map or the bots.
import { botLevels, createBot, type Difficulty } from '../shared/bots.ts'
import { CLASSES, MAX_PLAYERS } from '../shared/constants.ts'
import { getMap, MAPS, READY, mapAfter, type MapPick } from '../shared/maps.ts'
import { RULES } from '../shared/modes/index.ts'
import { random } from '../shared/rng.ts'
import { addPlayer, createWorld, driveBuggy, movePlayer, removePlayer, setBuild, setClass, setMap, setMode, step, type Bot, type World } from '../shared/sim.ts'
import type { ClassId, Input, MapId, ModeId, Rules } from '../shared/types.ts'

export interface Sim {
  getMap: typeof getMap
  createWorld: typeof createWorld
  addPlayer: typeof addPlayer
  removePlayer: typeof removePlayer
  setMode: typeof setMode
  step: typeof step
  movePlayer: typeof movePlayer
  driveBuggy: typeof driveBuggy
  createBot: typeof createBot
}

export const SIM: Sim = { getMap, createWorld, addPlayer, removePlayer, setMode, step, movePlayer, driveBuggy, createBot }

export const isMapPick = (v: unknown): v is MapPick => typeof v === 'string' && (v === 'shuffle' || Object.hasOwn(MAPS, v))
export const isClass = (v: unknown): v is ClassId => typeof v === 'string' && Object.hasOwn(CLASSES, v)

export const DEFAULT_RULES: Rules = { build: false, skill: 'normal', players: MAX_PLAYERS, length: 'normal' }
/** Keeps what is valid of something a client sent. */
export function cleanRules(v: unknown): Partial<Rules> {
  const r = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>, out: Partial<Rules> = {}
  if (typeof r.build === 'boolean') out.build = r.build
  if (r.skill === 'easy' || r.skill === 'normal' || r.skill === 'hard') out.skill = r.skill
  if (Number.isInteger(r.players) && (r.players as number) >= 1 && (r.players as number) <= MAX_PLAYERS) out.players = r.players as number
  if (r.length === 'short' || r.length === 'normal' || r.length === 'long') out.length = r.length
  return out
}
/** Changes a running world and hands its bots new brains when their level changes. */
export function applyRules(sim: Sim, w: World, rules: Partial<Rules>, bots: Map<number, Bot | null>, seed: number) {
  if (rules.build !== undefined && rules.build !== w.build) setBuild(w, rules.build)
  if (rules.length !== undefined) w.length = rules.length
  if (rules.skill === undefined || rules.skill === w.skill) return
  w.skill = rules.skill
  let n = 0
  for (const id of bots.keys()) bots.set(id, makeBot(sim, seed + ++n, botLevels(w.skill)[(n - 1) % 7]))
}

/** Where a new room starts: the picked map, or any of them. */
export const firstMap = (pick: MapPick, seed: number): MapId => (pick === 'shuffle' ? READY[(seed >>> 0) % READY.length] : pick)

/** During the results, sets the map the next match starts on. */
export function aimNext(sim: Sim, w: World, pick: MapPick) {
  if (w.phase !== 'results') return
  const next = mapAfter(w.mapId, pick)
  w.nextMap = next === w.mapId ? null : sim.getMap(next)
}

/** The host chose. Another map starts at once; otherwise only what follows changes. */
export function pickMap(sim: Sim, w: World, pick: MapPick) {
  if (pick !== 'shuffle' && pick !== w.mapId) setMap(w, sim.getMap(pick))
  else aimNext(sim, w, pick)
}

/** One tick, then the rotation if that ended the match. */
export function advance(sim: Sim, w: World, inputs: Map<number, Input>, pick: MapPick) {
  const before = w.phase
  const events = sim.step(w, inputs)
  if (before !== w.phase) aimNext(sim, w, pick)
  return events
}

/** Sets the class for the next spawn. With `now`, for someone who has only just been added, at once. */
export function chooseClass(w: World, id: number, cls: ClassId, now = false) {
  setClass(w, id, cls, now)
}

export function randomClass(rng: { rng: number }): ClassId {
  const ids = Object.keys(CLASSES) as ClassId[]
  return ids[Math.floor(random(rng) * ids.length)]
}

/** How many players bots fill a room up to. Infection is nothing with fewer than four. */
export const crewOf = (mode: ModeId, players: number) => Math.min(RULES[mode].crew ?? MAX_PLAYERS, Math.max(mode === 'infection' ? 4 : 1, players))

export const BOT_NAMES = ['Marlow', 'Pike', 'Sable', 'Juno', 'Brisk', 'Tamsin', 'Orrin', 'Wren']

export const idleInput = (seq: number, yaw: number, pitch: number, viewTick: number) =>
  ({ seq, moveX: 0, moveZ: 0, yaw, pitch, buttons: 0, viewTick })

/** A bot that throws, at birth or while thinking, just stands there instead of stopping the game. */
export function makeBot(sim: Sim, seed: number, difficulty: Difficulty): Bot | null {
  try { return sim.createBot(seed, difficulty) } catch { return null }
}
export function botInput(bot: Bot | null, world: World, id: number): Input | null {
  try { return bot?.think(world, id) ?? null } catch { return null }
}
