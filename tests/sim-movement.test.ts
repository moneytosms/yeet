import { expect, test } from 'vitest'
import { PLAYER } from '../src/shared/constants.ts'
import { movePlayer, step, type MovingPlayer } from '../src/shared/sim.ts'
import { Button, type Input } from '../src/shared/types.ts'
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
