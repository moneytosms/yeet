// Building: walls, floors and ramps on a 3 m grid, for rooms that allow it. Not built yet: these are the calls the
// simulation and combat already make. Whatever changes w.pieces must also raise w.piecesRev, or clients do not hear of it.
import type { World } from './sim.ts'
import type { GameEvent, Input, Piece, Player, Vec3 } from './types.ts'

/** Placing, for one player on foot, once a tick. `pressed` holds the buttons that went down this tick. */
export function useBuild(_w: World, _ev: GameEvent[], _p: Player, _i: Input, _pressed: number): void {}

/** Once a tick: carried pieces come back, unsupported ones fall. */
export function stepPieces(_w: World, _ev: GameEvent[]): void {}

/** Takes everything down: a new match, a new map, or building was switched off. */
export function clearPieces(w: World): void {
  if (!w.pieces.length) return
  w.pieces = []
  w.piecesRev++
}

/** The first piece a ray meets, up to and including `max`. */
export function rayPiece(_w: World, _o: Vec3, _d: Vec3, _max: number): { t: number; piece: Piece } | null { return null }

export function hurtPiece(_w: World, _ev: GameEvent[], _piece: Piece, _by: Player | null, _dmg: number): void {}

export function blastPieces(_w: World, _ev: GameEvent[], _pos: Vec3, _by: Player | null, _radius: number, _dmg: number): void {}
