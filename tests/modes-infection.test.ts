import { expect, test } from 'vitest'
import { damage } from '../src/shared/combat.ts'
import { CLASSES, MODES, RESULTS_SECONDS, TICK_RATE, WEAPONS } from '../src/shared/constants.ts'
import {
  HEAD_START_SECONDS, INFECT_POINTS, INFECTED_HP, INFECTED_TEAM,
  LAST_STAND_BONUS_HP, LAST_STAND_SECONDS, SURVIVE_POINT_SECONDS, SURVIVE_POINTS, SURVIVOR_TEAM,
} from '../src/shared/modes/infection.ts'
import { addPlayer, createWorld, setClass, snapshot } from '../src/shared/sim.ts'
import { addSelf, decodeSnap, encodeSnap } from '../src/shared/codec.ts'
import { ZERO_MOVE } from '../src/shared/movement.ts'
import { only, run } from './helpers.ts'
import { flatMap } from './modes-helpers.ts'

function infWorld(count: number, seed = 1) {
  const w = createWorld({ mode: 'infection', seed, map: flatMap() })
  for (let i = 0; i < count; i++) {
    const id = addPlayer(w, { name: `P${i}`, bot: false })
    setClass(w, id, 'heavy', true)
  }
  return w
}

test('10 second head start keeps everyone survivor, then picks 1 or 2 infected fairly and never twice in a row', () => {
  // 4 players -> 1 initial infected
  const w4 = infWorld(4, 3)
  expect(w4.players.every(p => p.team === SURVIVOR_TEAM)).toBe(true)
  run(w4, HEAD_START_SECONDS * TICK_RATE - 1)
  expect(w4.players.every(p => p.team === SURVIVOR_TEAM)).toBe(true)
  const ev4 = run(w4, 1)
  expect(only(ev4, 'objective').length).toBeGreaterThanOrEqual(1)
  const first4 = w4.players.filter(p => p.team === INFECTED_TEAM)
  expect(first4).toHaveLength(1)
  expect(first4[0].weapon).toBe('claws')
  expect(first4[0].hp).toBe(INFECTED_HP)

  // Next match never picks the same player twice in a row
  w4.tick = w4.phaseEnds - 1
  run(w4, 1) // enter results
  run(w4, RESULTS_SECONDS * TICK_RATE) // start next match
  run(w4, HEAD_START_SECONDS * TICK_RATE)
  const second4 = w4.players.filter(p => p.team === INFECTED_TEAM)
  expect(second4).toHaveLength(1)
  expect(second4[0].id).not.toBe(first4[0].id)

  // 8 players -> 2 initial infected, disjoint across consecutive matches
  const w8 = infWorld(8, 7)
  run(w8, HEAD_START_SECONDS * TICK_RATE)
  const first8 = w8.players.filter(p => p.team === INFECTED_TEAM).map(p => p.id)
  expect(first8).toHaveLength(2)
  w8.tick = w8.phaseEnds - 1
  run(w8, 1)
  run(w8, RESULTS_SECONDS * TICK_RATE)
  run(w8, HEAD_START_SECONDS * TICK_RATE)
  const second8 = w8.players.filter(p => p.team === INFECTED_TEAM).map(p => p.id)
  expect(second8).toHaveLength(2)
  for (const id of second8) expect(first8).not.toContain(id)
})

test('infecting turns victims, gives points, keeps survivors class guns, and triggers last survivor moment', () => {
  const w = infWorld(4, 11)
  run(w, HEAD_START_SECONDS * TICK_RATE)
  const alpha = w.players.find(p => p.team === INFECTED_TEAM)!
  const survivors = w.players.filter(p => p.team === SURVIVOR_TEAM)
  expect(survivors).toHaveLength(3)
  expect(survivors[0].weapon).toBe(CLASSES.heavy.guns[0])
  expect(alpha.hp).toBe(INFECTED_HP)

  // Wait 10 s -> survivors earn survival point, infected does not
  run(w, SURVIVE_POINT_SECONDS * TICK_RATE)
  expect(survivors.every(p => p.score === SURVIVE_POINTS)).toBe(true)
  expect(alpha.score).toBe(0)

  // Alpha kills survivor 0 -> turns infected, alpha gets INFECT_POINTS
  damage(w, [], survivors[0], alpha, 1000, 'claws')
  expect(survivors[0].team).toBe(INFECTED_TEAM)
  expect(alpha.score).toBe(INFECT_POINTS)
  run(w, 3 * TICK_RATE) // respawn with claws and lower hp
  expect(survivors[0].weapon).toBe('claws')
  expect(survivors[0].hp).toBe(INFECTED_HP)

  // Alpha kills survivor 1 -> survivor 2 is now last survivor -> announced, bonus HP, rockets!
  damage(w, [], survivors[1], alpha, 1000, 'claws')
  const ev = run(w, 1)
  const last = survivors[2]
  expect(only(ev, 'objective').some(e => e.text.includes('Last survivor') && e.text.includes(last.name))).toBe(true)
  expect(last.weapon).toBe('rocket')
  expect(last.ammo.rocket).toBe(WEAPONS.rocket.mag)
  expect(last.hp).toBe(CLASSES.heavy.hp + LAST_STAND_BONUS_HP)

  // Rockets end after 30 s if still alive
  run(w, LAST_STAND_SECONDS * TICK_RATE)
  expect(last.ammo.rocket).toBeUndefined()
  expect(last.weapon).toBe(CLASSES.heavy.guns[0])

  // Kill last survivor -> infected win immediately
  damage(w, [], last, alpha, 1000, 'claws')
  run(w, 1)
  expect(w.phase).toBe('results')
  expect(w.winner).toEqual({ team: INFECTED_TEAM })
})

test('survivors win when the 3-minute clock expires, and late joiners spawn infected', () => {
  const w = infWorld(5, 2)
  run(w, HEAD_START_SECONDS * TICK_RATE)
  const lateId = addPlayer(w, { name: 'Late', bot: false })
  const late = w.players.find(p => p.id === lateId)!
  expect(late.team).toBe(INFECTED_TEAM)
  expect(late.alive).toBe(true)
  expect(late.weapon).toBe('claws')
  run(w, 1)
  expect(late.hp).toBe(INFECTED_HP)

  expect(MODES.infection.seconds).toBe(180)
  w.tick = w.phaseEnds - 1
  run(w, 1)
  expect(w.phase).toBe('results')
  expect(w.winner).toEqual({ team: SURVIVOR_TEAM })
})

test('infection snapshot with 8 players fits well under 1.5 KB', () => {
  const w = infWorld(8, 5)
  run(w, HEAD_START_SECONDS * TICK_RATE + 1)
  const snap = snapshot(w)
  const self = { move: { ...ZERO_MOVE }, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, hook: null, hookWait: 0, abilityWait: 0, spare: [30, null] }
  const buf = addSelf(encodeSnap(snap, [], false), self)
  expect(buf.byteLength).toBeLessThanOrEqual(1500)
  expect(decodeSnap(buf).s.mode).toBe('infection')
})
