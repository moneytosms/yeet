// The Durable Object around a Match, and the HTTP routes.
import { DurableObject } from 'cloudflare:workers'
import { REJOIN_MS } from '../shared/protocol.ts'
import type { MapPick } from '../shared/maps.ts'
import type { MapId, ModeId, Rules } from '../shared/types.ts'
import { Match, type Conn, type Saved } from './match.ts'
import { newCode, route } from './routes.ts'
import type { Sim } from './sim.ts'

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
    const answer = await route({
      method: request.method, path: url.pathname, size: Number(request.headers.get('Content-Length') ?? 0),
      upgrade: request.headers.get('Upgrade')?.toLowerCase() === 'websocket', body: () => request.json(),
    }, origin, async (mode, pick, rules) => {
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode()
        if (await env.ROOM.get(env.ROOM.idFromName(code)).create(mode, pick, rules)) return code
      }
      return null
    })
    if ('join' in answer) return env.ROOM.get(env.ROOM.idFromName(answer.join)).fetch(request)
    return new Response(answer.status === 204 ? null : answer.body, { status: answer.status, headers: answer.headers })
  },
}
