import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { LocalSession } from '../src/client/net/local.ts'
import { NetSession } from '../src/client/net/net.ts'
import { fakeSim } from '../src/server/fake.ts'
import { Match, type Conn } from '../src/server/match.ts'

/** A socket wired straight to a Match, with a fixed one-way delay. */
let match: Match
let sent: number
let sockets: FakeSocket[]
class FakeSocket {
  readyState = 1
  binaryType = ''
  onmessage: ((e: { data: unknown }) => void) | null = null
  onclose: ((e: { code: number }) => void) | null = null
  private conn: Conn = {
    send: (data) => void setTimeout(() => this.onmessage?.({ data }), 40),
    close: (code) => this.drop(code),
  }
  constructor(url: URL) {
    sockets.push(this)
    setTimeout(() => match.join(this.conn, url.searchParams.get('name'), url.searchParams.get('token')), 40)
  }
  send(data: string) {
    if (data.startsWith('{"t":"in"')) sent++
    setTimeout(() => match.message(this.conn, data), 40)
  }
  close(code = 1000) { this.drop(code) }
  drop(code: number) {
    if (this.readyState === 3) return
    this.readyState = 3
    match.leave(this.conn, code)
    setTimeout(() => this.onclose?.({ code }), 1)
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] })
  vi.stubGlobal('WebSocket', FakeSocket)
  sockets = []
  sent = 0
  match = new Match(fakeSim, { code: 'ABCDE', mode: 'ffa', seed: 1, onEmpty: () => {} })
})
afterEach(() => { match.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })

const forward = { moveX: 0, moveZ: 1, yaw: 0, pitch: 0, buttons: 0 }
async function connect() {
  const joining = NetSession.connect({ code: 'abcde', name: 'Ana', server: 'http://test', sim: fakeSim })
  await vi.advanceTimersByTimeAsync(200)
  return joining
}
async function play(s: { sendInput: NetSession['sendInput'] }, ticks: number, input = forward, each?: () => void) {
  for (let i = 0; i < ticks; i++) {
    s.sendInput(input)
    await vi.advanceTimersByTimeAsync(1000 / 30)
    each?.()
  }
}

test('predicts at once, batches inputs and converges on the server', async () => {
  const s = await connect()
  const me = () => s.view()!.players.find((p) => p.id === s.selfId)!
  const start = me().pos.z
  s.sendInput(forward)
  await vi.advanceTimersByTimeAsync(34)
  expect(me().pos.z).toBeLessThan(start) // before the server could have answered
  sent = 0
  let last = me().pos.z, worst = 0
  await play(s, 90, forward, () => { const z = me().pos.z; worst = Math.max(worst, z - last); last = z })
  expect(sent).toBeGreaterThanOrEqual(58)
  expect(sent).toBeLessThanOrEqual(61)
  expect(worst).toBeLessThan(0.05) // never visibly steps backwards
  await play(s, 30, { ...forward, moveZ: 0 })
  expect(me().pos.z).toBeCloseTo(match.world.players.find((p) => p.id === s.selfId)!.pos.z, 1)
  expect(s.ping()).toBeGreaterThanOrEqual(80)
  s.close()
})

test('draws others about 100 ms in the past', async () => {
  const s = await connect()
  await play(s, 60)
  const behind = match.world.tick - s.view()!.players.find((p) => p.bot)!.yaw * 60
  // 100 ms of interpolation and 40 ms on the wire: about 4 ticks.
  expect(behind).toBeGreaterThan(3)
  expect(behind).toBeLessThan(7)
  s.close()
})

test('reconnects once to the same player, and reports a second failure', async () => {
  const s = await connect()
  const closed = vi.fn()
  s.onClose(closed)
  const id = s.selfId
  sockets[0].drop(1006)
  await vi.advanceTimersByTimeAsync(300)
  expect(sockets.length).toBe(2)
  expect(s.selfId).toBe(id)
  expect(closed).not.toHaveBeenCalled()
  // The next socket dies before the server lets us in.
  sockets[1].drop(1006)
  await vi.advanceTimersByTimeAsync(2)
  sockets[2].onmessage = null
  sockets[2].drop(1006)
  await vi.advanceTimersByTimeAsync(300)
  expect(closed).toHaveBeenCalledWith('Connection lost')
})

test('solo plays against 7 bots', async () => {
  const s = new LocalSession({ name: 'Ana', mode: 'ffa', seed: 3, sim: fakeSim })
  expect(s.view().players.filter((p) => p.bot).length).toBe(7)
  const z = s.view().players.find((p) => p.id === s.selfId)!.pos.z
  await play(s, 30)
  expect(s.view().players.find((p) => p.id === s.selfId)!.pos.z).toBeLessThan(z - 5)
})
