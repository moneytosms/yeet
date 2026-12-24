import { expect, test } from 'vitest'
import { MATCH_SECONDS, MODES, RESULTS_SECONDS, TICK_RATE } from '../src/shared/constants.ts'
import { damage } from '../src/shared/combat.ts'
import { removePlayer, snapshot } from '../src/shared/sim.ts'
import { put, run, only } from './helpers.ts'
import { flatMap, world } from './modes-helpers.ts'

const MOVE_TICKS = 60 * TICK_RATE
const HILLS = flatMap([{ pos: { x: 0, y: 0, z: 0 }, radius: 5 }, { pos: { x: 30, y: 0, z: 0 }, radius: 5 }, { pos: { x: 0, y: 0, z: 30 }, radius: 5 }])
const kothWorld = (teams: (1 | 2)[]) => world('koth', teams, { map: HILLS })

test('a team alone on the hill scores one point a second', () => {
  const { w, p: [a] } = kothWorld([1])
  put(a, 0, 0, 0)
  run(w, TICK_RATE - 1)
  expect(w.teamScores).toEqual([0, 0, 0])
  run(w, 1)
  expect(w.teamScores).toEqual([0, 1, 0])
  run(w, TICK_RATE)
  expect(w.teamScores).toEqual([0, 2, 0])
  expect(snapshot(w).objective.hill).toEqual({ pos: { x: 0, y: 0, z: 0 }, radius: 5, team: 1, contested: false })
})

test('nothing scores off the hill, empty or contested', () => {
  const { w, p: [a, b] } = kothWorld([1, 2])
  put(a, 20, 0, 20); put(b, 20, 0, 22)
  run(w, 300)
  expect(w.teamScores).toEqual([0, 0, 0])
  expect(snapshot(w).objective.hill).toMatchObject({ team: 0, contested: false })
  put(a, 0, 0, 0)
  run(w, 300)
  expect(w.teamScores).toEqual([0, 10, 0])
  put(b, 1, 0, 0)
  const ev = run(w, 300)
  expect(w.teamScores).toEqual([0, 10, 0])
  expect(snapshot(w).objective.hill).toMatchObject({ team: 0, contested: true })
  expect(only(ev, 'objective').map(e => e.text)).toEqual(['Hill contested'])
})

test('dead players do not hold the hill', () => {
  const { w, p: [a] } = kothWorld([1])
  put(a, 0, 0, 0)
  damage(w, [], a, null, 1000, 'fall')
  run(w, 60)
  expect(w.teamScores).toEqual([0, 0, 0])
})

test('the hill moves every minute, and points restart for whoever is on the new hill', () => {
  const { w, p: [a, b] } = kothWorld([1, 2])
  put(a, 0, 0, 0); put(b, 20, 0, 20)
  const ev = run(w, MOVE_TICKS - 1)
  expect(w.teamScores[1]).toBe(Math.floor((MOVE_TICKS - 1) / TICK_RATE))
  expect(only(ev, 'objective').map(e => e.text)).toEqual(['Team 1 takes the hill'])
  expect(snapshot(w).objective.hill?.pos).toEqual({ x: 0, y: 0, z: 0 })
  const moved = run(w, 1)
  expect(only(moved, 'objective').map(e => e.text)).toEqual(['Hill moved'])
  expect(snapshot(w).objective.hill).toMatchObject({ pos: { x: 30, y: 0, z: 0 }, team: 0 })
  const before = w.teamScores[1]
  put(b, 30, 0, 0)
  expect(only(run(w, 1), 'objective').map(e => e.text)).toEqual(['Team 2 takes the hill'])
  run(w, TICK_RATE)
  expect(w.teamScores).toEqual([0, before, 1])
})

test('the hill cycles back to the first one after the last', () => {
  const { w } = kothWorld([1])
  run(w, 3 * MOVE_TICKS)
  expect(snapshot(w).objective.hill?.pos).toEqual({ x: 0, y: 0, z: 0 })
  run(w, MOVE_TICKS)
  expect(snapshot(w).objective.hill?.pos).toEqual({ x: 30, y: 0, z: 0 })
})

test('a leaver who was holding the hill stops the team scoring', () => {
  const { w, p: [a, b] } = kothWorld([1, 2])
  put(a, 0, 0, 0); put(b, 0, 0, 1)
  run(w, 60)
  expect(w.teamScores).toEqual([0, 0, 0])
  removePlayer(w, b.id)
  run(w, 30)
  expect(w.teamScores).toEqual([0, 1, 0])
  removePlayer(w, a.id)
  run(w, 300)
  expect(w.teamScores).toEqual([0, 1, 0])
})

test('reaching the target ends the match with the holder as winner', () => {
  const { w, p: [a] } = kothWorld([1])
  w.teamScores[1] = MODES.koth.target - 1
  put(a, 0, 0, 0)
  const ev = run(w, TICK_RATE)
  expect(only(ev, 'phase')).toEqual([{ t: 'phase', phase: 'results' }])
  expect(w).toMatchObject({ phase: 'results', winner: { team: 1 }, teamScores: [0, MODES.koth.target, 0] })
})

test('the clock ends the match: the higher score wins, level scores draw', () => {
  const lead = kothWorld([1, 2])
  put(lead.p[0], 0, 0, 0); put(lead.p[1], 20, 0, 20)
  run(lead.w, MATCH_SECONDS * TICK_RATE)
  // Team 1 is back on the first hill at 180 s, so it scores in two spells.
  expect(lead.w).toMatchObject({ phase: 'results', winner: { team: 1 }, teamScores: [0, lead.w.teamScores[1], 0] })
  expect(lead.w.teamScores[1]).toBeGreaterThan(100)

  const level = kothWorld([1, 2])
  run(level.w, MATCH_SECONDS * TICK_RATE)
  expect(level.w).toMatchObject({ phase: 'results', winner: null, teamScores: [0, 0, 0] })
})

test('a full match: holding the moving hill to the target ends it, then the next match starts clean', () => {
  const { w, p: [a, b] } = kothWorld([1, 2])
  let ticks = 0
  while (w.phase === 'playing' && ticks < MATCH_SECONDS * TICK_RATE) {
    const hill = snapshot(w).objective.hill!
    put(a, hill.pos.x, 0, hill.pos.z)
    put(b, 20, 0, 20)
    run(w, 1)
    ticks++
  }
  expect(w).toMatchObject({ phase: 'results', winner: { team: 1 }, teamScores: [0, MODES.koth.target, 0] })
  expect(ticks).toBeLessThan(MATCH_SECONDS * TICK_RATE)
  expect(ticks).toBeGreaterThan(MOVE_TICKS)
  run(w, RESULTS_SECONDS * TICK_RATE)
  expect(w).toMatchObject({ phase: 'playing', winner: null, teamScores: [0, 0, 0] })
  expect(snapshot(w).objective.hill?.pos).toEqual({ x: 0, y: 0, z: 0 })
  expect(w.timeLeft).toBeCloseTo(MATCH_SECONDS)
})

test('only the hill\'s own floor counts: not the cellar, not the bridge above, but a jump does', () => {
  const { w, p: [a, b] } = world('koth', [1, 2], { map: flatMap([{ pos: { x: 0, y: 12, z: 0 }, radius: 5 }]) })
  put(b, 20, 0, 20)
  const holder = (y: number) => { put(a, 0, y, 0); run(w, 1); return snapshot(w).objective.hill!.team }
  expect([0, 8, 11, 12.1, 15, 20].map(holder)).toEqual([0, 0, 1, 1, 1, 0])
})
