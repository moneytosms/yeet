// The simulation as one object, so tests can swap the map or the bots.
import { createBot, type Difficulty } from '../shared/bots.ts'
import { CLASSES, WEAPONS } from '../shared/constants.ts'
import { getMap, MAP_IDS, MAPS, mapAfter, type MapPick } from '../shared/maps.ts'
import { random } from '../shared/rng.ts'
import { addPlayer, createWorld, driveBuggy, movePlayer, removePlayer, setClass, setMap, setMode, step, type Bot, type World } from '../shared/sim.ts'
import type { ClassId, Input, MapId } from '../shared/types.ts'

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

/** Where a new room starts: the picked map, or any of them. */
export const firstMap = (pick: MapPick, seed: number): MapId => (pick === 'shuffle' ? MAP_IDS[(seed >>> 0) % MAP_IDS.length] : pick)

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

/**
 * Sets the class for the next spawn. With `now`, for someone who has only just been added, also dresses the
 * body they already have, because `addPlayer` spawns at once as a trooper.
 */
export function chooseClass(w: World, id: number, cls: ClassId, now = false) {
  setClass(w, id, cls)
  const p = w.players.find((p) => p.id === id)
  if (!now || !p?.alive) return
  const { guns, hp } = CLASSES[cls]
  Object.assign(p, { cls, hp, weapon: guns[0], ammo: Object.fromEntries(guns.map((g) => [g, WEAPONS[g].mag])) })
}

export function randomClass(rng: { rng: number }): ClassId {
  const ids = Object.keys(CLASSES) as ClassId[]
  return ids[Math.floor(random(rng) * ids.length)]
}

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
