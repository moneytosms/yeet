import { ISLAND } from '../src/shared/map.ts'
import { performance } from 'node:perf_hooks'
import { expect, test } from 'vitest'
import { createBot, type Difficulty } from '../src/shared/bots.ts'
import { navFor, Nav } from '../src/shared/bots/nav.ts'
import { TICK_RATE } from '../src/shared/constants.ts'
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

test('objective modes send bots where the objective is', () => {
  const w = createWorld({ mode: 'tdm', seed: 2, map: MAP })
  const bots = eight('normal').map((d, n) => ({ id: addPlayer(w, { name: `B${n}`, bot: true }), bot: createBot(n, d) }))
  // Team deathmatch never touches the objective, so it can be moved by hand here.
  const born = new Map<number, number>()
  const run = (seconds: number) => {
    let near = 0, total = 0
    for (let n = 0; n < seconds * TICK_RATE; n++) {
      for (const e of step(w, new Map(bots.map(b => [b.id, b.bot.think(w, b.id)])))) if (e.t === 'spawn') born.set(e.id, w.tick)
      if (n < 8 * TICK_RATE) continue
      // Give the newly spawned time to get there.
      for (const p of w.players) if (p.alive && w.tick - (born.get(p.id) ?? 0) > 6 * TICK_RATE) { total++; if (Math.hypot(p.pos.x - goal.x, p.pos.z - goal.z) < goal.within) near++ }
    }
    return near / total
  }
  let goal = { x: -25, z: -5, within: 9 }
  const without = run(40)
  w.objective = { hill: { pos: at(goal.x, goal.z), radius: 6, team: 0, contested: false } }
  const withHill = run(40)
  console.log(`near the hill ${(withHill * 100).toFixed(0)}% of the time, ${(without * 100).toFixed(0)}% without it`)
  expect(withHill).toBeGreaterThan(Math.max(0.25, without * 2.5))
  goal = { x: 15, z: 0, within: 20 }
  w.objective = { zone: { x: goal.x, z: goal.z, radius: 18 } }
  expect(run(40)).toBeGreaterThan(0.75)
}, 60_000)

test('in capture the flag most bots go for the enemy flag, and a carrier runs home', () => {
  let attackers = 0
  for (let seed = 1; seed <= 6; seed++) {
    const w = createWorld({ mode: 'ctf', seed, map: MAP })
    const bot = createBot(seed, 'normal'), id = addPlayer(w, { name: 'B', bot: true })
    const p = w.players[0]
    const flags = [0, 1].map(n => ({ pos: MAP.flags[n], carrier: null as number | null, home: true }))
    w.objective = { flags }
    const reaches = (to: { x: number; z: number }) => {
      for (let n = 0; n < 25 * TICK_RATE; n++) {
        step(w, new Map([[id, bot.think(w, id)]]))
        if (Math.hypot(p.pos.x - to.x, p.pos.z - to.z) < 3) return true
      }
      return false
    }
    if (!reaches(MAP.flags[2 - p.team])) continue
    attackers++
    flags[2 - p.team].carrier = id
    expect(reaches(MAP.flags[p.team - 1])).toBe(true)
  }
  expect(attackers).toBeGreaterThanOrEqual(3)
}, 60_000)

test('the grid for a full-size island builds quickly and once', () => {
  const big = arena(90)
  const t0 = performance.now()
  const nav = navFor(big)
  const ms = performance.now() - t0
  console.log(`grid build ${ms.toFixed(0)}ms, ${nav.cells.length} cells`)
  expect(ms).toBeLessThan(150)
  expect(navFor(big)).toBe(nav)
  expect(new Nav(MAP).reachable(nav.cell(0, 200))).toBe(false)
})
