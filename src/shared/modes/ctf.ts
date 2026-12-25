import { goalOf, TICK_RATE } from '../constants.ts'
import { floorBelow } from '../gadgets.ts'
import { baseOf } from '../pitches.ts'
import type { World } from '../sim.ts'
import type { Objective, Player, Team, Vec3 } from '../types.ts'
import type { ModeRules } from './index.ts'

const RETURN_TICKS = 15 * TICK_RATE
/** Horizontal reach for touching a flag. */
const REACH = 1.6
/** And up or down: enough to catch a flag with a jump, not from the floor above. */
const REACH_UP = 2.5

export interface CtfState {
  /** Tick each dropped flag goes home, by flag index. */
  back: [number, number]
}

type Flag = NonNullable<Objective['flags']>[number]

const flags = (w: World): Flag[] => w.objective.flags!
const near = (p: Player, at: Vec3) => Math.hypot(p.pos.x - at.x, p.pos.z - at.z) <= REACH && Math.abs(p.pos.y - at.y) <= REACH_UP
/** Index of the flag this player carries, or -1. Index 0 is team 1's flag, 1 is team 2's. */
const carried = (w: World, p: Player) => flags(w).findIndex(f => f.carrier === p.id)

function home(w: World, i: number) {
  const f = flags(w)[i]
  f.carrier = null; f.home = true; f.pos = { ...baseOf(w, (i + 1) as Team) }
}

export const ctf: ModeRules = {
  respawns: true,
  start(w) {
    w.modeState.ctf = { back: [0, 0] }
    w.objective = { flags: ([1, 2] as const).map(team => ({ pos: { ...baseOf(w, team) }, carrier: null, home: true })) }
  },
  tick(w, ev) {
    const s = w.modeState.ctf!
    for (let i = 0; i < 2; i++) {
      const f = flags(w)[i], team = (i + 1) as Team
      if (f.carrier === null) {
        if (!f.home && w.tick >= s.back[i]) {
          home(w, i)
          ev.push({ t: 'objective', text: `Team ${team} flag returned`, team })
        }
        continue
      }
      const carrier = w.players.find(p => p.id === f.carrier)
      if (carrier?.alive) { f.pos = { ...carrier.pos }; continue }
      // Dropped where the carrier died or left, down to the floor if that was in the air.
      const at = carrier?.pos ?? f.pos
      f.pos = { ...at, y: Math.min(at.y, floorBelow(w.map, { ...at, y: at.y + 0.1 }).y) }
      f.carrier = null; f.home = false; s.back[i] = w.tick + RETURN_TICKS
      ev.push({ t: 'objective', text: `Team ${team} flag dropped`, team })
    }
    for (const p of w.players) {
      if (!p.alive || p.team === 0) continue
      for (let j = 0; j < 2; j++) {
        const f = flags(w)[j], team = (j + 1) as Team
        if (!near(p, f.pos)) continue
        if (p.team === team) {
          if (!f.home && f.carrier === null) {
            home(w, j)
            ev.push({ t: 'objective', text: `Team ${team} flag returned`, team })
          } else if (f.home && carried(w, p) === 1 - j) {
            const theirs = 1 - j
            home(w, theirs)
            w.teamScores[p.team]++
            p.score++
            ev.push({ t: 'objective', text: `Team ${p.team} scores`, team: p.team })
          }
        } else if (f.carrier === null && carried(w, p) < 0) {
          f.carrier = p.id; f.home = false
          ev.push({ t: 'objective', text: `Team ${team} flag taken`, team: p.team })
        }
      }
    }
    w.objective = { flags: flags(w).map(f => ({ pos: { ...f.pos }, carrier: f.carrier, home: f.home })) }
  },
  onKill(_w, killer) { if (killer) killer.score++ },
  canDrive: (w, p) => carried(w, p) < 0,
  finished: w => Math.max(w.teamScores[1], w.teamScores[2]) >= goalOf('ctf', w.length).target,
  winner({ teamScores: [, a, b] }) { return a === b ? null : { team: a > b ? 1 : 2 } },
}
