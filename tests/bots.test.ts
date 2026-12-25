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
import { huddleFor } from '../src/shared/bots/team.ts'
import { Button, type ClassId, type Input } from '../src/shared/types.ts'
import { input, put, setup, TEST_MAP } from './helpers.ts'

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
  expect(hard).toBeGreaterThan(easy * 2.5)
}, 90_000)

test('a solo player meets a mix of seven bots', () => {
  const mix = soloDifficulties()
  expect(mix).toHaveLength(7)
  expect(mix.filter(d => d === 'easy').length).toBeGreaterThan(mix.filter(d => d === 'hard').length)
  const cast = mix.map((d, n) => new Brain(n + 1, d).me.character)
  for (const c of ['rusher', 'lookout', 'showoff', 'buddy']) expect(cast).toContain(c)
})

test('no more bots shoot at one person than the room allows', () => {
  for (const [skill, limit] of [['easy', 1], ['normal', 2]] as const) {
    let most = 0
    // Everyone is after the only target there is: six against one.
    for (let seed = 1; seed <= 3; seed++) {
      const w = createWorld({ mode: 'tdm', seed, map: TEST_MAP, skill }), me = addPlayer(w, { name: 'Me', bot: false })
      const bots = Array.from({ length: 6 }, (_, n) => ({ id: addPlayer(w, { name: `B${n}`, bot: true }), bot: new Brain(seed * 10 + n, 'hard') }))
      w.players.forEach(p => { p.team = p.id === me ? 1 : 2 })
      w.players.forEach((p, n) => put(p, n ? n * 3 - 10 : 0, 0, n ? 30 : 45, n ? Math.PI : 0))
      for (let n = 0; n < 20 * 30; n++) {
        w.players[0].hp = 100
        step(w, new Map<number, Input>([[me, input({ moveX: n % 60 < 30 ? 1 : -1 })], ...bots.map(b => [b.id, b.bot.think(w, b.id)] as [number, Input])]))
        most = Math.max(most, huddleFor(w).on(w, me, 0))
      }
    }
    expect(most).toBe(limit)
  }
})

test('a bot knows nothing of someone quiet behind a wall, and hears them shoot', () => {
  const { w, p: [me, q] } = setup(2), bot = new Brain(3, 'hard')
  put(me, 0, 0, -20); put(q, 0, 0, 0, 0)
  const target = () => (bot as unknown as { target: { id: number } | null }).target
  const tick = (buttons: number) => { put(q, 0, 0, -8, 0); put(me, 0, 0, -13); step(w, new Map([[me.id, input({ buttons, yaw: 0 })]])); bot.think(w, q.id) }
  for (let n = 0; n < 60; n++) tick(0)
  expect(target()).toBe(null)
  for (let n = 0; n < 20; n++) tick(Button.Fire)
  expect(target()?.id).toBe(me.id)
})

test('a friend stays with the person on the team, and a medic patches them up', () => {
  const near = (cls: ClassId, hp: number, seed = 5) => {
    const w = createWorld({ mode: 'tdm', seed, map: ISLAND }), me = addPlayer(w, { name: 'Me', bot: false })
    const bots = [2, 3, 4].map(n => ({ id: addPlayer(w, { name: `B${n}`, bot: true, cls }), bot: new Brain(n + seed, 'normal') }))
    w.players.forEach(p => { p.team = 1 })
    let close = 0, healed = false
    if (hp) w.players[0].hp = hp
    for (let n = 0; n < 40 * 30; n++) {
      const p = w.players[0]
      step(w, new Map<number, Input>([[me, input({ moveZ: 1, yaw: n / 60 })], ...bots.map(b => [b.id, b.bot.think(w, b.id)] as [number, Input])]))
      if (n > 300 && w.players.some(q => q !== p && Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 12)) close++
      healed ||= hp > 0 && p.hp > hp
    }
    return { close: close / 900, healed }
  }
  // One run swings widely with the ground the person covers, so look at several.
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8]
  expect(seeds.reduce((sum, seed) => sum + near('trooper', 0, seed).close, 0) / seeds.length).toBeGreaterThan(0.5)
  expect(near('medic', 40).healed).toBe(true)
})
