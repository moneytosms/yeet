import { describe, expect, test } from 'vitest'
import { hookTarget } from '../src/shared/anchor.ts'
import { blastPieces, buttonsFor, carried, clearPieces, cracks, hurtPiece, Layer, open, pieceBoxes, planPiece, rayPiece } from '../src/shared/build.ts'
import { addSelf, decodeSnap, encodeSnap } from '../src/shared/codec.ts'
import { BUILD, DT, TICK_RATE } from '../src/shared/constants.ts'
import { ZERO_MOVE } from '../src/shared/movement.ts'
import { addPlayer, createWorld, snapshot, step, type MovingPlayer, type World } from '../src/shared/sim.ts'
import { baseMap, rayWorld } from '../src/shared/space.ts'
import type { GameEvent, Input, MapDef, ModeId, PieceKind } from '../src/shared/types.ts'
import { Button } from '../src/shared/types.ts'
import { touchLayout } from '../src/client/input/logic.ts'

/** Flat, empty and big, with people arriving far from the middle. */
const FIELD: MapDef = {
  ...(await import('./helpers.ts')).TEST_MAP, radius: 120, boxes: [], props: [], pads: [], vents: [], ziplines: [], lava: [], pickups: [], vehicleSpawns: [], heightAt: () => 0, waterY: -5,
  spawns: [0, 1, 2].map((team) => ({ pos: { x: -80, y: 0, z: -80 + team * 9 }, yaw: 0, team: team as 0 })), hills: [{ pos: { x: 60, y: 0, z: 60 }, radius: 5 }], flags: [{ x: 60, y: 0, z: 0 }, { x: -60, y: 0, z: 0 }],
}
function room(mode: ModeId = 'ffa', people = 2, build = true, map = FIELD) {
  const w = createWorld({ mode, seed: 4, map, build, skill: 'normal' })
  const all = Array.from({ length: people }, (_, i) => addPlayer(w, { name: `p${i}`, bot: false }))
  const p = w.players.map((q, i) => { q.alive = true; q.pos = { x: i * 20 + 0.5, y: 0, z: i * 20 + 1.5 }; q.vel = { x: 0, y: 0, z: 0 }; q.grounded = true; return q as MovingPlayer })
  let seq = 0
  const go = (buttons = 0, o: Partial<Input> = {}) => step(w, new Map(all.map((id, i) => [id, { seq: ++seq, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: i ? 0 : buttons, viewTick: w.tick, ...(i ? {} : o) }])))
  const rest = (ticks: number) => { const ev: GameEvent[] = []; for (let i = 0; i < ticks; i++) ev.push(...go()); return ev }
  /** Presses until it stands. */
  const put = (kind: PieceKind, o: Partial<Input> = {}, turn = 0) => { const n = w.pieces.length; go(buttonsFor(kind, turn), o); rest(6); return w.pieces.length > n ? w.pieces.at(-1)! : null }
  return { w, p, go, rest, put }
}
const force = (w: World, kind: PieceKind, x: number, y: number, z: number, rot = 0, owner = 1) => {
  w.pieces = [...w.pieces, { id: w.nextPiece++, kind, pos: { x, y, z }, rot: rot as 0, owner, team: 0, hp: 1 }]
  w.piecesRev++
  w.map = new Layer().of(w.map, w.pieces)
}

describe('placing', () => {
  test('a press puts a wall on the grid in front, within one tick, for one charge', () => {
    const { w, p, go } = room()
    const ev = go(buttonsFor('wall'))
    expect(w.pieces).toHaveLength(1)
    expect(w.pieces[0]).toMatchObject({ kind: 'wall', rot: 0, owner: p[0].id, hp: 1, pos: { x: 1.5, y: 0, z: 0 } })
    expect(ev.some((e) => e.t === 'built')).toBe(true)
    expect(carried(p[0])).toBe(BUILD.hold - 1)
  })
  test('off, a press does nothing and the map is the very same object', () => {
    const { w, p, go } = room('ffa', 2, false)
    for (let i = 0; i < 20; i++) go(buttonsFor('ramp'))
    expect(w.pieces).toEqual([])
    expect(w.map).toBe(FIELD)
    expect(carried(p[0])).toBe(BUILD.hold)
  })
  test('one after the other goes up every sixth of a second and charges come back', () => {
    const { w, p, go, rest } = room()
    for (let i = 0; i < 12; i++) go(buttonsFor('wall'), { yaw: i < 6 ? 0 : Math.PI })
    expect(w.pieces.length).toBe(2)
    rest(BUILD.every * TICK_RATE * 2)
    expect(carried(p[0])).toBe(BUILD.hold)
  })
  test('a floor next to a wall lies on its top, and a second wall stands on the first', () => {
    const { w, p, put } = room()
    put('wall')
    expect(planPiece(w, p[0], 0, 0.8, 'wall').pos.y).toBeCloseTo(3)
    const roof = planPiece(w, p[0], 0, 0.8, 'floor')
    expect(roof.pos.y + 0.2).toBeCloseTo(3)
  })
  test('refusals say why', () => {
    const { w, p } = room('koth', 2)
    const why = (x: number, z: number, kind: PieceKind = 'wall') => planPiece(w, { pos: { x, y: 0, z } }, 0, 0, kind).why
    expect(why(-80, -80)).toBe('People arrive here')
    expect(why(w.objective.hill!.pos.x, w.objective.hill!.pos.z + 2)).toBe('Leave the hill open')
    expect(why(0.5, 119.5 + 4)).toBe('Edge of the map')
    p[1].pos = { x: 0.5, y: 0, z: 0 }
    expect(why(0.5, 1.5)).toBe('Someone stands here')
  })
  test('nobody can be shut in, by themselves or by others', () => {
    const { w, p, put } = room('ffa', 1)
    p[0].pos = { x: 1.5, y: 0, z: 1.5 }
    for (let i = 0; i < 4; i++) put('wall', { yaw: i * Math.PI / 2 })
    expect(w.pieces.length).toBe(3)
    expect(open(w.map, p[0].pos)).toBe(true)
    expect(planPiece(w, p[0], 3 * Math.PI / 2, 0, 'wall').why).toBe('Would shut someone in')
  })
  test('the oldest of a player goes when the thirteenth goes up', () => {
    const { w, p, go, rest } = room()
    for (let i = 0; i < BUILD.most + 1; i++) {
      p[0].pos = { x: i * 6 - 30 + 0.5, y: 0, z: 1.5 }
      if (p[0].move) p[0].move.spent = 0
      go(buttonsFor('wall')); rest(6)
    }
    expect(w.pieces).toHaveLength(BUILD.most)
    expect(w.pieces.some((o) => o.id === 1)).toBe(false)
  })
})

describe('standing and falling', () => {
  test('walls stop people and shots, ramps carry them up', () => {
    const { w, p, go, put } = room()
    put('wall')
    for (let i = 0; i < 40; i++) go(0, { moveZ: 1 })
    expect(p[0].pos.z).toBeGreaterThan(0)
    expect(rayWorld(w.map, { x: 0.5, y: 1.5, z: 1.5 }, { x: 0, y: 0, z: -1 }, 50)).toBeLessThan(1.6)
    const b = room()
    b.put('ramp')
    let top = 0
    for (let i = 0; i < 40; i++) { b.go(0, { moveZ: 1 }); top = Math.max(top, b.p[0].pos.y) }
    expect(top).toBeGreaterThan(2.9)
  })
  test('a wall has 150 health at double damage, shows its cracks in steps and goes down', () => {
    const { w, put } = room(), ev: GameEvent[] = []
    const wall = put('wall')!
    hurtPiece(w, ev, wall, null, 40)
    expect(cracks(w.pieces[0].hp)).toBe(2)
    expect(w.map).not.toBe(baseMap(w.map))
    hurtPiece(w, ev, wall, null, 40)
    expect(w.pieces).toEqual([])
    expect(ev.at(-1)).toMatchObject({ t: 'broke' })
    expect(w.map).toBe(FIELD)
  })
  test('a rifle takes a wall down in under two seconds', () => {
    const { w, go, put } = room()
    put('wall')
    let ticks = 0
    while (w.pieces.length && ticks < 200) { go(Button.Fire); ticks++ }
    expect(ticks * DT).toBeLessThan(2)
  })
  test('what nothing holds up falls, bottom first', () => {
    const { w, rest } = room(), ev: GameEvent[] = []
    for (const y of [0, 3, 6]) force(w, 'wall', 1.5, y, -9)
    rest(4)
    expect(w.pieces).toHaveLength(3)
    hurtPiece(w, ev, w.pieces[0], null, 200)
    const falls = rest(10).filter((e) => e.t === 'broke').map((e) => (e as { pos: { y: number } }).pos.y)
    expect(falls).toEqual([4.5, 7.5])
    expect(w.pieces).toEqual([])
  })
  test('a blast hurts what is near', () => {
    const { w } = room()
    force(w, 'wall', 1.5, 0, 0); force(w, 'wall', 1.5, 0, -30)
    blastPieces(w, [], { x: 1.5, y: 1, z: 1 }, null, 5, 60)
    expect(w.pieces[0].hp).toBeLessThan(1)
    expect(w.pieces[1].hp).toBe(1)
  })
  test('the hook holds on to pieces', () => {
    const { w, p } = room()
    const aim = { ...p[0], yaw: 0, pitch: 0.35 }
    expect(hookTarget(w.map, aim, snapshot(w))).toBeNull()
    for (const y of [0, 3, 6]) force(w, 'wall', 1.5, y, -9)
    expect(hookTarget(w.map, aim, snapshot(w))).not.toBeNull()
  })
  test('they come down for the last half minute of Infection and at the end of a match', () => {
    const { w, rest } = room('infection', 4)
    for (let i = 0; i < 400 && w.phase !== 'playing'; i++) rest(1)
    force(w, 'wall', 1.5, 0, -9)
    w.timeLeft = 29
    rest(1)
    expect(w.pieces).toEqual([])
    const b = room(); force(b.w, 'wall', 1.5, 0, -9); clearPieces(b.w)
    expect(b.w.map).toBe(FIELD)
  })
})

test('a ray finds the slope of a ramp, not the box round it', () => {
  const { w } = room()
  force(w, 'ramp', 1.5, 0, 1.5)
  expect(pieceBoxes(w.pieces[0])).toHaveLength(8)
  expect(rayPiece(w, { x: 1.5, y: 2.5, z: 6 }, { x: 0, y: 0, z: -1 }, 20)!.t).toBeGreaterThan(5)
})
test('a full room fits a frame of two kilobytes, and none at all when nothing changed', () => {
  const { w } = room('ffa', 8)
  for (let i = 0; i < BUILD.total; i++) force(w, 'wall', (i % 9) * 3 + 1.5, 0, -9 - Math.floor(i / 9) * 6)
  const s = snapshot(w), full = encodeSnap(s, []), lean = encodeSnap(s, [], false)
  expect(decodeSnap(full).s.pieces).toHaveLength(BUILD.total)
  expect(full.byteLength).toBeLessThan(2000)
  expect(full.byteLength - lean.byteLength).toBeLessThan(BUILD.total * 13)
})
test.each([[375, 667], [390, 844], [430, 932]])('build buttons on a screen %i high are large and apart', (h, w) => {
  for (const size of [0.85, 1, 1.3]) {
    const { buttons, pieces } = touchLayout(h, size), list = [...Object.values(pieces), buttons.jump, buttons.slide, buttons.grapple, buttons.build]
    for (const k of ['wall', 'floor', 'ramp'] as const) expect(pieces[k].size).toBeGreaterThanOrEqual(64)
    for (const [i, a] of list.entries()) {
      expect(a.x + a.size / 2).toBeLessThanOrEqual(w / 2)
      for (const b of list.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual((a.size + b.size) / 2)
    }
  }
})
test('charges reach the client exactly, and cost nothing for who has not built', () => {
  const { w } = room(), snap = encodeSnap(snapshot(w), [], false), rest = { pos: w.players[0].pos, vel: w.players[0].vel, hook: null, hookWait: 0, abilityWait: 0 }
  const idle = addSelf(snap, { ...rest, move: { ...ZERO_MOVE } }), busy = addSelf(snap, { ...rest, move: { ...ZERO_MOVE, spent: 361, buildWait: 4 } })
  expect(decodeSnap(busy).self!.move).toMatchObject({ spent: 361, buildWait: 4 })
  expect(decodeSnap(idle).self!.move).toEqual(ZERO_MOVE)
  expect(busy.byteLength - idle.byteLength).toBe(4)
})
