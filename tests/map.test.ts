import { expect, test } from 'vitest'
import { BUGGY, PLAYER } from '../src/shared/constants.ts'
import { ISLAND, roadAt } from '../src/shared/map.ts'
import { createNav, explore } from '../src/shared/map/nav.ts'
import { along, ROADS } from '../src/shared/map/roads.ts'
import { blocked, movePlayer, type Mover } from '../src/shared/movement.ts'
import { propBoxes } from '../src/shared/props.ts'
import { canSee } from '../src/shared/sim.ts'
import { Button, type Box, type Vec3 } from '../src/shared/types.ts'
import { input } from './helpers.ts'

const { heightAt, waterY, props, boxes, spawns, pickups, hills, flags, vehicleSpawns, places: PLACES } = ISLAND
const at = (p: Vec3) => `${p.x}, ${p.z}`
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z)
const eye = (p: Vec3) => ({ x: p.x, y: p.y + PLAYER.eye, z: p.z })
const gap = (b: Box, p: { x: number; z: number }) => Math.hypot(Math.max(b.min.x - p.x, 0, p.x - b.max.x), Math.max(b.min.z - p.z, 0, p.z - b.max.z))
const nav = createNav(ISLAND)

test('stays inside its budgets and only uses solid parts from its props', () => {
  expect(props.length).toBeLessThanOrEqual(450)
  expect(boxes.length).toBeLessThanOrEqual(1400)
  expect(boxes).toEqual(props.flatMap(propBoxes))
  expect(spawns.filter(s => s.team === 0).length).toBeGreaterThanOrEqual(16)
  expect([1, 2].map(t => spawns.filter(s => s.team === t).length)).toEqual([8, 8])
  expect(vehicleSpawns).toHaveLength(5)
  expect(pickups.length).toBeGreaterThanOrEqual(12)
  expect(pickups.length).toBeLessThanOrEqual(16)
  expect(hills).toHaveLength(4)
})

test('is an uneven island with sea all round', () => {
  const coast: number[] = []
  for (let a = 0; a < 360; a += 3) {
    const x = Math.cos(a * Math.PI / 180), z = Math.sin(a * Math.PI / 180)
    let d = 70
    while (heightAt(x * d, z * d) > waterY) d += 0.25
    // The creek mouth reaches further in than the coast.
    coast.push(d)
    for (let r = 97; r < 200; r += 5) expect(heightAt(x * r, z * r)).toBeLessThan(waterY)
  }
  expect(Math.max(...coast)).toBeLessThanOrEqual(96)
  expect(Math.min(...coast)).toBeGreaterThan(78)
  expect(Math.max(...coast) - Math.min(...coast)).toBeGreaterThan(8)
})

test('no prop floats or is buried', () => {
  for (const p of props) {
    if (p.model === 'dock' || p.model === 'boat' && heightAt(p.pos.x, p.pos.z) < waterY) {
      expect(p.pos.y, `${p.model} at ${at(p.pos)}`).toBeGreaterThan(waterY - 0.6)
      expect(p.pos.y).toBeLessThan(waterY + 0.6)
      continue
    }
    const own = propBoxes(p)
    const xs = own.length ? own.flatMap(b => [b.min.x, b.max.x]) : [p.pos.x], zs = own.length ? own.flatMap(b => [b.min.z, b.max.z]) : [p.pos.z]
    const corners = [Math.min(...xs), Math.max(...xs)].flatMap(x => [Math.min(...zs), Math.max(...zs)].map(z => heightAt(x, z)))
    const label = `${p.model} at ${at(p.pos)}`
    if (p.model === 'bridge') {
      // Its two ends rest on the banks.
      expect(Math.abs(heightAt(Math.min(...xs), p.pos.z) - p.pos.y), label).toBeLessThan(0.7)
      expect(Math.abs(heightAt(Math.max(...xs), p.pos.z) - p.pos.y), label).toBeLessThan(0.7)
      continue
    }
    const stacked = boxes.some(b => Math.abs(b.max.y - p.pos.y) < 0.02 && gap(b, p.pos) === 0)
    if (stacked) continue
    expect.soft(p.pos.y - Math.min(...corners), `${label} floats`).toBeLessThan(0.1)
    const top = Math.max(...own.map(b => b.max.y), p.pos.y + 1)
    expect.soft((top - heightAt(p.pos.x, p.pos.z)) / (top - p.pos.y), `${label} is buried`).toBeGreaterThan(0.55)
  }
})

test('spawns, pickups, goals and buggies are dry and clear of solids', () => {
  for (const p of [...spawns.map(s => s.pos), ...pickups.map(p => p.pos), ...hills.map(h => h.pos), ...flags]) {
    expect(p.y, at(p)).toBeGreaterThan(waterY)
    expect(blocked(ISLAND, p.x, p.y, p.z), at(p)).toBe(false)
  }
  for (const { pos } of vehicleSpawns)
    expect(boxes.filter(b => b.max.y > pos.y + 0.1 && b.min.y < pos.y + BUGGY.height && gap(b, pos) < BUGGY.radius + 0.3), at(pos)).toEqual([])
})

test('nobody spawns inside a goal', () => {
  for (const s of spawns) for (const g of [...hills, ...flags.map(pos => ({ pos, radius: 5 }))]) expect(flat(s.pos, g.pos), at(s.pos)).toBeGreaterThan(g.radius)
})

test('nobody spawns in sight of another side, and lone players do not spawn in sight of each other', () => {
  const sees = (a: Vec3, b: Vec3) => canSee(ISLAND, eye(a), eye(b))
  for (const [n, a] of spawns.entries()) for (const b of spawns.slice(n + 1))
    if (a.team !== b.team || a.team === 0) expect(sees(a.pos, b.pos), `${at(a.pos)} sees ${at(b.pos)}`).toBe(false)
})

test('every spawn, pickup, hill, flag, buggy and place can be walked to and back', () => {
  const goals = [...spawns.map(s => s.pos), ...pickups.map(p => p.pos), ...hills.map(h => h.pos), ...flags, ...vehicleSpawns.map(v => v.pos), ...PLACES.map(p => p.pos).filter(p => !blocked(ISLAND, p.x, p.y, p.z))]
  const out = explore(nav, flags[0])
  for (const g of goals) expect(out.reach(g), `to ${at(g)}`).not.toBeNull()
  // Drops are one way, so check the way back as well.
  for (const g of goals) expect(explore(nav, g).reach(flags[0]), `from ${at(g)}`).not.toBeNull()
}, 180_000)

test('a flag run is equally long for both teams', () => {
  const length = (from: Vec3, to: Vec3) => explore(nav, from).reach(to)!.reduce((sum, p, n, all) => n ? sum + flat(p, all[n - 1]) : 0, 0)
  const mean = (team: number, flag: Vec3) => { const s = spawns.filter(s => s.team === team); return s.reduce((n, p) => n + length(p.pos, flag), 0) / s.length }
  expect(Math.abs(mean(1, flags[1]) / mean(2, flags[0]) - 1)).toBeLessThan(0.1)
  expect(Math.abs(mean(1, flags[0]) - mean(2, flags[1]))).toBeLessThan(6)
  for (const h of hills) expect(Math.abs(length(flags[0], h.pos) / length(flags[1], h.pos) - 1), at(h.pos)).toBeLessThan(0.25)
}, 180_000)

test('roads are open to buggies and never far from cover', () => {
  for (const road of ROADS) {
    let bare = 0
    for (const s of along(road.points, 1)) {
      expect(roadAt(s.x, s.z)).toBe(1)
      const y = Math.max(heightAt(s.x, s.z), ...boxes.filter(b => gap(b, s) === 0 && b.max.y < heightAt(s.x, s.z) + 3.5).map(b => b.max.y))
      const near = boxes.filter(b => b.min.y < y + BUGGY.height && b.max.y > y + 0.9)
      expect.soft(near.filter(b => gap(b, s) < 2.5), `${road.name} at ${at({ ...s, y })}`).toEqual([])
      bare = near.some(b => gap(b, s) < 7) ? 0 : bare + 1
      expect.soft(bare, `${road.name} is bare at ${at({ ...s, y })}`).toBeLessThan(12)
    }
  }
  expect(roadAt(-30, 70)).toBe(0)
})

/** Runs along points with the real movement code, jumping when the next one is higher. */
function runAlong(start: Vec3, points: Vec3[], step = PLAYER.step - 0.02) {
  const m: Mover = { pos: { ...start }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false }
  for (const to of points) {
    let left = 90
    while (flat(m.pos, to) > 0.7 || Math.abs(m.pos.y - to.y) > 0.3) {
      if (!left--) throw new Error(`stuck at ${m.pos.x.toFixed(1)}, ${m.pos.y.toFixed(1)}, ${m.pos.z.toFixed(1)} on the way to ${at(to)}`)
      const x = to.x - m.pos.x, z = to.z - m.pos.z, far = Math.hypot(x, z)
      const jump = m.grounded && to.y - m.pos.y > step
      movePlayer(m, input({ seq: 1, yaw: Math.atan2(-x, -z), moveZ: Math.min(1, far), buttons: (far > 1.5 ? Button.Sprint : 0) | (jump ? Button.Jump : 0) }), ISLAND)
    }
  }
}

test('roof routes work with real jumps', () => {
  const top = (x: number, z: number) => ({ x, y: Math.max(...boxes.filter(b => gap(b, { x, z }) === 0).map(b => b.max.y)), z })
  const route = (from: [number, number], points: [number, number][], step?: number) => runAlong({ x: from[0], y: heightAt(...from), z: from[1] }, points.map(p => top(...p)), step)
  // North side of the town square, then the south side.
  route([-79.6, 4], [[-79.6, -3.4], [-78.9, -5], [-78.9, -9], [-76, -9], [-75, -5.5], [-69.4, -5], [-66, -4.8], [-59.4, -4.8], [-56, -5]], 0.4)
  route([-46, 28.2], [[-53.4, 28.2], [-55, 27.9], [-56.8, 25], [-56.8, 21], [-60, 20.2], [-66, 20.2], [-70, 20.5]], 0.4)
  // Up the container stacks onto the warehouse, and up to the farmhouse roof.
  route([51.9, 20], [[51.9, 12.8], [52.5, 10], [52.5, 7], [52.5, 3], [56, 3], [64, 10]])
  route([-15.6, 16], [[-15.6, 24], [-14.9, 27], [-14.9, 29], [-12, 29]])
})

test('cables and pads carry you somewhere useful', () => {
  for (const { a, b } of ISLAND.ziplines) for (const [from, to] of [[a, b], [b, a]]) {
    const m: Mover = { pos: { ...from, y: from.y - 2.15 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false }, yaw = Math.atan2(from.x - to.x, from.z - to.z)
    let rode = false
    for (let t = 0; t < 400 && !(rode && m.zip == null && m.grounded); t++) { movePlayer(m, input({ seq: 1, yaw, buttons: t === 1 ? Button.Use : 0 }), ISLAND); rode ||= m.zip != null }
    expect.soft(flat(m.pos, to), `${at(from)} ends at ${at(m.pos)}`).toBeLessThan(5)
  }
  for (const pad of ISLAND.pads) {
    const m: Mover = { pos: { ...pad.pos }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false }
    let t = 0
    do movePlayer(m, input({ seq: 1 }), ISLAND); while ((++t < 10 || !m.grounded) && t < 200)
    expect.soft(flat(m.pos, pad.pos), `${at(pad.pos)} lands at ${at(m.pos)}`).toBeGreaterThan(18)
    expect.soft(m.pos.y, at(m.pos)).toBeGreaterThan(waterY)
  }
})
