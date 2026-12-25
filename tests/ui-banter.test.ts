import { expect, test } from 'vitest'
import { LinePicker, createKillTracker } from '../src/client/ui/banter.ts'
import type { Player, Snapshot } from '../src/shared/types.ts'

const player = (id: number, x: number, z: number): Player => ({
  spare: {}, id, name: `P${id}`, bot: false, team: 1, cls: 'trooper', hook: null, zip: null, hookWait: 0, abilityWait: 0,
  pos: { x, y: 0, z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false,
  hp: 100, alive: true, weapon: 'rifle', guns: [], ammo: {}, reloading: false, reload: 0, vehicle: null, seat: 0, kills: 0, deaths: 0, score: 0, lastSeq: 0,
})
const snap = (players: Player[], gadgets: Snapshot['gadgets'] = []): Snapshot => ({
  tick: 1, mapId: 'volcano', mode: 'ffa', phase: 'playing', timeLeft: 120, teamScores: [0, 0, 0], winner: null,
  players, vehicles: [], projectiles: [], pickups: [], gadgets, foes: [], build: false, length: 'normal', pieces: [], chaos: null, objective: {},
})

test('LinePicker never repeats the same line twice in a row', () => {
  const picker = new LinePicker()
  const pool = ['one', 'two', 'three']
  let prev = ''
  for (let i = 0; i < 20; i++) {
    const next = picker.pick('k', pool, i % 3 === 0 ? 0 : 0)
    expect(next).not.toBe(prev)
    prev = next
  }
})

test('classifies duck, lava, turret, bomb, roof shove, decoy, long shot and revenge', () => {
  let t = 0
  const tracker = createKillTracker(() => t)
  const names = (id: number) => id === 1 ? 'Ana' : id === 2 ? 'Pike' : 'Sable'
  const view = snap([player(1, 0, 0), player(2, 80, 0), player(3, 2, 0)])

  expect(tracker.feed([{ t: 'kill', by: 1, to: 2, weapon: 'duck' }], view, names)[0].kind).toBe('duck')
  expect(tracker.feed([{ t: 'kill', by: null, to: 2, weapon: 'lava' }], view, names)[0].kind).toBe('lava')
  expect(tracker.feed([{ t: 'kill', by: 1, to: 2, weapon: 'turret' }], view, names)[0].kind).toBe('turret')
  expect(tracker.feed([{ t: 'kill', by: 1, to: 2, weapon: 'bomb' }], view, names)[0].kind).toBe('bomb')

  // Shoved off a roof/cliff into fall death
  view.players[0].weapon = 'blower'
  tracker.feed([{ t: 'hit', by: 1, to: 3, dmg: 0, head: false, pos: { x: 2, y: 0, z: 0 } }], view, names)
  t += 1500
  const roof = tracker.feed([{ t: 'kill', by: null, to: 3, weapon: 'fall' }], view, names)[0]
  expect(roof.kind).toBe('roof')
  expect(roof.by).toBe(1)

  // Decoy pop followed by nearby kill
  const decoyView = snap([player(1, 0, 0), player(2, 3, 0)], [{ id: 9, kind: 'decoy', owner: 1, team: 1, pos: { x: 3, y: 0, z: 0 }, yaw: 0, hp: 10, left: 5 }])
  tracker.feed([{ t: 'gone', kind: 'decoy', pos: { x: 3, y: 0, z: 0 } }], decoyView, names)
  t += 200
  expect(tracker.feed([{ t: 'kill', by: 1, to: 2, weapon: 'bomb' }], decoyView, names)[0].kind).toBe('decoy')

  // Long-range shot (>= 50 m)
  const long = tracker.feed([{ t: 'kill', by: 1, to: 2, weapon: 'sniper' }], view, names)[0]
  expect(long.kind).toBe('long')
  expect(long.shout).toMatch(/80 m/)

  // Revenge
  tracker.feed([{ t: 'kill', by: 3, to: 1, weapon: 'rifle' }], view, names)
  expect(tracker.feed([{ t: 'kill', by: 1, to: 3, weapon: 'rifle' }], view, names)[0].kind).toBe('revenge')
})

test('consecutive silly kills of the same kind never emit the exact same shout', () => {
  const tracker = createKillTracker(() => 1000)
  const view = snap([player(1, 0, 0), player(2, 4, 0)])
  const names = (id: number) => id === 1 ? 'Ana' : 'Pike'
  let prev = ''
  for (let i = 0; i < 8; i++) {
    const k = tracker.feed([{ t: 'kill', by: 1, to: 2, weapon: 'duck' }], view, names)[0]
    expect(k.shout).not.toBe(prev)
    prev = k.shout!
  }
})
