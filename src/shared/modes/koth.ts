import { goalOf, TICK_RATE } from '../constants.ts'
import type { World } from '../sim.ts'
import type { Team } from '../types.ts'
import type { ModeRules } from './index.ts'

const MOVE_TICKS = 60 * TICK_RATE
/** One point a second while a team holds the hill alone. */
const POINT_TICKS = TICK_RATE
/** Feet may be this far below or above the hill's floor. Slopes and jumps count; the cellar below and the bridge above do not. */
const BELOW = 2.5, ABOVE = 5

export interface KothState {
  hill: number
  /** Tick the hill moves on. */
  moveAt: number
  /** Team alone on the hill, 0 for none or contested. */
  holder: Team
  contested: boolean
  /** Ticks the holder has held it since its last point. */
  hold: number
}

function show(w: World) {
  const h = w.map.hills[w.modeState.koth!.hill]
  if (!h) return
  const s = w.modeState.koth!
  w.objective = { hill: { pos: { ...h.pos }, radius: h.radius, team: s.holder, contested: s.contested } }
}

export const koth: ModeRules = {
  respawns: true,
  start(w) {
    w.modeState.koth = { hill: 0, moveAt: w.tick + MOVE_TICKS, holder: 0, contested: false, hold: 0 }
    show(w)
  },
  tick(w, ev) {
    const { hills } = w.map
    if (!hills.length) return
    const s = w.modeState.koth!
    if (w.tick >= s.moveAt) {
      s.hill = (s.hill + 1) % hills.length
      s.moveAt += MOVE_TICKS
      s.holder = 0; s.contested = false; s.hold = 0
      ev.push({ t: 'objective', text: 'Hill moved', team: 0 })
    }
    const h = hills[s.hill]
    let one = false, two = false
    for (const p of w.players) {
      if (!p.alive || Math.hypot(p.pos.x - h.pos.x, p.pos.z - h.pos.z) > h.radius || p.pos.y < h.pos.y - BELOW || p.pos.y > h.pos.y + ABOVE) continue
      if (p.team === 1) one = true
      else if (p.team === 2) two = true
    }
    const holder: Team = one === two ? 0 : one ? 1 : 2
    const contested = one && two
    if (holder !== s.holder) {
      s.holder = holder; s.hold = 0
      if (holder) ev.push({ t: 'objective', text: `Team ${holder} takes the hill`, team: holder })
    }
    if (contested && !s.contested) ev.push({ t: 'objective', text: 'Hill contested', team: 0 })
    s.contested = contested
    if (s.holder && ++s.hold >= POINT_TICKS) { s.hold = 0; w.teamScores[s.holder]++ }
    show(w)
  },
  onKill(_w, killer) { if (killer) killer.score++ },
  finished: w => Math.max(w.teamScores[1], w.teamScores[2]) >= goalOf('koth', w.length).target,
  winner({ teamScores: [, a, b] }) { return a === b ? null : { team: a > b ? 1 : 2 } },
}
