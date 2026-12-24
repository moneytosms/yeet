import { ISLAND } from '../src/shared/map.ts'
import { performance } from 'node:perf_hooks'
import { expect, test } from 'vitest'
import { createBot, soloDifficulties, type Difficulty } from '../src/shared/bots.ts'
import { navFor, Nav } from '../src/shared/bots/nav.ts'
import { MATCH_SECONDS, TICK_RATE } from '../src/shared/constants.ts'
import { propBoxes } from '../src/shared/props.ts'
import { addPlayer, createWorld, step, type World } from '../src/shared/sim.ts'
import type { Input, MapDef, ModeId, Prop, PropId } from '../src/shared/types.ts'

const prop = (model: PropId, x: number, z: number, rot: Prop['rot'] = 0): Prop => ({ model, pos: { x, y: 0, z }, rot })
const at = (x: number, z: number) => ({ x, y: 0, z })

/** An island with houses, cover, a pond in the middle of the east side, a hill and sea all round. */
function arena(radius = 55): MapDef {
  const props = [
    prop('house_a', -12, -8), prop('house_a', 14, 16, 2), prop('warehouse', -18, 18, 1), prop('house_b', 6, -20),
    prop('tower', -28, -20), prop('wall', 0, 0), prop('wall', 8, 6, 1), prop('wall', -8, 6, 1),
    prop('crate', 3, 10), prop('crate', 4.4, 10), prop('container', 18, -6), prop('sandbags', -4, -14),
    prop('fence', 0, 24), prop('fence', 4, 24), prop('fence', -4, 24), prop('rock_a', -30, 4), prop('rock_b', 12, -10),
    prop('palm', 24, 8), prop('pine', -6, 30), prop('ramp', 30, -18),
  ]
  return {
    id: 'island', look: ISLAND.look, places: [], ziplines: [], pads: [], vents: [], lava: [], radius, waterY: -1, props, boxes: props.flatMap(propBoxes),
    heightAt: (x, z) => {
      const out = Math.hypot(x, z) - (radius - 6)
      if (out > 0) return -out * 0.5
      const pond = Math.hypot(x - 30, z - 8)
      if (pond < 8) return -(8 - pond) * 0.4
      return Math.max(0, 3 - Math.hypot(x + 2, z + 34) * 0.3)
    },
    spawns: [at(-35, -10), at(-20, 30), at(10, 35), at(35, -5), at(20, -30), at(-5, -40), at(-38, 15), at(2, 14)]
      .map((pos, n) => ({ pos, yaw: n, team: 0 as const })),
    vehicleSpawns: [{ pos: at(-22, -34), yaw: 0 }, { pos: at(28, 28), yaw: 2 }],
    pickups: [
      { kind: 'health', pos: at(-12, -8) }, { kind: 'health', pos: at(20, 26) }, { kind: 'shotgun', pos: at(14, 16) },
      { kind: 'sniper', pos: at(-2, -34) }, { kind: 'rocket', pos: at(-18, 18) },
    ],
    hills: [{ pos: at(0, 8), radius: 6 }], flags: [at(-36, 0), at(36, -10)],
  }
}

const MAP = arena()

interface Result {
  w: World
  kills: number
  killsBy: number[]
  shots: number
  landed: number
  /** Longest any living bot stayed within a metre or so of one spot, seconds. */
  stuck: number
  perTick: number
  drove: boolean
  log: string
}

function play(seed: number, seconds: number, difficulties: Difficulty[], mode: ModeId = 'ffa', map = MAP): Result {
  const w = createWorld({ mode, seed, map })
  const bots = difficulties.map((d, n) => ({ id: addPlayer(w, { name: `B${n}`, bot: true }), bot: createBot(seed * 100 + n, d) }))
  const still = new Map<number, { x: number; z: number; tick: number }>()
  const r: Result = { w, kills: 0, killsBy: difficulties.map(() => 0), shots: 0, landed: 0, stuck: 0, perTick: 0, drove: false, log: '' }
  let spent = 0
  const ticks = seconds * TICK_RATE
  for (let n = 0; n < ticks; n++) {
    const t0 = performance.now()
    const inputs = new Map<number, Input>(bots.map(b => [b.id, b.bot.think(w, b.id)]))
    spent += performance.now() - t0
    const events = step(w, inputs)
    let shooter = 0
    for (const e of events) {
      // Rockets hit later, so accuracy counts guns only.
      if (e.t === 'shot') { shooter = e.weapon === 'rocket' ? 0 : e.by; if (shooter) r.shots++ }
      else if (e.t === 'hit' && e.by === shooter) { r.landed++; shooter = 0 }
      else if (e.t === 'kill' && e.by !== null && e.by !== e.to) {
        r.kills++
        r.killsBy[bots.findIndex(b => b.id === e.by)]++
      }
    }
    for (const p of w.players) {
      if (p.vehicle !== null) r.drove = true
      const s = still.get(p.id)
      if (!p.alive || !s || Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > 1) still.set(p.id, { x: p.pos.x, z: p.pos.z, tick: w.tick })
      else r.stuck = Math.max(r.stuck, (w.tick - s.tick) / TICK_RATE)
    }
  }
  r.perTick = spent / ticks
  r.log = JSON.stringify(w.players)
  return r
}

const eight = (d: Difficulty): Difficulty[] => Array(8).fill(d)

test('full matches: kills happen, nobody stays stuck, accuracy is human, ticks are cheap', () => {
  const all = [1, 2, 3].map(seed => play(seed, 360, eight('normal')))
  for (const r of all) {
    const accuracy = r.landed / r.shots
    console.log(`kills ${r.kills} accuracy ${(accuracy * 100).toFixed(1)}% longest still ${r.stuck.toFixed(1)}s ${r.perTick.toFixed(3)}ms/tick drove ${r.drove}`)
    expect(r.kills).toBeGreaterThan(30)
    expect(r.stuck).toBeLessThan(4)
    expect(accuracy).toBeGreaterThan(0.1)
    expect(accuracy).toBeLessThan(0.45)
    expect(r.perTick).toBeLessThan(1)
  }
  expect(all.some(r => r.drove)).toBe(true)
}, 120_000)

test('easy and hard bots also stay within the accuracy band', () => {
  for (const d of ['easy', 'hard'] as const) {
    const r = play(5, 180, eight(d))
    console.log(`${d}: kills ${r.kills} accuracy ${((r.landed / r.shots) * 100).toFixed(1)}% longest still ${r.stuck.toFixed(1)}s`)
    expect(r.landed / r.shots).toBeGreaterThan(0.1)
    expect(r.landed / r.shots).toBeLessThan(0.45)
    expect(r.stuck).toBeLessThan(4)
  }
}, 60_000)

test('hard bots beat easy bots over many matches', () => {
  let easy = 0, hard = 0, wins = 0
  for (let seed = 1; seed <= 12; seed++) {
    // Join order swaps so neither side gets the better spawns.
    const mix: Difficulty[] = seed % 2 ? ['easy', 'hard', 'easy', 'hard'] : ['hard', 'easy', 'hard', 'easy']
    const r = play(seed, 90, mix)
    const sum = (d: Difficulty) => r.killsBy.reduce((n, k, i) => n + (mix[i] === d ? k : 0), 0)
    easy += sum('easy'); hard += sum('hard')
    if (sum('hard') > sum('easy')) wins++
  }
  console.log(`hard ${hard} : easy ${easy}, hard ahead in ${wins}/12`)
  expect(hard).toBeGreaterThan(easy * 1.3)
  expect(wins).toBeGreaterThanOrEqual(9)
}, 90_000)

test('the same seed plays the same match', () => {
  const a = play(9, 60, eight('normal'))
  expect(play(9, 60, eight('normal')).log).toBe(a.log)
  expect(play(10, 60, eight('normal')).log).not.toBe(a.log)
}, 60_000)

/** A team island: flags at either end, three hills, and ramps up onto containers. */
function teamArena(k = 1): MapDef {
  const props = [
    prop('house_a', -12, -8), prop('house_a', 14, 16, 2), prop('warehouse', -18, 18, 1), prop('house_b', 6, -20), prop('tower', -28, -20),
    prop('wall', 0, 0), prop('wall', 8, 6, 1), prop('wall', -8, 6, 1), prop('crate', 3, 10), prop('container', 18, -6), prop('fence', 0, 24),
    prop('rock_a', -30, 4), prop('ramp', 30, -18), prop('ramp', -36, -12), prop('container', -36, -18), prop('ramp', 36, 2), prop('container', 36, -4),
  ]
  return {
    id: 'island', look: ISLAND.look, places: [], ziplines: [], pads: [], vents: [], lava: [],
    radius: 55 * k, waterY: -1, props, boxes: props.flatMap(propBoxes),
    heightAt: (x, z) => {
      const out = Math.hypot(x, z) - (55 * k - 6), pond = Math.hypot(x - 24, z - 30)
      return out > 0 ? -out * 0.5 : pond < 6 ? -(6 - pond) * 0.4 : 0
    },
    spawns: [at(-42, -6), at(-40, 8), at(-42, 16), at(-34, -28), at(42, -16), at(40, 4), at(40, 14), at(30, -30)]
      .map((pos, n) => ({ pos, yaw: n < 4 ? -1.57 : 1.57, team: (n < 4 ? 1 : 2) as 1 | 2 })),
    vehicleSpawns: [{ pos: at(-34 * k, 6), yaw: -1.57 }, { pos: at(34 * k, -12), yaw: 1.57 }],
    pickups: [
      { kind: 'health', pos: at(-12, -8) }, { kind: 'health', pos: at(20, 26) }, { kind: 'shotgun', pos: at(14, 16) },
      { kind: 'sniper', pos: at(-2, -34) }, { kind: 'rocket', pos: at(-18, 18) },
    ],
    hills: [{ pos: at(0, 10), radius: 6 }, { pos: at(-18, -2), radius: 6 }, { pos: at(20, -16), radius: 6 }],
    flags: [at(-36 * k, 0), at(36 * k, -10)],
  }
}

/** One match under the real mode rules, counting how bots behave in it. `immortal` keeps everyone alive. */
function match(mode: ModeId, seed: number, map: MapDef, immortal = false) {
  const w = createWorld({ mode, seed, map })
  const bots = eight('normal').map((d, n) => ({ id: addPlayer(w, { name: `B${n}`, bot: true }), bot: createBot(seed * 100 + n, d) }))
  const still = new Map<number, { x: number; z: number; tick: number }>()
  const r = { w, stuck: 0, alive: 0, high: 0, drive: 0, ride: 0, inside: 0, guarded: 0, samples: 0, zoneKills: 0 }
  for (let n = 0; n < MATCH_SECONDS * TICK_RATE && w.phase === 'playing'; n++) {
    if (immortal) for (const p of w.players) p.hp = 100
    for (const e of step(w, new Map(bots.map(b => [b.id, b.bot.think(w, b.id)])))) if (e.t === 'kill' && e.weapon === 'zone') r.zoneKills++
    for (const p of w.players) {
      const s = still.get(p.id)
      if (!p.alive || !s || Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > 1) still.set(p.id, { x: p.pos.x, z: p.pos.z, tick: w.tick })
      else r.stuck = Math.max(r.stuck, (w.tick - s.tick) / TICK_RATE)
      if (!p.alive) continue
      r.alive++
      if (p.vehicle !== null) p.seat ? r.ride++ : r.drive++
      else if (p.pos.y > 1.8) r.high++
      const zone = w.objective.zone
      if (zone && Math.hypot(p.pos.x - zone.x, p.pos.z - zone.z) <= zone.radius) r.inside++
    }
    if (mode === 'ctf' && n % TICK_RATE === 0) for (const t of [1, 2]) {
      r.samples++
      if (w.players.some(p => p.alive && p.team === t && Math.hypot(p.pos.x - map.flags[t - 1].x, p.pos.z - map.flags[t - 1].z) < 16)) r.guarded++
    }
  }
  return r
}

const seeds = [1, 2, 3, 4, 5, 6]
const percent = (n: number, of: number) => Math.round((100 * n) / of)

test('both teams take and score the hill', () => {
  const all = seeds.map(s => match('koth', s, teamArena()))
  console.log('koth', all.map(r => r.w.teamScores.slice(1).join(':')).join(' '), 'longest still', Math.max(...all.map(r => r.stuck)).toFixed(1))
  expect(all.filter(r => r.w.teamScores[1] > 30 && r.w.teamScores[2] > 30).length).toBeGreaterThanOrEqual(5)
  for (const r of all) expect(r.stuck).toBeLessThan(4)
}, 120_000)

test('flags get captured while someone stays home, on a small and a large map', () => {
  for (const k of [1, 1.7]) {
    const map = teamArena(k), all = seeds.map(s => match('ctf', s, map))
    const sum = (f: (r: (typeof all)[number]) => number) => all.reduce((n, r) => n + f(r), 0)
    const alive = sum(r => r.alive)
    console.log(`ctf x${k}`, all.map(r => r.w.teamScores.slice(1).join(':')).join(' '), `guarded ${percent(sum(r => r.guarded), sum(r => r.samples))}%`,
      `raised ${percent(sum(r => r.high), alive)}% driving ${percent(sum(r => r.drive), alive)}% riding ${percent(sum(r => r.ride), alive)}%`,
      'longest still', Math.max(...all.map(r => r.stuck)).toFixed(1))
    expect(all.filter(r => r.w.teamScores[1] + r.w.teamScores[2] > 0).length).toBeGreaterThanOrEqual(4)
    expect(sum(r => r.guarded / r.samples) / all.length).toBeGreaterThan(0.5)
    for (const r of all) {
      expect(r.guarded / r.samples).toBeGreaterThan(0.35)
      expect(r.stuck).toBeLessThan(4.5)
    }
    // Long trips to the far flag are what buggies are for.
    if (k > 1) {
      expect(sum(r => r.drive) / alive).toBeGreaterThan(0.02)
      expect(sum(r => r.ride)).toBeGreaterThan(0)
    }
  }
}, 180_000)

test('bots move with the closing zone', () => {
  const all = [1, 2, 3].map(s => match('zone', s, teamArena(), true))
  console.log('zone inside', all.map(r => `${percent(r.inside, r.alive)}%`).join(' '), 'longest still', Math.max(...all.map(r => r.stuck)).toFixed(1))
  for (const r of all) {
    expect(r.inside / r.alive).toBeGreaterThan(0.95)
    expect(r.stuck).toBeLessThan(4)
  }
  // And a normal match, one life each, ends by fighting rather than by the circle.
  const fought = seeds.map(s => match('zone', s, teamArena()))
  for (const r of fought) expect(r.w.winner).not.toBe(null)
  expect(fought.reduce((n, r) => n + r.zoneKills, 0)).toBeLessThan(6)
}, 120_000)

test('raised places are part of the grid, above and below', () => {
  const nav = navFor(teamArena())
  // A ramp leads up onto the container beyond it.
  expect(nav.reachable(nav.nodeAt(-36, -18, 3))).toBe(true)
  expect(nav.floor[nav.nodeAt(-36, -18, 3)]).toBeCloseTo(2.6)
  // A deck on posts with a ramp up to it: one cell, two floors.
  const map = teamArena()
  const deck = { min: { x: -4, y: 2.2, z: -44 }, max: { x: 4, y: 2.5, z: -36 } }
  const two = new Nav({ ...map, boxes: [...propBoxes(prop('ramp', 0, -33)), deck] })
  const below = two.nodeAt(0, -40, 0), above = two.nodeAt(0, -40, 2.5)
  expect([two.floor[below], two.floor[above]]).toEqual([0, 2.5])
  expect([two.reachable(below), two.reachable(above)]).toEqual([true, true])
  expect(two.perches).toContain(above)
})

test('a solo player meets a mix of seven bots', () => {
  const mix = soloDifficulties()
  expect(mix).toHaveLength(7)
  expect(mix.filter(d => d === 'easy').length).toBeGreaterThan(mix.filter(d => d === 'hard').length)
})

test('the grid for a full-size island builds quickly and once', () => {
  const big = arena(90)
  const t0 = performance.now()
  const nav = navFor(big)
  const ms = performance.now() - t0
  console.log(`grid build ${ms.toFixed(0)}ms, ${nav.cells.length} cells`)
  expect(ms).toBeLessThan(150)
  expect(navFor(big)).toBe(nav)
  expect(new Nav(MAP).reachable(nav.nodeAt(0, 200, 0))).toBe(false)
})
