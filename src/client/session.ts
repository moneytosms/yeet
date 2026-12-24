import type { MapPick } from '../shared/maps.ts'
import type { ClassId, GameEvent, Input, ModeId, Snapshot } from '../shared/types.ts'

/** One running match, local or online. The game loop only talks to this. */
export interface Session {
  readonly selfId: number
  /** Room code, or null when playing solo. */
  readonly code: string | null
  readonly host: boolean
  /** What the host chose to play: one map, or 'shuffle'. */
  readonly mapPick: MapPick
  /** Call at 30 Hz with fresh intent. */
  sendInput(input: Omit<Input, 'seq' | 'viewTick'>): void
  /** State to draw now: self predicted, others interpolated. Null until the first snapshot. */
  view(): Snapshot | null
  onEvents(cb: (events: GameEvent[]) => void): void
  onClose(cb: (reason: string) => void): void
  setMode(mode: ModeId): void
  /** Host only. */
  setMap(map: MapPick): void
  /** Takes effect at the next spawn. */
  setClass(cls: ClassId): void
  /** Round trip in ms, 0 when solo. */
  ping(): number
  close(): void
}
