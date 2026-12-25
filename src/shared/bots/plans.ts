// Where bots go in the newer modes. Fighting, health and getting about are the brain's business; a plan only says
// which place matters now. Asked twice a second or so.
import { TICK_RATE } from '../constants.ts'
import { getPitch, pitchForward, pitchRight } from '../pitches.ts'
import type { World } from '../sim.ts'
import type { ModeId, Player, Vec3 } from '../types.ts'
import { INFECTED_TEAM, lag } from '../modes/infection.ts'
import { navFor, type Nav } from './nav.ts'

/** Null leaves it to the brain, which hunts and roams. `seconds` is how long to stick with it, `foes` where it thinks enemies are. */
export type Plan = (w: World, p: Player, foes?: Vec3[]) => { at: Vec3; seconds: number } | null

const duckballPlan: Plan = (w, p) => {
  const ball = w.objective.ball
  if (!ball || p.team === 0) return null
  // Attack goal: team 1 attacks goals[0], team 2 attacks goals[1].
  const attack = ball.goals[p.team - 1]
  const defend = ball.goals[2 - p.team]
  const mates = w.players.filter(q => q.team === p.team && q.alive).sort((a, b) => a.id - b.id)
  const keeper = mates[0]
  const striker = mates.length >= 3 ? mates[mates.length - 1] : null

  // Buggies ram straight through the ball towards the enemy goal!
  if (p.vehicle !== null && p.seat === 0) {
    const dx = ball.pos.x - attack.pos.x, dz = ball.pos.z - attack.pos.z
    const d = Math.hypot(dx, dz) || 1
    return {
      at: { x: ball.pos.x + (dx / d) * 1.5, y: ball.pos.y, z: ball.pos.z + (dz / d) * 1.5 },
      seconds: 0.4,
    }
  }

  // One stays back: goalkeeper in front of own goal, tracks ball laterally (rushes out if right on doorstep).
  if (p === keeper && mates.length >= 2) {
    const out = pitchForward(defend.yaw), right = pitchRight(defend.yaw)
    const dBall = Math.hypot(ball.pos.x - defend.pos.x, ball.pos.z - defend.pos.z)
    if (dBall > 10) {
      const lat = (ball.pos.x - defend.pos.x) * right.x + (ball.pos.z - defend.pos.z) * right.z
      const shift = Math.max(-defend.width * 0.35, Math.min(defend.width * 0.35, lat * 0.55))
      return {
        at: {
          x: defend.pos.x + out.x * 3.5 + right.x * shift,
          y: defend.pos.y,
          z: defend.pos.z + out.z * 3.5 + right.z * shift,
        },
        seconds: 0.4,
      }
    }
  }

  // One waits in front of the enemy goal for rebounds & tap-ins (charges in whenever the ball is in their half!).
  if (p === striker) {
    const out = pitchForward(attack.yaw), right = pitchRight(attack.yaw)
    const dAttack = Math.hypot(ball.pos.x - attack.pos.x, ball.pos.z - attack.pos.z)
    if (dAttack > 22) {
      const lat = (ball.pos.x - attack.pos.x) * right.x + (ball.pos.z - attack.pos.z) * right.z
      const shift = Math.max(-attack.width * 0.38, Math.min(attack.width * 0.38, lat * 0.6))
      return {
        at: {
          x: attack.pos.x + out.x * 9.0 + right.x * shift,
          y: attack.pos.y,
          z: attack.pos.z + out.z * 9.0 + right.z * shift,
        },
        seconds: 0.35,
      }
    }
  }

  // Attackers line up behind the ball, then sprint through it or blow it aimed at the goal!
  const ax = attack.pos.x - ball.pos.x, az = attack.pos.z - ball.pos.z
  const aLen = Math.hypot(ax, az) || 1
  const dirX = ax / aLen, dirZ = az / aLen
  const perpX = -dirZ, perpZ = dirX
  const toPlayer = (p.pos.x - ball.pos.x) * dirX + (p.pos.z - ball.pos.z) * dirZ
  const latOff = (p.pos.x - ball.pos.x) * perpX + (p.pos.z - ball.pos.z) * perpZ
  const distBall = Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z)

  // Clamp any attacker waypoint inside the closed pitch walls so bots never try to stand behind a corner barrier.
  const pitch = getPitch(w.map)
  const pf = pitchForward(pitch.yaw), pr = pitchRight(pitch.yaw)
  const inside = (x: number, z: number): Vec3 => {
    const dx = x - pitch.center.x, dz = z - pitch.center.z
    const u = Math.max(-pitch.length / 2 + 2.5, Math.min(pitch.length / 2 - 2.5, dx * pf.x + dz * pf.z))
    const v = Math.max(-pitch.width / 2 + 2.5, Math.min(pitch.width / 2 - 2.5, dx * pr.x + dz * pr.z))
    return { x: pitch.center.x + pf.x * u + pr.x * v, y: ball.pos.y, z: pitch.center.z + pf.z * u + pr.z * v }
  }

  // If currently far past the ball, swing slightly round; inside a corner, scoop straight toward goal!
  if (toPlayer > 0.2 && distBall < 14) {
    const side = latOff >= 0 ? 1 : -1
    return { at: inside(ball.pos.x - dirX * 3.2 + perpX * side * 3.2, ball.pos.z - dirZ * 3.2 + perpZ * side * 3.2), seconds: 0.25 }
  }
  if (toPlayer < -0.2 && Math.abs(latOff) < 3.4 && distBall < 12) {
    return { at: inside(ball.pos.x + dirX * 6.0, ball.pos.z + dirZ * 6.0), seconds: 0.25 }
  }
  const behind = distBall > 16 ? 2.8 : 2.2
  return { at: inside(ball.pos.x - dirX * behind, ball.pos.z - dirZ * behind), seconds: 0.25 }
}

/** The higher part of a map's lookouts, highest first. */
const heights = new WeakMap<Nav, number[]>()
export function highBand(nav: Nav): number[] {
  let band = heights.get(nav)
  if (!band) heights.set(nav, band = [...nav.perches].sort((a, b) => nav.floor[b] - nav.floor[a]).slice(0, Math.max(4, Math.ceil(nav.perches.length * 0.35))))
  return band
}

/** Survivors come out to play once the horde is this many behind. */
export const BOLD = 0.05

/** The place of the moment, which anyone who knows the map would try when there is nobody to be seen. */
export const meeting = (w: World): Vec3 => w.map.hills[Math.floor(w.tick / (30 * TICK_RATE)) % w.map.hills.length].pos

/** Survivors keep to high places in two groups and move on now and then. The infected hunt like anyone, only closer. */
const infectionPlan: Plan = (w, p, foes = []) => {
  const nav = navFor(w.map), band = highBand(nav)
  if (p.team === INFECTED_TEAM || !band.length) return null
  // With the horde far behind they grow bold: at it when there is one about, else out in the middle of the map to meet it.
  if (lag(w) > BOLD) return foes.length || !w.map.hills.length ? null : { at: meeting(w), seconds: 6 }
  const turn = Math.floor(w.tick / (30 * TICK_RATE)), group = p.id % 2
  let best: Vec3 | null = null, top = -Infinity
  for (let k = 0; k < 24; k++) {
    // The same spots for the whole group, so that it stays one.
    const spot = nav.point(band[(Math.imul(turn * 48 + group * 24 + k + 1, 0x9e3779b1) >>> 0) % band.length])
    const foe = foes.length ? Math.min(...foes.map(q => Math.hypot(q.x - spot.x, q.z - spot.z))) : 40
    const score = spot.y * 0.35 + Math.min(foe, 45) * 0.7 - Math.hypot(p.pos.x - spot.x, p.pos.z - spot.z) * 0.5
    if (score > top) { top = score; best = spot }
  }
  return best && { at: best, seconds: 3.5 }
}

function nearest(from: Player, list: Player[]): Player | null {
  let best: Player | null = null, top = Infinity
  for (const q of list) {
    const d = Math.hypot(q.pos.x - from.pos.x, q.pos.z - from.pos.z) + Math.abs(q.pos.y - from.pos.y) * 1.4
    if (d < top) { top = d; best = q }
  }
  return best
}

/** Does the job at hand, and stays with the people: whoever is furthest from being useful alone follows the closest human. */
function missionPlan(w: World, p: Player): { at: Vec3; seconds: number } | null {
  const m = w.objective.mission
  if (!m?.goal) return null
  const nav = navFor(w.map), { goal, things = [] } = m, team = w.players.filter(q => q.alive), rank = team.indexOf(p)
  const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z)
  const round = (at: Vec3, r: number, a: number): { at: Vec3; seconds: number } => {
    const node = nav.nodeAt(at.x + Math.cos(a) * r, at.z + Math.sin(a) * r, at.y + 3)
    return { at: nav.open(node) && Math.abs(nav.floor[node] - at.y) < 6 ? nav.point(node) : at, seconds: 1.5 }
  }
  /** Drifts round, so that nobody stands still. */
  const angle = rank * 6.283 / Math.max(1, team.length) + Math.floor(w.tick / (4 * TICK_RATE)) * 0.9
  const keys = things.filter(t => t.kind === 'key'), mine = keys.some(k => k.carrier === p.id)
  if (mine) return { at: goal.pos, seconds: 2 }
  const human = nearest(p, team.filter(q => !q.bot && q !== p))
  if (human && flat(human.pos, p.pos) > 12 && (rank % 2 === 0 ? flat(human.pos, goal.pos) > 25 : flat(human.pos, p.pos) > 60)) return { at: { ...human.pos }, seconds: 1.5 }
  if (keys.length) {
    const loose = keys.filter(k => k.carrier === null).sort((a, b) => flat(a.pos, p.pos) - flat(b.pos, p.pos))
    if (!loose.length) { const k = keys[rank % keys.length], q = team.find(q => q.id === k.carrier); return round(q?.pos ?? goal.pos, 4, angle) }
    // Two by two: nobody goes alone.
    const all = keys.filter(k => k.carrier === null)
    return { at: all[Math.floor(rank / 2) % all.length].pos, seconds: 2 }
  }
  const boss = w.foes.find(f => f.kind === 'boss')
  if (boss) return round(boss.pos, 15, Math.atan2(Math.cos(boss.yaw), Math.sin(boss.yaw)) + ((rank + 0.5) / team.length - 0.5) * 2.6)
  const cart = things.find(t => t.kind === 'cart')
  if (cart) return round(cart.pos, 4, angle)
  return round(goal.pos, w.foes.some(f => f.kind === 'nest') ? 9 : goal.radius * 0.6, angle)
}

export const PLANS: Partial<Record<ModeId, Plan>> = {
  duckball: duckballPlan,
  infection: infectionPlan,
  missions: missionPlan,
}
