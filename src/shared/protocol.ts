import type { GameEvent, Input, ModeId, Snapshot } from './types.ts'

export const PROTOCOL = 1
/** Rooms: POST /api/rooms {mode} -> {code}. Then WebSocket /api/rooms/:code/ws?name=... */
export type ClientMsg =
  | { t: 'in'; inputs: Input[] }
  | { t: 'mode'; mode: ModeId }
  | { t: 'ping'; at: number }

export type ServerMsg =
  | { t: 'hi'; protocol: number; id: number; code: string; host: boolean }
  | { t: 'snap'; s: Snapshot; ev: GameEvent[] }
  | { t: 'pong'; at: number }
  | { t: 'no'; reason: string }
