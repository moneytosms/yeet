// Puts one bot at a time on spots where bots once got stuck and sees whether they get away. By hand: npx tsx tests/bots-traps.ts [log]
import { Brain } from '../src/shared/bots/brain.ts'
import { TICK_RATE } from '../src/shared/constants.ts'
import { getMap } from '../src/shared/maps.ts'
import { addPlayer, createWorld, setClass, step } from '../src/shared/sim.ts'
import type { MapId } from '../src/shared/types.ts'
import { put } from './helpers.ts'

export const TRAPS: [MapId, number, number, number][] = [
  ['canyon', -52.1, 11, -10.4], ['canyon', 77.9, 21.3, -32], ['canyon', -45, 21, 50],
  ['city', 51.7, 5.1, -42.1], ['city', 38.9, 13.6, -8.3], ['city', 104, 2, 32], ['city', 11.5, 9.9, -27], ['city', -25.1, 0.5, 27.4],
  ['island', -51.2, 3.3, 25.1], ['volcano', 11.9, 52.6, 50],
]
/** Longest time within 1.5 m over the ground, seconds, in the first twelve. */
export function escape([id, x, y, z]: (typeof TRAPS)[number], seed: number, log = false): number {
  const w = createWorld({ mode: 'ffa', seed, map: getMap(id) }), me = addPlayer(w, { name: 'A', bot: true }), bot = new Brain(seed, 'normal')
  setClass(w, me, 'trooper', true)
  step(w, new Map([[me, bot.think(w, me)]]))
  const p = w.players[0]
  put(p, x, y, z)
  let at = { ...p.pos }, since = w.tick, most = 0
  for (let n = 0; n < 12 * TICK_RATE; n++) {
    step(w, new Map([[me, bot.think(w, me)]]))
    if (log && n % 10 === 0) {
      const { legs: l, goal: g } = bot as unknown as { legs: { path: { node: number; via: number }[]; stuck: number; nav: { point(a: number): { x: number; y: number; z: number }; here(p: object): number } }; goal: { x: number; y: number; z: number } | null }
      const s = (v: { x: number; y: number; z: number }) => [v.x, v.y, v.z].map(k => k.toFixed(1)).join(',')
      console.log(n, s(p.pos), 'v', s(p.vel), p.grounded ? 'G' : '-', bot.doing, g ? s(g) : '', '|', l.path.slice(0, 3).map(q => `${s(l.nav.point(q.node))}/${q.via}`).join(' '), l.path.length, 'here', l.nav.here(p.pos), 'stuck', l.stuck)
    }
    if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) > 1.5 || !p.alive) { at = { ...p.pos }; since = w.tick }
    most = Math.max(most, (w.tick - since) / TICK_RATE)
  }
  return most
}
if (process.argv[1]?.endsWith('bots-traps.ts')) for (const t of TRAPS) {
  const all = Array.from({ length: 12 }, (_, n) => escape(t, n + 1))
  console.log(t.join(' '), 'stood', all.map(v => v.toFixed(1)).join(' '))
  const bad = all.findIndex(v => v > 3)
  if (process.argv[2] && bad >= 0) escape(t, bad + 1, true)
}
