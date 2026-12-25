// Party chaos: every so often the whole match goes silly for a while. What each kind does lives where it acts:
// moon and speed in movement, bigheads and bumper in combat, rockets here.
import { CHAOS, CHAOS_NAMES, DT, TICK_RATE, WEAPONS } from './constants.ts'
import { random } from './rng.ts'
import type { Kit, Secret, World } from './sim.ts'
import type { ChaosKind, GameEvent, Player } from './types.ts'

const KINDS = Object.keys(CHAOS_NAMES) as ChaosKind[]
/** The end of a match is always played straight. */
const QUIET_SECONDS = 15

function hold(p: Player, s: Secret, kit: Kit) {
  p.weapon = kit.weapon; p.ammo = kit.ammo; p.spare = kit.spare
  p.reloading = false
  s.burst = s.click = 0
  s.ask = false
}

/** Swaps a player's guns for a rocket launcher until the event ends. */
export function armRockets(p: Player, s: Secret) {
  s.kit = { weapon: p.weapon, ammo: p.ammo, spare: p.spare }
  hold(p, s, { weapon: 'rocket', ammo: { rocket: WEAPONS.rocket.mag }, spare: {} })
}

export function endChaos(w: World) {
  w.chaos = null
  for (const p of w.players) {
    const s = w.secrets.get(p.id)!
    if (s.kit) { hold(p, s, s.kit); s.kit = null }
  }
}

export function startChaos(w: World, ev: GameEvent[], kind: ChaosKind) {
  endChaos(w)
  w.chaos = { kind, left: CHAOS.seconds }
  w.lastChaos = kind
  if (kind === 'rockets') for (const p of w.players) if (p.alive) armRockets(p, w.secrets.get(p.id)!)
  ev.push({ t: 'chaos', kind })
}

export function stepChaos(w: World, ev: GameEvent[]) {
  if (w.chaos && (w.chaos.left -= DT) <= 1e-9) endChaos(w)
  if (w.tick < w.chaosAt) return
  w.chaosAt += CHAOS.every * TICK_RATE
  if (w.phaseEnds - w.tick < (CHAOS.seconds + QUIET_SECONDS) * TICK_RATE) return
  const kinds = KINDS.filter(k => k !== w.lastChaos)
  startChaos(w, ev, kinds[Math.floor(random(w) * kinds.length)])
}
