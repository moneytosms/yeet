import { MODES } from '../constants.ts'
import type { ModeRules } from './index.ts'

export const tdm: ModeRules = {
  respawns: true,
  onKill(w, killer) {
    if (!killer) return
    killer.score++
    w.teamScores[killer.team]++
  },
  finished: w => Math.max(w.teamScores[1], w.teamScores[2]) >= MODES.tdm.target,
  winner({ teamScores: [, a, b] }) { return a === b ? null : { team: a > b ? 1 : 2 } },
}
