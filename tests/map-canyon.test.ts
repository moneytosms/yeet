import { expect, test } from 'vitest'
import { BUGGY, PLAYER } from '../src/shared/constants.ts'
import { createNav, explore } from '../src/shared/map/nav.ts'
import { build } from '../src/shared/maps/canyon.ts'
import { CUTS, LAP, STREET } from '../src/shared/maps/canyon/terrain.ts'
import { PADS } from '../src/shared/maps/canyon/spots.ts'
import { blocked, movePlayer, type Mover } from '../src/shared/movement.ts'
import { propBoxes, PROPS } from '../src/shared/props.ts'
import { canSee } from '../src/shared/sim.ts'
import { Button, type Box, type Vec3, type Vehicle } from '../src/shared/types.ts'
import { driveBuggy } from '../src/shared/vehicles.ts'
import { input } from './helpers.ts'

const began = performance.now(), MAP = build(), took = performance.now() - began
const { heightAt, waterY, radius, props, boxes, spawns, pickups, hills, flags, vehicleSpawns, places, ziplines, pads, vents } = MAP
const nav = createNav(MAP), out = explore(nav, flags[0])
const at = (p: Vec3) => `${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`
const gap = (b: Box, p: { x: number; z: number }) => Math.hypot(Math.max(b.min.x - p.x, 0, p.x - b.max.x), Math.max(b.min.z - p.z, 0, p.z - b.max.z))
const eye = (p: Vec3) => ({ ...p, y: p.y + PLAYER.eye })
const floorBelow = (p: Vec3) => Math.max(heightAt(p.x, p.z), ...boxes.filter(b => gap(b, p) === 0 && b.max.y <= p.y + 0.01).map(b => b.max.y))
const goals: [string, Vec3][] = [
  ...spawns.map((s): [string, Vec3] => ['spawn', s.pos]), ...pickups.map((p): [string, Vec3] => [p.kind, p.pos]), ...hills.map((h): [string, Vec3] => ['hill', h.pos]),
  ...flags.map((f): [string, Vec3] => ['flag', f]), ...vehicleSpawns.map((v): [string, Vec3] => ['buggy', v.pos]), ...places.map((p): [string, Vec3] => [p.name, p.pos]),
  ...pads.map((p): [string, Vec3] => ['pad', p.pos]), ...vents.map((v): [string, Vec3] => ['vent', v.pos]),
  ...ziplines.flatMap(z => [z.a, z.b]).map((p): [string, Vec3] => ['zipline', { ...p, y: floorBelow(p) }]),
]

test('stays inside its budgets and only uses solid parts from its props', () => {
  expect(took).toBeLessThan(1500)
  expect(props.length).toBeLessThanOrEqual(1100)
  expect(boxes.length).toBeLessThanOrEqual(4000)
  expect(boxes).toEqual(props.flatMap(propBoxes))
  expect(radius).toBeGreaterThanOrEqual(150)
  expect(radius).toBeLessThanOrEqual(180)
  expect(Math.max(...boxes.map(b => b.max.y))).toBeGreaterThanOrEqual(35)
  expect([0, 1, 2].map(t => spawns.filter(s => s.team === t).length)).toEqual([20, 10, 10])
  for (const [n, lo, hi] of [[ziplines.length, 6, 10], [pads.length, 8, 14], [vents.length, 4, 8], [vehicleSpawns.length, 4, 6], [pickups.length, 20, 34], [hills.length, 5, 9], [places.length, 8, 99]]) {
    expect(n).toBeGreaterThanOrEqual(lo)
    expect(n).toBeLessThanOrEqual(hi)
  }
})

test('has three levels of hills and flags at the same height', () => {
  for (const [lo, hi] of [[-1, 4], [9, 13], [25, 40]]) expect(hills.some(h => h.pos.y > lo && h.pos.y < hi)).toBe(true)
  expect(flags[0].y).toBeCloseTo(flags[1].y, 1)
})

test('is land with sea all round', () => {
  for (let a = 0; a < 360; a += 5) for (let r = radius + 2; r < 220; r += 6) expect(heightAt(Math.cos(a) * r, Math.sin(a) * r)).toBeLessThan(waterY)
})

test('everything can be walked to from every spawn, and nowhere is a trap', () => {
  for (const [name, g] of goals) {
    if (name !== 'buggy') expect.soft(blocked(MAP, g.x, g.y, g.z), `${name} at ${at(g)}`).toBe(false)
    expect.soft(out.reach(g), `to ${name} at ${at(g)}`).not.toBeNull()
  }
  // One spawn leads everywhere, so it is enough that each of them leads back to the flag.
  for (const s of spawns) expect.soft(explore(nav, s.pos).reach(flags[0]), `from ${at(s.pos)}`).not.toBeNull()
}, 180_000)

test('places people fall into can be left on foot', () => {
  for (const g of [...hills.map(h => h.pos), ...vents.map(v => v.pos), ...pickups.filter(p => p.kind !== 'health').map(p => p.pos)])
    expect.soft(explore(nav, g).reach(flags[0]), at(g)).not.toBeNull()
}, 180_000)

/** A player standing at a spot, moved by the real code. */
const stand = (p: Vec3): Mover => ({ pos: { ...p }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false, hook: null, zip: null })
const safe = (p: Vec3) => out.reach({ ...p, y: floorBelow(p) }) !== null

test('ziplines carry a rider from end to end, both ways', () => {
  for (const { a, b } of ziplines) for (const [from, to] of [[a, b], [b, a]]) {
    const m = stand({ ...from, y: floorBelow(from) }), yaw = Math.atan2(from.x - to.x, from.z - to.z), label = `from ${at(from)} to ${at(to)}`
    const pitch = Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z))
    let ticks = 0
    movePlayer(m, input({ yaw, pitch, buttons: Button.Use }), MAP)
    expect.soft(m.zip, `gets on ${label}`).not.toBeNull()
    while (ticks++ < 600 && (m.zip !== null || !m.grounded)) movePlayer(m, input({ yaw, pitch }), MAP)
    expect.soft(Math.hypot(m.pos.x - to.x, m.pos.z - to.z), `${label} ends at ${at(m.pos)}`).toBeLessThan(6)
    expect.soft(Math.abs(m.pos.y - floorBelow(to)), `${label} ends at ${at(m.pos)}`).toBeLessThan(2.5)
    expect.soft(safe(m.pos), `${label} is stuck at ${at(m.pos)}`).toBe(true)
  }
})

test('pads throw a player onto safe ground near where they aim', () => {
  const targets = [1, -1].flatMap(s => PADS.map(p => [p.to[0] * s, p.to[1] * s]))
  for (const [n, { pos }] of pads.entries()) {
    const m = stand(pos)
    let ticks = 0
    movePlayer(m, input(), MAP)
    while (ticks++ < 300 && !m.grounded) movePlayer(m, input(), MAP)
    expect.soft(Math.hypot(m.pos.x - targets[n][0], m.pos.z - targets[n][1]), `thrown from ${at(pos)}, lands at ${at(m.pos)}`).toBeLessThan(3)
    expect.soft(safe(m.pos), `thrown from ${at(pos)}, stuck at ${at(m.pos)}`).toBe(true)
  }
})

test('vents lift a player out onto the street on every open side', () => {
  for (const { pos, top } of vents) for (let turn = 0; turn < 4; turn++) {
    const m = stand(pos), label = `vent at ${at(pos)}, leaving ${turn}`
    for (let n = 0; n < 90; n++) movePlayer(m, input(), MAP)
    expect.soft(m.pos.y, label).toBeGreaterThan(top - 0.5)
    for (let n = 0; n < 60 && !(n > 20 && m.grounded); n++) movePlayer(m, input({ yaw: turn * Math.PI / 2, moveZ: 1, buttons: Button.Sprint }), MAP)
    expect.soft(m.pos.y, `${label}, at ${at(m.pos)}`).toBeGreaterThan(19)
  }
})

test('no prop floats or is buried', () => {
  // These hang between two banks on purpose, or are set into the ground.
  const hung = /^(rope_half|arch_half|rail_bridge|mine_cap|crane)/
  for (const p of props) {
    if (hung.test(p.model)) continue
    const own = propBoxes(p), label = `${p.model} at ${at(p.pos)}`
    if (own.length) {
      const xs = own.flatMap(b => [b.min.x, b.max.x]), zs = own.flatMap(b => [b.min.z, b.max.z])
      const corners = [Math.min(...xs), Math.max(...xs)].flatMap(x => [Math.min(...zs), Math.max(...zs)].map(z => floorBelow({ x, y: p.pos.y + 0.1, z })))
      expect.soft(p.pos.y - Math.min(...corners), `${label} floats`).toBeLessThan(p.model === 'loco' ? 99 : 0.35)
    } else expect.soft(p.pos.y - floorBelow({ ...p.pos, y: p.pos.y + 0.1 }), `${label} floats`).toBeLessThan(0.35)
    expect.soft(heightAt(p.pos.x, p.pos.z) - p.pos.y, `${label} is buried`).toBeLessThan(PROPS[p.model].size[1] * 0.45)
  }
})

test('nobody spawns in sight of another side or inside a goal', () => {
  for (const [n, a] of spawns.entries()) {
    for (const b of spawns.slice(n + 1)) if (a.team !== b.team || a.team === 0) expect.soft(canSee(MAP, eye(a.pos), eye(b.pos)), `${at(a.pos)} sees ${at(b.pos)}`).toBe(false)
    for (const g of [...hills, ...flags.map(pos => ({ pos, radius: 5 }))]) if (Math.abs(g.pos.y - a.pos.y) < 3) expect.soft(Math.hypot(a.pos.x - g.pos.x, a.pos.z - g.pos.z), at(a.pos)).toBeGreaterThan(g.radius)
  }
})

test('team spawns are hidden from the high places the other side holds', () => {
  const perches = [...hills.filter(h => h.pos.y > 25).map(h => h.pos), ...pickups.filter(p => p.pos.y > 28).map(p => p.pos)]
  for (const s of spawns) if (s.team) for (const p of perches) if (p.x === 0 || Math.sign(p.x) !== Math.sign(s.pos.x)) expect.soft(canSee(MAP, eye(p), eye(s.pos)), `${at(p)} sees ${at(s.pos)}`).toBe(false)
})

test('roads are open to buggies and never far from cover', () => {
  for (const s of [1, -1]) for (const line of [LAP, STREET, ...CUTS.filter(c => c.road && c.points[0][1] < 60).map(c => c.points.map(p => [p[0], p[1]]))]) {
    let bare = 0
    for (let k = 0; k < line.length - 1; k++) {
      const [ax, az] = line[k], [bx, bz] = line[k + 1], len = Math.hypot(bx - ax, bz - az)
      for (let d = 0; d < len; d++) {
        const x = (ax + (bx - ax) * d / len) * s, z = (az + (bz - az) * d / len) * s, p = { x, y: floorBelow({ x, y: 21, z }), z }
        const near = boxes.filter(b => b.min.y < p.y + BUGGY.height && b.max.y > p.y + 1.05 && gap(b, p) < 9)
        // The far end of the street is for feet: the bridge is too narrow for wheels.
        if (line !== STREET || Math.abs(x) > 48) expect.soft(near.filter(b => gap(b, p) < BUGGY.radius + 0.3), `road at ${at(p)}`).toEqual([])
        // The ford and the jump are meant to be crossed in a hurry.
        const open = Math.abs(x) < 22 || Math.abs(Math.abs(z) - 90) < 6
        bare = near.length || open ? 0 : bare + 1
        expect.soft(bare, `bare road at ${at(p)}`).toBeLessThan(12)
      }
    }
  }
})

/** Drives a buggy flat out through the points. Gives the time it took, or Infinity when it got stuck. */
function drive(points: [number, number][]) {
  const [a, b] = points, v: Vehicle = { id: 1, pos: { x: a[0], y: heightAt(...a), z: a[1] }, yaw: Math.atan2(a[0] - b[0], a[1] - b[1]), vel: { x: 0, y: 0, z: 0 }, hp: 1, alive: true, seats: [1, null] }
  let next = 1, top = -Infinity
  for (let tick = 0; tick < 30 * 90; tick++) {
    const dx = points[next][0] - v.pos.x, dz = points[next][1] - v.pos.z
    if (Math.hypot(dx, dz) < 6 && ++next === points.length) return { time: tick / 30, top }
    const turn = Math.atan2(-dx, -dz) - v.yaw, off = Math.atan2(Math.sin(turn), Math.cos(turn))
    driveBuggy(v, input({ moveX: Math.max(-1, Math.min(1, -off * 2)), moveZ: Math.abs(off) > 0.6 && Math.hypot(v.vel.x, v.vel.z) > 9 ? 0 : 1 }), MAP)
    top = Math.max(top, v.pos.y)
  }
  return { time: Infinity, top }
}
test('a buggy can drive the whole lap and clear the jump both ways', () => {
  expect(drive([...LAP, ...LAP.slice(1).map(([x, z]): [number, number] => [-x, -z])]).time).toBeLessThan(60)
  for (const s of [1, -1]) {
    const jump = drive([[-88 * s, -90 * s], [-24 * s, -90 * s], [30 * s, -90 * s], [60 * s, -90 * s]])
    expect(jump.time).toBeLessThan(9)
    expect(jump.top).toBeGreaterThan(14)
  }
})
