import type { World } from '../sim.ts'
import type { GameEvent, ModeId, Player, Snapshot } from '../types.ts'
import { ffa } from './ffa.ts'
import { tdm } from './tdm.ts'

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
}

// King of the hill, capture the flag and zone play as deathmatch until their rules exist.
export const RULES: Record<ModeId, ModeRules> = { ffa, tdm, koth: tdm, ctf: tdm, zone: ffa }
