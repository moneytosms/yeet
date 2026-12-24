import { ISLAND } from '../src/shared/map.ts'
import { propBoxes } from '../src/shared/props.ts'
import { addPlayer, createWorld, step, type MovingPlayer, type World } from '../src/shared/sim.ts'
import type { Box, GameEvent, Input, MapDef, ModeId, Player } from '../src/shared/types.ts'

const box = (x: number, y: number, z: number, w: number, h: number, d: number): Box =>
  ({ min: { x: x - w / 2, y, z: z - d / 2 }, max: { x: x + w / 2, y: y + h, z: z + d / 2 } })

/**
 * Flat ground with, along -Z: a wall at z -10. Along +X: a hill rising from x 20 to 5 m at x 30, then a cliff
 * face from x 34. A ramp prop at (-20, 0) climbing towards -Z, a 1.4 m crate at (-10, 10), a 0.5 m kerb at (0, 20),
 * and deep water past z 60.
 */
export const TEST_MAP: MapDef = {
  id: 'island', look: ISLAND.look, places: [], ziplines: [], pads: [], vents: [], lava: [], 
  radius: 80, waterY: -1,
  heightAt: (x, z) => z > 60 ? Math.max(-6, -(z - 60)) : x < 20 ? 0 : x < 30 ? (x - 20) / 2 : x < 34 ? 5 : Math.min(15, 5 + (x - 34) * 3),
  props: [],
  boxes: [
    box(0, 0, -10, 12, 3, 0.4), box(-10, 0, 10, 1.4, 1.4, 1.4), box(0, 0, 20, 4, 0.5, 4),
    ...propBoxes({ model: 'ramp', pos: { x: -20, y: 0, z: 0 }, rot: 0 }),
  ],
  spawns: [
    { pos: { x: -40, y: 0, z: -40 }, yaw: 0, team: 1 }, { pos: { x: -30, y: 0, z: -40 }, yaw: 0, team: 1 },
    { pos: { x: 10, y: 0, z: 45 }, yaw: 0, team: 2 }, { pos: { x: -10, y: 0, z: 45 }, yaw: 0, team: 2 },
  ],
  vehicleSpawns: [{ pos: { x: -40, y: 0, z: 20 }, yaw: 0 }, { pos: { x: -50, y: 0, z: 20 }, yaw: 0 }],
  pickups: [{ kind: 'shotgun', pos: { x: -60, y: 0, z: 0 } }, { kind: 'health', pos: { x: -60, y: 0, z: 10 } }],
  hills: [{ pos: { x: 0, y: 0, z: 0 }, radius: 5 }],
  flags: [{ x: -40, y: 0, z: 0 }, { x: 40, y: 0, z: 0 }],
}

export const input = (o: Partial<Input> = {}): Input =>
  ({ seq: 1, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: 0, viewTick: Number.MAX_SAFE_INTEGER, ...o })

/** A world with `count` players; returns them in join order. */
export function setup(count: number, mode: ModeId = 'ffa', seed = 1): { w: World; p: Player[] } {
  const w = createWorld({ mode, seed, map: TEST_MAP })
  for (let n = 0; n < count; n++) addPlayer(w, { name: `P${n}`, bot: false })
  return { w, p: [...w.players] }
}

export function put(p: Player, x: number, y: number, z: number, yaw = 0) {
  p.pos = { x, y, z }; p.vel = { x: 0, y: 0, z: 0 }; p.yaw = yaw; p.grounded = true; p.sliding = false
  ;(p as MovingPlayer).move = undefined
}

/** Steps `ticks` times with the same inputs (player to partial input) and returns every event. */
export function run(w: World, ticks: number, inputs: [Player, Partial<Input>][] = []): GameEvent[] {
  const ev: GameEvent[] = []
  for (let n = 0; n < ticks; n++) ev.push(...step(w, new Map(inputs.map(([p, i]) => [p.id, input({ ...i, seq: w.tick + 1 })]))))
  return ev
}

/** Yaw and pitch from one player's eye to a height above another's feet. */
export function aimAt(a: Player, b: Player, height = 1): { yaw: number; pitch: number } {
  const x = b.pos.x - a.pos.x, y = b.pos.y + height - a.pos.y - 1.6, z = b.pos.z - a.pos.z
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }
}
export const only = <T extends GameEvent['t']>(ev: GameEvent[], t: T) => ev.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t)
