import { expect, test, vi } from 'vitest'
import { addSelf, decodeSnap, encodeSnap } from '../src/shared/codec.ts'
import { CLASSES, HOOK, PLAYER, TICK_RATE, ZIP } from '../src/shared/constants.ts'
import { hookTarget } from '../src/shared/anchor.ts'
import { letGo, Moved, ZERO_MOVE } from '../src/shared/movement.ts'
import { movePlayer, snapshot, step, type MovingPlayer } from '../src/shared/sim.ts'
import { driveBuggy } from '../src/shared/vehicles.ts'
import { boxesNear, canSee, NEAR, rayBox, rayWorld } from '../src/shared/space.ts'
import { random } from '../src/shared/rng.ts'
import { Button, type Box, type ChaosKind, type Input, type MapDef, type Vec3, type Vehicle } from '../src/shared/types.ts'
import { swingTo, tell } from './swing-play.ts'
import { TEST_MAP, input, only, put, run, setup } from './helpers.ts'

const speed = (p: { vel: { x: number; z: number } }) => Math.hypot(p.vel.x, p.vel.z)

test('runs forward and right relative to yaw, quickly, and stops quickly', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, 0)
  run(w, 4, [[a, { moveZ: 1 }]])
  expect(a.vel.z).toBeCloseTo(-PLAYER.walk)
  run(w, 5, [[a, { moveX: 1, buttons: Button.Sprint }]])
  expect(a.vel.x).toBeCloseTo(PLAYER.walk)
  run(w, 8, [[a, { moveZ: 1, yaw: Math.PI / 2, buttons: Button.Sprint }]])
  expect(a.vel.x).toBeCloseTo(-PLAYER.sprint)
  run(w, 5, [[a, {}]])
  expect(speed(a)).toBe(0)
})

test('walls stop you, and you slide along them', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, -8)
  run(w, 30, [[a, { moveZ: 1, moveX: 0.4 }]])
  expect(a.pos.z).toBeCloseTo(-9.8 + PLAYER.radius)
  expect(a.pos.x).toBeGreaterThan(1)
})

test('fast bodies do not pass through walls', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, -8)
  a.vel.z = -200
  run(w, 1, [[a, { moveZ: 1 }]])
  expect(a.pos.z).toBeGreaterThan(-10)
})

test('steps up a kerb and the ramp, but not a crate, which needs a jump', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, 24)
  run(w, 15, [[a, { moveZ: 1 }]])
  expect(a.pos.y).toBe(0.5)
  put(a, -20, 0, 5)
  run(w, 34, [[a, { moveZ: 1 }]])
  expect(a.pos.y).toBe(2.5)
  expect(a.grounded).toBe(true)
  put(a, -10, 0, 13)
  run(w, 30, [[a, { moveZ: 1 }]])
  expect(a.pos.z).toBeGreaterThan(11)
  run(w, 1, [[a, { moveZ: 1, buttons: Button.Jump }]])
  run(w, 14, [[a, { moveZ: 1 }]])
  run(w, 10, [[a, {}]])
  expect(a.pos.y).toBe(1.4)
})

test('follows slopes both ways without leaving the ground, and cannot climb a cliff', () => {
  const { w, p: [a] } = setup(1)
  put(a, 18, 0, 0)
  const east = { moveZ: 1, yaw: -Math.PI / 2, buttons: Button.Sprint }
  for (let n = 0; n < 40; n++) { run(w, 1, [[a, east]]); expect(a.grounded).toBe(true) }
  expect(a.pos.y).toBeGreaterThan(4)
  run(w, 90, [[a, east]])
  expect(a.pos.y).toBeLessThan(6.5)
  run(w, 90, [[a, { ...east, buttons: Button.Sprint | Button.Jump }]])
  expect(a.pos.y).toBeLessThan(9)
  put(a, 29, 4.5, 0)
  for (let n = 0; n < 20; n++) { run(w, 1, [[a, { ...east, yaw: Math.PI / 2 }]]); expect(a.grounded).toBe(true) }
})

test('coyote time and jump buffering', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 1.5, 0); a.grounded = false
  expect(only(run(w, 1, [[a, { buttons: Button.Jump }]]), 'jump')).toHaveLength(0)

  // Walk off the crate, then jump two ticks late.
  put(a, -10, 1.4, 10)
  while (a.grounded) run(w, 1, [[a, { moveZ: 1 }]])
  run(w, 1, [[a, { moveZ: 1 }]])
  expect(only(run(w, 1, [[a, { buttons: Button.Jump }]]), 'jump')).toHaveLength(1)
  expect(only(run(w, 10, [[a, { buttons: Button.Jump }]]), 'jump')).toHaveLength(0)

  // Tap just before landing, let go, and still jump.
  put(a, 0, 0.3, 0); a.grounded = false; a.vel.y = -3
  run(w, 1, [[a, { buttons: Button.Jump }]])
  expect(only(run(w, 4, [[a, {}]]), 'jump')).toHaveLength(1)
})

test('steers in the air', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, 0)
  run(w, 1, [[a, { buttons: Button.Jump }]])
  run(w, 10, [[a, { moveX: 1 }]])
  expect(a.grounded).toBe(false)
  expect(a.vel.x).toBeGreaterThan(5)
})

test('slide boosts, fades, ends, and carries into a jump', () => {
  const { w, p: [a] } = setup(1)
  const go = { moveZ: 1, yaw: Math.PI, buttons: Button.Sprint }
  put(a, 10, 0, -30)
  run(w, 10, [[a, go]])
  run(w, 1, [[a, { ...go, buttons: Button.Sprint | Button.Slide }]])
  expect(a.sliding).toBe(true)
  expect(speed(a)).toBeGreaterThan(11)
  run(w, 5, [[a, go]])
  expect(a.sliding).toBe(true)
  run(w, 1, [[a, { ...go, buttons: Button.Sprint | Button.Jump }]])
  run(w, 5, [[a, go]])
  expect(speed(a)).toBeGreaterThan(PLAYER.sprint)
  put(a, 10, 0, -30); a.vel.z = 9
  run(w, 20, [[a, {}]])
  run(w, 10, [[a, go]])
  run(w, 45, [[a, { ...go, buttons: Button.Slide }]])
  expect(a.sliding).toBe(false)
})

test('nonsense input never breaks the state', () => {
  const { w, p: [a, b] } = setup(2)
  const bad = [NaN, Infinity, -Infinity, 1e308, undefined, null, 'x', {}] as unknown as number[]
  for (let n = 0; n < 400; n++) {
    const v = (k: number) => bad[(n * 7 + k * 3) % bad.length]
    const i = { seq: v(0), moveX: v(1), moveZ: v(2), yaw: v(3), pitch: v(4), buttons: n % 3 ? v(5) : n & 255, viewTick: v(6) } as Input
    step(w, new Map([[a.id, i], [b.id, {} as Input]]))
  }
  for (const p of [a, b]) for (const v of [p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z, p.yaw, p.pitch, p.hp, p.lastSeq]) expect(Number.isFinite(v)).toBe(true)
  put(a, 0, 0, 0)
  run(w, 10, [[a, { moveX: 1000, moveZ: 1000 }]])
  expect(speed(a)).toBeLessThanOrEqual(PLAYER.walk + 1e-6)
})

test('client prediction with movePlayer matches step exactly', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, 10)
  const mine = structuredClone(a)
  for (let n = 0; n < 600; n++) {
    const i = input({ moveZ: 1, moveX: Math.sin(n / 9), yaw: n / 25, buttons: (n * 37) & (Button.Jump | Button.Sprint | Button.Slide) })
    step(w, new Map([[a.id, i]]))
    movePlayer(mine, i, TEST_MAP)
    expect(mine.pos).toEqual(a.pos)
    expect(mine).toMatchObject({ vel: a.vel, grounded: a.grounded, sliding: a.sliding, move: (a as MovingPlayer).move })
  }
})

test('a missing input repeats movement but not fire', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, 10)
  run(w, 5, [[a, { moveZ: 1, buttons: Button.Fire }]])
  const seq = a.lastSeq
  expect(only(run(w, 10), 'shot')).toHaveLength(0)
  expect(a.vel.z).toBeCloseTo(-PLAYER.walk)
  expect(a.lastSeq).toBe(seq)
})

test('deep water drowns, and nobody leaves the map', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, 58)
  const ev = run(w, 400, [[a, { moveZ: 1, yaw: Math.PI }]])
  expect(only(ev, 'kill')[0]).toMatchObject({ by: null, to: a.id, weapon: 'fall' })
  put(a, -80, 0, 0)
  run(w, 100, [[a, { moveZ: 1, yaw: Math.PI / 2 }]])
  expect(Math.hypot(a.pos.x, a.pos.z)).toBeLessThanOrEqual(92.001)
})

/** A map as large as they get: 3,000 boxes, from kerbs to towers and long decks, on rolling ground. */
function bigMap(seed: number): { map: MapDef; r: (lo: number, hi: number) => number } {
  const dice = { rng: seed }, r = (lo: number, hi: number) => lo + random(dice) * (hi - lo)
  const heightAt = (x: number, z: number) => 6 * Math.sin(x / 23) * Math.cos(z / 31) + 5
  const boxes = Array.from({ length: 3000 }, (_, n): Box => {
    const x = r(-180, 180), z = r(-180, 180), y = heightAt(x, z) + r(-1, n % 3 ? 1 : 25), long = n % 20 === 0 ? 40 : 6
    // Whole numbers put some edges exactly on cell borders and on each other.
    const snap = n % 4 ? (v: number) => v : Math.round
    const min = { x: snap(x), y, z: snap(z) }
    return { min, max: { x: min.x + (snap(r(0.2, long)) || 1), y: y + r(0.1, n % 5 ? 3 : 20), z: min.z + (snap(r(0.2, long)) || 1) } }
  })
  return { map: { ...TEST_MAP, radius: 180, waterY: -5, heightAt, boxes }, r }
}

test('rays through the grid match the plain loop exactly', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const { map, r } = bigMap(seed), bare = { ...map, boxes: [] }
    let hits = 0
    for (let n = 0; n < 1500; n++) {
      const o = { x: r(-200, 200), y: r(0, 40), z: r(-200, 200) }, max = n % 5 ? 320 : r(0, 30)
      const yaw = n % 7 ? r(0, 7) : Math.round(r(0, 4)) * Math.PI / 2, pitch = n % 11 ? r(-0.5, 0.4) : r(-1.57, 1.57)
      let d = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) }
      if (n % 13 === 0) d = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: -1, z: 0 }][n % 3]
      if (n % 9 === 0) { o.x = Math.round(o.x); o.z = Math.round(o.z) }
      let plain = max
      for (const { min, max: m } of map.boxes) plain = Math.min(plain, rayBox(o, d, min.x, min.y, min.z, m.x, m.y, m.z))
      plain = rayWorld(bare, o, d, plain)
      if (plain < max) hits++
      expect(rayWorld(map, o, d, max)).toBe(plain)
      const b = { x: o.x + d.x * max, y: o.y + d.y * max, z: o.z + d.z * max }
      const len = Math.hypot(b.x - o.x, b.y - o.y, b.z - o.z), u = { x: (b.x - o.x) / len, y: (b.y - o.y) / len, z: (b.z - o.z) / len }
      let clear = len
      for (const { min, max: m } of map.boxes) clear = Math.min(clear, rayBox(o, u, min.x, min.y, min.z, m.x, m.y, m.z))
      expect(canSee(map, o, b)).toBe(rayWorld(bare, o, u, clear) >= len - 1e-3)
    }
    expect(hits).toBeGreaterThan(500)
  }
  expect(rayWorld(TEST_MAP, { x: 0, y: 1, z: 0 }, { x: NaN, y: NaN, z: NaN }, 5)).toBe(5)
})

test('walking and driving through the grid match the plain loop exactly', async () => {
  vi.resetModules()
  vi.doMock('../src/shared/space.ts', async (real) => ({ ...await real<object>(), boxesNear: (m: MapDef) => m.boxes.map((_, n) => n) }))
  const plain = { ...await import('../src/shared/movement.ts'), ...await import('../src/shared/vehicles.ts') }
  vi.doUnmock('../src/shared/space.ts')
  vi.resetModules()
  const { map, r } = bigMap(9)
  for (let n = 0; n < 300; n++) {
    const x = r(-190, 190), z = r(-190, 190), near = boxesNear(map, x, z)
    expect([...near]).toEqual([...new Set(near)].sort((a, b) => a - b))
    map.boxes.forEach((b, i) => { if (x > b.min.x - NEAR && x < b.max.x + NEAR && z > b.min.z - NEAR && z < b.max.z + NEAR) expect(near).toContain(i) })
  }
  for (let n = 0; n < 60; n++) {
    const at = (): { pos: Vec3; vel: Vec3 } => ({ pos: { x: r(-150, 150), y: r(5, 30), z: r(-150, 150) }, vel: { x: r(-60, 60), y: r(-20, 20), z: r(-60, 60) } })
    const a = { ...at(), yaw: 0, pitch: 0, grounded: false, sliding: false }, b = structuredClone(a)
    const v: Vehicle = { id: 1, ...at(), yaw: r(0, 6), hp: 1, alive: true, seats: [1, null] }, u = structuredClone(v)
    for (let t = 0; t < 60; t++) {
      const i = input({ moveZ: 1, moveX: r(-1, 1), yaw: r(0, 6), buttons: Math.floor(r(0, 16)) })
      movePlayer(a, i, map); plain.movePlayer(b, i, map)
      expect(a).toEqual(b)
      driveBuggy(v, i, map); plain.driveBuggy(u, i, map)
      expect(v).toEqual(u)
    }
  }
}, 30_000)

const solid = (x: number, y: number, z: number, w: number, h: number, d: number): Box => ({ min: { x: x - w / 2, y, z: z - d / 2 }, max: { x: x + w / 2, y: y + h, z: z + d / 2 } })
const field = (o: Partial<MapDef>): MapDef => ({ ...TEST_MAP, radius: 200, heightAt: () => 0, boxes: [], ...o })
/** A lone player at a place. */
function body(x: number, y: number, z: number, o: Partial<MovingPlayer> = {}): MovingPlayer {
  const { p: [a] } = setup(1)
  put(a, x, y, z)
  return Object.assign(a, o)
}
const look = (p: { pos: Vec3 }, x: number, y: number, z: number) => {
  const dx = x - p.pos.x, dy = y - p.pos.y - PLAYER.eye, dz = z - p.pos.z
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }
}
/** Moves until `until` or `max` ticks. Returns the ticks taken and everything reported. */
function move(p: MovingPlayer, map: MapDef, i: Partial<Input>, max: number, until = () => false, chaos: ChaosKind | null = null) {
  let did = 0, n = 0
  while (n < max) { did |= movePlayer(p, input(i), map, chaos); n++; if (until()) break }
  return { did, n }
}

test('the hook bites, and puts you on a roof 12 m up in under 1.9 s, held or not', () => {
  const map = field({ boxes: [solid(0, 0, -20, 20, 12, 12)] })
  for (const z of [-12, -8, -4, 0]) for (const aim of [11.8, 11, 10]) for (const x of [-3, 0, 4]) {
    const a = body(x, 0, z), at = look(a, 0, aim, -14)
    expect(movePlayer(a, input({ ...at, buttons: Button.Grapple }), map)).toBe(Moved.Hook)
    expect(a.hook!.y).toBeCloseTo(aim)
    expect(a.hookWait).toBe(0)
    const { n } = move(a, map, { ...at, buttons: Button.Grapple }, 90, () => a.pos.y >= 12)
    expect(n / TICK_RATE).toBeLessThan(1.9)
    // Hands off: still lands on top.
    move(a, map, {}, 40, () => a.grounded)
    expect(a).toMatchObject({ grounded: true, hook: null, pos: { y: 12 } })
    expect(a.pos.z).toBeLessThan(-13.6)
  }
})

test('one swing crosses a 30 m gap, under a beam or straight at the far roof', () => {
  const ends = [solid(0, 0, 10, 20, 10, 20), solid(0, 0, -40, 20, 10, 20)]
  const beam = field({ boxes: [...ends, solid(0, 24, -15, 20, 1, 1)] })
  const a = body(0, 10, 0.2), at = { ...look(a, 0, 24.5, -14.5), moveZ: 1 }
  // Held down it lets go by itself at the far side.
  expect(move(a, beam, { ...at, buttons: Button.Grapple }, 1).did).toBe(Moved.Hook)
  move(a, beam, { ...at, buttons: Button.Grapple }, 60, () => !a.hook)
  expect(a.pos.z).toBeLessThan(-16)
  move(a, beam, at, 90, () => a.grounded)
  expect(a.pos.z).toBeLessThan(-30)

  const roof = field({ boxes: [ends[0], solid(0, 0, -40, 20, 14, 20)] }), b = body(0, 10, 0.2)
  move(b, roof, { ...look(b, 0, 13, -30), buttons: Button.Grapple }, 90, () => b.grounded && !b.hook)
  expect(b.pos).toMatchObject({ y: 14 })
})

test('letting go of a swing kicks you on and is ready again at once; jumping off goes higher; a zip waits longer', () => {
  const map = field({ boxes: [solid(-13, 0, -20, 4, 24, 4)] })
  const hold = { moveZ: 1, pitch: 0.2, buttons: Button.Grapple }
  const flight = (last: Partial<Input>) => {
    const a = body(0, 0, 0)
    expect(move(a, map, hold, 1).did).toBe(Moved.Hook)
    move(a, map, hold, 120, () => a.pos.z < a.hook!.z - 4)
    const before = { ...a.vel }, { did } = move(a, map, last, 1)
    expect(a.hook).toBe(null)
    return { a, before, did }
  }
  const { a, before, did } = flight({ moveZ: 1 })
  expect(did).toBe(0)
  expect(before.z).toBeLessThan(-11)
  expect(a.vel.y).toBeGreaterThan(before.y + 2)
  expect(a.hookWait).toBeCloseTo(HOOK.chain)
  const high = flight({ ...hold, buttons: Button.Grapple | Button.Jump })
  expect(high.did).toBe(Moved.Jump)
  expect(high.a.vel.y).toBeGreaterThan(a.vel.y + 2)

  const roof = field({ boxes: [solid(0, 0, -20, 20, 12, 12)] }), b = body(0, 0, 0)
  move(b, roof, { ...look(b, 0, 11.8, -14), buttons: Button.Grapple }, 90, () => !b.hook)
  expect(b.hookWait).toBeCloseTo(HOOK.cooldown)
})

test('with nothing in reach the hook tries again soon, and goes on trying while held', () => {
  const c = body(0, 0, 0), sky = { yaw: 1, pitch: 1, buttons: Button.Grapple }
  expect(move(c, field({}), sky, 1).did).toBe(0)
  expect(c.hookWait).toBeCloseTo(HOOK.miss)
  const near = field({ boxes: [solid(0, 0, -30, 20, 40, 1)] })
  expect(move(c, near, { pitch: 0.5, buttons: Button.Grapple }, HOOK.miss * TICK_RATE + 1).did & Moved.Hook).toBe(Moved.Hook)
})

test('a tap takes you all the way up', () => {
  const map = field({ boxes: [solid(0, 0, -20, 20, 12, 12)] })
  for (const z of [-8, -4, 0, 8]) {
    const a = body(0, 0, z)
    expect(move(a, map, { ...look(a, 0, 11.7, -14), buttons: Button.Grapple }, 2).did).toBe(Moved.Hook)
    move(a, map, {}, 75, () => a.grounded)
    expect(a).toMatchObject({ grounded: true, pos: { y: 12 } })
  }
})

test('a swing never touches the ground, never goes past top speed and gains on a sprint', () => {
  // A street: roofs left and right.
  const boxes = Array.from({ length: 12 }, (_, n) => [solid(-14, 0, -16 * n, 10, 18, 12), solid(14, 0, -16 * n - 8, 10, 22, 12)]).flat(), map = field({ boxes })
  // Looking level, nowhere near a roof: held down, the hook sees to the rest.
  const t = swingTo(map, { x: 0, y: 0, z: 6 }, { x: 0, y: 0, z: -170 })
  console.log('street:', tell(t))
  expect(t.there).toBe(true)
  expect(t.gain).toBeGreaterThan(PLAYER.sprint * 1.5)
  expect(t.stop).toBeLessThan(0.1)
  expect(t.path.slice(5).filter(p => p.y < 0.05).length).toBeLessThan(5)
})

test('falling fast into the rope is taken up over several ticks', () => {
  const map = field({ boxes: [solid(0, 30, -12, 8, 6, 8)] }), a = body(0, 26, 0, { grounded: false })
  a.vel.y = -28
  let was = -28, jolt = 0
  move(a, map, { moveZ: 1, pitch: 0.4, buttons: Button.Grapple }, 40, () => { jolt = Math.max(jolt, a.vel.y - was); was = a.vel.y; return false })
  expect(jolt).toBeLessThan(9)
  expect(a.pos.y).toBeGreaterThan(5)
})

test('the marker shows what the press does', () => {
  const map = field({ boxes: [solid(0, 0, -40, 30, 20, 10), solid(-14, 0, -18, 8, 20, 8)] })
  const at = (yaw: number, pitch: number, o = {}) => hookTarget(map, { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw, pitch, grounded: true, ...o })
  // Level: finds the high edge at the side.
  const t = at(0, 0)!
  expect(t.kind).toBe('swing')
  expect(t.pos.y).toBeGreaterThan(12)
  const a = body(0, 0, 0)
  move(a, map, { buttons: Button.Grapple }, 1)
  expect(a.hook).toEqual(t.pos)
  // Nothing behind us.
  expect(at(Math.PI, 0)).toBe(null)
  // An edge about level with us is flown to.
  expect(at(0, 0, { pos: { x: 0, y: 17, z: -8 } })!.kind).toBe('zip')
})

test('the hook pulls over found guns, and enemies within reach', () => {
  const { w, p: [a, b] } = setup(2)
  w.vehicles = []
  put(a, -60, 0, 12); put(b, 0, 0, 40)
  const aim = { yaw: 0, pitch: -Math.atan2(1.1, 12) }, ev = run(w, 1, [[a, { ...aim, buttons: Button.Grapple }]])
  expect(only(ev, 'hook')).toHaveLength(1)
  // It does not drag us along.
  const got = run(w, 25, [[a, { ...aim, buttons: Button.Grapple }]])
  expect(only(got, 'pickup')[0]).toMatchObject({ by: a.id, kind: 'shotgun' })
  expect(a.pos.z).toBe(12)
  run(w, 2)
  expect(w.pickups.find(k => k.kind === 'shotgun')!.pos).toEqual({ x: -60, y: 0, z: 0 })

  put(a, 10, 0, 0); put(b, 10, 0, 15)
  a.hookWait = 0
  run(w, 1, [[b, { yaw: 0, buttons: Button.Grapple }]])
  expect(a.vel.z).toBeGreaterThan(8)
  expect(b.vel.z).toBeLessThan(-8)
  run(w, 12, [[a, {}], [b, {}]])
  expect(Math.abs(a.pos.z - b.pos.z)).toBeLessThan(8)
  expect(b.hookWait).toBeGreaterThan(3)
  // Out of reach, or on our side: no.
  expect(hookTarget(TEST_MAP, { ...b, pos: { x: 10, y: 0, z: 30 }, yaw: 0, pitch: 0 }, { players: [{ ...a, pos: { x: 10, y: 0, z: 0 } }], pickups: [] })?.kind).not.toBe('tug')
  expect(hookTarget(TEST_MAP, { ...b, team: 1, pos: { x: 10, y: 0, z: 15 }, yaw: 0, pitch: 0 }, { players: [{ ...a, team: 1, pos: { x: 10, y: 0, z: 5 } }], pickups: [] })?.kind).not.toBe('tug')
})

test('up a wall for a moment, and off it', () => {
  const map = field({ boxes: [solid(0, 0, -6, 20, 30, 2)] }), a = body(0, 0, -3), go = { moveZ: 1, buttons: Button.Sprint }
  move(a, map, { ...go, buttons: Button.Sprint | Button.Jump }, 1)
  let top = 0
  move(a, map, go, 60, () => { top = Math.max(top, a.pos.y); return a.grounded })
  expect(top).toBeGreaterThan(2.8)
  expect(top).toBeLessThan(5)
  move(a, map, { ...go, buttons: Button.Sprint | Button.Jump }, 1)
  move(a, map, go, 12)
  expect(move(a, map, { ...go, buttons: Button.Sprint | Button.Jump }, 1).did).toBe(Moved.Jump)
  expect(a.vel.z).toBeGreaterThan(6)
  expect(a.vel.y).toBeGreaterThan(5)
})

test('the hook holds on terrain and climbs a cliff', () => {
  const map = field({ heightAt: (_x, z) => Math.max(0, Math.min(14, (-z - 12) * 14)) })
  const a = body(0, 0, 0), at = look(a, 0, 13, -13)
  move(a, map, { ...at, buttons: Button.Grapple }, 60, () => a.pos.y >= 14)
  move(a, map, {}, 30, () => a.grounded)
  expect(a).toMatchObject({ grounded: true, pos: { y: 14 } })
  // On foot the same cliff is a wall.
  const b = body(0, 0, 0)
  move(b, map, { moveZ: 1, buttons: Button.Sprint | Button.Jump }, 200)
  expect(b.pos.z).toBeGreaterThan(-12.5)
})

test('nothing gets out of a room with 0.4 m walls, at any speed', () => {
  const t = 0.4, boxes = [solid(0, -t, 0, 12, t, 12), solid(0, 6, 0, 12, t, 12), solid(-6, -t, 0, t, 7, 12), solid(6, -t, 0, t, 7, 12), solid(0, -t, -6, 12, 7, t), solid(0, -t, 6, 12, 7, t), solid(2, 0, 2, 2, 1.5, 2), solid(-3, 3, 0, 3, 0.4, 3)]
  const dice = { rng: 5 }, r = (lo: number, hi: number) => lo + random(dice) * (hi - lo), kinds = [null, 'moon', 'speed'] as const
  // Hanging above low ground, and with a hill pushing up through the floor.
  for (const heightAt of [() => -50, (x: number, z: number) => 3 - Math.hypot(x, z) * 1.1]) {
    const map = field({ boxes, heightAt, ziplines: [{ a: { x: -20, y: 4, z: 1 }, b: { x: 20, y: 5, z: 1 } }] })
    for (let n = 0; n < 40; n++) {
      const a = body(-4, 0.5, -4, { cls: 'scout', grounded: false })
      let i = input()
      for (let k = 0; k < 400; k++) {
        if (k % 25 === 0) { const f = 10 ** r(0, 3.5); a.vel = { x: r(-f, f), y: r(-f, f), z: r(-f, f) } }
        if (k % 6 === 0) i = input({ moveX: r(-1, 1), moveZ: r(-1, 1), yaw: r(0, 7), pitch: r(-1.5, 1.5), buttons: Math.floor(r(0, 1024)) | (n % 2 ? Button.Grapple : 0) })
        if (k % 50 === 0 && a.move) a.move = { ...ZERO_MOVE }
        movePlayer(a, i, map, kinds[n % 3])
        const { x, y, z } = a.pos
        if (!(Math.abs(x) <= 5.401 && Math.abs(z) <= 5.401 && y > -0.01 && y <= 4.201)) throw new Error(`out at ${x} ${y} ${z}, run ${n} tick ${k}`)
      }
    }
  }
})

test('ziplines: grab with Use or a jump, ride the way you look, jump off fast', () => {
  const map = field({ boxes: [solid(0, 0, 4, 6, 10, 8), solid(0, 0, -64, 6, 4, 8)], ziplines: [{ a: { x: 0, y: 12.3, z: 1 }, b: { x: 0, y: 6.3, z: -61 } }] })
  const a = body(0.8, 10, 1)
  // At the end there is only one way, whichever way you look.
  expect(movePlayer(a, input({ yaw: Math.PI, buttons: Button.Use }), map)).toBe(Moved.Zip)
  expect(a.zip).toBe(0)
  move(a, map, {}, 40)
  expect(-a.vel.z).toBeGreaterThan(ZIP.speed * 0.98)
  expect(a.pos.x).toBeCloseTo(0, 1)
  const ride = move(a, map, {}, 200, () => a.grounded)
  expect(ride.n).toBeLessThan(150)
  expect(a).toMatchObject({ zip: null, grounded: true, pos: { y: 4 } })

  // Mid-cable, by jumping, looking back up.
  const low = field({ ziplines: [{ a: { x: 0, y: 4, z: 40 }, b: { x: 0, y: 4, z: -40 } }] }), b = body(0, 0, 0)
  const back = { yaw: Math.PI }
  expect(move(b, low, { ...back, buttons: Button.Jump }, 5).did).toBe(Moved.Jump | Moved.Zip)
  move(b, low, back, 30)
  expect(b.vel.z).toBeCloseTo(ZIP.speed)
  expect(b.pos.y).toBeCloseTo(4 - ZIP.hang, 1)
  expect(movePlayer(b, input({ ...back, buttons: Button.Jump }), low)).toBe(Moved.Jump)
  expect(b.zip).toBe(null)
  expect(b.vel.z).toBeCloseTo(ZIP.speed)
  expect(b.vel.y).toBeGreaterThan(5)
  // Does not catch the same cable on the way.
  expect(move(b, low, back, 40, () => b.grounded).did).toBe(0)

  // Knocked off by a shove, and out of reach.
  const c = body(0, 0, 0)
  move(c, low, { buttons: Button.Use }, 10)
  c.vel.x += 9
  move(c, low, {}, 1)
  expect(c.zip).toBe(null)
  expect(c.vel.x).toBeGreaterThan(8)
  expect(move(body(4, 0, 0), low, { buttons: Button.Use }, 1).did).toBe(0)
  // The hook works from the cable too.
  const d = body(0, 0, 0)
  move(d, low, { buttons: Button.Use }, 10)
  expect(move(d, low, { pitch: -0.4, buttons: Button.Grapple }, 1).did).toBe(Moved.Hook)
  expect(d.zip).toBe(null)
  letGo(d)
  expect(d.hook).toBe(null)
})

test('pads throw you, once per step', () => {
  const map = field({ pads: [{ pos: { x: 0, y: 0, z: -5 }, radius: 1.5, vel: { x: 3, y: 20, z: -10 } }] })
  const a = body(0, 0, 0)
  const { did } = move(a, map, { moveZ: 1 }, 60, () => !a.grounded)
  expect(did).toBe(Moved.Pad)
  expect(a.vel).toEqual({ x: 3, y: 20, z: -10 })
  let top = 0
  expect(move(a, map, {}, 90, () => { top = Math.max(top, a.pos.y); return a.grounded }).did).toBe(0)
  expect(top).toBeGreaterThan(8)
  expect(a.pos.z).toBeLessThan(-18)
})

test('vents carry you to the top, hold you there and let you steer off', () => {
  const map = field({ boxes: [solid(0, 0, -8, 10, 20, 10)], vents: [{ pos: { x: 0, y: 0, z: 0 }, radius: 2.5, top: 20 }] })
  const a = body(0, 0, 1)
  expect(move(a, map, {}, 90, () => a.pos.y > 19.5).n).toBeLessThan(60)
  move(a, map, {}, 60)
  expect(a.pos.y).toBeGreaterThan(20)
  expect(a.pos.y).toBeLessThan(21)
  move(a, map, { moveZ: 1 }, 40, () => a.grounded)
  expect(a.pos.y).toBe(20)
})

test('the scout dashes twice, then waits; nobody else does', () => {
  const map = field({}), press = { buttons: Button.Ability }
  const a = body(0, 0, 0, { cls: 'scout' })
  expect(move(a, map, press, 1).did).toBe(Moved.Dash)
  // The wait shows from the first press, though the second dash is still there.
  expect(a.abilityWait).toBeGreaterThan(CLASSES.scout.cooldown)
  move(a, map, {}, 7)
  const first = -a.pos.z
  expect(first).toBeGreaterThan(4)
  expect(speed(a)).toBeLessThan(14)
  expect(move(a, map, { ...press, moveX: 1 }, 1).did).toBe(Moved.Dash)
  expect(a.vel.x).toBeGreaterThan(25)
  expect(a.abilityWait).toBeCloseTo(CLASSES.scout.cooldown)
  move(a, map, {}, 10)
  expect(move(a, map, press, 1).did).toBe(0)
  move(a, map, {}, CLASSES.scout.cooldown * TICK_RATE)
  expect(a.abilityWait).toBe(0)
  // Unused, the second one runs out and the wait starts. In the air it stops the fall.
  a.pos.y = 20; a.grounded = false; a.vel.y = -15
  expect(move(a, map, press, 1).did).toBe(Moved.Dash)
  expect(a.vel.y).toBe(0)
  move(a, map, {}, 90)
  expect(a.abilityWait).toBeGreaterThan(5)
  const b = body(0, 0, 0, { cls: 'medic', abilityWait: 4 })
  expect(move(b, map, press, 5).did).toBe(0)
  expect(b.abilityWait).toBe(4)
})

test('a scout standing still dashes the way they look', () => {
  const map = field({})
  for (const yaw of [0, Math.PI / 2, Math.PI, -2.3]) {
    const a = body(0, 0, 0, { cls: 'scout' })
    move(a, map, { yaw }, 10)
    expect(move(a, map, { yaw, buttons: Button.Ability }, 1).did).toBe(Moved.Dash)
    move(a, map, { yaw }, 30)
    const gone = Math.hypot(a.pos.x, a.pos.z)
    expect(gone).toBeGreaterThan(5)
    expect(a.pos.x / gone).toBeCloseTo(-Math.sin(yaw), 2)
    expect(a.pos.z / gone).toBeCloseTo(-Math.cos(yaw), 2)
  }
})

test('class speed, moon gravity and coffee', () => {
  const map = field({}), top = (o: Partial<MovingPlayer>, chaos: ChaosKind | null = null) => {
    const a = body(0, 0, 0, o)
    move(a, map, { moveZ: 1, buttons: Button.Sprint }, 20, () => false, chaos)
    return speed(a)
  }
  expect(top({ cls: 'heavy' })).toBeCloseTo(PLAYER.sprint * CLASSES.heavy.speed)
  expect(top({ cls: 'scout' })).toBeCloseTo(PLAYER.sprint * CLASSES.scout.speed)
  expect(top({ cls: undefined })).toBeCloseTo(PLAYER.sprint)
  expect(top({}, 'speed')).toBeCloseTo(PLAYER.sprint * PLAYER.coffee)
  const jump = (chaos: ChaosKind | null) => {
    const a = body(0, 0, 0)
    let high = 0
    move(a, map, { buttons: Button.Jump }, 1, undefined, chaos)
    move(a, map, {}, 120, () => { high = Math.max(high, a.pos.y); return a.grounded }, chaos)
    return high
  }
  expect(jump('moon')).toBeGreaterThan(jump(null) * 3)
})

test.each([8, 81, 82, 83])('prediction restarted from the wire follows the simulation, seed %i', seed => {
  const { w, p: [a] } = setup(1)
  a.cls = 'scout'
  w.map = { ...bigMap(3).map, waterY: -50, ziplines: [{ a: { x: 10, y: 14, z: 0 }, b: { x: -60, y: 20, z: -20 } }], pads: [{ pos: { x: 0, y: 5, z: 0 }, radius: 6, vel: { x: 5, y: 18, z: 5 } }], vents: [{ pos: { x: 20, y: 0, z: 20 }, radius: 8, top: 30 }] }
  const dice = { rng: seed }, r = (lo: number, hi: number) => lo + random(dice) * (hi - lo)
  w.vehicles = []
  put(a, 0, 6, 0)
  const seen = { hook: 0, zip: 0 }
  let off = 0
  let mine = a as MovingPlayer, i = input()
  for (let n = 0; n < 6000; n++) {
    if (n % 300 === 0) put(a, r(-20, 20), r(6, 14), r(-20, 20))
    if (n % 12 === 0) {
      const { s, self } = decodeSnap(addSelf(encodeSnap(snapshot(w), []), { move: (a as MovingPlayer).move ?? ZERO_MOVE, pos: a.pos, vel: a.vel, hook: a.hook, hookWait: a.hookWait, abilityWait: a.abilityWait, spare: [30, null] }))
      mine = { ...s.players[0], ...self, spare: {} }
    }
    if (n % 9 === 0) i = input({ moveX: r(-1, 1), moveZ: 1, yaw: r(0, 7), pitch: r(-0.3, 1.2), buttons: Math.floor(r(0, 1024)) & ~Button.Fire })
    step(w, new Map([[a.id, i]]))
    movePlayer(mine, i, w.map, w.chaos?.kind, w)
    if (a.hook) seen.hook++
    if (a.zip !== null) seen.zip++
    // The wire rounds the last digits. Now and then that tips a line past the edge of a box one tick early: centimetres at most.
    const gap = Math.hypot(mine.pos.x - a.pos.x, mine.pos.y - a.pos.y, mine.pos.z - a.pos.z)
    expect(gap).toBeLessThan(0.1)
    if (gap > 0.01) off++
    expect([mine.zip, !mine.hook, mine.grounded]).toEqual([a.zip, !a.hook, a.grounded])
  }
  // Two slips in 6,000 ticks of wild input at the very most; each lasts until the next message, 12 ticks.
  expect(off).toBeLessThanOrEqual(24)
  expect(seen.hook).toBeGreaterThan(200)
  expect(seen.zip).toBeGreaterThan(5)
})
