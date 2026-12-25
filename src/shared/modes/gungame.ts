import { MODES, WEAPONS } from '../constants.ts'
import type { Secret, World } from '../sim.ts'
import type { Player, WeaponId } from '../types.ts'
import type { ModeRules } from './index.ts'

/** Ten-step ladder from easy and steady to hard and silly, ending on air cannon or claws. */
export const GUN_ORDER: readonly WeaponId[] = [
  'rifle', 'smg', 'lmg', 'burst', 'shotgun', 'pistol', 'sniper', 'rocket', 'duck', 'blower',
]
export const FINAL_STEP = GUN_ORDER.length - 1
/** On the final step the player holds the air cannon and can switch to claws to finish. */
export const FINAL_WEAPONS: readonly WeaponId[] = ['blower', 'claws']

export interface GungameState {
  /** Tick each player reached their current step (score), for time tie-breaking. */
  reachedAt: Record<number, number>
}

export function gunsForStep(step: number): WeaponId[] {
  const clamped = Math.max(0, Math.min(FINAL_STEP, step))
  return clamped === FINAL_STEP ? [...FINAL_WEAPONS] : [GUN_ORDER[clamped]]
}

function giveGuns(p: Player, s: Secret, guns: WeaponId[]) {
  p.weapon = guns[0]
  p.ammo = Object.fromEntries(guns.map(g => [g, WEAPONS[g].mag]))
  p.spare = {}
  p.reloading = false
  s.burst = s.click = s.reload = 0
  s.ask = false
}

function inHazard(w: World, p: Player): boolean {
  if (w.map.waterY - p.pos.y > 1.05) return true
  return w.map.lava.some(l => p.pos.y <= l.pos.y + 0.1 && Math.hypot(p.pos.x - l.pos.x, p.pos.z - l.pos.z) < l.radius)
}

function setStep(w: World, p: Player, next: number) {
  const s = (w.modeState.gungame ??= { reachedAt: {} })
  p.score = next
  s.reachedAt[p.id] = w.tick
}

export const gungame: ModeRules = {
  respawns: true,
  gunPickups: false,
  endless: true,
  chaos: false,
  start(w) {
    const reachedAt: Record<number, number> = {}
    for (const p of w.players) reachedAt[p.id] = w.tick
    w.modeState.gungame = { reachedAt }
  },
  tick(w) {
    const s = (w.modeState.gungame ??= { reachedAt: {} })
    for (const p of w.players) {
      if (s.reachedAt[p.id] === undefined) s.reachedAt[p.id] = w.tick
    }
  },
  guns: (_w, p) => gunsForStep(p.score),
  onKill(w, killer, victim) {
    if (!killer) {
      const vNext = Math.max(0, victim.score - 1)
      if (vNext !== victim.score) setStep(w, victim, vNext)
      return
    }
    // Direct melee claws kill demotes the victim by one step.
    const dist = Math.hypot(killer.pos.x - victim.pos.x, killer.pos.y - victim.pos.y, killer.pos.z - victim.pos.z)
    if (killer.weapon === 'claws' && !inHazard(w, victim) && dist <= 6) {
      const vNext = Math.max(0, victim.score - 1)
      if (vNext !== victim.score) setStep(w, victim, vNext)
    }
    const kNext = killer.score + 1
    setStep(w, killer, kNext)
    if (kNext >= MODES.gungame.target) return
    const sec = w.secrets.get(killer.id)
    const guns = gunsForStep(kNext)
    if (sec) {
      if (w.chaos?.kind === 'rockets') sec.kit = { weapon: guns[0], ammo: Object.fromEntries(guns.map(g => [g, WEAPONS[g].mag])), spare: {} }
      else giveGuns(killer, sec, guns)
    }
    if (kNext === FINAL_STEP) {
      w.pending.push({ t: 'objective', text: `${killer.name} is on the final gun!`, team: 0 })
    }
  },
  finished: w => w.players.some(p => p.score >= MODES.gungame.target),
  winner(w) {
    if (!w.players.length) return null
    const best = Math.max(0, ...w.players.map(p => p.score))
    if (best <= 0) return null
    const top = w.players.filter(p => p.score === best)
    if (top.length === 1) return { player: top[0].id }
    const reached = w.modeState.gungame?.reachedAt ?? {}
    top.sort((a, b) => (reached[a.id] ?? Infinity) - (reached[b.id] ?? Infinity))
    const t0 = reached[top[0].id] ?? Infinity
    const t1 = reached[top[1].id] ?? Infinity
    return t0 < t1 ? { player: top[0].id } : null
  },
}
