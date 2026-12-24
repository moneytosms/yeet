import type { GameEvent, MapDef, Snapshot } from '../../shared/types.ts'

export type CameraMode = 'third' | 'first' | 'top'
export interface CameraState { mode: CameraMode; yaw: number; pitch: number; aiming: boolean }
export interface GameRenderer {
  /** Draws one frame. */
  frame(view: Snapshot, selfId: number, cam: CameraState, dt: number): void
  events(ev: GameEvent[], selfId: number): void
  /** Ground point under a screen position (-1..1), for top-down mouse aim. */
  pick(x: number, y: number): { x: number; z: number } | null
  /** World direction through the crosshair, and the camera position. */
  aim(): { from: { x: number; y: number; z: number }; dir: { x: number; y: number; z: number } }
  resize(): void
  stats(): { calls: number; triangles: number; fps: number }
  dispose(): void
}
export type CreateRenderer = (canvas: HTMLCanvasElement, map: MapDef) => Promise<GameRenderer>
