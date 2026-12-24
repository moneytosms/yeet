// Whole matches in every mode: bots play for the score, keep moving, stay out of lava and cost little.
import { expect, test } from 'vitest'
import { ISLAND } from '../src/shared/map.ts'
import { getMap } from '../src/shared/maps.ts'
import type { MapDef, ModeId } from '../src/shared/types.ts'
import { tallMap } from './bots-maps.ts'
import { line, play, type Report } from './bots-play.ts'

const TOWN = tallMap(110, 3)

/** What holds for every match in every mode. */
function sound(all: Report[]) {
  for (const r of all) {
    console.log(line(r))
    // Nobody gets stuck. Matches play out differently from one machine to the next: of 256, 7 went over 4.5 s and the worst was 6.4 s.
    expect(r.still).toBeLessThan(8)
    // Guards and snipers move on now and then.
    expect(r.held).toBeLessThan(12)
    // The machine runs other tests too, so the worst tick is only logged.
    expect(r.mean).toBeLessThan(1.2)
    expect(r.landed / r.shots).toBeGreaterThan(0.05)
    expect(r.landed / r.shots).toBeLessThan(0.45)
  }
  expect(all.filter(r => r.still > 3.5).length).toBeLessThanOrEqual(Math.ceil(all.length / 4))
  const lava = all.reduce((n, r) => n + (r.deathsBy.lava ?? 0), 0)
  expect(lava / all.length).toBeLessThan(3)
}
const on = (mode: ModeId, maps: MapDef[], each?: Parameters<typeof play>[0]['each']) => maps.map((map, n) => play({ mode, seed: n + 1, map, each }))
const maps = () => [ISLAND, TOWN, getMap('volcano'), getMap('canyon'), getMap('city')]

test('free for all: plenty of kills, rides and tricks', () => {
  const all = on('ffa', maps())
  sound(all)
  for (const r of all) expect(r.kills).toBeGreaterThan(15)
  expect(all.reduce((n, r) => n + r.hooks, 0)).toBeGreaterThan(40)
  expect(all.reduce((n, r) => n + r.zips, 0)).toBeGreaterThan(15)
}, 120_000)

test('team deathmatch: both teams score', () => {
  const all = on('tdm', maps())
  sound(all)
  for (const r of all) expect(Math.min(r.w.teamScores[1], r.w.teamScores[2])).toBeGreaterThan(2)
}, 120_000)

test('king of the hill: the hill is taken', () => {
  const all = on('koth', maps())
  sound(all)
  for (const r of all) expect(Math.max(r.w.teamScores[1], r.w.teamScores[2])).toBeGreaterThan(40)
}, 120_000)

test('capture the flag: flags are captured and someone stays home', () => {
  let near = 0, looks = 0
  const all = on('ctf', maps(), w => {
    if (w.tick % 30) return
    for (const t of [1, 2]) {
      const f = w.map.flags[t - 1]
      looks++
      if (w.players.some(p => p.alive && p.team === t && Math.hypot(p.pos.x - f.x, p.pos.z - f.z) < 20)) near++
    }
  })
  sound(all)
  console.log(`guarded ${Math.round(near / looks * 100)}%`)
  expect(all.filter(r => r.w.teamScores[1] + r.w.teamScores[2] > 0).length).toBeGreaterThanOrEqual(3)
  expect(near / looks).toBeGreaterThan(0.35)
  expect(all.some(r => r.drive > 0.02)).toBe(true)
}, 120_000)

test('closing zone: matches end by fighting, not by the circle', () => {
  const all = on('zone', [...maps(), ISLAND, TOWN])
  sound(all)
  for (const r of all) expect(r.w.winner).not.toBe(null)
  expect(all.reduce((n, r) => n + (r.deathsBy.zone ?? 0), 0)).toBeLessThan(6)
}, 120_000)
