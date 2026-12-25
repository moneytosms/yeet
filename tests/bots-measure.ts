// Measures bots over many matches. One map and job per process, so maps can run side by side:
// echo volcano canyon | xargs -n1 -P4 npx tsx tests/bots-measure.ts duel:hard:easy 6
import { OPEN_MODES } from '../src/shared/constants.ts'
import { Brain } from '../src/shared/bots/brain.ts'
import { botLevels, type Difficulty } from '../src/shared/bots.ts'
import { getMap } from '../src/shared/maps.ts'
import type { MapId, ModeId } from '../src/shared/types.ts'
import { step } from '../src/shared/sim.ts'
import { line, play } from './bots-play.ts'
import { input, put, setup } from './helpers.ts'

const [job, count, id, only] = process.argv.slice(2), n = Number(count), map = getMap(id as MapId)
const [kind, a, b] = job.split(':')
if (kind === 'duel') {
  // Two even teams of three. Sides and spawns swap with every seed.
  let won = 0, lost = 0
  const kills = [0, 0], first = [0, 0], points = [0, 0]
  for (let seed = 1; seed <= n; seed++) {
    const mix = Array.from({ length: 6 }, (_, k) => (k + seed) % 2 ? a : b) as Difficulty[]
    const r = play({ mode: (only ?? 'tdm') as ModeId, seed, map, skills: mix, skill: a as Difficulty, classes: ['trooper', 'trooper', 'scout', 'scout', 'medic', 'medic'] })
    const side = seed % 2 ? 1 : 2, s = r.w.teamScores
    if (s[side] > s[3 - side]) won++; else if (s[side] < s[3 - side]) lost++
    if (s[1] !== s[2]) first[s[1] > s[2] ? 0 : 1]++
    points[0] += s[1]; points[1] += s[2]
    r.killsBy.forEach((k, i) => { kills[mix[i] === a && (i + seed) % 2 ? 0 : 1] += k })
  }
  console.log(`${id} ${only ?? 'tdm'} ${a} v ${b}: won ${won}, lost ${lost} of ${n}, kills ${kills[0]}:${kills[1]} = ${(kills[0] / Math.max(1, kills[1])).toFixed(2)}, team 1 to 2 won ${first.join(':')}, points ${points.join(':')}`)
} else if (kind === 'infection') {
  let saved = 0; const left: number[] = [], ends: number[] = []
  let still = 0, mean = 0, where = ''
  for (let seed = 1; seed <= n; seed++) {
    const r = play({ mode: 'infection', seed, map, seconds: 200, skills: a ? Array(8).fill(a) : ['normal', 'normal', 'hard', 'easy', 'easy', 'easy', 'normal', 'easy'] })
    if (r.w.winner?.team === 2) saved++
    left.push(r.w.teamScores[2]); ends.push(Math.round(r.w.tick / 30))
    if (r.still > still) { still = r.still; where = r.where }
    mean = Math.max(mean, r.mean)
  }
  console.log(`${id} infection: survivors won ${saved} of ${n}, left ${left}, ended ${ends} s, still ${still.toFixed(1)} (${where}), ${mean.toFixed(2)} ms`)
} else if (kind === 'feel') {
  // What a player meets: seconds an open duel lasts against someone who only strafes at 18 m, and how many shoot at one person at once.
  const times: number[] = []
  for (let seed = 1; seed <= n * 10; seed++) {
    const { w, p } = setup(2, 'ffa', seed), bot = new Brain(seed, a as Difficulty)
    put(p[0], 0, 0, 50, 0); put(p[1], 0, 0, 32, Math.PI)
    p[1].bot = true
    let k = 0
    for (; k < 900 && p[0].alive; k++) step(w, new Map([[p[0].id, input({ seq: k, moveX: k % 60 < 30 ? 1 : -1 })], [p[1].id, bot.think(w, p[1].id)]]))
    times.push(k / 30)
  }
  times.sort((x, y) => x - y)
  let most = 0, person = 0, hurt = 0, life = 0
  for (let seed = 1; seed <= n; seed++) {
    const last = new Map<number, number>()
    const r = play({ mode: 'ffa', seed, map, skill: a as Difficulty, skills: ['normal', ...botLevels(a as Difficulty)], people: 1, each(w, ev, bots) {
      const me = bots[0].p
      if (me.alive) life++
      else last.clear()
      for (const e of ev) if (e.t === 'hit' && e.to === me.id && e.by !== me.id) { hurt++; if (bots.some(b => b.p.id === e.by)) last.set(e.by, w.tick) }
      most = Math.max(most, [...last.values()].filter(t => w.tick - t < 10).length)
    } })
    person += r.w.players[0].deaths
  }
  console.log(`${id} ${a}: a strafing target at 18 m lasts ${times[Math.floor(times.length / 2)].toFixed(1)} s (quickest ${times[0].toFixed(1)}), most hitting one person within a third of a second ${most}, a person lives ${(life / 30 / Math.max(1, person)).toFixed(0)} s, ${hurt} hits`)
} else for (const mode of (only ? [only] : OPEN_MODES) as ModeId[]) for (let seed = 1; seed <= n; seed++) {
  const r = play({ mode, seed, map, seconds: 400, skills: ['normal', 'normal', 'hard', 'easy', 'easy', 'easy', 'normal', 'easy'] })
  console.log(`${seed} ${r.w.phase === 'results' ? 'ends' : 'NEVER ENDS'} ${line(r)}`)
}
