// Limits on how moving feels. The runs are in motion-play.ts, which prints the numbers.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { hookTarget } from '../src/shared/anchor.ts'
import { Drift, lerpSnapshot } from '../src/client/net/interp.ts'
import { LocalSession } from '../src/client/net/local.ts'
import { createLoop } from '../src/client/ui/loop.ts'
import { SIM } from '../src/server/sim.ts'
import type { MovingPlayer } from '../src/shared/sim.ts'
import { snapshot } from '../src/shared/sim.ts'
import { Button } from '../src/shared/types.ts'
import { TEST_MAP, put, setup } from './helpers.ts'
import { corner, door, drop, field, hops, jump, kerb, ledge, mover, nook, solid, stairs, street, wall, zip } from './motion-play.ts'

test('walls made of many boxes take only the speed into them', () => {
  for (const turn of [0.4, 0.8, 1.2]) {
    const r = wall(turn)
    expect(r.least).toBeGreaterThan(9 * Math.sin(turn) * 0.8)
    expect(r.jerk).toBeLessThan(6)
  }
})

test('corners and door posts are passed at full speed', () => {
  for (const r of [corner(0.05), corner(0.15), corner(0.25), corner(0.3), door(0), door(0.25), door(0.4)]) {
    expect(r.least).toBeGreaterThan(8.9)
    expect(r.jerk).toBeLessThan(4)
  }
})

test('kerbs and stairs cost no speed and do not jolt the picture', () => {
  for (const r of [kerb(), stairs()]) {
    expect(r.least).toBeGreaterThan(8.9)
    expect(r.jerk).toBeLessThan(6)
  }
  const still = nook()
  expect(still.jerk).toBeLessThan(0.01)
})

test('a jump pulls up onto a ledge without a bump', () => {
  for (const high of [1, 1.3, 1.5]) {
    const r = ledge(high)
    expect(r.ticks).toBeLessThan(32)
    expect(r.least).toBeGreaterThan(1.5)
    expect(r.kick).toBeLessThan(6)
  }
})

test('the hook never yanks', () => {
  for (const r of [street(), drop(), zip()]) expect(r.yank).toBeLessThan(6)
})

test('slide jumps keep their speed, gain when timed, and cannot run away', () => {
  expect(hops(false).last).toBeGreaterThan(11)
  const timed = hops(true).last
  expect(timed).toBeGreaterThan(hops(false).last + 1)
  expect(timed).toBeLessThanOrEqual(15.1)
  const { up, down, high } = jump()
  expect(down).toBeLessThanOrEqual(up)
  expect(high).toBeGreaterThan(1.5)
})

test('a throw just past an edge still catches it', () => {
  const map = field({ boxes: [solid(0, 0, -20, 6, 12, 6)] }), at = (pitch: number) => hookTarget(map, mover(0, 0, 0, { pitch }))
  const edge = Math.atan2(12 - 1.6, 17)
  expect(at(edge - 0.02)).not.toBe(null)
  expect(at(edge + 0.03)?.pos.y).toBeGreaterThan(11)
  expect(at(edge + 0.6)?.pos.y ?? 0).toBeLessThan(12.1)
})

test('others are drawn round bends, not round corners', () => {
  const { w, p: [a] } = setup(1), at = (angle: number, tick: number) => {
    put(a, Math.cos(angle) * 6, 0, Math.sin(angle) * 6)
    a.vel = { x: -Math.sin(angle) * 9, y: 0, z: Math.cos(angle) * 9 }
    return structuredClone({ ...snapshot(w), tick })
  }
  // Round a 6 m circle at 9 m/s, fifteen snapshots a second.
  const snaps = Array.from({ length: 12 }, (_, n) => at(n * 9 / 6 / 15, n * 2))
  let off = 0
  for (let n = 0; n < 11; n++) for (let t = 0; t < 1; t += 0.25) {
    const { pos } = lerpSnapshot(snaps[n], snaps[n + 1], t).players[0]
    off = Math.max(off, Math.abs(Math.hypot(pos.x, pos.z) - 6))
  }
  expect(off).toBeLessThan(0.003)
})

test('a correction fades without a jump or a jolt', () => {
  const d = new Drift()
  d.run(0)
  d.add({ x: 0.5, y: 0, z: 0 })
  let last = 0.5, speed = 0, jolt = 0
  for (let n = 1; n < 40; n++) {
    d.run(n * 1000 / 60)
    const now = (d.left.x - last) * 60
    jolt = Math.max(jolt, Math.abs(now - speed)); speed = now; last = d.left.x
  }
  expect(jolt).toBeLessThan(2)
  expect(Math.abs(last)).toBeLessThan(0.001)
})

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date', 'performance'] }) })
afterEach(() => { vi.useRealTimers() })

test('solo is drawn at an even pace however late the timer comes', () => {
  const session = new LocalSession({ name: 'Ana', mode: 'ffa', seed: 3, map: 'island', sim: { ...SIM, getMap: () => TEST_MAP, createBot: () => ({ think: () => { throw new Error('no bots') } }) } })
  const world = (session as unknown as { world: { players: MovingPlayer[] } }).world
  put(world.players[0], 0, 0, 38)
  const nothing = { frame: () => {}, events: () => {}, update: () => {} }
  const input = { camera: { yaw: 0, pitch: 0 }, frame: () => {}, sample: (_: unknown) => ({ moveX: 0, moveZ: 1, yaw: 0.4, pitch: 0, buttons: Button.Sprint }) }
  const loop = createLoop({ renderer: nothing, audio: nothing, input } as never, session, () => ({ menu: false, hidden: false }))
  for (const hz of [60, 90, 144]) {
    let last: { x: number; z: number } | null = null, least = Infinity, most = 0
    for (let n = 0; n < hz; n++) {
      vi.advanceTimersByTime(1000 / hz)
      if (n % 3 === 0) loop.pump(n % 2 ? 11 : 55)
      const { pos } = loop.frame(1 / hz)!.view.players[0]
      if (last && n > hz / 3) { const v = Math.hypot(pos.x - last.x, pos.z - last.z) * hz; least = Math.min(least, v); most = Math.max(most, v) }
      last = pos
    }
    expect(most - least).toBeLessThan(0.1)
    expect(least).toBeGreaterThan(8.9)
  }
})
