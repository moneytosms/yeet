// The simulation as one object, so tests and the dev server can swap in a fake.
import { createBot } from '../shared/bots.ts'
import { ISLAND } from '../shared/map.ts'
import { addPlayer, createWorld, movePlayer, removePlayer, setMode, step } from '../shared/sim.ts'
import type { MapDef } from '../shared/types.ts'

export interface Sim {
  map: MapDef
  createWorld: typeof createWorld
  addPlayer: typeof addPlayer
  removePlayer: typeof removePlayer
  setMode: typeof setMode
  step: typeof step
  movePlayer: typeof movePlayer
  createBot: typeof createBot
}

export const SIM: Sim = { map: ISLAND, createWorld, addPlayer, removePlayer, setMode, step, movePlayer, createBot }

export const BOT_NAMES = ['Marlow', 'Pike', 'Sable', 'Juno', 'Brisk', 'Tamsin', 'Orrin', 'Wren']

export const idleInput = (seq: number, yaw: number, pitch: number, viewTick: number) =>
  ({ seq, moveX: 0, moveZ: 0, yaw, pitch, buttons: 0, viewTick })
