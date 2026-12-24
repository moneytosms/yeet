import { expect, test } from 'vitest'
import { MATCH_SECONDS, MODES, RESULTS_SECONDS, TICK_RATE } from '../src/shared/constants.ts'
import { addPlayer, createWorld, removePlayer, setMode, snapshot, step } from '../src/shared/sim.ts'
import { Button, type Input } from '../src/shared/types.ts'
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
  expect(w).toMatchObject({ phase: 'results', winner: { team: 1 }, teamScores: [0, 50, 0] })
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
function brawl(seed: number, ticks: number) {
  const { w } = setup(8, 'ffa', seed)
  const guns = ['rifle', 'shotgun', 'sniper', 'rocket'] as const
  let slowest = 0, total = 0, shots = 0, kills = 0
  for (let n = 0; n < ticks; n++) {
    const inputs = new Map<number, Input>()
    w.players.forEach((p, k) => {
      if (n % 90 === 0 && p.alive) { p.weapon = guns[(k + n / 90) % 4]; p.ammo[p.weapon] = 5 }
      const foe = w.players[(k + 1) % 8]
      inputs.set(p.id, input({ seq: n, moveZ: 1, moveX: Math.sin(n / 20 + k), ...aimAt(p, foe), viewTick: w.tick - 5,
        buttons: (n % 8 < 5 ? Button.Fire : 0) | (n % 40 === k ? Button.Jump : 0) | (n % 70 === k ? Button.Use : 0) | Button.Sprint | (n % 50 > 40 ? Button.Slide : 0) }))
    })
    const from = performance.now()
    const ev = step(w, inputs)
    const ms = performance.now() - from
    total += ms; slowest = Math.max(slowest, ms)
    shots += only(ev, 'shot').length; kills += only(ev, 'kill').length
  }
  return { w, average: total / ticks, slowest, shots, kills }
}

test('same seed and inputs give the same world; another seed does not', () => {
  const run = (seed: number) => JSON.stringify(snapshot(brawl(seed, 1500).w))
  const first = run(7)
  expect(run(7)).toBe(first)
  expect(run(8)).not.toBe(first)
})

test('eight busy players step well under 3 ms on a map of 500 boxes', () => {
  const extra = Array.from({ length: 500 }, (_, n) => ({ min: { x: 40 + n % 20, y: 30, z: n / 20 }, max: { x: 41 + n % 20, y: 31, z: n / 20 + 1 } }))
  TEST_MAP.boxes.push(...extra)
  const { average, slowest, shots, kills } = brawl(1, 1800)
  TEST_MAP.boxes.length -= extra.length
  console.log(`step: average ${average.toFixed(3)} ms, slowest ${slowest.toFixed(2)} ms, ${shots} shots, ${kills} kills`)
  expect(shots).toBeGreaterThan(500)
  expect(kills).toBeGreaterThan(5)
  expect(average).toBeLessThan(3)
})
