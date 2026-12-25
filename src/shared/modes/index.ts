import type { World } from '../sim.ts'
import type { GameEvent, ModeId, Player, Snapshot, Team, Vec3, WeaponId } from '../types.ts'
import { ctf, type CtfState } from './ctf.ts'
import { ffa } from './ffa.ts'
import { koth, type KothState } from './koth.ts'
import { tdm } from './tdm.ts'
import { duckball, type DuckballState } from './duckball.ts'
import { gungame, type GungameState } from './gungame.ts'
import { infection, type InfectionState } from './infection.ts'
import { missions, type MissionState } from './missions.ts'
import { zone, type ZoneState } from './zone.ts'

/** Mode state kept on the world, so a world replays exactly. Each mode fills its own entry in start. */
export interface ModeState { koth?: KothState; ctf?: CtfState; zone?: ZoneState; gungame?: GungameState; infection?: InfectionState; duckball?: DuckballState; missions?: MissionState }

/** What makes one mode different from another. The simulation handles everything else. */
export interface ModeRules {
  /** False for one life each. */
  respawns: boolean
  /** A match begins. Scores are already zero. Set up w.objective here. */
  start?(w: World): void
  /** Runs once per tick while playing. */
  tick?(w: World, ev: GameEvent[]): void
  /** `killer` is null for drowning and self-kills. */
  onKill(w: World, killer: Player | null, victim: Player): void
  /** True ends the match before the clock does. */
  finished(w: World): boolean
  /** Who is ahead. Null is a draw. */
  winner(w: World): Snapshot['winner']
  /** True lets a player who joins mid-match spawn at once. Otherwise they wait for the next match. */
  joinable?(w: World): boolean
  /** False stops a player driving. The sim moves them to the gunner's seat, or out of the buggy. */
  canDrive?(w: World, p: Player): boolean
  /** Sides chosen by the mode instead of evenly. Asked for everyone when a match begins and for whoever joins later. */
  team?(w: World, p: Player): Team
  /** Guns to spawn with instead of the class's own, first one in hand. */
  guns?(w: World, p: Player): WeaponId[]
  /** False: guns on the map are not there. Health always is. */
  gunPickups?: boolean
  /** Magazines never run out. */
  endless?: boolean
  /** False: no party chaos. */
  chaos?: boolean
  /** Asked when a player's wait is over. False keeps them out. Only for modes that respawn. */
  mayRespawn?(w: World, p: Player): boolean
  /** Where to come back, for modes that keep a team together. */
  spawnAt?(w: World, p: Player): { pos: Vec3; yaw: number; team: Team } | null
  /** Bots only fill the room up to this many players. */
  crew?: number
  /** Seconds before a killed player respawns. RESPAWN_SECONDS when missing. */
  respawnSeconds?: number
  /** Spawns to use instead of w.map.spawns. */
  spawns?(w: World): World['map']['spawns']
  /** Buggy spawns to use instead of w.map.vehicleSpawns. */
  vehicleSpawns?(w: World): World['map']['vehicleSpawns']
  /** A shot, swing, air blast or explosion went by. The mode may push its own things about. `dir` is null for an explosion at `from`, `wide` is an air blast. */
  push?(w: World, ev: GameEvent[], by: Player | null, from: Vec3, dir: Vec3 | null, reach: number, power: number, wide?: boolean): void
}

export const RULES: Record<ModeId, ModeRules> = { ffa, tdm, koth, ctf, zone, gungame, infection, duckball, missions }
