// Kills per slot of each class as a share of the mean, over maps, modes and seeds:  npx tsx tests/balance.ts [seeds]
import { fork } from 'node:child_process'
import { getMap, READY } from '../src/shared/maps.ts'
import type { MapId, ModeId } from '../src/shared/types.ts'
import { play } from './bots-play.ts'

const CLASSES = ['trooper', 'scout', 'sniper', 'heavy', 'engineer', 'medic']
const MODES: ModeId[] = ['ffa', 'tdm', 'koth', 'ctf']
const [a = '16', only] = process.argv.slice(2)

if (only) {
  const [map, mode] = only.split(':') as [MapId, ModeId], kills: Record<string, number> = {}, slots: Record<string, number> = {}
  for (let seed = 1; seed <= Number(a); seed++) {
    // Who sits in which slot moves with the seed, so no class keeps a side or a skill.
    const order = Array.from({ length: 8 }, (_, n) => CLASSES[(n + seed) % 6])
    const r = play({ mode, seed, map: getMap(map), classes: order as never })
    r.killsBy.forEach((k, n) => { kills[order[n]] = (kills[order[n]] ?? 0) + k; slots[order[n]] = (slots[order[n]] ?? 0) + 1 })
  }
  process.send!({ kills, slots })
} else {
  const jobs = READY.flatMap(m => MODES.map(o => `${m}:${o}`)), kills: Record<string, number> = {}, slots: Record<string, number> = {}
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (jobs.length) {
      const job = jobs.shift()!
      await new Promise<void>((done, fail) => {
        const c = fork(process.argv[1], [a, job], { execArgv: process.execArgv })
        c.on('message', (r: { kills: Record<string, number>; slots: Record<string, number> }) => { for (const k in r.slots) { kills[k] = (kills[k] ?? 0) + r.kills[k]; slots[k] = (slots[k] ?? 0) + r.slots[k] } })
        c.on('exit', (code) => code ? fail(new Error(job)) : done())
      })
    }
  }))
  const each = CLASSES.map(c => kills[c] / slots[c]), mean = each.reduce((x, y) => x + y) / each.length
  console.log(CLASSES.map((c, n) => `${c} ${(each[n] / mean).toFixed(2)}`).join('  '), `(mean ${mean.toFixed(1)} kills a slot)`)
}
