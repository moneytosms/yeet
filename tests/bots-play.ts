// Plays whole bot matches and measures how the bots behaved. Shared by the bot tests.
import { performance } from 'node:perf_hooks'
import { Brain } from '../src/shared/bots/brain.ts'
import { soloDifficulties, type Difficulty } from '../src/shared/bots.ts'
import { MATCH_SECONDS, TICK_RATE } from '../src/shared/constants.ts'
import { addPlayer, createWorld, setClass, step, type World } from '../src/shared/sim.ts'
import type { BotSkill, ClassId, GameEvent, Input, MapDef, ModeId, Player, Vec3 } from '../src/shared/types.ts'

export interface Report {
  w: World
  kills: number; killsBy: number[]; deathsBy: Record<string, number>
  shots: number; landed: number
  /** Longest time anyone alive stayed within a metre of one spot without meaning to, and with, seconds. */
  still: number; held: number
  where: string
  hooks: number; zips: number; pads: number; jumps: number; abilities: Record<string, number>; pickups: Record<string, number>
  /** Share of the time alive spent driving, riding along, and 3 m or more above the land. */
  drive: number; ride: number; high: number
  /** Milliseconds a tick for all bots together. */
  mean: number; worst: number; p99: number
  /** The simulation without the bots, on average and for all but one tick in a hundred. */
  step: number; step99: number
}

const TEAM: ClassId[] = ['trooper', 'scout', 'sniper', 'heavy', 'engineer', 'medic', 'trooper', 'scout']

export function play(o: {
  mode: ModeId; seed: number; map: MapDef; seconds?: number; build?: boolean; skills?: Difficulty[]; classes?: ClassId[]
  /** Setting of the room, and how many of the first joined count as people. */
  skill?: BotSkill; people?: number
  each?(w: World, ev: GameEvent[], bots: { p: Player; bot: Brain }[]): void
}): Report {
  const w = createWorld({ mode: o.mode, seed: o.seed, map: o.map, skill: o.skill, build: o.build }), skills = o.skills ?? soloDifficulties()
  const bots = skills.map((d, n) => {
    const id = addPlayer(w, { name: `B${n}`, bot: n >= (o.people ?? 0) })
    setClass(w, id, (o.classes ?? TEAM)[n % 8], true)
    return { p: w.players.find(p => p.id === id)!, bot: new Brain(o.seed * 100 + n, d) }
  })
  const r: Report = { w, kills: 0, killsBy: skills.map(() => 0), deathsBy: {}, shots: 0, landed: 0, still: 0, held: 0, where: '', hooks: 0, zips: 0, pads: 0, jumps: 0, abilities: {}, pickups: {}, drive: 0, ride: 0, high: 0, mean: 0, worst: 0, p99: 0, step: 0, step99: 0 }
  const spot = new Map<Player, { pos: Vec3; tick: number; free: number }>(), times: number[] = [], steps: number[] = []
  const count = (into: Record<string, number>, k: string) => { into[k] = (into[k] ?? 0) + 1 }
  let alive = 0
  for (let n = 0; n < (o.seconds ?? MATCH_SECONDS) * TICK_RATE && w.phase === 'playing'; n++) {
    const c0 = process.cpuUsage(), t0 = performance.now(), inputs = new Map<number, Input>(bots.map(b => [b.p.id, b.bot.think(w, b.p.id)]))
    // The first seconds measure the compiler more than the bots.
    // On a busy machine the clock also counts the wait for a processor.
    if (n > 150) { const c = process.cpuUsage(c0); times.push(Math.min(performance.now() - t0, (c.user + c.system) / 1000)) }
    const t1 = performance.now(), ev = step(w, inputs)
    if (n > 150) steps.push(performance.now() - t1)
    let shooter = 0
    for (const e of ev) {
      if (e.t === 'shot') { shooter = e.weapon === 'rocket' || e.weapon === 'duck' || e.weapon === 'blower' ? 0 : e.by; if (shooter) r.shots++ }
      else if (e.t === 'hit' && e.by === shooter) { r.landed++; shooter = 0 }
      else if (e.t === 'kill') {
        count(r.deathsBy, e.weapon)
        if (e.by !== null && e.by !== e.to) { r.kills++; r.killsBy[bots.findIndex(b => b.p.id === e.by)]++ }
      } else if (e.t === 'hook') r.hooks++
      else if (e.t === 'zip') r.zips++
      else if (e.t === 'pad') r.pads++
      else if (e.t === 'jump') r.jumps++
      else if (e.t === 'ability') count(r.abilities, e.cls)
      else if (e.t === 'pickup') count(r.pickups, e.kind)
    }
    for (const { p, bot } of bots) {
      if (!p.alive) { spot.delete(p); continue }
      alive++
      if (p.vehicle !== null) p.seat ? r.ride++ : r.drive++
      if (p.pos.y - o.map.heightAt(p.pos.x, p.pos.z) > 3) r.high++
      let s = spot.get(p)
      if (!s || Math.hypot(p.pos.x - s.pos.x, p.pos.y - s.pos.y, p.pos.z - s.pos.z) > 1) spot.set(p, s = { pos: { ...p.pos }, tick: w.tick, free: 0 })
      if (!bot.holding) s.free++
      r.held = Math.max(r.held, (w.tick - s.tick) / TICK_RATE)
      if (s.free / TICK_RATE > r.still) { r.still = s.free / TICK_RATE; r.where = `${p.cls} ${bot.me.character} ${bot.doing} at ${[p.pos.x, p.pos.y, p.pos.z].map(v => v.toFixed(1))} tick ${w.tick}` }
    }
    o.each?.(w, ev, bots)
  }
  times.sort((a, b) => a - b)
  r.mean = times.reduce((a, b) => a + b, 0) / times.length; r.worst = times[times.length - 1]; r.p99 = times[Math.floor(times.length * 0.99)]
  steps.sort((a, b) => a - b)
  r.step = steps.reduce((a, b) => a + b, 0) / steps.length; r.step99 = steps[Math.floor(steps.length * 0.99)]
  r.drive /= alive; r.ride /= alive; r.high /= alive
  return r
}

export const line = (r: Report) => {
  const pc = (n: number) => `${Math.round(n * 100)}%`, list = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ')
  return `${r.w.mode.padEnd(4)} ${r.w.mapId} teams ${r.w.teamScores.slice(1).join(':')} best ${Math.max(...r.w.players.map(p => p.score))} | kills ${r.kills} hit ${pc(r.landed / r.shots)} | still ${r.still.toFixed(1)}s held ${r.held.toFixed(1)}s | `
    + `hooks ${r.hooks} zips ${r.zips} pads ${r.pads} | drive ${pc(r.drive)} ride ${pc(r.ride)} high ${pc(r.high)} | died: ${list(r.deathsBy)} | used: ${list(r.abilities)} | took: ${list(r.pickups)} | ${r.mean.toFixed(2)} ms, p99 ${r.p99.toFixed(1)}, worst ${r.worst.toFixed(1)}\n     stillest: ${r.where}`
}
