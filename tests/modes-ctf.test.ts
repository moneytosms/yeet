import { expect, test } from 'vitest'
import { MATCH_SECONDS, MODES, RESULTS_SECONDS, TICK_RATE } from '../src/shared/constants.ts'
import { damage } from '../src/shared/combat.ts'
import { getMap, READY } from '../src/shared/maps.ts'
import { addPlayer, createWorld, removePlayer, setMap, snapshot } from '../src/shared/sim.ts'
import { Button, type Player, type Team } from '../src/shared/types.ts'
import { put, run, only } from './helpers.ts'
import { flatMap, world } from './modes-helpers.ts'

const RETURN_TICKS = 15 * TICK_RATE
const TEAM1_FLAG = { x: -40, y: 0, z: 0 }
const TEAM2_FLAG = { x: 40, y: 0, z: 0 }
const ctfWorld = (teams: Team[]) => world('ctf', teams, { map: flatMap() })
const flags = (w: Parameters<typeof snapshot>[0]) => snapshot(w).objective.flags!
const texts = (ev: ReturnType<typeof run>) => only(ev, 'objective').map(e => e.text)

/** Team 2 player takes team 1's flag and stands still with it. */
function carry(p: Player) {
  put(p, TEAM1_FLAG.x, 0, TEAM1_FLAG.z)
}

test('touching the enemy flag takes it, and the flag follows its carrier', () => {
  const { w, p: [a, b] } = ctfWorld([2, 1])
  put(b, 20, 0, 20)
  run(w, 1)
  expect(flags(w)[0]).toMatchObject({ carrier: null, home: true })
  carry(a)
  expect(texts(run(w, 1))).toEqual(['Team 1 flag taken'])
  expect(flags(w)[0]).toMatchObject({ carrier: a.id, home: false })
  put(a, -30, 0, 5)
  run(w, 1)
  expect(flags(w)[0].pos).toEqual({ x: -30, y: 0, z: 5 })
})

test('a team can not take its own flag, and a flag can not be taken from a carrier', () => {
  const { w, p: [a, b, c] } = ctfWorld([1, 2, 2])
  put(a, TEAM1_FLAG.x, 0, TEAM1_FLAG.z)
  run(w, 5)
  expect(flags(w)[0]).toMatchObject({ carrier: null, home: true })
  carry(b)
  run(w, 1)
  put(c, TEAM1_FLAG.x, 0, TEAM1_FLAG.z)
  run(w, 1)
  expect(flags(w)[0].carrier).toBe(b.id)
})

test('a carrier who dies drops the flag where they fell', () => {
  const { w, p: [a] } = ctfWorld([2])
  carry(a)
  run(w, 1)
  put(a, -20, 0, 3)
  damage(w, [], a, null, 1000, 'fall')
  expect(texts(run(w, 1))).toEqual(['Team 1 flag dropped'])
  expect(flags(w)[0]).toMatchObject({ carrier: null, home: false, pos: { x: -20, y: 0, z: 3 } })
})

test('a teammate touching a dropped flag returns it home', () => {
  const { w, p: [a, b] } = ctfWorld([2, 1])
  carry(a)
  run(w, 1)
  damage(w, [], a, null, 1000, 'fall')
  run(w, 1)
  put(b, TEAM1_FLAG.x, 0, TEAM1_FLAG.z)
  expect(texts(run(w, 1))).toEqual(['Team 1 flag returned'])
  expect(flags(w)[0]).toMatchObject({ carrier: null, home: true, pos: TEAM1_FLAG })
})

test('an enemy touching a dropped flag picks it up', () => {
  const { w, p: [a, , c] } = ctfWorld([2, 1, 2])
  carry(a)
  run(w, 1)
  damage(w, [], a, null, 1000, 'fall')
  run(w, 1)
  put(c, TEAM1_FLAG.x, 0, TEAM1_FLAG.z)
  run(w, 1)
  expect(flags(w)[0]).toMatchObject({ carrier: c.id, home: false })
})

test('a dropped flag goes home by itself after 15 seconds', () => {
  const { w, p: [a] } = ctfWorld([2])
  carry(a)
  run(w, 1)
  damage(w, [], a, null, 1000, 'fall')
  run(w, 1)
  run(w, RETURN_TICKS - 1)
  expect(flags(w)[0]).toMatchObject({ carrier: null, home: false })
  expect(texts(run(w, 1))).toEqual(['Team 1 flag returned'])
  expect(flags(w)[0]).toMatchObject({ carrier: null, home: true, pos: TEAM1_FLAG })
})

test('a carrier who leaves drops the flag where they were', () => {
  const { w, p: [a] } = ctfWorld([2])
  carry(a)
  run(w, 1)
  put(a, -30, 0, 0)
  run(w, 1)
  removePlayer(w, a.id)
  expect(texts(run(w, 1))).toEqual(['Team 1 flag dropped'])
  expect(flags(w)[0]).toMatchObject({ carrier: null, home: false, pos: { x: -30, y: 0, z: 0 } })
})

test('bringing the flag to your home flag scores, and sends the flag back', () => {
  const { w, p: [a] } = ctfWorld([2])
  carry(a)
  run(w, 1)
  put(a, TEAM2_FLAG.x, 0, TEAM2_FLAG.z)
  expect(texts(run(w, 1))).toEqual(['Team 2 scores'])
  expect(w.teamScores).toEqual([0, 0, 1])
  expect(a.score).toBe(1)
  expect(flags(w)[0]).toMatchObject({ carrier: null, home: true, pos: TEAM1_FLAG })
})

test('no score while your own flag is away', () => {
  const { w, p: [a, b] } = ctfWorld([2, 1])
  carry(a)
  run(w, 1)
  put(b, TEAM2_FLAG.x, 0, TEAM2_FLAG.z)
  run(w, 1)
  expect(flags(w)[1]).toMatchObject({ carrier: b.id, home: false })
  put(a, TEAM2_FLAG.x, 0, TEAM2_FLAG.z)
  run(w, 1)
  expect(w.teamScores).toEqual([0, 0, 0])
  expect(flags(w)[0].carrier).toBe(a.id)
})

test('a carrier can ride a buggy but can not drive it', () => {
  const { w, p: [a, b] } = ctfWorld([2, 1])
  carry(a)
  run(w, 1)
  put(a, -40, 0, 19)
  put(b, -50, 0, 19)
  run(w, 1, [[a, { buttons: Button.Use }]])
  const [v1] = w.vehicles
  expect(v1.seats).toEqual([null, a.id])
  expect(a.seat).toBe(1)
  run(w, 1, [[b, { buttons: Button.Use }]])
  const v2 = w.vehicles[1]
  expect(v2.seats).toEqual([b.id, null])
  expect(b.seat).toBe(0)
  expect(flags(w)[0].carrier).toBe(a.id)
})

test('a carrier who finds the gunner seat taken gets out instead of driving', () => {
  const { w, p: [a, b] } = ctfWorld([2, 1])
  carry(a)
  run(w, 1)
  put(a, -40, 0, 19)
  const [v] = w.vehicles
  v.seats[1] = b.id
  b.vehicle = v.id; b.seat = 1
  run(w, 1, [[a, { buttons: Button.Use }]])
  expect(a.vehicle).toBe(null)
  expect(v.seats).toEqual([null, b.id])
})

test('three captures end the match with the scoring team as winner', () => {
  const { w, p: [a] } = ctfWorld([2])
  for (let n = 0; n < MODES.ctf.target; n++) {
    carry(a)
    run(w, 1)
    put(a, TEAM2_FLAG.x, 0, TEAM2_FLAG.z)
    run(w, 1)
  }
  expect(w).toMatchObject({ phase: 'results', winner: { team: 2 }, teamScores: [0, 0, MODES.ctf.target] })
  run(w, RESULTS_SECONDS * TICK_RATE)
  expect(w).toMatchObject({ phase: 'playing', winner: null, teamScores: [0, 0, 0] })
  expect(flags(w).map(f => f.home)).toEqual([true, true])
})

test('the clock ends a match: one capture wins, no captures draw', () => {
  const scored = ctfWorld([2])
  carry(scored.p[0])
  run(scored.w, 1)
  put(scored.p[0], TEAM2_FLAG.x, 0, TEAM2_FLAG.z)
  run(scored.w, MATCH_SECONDS * TICK_RATE)
  expect(scored.w).toMatchObject({ phase: 'results', winner: { team: 2 }, teamScores: [0, 0, 1] })

  const level = ctfWorld([1, 2])
  run(level.w, MATCH_SECONDS * TICK_RATE)
  expect(level.w).toMatchObject({ phase: 'results', winner: null, teamScores: [0, 0, 0] })
})

test('a full match: a team carries the flag home again and again, then the next match starts clean', () => {
  const { w, p: [a, b] } = ctfWorld([2, 1])
  let ticks = 0
  while (w.phase === 'playing' && ticks < MATCH_SECONDS * TICK_RATE) {
    // Team 2 runs the flag from one base to the other; team 1 idles out of the way.
    if (flags(w)[0].carrier !== a.id) carry(a)
    else put(a, TEAM2_FLAG.x, 0, TEAM2_FLAG.z)
    put(b, -40, 0, -20)
    run(w, 1)
    ticks++
  }
  expect(w).toMatchObject({ phase: 'results', winner: { team: 2 }, teamScores: [0, 0, MODES.ctf.target] })
  expect(ticks).toBeLessThan(MATCH_SECONDS * TICK_RATE)
  run(w, RESULTS_SECONDS * TICK_RATE)
  expect(w).toMatchObject({ phase: 'playing', winner: null, teamScores: [0, 0, 0] })
  expect(w.timeLeft).toBeCloseTo(MATCH_SECONDS)
})

test('height counts: no grabbing from the floor above, and a flag dropped in the air falls', () => {
  const { w, p: [a] } = ctfWorld([2, 1])
  put(a, TEAM1_FLAG.x, 6, TEAM1_FLAG.z)
  run(w, 1)
  expect(flags(w)[0].carrier).toBe(null)
  carry(a)
  run(w, 1)
  expect(flags(w)[0].carrier).toBe(a.id)
  put(a, -10, 15, 0)
  damage(w, [], a, null, 1000, 'fall')
  run(w, 1)
  expect(flags(w)[0]).toMatchObject({ carrier: null, home: false })
  expect(flags(w)[0].pos).toMatchObject({ x: -10, z: 0 })
  expect(flags(w)[0].pos.y).toBeCloseTo(0, 2)
})

test('everybody starts at their own end, and the ends change with every match', () => {
  for (const id of READY) {
    const map = getMap(id), w = createWorld({ mode: 'ctf', seed: 1, map })
    for (let n = 0; n < 8; n++) addPlayer(w, { name: `B${n}`, bot: true })
    const ends = [1, 2, 3].map(() => {
      setMap(w, map)
      const flags = w.objective.flags!.map(f => f.pos)
      for (const p of w.players) {
        const [own, theirs] = [flags[p.team - 1], flags[2 - p.team]].map(f => Math.hypot(p.pos.x - f.x, p.pos.z - f.z))
        expect(own).toBeLessThan(theirs)
      }
      return flags[0].x
    })
    expect(ends[1]).not.toBe(ends[0])
    expect(ends[2]).toBe(ends[0])
  }
})
