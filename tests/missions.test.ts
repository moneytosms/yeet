import { describe, expect, it } from 'vitest'
import { decodeSnap, encodeSnap } from '../src/shared/codec.ts'
import { damage } from '../src/shared/combat.ts'
import { getMap, READY } from '../src/shared/maps.ts'
import { addFoe, hurtFoe, rayFoe, type LiveFoe } from '../src/shared/foes.ts'
import { navFor } from '../src/shared/bots/nav.ts'
import { skipTo } from '../src/shared/modes/missions.ts'
import { MISSIONS } from '../src/shared/modes/stages.ts'
import { addPlayer, createWorld, snapshot, step, type World } from '../src/shared/sim.ts'
import type { Foe, FoeKind, GameEvent, MapId } from '../src/shared/types.ts'
import { LocalSession } from '../src/client/net/local.ts'
import { playMission } from './missions-play.ts'

function world(map: MapId, players = 1, stage = 1): World {
  const w = createWorld({ mode: 'missions', seed: 4, map: getMap(map), skill: 'normal' })
  for (let n = 0; n < players; n++) addPlayer(w, { name: `P${n}`, bot: false })
  if (stage > 1) skipTo(w, stage)
  return w
}
const run = (w: World, ticks: number, each: (ev: GameEvent[]) => void = () => {}) => { for (let n = 0; n < ticks; n++) each(step(w, new Map())) }
const kill = (w: World, id: number) => { const p = w.players.find((p) => p.id === id)!; damage(w, [], p, null, 999, 'foe', false, p.pos, p.pos) }
const boss = (w: World) => w.foes.find((f) => f.kind === 'boss')!

describe('missions', () => {
  it('has five reachable stages on every map, the last a boss', () => {
    for (const id of READY) {
      const { stages } = MISSIONS[id], nav = navFor(getMap(id))
      expect(stages).toHaveLength(5)
      expect(stages[4].kind).toBe('boss')
      for (const s of stages) for (const [x, y, z] of s.kind === 'nest' ? s.nests : s.kind === 'keys' ? [s.at, ...s.keys] : [s.at]) {
        const at = nav.point(nav.nearest(x, z, y))
        expect(Math.hypot(at.x - x, at.z - z), `${id} ${s.text}`).toBeLessThan(5)
        expect(Math.abs(at.y - y), `${id} ${s.text}`).toBeLessThan(4)
      }
    }
  })

  it('shares three lives each and brings the fallen back after ten seconds, near a friend', () => {
    const w = world('island', 2)
    run(w, 5)
    const m = w.objective.mission!, [a, b] = w.players
    expect(m.lives).toBe(6)
    kill(w, a.id)
    expect(a.alive).toBe(false)
    const from = w.tick
    while (!a.alive && w.tick < from + 400) { b.hp = 100; step(w, new Map()) }
    expect((w.tick - from) / 30).toBeGreaterThan(9)
    expect((w.tick - from) / 30).toBeLessThan(11)
    expect(m.lives).toBe(5)
    expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeLessThan(14)
  })

  it('brings everyone back at once, for free, when a stage is won', () => {
    const w = world('island', 2, 5), m = w.objective.mission!
    skipTo(w, 3)
    run(w, 60)
    kill(w, w.players[0].id)
    const lives = m.lives
    for (const f of [...w.foes].filter((f) => f.kind === 'nest')) hurtFoe(w, [], f as LiveFoe, null, 99999, false, f.pos)
    run(w, 5)
    expect(m.stage).toBe(4)
    expect(w.players.every((p) => p.alive)).toBe(true)
    expect(m.lives).toBe(lives)
  })

  it('is lost when the last life is gone, and says how far you got', () => {
    const w = world('island')
    run(w, 5)
    w.objective.mission!.lives = 0
    kill(w, w.players[0].id)
    run(w, 200)
    expect(w.phase).toBe('results')
    expect(w.winner).toEqual({ team: 2 })
    expect(w.teamScores[1]).toBe(0)
  })

  it('is won when the boss falls', () => {
    const w = world('city', 1, 5)
    run(w, 60)
    hurtFoe(w, [], boss(w) as LiveFoe, w.players[0], 1e6, true, boss(w).pos)
    run(w, 250)
    expect(w.phase).toBe('results')
    expect(w.winner).toEqual({ team: 1 })
  })

  it('makes the key on its back the weak spot of a boss', () => {
    const w = world('island', 1, 5)
    run(w, 60)
    const f = boss(w) as LiveFoe
    const front = { x: -Math.sin(f.yaw), z: -Math.cos(f.yaw) }
    const shoot = (side: number, y: number) => rayFoe(w, { x: f.pos.x + front.x * 12 * side, y: f.pos.y + y, z: f.pos.z + front.z * 12 * side }, { x: -front.x * side, y: 0, z: -front.z * side }, 40)
    expect([2, 3, 4, 5, 6].some((y) => shoot(-1, y)?.head)).toBe(true)
    expect([2, 3, 4, 5, 6].some((y) => shoot(1, y)?.head)).toBe(false)
  })

  it('keeps the parts of a mission through the network', () => {
    const w = world('island', 1, 2)
    run(w, 60)
    w.objective.mission!.warn = [{ kind: 'wave', pos: { x: 1, y: 2, z: 3 }, radius: 12, yaw: 0, done: 0.5 }]
    const a = snapshot(w).objective.mission!, b = decodeSnap(encodeSnap(snapshot(w), [], false)).s.objective.mission!
    expect(b.text).toBe(a.text)
    expect(b.lives).toBe(a.lives)
    expect(b.things).toHaveLength(1)
    expect(b.things![0].kind).toBe('generator')
    expect(b.warn![0].kind).toBe('wave')
    expect(b.warn![0].radius).toBeCloseTo(12, 0)
  })

  it('fills up to four with bots, not eight', () => {
    const s = new LocalSession({ name: 'A', mode: 'missions', map: 'island', seed: 3 })
    expect(s.view().players).toHaveLength(4)
    expect(s.view().objective.mission!.lives).toBeLessThanOrEqual(12)
    s.setMode('ffa')
    s.sendInput({ moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: 0 })
    expect(s.view().players).toHaveLength(8)
  })
})

describe('wind-up ducks', () => {
  it('show every attack for at least 0.6 seconds', () => {
    const least = new Map<FoeKind, number>(), last = new Map<number, { act: Foe['act']; tick: number }>()
    const w = world('island', 1), p = w.players[0]
    run(w, 5)
    for (const kind of ['nipper', 'gunner', 'roller', 'flyer'] as const) for (let n = 0; n < 3; n++) addFoe(w, kind, { x: p.pos.x + 7 + n, y: p.pos.y, z: p.pos.z + n * 2 - 2 })
    run(w, 900, () => {
      p.hp = 100
      for (const f of w.foes) {
        const s = last.get(f.id)
        if (s?.act === f.act) continue
        if (s?.act === 'wind' && f.act === 'hit') least.set(f.kind, Math.min(least.get(f.kind) ?? 99, (w.tick - s.tick) / 30))
        last.set(f.id, { act: f.act, tick: w.tick })
      }
    })
    for (const kind of ['nipper', 'gunner', 'roller', 'flyer'] as const) expect(least.get(kind), kind).toBeGreaterThanOrEqual(0.6)
  })
})

describe('whole missions with bots', () => {
  for (const id of READY) it(`${id}: gets through on easy, smoothly`, () => {
    const r = playMission({ map: getMap(id), seed: 2, skill: 'easy' })
    expect(r.stage).toBeGreaterThanOrEqual(4)
    expect(r.most).toBeLessThanOrEqual(24 + 3)
    expect(r.stuck, r.stuckAt).toBeLessThan(12)
    expect(r.idle).toBeLessThan(150)
    expect(r.p99).toBeLessThan(3)
    expect(r.bytes).toBeLessThan(1500)
    expect(r.bytesMost).toBeLessThan(1900)
  })
})
