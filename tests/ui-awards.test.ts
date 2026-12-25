import { expect, test } from 'vitest'
import { createAwardTracker } from '../src/client/ui/awards.ts'
import type { Player, Snapshot } from '../src/shared/types.ts'

const player = (id: number, name: string, o: Partial<Player> = {}): Player => ({
  spare: {}, id, name, bot: false, team: 1, cls: 'trooper', hook: null, zip: null, hookWait: 0, abilityWait: 0,
  pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false,
  hp: 100, alive: true, weapon: 'rifle', guns: [], ammo: {}, reloading: false, reload: 0, vehicle: null, seat: 0, kills: 0, deaths: 0, score: 0, lastSeq: 0, ...o,
})

test('picks three distinct silly awards from observed snapshots and events', () => {
  const tracker = createAwardTracker()
  const players = [
    player(1, 'Ana', { grounded: false }),
    player(2, 'Marlow', { pos: { x: 100, y: 0, z: 0 } }),
    player(3, 'Pike'),
    player(4, 'Sable'),
  ]
  const view: Snapshot = {
    tick: 1, mapId: 'canyon', mode: 'ffa', phase: 'playing', timeLeft: 60, teamScores: [0, 0, 0], winner: null,
    players, vehicles: [], projectiles: [], pickups: [], gadgets: [], foes: [], build: false, length: 'normal', pieces: [], chaos: null, objective: {},
  }
  for (let i = 0; i < 40; i++) tracker.sample(view, 0.25)
  tracker.events([
    { t: 'kill', by: 2, to: 4, weapon: 'duck' },
    { t: 'kill', by: 2, to: 4, weapon: 'duck' },
    { t: 'kill', by: null, to: 3, weapon: 'fall' },
    { t: 'kill', by: null, to: 3, weapon: 'lava' },
    { t: 'hit', by: 2, to: 1, dmg: 80, head: true, pos: { x: 0, y: 0, z: 0 } },
  ], view)

  const awards = tracker.pick(players, 3)
  expect(awards).toHaveLength(3)
  expect(awards.map((a) => a.id)).toContain('ducks')
  expect(awards.map((a) => a.id)).toContain('falls')
  expect(awards.find((a) => a.id === 'ducks')?.playerName).toBe('Sable')
  expect(awards.find((a) => a.id === 'falls')?.playerName).toBe('Pike')
})

test('returns three fallback awards even with zero match events', () => {
  const tracker = createAwardTracker()
  const awards = tracker.pick([player(1, 'Ana', { kills: 3 }), player(2, 'Marlow', { deaths: 4 }), player(3, 'Pike', { score: 1 })], 3)
  expect(awards).toHaveLength(3)
})
