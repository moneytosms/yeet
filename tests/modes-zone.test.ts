import { expect, test } from 'vitest'
import { MATCH_SECONDS, RESULTS_SECONDS, TICK_RATE } from '../src/shared/constants.ts'
import { aimAt, input, only, put, run, TEST_MAP } from './helpers.ts'
import { damage } from '../src/shared/combat.ts'
import { addPlayer, removePlayer, snapshot, createWorld, step } from '../src/shared/sim.ts'
import { Button, type Input, type Player } from '../src/shared/types.ts'
import { flatMap, world } from './modes-helpers.ts'

const STAGE = 60 * TICK_RATE
/** Players in a zone match, one tick in so the match has begun. */
const zoneWorld = (count: number, seed = 1) => {
  const made = world('zone', Array<0>(count).fill(0), { seed })
  run(made.w, 1)
  return made
}
const zone = (w: Parameters<typeof snapshot>[0]) => snapshot(w).objective.zone!
const kill = (w: Parameters<typeof snapshot>[0], p: Player) => damage(w, [], p, null, 1000, 'zone')
/** Plays to the end of the playing phase, standing the players in the circle so the zone does not take them. */
function playOut(w: Parameters<typeof snapshot>[0], ps: Player[]) {
  standAtCentre(w, ps, MATCH_SECONDS * TICK_RATE)
}
/** Runs `ticks` ticks, or until the playing phase ends, with the players kept in the circle. */
function standAtCentre(w: Parameters<typeof snapshot>[0], ps: Player[], ticks: number): ReturnType<typeof run> {
  const ev: ReturnType<typeof run> = []
  for (let n = 0; n < ticks && w.phase === 'playing'; n++) {
    const c = zone(w)
    for (const p of ps) if (p.alive) put(p, c.x, 0, c.z)
    ev.push(...run(w, 1))
  }
  return ev
}
/** Tick at which the circle closes, in stage order: 1 to 5. */
const stageAt = (n: number) => n * STAGE

test('the circle covers the island, then closes in five stages to a seeded centre', () => {
  const { w, p } = zoneWorld(2, 5)
  expect(zone(w).radius).toBe(90)
  expect(zone(w).x).toBeCloseTo(0)
  const target = w.modeState.zone!.target
  const texts: string[] = []
  const log = (ev: ReturnType<typeof run>) => texts.push(...only(ev, 'objective').map(e => e.text))
  log(standAtCentre(w, p, STAGE - 2))
  expect(zone(w).radius).toBe(90)
  log(standAtCentre(w, p, 1))
  expect(zone(w).radius).toBe(74)
  expect(zone(w).x).toBeCloseTo(target.x * 0.2)
  expect(zone(w).z).toBeCloseTo(target.z * 0.2)
  const radii = [74]
  for (let n = 2; n <= 5; n++) {
    log(standAtCentre(w, p, STAGE))
    radii.push(zone(w).radius)
    expect(w.tick).toBe(stageAt(n))
  }
  expect(radii).toEqual([74, 58, 42, 26, 10])
  expect(zone(w).radius).toBe(10)
  expect(zone(w).x).toBeCloseTo(target.x)
  expect(zone(w).z).toBeCloseTo(target.z)
  expect(texts).toEqual(['Zone closing, stage 1 of 5', 'Zone closing, stage 2 of 5', 'Zone closing, stage 3 of 5', 'Zone closing, stage 4 of 5', 'Zone closing, stage 5 of 5'])
  expect(w.phase).toBe('playing')
})

test('the seed picks the centre: same seed, same centre; another seed, another', () => {
  const target = (seed: number) => zoneWorld(1, seed).w.modeState.zone?.target
  expect(zoneWorld(1, 5).w.modeState.zone!.target).toEqual(target(5))
  expect(target(6)).not.toEqual(target(5))
})

test('the centre is always dry land', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const w = createWorld({ mode: 'zone', seed, map: TEST_MAP })
    const { x, z } = w.modeState.zone!.target
    expect(TEST_MAP.heightAt(x, z)).toBeGreaterThan(TEST_MAP.waterY)
  }
})

test('damage outside the circle rises with each stage; inside is safe', () => {
  for (const [stage, dmg] of [[1, 2], [2, 4], [5, 10]] as const) {
    const { w, p: [outside, inside] } = zoneWorld(2)
    standAtCentre(w, [outside, inside], stage * STAGE - w.tick)
    // One damage tick falls in each 30 ticks, so stand outside the circle for exactly that long.
    const c = zone(w)
    put(outside, c.x + c.radius + 5, 0, c.z)
    put(inside, c.x, 0, c.z)
    const before = outside.hp
    run(w, TICK_RATE)
    expect(outside.hp).toBe(before - dmg)
    expect(inside.hp).toBe(100)
  }
})

test('a player with no damage yet is not hurt before stage one', () => {
  const { w, p: [a] } = zoneWorld(1)
  put(a, 10_000, 0, 0)
  run(w, STAGE - 2)
  expect(a.hp).toBe(100)
})

test('the last one alive wins and the match ends at once', () => {
  const { w, p: [a, b, c] } = zoneWorld(3)
  kill(w, a)
  expect(run(w, 1).filter(e => e.t === 'phase')).toEqual([])
  kill(w, b)
  const ev = run(w, 1)
  expect(only(ev, 'phase')).toEqual([{ t: 'phase', phase: 'results' }])
  expect(w).toMatchObject({ phase: 'results', winner: { player: c.id } })
  expect(w.timeLeft).toBeCloseTo(RESULTS_SECONDS)
})

test('two players: the match ends when one is left', () => {
  const { w, p: [a, b] } = zoneWorld(2)
  kill(w, a)
  run(w, 1)
  expect(w).toMatchObject({ phase: 'results', winner: { player: b.id } })
})

test('a dead player stays out until the next match', () => {
  const { w, p: [a, b, c] } = zoneWorld(3)
  kill(w, a)
  run(w, 10 * TICK_RATE)
  expect(a.alive).toBe(false)
  expect(w.phase).toBe('playing')
  kill(w, b)
  run(w, 1)
  expect(w).toMatchObject({ phase: 'results', winner: { player: c.id } })
})

test('everyone dying together is a draw', () => {
  const { w, p: [a, b] } = zoneWorld(2)
  kill(w, a); kill(w, b)
  run(w, 1)
  expect(w).toMatchObject({ phase: 'results', winner: null })
})

test('a solo player is not finished early; the clock decides', () => {
  const { w, p: [a] } = zoneWorld(1)
  run(w, 30 * TICK_RATE)
  expect(w.phase).toBe('playing')
  playOut(w, [a])
  expect(w).toMatchObject({ phase: 'results', winner: { player: a.id } })
  expect(w.tick).toBe(MATCH_SECONDS * TICK_RATE)
})

test('several left alive when the clock runs out is a draw', () => {
  const { w, p } = zoneWorld(3)
  playOut(w, p)
  expect(w).toMatchObject({ phase: 'results', winner: null })
  expect(p.every(q => q.alive)).toBe(true)
})

test('standing outside the circle is deadly: a match left to the zone ends in a draw', () => {
  const { w, p } = zoneWorld(3)
  while (w.phase === 'playing') run(w, 1)
  expect(w).toMatchObject({ phase: 'results', winner: null })
  expect(p.every(q => !q.alive)).toBe(true)
  expect(w.tick).toBeLessThan(MATCH_SECONDS * TICK_RATE)
})

test('a joiner before the first stage spawns at once; after it, they wait for the next match', () => {
  const { w, p: [a, b] } = zoneWorld(2)
  run(w, 5 * TICK_RATE)
  const early = addPlayer(w, { name: 'Early', bot: false })
  expect(w.players.find(p => p.id === early)!.alive).toBe(true)
  run(w, STAGE)
  const late = addPlayer(w, { name: 'Late', bot: false })
  const joiner = w.players.find(p => p.id === late)!
  expect(joiner.alive).toBe(false)
  run(w, 10 * TICK_RATE)
  expect(joiner.alive).toBe(false)
  kill(w, b)
  run(w, 1)
  expect(w.phase).toBe('playing')
  kill(w, w.players.find(p => p.id === early)!)
  run(w, 1)
  expect(w).toMatchObject({ phase: 'results', winner: { player: a.id } })
  run(w, RESULTS_SECONDS * TICK_RATE)
  expect(w.phase).toBe('playing')
  expect(joiner.alive).toBe(true)
  expect(w.players.every(p => p.alive)).toBe(true)
})

test('a match a single player ends alone is not finished early', () => {
  const { w, p: [a] } = zoneWorld(1)
  kill(w, a)
  run(w, 1)
  expect(w.phase).toBe('playing')
  expect(a.alive).toBe(false)
})

test('leaving players count too: one left after someone leaves ends the match', () => {
  const { w, p: [a, b, c] } = zoneWorld(3)
  kill(w, a)
  run(w, 1)
  expect(w.phase).toBe('playing')
  removePlayer(w, b.id)
  run(w, 1)
  expect(w).toMatchObject({ phase: 'results', winner: { player: c.id } })
})

test('a full match with players fighting ends and the next one starts clean', () => {
  const map = flatMap()
  const w = createWorld({ mode: 'zone', seed: 9, map })
  for (let n = 0; n < 6; n++) addPlayer(w, { name: `P${n}`, bot: false })
  let ticks = 0
  const guns = ['rifle', 'shotgun'] as const
  while (w.phase === 'playing' && ticks < MATCH_SECONDS * TICK_RATE) {
    const inputs = new Map<number, Input>()
    const alive = w.players.filter(p => p.alive)
    alive.forEach((p, k) => {
      const foe = alive[(k + 1) % alive.length]
      if (p.ammo[p.weapon] === 0) p.ammo[p.weapon] = 30
      p.weapon = guns[k % 2]
      inputs.set(p.id, input({ seq: ticks, moveZ: 1, moveX: Math.sin(ticks / 40 + k), ...aimAt(p, foe), viewTick: w.tick,
        buttons: Button.Fire | Button.Sprint }))
    })
    step(w, inputs)
    ticks++
  }
  expect(w.phase).toBe('results')
  expect(ticks).toBeLessThanOrEqual(MATCH_SECONDS * TICK_RATE)
  const left = w.players.filter(p => p.alive)
  expect(w.winner).toEqual(left.length === 1 ? { player: left[0].id } : null)
  run(w, RESULTS_SECONDS * TICK_RATE)
  expect(w).toMatchObject({ phase: 'playing', winner: null })
  expect(w.players.every(p => p.alive)).toBe(true)
  expect(zone(w).radius).toBe(90)
  expect(zone(w).x).toBeCloseTo(0)
})

test('on a 180 m map the circle covers it all and ends on fair ground', () => {
  // A cone 60 m tall with a lava lake at the centre and cliffs half way out.
  const map = { ...flatMap(), radius: 180, heightAt: (x: number, z: number) => { const d = Math.hypot(x, z); return d > 90 ? 0 : d > 60 ? (90 - d) * 2 : 60 }, lava: [{ pos: { x: 0, y: 60, z: 0 }, radius: 20 }] }
  for (let seed = 1; seed <= 40; seed++) {
    const { x, z } = createWorld({ mode: 'zone', seed, map }).modeState.zone!.target, d = Math.hypot(x, z)
    expect(d).toBeGreaterThan(20)
    expect(d < 62 || d > 88).toBe(true)
    expect(d).toBeLessThanOrEqual(170)
  }
  const { w } = world('zone', [0, 0], { map })
  expect(zone(w).radius).toBe(180)
})
