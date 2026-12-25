import { expect, test, vi } from 'vitest'
import { BUGGY, HOOK, PLAYER } from '../src/shared/constants.ts'
import { createNav, explore } from '../src/shared/map/nav.ts'
import { getMap } from '../src/shared/maps.ts'
import { STREETS } from '../src/shared/maps/city/terrain.ts'
import { blocked, movePlayer, type Mover } from '../src/shared/movement.ts'
import { propBoxes, PROPS } from '../src/shared/props.ts'
import { canSee, driveBuggy } from '../src/shared/sim.ts'
import { Button, type Box, type Vec3, type Vehicle } from '../src/shared/types.ts'
import { input } from './helpers.ts'

const CITY = getMap('city'), { heightAt, waterY, props, boxes, spawns, pickups, hills, flags, vehicleSpawns, places, pads, vents, ziplines } = CITY
const nav = createNav(CITY), market: Vec3 = { x: 0, y: 4, z: 2 }
const at = (p: Vec3) => [p.x, p.y, p.z].map(n => n.toFixed(1)).join(', ')
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z)
const eye = (p: Vec3) => ({ x: p.x, y: p.y + PLAYER.eye, z: p.z })
const gap = (b: Box, p: { x: number; z: number }) => Math.hypot(Math.max(b.min.x - p.x, 0, p.x - b.max.x), Math.max(b.min.z - p.z, 0, p.z - b.max.z))
const mover = (pos: Vec3): Mover => ({ pos: { ...pos }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false })
const out = explore(nav, market)
/** Can walk back to the market. The way out serves as the way back unless it drops further than a jump; only then is it searched. */
const home = (p: Vec3) => {
  const way = out.reach(p)
  return (way !== null && way.every((q, n) => !n || Math.abs(q.y - way[n - 1].y) <= 1.42)) || explore(nav, p).reach(market) !== null
}

test('stays inside its budgets', () => {
  expect(props.length).toBeLessThanOrEqual(1900)
  expect(boxes.length).toBeLessThanOrEqual(10000)
  expect(boxes).toEqual(props.flatMap(propBoxes))
  expect(CITY.radius).toBeGreaterThanOrEqual(150)
  expect(CITY.radius).toBeLessThanOrEqual(180)
  expect(Math.max(...boxes.map(b => b.max.y))).toBeGreaterThanOrEqual(35)
  const within = (n: number, a: number, b: number) => { expect(n).toBeGreaterThanOrEqual(a); expect(n).toBeLessThanOrEqual(b) }
  within(ziplines.length, 6, 10); within(pads.length, 8, 14); within(vents.length, 4, 8); within(vehicleSpawns.length, 4, 6); within(pickups.length, 20, 28)
  expect(hills.length).toBeGreaterThanOrEqual(5)
  expect(places.length).toBeGreaterThanOrEqual(8)
  expect(spawns.length).toBeGreaterThanOrEqual(20)
  expect([1, 2].map(t => spawns.filter(s => s.team === t).length)).toEqual([8, 8])
})

test('builds in well under 1.5 s', async () => {
  vi.resetModules()
  await import('../src/shared/props.ts')
  const from = performance.now()
  ;(await import('../src/shared/maps/city.ts')).build()
  expect(performance.now() - from).toBeLessThan(1500)
})

test('no prop floats or is buried', () => {
  const near = (a: Box, b: Box, t: number) => a.min.x < b.max.x + t && a.max.x > b.min.x - t && a.min.y < b.max.y + t && a.max.y > b.min.y - t && a.min.z < b.max.z + t && a.max.z > b.min.z - t
  const owned = props.map(propBoxes)
  props.forEach((p, n) => {
    const own = owned[n], label = `${p.model} at ${at(p.pos)}`
    if (p.model === 'boat' || p.model === 'dock') return expect.soft(Math.abs(p.pos.y - waterY), label).toBeLessThan(0.7)
    const [w, , d] = PROPS[p.model].size, [i, j] = p.rot % 2 ? [d / 2, w / 2] : [w / 2, d / 2]
    const grounded = [-i, 0, i].some(x => [-j, 0, j].some(z => p.pos.y - heightAt(p.pos.x + x, p.pos.z + z) < 0.12))
      || boxes.some(b => Math.abs(b.max.y - p.pos.y) < 0.12 && gap(b, p.pos) < Math.min(i, j))
    expect.soft(grounded || owned.some((o, k) => k !== n && o.some(b => own.some(a => near(a, b, 0.12)))), `${label} floats`).toBe(true)
    const top = Math.max(p.pos.y + 0.8, ...own.map(b => b.max.y)), land = heightAt(p.pos.x, p.pos.z)
    if (p.pos.y > 3.6) expect.soft((top - land) / (top - p.pos.y), `${label} is buried`).toBeGreaterThan(0.4)
  })
})

test('spawns, pickups, goals and buggies are dry and clear of solids', () => {
  for (const p of [...spawns.map(s => s.pos), ...pickups.map(p => p.pos), ...hills.map(h => h.pos), ...flags]) {
    expect(p.y, at(p)).toBeGreaterThan(waterY)
    expect(blocked(CITY, p.x, p.y + 0.01, p.z), at(p)).toBe(false)
  }
  for (const { pos } of vehicleSpawns)
    expect(boxes.filter(b => b.max.y > pos.y + 0.1 && b.min.y < pos.y + BUGGY.height && gap(b, pos) < BUGGY.radius + 0.3), at(pos)).toEqual([])
})

test('nobody spawns in sight of another side or inside a goal', () => {
  for (const [n, a] of spawns.entries()) {
    for (const g of [...hills, ...flags.map(pos => ({ pos, radius: 5 }))]) expect.soft(Math.abs(a.pos.y - g.pos.y) < 3 && flat(a.pos, g.pos) < g.radius, `${at(a.pos)} in goal`).toBe(false)
    for (const b of spawns.slice(n + 1)) if (a.team !== b.team || a.team === 0) expect.soft(canSee(CITY, eye(a.pos), eye(b.pos)), `${at(a.pos)} sees ${at(b.pos)}`).toBe(false)
  }
})

// Out from the market and back to it, for each: so any one can be walked to from any other.
test('every spawn, pickup, hill, flag, buggy and place can be walked to and back', () => {
  const goals = [...spawns, ...pickups, ...hills, ...vehicleSpawns, ...places].map(s => s.pos).concat(flags).filter(p => !blocked(CITY, p.x, p.y + 0.01, p.z))
  for (const g of goals) expect.soft(out.reach(g), `to ${at(g)}`).not.toBeNull()
  for (const g of goals) expect.soft(home(g), `from ${at(g)}`).toBe(true)
}, 180_000)

test('a flag run is equally long for both teams', () => {
  const length = (from: Vec3, to: Vec3) => explore(nav, from).reach(to)!.reduce((sum, p, n, all) => n ? sum + flat(p, all[n - 1]) : 0, 0)
  expect(Math.abs(length(flags[0], flags[1]) / length(flags[1], flags[0]) - 1)).toBeLessThan(0.05)
  for (const n of [0, 1]) {
    const mean = (team: number, flag: Vec3) => { const s = spawns.filter(s => s.team === team); return s.reduce((n, p) => n + flat(p.pos, flag), 0) / s.length }
    expect(Math.abs(mean(1, flags[n]) / mean(2, flags[1 - n]) - 1)).toBeLessThan(0.05)
  }
}, 180_000)

test('pads throw you clear and onto safe ground', () => {
  for (const pad of pads) {
    const m = mover(pad.pos)
    expect.soft(blocked(CITY, pad.pos.x, pad.pos.y + 0.01, pad.pos.z), at(pad.pos)).toBe(false)
    let t = 0
    do movePlayer(m, input({ seq: 1 }), CITY); while ((++t < 10 || !m.grounded) && t < 200)
    expect.soft(m.grounded && m.pos.y > waterY && home(m.pos), `${at(pad.pos)} lands at ${at(m.pos)}`).toBe(true)
  }
}, 180_000)

test('ziplines carry you from end to end, both ways', () => {
  for (const { a, b } of ziplines) for (const [from, to] of [[a, b], [b, a]]) {
    const m = mover({ ...from, y: from.y - 2.15 }), yaw = Math.atan2(from.x - to.x, from.z - to.z)
    let rode = false
    for (let t = 0; t < 400 && !(rode && m.zip == null && m.grounded); t++) { movePlayer(m, input({ seq: 1, yaw, buttons: t === 1 ? Button.Use : 0 }), CITY); rode ||= m.zip != null }
    expect.soft(flat(m.pos, to), `${at(from)} ends at ${at(m.pos)}`).toBeLessThan(4)
    expect.soft(home(m.pos), at(m.pos)).toBe(true)
  }
}, 180_000)

test('vents lift you to the top, with somewhere to go', () => {
  for (const vent of vents) {
    const m = mover(vent.pos)
    let top = 0
    for (let t = 0; t < 240; t++) { movePlayer(m, input({ seq: 1 }), CITY); top = Math.max(top, m.pos.y) }
    expect.soft(top, at(vent.pos)).toBeGreaterThan(vent.top - 1.5)
    const ends = Array.from({ length: 16 }, (_, k) =>  {
      const q = structuredClone(m)
      for (let t = 0; t < 150 && (t < 15 || !q.grounded); t++) movePlayer(q, input({ seq: 1, yaw: k * Math.PI / 8, moveZ: 1, buttons: Button.Sprint }), CITY)
      return q.pos
    })
    expect.soft(ends.filter(p => p.y > vent.pos.y + 6 && home(p)).length, `${at(vent.pos)}: ${ends.map(at).join(' / ')}`).toBeGreaterThan(0)
  }
}, 180_000)

test('streets are open to buggies and never far from cover', () => {
  // The square of streets round the middle blocks: a full lap without leaving the ground.
  const lap: Vec3[] = []
  for (let n = -66; n < 66; n++) for (const [x, z] of [[n, -66], [66, n], [-n, 66], [-66, -n]]) lap.push({ x, y: heightAt(x, z), z })
  for (const s of lap) expect.soft(boxes.filter(b => b.min.y < s.y + BUGGY.height && b.max.y > s.y + 0.3 && gap(b, s) < BUGGY.radius + 0.2), `lap at ${at(s)}`).toEqual([])
  for (const line of STREETS) for (const east of [true, false]) {
    let bare = 0
    for (let n = -86; n <= 86; n++) {
      const [x, z] = east ? [n, line] : [line, n], y = heightAt(x, z)
      bare = boxes.some(b => b.min.y < y + 1 && b.max.y > y + 0.9 && gap(b, { x, z }) < 6.5) ? 0 : bare + 1
      expect.soft(bare, `street ${line} is bare at ${x}, ${z}`).toBeLessThan(12)
    }
  }
})

test('buggies can lap the streets, take the underpass, climb the car park and jump off it', () => {
  const drive = (x: number, y: number, z: number, yaw: number, route: [number, number][], limit = 99) => {
    const v: Vehicle = { id: 1, pos: { x, y, z }, yaw, vel: { x: 0, y: 0, z: 0 }, hp: 250, alive: true, seats: [1, null] }
    let k = 0
    for (let t = 0; t < 3000 && k < route.length; t++) {
      const to = { x: route[k][0], y: 0, z: route[k][1] }, want = Math.atan2(v.pos.x - to.x, v.pos.z - to.z), off = Math.atan2(Math.sin(want - v.yaw), Math.cos(want - v.yaw))
      driveBuggy(v, input({ seq: 1, moveX: Math.max(-1, Math.min(1, -off * 3)), moveZ: Math.hypot(v.vel.x, v.vel.z) > (Math.abs(off) > 0.6 ? Math.min(8, limit) : limit) ? 0.2 : 1, yaw: want }), CITY)
      if (flat(v.pos, to) < 4) k++
    }
    expect.soft(k, `stopped at ${at(v.pos)}`).toBe(route.length)
    return v.pos.y
  }
  drive(-66, 4, -5, Math.PI, [[-66, 60], [-60, 66], [60, 66], [66, 60], [66, -60], [60, -66], [-60, -66], [-66, -60], [-66, -44]])
  drive(60, 4, 22, Math.PI / 2, [[47, 26], [38, 26], [20, 22], [0, 22], [-20, 22], [-38, 26], [-47, 26], [-60, 22]])
  const floor: [number, number][] = [[-48, 56.8], [-39, 56.8], [-35, 50], [-38, 41], [-48, 41], [-52, 49], [-56, 55], [-55, 57]]
  expect(drive(-56, 4, 56.8, -Math.PI / 2, [...floor, ...floor, ...floor].slice(0, -1), 6)).toBeGreaterThan(15)
  // Off the roof, over the street, onto Karaoke Hall.
  expect(drive(-50, 16, 40, -Math.PI / 2, [[-40, 40], [-31, 40], [-14, 41], [-8, 42]])).toBeGreaterThan(11.9)
})

test('high roofs have another ledge within reach of the hook', () => {
  for (const [x, y, z] of [[-9, 32, -53], [0, 40, -78], [-44, 16, -44], [44, 16, -44], [-44, 16, 44], [53, 20, 53], [-53, 24, -97], [53, 24, -97]]) {
    const near = boxes.filter(b => b.max.y > y - 14 && gap(b, { x, z }) > 10 && gap(b, { x, z }) < HOOK.range - 8)
    expect.soft(near.length, `${x}, ${y}, ${z}`).toBeGreaterThan(2)
  }
})
