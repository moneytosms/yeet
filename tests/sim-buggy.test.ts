import { expect, test } from 'vitest'
import { BUGGY, TICK_RATE } from '../src/shared/constants.ts'
import { driveBuggy, removePlayer } from '../src/shared/sim.ts'
import { Button, type Box, type ChaosKind, type MapDef, type Vehicle } from '../src/shared/types.ts'
import { TEST_MAP, aimAt, input, only, put, run, setup } from './helpers.ts'

function crew(count = 2) {
  const { w, p } = setup(count)
  const v = w.vehicles[0]
  p.slice(0, 2).forEach((q, n) => {
    put(q, -38 - n * 4, 0, 20)
    run(w, 1, [[q, { buttons: Button.Use }]])
    run(w, 1, [[q, {}]])
  })
  return { w, p, v }
}
const place = (v: { pos: object; yaw: number; vel: object }, x: number, y: number, z: number, yaw = 0) => { v.pos = { x, y, z }; v.vel = { x: 0, y: 0, z: 0 }; v.yaw = yaw }

test('Use fills the driver seat, then the passenger seat, and gets out clear of the buggy', () => {
  const { w, p: [a, b], v } = crew()
  expect(v.seats).toEqual([a.id, b.id])
  expect([a.seat, b.seat]).toEqual([0, 1])
  run(w, 1, [[a, { buttons: Button.Use }]])
  expect(a.vehicle).toBe(null)
  expect(v.seats).toEqual([null, b.id])
  expect(Math.hypot(a.pos.x - v.pos.x, a.pos.z - v.pos.z)).toBeGreaterThan(1.4)
  removePlayer(w, b.id)
  expect(v.seats).toEqual([null, null])
})

test('drives, steers, carries riders and stops at walls', () => {
  const { w, p: [a, b], v } = crew()
  run(w, 60, [[a, { moveZ: 1 }]])
  expect(Math.hypot(v.vel.x, v.vel.z)).toBeGreaterThan(14)
  expect(v.pos.z).toBeLessThan(0)
  expect(Math.hypot(b.pos.x - v.pos.x, b.pos.z - v.pos.z)).toBeLessThan(1)
  run(w, 10, [[a, { moveZ: 1, moveX: 1 }]])
  expect(v.yaw).toBeLessThan(-0.3)
  place(v, 0, 0, 0)
  run(w, 90, [[a, { moveZ: 1 }]])
  expect(v.pos.z).toBeGreaterThan(-10)
})

test('climbs the hill and the ramp prop, and jumps off the top', () => {
  const { w, p: [a], v } = crew()
  place(v, 15, 0, 0, -Math.PI / 2)
  run(w, 50, [[a, { moveZ: 1 }]])
  expect(v.pos.y).toBeGreaterThan(3)
  place(v, -20, 0, 12)
  let top = 0
  for (let n = 0; n < 75; n++) { run(w, 1, [[a, { moveZ: 1 }]]); top = Math.max(top, v.pos.y) }
  expect(top).toBeGreaterThan(2.4)
  expect(v.pos.z).toBeLessThan(-6)
  expect(v.pos.y).toBeLessThan(0.1)
})

test('passenger shoots, driver cannot', () => {
  const { w, p: [a, b, c] } = crew(3)
  put(c, -40, 0, 8)
  const fire = { buttons: Button.Fire | Button.Aim }
  expect(only(run(w, 3, [[a, { ...aimAt(a, c), ...fire }]]), 'shot')).toHaveLength(0)
  expect(only(run(w, 1, [[b, { ...aimAt(b, c), ...fire }]]), 'hit')[0]).toMatchObject({ by: b.id, to: c.id })
})

test('ramming hurts, once per pass, and credits the driver', () => {
  const { w, p: [a, , c], v } = crew(3)
  put(c, -40, 0, 0)
  v.vel = { x: 0, y: 0, z: -12 }
  const hits = only(run(w, 45, [[a, { moveZ: 0.6 }]]), 'hit')
  expect(hits.length).toBeGreaterThan(0)
  expect(hits[0]).toMatchObject({ by: a.id, to: c.id })
  c.alive = true; c.hp = 100; put(c, v.pos.x, 0, v.pos.z - 8)
  v.vel = { x: 0, y: 0, z: -24 }
  expect(only(run(w, 15, [[a, { moveZ: 1 }]]), 'kill')[0]).toMatchObject({ by: a.id, weapon: 'buggy' })
})

test('is destroyed by gunfire, throws riders out, and comes back', () => {
  const { w, p: [a, b, c], v } = crew(3)
  put(c, -40, 0, 32)
  v.hp = 10
  // Low, at the hull.
  const ev = run(w, 1, [[c, { yaw: 0, pitch: -0.1, buttons: Button.Fire | Button.Aim }]])
  expect(only(ev, 'boom')).toHaveLength(1)
  expect(v.alive).toBe(false)
  expect([a.vehicle, b.vehicle]).toEqual([null, null])
  expect([a.hp, b.hp]).toEqual([40, 40])
  run(w, BUGGY.respawn * TICK_RATE + 1)
  expect(v).toMatchObject({ alive: true, hp: BUGGY.hp, pos: { x: -40, y: 0, z: 20 } })
})

test('buggies push each other apart', () => {
  const { w, p: [a], v } = crew()
  const other = w.vehicles[1]
  place(other, -40, 0, 5)
  run(w, 60, [[a, { moveZ: 1 }]])
  expect(other.pos.z).toBeLessThan(5)
  expect(Math.hypot(v.pos.x - other.pos.x, v.pos.z - other.pos.z)).toBeGreaterThan(2.9)
  expect(other.hp).toBeLessThan(BUGGY.hp)
})

const flat = (o: Partial<MapDef>): MapDef => ({ ...TEST_MAP, radius: 200, heightAt: () => 0, boxes: [], ...o })
const buggy = (): Vehicle => ({ id: 1, pos: { x: 0, y: 0, z: 0 }, yaw: 0, vel: { x: 0, y: 0, z: 0 }, hp: 1, alive: true, seats: [1, null] })

test('a jump flies far, and much further on the moon', () => {
  // Up 5 m over 15 m, then nothing.
  const map = flat({ heightAt: (_x, z) => z > -10 || z < -25 ? 0 : (-10 - z) / 3 })
  const air = (chaos: ChaosKind | null) => {
    const v = buggy()
    v.vel.z = -22
    let ticks = 0
    for (let n = 0; n < 250; n++) { driveBuggy(v, input({ moveZ: 1 }), map, chaos); if (v.pos.z < -25 && v.pos.y > 0.1) ticks++ }
    return ticks / 30
  }
  expect(air(null)).toBeGreaterThan(1.1)
  expect(air('moon')).toBeGreaterThan(air(null) * 2)
})

test('pads throw buggies and tell who drove', () => {
  const map = flat({ pads: [{ pos: { x: 0, y: 0, z: -8 }, radius: 1.5, vel: { x: 0, y: 18, z: -6 } }] }), v = buggy()
  v.vel.z = -15
  const thrown = Array.from({ length: 60 }, () => driveBuggy(v, input({ moveZ: 1 }), map))
  expect(thrown.filter(Boolean)).toHaveLength(1)
  const { w, p: [a], v: real } = crew()
  w.map = { ...w.map, pads: [{ pos: { x: 0, y: 0, z: 0 }, radius: 1.5, vel: { x: 0, y: 18, z: 0 } }] }
  place(real, 0, 0, 1)
  expect(only(run(w, 5, [[a, { moveZ: 1 }]]), 'pad')).toMatchObject([{ by: a.id }])
  run(w, 10)
  expect(real.pos.y).toBeGreaterThan(3)
})

test('no wall or roof is skipped at any speed', () => {
  const box = (x: number, y: number, z: number, w: number, h: number, d: number): Box => ({ min: { x: x - w / 2, y, z: z - d / 2 }, max: { x: x + w / 2, y: y + h, z: z + d / 2 } })
  const map = flat({ boxes: [box(0, 0, -20, 60, 8, 0.4), box(0, 5, 0, 60, 0.4, 60)] })
  for (const speed of [10, 24, 34, 100, 700, 5000]) {
    const v = buggy()
    v.vel.z = -speed
    for (let n = 0; n < 90; n++) { driveBuggy(v, input({ moveZ: 1 }), map); expect(v.pos.z).toBeGreaterThan(-19.8) }
    const u = buggy()
    u.vel.y = speed; u.pos.y = 0.5
    for (let n = 0; n < 90; n++) { driveBuggy(u, null, map); expect(u.pos.y).toBeLessThanOrEqual(3.5) }
    expect(u.pos.y).toBe(0)
  }
})

test('neither end of the drawn body ends up inside a wall', () => {
  // TEST_MAP has a 3 m wall at z -10, its near face at -9.8.
  const { w, p: [a], v } = crew()
  place(v, 0, 0, 0)
  run(w, 90, [[a, { moveZ: 1 }]])
  expect(v.pos.z - BUGGY.length / 2).toBeGreaterThan(-9.8 - 0.25)
  place(v, 0, 0, -3, Math.PI)
  run(w, 90, [[a, { moveZ: -1 }]])
  expect(v.pos.z - BUGGY.length / 2).toBeGreaterThan(-9.8 - 0.25)
})

test('takes stairs, but a fence or a post at the corner of the body stops it', () => {
  const box = (x0: number, x1: number, z0: number, z1: number, h: number): Box => ({ min: { x: x0, y: 0, z: z0 }, max: { x: x1, y: h, z: z1 } })
  const stairs = flat({ boxes: Array.from({ length: 8 }, (_, n) => box(-3, 3, -8 - n * 0.75 - 0.75, -8 - n * 0.75, 0.46 * (n + 1))).concat(box(-3, 3, -80, -14, 3.68)) })
  const up = buggy()
  for (let n = 0; n < 75; n++) driveBuggy(up, input({ moveZ: n < 40 ? 1 : 0 }), stairs)
  expect(up.pos.y).toBeCloseTo(3.68, 1)
  const fence = flat({ boxes: [box(-3, 3, -8.4, -8, 1)] }), stop = buggy()
  for (let n = 0; n < 60; n++) driveBuggy(stop, input({ moveZ: 1 }), fence)
  expect(stop.pos.z - BUGGY.length / 2).toBeGreaterThan(-8.25)
  // A thin post meeting one corner: it stays out of the body, and the car slides off it and on.
  const post = flat({ boxes: [box(0.8, 1.2, -8.4, -8, 4)] }), past = buggy()
  for (let n = 0; n < 60; n++) driveBuggy(past, input({ moveZ: 1 }), post)
  expect(past.pos.z).toBeLessThan(-12)
})
