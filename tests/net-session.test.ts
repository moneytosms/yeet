import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { LocalSession } from '../src/client/net/local.ts'
import { NetSession } from '../src/client/net/net.ts'
import { Match, type Conn } from '../src/server/match.ts'
import { SIM, type Sim } from '../src/server/sim.ts'
import { CLASSES } from '../src/shared/constants.ts'
import { buttonsFor } from '../src/shared/build.ts'
import { MAP_IDS, mapAfter } from '../src/shared/maps.ts'
import type { MovingPlayer, World } from '../src/shared/sim.ts'
import { Button, type Input, type MapDef, type MapId } from '../src/shared/types.ts'
import { TEST_MAP } from './helpers.ts'

/** The test map under each id, raised by a storey on the others, so that predicting on the wrong one shows. */
const built = new Map<MapId, MapDef>()
function getMap(id: MapId) {
  const up = MAP_IDS.indexOf(id) * 3
  if (!built.has(id)) built.set(id, {
    ...TEST_MAP, id, heightAt: (x, z) => TEST_MAP.heightAt(x, z) + up,
    spawns: TEST_MAP.spawns.map((s) => ({ ...s, pos: { ...s.pos, y: s.pos.y + up } })),
  })
  return built.get(id)!
}

/** The real simulation on the test map, with bots that stand and turn so their age can be read from their yaw. */
const sim: Sim = {
  ...SIM,
  getMap,
  createBot: () => ({ think: (w) => ({ seq: 0, moveX: 0, moveZ: 0, yaw: w.tick / 60, pitch: 0, buttons: 0, viewTick: w.tick }) }),
}

/** A socket wired straight to a Match: a one-way delay, optional jitter and loss, order kept as TCP keeps it. */
let line = { delay: 40, jitter: 0, loss: 0 }
let random = 1
const chance = () => (random = (random * 48271) % 2147483647) / 2147483647
function wire() {
  let free = 0
  return (deliver: () => void) => {
    if (chance() < line.loss) return
    free = Math.max(free, performance.now() + line.delay + (chance() * 2 - 1) * line.jitter)
    setTimeout(deliver, free - performance.now())
  }
}
let match: Match
let sent: number
let sockets: FakeSocket[]
class FakeSocket {
  readyState = 1
  binaryType = ''
  onmessage: ((e: { data: unknown }) => void) | null = null
  onclose: ((e: { code: number }) => void) | null = null
  private down = wire()
  private up = wire()
  private conn: Conn = {
    // The greeting is never lost: TCP would not lose it either.
    send: (data) => typeof data === 'string' && data.includes('"hi"') ? void setTimeout(() => this.onmessage?.({ data }), line.delay) : this.down(() => this.onmessage?.({ data })),
    close: (code) => this.drop(code),
  }
  constructor(readonly url: URL) {
    sockets.push(this)
    setTimeout(() => match.join(this.conn, url.searchParams.get('name'), url.searchParams.get('token'), url.searchParams.get('cls')), 40)
  }
  send(data: string) {
    if (data.startsWith('{"t":"in"')) sent++
    this.up(() => match.message(this.conn, data))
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
  line = { delay: 40, jitter: 0, loss: 0 }
  random = 1
  match = new Match(sim, { code: 'ABCDE', mode: 'ffa', seed: 1, pick: 'island', onEmpty: () => {} })
})
afterEach(() => { match.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })

const forward = { moveX: 0, moveZ: 1, yaw: 0, pitch: 0, buttons: 0 }
async function connect() {
  const joining = NetSession.connect({ code: 'abcde', name: 'Ana', server: 'http://test', sim })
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
  const s = new LocalSession({ name: 'Ana', mode: 'ffa', seed: 3, map: 'island', sim })
  expect(s.view().players.filter((p) => p.bot).length).toBe(7)
  const z = s.view().players.find((p) => p.id === s.selfId)!.pos.z
  await play(s, 30)
  expect(s.view().players.find((p) => p.id === s.selfId)!.pos.z).toBeLessThan(z - 5)
})

test('solo keeps running when bots throw', async () => {
  const unborn: Sim = { ...sim, createBot: () => { throw new Error('not built yet') } }
  const dim: Sim = { ...sim, createBot: () => ({ think: () => { throw new Error('not built yet') } }) }
  for (const broken of [unborn, dim]) {
    const s = new LocalSession({ name: 'Ana', mode: 'ffa', map: 'island', sim: broken })
    await play(s, 5)
    expect(s.view().tick).toBe(5)
  }
})

/**
 * 100 ms ping, 20 ms of jitter each way and 2% of messages lost. Returns the largest correction of our own
 * prediction over 20 seconds of the given play, and what we got up to meanwhile.
 */
async function lag(script: (tick: number) => Partial<Input>, place: (p: MovingPlayer) => void) {
  line = { delay: 50, jitter: 20, loss: 0.02 }
  const s = await connect()
  const me = () => match.world.players.find((p) => p.id === s.selfId)! as MovingPlayer
  place(me())
  const state = s as unknown as { corrected: number }
  const seen = { worst: 0, air: 0, hook: 0, slide: 0, drive: 0, speed: 0 }
  for (let tick = 0; tick < 645; tick++) {
    s.sendInput({ ...forward, moveZ: 0, ...script(tick) })
    // Look every few milliseconds, so no snapshot's correction is missed. The first 45 ticks settle in.
    for (let n = 0; n < 11; n++) {
      await vi.advanceTimersByTimeAsync(1000 / 30 / 11)
      if (tick > 45) seen.worst = Math.max(seen.worst, state.corrected)
    }
    const p = me()
    if (!p.grounded) seen.air++
    if (p.hook) seen.hook++
    if (p.sliding) seen.slide++
    if (p.vehicle !== null) seen.drive++
    seen.speed = Math.max(seen.speed, Math.hypot(p.vel.x, p.vel.z))
  }
  s.close()
  return seen
}

/** Open ground south of the middle. */
const field = (p: MovingPlayer) => { p.pos = { x: 0, y: 0, z: 38 }; p.vel = { x: 0, y: 0, z: 0 } }
const circle = (t: number) => ({ moveZ: 1, yaw: t / 30 })

test('lag: corrections stay under 0.3 m while running', async () => {
  const seen = await lag((t) => ({ ...circle(t), buttons: Button.Sprint }), field)
  expect(seen.speed).toBeGreaterThan(8.5)
  expect(seen.worst).toBeLessThan(0.3)
})

test('lag: and while jumping', async () => {
  const seen = await lag((t) => ({ ...circle(t), buttons: Button.Sprint | (t % 40 < 3 ? Button.Jump : 0) }), field)
  expect(seen.air).toBeGreaterThan(200)
  expect(seen.worst).toBeLessThan(0.3)
})

test('lag: and while sliding', async () => {
  const seen = await lag((t) => ({ ...circle(t), buttons: Button.Sprint | (t % 60 > 30 ? Button.Slide : 0) }), field)
  expect(seen.slide).toBeGreaterThan(100)
  expect(seen.worst).toBeLessThan(0.3)
})

test('lag: and while swinging', async () => {
  // Round the houses: hold the line for a second, let go with a jump, again.
  const seen = await lag((t) => ({ moveZ: 1, yaw: t / 60, pitch: 0.45, buttons: Button.Sprint | (t % 45 < 30 ? Button.Grapple : t % 45 < 33 ? Button.Jump : 0) }), field)
  expect(seen.hook).toBeGreaterThan(30)
  expect(seen.worst).toBeLessThan(0.5)
})

test('lag: and while driving', async () => {
  const seen = await lag(
    (t) => ({ moveZ: t > 20 ? 1 : 0, moveX: t > 20 ? (t % 180 < 90 ? 0.8 : 0.5) : 0, buttons: t === 8 ? Button.Use : 0 }),
    (p) => { p.pos = { x: -38, y: 0, z: 20 }; p.vel = { x: 0, y: 0, z: 0 } },
  )
  expect(seen.drive).toBeGreaterThan(550)
  expect(seen.speed).toBeGreaterThan(18)
  expect(seen.worst).toBeLessThan(0.3)
})

const player = (id: number) => match.world.players.find((p) => p.id === id) as MovingPlayer

test('a joiner starts as their class, changes it for the next spawn, and keeps it', async () => {
  const joining = NetSession.connect({ code: 'abcde', name: 'Ana', server: 'http://test', cls: 'sniper', sim })
  await vi.advanceTimersByTimeAsync(200)
  const s = await joining
  expect(player(s.selfId)).toMatchObject({ cls: 'sniper', weapon: 'sniper', hp: CLASSES.sniper.hp })
  // A shot fired means the class is in use, so the change has to wait.
  player(s.selfId).ammo.sniper = 4
  s.setClass('heavy')
  await vi.advanceTimersByTimeAsync(200)
  expect(player(s.selfId).cls).toBe('sniper')
  player(s.selfId).alive = false
  await vi.advanceTimersByTimeAsync(4000)
  expect(player(s.selfId)).toMatchObject({ cls: 'heavy', weapon: 'lmg' })
  // The reconnection brings the class with it.
  sockets[0].drop(1006)
  await vi.advanceTimersByTimeAsync(300)
  expect(sockets[1].url.searchParams.get('cls')).toBe('heavy')
  s.close()
})

test('the host changes the map while someone is mid-air, and prediction moves to the new one', async () => {
  const s = await connect()
  await play(s, 30)
  await play(s, 9, { ...forward, buttons: Button.Jump })
  expect(player(s.selfId).grounded).toBe(false)
  s.setMap('canyon')
  const up = MAP_IDS.indexOf('canyon') * 3
  const state = s as unknown as { corrected: number }
  let worst = 0
  const heights: number[] = []
  await play(s, 90, { ...forward, moveZ: 0 }, () => {
    const view = s.view()!
    if (view.mapId !== 'canyon') return
    worst = Math.max(worst, state.corrected)
    heights.push(view.players.find((p) => p.id === s.selfId)!.pos.y)
  })
  expect(s.view()!.mapId).toBe('canyon')
  expect(s.mapPick).toBe('canyon')
  // Never drawn gliding up from the old map, and never corrected there.
  expect(heights.length).toBeGreaterThan(60)
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(up - 0.01)
  expect(worst).toBeLessThan(0.3)
  expect(s.view()!.players.find((p) => p.id === s.selfId)!.pos.y).toBeCloseTo(player(s.selfId).pos.y, 1)
  s.close()
})

test('the grapple is predicted at once, under the running chaos', async () => {
  const seen: unknown[] = []
  const hooked: Sim = {
    ...sim,
    movePlayer: (p, i, map, chaos) => {
      seen.push(chaos)
      return SIM.movePlayer(p, i, map, chaos)
    },
  }
  const joining = NetSession.connect({ code: 'abcde', name: 'Ana', server: 'http://test', sim: hooked })
  await vi.advanceTimersByTimeAsync(200)
  const s = await joining
  match.world.chaos = { kind: 'moon', left: 20 }
  await play(s, 15)
  expect(seen.at(-1)).toBe('moon')
  const me = () => s.view()!.players.find((p) => p.id === s.selfId)!
  expect(me().hook).toBe(null)
  // At the ground ahead.
  s.sendInput({ ...forward, pitch: -0.3, buttons: Button.Grapple })
  expect(me().hook).toMatchObject({ x: expect.any(Number), y: expect.any(Number), z: expect.any(Number) })
  s.close()
})

test('solo takes a class, gives bots theirs, and rotates maps', async () => {
  const s = new LocalSession({ name: 'Ana', mode: 'ffa', seed: 3, cls: 'medic', sim })
  const first = s.view().mapId
  expect(s.view().players.find((p) => p.id === s.selfId)).toMatchObject({ cls: 'medic', weapon: 'burst' })
  expect(new Set(s.view().players.filter((p) => p.bot).map((p) => p.cls)).size).toBeGreaterThan(1)
  const world = (s as unknown as { world: World }).world
  world.phaseEnds = world.tick + 1
  await play(s, 1)
  expect(s.view().phase).toBe('results')
  expect(s.view().mapId).toBe(first)
  world.phaseEnds = world.tick + 1
  await play(s, 1)
  expect(s.view()).toMatchObject({ phase: 'playing', mapId: mapAfter(first, 'shuffle') })
  s.setClass('scout')
  s.setMap('city')
  await play(s, 1)
  expect(s.view().mapId).toBe('city')
  expect(s.view().players.find((p) => p.id === s.selfId)!.cls).toBe('scout')
})

test('lag: what we build stands at once, is the same on the server, and does not jerk us about', async () => {
  match.world.build = true
  line = { delay: 50, jitter: 0, loss: 0 }
  const s = await connect(), heard: string[] = []
  s.onEvents((ev) => { for (const e of ev) if (e.t === 'built' && e.by === s.selfId) heard.push(e.t) })
  field(match.world.players.find((p) => p.id === s.selfId)! as MovingPlayer)
  await play(s, 30, { ...forward, moveZ: 0 })
  s.sendInput({ ...forward, moveZ: 0, buttons: buttonsFor('wall') })
  expect(s.view()!.pieces).toHaveLength(1)
  expect(match.world.pieces).toHaveLength(0)
  expect(heard).toHaveLength(1)
  const mine = s.view()!.pieces[0].pos
  await play(s, 15, { ...forward, moveZ: 0 }, () => expect(s.view()!.pieces).toHaveLength(1))
  expect(match.world.pieces[0].pos).toEqual(mine)
  expect(s.view()!.pieces[0].id).toBeGreaterThan(0)
  expect(heard).toHaveLength(1)
  s.close()
})

test('lag: corrections stay small while running and building', async () => {
  match.world.build = true
  const seen = await lag((t) => ({ ...circle(t), buttons: Button.Sprint | (t % 50 < 2 ? buttonsFor((['wall', 'ramp', 'floor'] as const)[Math.floor(t / 50) % 3]) : 0) }), field)
  expect(match.world.pieces.length).toBeGreaterThan(2)
  expect(seen.worst).toBeLessThan(0.5)
})

test('lag: we and everyone else are drawn without jolts', async () => {
  // Bots that run in circles.
  const runners: Sim = { ...sim, createBot: () => ({ think: (w) => ({ seq: 0, moveX: 0, moveZ: 1, yaw: w.tick / 40, pitch: 0, buttons: Button.Sprint, viewTick: w.tick }) }) }
  match.stop()
  match = new Match(runners, { code: 'ABCDE', mode: 'ffa', seed: 1, pick: 'island', onEmpty: () => {} })
  line = { delay: 50, jitter: 20, loss: 0.02 }
  const s = await connect(), other = match.world.players.find((p) => p.bot)!
  match.world.vehicles = []
  match.world.players.forEach((p, n) => { p.pos = { x: n * 6 - 70, y: 0, z: n % 2 ? 45 : -20 } })
  field(player(s.selfId))
  s.beat = { now: performance.now(), part: 0 }
  const last = new Map<number, { x: number; z: number; vx: number; vz: number }>(), worst = new Map([[s.selfId, 0], [other.id, 0]])
  for (let n = 0; n < 900; n++) {
    // Pictures at 60 a second whose callbacks come up to 6 ms late.
    const late = chance() * 6
    await vi.advanceTimersByTimeAsync(late)
    s.beat.now += 1000 / 60
    if (n % 2 === 0) s.sendInput({ ...forward, yaw: n / 80, buttons: Button.Sprint })
    s.beat.part = n % 2 / 2
    for (const p of s.view()!.players) {
      const a = last.get(p.id), vx = a ? (p.pos.x - a.x) * 60 : 0, vz = a ? (p.pos.z - a.z) * 60 : 0
      if (a && n > 240 && worst.has(p.id)) worst.set(p.id, Math.max(worst.get(p.id)!, Math.hypot(vx - a.vx, vz - a.vz)))
      last.set(p.id, { x: p.pos.x, z: p.pos.z, vx, vz })
    }
    await vi.advanceTimersByTimeAsync(1000 / 60 - late)
  }
  console.log(`jolts online: ours ${worst.get(s.selfId)!.toFixed(2)}, another's ${worst.get(other.id)!.toFixed(2)} m/s`)
  expect(worst.get(s.selfId)!).toBeLessThan(3)
  expect(worst.get(other.id)!).toBeLessThan(5)
  s.close()
})
