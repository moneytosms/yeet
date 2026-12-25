// What the game loop needs from the parts built elsewhere.
import type { ControlSettings } from '../input/keys.ts'
import type { MapPick } from '../../shared/maps.ts'
import type { ClassId, GameEvent, Input, MapDef, ModeId, Rules, Snapshot, Vec3 } from '../../shared/types.ts'
import type { CameraMode, CameraState, GameRenderer } from '../render/api.ts'
import type { Session } from '../session.ts'

export type Intent = Omit<Input, 'seq' | 'viewTick'>
export type Quality = 'auto' | 'low' | 'medium' | 'high'
export interface Settings extends ControlSettings { sensitivity: number; volume: number; quality: Quality; camera: CameraMode; leftHanded: boolean }

/** The input module's Controls. */
export interface GameInput {
  /** Live camera state, also written by the settings. */
  readonly camera: CameraState
  sensitivity: number
  /** Stick on the right, buttons on the left. */
  leftHanded?: boolean
  /** Takes the control settings: aim mode, keys, touch buttons, gyro, assist. */
  configure?(s: ControlSettings): void
  /** What was used last, for hints. */
  readonly device?: 'mouse' | 'touch' | 'pad'
  /** Switches to gun 1, 2 or the picked-up one: for a tap on the HUD's gun slots. */
  slot?(n: 1 | 2 | 3 | 4): void
  /** Set while there is something to use; false hides the touch Use button. */
  usable?: boolean
  /** Called for the gamepad's Start button. */
  onPause?: () => void
  /** Follow map swaps so aim rays and assist match the new world. */
  setMap?(map: MapDef): void
  /** Takes the mouse for looking around, where the browser allows it without a click. */
  capture?(): void
  /** Once per drawn frame while playing, before the renderer. */
  frame(view: Snapshot, selfId: number, dt: number): void
  /** Intent for one tick, read 30 times a second while playing. */
  sample(view: Snapshot, selfId: number, renderer: GameRenderer): Intent
  /** Own shots are shown before the server tells of them: `own` gives them, `heard` drops the server's copies, `mirror` feeds inputs from elsewhere. */
  own?(): GameEvent[]
  heard?(ev: GameEvent[], selfId: number): GameEvent[]
  mirror?(view: Snapshot, selfId: number, i: Intent): void
  /** How far a round could stray, radians, and whether an enemy is under the crosshair. */
  readonly cross?: { spread: number; on: boolean }
}

/** What createAudio() returns. */
export interface GameAudio {
  unlock(): void
  events(ev: GameEvent[], selfId: number, listener: { pos: Vec3; yaw: number }): void
  update(view: Snapshot, selfId: number, dt: number): void
  ui(name: 'click' | 'back' | 'start'): void
  setVolume(volume: number): void
  setMuted(muted: boolean): void
}

/** Where matches come from. Replaced by fakes in tests. */
export interface Sessions {
  solo(name: string, mode: ModeId, map?: MapPick, cls?: ClassId, rules?: Rules): Session
  create(mode: ModeId, server: string, map?: MapPick, rules?: Rules): Promise<string>
  join(o: { code: string; name: string; token?: string; server: string; cls?: ClassId }): Promise<Session & { token?: string }>
}

export interface GameDeps {
  renderer: GameRenderer & { setQuality?(quality: Quality): void }
  input: GameInput
  audio: GameAudio
  sessions?: Sessions
}
