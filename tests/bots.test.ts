import { expect, test } from 'vitest'
import { soloDifficulties, type Difficulty } from '../src/shared/bots.ts'
import { Brain } from '../src/shared/bots/brain.ts'
import { works } from '../src/shared/bots/legs.ts'
import { Nav, navFor, type Way } from '../src/shared/bots/nav.ts'
import { ISLAND } from '../src/shared/map.ts'
import { getMap } from '../src/shared/maps.ts'
import { addPlayer, createWorld, setMap, step } from '../src/shared/sim.ts'
import { FLOOR, tallMap } from './bots-maps.ts'
import { play } from './bots-play.ts'

const TOWN = tallMap(110, 3)

test('every floor of a tower is a place to stand, and stairs join them', () => {
  const nav = navFor(TOWN), { x, z } = TOWN.pickups.find(p => p.kind === 'sniper')!.pos
  const floors = nav.perches.length
  expect(floors).toBeGreaterThan(50)
  const ground = nav.nodeAt(x, z, 0), first = nav.nodeAt(x, z, FLOOR)
  expect([nav.floor[ground], nav.floor[first]]).toEqual([0, FLOOR])
  expect(nav.open(ground) && nav.open(first)).toBe(true)
  // Far out in the sea there is nothing.
  expect(nav.open(nav.nodeAt(0, 109, -40))).toBe(false)
})

test('no spot to stand on touches lava or deep water', () => {
  for (const map of [TOWN, getMap('volcano')]) {
    const nav = navFor(map)
    for (const a of nav.cells) if (nav.bad(nav.x(a), nav.z(a), nav.floor[a], 0.3)) throw new Error(`deadly spot at ${JSON.stringify(nav.point(a))}`)
  }
})

test('rides work with the real movement', () => {
  const map = getMap('volcano'), nav = new Nav(map), tried: Partial<Record<Way, [number, number]>> = {}
  // Spread over the whole map.
  nav.specials.forEach((s, k) => {
    const t = (tried[s.way] ??= [0, 0])
    if (s.way === 'hop' || (k % 9 && ['leap', 'drop', 'hook'].includes(s.way))) return
    t[0]++
    if (works(nav, map, k)) t[1]++
  })
  console.log('rides tried, worked', JSON.stringify(tried))
  for (const way of ['leap', 'drop', 'pad', 'vent', 'hook'] as const) expect(tried[way]![1] / tried[way]![0]).toBeGreaterThan(0.6)
  expect(tried.zip![0]).toBeGreaterThan(0)
})

test('the largest map is read quickly, once, in little memory', () => {
  const big = tallMap(180, 7)
  expect(big.boxes.length).toBeGreaterThan(3000)
  // The best of three, in processor time: other tests run at the same time.
  let ms = Infinity, bytes = 0
  for (let n = 0; n < 3; n++) { const t = process.cpuUsage(); bytes = new Nav(big).bytes; const { user } = process.cpuUsage(t); ms = Math.min(ms, user / 1000) }
  console.log(`nav: ${big.boxes.length} boxes ${ms.toFixed(0)} ms ${(bytes / 1e6).toFixed(1)} MB`)
  expect(ms).toBeLessThan(process.env.CI ? 1200 : 800)
  expect(bytes).toBeLessThan(15e6)
  expect(navFor(big)).toBe(navFor(big))
})

test('the same seed plays the same match on a freshly loaded map', () => {
  // Bots share what they learn about jumps and rides for as long as a map stays loaded.
  const log = (seed: number) => JSON.stringify(play({ mode: 'ffa', seed, map: tallMap(110, 3), seconds: 45 }).w.players)
  const a = log(9)
  expect(log(9)).toBe(a)
  expect(log(10)).not.toBe(a)
}, 180_000)

test('bots carry on when the map changes', () => {
  const w = createWorld({ mode: 'ffa', seed: 4, map: ISLAND }), id = addPlayer(w, { name: 'B', bot: true }), bot = new Brain(4, 'normal')
  addPlayer(w, { name: 'C', bot: true })
  const run = (seconds: number) => { for (let n = 0; n < seconds * 30; n++) step(w, new Map([[id, bot.think(w, id)]])) }
  run(5)
  setMap(w, TOWN)
  run(3)
  const from = { ...w.players[0].pos }
  run(8)
  expect(Math.hypot(w.players[0].pos.x - from.x, w.players[0].pos.z - from.z)).toBeGreaterThan(3)
})

test('hard bots beat easy bots over many matches', () => {
  let easy = 0, hard = 0
  for (let seed = 1; seed <= 8; seed++) {
    // Join order swaps so neither side gets the better spawns.
    const mix: Difficulty[] = seed % 2 ? ['easy', 'hard', 'easy', 'hard', 'easy', 'hard'] : ['hard', 'easy', 'hard', 'easy', 'hard', 'easy']
    const r = play({ mode: 'ffa', seed, map: ISLAND, seconds: 120, skills: mix, classes: ['trooper'] })
    r.killsBy.forEach((k, i) => { if (mix[i] === 'easy') easy += k; else hard += k })
  }
  console.log(`hard ${hard} : easy ${easy}`)
  expect(hard).toBeGreaterThan(easy * 1.3)
}, 90_000)

test('a solo player meets a mix of seven bots', () => {
  const mix = soloDifficulties()
  expect(mix).toHaveLength(7)
  expect(mix.filter(d => d === 'easy').length).toBeGreaterThan(mix.filter(d => d === 'hard').length)
  const cast = mix.map((d, n) => new Brain(n + 1, d).me.character)
  for (const c of ['coward', 'showoff', 'duck', 'grudge']) expect(cast).toContain(c)
})
