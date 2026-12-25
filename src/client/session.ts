import type { MapPick } from '../shared/maps.ts'
import type { ClassId, GameEvent, Input, ModeId, Rules, Snapshot } from '../shared/types.ts'

/** One running match, local or online. The game loop only talks to this. */
export interface Session {
  readonly selfId: number
  /** Room code, or null when playing solo. */
  readonly code: string | null
  readonly host: boolean
  /** What the host chose to play: one map, or 'shuffle'. */
  readonly mapPick: MapPick
  readonly rules: Rules
  /** Call at 30 Hz with fresh intent. */
  sendInput(input: Omit<Input, 'seq' | 'viewTick'>): void
  /**
   * The picture's own steady clock, set by the loop before every picture: ms, and how far it is from the last tick but
   * one (0) to the last (1). Without it the wall clock is used, which is not steady.
   */
  beat?: { now: number; part: number }
  /** State to draw now: self predicted, others interpolated. Null until the first snapshot. */
  view(): Snapshot | null
  onEvents(cb: (events: GameEvent[]) => void): void
  onClose(cb: (reason: string) => void): void
  setMode(mode: ModeId): void
  /** Host only. */
  setMap(map: MapPick): void
  /** Host only. */
  setRules(rules: Partial<Rules>): void
  /** Takes effect at the next spawn. */
  setClass(cls: ClassId): void
  /** Round trip in ms, 0 when solo. */
  ping(): number
  close(): void
}
