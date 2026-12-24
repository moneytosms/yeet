import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Match, type Conn, type Saved } from '../src/server/match.ts'
import { originAllowed } from '../src/server/room.ts'
import { SIM } from '../src/server/sim.ts'
import { decodeSnap } from '../src/shared/codec.ts'
import { CLOSE_ABUSE, CLOSE_LEAVE, CODE_RE } from '../src/shared/protocol.ts'

vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }))
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function client() {
  const c = {
    texts: [] as any[], snaps: [] as ArrayBuffer[], closed: 0,
    send(d: string | ArrayBuffer) { if (typeof d === 'string') c.texts.push(JSON.parse(d)); else c.snaps.push(d) },
    close(code: number) { c.closed = code },
    get hi() { return c.texts.filter((m) => m.t === 'hi').at(-1) },
    get last() { return decodeSnap(c.snaps.at(-1)!).s },
  }
  return c satisfies Conn
}
function room(saved?: Saved[]) {
  const empty = vi.fn<(s: Saved[]) => void>()
  const match = new Match(SIM, { code: 'ABCDE', mode: 'ffa', seed: 1, saved, onEmpty: empty })
  return { match, empty }
}
const input = (seq: number) => ({ seq, moveX: 0, moveZ: 1, yaw: 0, pitch: 0, buttons: 0, viewTick: 0 })
const send = (m: Match, c: Conn, msg: unknown) => m.message(c, JSON.stringify(msg))

test('ticks at 30 Hz, snapshots at 15 Hz, bots fill and make way', async () => {
  const { match } = room()
  const a = client()
  match.join(a, 'Ana')
  await vi.advanceTimersByTimeAsync(2000)
  expect(match.world.tick).toBeGreaterThanOrEqual(59)
  expect(match.world.tick).toBeLessThanOrEqual(61)
  expect(a.snaps.length).toBeGreaterThanOrEqual(29)
  expect(a.snaps.length).toBeLessThanOrEqual(31)
  expect(a.last.players.length).toBe(8)
  expect(a.last.players.filter((p) => p.bot).length).toBe(7)

  const others = Array.from({ length: 7 }, () => client())
  for (const c of others) expect(match.join(c, 'B')).toBe(true)
  await vi.advanceTimersByTimeAsync(100)
  expect(a.last.players.filter((p) => p.bot).length).toBe(0)
  const ninth = client()
  expect(match.join(ninth, 'C')).toBe(false)
  expect(ninth.texts[0]).toEqual({ t: 'no', reason: 'Room is full' })
})

test('one input per tick, in order, and lastSeq follows', async () => {
  const { match } = room()
  const a = client()
  match.join(a, 'Ana')
  const me = () => match.world.players.find((p) => p.id === a.hi.id)!
  const z = me().pos.z
  send(match, a, { t: 'in', inputs: [input(1), input(2), input(3)] })
  await vi.advanceTimersByTimeAsync(40)
  expect(me().lastSeq).toBe(1)
  await vi.advanceTimersByTimeAsync(1000)
  expect(me().lastSeq).toBe(3)
  expect(me().pos.z).toBeLessThan(z)
})

test('host passes on, and only the host changes mode', () => {
  const { match } = room()
  const a = client(), b = client()
  match.join(a, 'Ana')
  match.join(b, 'Bo')
  expect([a.hi.host, b.hi.host]).toEqual([true, false])
  send(match, b, { t: 'mode', mode: 'tdm' })
  expect(match.world.mode).toBe('ffa')
  match.leave(a, 1006)
  expect(b.hi.host).toBe(true)
  send(match, b, { t: 'mode', mode: 'nonsense' })
  send(match, b, { t: 'mode', mode: 'tdm' })
  expect(match.world.mode).toBe('tdm')
})

test('survives rubbish and drops a flooder', async () => {
  const { match } = room()
  const a = client(), b = client()
  match.join(a, 'Ana')
  match.join(b, '<b>\u0000 a very long name indeed</b>')
  expect(match.world.players.find((p) => p.id === b.hi.id)!.name).toBe('b a very long na')
  for (const data of ['{', 'null', '[]', '{"t":"in","inputs":[null,{"seq":1}]}', '{"t":"in","inputs":5}', 'x'.repeat(10000), new ArrayBuffer(4)])
    match.message(a, data)
  expect(a.closed).toBe(0)
  for (let i = 0; i < 500; i++) send(match, b, { t: 'ping', at: i })
  expect(b.closed).toBe(CLOSE_ABUSE)
  expect(b.texts.filter((m) => m.t === 'pong').length).toBeLessThanOrEqual(60)
  await vi.advanceTimersByTimeAsync(100)
  expect(a.last.players.length).toBe(8)
})

test('a dropped player rejoins with their score, but not after 30 seconds', async () => {
  const { match } = room()
  const a = client(), b = client()
  match.join(a, 'Ana')
  match.join(b, 'Bo')
  const { id, token } = b.hi
  match.world.players.find((p) => p.id === id)!.score = 9
  match.leave(b, 1006)
  await vi.advanceTimersByTimeAsync(20_000)
  const again = client()
  match.join(again, 'Bo', token)
  expect(again.hi.id).toBe(id)
  match.leave(again, 1006)
  await vi.advanceTimersByTimeAsync(31_000)
  expect(match.world.players.some((p) => p.id === id)).toBe(false)
  expect(match.world.players.length).toBe(8)
})

test('the loop stops when empty, and a new match restores the score', async () => {
  const { match, empty } = room()
  const a = client()
  match.join(a, 'Ana')
  const { token, id } = a.hi
  match.world.players.find((p) => p.id === id)!.kills = 4
  match.leave(a, 1001)
  expect(empty).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)

  await vi.advanceTimersByTimeAsync(5000)
  const resumed = client()
  match.join(resumed, 'Ana', token)
  expect(resumed.hi.id).toBe(id)
  match.leave(resumed, 1001)

  // Evicted from memory: only what was stored is left.
  const next = room(empty.mock.calls[0][0]).match
  const back = client()
  next.join(back, 'Ana', token)
  expect(next.world.players.find((p) => p.id === back.hi.id)!.kills).toBe(4)
  next.leave(back, CLOSE_LEAVE)
})

test('codes and origins', () => {
  expect(CODE_RE.test('ABCDE')).toBe(true)
  expect(CODE_RE.test('ABCDO')).toBe(false)
  const url = new URL('https://game.example/api/rooms')
  for (const ok of [null, 'https://game.example', 'http://localhost:5173', 'capacitor://localhost', 'file://', 'app://game'])
    expect(originAllowed(ok, url), String(ok)).toBe(true)
  for (const bad of ['https://evil.example', 'https://game.example.evil.com', 'app://other', 'garbage'])
    expect(originAllowed(bad, url), bad).toBe(false)
})
