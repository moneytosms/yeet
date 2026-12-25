// What bots do with their hands, over maps, modes and seeds: kills per slot of each class as a share of the mean, what they kill
// with, how long they stand there without a round, and the size of a snapshot. npx tsx tests/hands-play.ts [seeds] [modes]
import { fork } from 'node:child_process'
import { addSelf, encodeSnap } from '../src/shared/codec.ts'
import { TICK_RATE, WEAPONS } from '../src/shared/constants.ts'
import { getMap, READY } from '../src/shared/maps.ts'
import { snapshot, type MovingPlayer } from '../src/shared/sim.ts'
import type { MapId, ModeId } from '../src/shared/types.ts'
import { play } from './bots-play.ts'

const CLASSES = ['trooper', 'scout', 'sniper', 'heavy', 'engineer', 'medic']
const [a = '8', modes = 'ffa,tdm,koth,ctf', only] = process.argv.slice(2)
type Sums = Record<string, number>
const add = (o: Sums, k: string, n = 1) => { o[k] = (o[k] ?? 0) + n }

if (only) {
  const [map, mode] = only.split(':') as [MapId, ModeId], s: Sums = {}
  let longest = 0
  for (let seed = 1; seed <= Number(a); seed++) {
    // Who sits in which slot moves with the seed, so no class keeps a side or a skill.
    const order = Array.from({ length: 8 }, (_, n) => CLASSES[(n + seed) % 6]), dry = new Map<number, number>()
    const r = play({ mode, seed, map: getMap(map), classes: order as never, each(w, ev) {
      for (const e of ev) add(s, `ev:${e.t}`)
      for (const p of w.players) {
        if (!p.alive) { dry.delete(p.id); continue }
        add(s, 'alive')
        // Nothing to shoot with at all, and nothing coming.
        const guns = p.guns.filter(g => !WEAPONS[g].melee)
        if (guns.length && guns.every(g => !p.ammo[g] && p.spare?.[g] === 0)) { add(s, 'dry'); dry.set(p.id, (dry.get(p.id) ?? 0) + 1); longest = Math.max(longest, dry.get(p.id)!) }
        else dry.delete(p.id)
        if (guns.includes(p.weapon) && !p.ammo[p.weapon] && p.spare?.[p.weapon] === 0) add(s, 'handDry')
        if (p.reloading) add(s, 'reloading')
      }
      if (w.tick % 60 === 0) {
        const p = w.players[0] as MovingPlayer
        add(s, 'snaps')
        add(s, 'bytes', addSelf(encodeSnap(snapshot(w), ev), { move: p.move!, pos: p.pos, vel: p.vel, hook: p.hook, hookWait: p.hookWait, abilityWait: p.abilityWait, spare: p.guns.map(g => p.spare?.[g] ?? null) } as never).byteLength)
      }
    } })
    r.killsBy.forEach((k, n) => { add(s, `kills:${order[n]}`, k); add(s, `slots:${order[n]}`) })
    for (const [k, n] of Object.entries(r.deathsBy)) add(s, `by:${k}`, n)
  }
  process.send!({ s, longest })
} else {
  const jobs = READY.flatMap(m => modes.split(',').map(o => `${m}:${o}`)), all: Sums = {}
  let longest = 0
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (jobs.length) {
      const job = jobs.shift()!
      await new Promise<void>((done, fail) => {
        const c = fork(process.argv[1], [a, modes, job], { execArgv: process.execArgv })
        c.on('message', (r: { s: Sums; longest: number }) => { for (const k in r.s) add(all, k, r.s[k]); longest = Math.max(longest, r.longest) })
        c.on('exit', (code) => code ? fail(new Error(job)) : done())
      })
    }
  }))
  const each = CLASSES.map(c => all[`kills:${c}`] / all[`slots:${c}`]), mean = each.reduce((x, y) => x + y) / each.length, minutes = all.alive / TICK_RATE / 60
  const list = (at: string) => Object.entries(all).filter(([k]) => k.startsWith(at)).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k.slice(at.length)} ${n}`).join(', ')
  console.log(CLASSES.map((c, n) => `${c} ${(each[n] / mean).toFixed(2)}`).join('  '), `(mean ${mean.toFixed(1)} kills a slot)`)
  console.log(`kills by: ${list('by:')}`)
  const pc = (n = 0) => `${(n / all.alive * 100).toFixed(2)}%`
  console.log(`without any round ${pc(all.dry)} of the time, longest ${(longest / TICK_RATE).toFixed(1)} s; gun in hand dry ${pc(all.handDry)}; reloading ${pc(all.reloading)}; each a minute: reloads ${((all['ev:reload'] ?? 0) / minutes).toFixed(1)}, swings ${((all['ev:swing'] ?? 0) / minutes).toFixed(1)}`)
  console.log(`snapshot ${(all.bytes / all.snaps).toFixed(0)} bytes`)
}
