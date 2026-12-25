// Hosting on the local network and finding others who do. Only inside the apps: a browser cannot open a server.
import type { LanAsk } from '../../server/lan.ts'
import type { Answer } from '../../server/routes.ts'
import type { MapPick } from '../../shared/maps.ts'
import { CODE_RE, NAME_MAX, PROTOCOL } from '../../shared/protocol.ts'
import type { ModeId, Rules } from '../../shared/types.ts'
import { parseAddress, reachable, type Net } from './addresses.ts'
import type { FromRoom, ToRoom } from './host-worker.ts'

export type NativeEvent =
  | { t: 'ask'; id: number; ask: LanAsk }
  | { t: 'open'; id: number; ask: LanAsk }
  | { t: 'data'; id: number; data: string }
  | { t: 'gone'; id: number; code: number }
  | { t: 'beacon'; address: string; text: string }

interface Call { yeet: number; name: string; code: string; players: number }
/** The app around the page: electron/preload.cjs, or the Android plugin behind native.ts. */
export interface Native {
  start(): Promise<{ port: number; nets: Net[] }>
  /** Closes every socket with CLOSE_HOST, so that the others know why. */
  stop(): void
  announce(call: Call): void
  answer(id: number, answer: Answer): void
  send(id: number, data: string | ArrayBuffer): void
  close(id: number, code: number, reason: string): void
  search(on: boolean): void
  listen(cb: (e: NativeEvent) => void): void
}

declare global { interface Window { yeetLan?: Native; Capacitor?: { isNativePlatform?(): boolean } } }

export const onPhone = () => !!window.Capacitor?.isNativePlatform?.()
/** The installed apps can host; a page in a browser can only join. */
export const inApp = () => !!window.yeetLan || onPhone()

let native: Promise<Native> | null = null
const listeners = new Set<(e: NativeEvent) => void>()
function getNative(): Promise<Native> {
  return native ??= (async () => {
    const found = window.yeetLan ?? await (await import('./native.ts')).androidLan()
    found.listen((e) => { for (const cb of listeners) cb(e) })
    return found
  })()
}

/** The host's own way into the room it hosts: the part of a WebSocket that NetSession uses. */
class InnerSocket {
  readyState = 1
  binaryType = ''
  onmessage: ((e: { data: unknown }) => void) | null = null
  onclose: ((e: { code: number }) => void) | null = null
  constructor(readonly id: number, private room: Hosting) {}
  send(data: string) { this.room.post({ t: 'data', id: this.id, data }) }
  close(code = 1005) {
    if (this.readyState !== 1) return
    this.room.post({ t: 'gone', id: this.id, code })
    this.closed(code)
  }
  closed(code: number) {
    this.readyState = 3
    this.onclose?.({ code })
  }
}

export interface Hosting {
  readonly code: string
  /** For our own session: not a real address, see hostSocket. */
  readonly server: string
  /** What friends type, best guess first; empty without any network. */
  readonly addresses: string[]
  post(m: ToRoom): void
  stop(): void
}

let hosting: (Hosting & { inner(url: URL): InnerSocket }) | null = null
export const currentHost = (): Hosting | null => hosting
/** A socket straight into the room, if this page hosts it. */
export const hostSocket = (url: URL) => (hosting && url.origin.replace(/^ws/, 'http') === hosting.server ? hosting.inner(url) as unknown as WebSocket : null)

export async function startHost(o: { name: string; mode: ModeId; map: MapPick; rules: Rules }): Promise<Hosting> {
  hosting?.stop()
  const lan = await getNative()
  const { port, nets } = await lan.start()
  const worker = new Worker(new URL('./host-worker.ts', import.meta.url), { type: 'module' })
  const post = (m: ToRoom) => worker.postMessage(m)
  const inside = new Map<number, InnerSocket>()
  const early: NativeEvent[] = []
  let code = '', lastInner = 0

  const heard = (e: NativeEvent) => {
    if (e.t === 'beacon') return
    code ? post(e) : early.push(e)
  }
  listeners.add(heard)
  const end = () => {
    listeners.delete(heard)
    worker.terminate()
    lan.stop()
  }
  const announce = (players: number) => lan.announce({ yeet: PROTOCOL, name: o.name, code, players })

  try {
    code = await new Promise<string>((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(e.message || 'The room could not start.'))
      worker.onmessage = (e: MessageEvent) => {
        const m = e.data as FromRoom
        if (m.t === 'created') resolve(m.code)
        else if (m.t === 'answer') lan.answer(m.id, m.answer)
        else if (m.t === 'people') { if (hosting) announce(m.n) }
        else {
          const own = inside.get(m.id)
          if (m.t === 'send') own ? own.onmessage?.({ data: m.data }) : lan.send(m.id, m.data)
          else if (own) { inside.delete(m.id); own.closed(m.code) } else lan.close(m.id, m.code, m.reason)
        }
      }
      post({ t: 'create', mode: o.mode, map: o.map, rules: o.rules })
    })
  } catch (e) {
    end()
    throw e
  }
  worker.onerror = (e) => console.error('room:', e.message)
  for (const e of early) heard(e)

  const mine: typeof hosting = hosting = {
    code, server: `http://127.0.0.1:${port}`, post,
    addresses: reachable(nets).map((a) => `${a}:${port}`),
    stop() {
      if (hosting !== mine) return
      hosting = null
      end()
    },
    inner(url) {
      // Below zero, so they never meet the native side's numbers.
      const socket = new InnerSocket(--lastInner, mine!)
      inside.set(socket.id, socket)
      post({ t: 'open', id: socket.id, ask: { method: 'GET', url: url.pathname + url.search, host: url.host, origin: null, body: '' } })
      return socket
    },
  }
  return mine
}

/** A game another device calls out. */
export interface Found { name: string; code: string; players: number; server: string; old: boolean }

/** What a call says, or null: anyone on the network can send anything. */
export function readCall(address: string, text: string): Found | null {
  let m: Partial<Call & { port: number }>
  try { m = JSON.parse(text) } catch { return null }
  const server = m && Number.isInteger(m.port) && parseAddress(`${address}:${m.port}`)
  if (!server || typeof m.yeet !== 'number' || typeof m.name !== 'string' || typeof m.code !== 'string' || !CODE_RE.test(m.code) || !Number.isInteger(m.players)) return null
  return { name: [...m.name.replace(/[\p{C}<>]/gu, '')].slice(0, NAME_MAX).join('') || 'Player', code: m.code, players: Math.max(0, Math.min(8, m.players!)), server, old: m.yeet !== PROTOCOL }
}

const QUIET_MS = 4000
/** Reports the games on this network whenever that changes. Returns how to stop. */
export function search(onChange: (games: Found[]) => void): () => void {
  const games = new Map<string, Found & { at: number }>()
  let shown = '', stopped = false
  const tell = () => {
    for (const [code, g] of games) if (performance.now() - g.at > QUIET_MS) games.delete(code)
    const list = [...games.values()].map(({ at, ...g }) => g).sort((a, b) => a.code.localeCompare(b.code)), key = JSON.stringify(list)
    if (key !== shown) { shown = key; onChange(list) }
  }
  const heard = (e: NativeEvent) => {
    const game = e.t === 'beacon' && games.size < 20 ? readCall(e.address, e.text) : null
    if (!game || game.code === hosting?.code) return
    // The same game can be heard on several networks: keep the address it was first heard from.
    games.set(game.code, { ...game, server: games.get(game.code)?.server ?? game.server, at: performance.now() })
    tell()
  }
  listeners.add(heard)
  const timer = setInterval(tell, 1000)
  void getNative().then((lan) => { if (!stopped) lan.search(true) }, () => {})
  return () => {
    stopped = true
    clearInterval(timer)
    listeners.delete(heard)
    void getNative().then((lan) => lan.search(false), () => {})
  }
}

