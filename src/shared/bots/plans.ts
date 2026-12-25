// Where bots go in the newer modes. Fighting, health and getting about are the brain's business; a plan only says
// which place matters now. Asked twice a second or so.
import { TICK_RATE } from '../constants.ts'
import { pitchForward, pitchRight } from '../pitches.ts'
import type { World } from '../sim.ts'
import type { ModeId, Player, Vec3 } from '../types.ts'
import { navFor } from './nav.ts'

/** Null leaves it to the brain, which hunts and roams. `seconds` is how long to stick with it. */
export type Plan = (w: World, p: Player) => { at: Vec3; seconds: number } | null

const duckballPlan: Plan = (w, p) => {
  const ball = w.objective.ball
  if (!ball || p.team === 0) return null
  // Attack goal: team 1 attacks goals[0], team 2 attacks goals[1].
  const attack = ball.goals[p.team - 1]
  const defend = ball.goals[2 - p.team]
  const mates = w.players.filter(q => q.team === p.team && q.alive)
  const keeper = mates.reduce((best, q) => (q.id < best.id ? q : best), mates[0])

  // Buggies ram straight through the ball towards the enemy goal!
  if (p.vehicle !== null && p.seat === 0) {
    const dx = ball.pos.x - attack.pos.x, dz = ball.pos.z - attack.pos.z
    const d = Math.hypot(dx, dz) || 1
    return {
      at: { x: ball.pos.x + (dx / d) * 1.5, y: ball.pos.y, z: ball.pos.z + (dz / d) * 1.5 },
      seconds: 0.5,
    }
  }

  // One goalkeeper per team: hold ~3 m in front of our own goal, tracking the ball loosely.
  if (p === keeper && mates.length >= 2) {
    const out = pitchForward(defend.yaw), right = pitchRight(defend.yaw)
    const dBall = Math.hypot(ball.pos.x - defend.pos.x, ball.pos.z - defend.pos.z)
    // Rush out to clear if the ball is right on our doorstep.
    if (dBall > 11) {
      const lat = (ball.pos.x - defend.pos.x) * right.x + (ball.pos.z - defend.pos.z) * right.z
      const shift = Math.max(-defend.width * 0.32, Math.min(defend.width * 0.32, lat * 0.52))
      return {
        at: {
          x: defend.pos.x + out.x * 3.0 + right.x * shift,
          y: defend.pos.y,
          z: defend.pos.z + out.z * 3.0 + right.z * shift,
        },
        seconds: 0.5,
      }
    }
  }

  // Attackers approach from behind the ball along the exact line to the enemy goal (never own-goal!).
  const ax = attack.pos.x - ball.pos.x, az = attack.pos.z - ball.pos.z
  const aLen = Math.hypot(ax, az) || 1
  const dirX = ax / aLen, dirZ = az / aLen
  const perpX = -dirZ, perpZ = dirX
  const toPlayer = (p.pos.x - ball.pos.x) * dirX + (p.pos.z - ball.pos.z) * dirZ
  const latOff = (p.pos.x - ball.pos.x) * perpX + (p.pos.z - ball.pos.z) * perpZ
  const distBall = Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z)

  // Farthest attacker hangs slightly forward in the attacking channel for rebounds & finishes.
  const attackers = mates.filter(q => q !== keeper || mates.length < 2)
  if (attackers.length >= 3) {
    const sorted = [...attackers].sort((a, b) =>
      Math.hypot(a.pos.x - ball.pos.x, a.pos.z - ball.pos.z) - Math.hypot(b.pos.x - ball.pos.x, b.pos.z - ball.pos.z))
    if (p === sorted[sorted.length - 1] && distBall > 9) {
      return {
        at: { x: ball.pos.x + dirX * 12, y: attack.pos.y, z: ball.pos.z + dirZ * 12 },
        seconds: 0.45,
      }
    }
  }

  // If currently in front of the ball (between ball and enemy goal), swing around the side first.
  if (toPlayer > 0.3 && distBall < 15) {
    const side = latOff >= 0 ? 1 : -1
    return {
      at: {
        x: ball.pos.x - dirX * 3.8 + perpX * side * 3.8,
        y: ball.pos.y,
        z: ball.pos.z - dirZ * 3.8 + perpZ * side * 3.8,
      },
      seconds: 0.3,
    }
  }

  // Once nicely aligned behind the ball, charge straight through it towards the goal!
  if (toPlayer < -0.25 && Math.abs(latOff) < 3.0 && distBall < 12) {
    return {
      at: { x: ball.pos.x + dirX * 6.0, y: ball.pos.y, z: ball.pos.z + dirZ * 6.0 },
      seconds: 0.3,
    }
  }
  const behind = distBall > 20 ? 3.2 : 2.8
  return { at: { x: ball.pos.x - dirX * behind, y: ball.pos.y, z: ball.pos.z - dirZ * behind }, seconds: 0.3 }
}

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
  duckball: duckballPlan,
  gungame: gungamePlan,
  infection: infectionPlan,
}
