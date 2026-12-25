// npx tsx tests/build-play.ts [seeds] [modes] [hp=75,every=5] : what building does to bot matches, off against on, in every open mode on every map.
import { fork } from 'node:child_process'
import { baseMap } from '../src/shared/space.ts'
import { open, rayPiece } from '../src/shared/build.ts'
import { encodeSnap } from '../src/shared/codec.ts'
import { BUILD, MODES, OPEN_MODES, TICK_RATE } from '../src/shared/constants.ts'
import { HABITS } from '../src/shared/bots/builder.ts'
import { getMap, MAP_IDS } from '../src/shared/maps.ts'
import { snapshot } from '../src/shared/sim.ts'
import type { MapId, ModeId, Player } from '../src/shared/types.ts'
import { play } from './bots-play.ts'

export type Row = Record<string, number>
/** One match in numbers. */
export function measure(mode: ModeId, map: MapId, seed: number, build: boolean): Row {
  const hurt = new Map<number, { from: number; last: number }>(), busy = new Map<number, number>()
  const kill: number[] = [], gaps: number[] = []
  let alive = 0, behind = 0, built = 0, broke = 0, most = 0, bytes = 0, held = 0, spell = 0, locked = 0, score = 0, end = 0
  const r = play({
    mode, seed, map: getMap(map), build,
    each(w, ev) {
      for (const e of ev) {
        if (e.t === 'hit') {
          const h = hurt.get(e.to)
          if (!h || w.tick - h.last > 5 * TICK_RATE) hurt.set(e.to, { from: w.tick, last: w.tick }); else h.last = w.tick
          for (const id of [e.by, e.to]) { const was = busy.get(id); if (was !== undefined && w.tick - was > 4 * TICK_RATE) gaps.push((w.tick - was) / TICK_RATE); busy.set(id, w.tick) }
        } else if (e.t === 'kill') { const h = hurt.get(e.to); if (h && e.by !== null && e.by !== e.to) kill.push((w.tick - h.from) / TICK_RATE); hurt.delete(e.to); busy.delete(e.to) }
        else if (e.t === 'built') built++
        else if (e.t === 'broke') broke++
      }
      const { hill, flags } = w.objective
      if (hill) { spell = hill.team && !hill.contested ? spell + 1 : 0; held = Math.max(held, spell) }
      score = w.teamScores[1] + w.teamScores[2]
      end = w.tick
      if (w.pieces.length > most) { most = w.pieces.length; bytes = encodeSnap(snapshot(w), ev, true).byteLength }
      if (w.tick % 15) return
      for (const at of [...(hill ? [hill.pos] : []), ...(flags ?? []).filter(f => f.carrier === null).map(f => f.pos)]) if (w.pieces.some(p => Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < 7) && !open(w.map, at) && open(baseMap(w.map), at)) locked += 0.5
      for (const p of w.players) {
        if (!p.alive) continue
        alive++
        const foe = w.players.filter(q => q.alive && q !== p && (!p.team || q.team !== p.team)).sort((a, b) => dist(a, p) - dist(b, p))[0]
        if (!foe || !w.pieces.length) continue
        const o = { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, d = Math.hypot(foe.pos.x - o.x, foe.pos.y + 1.2 - o.y, foe.pos.z - o.z) || 1
        if (d < 60 && rayPiece(w, o, { x: (foe.pos.x - o.x) / d, y: (foe.pos.y + 1.2 - o.y) / d, z: (foe.pos.z - o.z) / d }, Math.min(d, 3))) behind++
      }
    },
  })
  const mean = (l: number[]) => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0
  const lasted = end / TICK_RATE
  return { seconds: lasted, 'kills/min': r.kills / lasted * 60, ttk: mean(kill), gap: mean(gaps), 'points/min': MODES[mode].teams ? score / lasted * 60 : 0, hold: held / TICK_RATE, locked, 'behind %': behind / alive * 100, still: r.still, built, broke, standing: most, bytes, 'bots ms': r.mean, 'bots p99': r.p99, 'step ms': r.step, 'step p99': r.step99 }
}
const dist = (a: Player, b: Player) => Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.pos.z - b.pos.z)

interface Job { mode: ModeId; map: MapId; build: boolean; seed: number }
interface Done extends Job { row: Row }
/** Processes at once: the machine is shared. */
const WORKERS = 6
const [seeds = '2', modes = OPEN_MODES.filter(m => m !== 'duckball').join(), tune = ''] = process.argv.slice(2)
for (const [k, v] of tune.split(',').filter(Boolean).map(t => t.split('='))) Object.assign(k in BUILD ? BUILD : HABITS, { [k]: +v })
if (process.send) process.on('message', (j: Job) => process.send!({ ...j, row: measure(j.mode, j.map, j.seed, j.build) }))
else {
  const jobs: Job[] = [], all: Done[] = []
  for (const map of MAP_IDS) for (const mode of modes.split(',') as ModeId[]) for (let seed = 1; seed <= +seeds; seed++) for (const build of [false, true]) jobs.push({ mode, map, build, seed })
  await Promise.all(Array.from({ length: WORKERS }, () => new Promise<void>(done => {
    const child = fork(process.argv[1], process.argv.slice(2)), next = () => { const j = jobs.shift(); if (j) child.send(j); else { child.kill(); done() } }
    child.on('message', (d: Done) => { all.push(d); next() })
    next()
  })))
  const WORST = ['still', 'locked', 'standing', 'bytes', 'bots p99', 'step p99', 'hold'], keys = Object.keys(all[0].row)
  const show = (name: string, list: Done[]) => {
    const cell = (build: boolean, k: string) => { const v = list.filter(r => r.build === build).map(r => r.row[k]); return (WORST.includes(k) ? Math.max(...v) : v.reduce((a, b) => a + b, 0) / v.length).toFixed(/ms|p99/.test(k) ? 2 : k === 'bytes' ? 0 : 1) }
    console.log(name.padEnd(10) + keys.map(k => `${cell(false, k)}>${cell(true, k)}`.padStart(14)).join(''))
  }
  console.log('off>on'.padEnd(10) + keys.map(k => (WORST.includes(k) ? `max ${k}` : k).padStart(14)).join(''))
  for (const mode of modes.split(',')) show(mode, all.filter(r => r.mode === mode))
  for (const map of MAP_IDS) show(map, all.filter(r => r.map === map))
  show('all', all)
}
