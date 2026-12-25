// Where bots go in the newer modes. Fighting, health and getting about are the brain's business; a plan only says
// which place matters now. Asked twice a second or so.
import { pitchForward, pitchRight } from '../pitches.ts'
import type { World } from '../sim.ts'
import type { ModeId, Player, Vec3 } from '../types.ts'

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

export const PLANS: Partial<Record<ModeId, Plan>> = { duckball: duckballPlan }
