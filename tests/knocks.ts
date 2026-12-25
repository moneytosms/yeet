// Every jolt that nothing deliberate explains, in real bot matches: the way over the ground changing by more than 6 m/s in a tick.
// By hand: npx tsx tests/knocks.ts <map> [seconds] [log]
import { TICK_RATE } from '../src/shared/constants.ts'
import { getMap } from '../src/shared/maps.ts'
import type { MovingPlayer } from '../src/shared/sim.ts'
import type { MapId } from '../src/shared/types.ts'
import { play } from './bots-play.ts'

const [id = 'city', seconds = '120', log] = process.argv.slice(2)
const was = new Map<number, { x: number; z: number; vx: number; vz: number; how: string }>(), free = new Map<number, number>(), why = new Map<string, number>()
let n = 0, alive = 0
play({ mode: 'ffa', seed: 3, map: getMap(id as MapId), seconds: +seconds, each(w, ev) {
  // Launches, blasts and spawns are meant to throw people about.
  for (const e of ev) {
    if (e.t === 'spawn') free.set(e.id, w.tick + 2)
    else if (e.t === 'ability' || e.t === 'pad' || e.t === 'jump' || e.t === 'hook' || e.t === 'zip') free.set(e.by, w.tick + 2)
    else if (e.t === 'boom' || e.t === 'shove' || e.t === 'gone') for (const p of w.players) free.set(p.id, w.tick + 2)
    else if (e.t === 'hit') free.set(e.to, w.tick + 2)
  }
  for (const p of w.players as MovingPlayer[]) {
    if (!p.alive || p.vehicle !== null) { was.delete(p.id); continue }
    alive++
    const a = was.get(p.id), vx = a ? (p.pos.x - a.x) * TICK_RATE : 0, vz = a ? (p.pos.z - a.z) * TICK_RATE : 0
    const how = p.zip !== null ? 'cable' : p.hook ? ['zip', 'swing', 'tug'][p.move!.hookMode] : p.move?.vault ? 'climb' : p.grounded ? (p.sliding ? 'slide' : 'ground') : 'air'
    if (a && a.how && (free.get(p.id) ?? 0) < w.tick) {
      const d = Math.hypot(vx - a.vx, vz - a.vz)
      if (d > 6) {
        n++
        const k = `${a.how}>${how} ${Math.hypot(vx, vz) < Math.hypot(a.vx, a.vz) ? 'slower' : 'faster'}`
        why.set(k, (why.get(k) ?? 0) + 1)
        if (log) console.log(w.tick, p.name, p.cls, k, d.toFixed(1), 'from', a.vx.toFixed(1), a.vz.toFixed(1), 'to', vx.toFixed(1), vz.toFixed(1), 'at', [p.pos.x, p.pos.y, p.pos.z].map(v => v.toFixed(2)).join(' '), 'v', p.vel.x.toFixed(1), p.vel.y.toFixed(1), p.vel.z.toFixed(1))
      }
    }
    was.set(p.id, { x: p.pos.x, z: p.pos.z, vx, vz, how: a ? how : '' })
  }
} })
console.log(`${id}: ${n} knocks, ${(n / (alive / TICK_RATE) * 60).toFixed(1)} a minute each |`, [...why].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '))
