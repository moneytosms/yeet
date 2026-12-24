// The Durable Object around a Match, and the HTTP routes.
import { DurableObject } from 'cloudflare:workers'
import { CODE_LETTERS, CODE_RE, MESSAGE_MAX, REJOIN_MS } from '../shared/protocol.ts'
import type { MapPick } from '../shared/maps.ts'
import type { MapId, ModeId, Rules } from '../shared/types.ts'
import { isMode, Match, type Conn, type Saved } from './match.ts'
import { cleanRules, DEFAULT_RULES, isMapPick, type Sim } from './sim.ts'

/** Only what the routes call, spelled out: the generated stub type of a class factory does not resolve. */
interface RoomStub { create(mode: ModeId, pick: MapPick, rules: Rules): Promise<boolean>; fetch(request: Request): Promise<Response> }
export interface Env {
  ROOM: { idFromName(name: string): DurableObjectId; get(id: DurableObjectId): RoomStub }
  ASSETS: Fetcher
}

/** How long a new room waits for its first player. */
const UNUSED_MS = 5 * 60_000
/** expires is null while somebody is in the room. */
/** pick, mapId and rules are missing from rooms stored before there were any. */
interface Meta { mode: ModeId; pick?: MapPick; mapId?: MapId; rules?: Rules; expires: number | null; saved: Saved[] }

export function roomClass(sim: Sim) {
  return class Room extends DurableObject<Env> {
    private match: Match | null = null

    /** False if the code is already taken. */
    async create(mode: ModeId, pick: MapPick, rules: Rules): Promise<boolean> {
      const meta = await this.ctx.storage.get<Meta>('meta')
      if (meta && (meta.expires === null || meta.expires > Date.now())) return false
      this.match = null
      await this.ctx.storage.put<Meta>('meta', { mode, pick, rules, expires: Date.now() + UNUSED_MS, saved: [] })
      return true
    }

    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url)
      const code = url.pathname.split('/')[3].toUpperCase()
      const meta = await this.ctx.storage.get<Meta>('meta')
      const [client, server] = Object.values(new WebSocketPair())
      server.accept()
      const conn: Conn = {
        send: (data) => server.send(data),
        close: (c, reason) => { try { server.close(c, reason) } catch { /* already closed */ } },
      }
      const response = new Response(null, { status: 101, webSocket: client })
      if (!meta || (meta.expires !== null && meta.expires <= Date.now())) {
        this.match = null
        // Accepted, then refused, because a browser cannot read the status of a failed upgrade.
        conn.send(JSON.stringify({ t: 'no', reason: 'No room with that code' }))
        conn.close(1000, 'no room')
        return response
      }
      if (!this.match) {
        const match: Match = new Match(sim, {
          code, mode: meta.mode, pick: meta.pick, mapId: meta.mapId, rules: meta.rules, seed: crypto.getRandomValues(new Uint32Array(1))[0], saved: meta.saved,
          // The stopped match stays in memory so a rejoin carries on where it was. Cloudflare may
          // evict it, which is why the scores are stored as well.
          onEmpty: (saved) => {
            void this.ctx.storage.put<Meta>('meta', { mode: match.world.mode, pick: match.pick, mapId: match.world.mapId, rules: match.rules, expires: Date.now() + REJOIN_MS, saved })
          },
        })
        this.match = match
      }
      const match = this.match
      server.addEventListener('message', (e) => match.message(conn, e.data))
      const gone = (c: number) => match.leave(conn, c)
      server.addEventListener('close', (e) => gone(e.code))
      server.addEventListener('error', () => gone(1006))
      if (match.join(conn, url.searchParams.get('name'), url.searchParams.get('token'), url.searchParams.get('cls')) && meta.expires !== null)
        await this.ctx.storage.put<Meta>('meta', { ...meta, expires: null, saved: [] })
      return response
    }
  }
}

/** Our own page, local development, the Android and desktop wrappers, and tools that send no Origin. */
export function originAllowed(origin: string | null, url: URL): boolean {
  if (origin === null || origin === 'null' || origin.startsWith('file://') || origin === 'capacitor://localhost' || origin === 'app://game') return true
  try {
    const o = new URL(origin)
    return o.host === url.host || o.hostname === 'localhost' || o.hostname === '127.0.0.1'
  } catch { return false }
}

export const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)

    const origin = request.headers.get('Origin')
    if (!originAllowed(origin, url)) return new Response('origin not allowed', { status: 403 })
    const headers: Record<string, string> = origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}

    if (url.pathname === '/api/rooms') {
      if (request.method === 'OPTIONS')
        return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } })
      if (request.method !== 'POST') return new Response('method not allowed', { status: 405, headers })
      if (Number(request.headers.get('Content-Length') ?? 0) > MESSAGE_MAX) return new Response('too large', { status: 413, headers })
      const body = await request.json().catch(() => null) as { mode?: unknown; map?: unknown } | null
      if (!isMode(body?.mode)) return new Response('unknown mode', { status: 400, headers })
      const pick = body.map ?? 'shuffle'
      if (!isMapPick(pick)) return new Response('unknown map', { status: 400, headers })
      for (let tries = 0; tries < 5; tries++) {
        const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('')
        if (await env.ROOM.get(env.ROOM.idFromName(code)).create(body.mode, pick, { ...DEFAULT_RULES, ...cleanRules(body) })) return Response.json({ code }, { headers })
      }
      return new Response('no free code', { status: 503, headers })
    }

    const code = url.pathname.match(/^\/api\/rooms\/([^/]+)\/ws$/)?.[1].toUpperCase()
    if (code === undefined) return new Response('not found', { status: 404, headers })
    if (!CODE_RE.test(code)) return new Response('bad room code', { status: 400, headers })
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426, headers })
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(request)
  },
}
