// The simulation as one object, so tests can swap the map or the bots.
import { createBot } from '../shared/bots.ts'
import { ISLAND } from '../shared/map.ts'
import { addPlayer, createWorld, driveBuggy, movePlayer, removePlayer, setMode, step, type Bot, type World } from '../shared/sim.ts'
import type { Input, MapDef } from '../shared/types.ts'

export interface Sim {
  map: MapDef
  createWorld: typeof createWorld
  addPlayer: typeof addPlayer
  removePlayer: typeof removePlayer
  setMode: typeof setMode
  step: typeof step
  movePlayer: typeof movePlayer
  driveBuggy: typeof driveBuggy
  createBot: typeof createBot
}

export const SIM: Sim = { map: ISLAND, createWorld, addPlayer, removePlayer, setMode, step, movePlayer, driveBuggy, createBot }

export const BOT_NAMES = ['Marlow', 'Pike', 'Sable', 'Juno', 'Brisk', 'Tamsin', 'Orrin', 'Wren']

export const idleInput = (seq: number, yaw: number, pitch: number, viewTick: number) =>
  ({ seq, moveX: 0, moveZ: 0, yaw, pitch, buttons: 0, viewTick })

/** A bot that throws, at birth or while thinking, just stands there instead of stopping the game. */
export function makeBot(sim: Sim, seed: number): Bot | null {
  try { return sim.createBot(seed, 'normal') } catch { return null }
}
export function botInput(bot: Bot | null, world: World, id: number): Input | null {
  try { return bot?.think(world, id) ?? null } catch { return null }
}
