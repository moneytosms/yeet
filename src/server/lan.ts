// The one room a device hosts for its own network. It runs in a web worker of the app; the app's native side
// only carries frames, so sockets are numbers here.
import type { MapPick } from '../shared/maps.ts'
import type { ModeId, Rules } from '../shared/types.ts'
import { Match, type Conn } from './match.ts'
import { newCode, route, type Answer } from './routes.ts'
import type { Sim } from './sim.ts'

/** What the native server passes on of an HTTP request or a WebSocket upgrade. */
export interface LanAsk { method: string; url: string; host: string; origin: string | null; body: string }

export interface Wire {
  send(id: number, data: string | ArrayBuffer): void
  close(id: number, code: number, reason: string): void
  /** How many people are playing. */
  people(n: number): void
}

/** The pages inside our own apps: Electron and Android. */
const APPS = ['app://game', 'http://localhost']

/**
 * Only the page this device serves and our own apps. The host must be a plain address: a foreign page can point
 * its own domain at this device, but then that domain is what the browser calls the host. No origin is no browser.
 */
export function lanOriginAllowed(origin: string | null, host: string): boolean {
  if (origin === null || APPS.includes(origin)) return true
  return /^(\d{1,3}\.){3}\d{1,3}(:\d+)?$/.test(host) && origin === `http://${host}`
}

export class LanRoom {
  private match: Match | null = null
  private code = ''
  private conns = new Map<number, Conn>()

  constructor(private sim: Sim, private wire: Wire) {}

  /** There is one room: whoever asks for another gets this one. */
  create(mode: ModeId, pick: MapPick, rules: Rules): string {
    if (this.match) return this.code
    this.code = newCode()
    this.match = new Match(this.sim, { code: this.code, mode, pick, rules, seed: crypto.getRandomValues(new Uint32Array(1))[0], onEmpty() {} })
    return this.code
  }

  private route(ask: LanAsk, upgrade: boolean) {
    return route({
      method: ask.method, path: new URL(ask.url, 'http://lan').pathname, size: ask.body.length, upgrade,
      body: async () => JSON.parse(ask.body),
    }, ask.origin, async (mode, pick, rules) => this.create(mode, pick, rules))
  }

  async ask(ask: LanAsk): Promise<Answer> {
    if (!lanOriginAllowed(ask.origin, ask.host)) return { status: 403, headers: {}, body: 'origin not allowed' }
    const answer = await this.route(ask, false)
    return 'join' in answer ? { status: 426, headers: {}, body: 'expected websocket' } : answer
  }

  /** The upgrade was accepted already, so a refusal closes the socket. */
  async open(id: number, ask: LanAsk) {
    const conn: Conn = { send: (data) => this.wire.send(id, data), close: (code, reason) => this.wire.close(id, code, reason) }
    if (!lanOriginAllowed(ask.origin, ask.host)) return conn.close(1008, 'origin not allowed')
    // Known at once, so that messages and a close that come while routing are not lost.
    this.conns.set(id, conn)
    const answer = await this.route(ask, true)
    if (!this.conns.has(id)) return
    if (!('join' in answer) || !this.match || answer.join !== this.code) {
      this.conns.delete(id)
      conn.send(JSON.stringify({ t: 'no', reason: 'No room with that code' }))
      return conn.close(1000, 'no room')
    }
    const query = new URL(ask.url, 'http://lan').searchParams
    if (!this.match.join(conn, query.get('name'), query.get('token'), query.get('cls'))) this.conns.delete(id)
    this.wire.people(this.match.people)
  }

  message(id: number, data: unknown) {
    const conn = this.conns.get(id)
    if (conn) this.match?.message(conn, data)
  }

  gone(id: number, code: number) {
    const conn = this.conns.get(id)
    if (!conn) return
    this.conns.delete(id)
    this.match?.leave(conn, code)
    if (this.match) this.wire.people(this.match.people)
  }
}
