import type { MapPick } from './maps.ts'
import type { ClassId, GameEvent, Input, ModeId, Rules, Snapshot } from './types.ts'

export const PROTOCOL = 7

/**
 * Rooms: POST /api/rooms {mode, map?, build?, skill?, players?, length?} -> {code}; map is a MapPick, 'shuffle' when missing; the rest are the Rules.
 * Then WebSocket /api/rooms/:code/ws?name=...[&token=...][&cls=ClassId], cls being the class to start as.
 * Client messages are JSON text. 'snap' is a binary frame (see codec.ts), everything else is JSON text.
 */
export type ClientMsg =
  | { t: 'in'; inputs: Input[] }
  | { t: 'mode'; mode: ModeId }
  /** Host only. A map other than the current one starts a new match on it at once; 'shuffle' only changes what follows. */
  | { t: 'map'; map: MapPick }
  /** Takes effect at the next spawn. */
  | { t: 'class'; cls: ClassId }
  /** Host only. Applies at once; what is missing stays as it is. */
  | { t: 'rules'; rules: Partial<Rules> }
  | { t: 'ping'; at: number }

export type ServerMsg =
  /** Sent on joining, and again when the host role, the map pick or the rules change. The token rejoins the same player. */
  | { t: 'hi'; protocol: number; id: number; code: string; host: boolean; token: string; map: MapPick; rules: Rules }
  | { t: 'snap'; s: Snapshot; ev: GameEvent[] }
  | { t: 'pong'; at: number }
  | { t: 'no'; reason: string }

/** No I, L, O or Q: they are misread when a code is spoken or typed. */
export const CODE_LETTERS = 'ABCDEFGHJKMNPRSTUVWXYZ'
export const CODE_RE = new RegExp(`^[${CODE_LETTERS}]{5}$`)
export const NAME_MAX = 16
export const MESSAGE_MAX = 4096
export const BATCH_MAX = 10
export const REJOIN_MS = 30_000
/** Close code for a deliberate leave: the server frees the place at once. */
export const CLOSE_LEAVE = 4000
/** Close code for abuse: the client must not reconnect. */
export const CLOSE_ABUSE = 1008
