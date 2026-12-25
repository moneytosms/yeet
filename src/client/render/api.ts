import type { Plan } from '../../shared/build.ts'
import type { GameEvent, MapDef, PieceKind, Snapshot } from '../../shared/types.ts'

export type CameraMode = 'third' | 'first' | 'top'
/** Building instead of shooting: what the next press puts up, and where, once known. */
export interface BuildState { kind: PieceKind; turn: number; plan: Plan | null }
export interface CameraState { mode: CameraMode; yaw: number; pitch: number; aiming: boolean; /** Third person looks over the right (1) or left (-1) shoulder. */ shoulder?: 1 | -1
  /** Set by the renderer while the view is through a scope. */ scoped?: boolean; /** Power picked on a scope that can change it. */ zoom?: number
  /** Set by the controls while build mode is on. */ build?: BuildState | null }
export interface GameRenderer {
  /** Draws one frame. */
  frame(view: Snapshot, selfId: number, cam: CameraState, dt: number): void
  /** Draws the whole island from high up, for the menu backdrop. */
  orbit(view: Snapshot, angle: number, dt: number): void
  /** 'auto' follows the measured frame time. */
  setQuality(quality: 'auto' | 'low' | 'medium' | 'high'): void
  /** No camera shake, kick or widening. Starts on if the system asks for reduced motion. */
  reduceMotion: boolean
  /** Swaps the whole world, loading the models it needs. Resolves when it can be drawn. */
  setMap(map: MapDef, progress?: (done: number) => void): Promise<void>
  events(ev: GameEvent[], selfId: number): void
  /** Ground point under a screen position (-1..1), for top-down mouse aim. */
  pick(x: number, y: number): { x: number; z: number } | null
  /** World direction through the crosshair, and the camera position. */
  aim(): { from: { x: number; y: number; z: number }; dir: { x: number; y: number; z: number } }
  /** Projects a world point to viewport CSS pixels. */
  project?(pos: { x: number; y: number; z: number }): { x: number; y: number; behind: boolean } | null
  resize(): void
  stats(): { calls: number; triangles: number; fps: number; quality?: string; /** Milliseconds of work the map's shape took. */ build?: number; /** Geometries on the GPU. */ memory?: number }
  /** Resolves once the full-detail models have replaced the light ones. */
  readonly ready?: Promise<void>
  dispose(): void
}
/** progress runs from 0 to 1 while the first models load. */
export type CreateRenderer = (canvas: HTMLCanvasElement, map: MapDef, progress?: (done: number) => void) => Promise<GameRenderer>
