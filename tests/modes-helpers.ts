import { addPlayer, createWorld, type World } from '../src/shared/sim.ts'
import type { MapDef, ModeId, Player, Team } from '../src/shared/types.ts'
import { TEST_MAP } from './helpers.ts'

/** Flat land with no props, two flags at x -40 and 40 and the given hills. */
export function flatMap(hills: MapDef['hills'] = [{ pos: { x: 0, y: 0, z: 0 }, radius: 5 }]): MapDef {
  return { ...TEST_MAP, radius: 90, heightAt: () => 0, boxes: [], props: [], hills, flags: [{ x: -40, y: 0, z: 0 }, { x: 40, y: 0, z: 0 }] }
}

/** One player per entry in `teams`; team 0 for modes without teams. */
export function world(mode: ModeId, teams: Team[], o: { seed?: number; map?: MapDef } = {}): { w: World; p: Player[] } {
  const w = createWorld({ mode, seed: o.seed ?? 1, map: o.map ?? flatMap() })
  teams.forEach((team, n) => {
    addPlayer(w, { name: `P${n}`, bot: false })
    w.players[n].team = team
  })
  return { w, p: [...w.players] }
}
