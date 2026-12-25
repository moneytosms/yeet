// Where bots go in the newer modes. Fighting, health and getting about are the brain's business; a plan only says
// which place matters now. Asked twice a second or so.
import { TICK_RATE } from '../constants.ts'
import type { World } from '../sim.ts'
import type { ModeId, Player, Vec3 } from '../types.ts'
import { navFor } from './nav.ts'

/** Null leaves it to the brain, which hunts and roams. `seconds` is how long to stick with it. */
export type Plan = (w: World, p: Player) => { at: Vec3; seconds: number } | null

function nearest(from: Player, list: Player[]): Player | null {
  let best: Player | null = null, top = Infinity
  for (const q of list) {
    const d = Math.hypot(q.pos.x - from.pos.x, q.pos.z - from.pos.z) + Math.abs(q.pos.y - from.pos.y) * 1.4
    if (d < top) { top = d; best = q }
  }
  return best
}

function gungamePlan(w: World, p: Player): { at: Vec3; seconds: number } | null {
  const foes = w.players.filter(q => q !== p && q.alive)
  if (!foes.length) return null
  const close = nearest(p, foes)!
  return { at: { ...close.pos }, seconds: p.weapon === 'claws' || p.weapon === 'blower' ? 1 : 2 }
}

function infectionPlan(w: World, p: Player): { at: Vec3; seconds: number } | null {
  const nav = navFor(w.map)
  if (p.team === 1) {
    // Infected: chase survivors directly when close, flank from the side when far.
    const survivors = w.players.filter(q => q.alive && q.team === 2)
    if (!survivors.length) return null
    // Spread across targets slightly by id so infected do not form a single conga line.
    const ordered = [...survivors].sort((a, b) =>
      Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z))
    const target = ordered[Math.min(ordered.length - 1, p.id % Math.min(2, ordered.length))]
    const dx = target.pos.x - p.pos.x, dz = target.pos.z - p.pos.z, d = Math.hypot(dx, dz)
    if (d > 14 && p.id % 2 === 1) {
      const side = ((Math.floor(w.tick / (4 * TICK_RATE)) + p.id) % 2 === 0 ? 1 : -1) * 9
      const ux = -dz / d, uz = dx / d
      const fx = target.pos.x + ux * side, fz = target.pos.z + uz * side
      const node = nav.nodeAt(fx, fz, target.pos.y + 4)
      if (nav.open(node)) return { at: nav.point(node), seconds: 1.5 }
    }
    return { at: { ...target.pos }, seconds: 1.2 }
  }

  // Survivors: gather at high places and keep rotating so they never camp still.
  const infected = w.players.filter(q => q.alive && q.team === 1)
  const perches = nav.perches
  if (!perches.length) return null
  const sorted = [...perches].sort((a, b) => nav.floor[b] - nav.floor[a])
  const highBand = sorted.slice(0, Math.max(4, Math.ceil(sorted.length * 0.35)))
  const rot = Math.floor(w.tick / (7 * TICK_RATE))
  let best: Vec3 | null = null, top = -Infinity
  for (let i = 0; i < Math.min(8, highBand.length); i++) {
    const idx = (rot * 3 + p.id * 5 + i * 7) % highBand.length
    const spot = nav.point(highBand[idx])
    const foe = infected.length ? Math.min(...infected.map(q => Math.hypot(q.pos.x - spot.x, q.pos.z - spot.z))) : 40
    const dist = Math.hypot(p.pos.x - spot.x, p.pos.z - spot.z)
    const score = spot.y * 1.4 + Math.min(foe, 45) * 0.7 - dist * 0.15
    if (score > top) { top = score; best = spot }
  }
  return best ? { at: best, seconds: 3.5 } : null
}

export const PLANS: Partial<Record<ModeId, Plan>> = {
  gungame: gungamePlan,
  infection: infectionPlan,
}
