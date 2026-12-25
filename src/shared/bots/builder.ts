// What bots do about pieces: walk round them, shoot the ones in the way, and now and then build. Only used while building is on.
import { buttonsFor, canBuild, carried, pieceTop, planPiece, rayPiece, rotDir } from '../build.ts'
import { CLASSES, TICK_RATE } from '../constants.ts'
import { eyeOf, type MovingPlayer, type World } from '../sim.ts'
import { rayWorld } from '../space.ts'
import type { Piece, Player, Vec3 } from '../types.ts'
import { flat, wrap, yawTo, type Move } from './legs.ts'

/** Ticks a bot looks for a way round before it starts shooting. */
const PATIENCE = 24
/** `again`: how often one wall is enough for a while. `ramps`: how often it builds its way up. `most`: how many pieces it leaves standing. */
export const HABITS = { again: 0.8, ramps: 0.6, most: 6 }
const WAYS = [0.5, -0.5, 0.9, -0.9, 1.3, -1.3, 1.7, -1.7]

export class Builder {
  /** The piece it wants gone, and since when. */
  breach: { piece: Piece; since: number; until: number } | null = null
  /** Standing on something built. */
  raised = false
  private held = 0
  private side = 0
  private sideUntil = 0
  private climb: { rot: number; to: number; until: number } | null = null
  private rest = 0

  constructor(private readonly random: () => number) {}

  reset() { this.breach = this.climb = null; this.raised = false; this.held = this.side = this.rest = 0 }

  /** Once a tick, before anything else. `lost` is where a target was a moment ago. */
  sense(w: World, p: Player, lost: Vec3 | null) {
    if (this.breach && (w.tick >= this.breach.until || !w.pieces.includes(this.breach.piece))) this.breach = null
    this.raised = rayPiece(w, { x: p.pos.x, y: p.pos.y + 0.5, z: p.pos.z }, { x: 0, y: -1, z: 0 }, 1.1) !== null
    if (!lost || this.breach) return
    const eye = eyeOf(p), x = lost.x - eye.x, y = lost.y + 1 - eye.y, z = lost.z - eye.z, d = Math.hypot(x, y, z) || 1
    const hit = rayPiece(w, eye, { x: x / d, y: y / d, z: z / d }, d)
    if (hit) this.attack(w, hit.piece, 1.5)
  }

  private attack(w: World, piece: Piece, seconds: number) { this.breach = { piece, since: w.tick, until: w.tick + seconds * TICK_RATE } }

  /** Turns a wish to walk somewhere away from pieces, up a ramp, or along one it is building. */
  steer(w: World, p: Player, move: Move) {
    if (this.climb) {
      const d = rotDir(this.climb.rot)
      if (w.tick >= this.climb.until || p.pos.y >= this.climb.to - 0.7) this.climb = null
      else { move.dx = d.x; move.dz = d.z; move.sprint = move.jump = false; move.gaze = { yaw: this.climb.rot * Math.PI / 2, pitch: 0 }; return }
    }
    const len = Math.hypot(move.dx, move.dz)
    if (len < 0.1 || !w.pieces.length) { this.held = 0; return }
    const o = { x: p.pos.x, y: p.pos.y + 0.9, z: p.pos.z }, dx = move.dx / len, dz = move.dz / len
    const hit = rayPiece(w, o, { x: dx, y: 0, z: dz }, 2.4)
    if (hit?.piece.kind === 'ramp') { const up = rotDir(hit.piece.rot); if (up.x * dx + up.z * dz > 0.6) { this.held = 0; return } }
    if (!hit && w.tick >= this.sideUntil) { this.held = 0; return }
    // Stay on one side, or it would dither in the middle.
    const turned = (a: number) => ({ x: dx * Math.cos(a) - dz * Math.sin(a), z: dx * Math.sin(a) + dz * Math.cos(a) })
    const free = (a: number) => { const d = turned(a); return rayWorld(w.map, o, { x: d.x, y: 0, z: d.z }, 2.6) >= 2.6 }
    const ways = w.tick < this.sideUntil ? WAYS.filter(a => Math.sign(a) === this.side) : WAYS
    const a = ways.find(free)
    if (hit && ++this.held > PATIENCE && !this.breach) this.attack(w, hit.piece, 3)
    if (a === undefined) { this.sideUntil = 0; return }
    if (hit) { this.side = Math.sign(a); this.sideUntil = w.tick + 12 }
    const d = turned(a)
    move.dx = d.x * len; move.dz = d.z * len
  }

  /** Buttons to build something with this tick, or 0. */
  build(w: World, p: MovingPlayer, yaw: number, hurt: boolean, threat: Vec3 | null, goal: Vec3 | null): number {
    if (!canBuild(w, p) || !p.grounded || (p.move?.buildWait ?? 0) > 0 || carried(p) < 1) return 0
    if (!this.climb && w.pieces.filter(o => o.owner === p.id).length >= HABITS.most) return 0
    if (this.climb) {
      if (Math.abs(wrap(yaw - this.climb.rot * Math.PI / 2)) > 0.6) return 0
      const plan = planPiece(w, p, this.climb.rot * Math.PI / 2, 0, 'ramp')
      if (plan.why === 'Already built') return 0
      if (plan.why) { this.climb = null; return 0 }
      return buttonsFor('ramp')
    }
    if (w.tick < this.rest) return 0
    // Hurt and in the open: something to hide behind.
    if (hurt && threat && p.hp < CLASSES[p.cls].hp * 0.7 && flat(p.pos, threat) > 6 && Math.abs(wrap(yawTo(threat.x - p.pos.x, threat.z - p.pos.z) - yaw)) < 0.5) {
      this.rest = w.tick + (this.random() < HABITS.again ? 6 : 0.7) * TICK_RATE
      return planPiece(w, p, yaw, 0, 'wall').why === null ? buttonsFor('wall') : 0
    }
    // Where it is going is on a roof right here.
    if (goal && !hurt && carried(p) > 3) {
      const rise = goal.y - p.pos.y, d = flat(p.pos, goal), way = yawTo(goal.x - p.pos.x, goal.z - p.pos.z), rot = Math.round(way / (Math.PI / 2)) & 3
      if (rise < 2.4 || rise > 6.5 || d < rise || d > 11 || Math.abs(wrap(way - rot * Math.PI / 2)) > 0.45) return 0
      this.rest = w.tick + (3 + this.random() * 4) * TICK_RATE
      if (this.random() < HABITS.ramps && planPiece(w, p, rot * Math.PI / 2, 0, 'ramp').why === null) this.climb = { rot, to: goal.y, until: w.tick + 4 * TICK_RATE }
    }
    return 0
  }

  /** What to shoot at when no enemy is in sight: feet of an imaginary one in the middle of the piece. */
  get mark(): Vec3 | null {
    const p = this.breach?.piece
    return p ? { x: p.pos.x, y: p.pos.y + (p.kind === 'floor' ? 0.1 : pieceTop(p) / 2) - 1.05, z: p.pos.z } : null
  }
}
