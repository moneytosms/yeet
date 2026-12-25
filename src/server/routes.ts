// The HTTP side of rooms, without any server's own types: the Worker and a hosting device both answer with it.
import type { MapPick } from '../shared/maps.ts'
import { CODE_LETTERS, CODE_RE, MESSAGE_MAX } from '../shared/protocol.ts'
import type { ModeId, Rules } from '../shared/types.ts'
import { isMode } from './match.ts'
import { cleanRules, DEFAULT_RULES, isMapPick } from './sim.ts'

export interface Ask { method: string; path: string; size: number; upgrade: boolean; body(): Promise<unknown> }
export interface Answer { status: number; headers: Record<string, string>; body: string }

/** `create` makes the room and gives its code, or null if there is no place for one. */
export type Create = (mode: ModeId, pick: MapPick, rules: Rules) => Promise<string | null>

export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('')

/** `origin` has been allowed already. An answer with `join` means: connect this socket to that room. */
export async function route(ask: Ask, origin: string | null, create: Create): Promise<Answer | { join: string }> {
  const headers: Record<string, string> = origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}
  const no = (status: number, body: string) => ({ status, headers, body })

  if (ask.path === '/api/rooms') {
    if (ask.method === 'OPTIONS') return { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' }, body: '' }
    if (ask.method !== 'POST') return no(405, 'method not allowed')
    if (ask.size > MESSAGE_MAX) return no(413, 'too large')
    const body = await ask.body().catch(() => null) as { mode?: unknown; map?: unknown } | null
    if (!isMode(body?.mode)) return no(400, 'unknown mode')
    const pick = body.map ?? 'shuffle'
    if (!isMapPick(pick)) return no(400, 'unknown map')
    const code = await create(body.mode, pick, { ...DEFAULT_RULES, ...cleanRules(body) })
    if (!code) return no(503, 'no free code')
    return { status: 200, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) }
  }

  const code = ask.path.match(/^\/api\/rooms\/([^/]+)\/ws$/)?.[1].toUpperCase()
  if (code === undefined) return no(404, 'not found')
  if (!CODE_RE.test(code)) return no(400, 'bad room code')
  if (!ask.upgrade) return no(426, 'expected websocket')
  return { join: code }
}
