// The wind-up ducks of the missions mode: how they think, move, hurt and get hurt. Not built yet: these are the calls
// the simulation and combat already make.
import type { World } from './sim.ts'
import type { Foe, GameEvent, Player, Vec3 } from './types.ts'

/** A foe as the simulation holds it. */
export interface LiveFoe extends Foe {
  /** Health left, in the same points as players. */
  life: number
}

/** Once a tick while playing or in results, after players have moved and shot. */
export function stepFoes(_w: World, _ev: GameEvent[]): void {}

/** The first living foe a ray meets before `max`. */
export function rayFoe(_w: World, _o: Vec3, _d: Vec3, _max: number): { t: number; foe: LiveFoe; head: boolean } | null { return null }

export function hurtFoe(_w: World, _ev: GameEvent[], _foe: LiveFoe, _by: Player | null, _dmg: number, _head: boolean, _pos: Vec3): void {}

/** An explosion, or with no damage a party bomb. `push` is the speed it gives at the centre. */
export function blastFoes(_w: World, _ev: GameEvent[], _pos: Vec3, _by: Player | null, _radius: number, _dmg: number, _push: number): void {}

/** The air cannon: `share` says how much of `shove` reaches a point, 0 for none. */
export function shoveFoes(_w: World, _d: Vec3, _shove: number, _share: (at: Vec3) => number): void {}
