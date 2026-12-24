import type { GameEvent, Input, MapDef, ModeId, Snapshot, Vec3 } from './types.ts'

/** Snapshot plus private simulation state. Owned by the simulation ticket, which may add fields. */
export interface World extends Snapshot {
  map: MapDef
  rng: number
}
export interface Bot { think(world: World, id: number): Input }

export function createWorld(_o: { mode: ModeId; seed: number; map: MapDef }): World { throw new Error('not built yet') }
export function addPlayer(_w: World, _o: { name: string; bot: boolean }): number { throw new Error('not built yet') }
export function removePlayer(_w: World, _id: number): void { throw new Error('not built yet') }
export function setMode(_w: World, _mode: ModeId): void { throw new Error('not built yet') }
/** Advances one tick. A player with no input repeats their last movement without firing. */
export function step(_w: World, _inputs: Map<number, Input>): GameEvent[] { throw new Error('not built yet') }
/** Movement only, for client prediction. Changes pos, vel, yaw, pitch, grounded and sliding. */
export function movePlayer(_p: { pos: Vec3 }, _i: Input, _map: MapDef): void { throw new Error('not built yet') }
