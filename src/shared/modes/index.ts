import type { World } from '../sim.ts'
import type { GameEvent, ModeId, Player, Snapshot } from '../types.ts'
import { ctf, type CtfState } from './ctf.ts'
import { ffa } from './ffa.ts'
import { koth, type KothState } from './koth.ts'
import { tdm } from './tdm.ts'
import { zone, type ZoneState } from './zone.ts'

/** Mode state kept on the world, so a world replays exactly. Each mode fills its own entry in start. */
export interface ModeState { koth?: KothState; ctf?: CtfState; zone?: ZoneState }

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
}

export const RULES: Record<ModeId, ModeRules> = { ffa, tdm, koth, ctf, zone }
