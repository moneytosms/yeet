import type { Snapshot, Vec3 } from '../../shared/types.ts'

/** Anything that moved further than this between two states teleported (respawn), so do not glide. */
const JUMP = 8

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) })
export const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
export const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

type Moving = { id: number; pos: Vec3; vel?: Vec3; yaw?: number; pitch?: number; alive?: boolean }

function blend<T extends Moving>(from: T[], to: T[], t: number): T[] {
  const before = new Map(from.map((e) => [e.id, e]))
  return to.map((b) => {
    const a = before.get(b.id)
    // Not across a spawn or a teleport.
    if (!a || a.alive !== b.alive || distance(a.pos, b.pos) > JUMP) return { ...b }
    const out = { ...b, pos: lerpVec(a.pos, b.pos, t) }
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
  const from = a.objective.ball, to = b.objective.ball
  const ball = to && from && distance(from.pos, to.pos) <= JUMP ? { ...to, pos: lerpVec(from.pos, to.pos, t) } : to
  return {
    tick: b.tick, mapId: b.mapId, chaos: b.chaos, mode: b.mode, phase: b.phase, timeLeft: b.timeLeft, teamScores: b.teamScores, winner: b.winner,
    pickups: b.pickups, objective: ball ? { ...b.objective, ball } : b.objective, build: b.build, length: b.length, pieces: b.pieces,
    foes: blend(a.foes, b.foes, t),
    players: blend(a.players, b.players, t),
    vehicles: blend(a.vehicles, b.vehicles, t),
    projectiles: blend(a.projectiles, b.projectiles, t),
    gadgets: blend(a.gadgets, b.gadgets, t),
  }
}
