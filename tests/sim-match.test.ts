import { expect, test } from 'vitest'
import { startChaos } from '../src/shared/chaos.ts'
import { CHAOS, CLASSES, MATCH_SECONDS, goalOf, MODES, RESULTS_SECONDS, TICK_RATE } from '../src/shared/constants.ts'
import { addPlayer, createWorld, removePlayer, setClass, setMode, snapshot, step, type World } from '../src/shared/sim.ts'
import { Button, type ChaosKind, type ClassId, type GameEvent, type Input, type MapDef } from '../src/shared/types.ts'
import { TEST_MAP, aimAt, input, only, put, run, setup } from './helpers.ts'

test('a match lasts six minutes, shows results, then starts again clean', () => {
  const { w, p: [a, b] } = setup(2)
  a.score = 3; a.kills = 3
  run(w, MATCH_SECONDS * TICK_RATE - 1)
  expect(w.phase).toBe('playing')
  expect(only(run(w, 1), 'phase')).toEqual([{ t: 'phase', phase: 'results' }])
  expect(w.winner).toEqual({ player: a.id })
  expect(w.timeLeft).toBeCloseTo(RESULTS_SECONDS)
  put(a, 0, 0, 10); put(b, 0, 0, 0)
  run(w, 10, [[a, { ...aimAt(a, b), buttons: Button.Fire }]])
  expect(b.hp).toBe(100)
  const ev = run(w, RESULTS_SECONDS * TICK_RATE - 10)
  expect(only(ev, 'phase')).toEqual([{ t: 'phase', phase: 'playing' }])
  expect(w).toMatchObject({ phase: 'playing', winner: null })
  expect([a.score, a.kills]).toEqual([0, 0])
  expect(w.timeLeft).toBeCloseTo(MATCH_SECONDS)
})

test('reaching the target ends the match; level scores draw', () => {
  const { w, p: [a, b] } = setup(2, 'tdm')
  w.teamScores[1] = MODES.tdm.target - 1
  put(a, 0, 0, 10); put(b, 0, 0, 0); b.hp = 1
  run(w, 1, [[a, { ...aimAt(a, b), buttons: Button.Fire | Button.Aim }]])
  expect(w).toMatchObject({ phase: 'results', winner: { team: 1 }, teamScores: [0, MODES.tdm.target, 0] })
  const draw = setup(2).w
  run(draw, MATCH_SECONDS * TICK_RATE)
  expect(draw.winner).toBe(null)
})

test('teams stay even through joins, bots, leavers and mode changes', () => {
  const w = createWorld({ mode: 'tdm', seed: 3, map: TEST_MAP })
  const size = (t: number) => w.players.filter(p => p.team === t).length
  for (let n = 0; n < 8; n++) { addPlayer(w, { name: `${n}`, bot: n > 3 }); expect(Math.abs(size(1) - size(2))).toBeLessThan(2) }
  expect(() => addPlayer(w, { name: 'nine', bot: false })).toThrow('full')
  for (const p of w.players.filter(p => p.team === 1).slice(0, 3)) removePlayer(w, p.id)
  setMode(w, 'tdm')
  expect(Math.abs(size(1) - size(2))).toBeLessThan(2)
  setMode(w, 'ffa')
  expect(size(0)).toBe(5)
  for (const mode of ['koth', 'ctf', 'zone'] as const) { setMode(w, mode); run(w, 30); expect(w).toMatchObject({ mode, phase: 'playing' }) }
})

/** Eight players running, turning, jumping, shooting, driving. */
function brawl(seed: number, ticks: number, map = TEST_MAP) {
  const w = createWorld({ mode: 'ffa', seed, map })
  for (let n = 0; n < 8; n++) setClass(w, addPlayer(w, { name: `P${n}`, bot: false }), (Object.keys(CLASSES) as ClassId[])[n % 6])
  const guns = ['rifle', 'shotgun', 'duck', 'rocket', 'burst', 'blower', 'sniper'] as const
  const times: number[] = []
  let shots = 0, kills = 0, gadgets = 0
  for (let n = 0; n < ticks; n++) {
    const inputs = new Map<number, Input>()
    w.players.forEach((p, k) => {
      if (n % 90 === 0 && p.alive) { p.weapon = guns[(k + n / 90) % 7]; p.ammo[p.weapon] = 5 }
      const foe = w.players[(k + 1) % 8]
      inputs.set(p.id, input({ seq: n, moveZ: 1, moveX: Math.sin(n / 20 + k), ...aimAt(p, foe), viewTick: w.tick - 5,
        buttons: (n % 8 < 5 ? Button.Fire : 0) | (n % 40 === k ? Button.Jump : 0) | (n % 70 === k ? Button.Use : 0) | (n % 60 === k ? Button.Ability : 0) | Button.Sprint | (n % 50 > 40 ? Button.Slide : 0) }))
    })
    const from = performance.now()
    const ev = step(w, inputs)
    times.push(performance.now() - from)
    gadgets = Math.max(gadgets, w.gadgets.length)
    shots += only(ev, 'shot').length; kills += only(ev, 'kill').length
  }
  times.sort((a, b) => a - b)
  return { w, average: times.reduce((a, b) => a + b) / ticks, p99: times[Math.floor(ticks * 0.99)], slowest: times[ticks - 1], shots, kills, gadgets }
}

test('same seed and inputs give the same world; another seed does not', () => {
  const run = (seed: number) => JSON.stringify(snapshot(brawl(seed, 1500).w))
  const first = run(7)
  expect(run(7)).toBe(first)
  expect(run(8)).not.toBe(first)
})

test('eight busy players step under 3 ms on a map of 3,000 boxes', () => {
  // A town of small blocks over the whole 180 m map, plus roofs above the fight.
  const extra = Array.from({ length: 3000 }, (_, n) => {
    const x = (n % 55 - 27) * 6 + 3, z = (Math.floor(n / 55) - 27) * 6 + 3, y = n % 3 ? 0 : 4
    return { min: { x, y, z }, max: { x: x + 1.5, y: y + 1 + n % 4, z: z + 1.5 } }
  })
  const map: MapDef = { ...TEST_MAP, radius: 180, boxes: [...TEST_MAP.boxes, ...extra] }
  const { average, p99, slowest, shots, kills, gadgets } = brawl(1, 3000, map)
  console.log(`step: average ${average.toFixed(3)} ms, 99% under ${p99.toFixed(2)} ms, slowest ${slowest.toFixed(2)} ms, ${shots} shots, ${kills} kills, ${gadgets} gadgets at once`)
  expect(shots).toBeGreaterThan(500)
  expect(kills).toBeGreaterThan(5)
  expect(gadgets).toBeGreaterThan(3)
  expect(average).toBeLessThan(3)
  expect(p99).toBeLessThan(3)
})

const chaos = (w: World, kind: ChaosKind) => { const ev: GameEvent[] = []; startChaos(w, ev, kind); return ev }

test('chaos comes on schedule, never twice the same, and leaves the end alone', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { w } = setup(2, 'ffa', seed)
    const starts: number[] = [], kinds: ChaosKind[] = []
    for (let match = 0; match < 3; match++) {
      const from = w.tick
      do {
        const ev = only(run(w, 1), 'chaos')
        if (ev.length) { starts.push((w.tick - from) / TICK_RATE); kinds.push(ev[0].kind); expect(w.chaos).toEqual({ kind: ev[0].kind, left: CHAOS.seconds }) }
        if (w.timeLeft < 15 || w.phase === 'results') expect(w.chaos).toBe(null)
      } while (w.phase === 'playing')
      run(w, RESULTS_SECONDS * TICK_RATE)
    }
    expect(starts).toEqual([60, 135, 210, 285, 60, 135, 210, 285, 60, 135, 210, 285])
    kinds.forEach((k, n) => expect(k).not.toBe(kinds[n - 1]))
  }
})

test('chaos lasts twenty seconds and counts down in the snapshot', () => {
  const { w } = setup(1)
  expect(chaos(w, 'moon')).toEqual([{ t: 'chaos', kind: 'moon' }])
  run(w, 5 * TICK_RATE)
  expect(snapshot(w).chaos!.left).toBeCloseTo(15)
  run(w, 15 * TICK_RATE - 1)
  expect(w.chaos).not.toBe(null)
  run(w, 1)
  expect(snapshot(w).chaos).toBe(null)
})

test('big heads: a shot well above a normal head is a head hit', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, 0, 0, 10); put(b, 0, 0, 0)
  const over = { ...aimAt(a, b, 2.3), buttons: Button.Fire | Button.Aim }
  expect(only(run(w, 1, [[a, over]]), 'hit')).toHaveLength(0)
  chaos(w, 'bigheads')
  run(w, 10)
  expect(only(run(w, 1, [[a, over]]), 'hit')).toMatchObject([{ head: true }])
})

test('bumper: every hit throws', () => {
  const { w, p: [a, b] } = setup(2)
  chaos(w, 'bumper')
  put(a, 0, 0, 14); put(b, 0, 0, 6)
  run(w, 1, [[a, { ...aimAt(a, b), buttons: Button.Fire | Button.Aim }]])
  expect(b.vel.z).toBeLessThan(-12)
  expect(b.vel.y).toBeGreaterThan(5)
  const v = w.vehicles[0]
  put(a, v.pos.x, 0, v.pos.z + 10)
  run(w, 10)
  run(w, 1, [[a, { pitch: -0.1, buttons: Button.Fire | Button.Aim }]])
  expect(v.vel.z).toBeLessThan(-12)
})

test('rockets: endless launchers for all, then everyone gets their guns back', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, -40, 0, -40); a.ammo = { rifle: 7, pistol: 3, shotgun: 2 }; a.weapon = 'shotgun'
  put(b, 60, 14, 0)
  chaos(w, 'rockets')
  expect(a).toMatchObject({ weapon: 'rocket', ammo: { rocket: 2 } })
  expect(a.ammo.rifle).toBeUndefined()
  const ev = run(w, 6 * TICK_RATE, [[a, { pitch: 0.6, buttons: Button.Fire }]])
  ev.push(...run(w, 1, [[a, {}]]))
  let shots = only(ev, 'shot').length
  for (let n = 0; n < 5; n++) { shots += only(run(w, 1, [[a, { pitch: 0.6, buttons: Button.Fire }]]), 'shot').length; run(w, 31, [[a, {}]]) }
  expect(shots).toBeGreaterThan(5)
  expect(only(ev, 'reload')).toHaveLength(0)
  // Someone who dies meanwhile comes back with a launcher, and keeps only their class guns after.
  b.alive = false
  run(w, 1)
  expect(b.weapon).toBe('rocket')
  run(w, 20 * TICK_RATE)
  expect(a).toMatchObject({ weapon: 'shotgun', ammo: { rifle: 7, pistol: 3, shotgun: 2 } })
  expect(a.ammo.rocket).toBeUndefined()
  expect(b).toMatchObject({ weapon: 'rifle', ammo: { rifle: 30, pistol: 12 } })
})

test('lava hurts fast and tosses you up, and running gets you out', () => {
  const map: MapDef = { ...TEST_MAP, boxes: [], lava: [{ pos: { x: -40, y: 0, z: 0 }, radius: 12 }] }
  const w = createWorld({ mode: 'ffa', seed: 1, map })
  for (const name of ['a', 'b']) addPlayer(w, { name, bot: false })
  const [a, b] = w.players
  put(a, -40, 0, 0); put(b, -40, 0, 0)
  let top = 0, dead = 0
  const ev: GameEvent[] = []
  for (let n = 1; n < 200 && !dead; n++) {
    ev.push(...run(w, 1, [[b, { moveX: 1 }]]))
    top = Math.max(top, a.pos.y)
    if (!a.alive) dead = n / TICK_RATE
  }
  console.log(`lava: tossed ${top.toFixed(1)} m up, dead after ${dead.toFixed(1)} s`)
  expect(only(ev, 'kill')).toEqual([{ t: 'kill', by: null, to: a.id, weapon: 'lava' }])
  expect(top).toBeGreaterThan(3)
  expect(dead).toBeLessThan(5)
  expect(b.alive).toBe(true)
  expect(b.pos.x).toBeGreaterThan(-28)
})
test('a short match halves score and time where a mode has a score', () => {
  expect(goalOf('tdm', 'short')).toEqual({ target: 15, seconds: 180 })
  expect(goalOf('ctf', 'short').target).toBe(2)
  expect(goalOf('infection', 'long')).toEqual({ target: 1, seconds: 180 })
})
