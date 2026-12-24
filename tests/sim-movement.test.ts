import { expect, test, vi } from 'vitest'
import { PLAYER } from '../src/shared/constants.ts'
import { movePlayer, step, type MovingPlayer } from '../src/shared/sim.ts'
import { driveBuggy } from '../src/shared/vehicles.ts'
import { boxesNear, canSee, NEAR, rayBox, rayWorld } from '../src/shared/space.ts'
import { random } from '../src/shared/rng.ts'
import { Button, type Box, type Input, type MapDef, type Vec3, type Vehicle } from '../src/shared/types.ts'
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
})
