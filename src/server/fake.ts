// A tiny stand-in simulation for network tests and `wrangler dev src/server/fakeWorker.ts`. Not shipped.
import { DT, MATCH_SECONDS, PLAYER } from '../shared/constants.ts'
import { ISLAND } from '../shared/map.ts'
import type { World } from '../shared/sim.ts'
import type { Input, Player } from '../shared/types.ts'
import type { Sim } from './sim.ts'

export const fakeSim: Sim = {
  map: ISLAND,
  createWorld: ({ mode, seed, map }) => ({
    map, rng: seed, tick: 0, mode, phase: 'playing', timeLeft: MATCH_SECONDS, teamScores: [0, 0, 0], winner: null,
    players: [], vehicles: [], projectiles: [], objective: {},
    pickups: Array.from({ length: 12 }, (_, id) => ({ id, kind: 'health' as const, pos: { x: id * 3, y: 0, z: -8 }, available: true })),
  }) as unknown as World,
  addPlayer(w, { name, bot }) {
    const id = w.rng++ % 60000
    w.players.push({
      id, name, bot, team: 0, pos: { x: w.players.length * 2 - 7, y: 0, z: 10 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0,
      grounded: true, sliding: false, hp: PLAYER.hp, alive: true, weapon: 'rifle', ammo: { rifle: 30 }, reloading: false,
      vehicle: null, seat: 0, kills: 0, deaths: 0, score: 0, lastSeq: 0,
    })
    return id
  },
  removePlayer(w, id) { w.players = w.players.filter((p) => p.id !== id) },
  setMode(w, mode) { w.mode = mode },
  movePlayer(p, i) {
    const player = p as Player
    const sin = Math.sin(i.yaw), cos = Math.cos(i.yaw)
    player.vel = { x: (cos * i.moveX - sin * i.moveZ) * PLAYER.walk, y: 0, z: (-sin * i.moveX - cos * i.moveZ) * PLAYER.walk }
    player.pos = { x: player.pos.x + player.vel.x * DT, y: player.pos.y, z: player.pos.z + player.vel.z * DT }
    player.yaw = i.yaw
    player.pitch = i.pitch
  },
  step(w: World, inputs: Map<number, Input>) {
    w.tick++
    w.timeLeft = Math.max(0, w.timeLeft - DT)
    for (const p of w.players) {
      const i = inputs.get(p.id)
      if (!i) continue
      fakeSim.movePlayer(p, i, w.map)
      p.lastSeq = i.seq
    }
    return []
  },
  createBot: () => ({ think: (w) => ({ seq: 0, moveX: 0, moveZ: 1, yaw: w.tick / 60, pitch: 0, buttons: 0, viewTick: w.tick }) }),
}
