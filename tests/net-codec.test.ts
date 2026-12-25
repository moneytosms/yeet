import { expect, test } from 'vitest'
import { addSelf, decodeSnap, encodeSnap } from '../src/shared/codec.ts'
import { ZERO_MOVE } from '../src/shared/movement.ts'
import type { GameEvent, Player, Snapshot } from '../src/shared/types.ts'

const v = (x: number, y: number, z: number) => ({ x, y, z })
const player = (id: number): Player => ({
  spare: {}, id, name: `Sixteen chars ${id}`.padEnd(16, 'x').slice(0, 16), bot: id % 2 === 0, team: (id % 3) as 0 | 1 | 2, cls: 'medic', hook: id === 3 ? v(4, 20.5, -80) : null, zip: id === 4 ? 2 : null, hookWait: 1.5, abilityWait: 12.3,
  pos: v(-89.25, 3.5, 77.01), vel: v(12, -8.6, 0.33), yaw: -1.5, pitch: 0.7, grounded: true, sliding: id === 1,
  hp: 63, alive: true, weapon: 'sniper', guns: ['sniper', 'pistol', 'shotgun'], ammo: { sniper: 5, pistol: 12, shotgun: 0 }, reloading: true, reload: 0.6,
  vehicle: id === 2 ? 0 : null, seat: 1, kills: 300, deaths: 2, score: 12.5, lastSeq: 100000,
})
const snap: Snapshot = {
  tick: 123456, mapId: 'canyon', chaos: { kind: 'bumper', left: 11.5 },
  gadgets: Array.from({ length: 8 }, (_, n) => ({ id: n + 7, kind: (['bomb', 'decoy', 'shield', 'turret', 'heal'] as const)[n % 5], owner: n, team: 2 as const, pos: v(9, 8, 7), yaw: 1.2, hp: 450, left: 25 })),
  mode: 'ctf', phase: 'results', timeLeft: 9.5, teamScores: [0, 2, 1], winner: { team: 1 },
  players: Array.from({ length: 8 }, (_, i) => player(i)),
  vehicles: [0, 1, 2, 3].map((id) => ({ id, pos: v(1, 0, 2), yaw: 2.5, vel: v(-3, 0, 4), hp: 250, alive: true, seats: [2, null] })),
  projectiles: Array.from({ length: 16 }, (_, id) => ({ id, kind: 'duck' as const, owner: 3, pos: v(1, 2, 3), vel: v(34, 0, -1) })),
  pickups: Array.from({ length: 24 }, (_, id) => ({ id, kind: 'rocket' as const, pos: v(5, 1, -5), available: id % 2 === 0, ...(id > 20 && { kind: 'lmg' as const, rounds: 41 }) })),
  objective: {
    hill: { pos: v(4, 0, 4), radius: 6, team: 2, contested: true },
    flags: [{ pos: v(-40, 0, 0), carrier: null, home: true }, { pos: v(40, 0, 0), carrier: 5, home: false }],
    zone: { x: 1.5, z: -2, radius: 45 },
    ball: { pos: v(1, 2, 3), vel: v(-4, 5, 6), radius: 2, goals: [{ pos: v(30, 0, 0), yaw: 1.5, width: 8, height: 4 }, { pos: v(-30, 0, 0), yaw: -1.5, width: 8, height: 4 }] },
    mission: { stage: 2, stages: 5, text: 'Hold the bridge', goal: { pos: v(3, 4, 5), radius: 8 }, done: 0.5, lives: 6, boss: { name: 'Big Duck', hp: 0.75 } },
  },
  foes: (['nipper', 'gunner', 'roller', 'flyer', 'boss'] as const).map((kind, id) => ({ id: id + 40, kind, pos: v(6, 7, -8), yaw: 1.25, hp: 1, act: (['walk', 'wind', 'hit', 'stun', 'walk'] as const)[id] })),
  build: true, length: 'normal',
  pieces: (['wall', 'floor', 'ramp'] as const).map((kind, id) => ({ id: id + 1, kind, pos: v(3, 6, -9), rot: (id + 1) as 1 | 2 | 3, owner: 4, team: 1 as const, hp: 1 })),
}
const events: GameEvent[] = [
  { t: 'shot', by: 1, weapon: 'shotgun', from: v(1, 2, 3), to: [v(4, 5, 6), v(7, 8, 9)] },
  { t: 'hit', by: 1, to: 2, dmg: 27, head: true, pos: v(1, 1, 1) },
  { t: 'kill', by: null, to: 2, weapon: 'zone' },
  { t: 'boom', pos: v(-1, 0, 1) },
  { t: 'pickup', by: 3, kind: 'health', pos: v(0, 0, 0) },
  { t: 'spawn', id: 4 },
  { t: 'reload', by: 4 },
  { t: 'jump', by: 4 },
  { t: 'objective', text: 'Flag taken', team: 1 },
  { t: 'phase', phase: 'results' },
  { t: 'hook', by: 2, pos: v(1, 30, 2) }, { t: 'pad', by: 2, pos: v(1, 3, 2) }, { t: 'zip', by: 2 }, { t: 'ability', by: 2, cls: 'heavy', pos: v(1, 3, 2) },
  { t: 'gone', kind: 'decoy', pos: v(1, 3, 2) }, { t: 'shove', pos: v(1, 3, 2), dir: v(0, 0, -1) }, { t: 'chaos', kind: 'moon' },
  { t: 'foehit', by: 1, to: 41, dmg: 12, head: true, pos: v(1, 2, 3) }, { t: 'foedown', by: null, kind: 'boss', pos: v(1, 2, 3) }, { t: 'foeact', kind: 'roller', pos: v(1, 2, 3) },
  { t: 'built', by: 2, pos: v(3, 0, 3) }, { t: 'broke', pos: v(3, 0, 3) }, { t: 'bounce', pos: v(1, 2, 3), power: 9 }, { t: 'goal', team: 2, by: 5, pos: v(1, 2, 3) },
  { t: 'swing', by: 2 }, { t: 'bonk', by: 2, on: 'back', pos: v(1, 2, 3) }, { t: 'kill', by: 1, to: 2, weapon: 'bonk' },
]

/** Allows the rounding of the wire format: a centimetre, or a ten-thousandth of a turn. */
function close(a: unknown, b: unknown, path = 'root') {
  if (typeof b === 'number') return expect(Math.abs((a as number) - b), path).toBeLessThan(0.006)
  if (typeof b !== 'object' || b === null) return expect(a, path).toBe(b)
  expect(Object.keys(a as object).sort(), path).toEqual(Object.keys(b).sort())
  for (const [k, value] of Object.entries(b)) close((a as Record<string, unknown>)[k], value, `${path}.${k}`)
}

test('every field and event survives a round trip', () => {
  const out = decodeSnap(encodeSnap(snap, events))
  close(out.s, snap)
  close(out.ev, events)
})

test('pieces can be left out when they have not changed', () => {
  expect(decodeSnap(encodeSnap(snap, [])).kept).toBe(false)
  const out = decodeSnap(encodeSnap(snap, [], false))
  expect(out.kept).toBe(true)
  expect(out.s.pieces).toEqual([])
})

test('empty objective, draw and missing weapons survive', () => {
  const s: Snapshot = { ...snap, mode: 'ffa', phase: 'playing', winner: null, objective: {}, players: [{ ...player(1), guns: ['rifle'], ammo: { rifle: 3 }, reloading: false, reload: 0 }] }
  close(decodeSnap(encodeSnap(s, [])).s, s)
  close(decodeSnap(encodeSnap({ ...s, winner: {} }, [])).s.winner, {})
  close(decodeSnap(encodeSnap({ ...s, winner: { player: 7 } }, [])).s.winner, { player: 7 })
})

test('the receiver gets its own movement state at full precision', () => {
  const self = { move: { ...ZERO_MOVE, coyote: 4, buffer: 3, slideWait: 12 }, pos: v(1.2345, 0.0009, -89.9999), vel: v(8.999, -0.767, 0.001), hook: v(12.34567, 30.00123, -7), hookWait: 1.23456, abilityWait: 6.98765, spare: [90, null], buggy: { pos: v(3.3333, 1, 2), vel: v(23.99, 0, 0), yaw: -2.2222 } }
  const out = decodeSnap(addSelf(encodeSnap(snap, events), self))
  close(out.ev, events)
  expect(out.self!.move).toEqual(self.move)
  expect(out.self!.pos.x).toBeCloseTo(1.2345, 5)
  close(out.self, self)
  expect(out.self!.hook!.x).toBeCloseTo(12.34567, 5)
  expect(out.self!.hookWait).toBeCloseTo(1.23456, 6)
  expect(out.self!.spare).toEqual([90, null])
  expect(out.self!.abilityWait).toBeCloseTo(6.98765, 6)
  expect(decodeSnap(addSelf(encodeSnap(snap, []), { ...self, hook: null })).self!.hook).toBe(null)
  expect(out.self!.buggy!.yaw).toBeCloseTo(-2.2222, 5)
  expect(decodeSnap(encodeSnap(snap, [])).self).toBeUndefined()
})

test('a miss far out to sea keeps its direction and does not clamp to a corner', () => {
  const [e] = decodeSnap(encodeSnap(snap, [{ t: 'shot', by: 1, weapon: 'sniper', from: v(170, 20, 0), to: [v(450, 20, 140)] }])).ev
  const to = e.t === 'shot' ? e.to[0] : v(0, 0, 0)
  expect(to.x).toBeCloseTo(327)
  expect((to.x - 170) / to.z).toBeCloseTo(2, 1)
})

test('a busy 8 player snapshot with 8 gadgets fits in 1.5 KB', () => {
  const self = { move: { ...ZERO_MOVE }, pos: v(0, 0, 0), vel: v(0, 0, 0), hook: v(0, 0, 0), hookWait: 1, abilityWait: 1, spare: [120, 48], buggy: { pos: v(0, 0, 0), vel: v(0, 0, 0), yaw: 0 } }
  // Foes, the ball and the mission belong to modes that have no flags, hill or zone.
  const { ball: _, mission: __, ...objective } = snap.objective
  const { byteLength } = addSelf(encodeSnap({ ...snap, foes: [], objective }, [], false), self)
  console.log(`snapshot: ${byteLength} bytes`)
  expect(byteLength).toBeLessThanOrEqual(1500)
})
