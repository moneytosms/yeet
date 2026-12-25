import { expect, test } from 'vitest'
import { damage, launch } from '../src/shared/combat.ts'
import { MATCH_SECONDS, MODES, RESULTS_SECONDS, TICK_RATE, WEAPONS } from '../src/shared/constants.ts'
import { FINAL_STEP, FINAL_WEAPONS, GUN_ORDER } from '../src/shared/modes/gungame.ts'
import { addPlayer, createWorld, setClass, snapshot } from '../src/shared/sim.ts'
import { addSelf, decodeSnap, encodeSnap } from '../src/shared/codec.ts'
import { ZERO_MOVE } from '../src/shared/movement.ts'
import { only, put, run } from './helpers.ts'
import { flatMap, world } from './modes-helpers.ts'

test('everyone starts with the same gun, one gun in hand, no map gun pickups, abilities stay', () => {
  const map = {
    ...flatMap(),
    pickups: [
      { kind: 'health' as const, pos: { x: 0, y: 0, z: 0 } },
      { kind: 'shotgun' as const, pos: { x: 5, y: 0, z: 0 } },
      { kind: 'rocket' as const, pos: { x: 10, y: 0, z: 0 } },
    ],
  }
  const { w, p: [a, b] } = world('gungame', [0, 0], { map })
  setClass(w, a.id, 'sniper', true)
  setClass(w, b.id, 'heavy', true)
  expect(a.weapon).toBe(GUN_ORDER[0])
  expect(b.weapon).toBe(GUN_ORDER[0])
  expect(Object.keys(a.ammo)).toEqual([GUN_ORDER[0]])
  expect(Object.keys(b.ammo)).toEqual([GUN_ORDER[0]])
  expect(a.abilityWait).toBe(0)
  expect(w.pickups.find(k => k.kind === 'health')!.available).toBe(true)
  expect(w.pickups.find(k => k.kind === 'shotgun')!.available).toBe(false)
  expect(w.pickups.find(k => k.kind === 'rocket')!.available).toBe(false)
  expect(GUN_ORDER).toHaveLength(MODES.gungame.target)
  expect(GUN_ORDER[FINAL_STEP - 1]).toBe('duck')
  expect(GUN_ORDER[FINAL_STEP]).toBe('blower')
  expect(FINAL_WEAPONS).toEqual(['blower', 'claws'])
})

test('each kill hands you the next gun and announces the final step to everybody', () => {
  const { w, p: [a, b] } = world('gungame', [0, 0])
  const notices: string[] = []
  for (let step = 0; step < FINAL_STEP; step++) {
    expect(a.score).toBe(step)
    expect(a.weapon).toBe(GUN_ORDER[step])
    expect(Object.keys(a.ammo)).toEqual([GUN_ORDER[step]])
    damage(w, [], b, a, 1000, a.weapon)
    const ev = run(w, 1)
    notices.push(...only(ev, 'objective').map(e => e.text))
    run(w, 3 * TICK_RATE) // respawn b
  }
  expect(a.score).toBe(FINAL_STEP)
  expect(a.weapon).toBe('blower')
  expect(Object.keys(a.ammo).sort()).toEqual(['blower', 'claws'])
  expect(notices.some(t => t.includes(a.name) && /final gun/i.test(t))).toBe(true)
})

test('winning on the final step works with claws or by knocking someone into sea or lava', () => {
  // 1) Win by claws
  {
    const { w, p: [a, b] } = world('gungame', [0, 0])
    a.score = FINAL_STEP
    b.score = 4
    a.weapon = 'claws'
    a.ammo = { claws: WEAPONS.claws.mag }
    put(a, 0, 0, 0)
    put(b, 1.5, 0, 0)
    damage(w, [], b, a, 1000, 'claws')
    run(w, 1)
    expect(w.phase).toBe('results')
    expect(w.winner).toEqual({ player: a.id })
    // Victim was also demoted by claws.
    expect(b.score).toBe(3)
  }

  // 2) Win by air cannon knockoff into the sea
  {
    const map = { ...flatMap(), waterY: 10 }
    const { w, p: [a, b] } = world('gungame', [0, 0], { map })
    a.score = FINAL_STEP
    a.weapon = 'blower'
    a.ammo = { blower: WEAPONS.blower.mag }
    b.score = 2
    put(a, 0, 12, 0)
    put(b, 0, 0, 0)
    launch(w, b, 20, 0, 0, a)
    damage(w, [], b, null, 1000, 'fall')
    run(w, 1)
    expect(w.phase).toBe('results')
    expect(w.winner).toEqual({ player: a.id })
    expect(b.score).toBe(2) // Knockoff win does not demote victim.
  }
})

test('falling off by yourself or getting killed by claws costs a step (clamped at 0)', () => {
  const { w, p: [a, b] } = world('gungame', [0, 0])
  a.score = 3
  b.score = 0
  // Self fall costs a step
  damage(w, [], a, null, 1000, 'fall')
  expect(a.score).toBe(2)
  run(w, 3 * TICK_RATE)
  // Clamped at 0
  damage(w, [], b, null, 1000, 'fall')
  expect(b.score).toBe(0)
  run(w, 3 * TICK_RATE)
  // Killed by claws costs a step
  b.score = FINAL_STEP
  b.weapon = 'claws'
  b.ammo = { claws: 1 }
  put(a, 0, 0, 0)
  put(b, 1.5, 0, 0)
  damage(w, [], a, b, 1000, 'claws')
  expect(a.score).toBe(1)
})

test('ties when the clock runs out break by earliest time reaching the step', () => {
  const { w, p: [a, b] } = world('gungame', [0, 0])
  // A reaches step 2 early
  damage(w, [], b, a, 1000, 'rifle')
  run(w, 3 * TICK_RATE + 5)
  damage(w, [], b, a, 1000, 'smg')
  run(w, 10 * TICK_RATE)
  // B reaches step 2 later
  damage(w, [], a, b, 1000, 'rifle')
  run(w, 3 * TICK_RATE + 5)
  damage(w, [], a, b, 1000, 'smg')
  expect(a.score).toBe(2)
  expect(b.score).toBe(2)
  // Fast forward to end of match
  w.tick = MATCH_SECONDS * TICK_RATE - 1
  w.phaseEnds = MATCH_SECONDS * TICK_RATE
  run(w, 1)
  expect(w.phase).toBe('results')
  expect(w.winner).toEqual({ player: a.id })
  // Next match starts clean
  run(w, RESULTS_SECONDS * TICK_RATE)
  expect(w.phase).toBe('playing')
  expect(a.score).toBe(0)
  expect(b.score).toBe(0)
  expect(a.weapon).toBe(GUN_ORDER[0])
})

test('gun game snapshot with 8 players fits well under 1.5 KB', () => {
  const w = createWorld({ mode: 'gungame', seed: 1, map: flatMap() })
  for (let i = 0; i < 8; i++) addPlayer(w, { name: `Player${i}`, bot: true })
  run(w, 2)
  const snap = snapshot(w)
  const self = { move: { ...ZERO_MOVE }, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, hook: null, hookWait: 0, abilityWait: 0, spare: [30, null] }
  const buf = addSelf(encodeSnap(snap, [], false), self)
  expect(buf.byteLength).toBeLessThanOrEqual(1500)
  expect(decodeSnap(buf).s.mode).toBe('gungame')
})
