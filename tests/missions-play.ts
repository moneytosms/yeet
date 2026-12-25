// Plays whole missions with bots and measures them. Shared by the test and by hand: npx tsx tests/missions-play.ts island normal 3
import { performance } from 'node:perf_hooks'
import { Brain } from '../src/shared/bots/brain.ts'
import { botLevels } from '../src/shared/bots.ts'
import { encodeSnap } from '../src/shared/codec.ts'
import { TICK_RATE } from '../src/shared/constants.ts'
import { getMap, READY } from '../src/shared/maps.ts'
import { addPlayer, createWorld, setClass, snapshot, step, type World } from '../src/shared/sim.ts'
import type { BotSkill, ClassId, GameEvent, Input, MapDef, Vec3 } from '../src/shared/types.ts'

const TEAM: ClassId[] = ['trooper', 'medic', 'scout', 'heavy', 'engineer', 'sniper', 'trooper', 'medic']

export interface Run {
  won: boolean; stage: number; seconds: number; lives: number; spent: number[]; deaths: number; downed: Record<string, number>; bossHp: number
  /** Longest time a foe that wanted to walk got nowhere, and a stretch without any progress at all, seconds. */
  stuck: number; stuckAt: string; idle: number; most: number
  /** Milliseconds per step without the bots' thinking, and bytes per snapshot. */
  p99: number; worst: number; bytes: number; bytesMost: number
}

export function playMission(o: { map: MapDef; seed: number; skill: BotSkill; players?: number; seconds?: number; each?(w: World, ev: GameEvent[]): void }): Run {
  const w = createWorld({ mode: 'missions', seed: o.seed, map: o.map, skill: o.skill }), levels = botLevels(o.skill)
  const bots = Array.from({ length: o.players ?? 4 }, (_, n) => {
    const id = addPlayer(w, { name: `B${n}`, bot: true })
    setClass(w, id, TEAM[n % 8], true)
    return { id, bot: new Brain(o.seed * 100 + n, levels[n % 7]) }
  })
  const r: Run = { won: false, stage: 1, seconds: 0, lives: 0, spent: [], deaths: 0, downed: {}, bossHp: 1, stuck: 0, stuckAt: '', idle: 0, most: 0, p99: 0, worst: 0, bytes: 0, bytesMost: 0 }
  const times: number[] = [], sizes: number[] = [], spots = new Map<number, { at: Vec3; tick: number }>()
  let begun = 0, moved = 0, done = -1
  for (let n = 0; n < (o.seconds ?? 900) * TICK_RATE && w.phase === 'playing'; n++) {
    const inputs = new Map<number, Input>(bots.map(b => [b.id, b.bot.think(w, b.id)])), t0 = performance.now(), ev = step(w, inputs)
    if (n > 150) times.push(performance.now() - t0)
    if (n % 2 === 0) sizes.push(encodeSnap(snapshot(w), ev, false).byteLength)
    const m = w.objective.mission!
    if (m.stage !== r.stage) { r.spent.push(Math.round((w.tick - begun) / TICK_RATE)); begun = w.tick; r.stage = m.stage }
    if (m.stage * 10 + m.done > done + 0.002 || m.stage * 10 + m.done < done) { done = m.stage * 10 + m.done; moved = w.tick }
    r.idle = Math.max(r.idle, (w.tick - moved) / TICK_RATE)
    r.most = Math.max(r.most, w.foes.length)
    if (m.boss) r.bossHp = m.boss.hp
    for (const e of ev) { if (e.t === 'kill') r.deaths++; if (e.t === 'foedown') r.downed[e.kind] = (r.downed[e.kind] ?? 0) + 1 }
    for (const f of w.foes) {
      const s = spots.get(f.id), prey = w.players.some(p => p.alive && Math.hypot(p.pos.x - f.pos.x, p.pos.y - f.pos.y, p.pos.z - f.pos.z) < (f.kind === 'gunner' ? 34 : 4))
      if (!s || f.kind === 'nest' || f.kind === 'boss' || prey || f.act !== 'walk' || Math.hypot(f.pos.x - s.at.x, f.pos.z - s.at.z) > 1) { spots.set(f.id, { at: { ...f.pos }, tick: w.tick }); continue }
      const t = (w.tick - s.tick) / TICK_RATE
      if (t > r.stuck) { r.stuck = t; r.stuckAt = `${f.kind} ${[f.pos.x, f.pos.y, f.pos.z].map(v => v.toFixed(1))}` }
    }
    o.each?.(w, ev)
  }
  r.spent.push(Math.round((w.tick - begun) / TICK_RATE))
  times.sort((a, b) => a - b); sizes.sort((a, b) => a - b)
  return { ...r, won: w.winner?.team === 1, seconds: Math.round(w.tick / TICK_RATE), lives: w.objective.mission!.lives, p99: times[Math.floor(times.length * 0.99)], worst: times.at(-1)!, bytes: sizes[Math.floor(sizes.length / 2)], bytesMost: sizes.at(-1)! }
}

if (process.argv[1]?.endsWith('missions-play.ts')) {
  const [, , maps = 'all', skills = 'all', runs = '3', players = '4'] = process.argv
  for (const id of maps === 'all' ? READY : [maps as (typeof READY)[number]]) for (const skill of skills === 'all' ? ['easy', 'normal', 'hard'] as const : [skills as BotSkill]) {
    const all: Run[] = []
    for (let s = 1; s <= Number(runs); s++) {
      const r = playMission({ map: getMap(id), seed: s, skill, players: Number(players) })
      all.push(r)
      console.log(`${id} ${skill} #${s} ${r.won ? 'WON ' : 'lost'} stage ${r.stage} ${r.seconds}s lives ${r.lives} deaths ${r.deaths} spent ${r.spent} boss ${r.bossHp.toFixed(2)} idle ${r.idle.toFixed(0)}s most ${r.most} stuck ${r.stuck.toFixed(1)}s ${r.stuckAt} | step p99 ${r.p99.toFixed(2)} worst ${r.worst.toFixed(1)} ms | ${r.bytes}/${r.bytesMost} B | ${JSON.stringify(r.downed)}`)
    }
    console.log(`== ${id} ${skill}: won ${all.filter(r => r.won).length}/${all.length}`)
  }
}
