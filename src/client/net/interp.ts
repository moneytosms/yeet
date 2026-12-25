import { DT } from '../../shared/constants.ts'
import type { MovingPlayer } from '../../shared/sim.ts'
import type { Snapshot, Vec3 } from '../../shared/types.ts'

/** Anything that moved further than this between two states teleported (respawn), so do not glide. */
const JUMP = 8

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) })
export const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
export const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

/** From a to b with the speeds at both ends, `seconds` apart: no corners, and never past either end. */
function curve(a: number, b: number, va: number, vb: number, t: number, seconds: number) {
  const d = b - a, hold = (v: number) => (d === 0 || v * d <= 0 ? 0 : Math.sign(d) * Math.min(Math.abs(v * seconds), Math.abs(d) * 3))
  const u = 1 - t
  return a + d * t * t * (3 - 2 * t) + hold(va) * t * u * u - hold(vb) * t * t * u
}

type Moving = { id: number; pos: Vec3; vel?: Vec3; yaw?: number; pitch?: number; alive?: boolean }

function blend<T extends Moving>(from: T[], to: T[], t: number, seconds: number): T[] {
  const before = new Map(from.map((e) => [e.id, e]))
  return to.map((b) => {
    const a = before.get(b.id)
    // Not across a spawn or a teleport.
    if (!a || a.alive !== b.alive || distance(a.pos, b.pos) > JUMP) return { ...b }
    const out = { ...b, pos: lerpVec(a.pos, b.pos, t) }
    // Ticks next to each other are close enough for straight lines.
    if (a.vel && b.vel && seconds > DT * 1.5) for (const k of ['x', 'y', 'z'] as const) out.pos[k] = curve(a.pos[k], b.pos[k], a.vel[k], b.vel[k], t, seconds)
    if (b.vel) out.vel = lerpVec(a.vel!, b.vel, t)
    if (b.yaw !== undefined) out.yaw = lerpAngle(a.yaw!, b.yaw, t)
    if (b.pitch !== undefined) out.pitch = lerp(a.pitch!, b.pitch, t)
    return out
  })
}

/** Movement between a and b; everything discrete comes from b. Returns new objects. */
export function lerpSnapshot(a: Snapshot, b: Snapshot, t: number): Snapshot {
  // A new map or a new match shares nothing with what came before.
  if (a.mapId !== b.mapId || a.mode !== b.mode || (a.phase === 'results' && b.phase === 'playing')) a = b
  const seconds = (b.tick - a.tick) * DT
  const from = a.objective.ball, to = b.objective.ball
  const ball = to && from && distance(from.pos, to.pos) <= JUMP ? { ...to, pos: lerpVec(from.pos, to.pos, t) } : to
  return {
    tick: b.tick, mapId: b.mapId, chaos: b.chaos, mode: b.mode, phase: b.phase, timeLeft: b.timeLeft, teamScores: b.teamScores, winner: b.winner,
    pickups: b.pickups, objective: ball ? { ...b.objective, ball } : b.objective, build: b.build, length: b.length, pieces: b.pieces,
    foes: blend(a.foes, b.foes, t, seconds),
    players: blend(a.players, b.players, t, seconds),
    vehicles: blend(a.vehicles, b.vehicles, t, seconds),
    projectiles: blend(a.projectiles, b.projectiles, t, seconds),
    gadgets: blend(a.gadgets, b.gadgets, t, seconds),
  }
}

/** Longest that anyone is carried on by their speed while news of them is late, seconds. */
const LATE = 0.12
/** Everyone a little further along than the last news of them. */
export function carryOn(s: Snapshot, seconds: number) {
  const t = Math.min(LATE, seconds)
  for (const o of [...s.players, ...s.vehicles, ...s.projectiles]) {
    if ('grounded' in o && (!o.alive || o.vehicle !== null)) continue
    // Whoever is falling may land any moment: better a little high than in the floor.
    o.pos = { x: o.pos.x + o.vel.x * t, y: o.pos.y + Math.max(0, o.vel.y) * t, z: o.pos.z + o.vel.z * t }
  }
}

/** Stairs lift the feet in one go. Drawn, they rise over a few ticks. */
export const footing = (p: MovingPlayer) => p.move?.rise ?? 0

/** What is left of a correction, going to nothing like a door closer: no jump, and no jolt when it starts. */
export class Drift {
  readonly left: Vec3 = { x: 0, y: 0, z: 0 }
  private going: Vec3 = { x: 0, y: 0, z: 0 }
  private at = 0
  add(d: Vec3) { for (const k of ['x', 'y', 'z'] as const) this.left[k] += d[k] }
  clear() { for (const k of ['x', 'y', 'z'] as const) this.left[k] = this.going[k] = 0 }
  /** Moves on to a time in ms. */
  run(now: number) {
    const t = Math.max(0, Math.min(500, now - this.at)) / 1000, k = 16, fade = Math.exp(-k * t)
    this.at = Math.max(this.at, now)
    for (const a of ['x', 'y', 'z'] as const) {
      const push = this.going[a] + k * this.left[a]
      this.left[a] = (this.left[a] + push * t) * fade
      this.going[a] = (this.going[a] - k * push * t) * fade
    }
  }
}
