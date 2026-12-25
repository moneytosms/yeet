import { goalOf } from '../constants.ts'
import type { ModeRules } from './index.ts'

export const ffa: ModeRules = {
  respawns: true,
  onKill(_w, killer) { if (killer) killer.score++ },
  finished: w => w.players.some(p => p.score >= goalOf('ffa', w.length).target),
  winner(w) {
    const best = Math.max(0, ...w.players.map(p => p.score))
    const top = w.players.filter(p => p.score === best)
    return best > 0 && top.length === 1 ? { player: top[0].id } : null
  },
}
