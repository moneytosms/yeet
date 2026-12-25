import { expect, test } from 'vitest'
import { BUGGY, PLAYER, ZIP } from '../src/shared/constants.ts'
import { build } from '../src/shared/maps/volcano.ts'
import { polar, RAMPS } from '../src/shared/maps/volcano/terrain.ts'
import { Walk } from '../src/shared/maps/volcano/walk.ts'
import { PADS } from '../src/shared/maps/volcano/spots.ts'
import { movePlayer, type Mover } from '../src/shared/movement.ts'
import { propBoxes } from '../src/shared/props.ts'
import { canSee } from '../src/shared/sim.ts'
import { Button, type Box, type Vec3 } from '../src/shared/types.ts'

const began = performance.now()
const map = build()
const took = performance.now() - began
const { heightAt, waterY, props, boxes, spawns, pickups, hills, flags, vehicleSpawns, places, ziplines, pads, vents, lava } = map
const walk = new Walk(map)

const at = (p: Vec3) => `${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const eye = (p: Vec3) => ({ x: p.x, y: p.y + PLAYER.eye, z: p.z })
const gap = (b: Box, p: { x: number; z: number }) => Math.hypot(Math.max(b.min.x - p.x, 0, p.x - b.max.x), Math.max(b.min.z - p.z, 0, p.z - b.max.z))
const burns = (p: Vec3) => lava.some(l => flat(l.pos, p) < l.radius && p.y <= l.pos.y)
/** Highest thing to stand on at or below a height. */
const under = (x: number, y: number, z: number) => Math.max(heightAt(x, z), ...walk.boxesAt(x, z).filter(b => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y <= y + 0.01).map(b => b.max.y))
const length = (path: Vec3[]) => path.reduce((sum, p, n) => n ? sum + flat(p, path[n - 1]) : 0, 0)
const goals = [
  ...spawns.map((s, n) => ({ name: `spawn ${n}`, pos: s.pos })), ...pickups.map((p, n) => ({ name: `${p.kind} ${n}`, pos: p.pos })), ...hills.map((h, n) => ({ name: `hill ${n}`, pos: h.pos })),
  ...flags.map((pos, n) => ({ name: `flag ${n}`, pos })), ...vehicleSpawns.map((v, n) => ({ name: `buggy ${n}`, pos: v.pos })), ...places.map(p => ({ name: p.name, pos: p.pos })),
  ...ziplines.flatMap((z, n) => [z.a, z.b].map((e, k) => ({ name: `zipline ${n}${'ab'[k]}`, pos: { ...e, y: e.y - ZIP.hang - 0.2 } }))), ...pads.map((p, n) => ({ name: `pad ${n}`, pos: p.pos })), ...vents.map((v, n) => ({ name: `vent ${n}`, pos: v.pos })),
]

test('stays inside its budgets', () => {
  expect(took).toBeLessThan(1500)
  expect(props.length).toBeLessThanOrEqual(1100)
  expect(boxes.length).toBeLessThanOrEqual(3000)
  expect(boxes).toEqual(props.flatMap(propBoxes))
  expect([1, 2].map(t => spawns.filter(s => s.team === t).length)).toEqual([8, 8])
  expect(spawns.length).toBeGreaterThanOrEqual(20)
  for (const [list, lo, hi] of [[ziplines, 6, 10], [pads, 8, 14], [vents, 4, 8], [vehicleSpawns, 4, 6], [pickups, 20, 30]] as const) {
    expect(list.length).toBeGreaterThanOrEqual(lo)
    expect(list.length).toBeLessThanOrEqual(hi)
  }
  expect(new Set(hills.map(h => Math.round(h.pos.y / 8))).size).toBeGreaterThanOrEqual(3)
  expect(places.length).toBeGreaterThanOrEqual(8)
})

test('is an island with sea all round and a rim above 45 m', () => {
  let rim = Infinity
  for (let deg = 0; deg < 360; deg += 2) {
    const [x, z] = polar(deg, 175)
    expect(heightAt(x, z)).toBeLessThan(waterY)
    let top = -Infinity
    for (let r = 40; r < 56; r++) { const [i, j] = polar(deg, r); top = Math.max(top, under(i, 60, j)) }
    rim = Math.min(rim, top)
  }
  expect(rim).toBeGreaterThanOrEqual(45)
})

test('every spot is dry, clear of solids and off the lava', () => {
  for (const { name, pos } of goals) {
    expect.soft(pos.y, `${name} at ${at(pos)}`).toBeGreaterThan(waterY - 0.4)
    expect.soft(boxes.some(b => gap(b, pos) < PLAYER.radius - 0.02 && pos.y + PLAYER.height > b.min.y && pos.y + PLAYER.step < b.max.y), `${name} at ${at(pos)} is inside something`).toBe(false)
    expect.soft(burns(pos), name).toBe(false)
  }
  for (const [n, { pos }] of vehicleSpawns.entries())
    expect.soft(boxes.filter(b => b.max.y > pos.y + 0.4 && b.min.y < pos.y + BUGGY.height && gap(b, pos) < BUGGY.radius + 0.3), `buggy ${n} at ${at(pos)}`).toEqual([])
})

test('every spot can be walked to from every spawn, and back', () => {
  const out = walk.explore(flags[0]), back = walk.explore(flags[0], true)
  for (const { name, pos } of goals) {
    expect.soft(out.reach(pos), `to ${name} at ${at(pos)}`).not.toBeNull()
    expect.soft(back.reach(pos), `from ${name} at ${at(pos)}`).not.toBeNull()
  }
}, 180_000)

test('nobody who can get somewhere is stuck there', () => {
  const out = walk.explore(flags[0]), back = walk.explore(flags[0], true)
  const stuck = [...out.all].filter(([k]) => !back.all.has(k)).map(([, n]) => at(n.pos))
  expect(stuck).toEqual([])
}, 180_000)

test('no prop floats or is buried', () => {
  for (const p of props) {
    const own = propBoxes(p), label = `${p.model} at ${at(p.pos)}`
    // The tunnels, lids and the platform are built into the mountain and are checked by walking them.
    if (['tunnel', 'cap', 'mouth', 'lavafall', 'big_duck', 'lab_deck'].includes(p.model)) continue
    const xs = own.length ? own.flatMap(b => [b.min.x, b.max.x]) : [p.pos.x], zs = own.length ? own.flatMap(b => [b.min.z, b.max.z]) : [p.pos.z]
    const corners = [Math.min(...xs), Math.max(...xs)].flatMap(x => [Math.min(...zs), Math.max(...zs)].map(z => heightAt(x, z)))
    if (heightAt(p.pos.x, p.pos.z) < waterY + 0.2 && (p.model === 'dock' || p.model === 'boat')) { expect.soft(Math.abs(p.pos.y - waterY), label).toBeLessThan(0.6); continue }
    if (props.some(q => q !== p && propBoxes(q).some(b => Math.abs(b.max.y - p.pos.y) < 0.25 && gap(b, p.pos) === 0))) continue
    if (p.model === 'catwalk') { expect.soft(boxes.some(b => b.max.y - b.min.y > 20 && Math.abs(b.max.y - p.pos.y) < 0.3 && b.min.z < p.pos.z + 4.2 && b.max.z > p.pos.z - 4.2) || corners.some(h => h > p.pos.y - 0.5), label).toBe(true); continue }
    // Stepping stones and legs stand in the lava.
    if (p.model === 'trestle' || p.model === 'basalt_b' && flat(p.pos, lava[0].pos) < lava[0].radius) { expect.soft(p.pos.y, label).toBeLessThan(lava[0].pos.y + 0.4); continue }
    // Small things may lean over an edge as long as their middle rests on something.
    expect.soft(p.pos.y - (p.model === 'zip_step' || own.length === 1 && Math.max(...xs) - Math.min(...xs) < 2 ? heightAt(p.pos.x, p.pos.z) : Math.min(...corners)), `${label} floats`).toBeLessThan(0.15)
    const top = Math.max(...own.map(b => b.max.y), p.pos.y + 1)
    expect.soft((top - heightAt(p.pos.x, p.pos.z)) / (top - p.pos.y), `${label} is buried`).toBeGreaterThan(0.45)
  }
})

/** Somebody standing at a point, moved by the real movement code. */
const stand = (pos: Vec3): Mover => ({ pos: { ...pos }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false, zip: null, hook: null })
const press = (yaw: number, buttons = 0, moveZ = 0) => ({ seq: 1, moveX: 0, moveZ, yaw, pitch: 0, buttons, viewTick: 0 })

test('every cable carries a rider from end to end, both ways', () => {
  for (const [n, { a, b }] of ziplines.entries()) for (const [from, to, way] of [[a, b, 'down'], [b, a, 'up']] as const) {
    const m = stand({ x: from.x, y: from.y - ZIP.hang - 0.2, z: from.z }), yaw = Math.atan2(from.x - to.x, from.z - to.z)
    expect.soft(flat(a, b), `zipline ${n}`).toBeGreaterThan(25)
    movePlayer(m, press(yaw, Button.Use), map)
    expect.soft(m.zip, `zipline ${n} ${way} cannot be grabbed`).toBe(n)
    for (let t = 0; t < 600 && m.zip != null; t++) movePlayer(m, press(yaw), map)
    expect.soft(flat(m.pos, to), `zipline ${n} ${way} drops its rider at ${at(m.pos)}`).toBeLessThan(1.5)
  }
})

test('pads throw clear of everything and land on safe ground', () => {
  for (const [n, { pos }] of pads.entries()) {
    const m = stand(pos), want = PADS[n].to
    movePlayer(m, press(0), map)
    let ticks = 0
    do movePlayer(m, press(0), map); while (!m.grounded && ++ticks < 400)
    expect.soft(flat(m.pos, want), `pad ${n} lands at ${at(m.pos)}`).toBeLessThan(2.5)
    expect.soft(burns(m.pos), `pad ${n}`).toBe(false)
    expect.soft(Math.abs(m.pos.y - pos.y) > 7 || flat(m.pos, pos) > 60, `pad ${n} goes nowhere: ${at(m.pos)}`).toBe(true)
  }
})

test('vents lift you up to somewhere you can stand', () => {
  for (const [n, { pos, top }] of vents.entries()) {
    let best = -Infinity
    for (const push of [1, 0.25]) for (let yaw = 0; yaw < 6.3; yaw += 0.4) {
      const m = stand(pos)
      let ticks = 0
      while (m.pos.y < top - 1.5 && ++ticks < 200) movePlayer(m, press(yaw), map)
      expect.soft(m.pos.y, `vent ${n} at ${at(pos)} is blocked`).toBeGreaterThan(top - 2)
      do movePlayer(m, press(yaw, 0, push), map); while (!m.grounded && ++ticks < 400)
      best = Math.max(best, m.pos.y - pos.y)
    }
    expect.soft(best, `vent ${n} leads nowhere`).toBeGreaterThan(4)
  }
})

test('spawns are out of sight of other sides, and cover is a second away', () => {
  const sees = (a: Vec3, b: Vec3) => canSee(map, eye(a), eye(b))
  for (const [n, a] of spawns.entries()) for (const [m, b] of spawns.entries())
    if (m > n && (a.team !== b.team || a.team === 0)) expect.soft(sees(a.pos, b.pos), `spawn ${n} at ${at(a.pos)} sees ${m} at ${at(b.pos)}`).toBe(false)
  // Wherever a shooter stands on the paths, a fresh player is hidden or can be within a second.
  const nests = [...walk.explore(flags[0]).all.values()].filter((_, n) => n % 97 === 0).map(n => n.pos)
  for (const [n, s] of spawns.entries()) {
    const spots = [...walk.explore(s.pos, false, PLAYER.sprint).all.values()].filter(q => q.cost < PLAYER.sprint).map(q => q.pos)
    const seen = nests.filter(k => { const d = flat(k, s.pos); return d > 12 && d < 120 && sees(k, s.pos) })
    const caught = seen.filter(k => !spots.some(q => !sees(k, q)))
    expect.soft(caught.map(at), `spawn ${n} at ${at(s.pos)}`).toEqual([])
    expect.soft(seen.length / nests.length, `spawn ${n} at ${at(s.pos)} is on show`).toBeLessThan(0.1)
  }
}, 120000)

test('nobody spawns inside a goal, and flag runs are fair', () => {
  for (const s of spawns) for (const g of [...hills, ...flags.map(pos => ({ pos, radius: 5 }))]) expect.soft(flat(s.pos, g.pos), at(s.pos)).toBeGreaterThan(g.radius)
  const mean = (team: number, flag: Vec3) => { const back = walk.explore(flag, true), list = spawns.filter(s => s.team === team); return list.reduce((n, s) => n + length(back.reach(s.pos)!), 0) / list.length }
  expect(Math.abs(mean(1, flags[1]) / mean(2, flags[0]) - 1)).toBeLessThan(0.05)
  expect(Math.abs(mean(1, flags[0]) - mean(2, flags[1]))).toBeLessThan(6)
}, 180_000)

test('main routes always have cover near, and buggies fit on the ring roads', () => {
  const lines: [string, Vec3[], boolean][] = []
  const arc = (r: number, from: number, to: number) => Array.from({ length: Math.ceil(Math.abs(to - from) * r * Math.PI / 180) }, (_, n) => { const [x, z] = polar(from + n / (r * Math.PI / 180) * Math.sign(to - from), r); return { x, y: under(x, heightAt(x, z) + 14 > 17 && r === 97 ? 18.5 : heightAt(x, z) + 0.3, z), z } })
  lines.push(['beach road', arc(119, 0, 360), true], ['terrace road', arc(97, 0, 360), true])
  for (const p of RAMPS) for (const half of [0, 180]) lines.push([`ramp from ${p.from + half}`, arc(p.r, p.from + half, p.to + half), p.r > 100])
  for (const [name, points, drive] of lines) {
    let bare = 0
    for (const s of points) {
      const near = walk.boxesAt(s.x, s.z).length ? boxes.filter(b => gap(b, s) < 8) : boxes.filter(b => gap(b, s) < 8), tall = near.filter(b => b.min.y < s.y + BUGGY.height && b.max.y > s.y + 0.9)
      if (drive) expect.soft(tall.filter(b => gap(b, s) < 1.9).length, `${name} is blocked at ${at(s)}`).toBe(0)
      bare = tall.length ? 0 : bare + 1
      expect.soft(bare, `${name} is bare at ${at(s)}`).not.toBe(13)
    }
  }
})
