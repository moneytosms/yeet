// Quiet help with aiming, for every device. It only ever eases or follows what the player is already doing: a crosshair
// left alone stays where it is.
import { HELP, PLAYER } from '../../shared/constants.ts'
import { canSee } from '../../shared/space.ts'
import { Button, type GameEvent, type MapDef, type Player, type Vec3 } from '../../shared/types.ts'
import { eyeOf } from './logic.ts'

export type Device = 'mouse' | 'touch' | 'pad'
const DEG = Math.PI / 180
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k) }

/** The most each device gets: share of the look speed taken off over a target, and share of a target's movement followed. */
const MOST: Record<Device, number> = { mouse: 0.12, touch: 0.45, pad: 0.45 }
/** Angle of the bullet help at full setting. */
const BULLETS: Record<Device, number> = { mouse: HELP.angles[2], touch: HELP.angles[3], pad: HELP.angles[3] }
/** Nobody further than this from the crosshair is ever helped with. */
const CONE = 3.5 * DEG, RANGE = 90
/** Past the edge of a body, help fades out over this angle plus a share of the body's own width. */
const RIM = 0.7 * DEG
/** Share of the way a sight being raised on a touch screen moves over to somebody within SNAP, and seconds it takes. */
const SNAP = 3 * DEG, SNAP_SHARE = 0.5, SNAP_SECONDS = 0.12
/** Fastest target the view follows, radians a second. */
const FASTEST = 2.5

/** Share of shots that hit: up to the first number somebody gets all the help, from the second on only `LEAST` of it. */
const FORM = { poor: 0.3, fine: 0.48, start: 0.3, memory: 1 / 40 }, LEAST = 0.35

/** The input bits that ask the server for bullet help. `setting` is 0 to 1. */
export function helpBits(device: Device, setting: number): number {
  const want = BULLETS[device] * Math.min(1, setting), far = HELP.angles.map((a) => Math.abs(a - want)), level = far.indexOf(Math.min(...far))
  return (level & 1 ? Button.HelpA : 0) | (level & 2 ? Button.HelpB : 0)
}

export interface Mark { id: number; /** Turn to the closest part of the body: 0, 0 when the crosshair is on it. */ dy: number; dp: number; off: number; /** Half its width as an angle. */ wide: number; dist: number }

/** The visible enemy closest to a line of sight. `keep` is preferred while it is still about as close. */
export function markOf(from: Vec3, yaw: number, pitch: number, players: Player[], self: Player, map: MapDef, keep?: number): Mark | null {
  let best: Mark | null = null, top = CONE
  for (const p of players) {
    if (p.id === self.id || !p.alive || (self.team !== 0 && p.team === self.team)) continue
    const x = p.pos.x - from.x, z = p.pos.z - from.z, flat = Math.hypot(x, z), high = p.sliding ? 1.1 : PLAYER.height - 0.1
    if (flat > RANGE || flat < 0.6) continue
    const wide = Math.atan(PLAYER.radius / flat), dyaw = wrap(Math.atan2(-x, -z) - yaw)
    const low = Math.atan2(p.pos.y + 0.15 - from.y, flat), up = Math.atan2(p.pos.y + high - from.y, flat)
    const dy = Math.sign(dyaw) * Math.max(0, Math.abs(dyaw) - wide), dp = pitch < low ? low - pitch : pitch > up ? up - pitch : 0
    const off = Math.hypot(dy * Math.cos(pitch), dp)
    if (off > CONE) continue
    const rank = off + Math.abs(dyaw) * 0.1 - (p.id === keep ? 0.5 * DEG : 0)
    if (rank >= top) continue
    if (![1.2, high - 0.1].some((h) => canSee(map, from, { x: p.pos.x, y: p.pos.y + h, z: p.pos.z }))) continue
    top = rank
    best = { id: p.id, dy, dp, off, wide, dist: flat }
  }
  return best
}

/** 1 on a body, falling smoothly to 0 beside it. Someone in your face needs no help. */
const near = (m: Mark | null) => m ? smooth(1 - m.off / (RIM + m.wide * 0.7)) * smooth(m.dist / 6) : 0

export class Assist {
  /** Look speed now: 1 is untouched. */
  slow = 1
  /** The crosshair is on an enemy in sight. */
  on = false
  private id: number | undefined
  private bearing = 0
  /** How firmly the target is followed: grows and fades, so nothing starts or stops with a jerk. */
  private grip = 0
  private looked = 9
  private aimed = false
  private snap: { dy: number; dp: number; left: number } | null = null

  /** Share of the last shots that hit. */
  private form = FORM.start

  /** What the server says came of the player's shots. Whoever hits a lot anyway is helped less. */
  heard(e: GameEvent, selfId: number) {
    if (e.t === 'shot' && e.by === selfId) this.form *= 1 - FORM.memory
    else if ((e.t === 'hit' || e.t === 'foehit') && e.by === selfId) this.form = Math.min(1, this.form + FORM.memory)
  }
  /** How much of the setting is wanted now. */
  share(setting: number) { return Math.min(1, setting) * (1 - (1 - LEAST) * smooth((this.form - FORM.poor) / (FORM.fine - FORM.poor))) }

  /** The player moved their aim. */
  look() { this.looked = 0 }

  /** Once per frame. `from` is where the crosshair looks from. Returns how far to turn the view. */
  update(o: { from: Vec3; yaw: number; pitch: number; players: Player[]; self: Player; map: MapDef; dt: number; device: Device; setting: number; firing: boolean; aiming: boolean }): { yaw: number; pitch: number } {
    const { self, dt, device } = o, most = MOST[device] * this.share(o.setting)
    const m = self.alive ? markOf(o.from, o.yaw, o.pitch, o.players, self, o.map, this.id) : null
    this.on = m !== null && m.off === 0
    this.looked += dt
    this.slow = 1 - most * near(m)
    const out = { yaw: 0, pitch: 0 }, raised = o.aiming && !this.aimed
    this.aimed = o.aiming
    if (device === 'touch' && raised && m && m.off > 0 && m.off < SNAP && o.setting > 0) {
      const share = SNAP_SHARE * Math.min(1, o.setting)
      this.snap = { dy: m.dy * share, dp: m.dp * share, left: SNAP_SECONDS }
    }
    if (this.snap) {
      const k = Math.min(dt, this.snap.left) / SNAP_SECONDS
      out.yaw += this.snap.dy * k
      out.pitch += this.snap.dp * k
      if ((this.snap.left -= dt) <= 0) this.snap = null
    }
    const target = m && o.players.find((p) => p.id === m.id), eye = eyeOf(self)
    if (!target) { this.id = undefined; this.grip = 0; return out }
    const bearing = Math.atan2(eye.x - target.pos.x, eye.z - target.pos.z)
    if (m.id !== this.id) { this.id = m.id; this.grip = 0 }
    else {
      // Only while fighting, and only on top of something the player does themselves.
      const busy = (o.firing || o.aiming) && (this.looked < 0.15 || Math.hypot(self.vel.x, self.vel.z) > 0.6)
      this.grip += ((busy ? near(m) : 0) - this.grip) * (1 - Math.exp(-10 * dt))
      out.yaw += Math.max(-FASTEST * dt, Math.min(FASTEST * dt, wrap(bearing - this.bearing))) * most * this.grip
    }
    this.bearing = bearing
    return out
  }
}
