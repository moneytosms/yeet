// What a shot does to the aim: it climbs in a way that can be learnt, then settles back to where the player was aiming.
import type { WeaponId } from '../../shared/types.ts'

/** Degrees up per shot, degrees it wanders sideways and how fast, share of the climb left once a string is long, and how quickly it settles. */
interface Kick { up: number; side: number; beat: number; long: number; rest: number }
const KICKS: Record<WeaponId, Kick> = {
  rifle: { up: 0.3, side: 0.14, beat: 0.5, long: 0.35, rest: 9 },
  smg: { up: 0.17, side: 0.16, beat: 0.9, long: 0.4, rest: 11 },
  lmg: { up: 0.3, side: 0.2, beat: 0.28, long: 0.18, rest: 7 },
  burst: { up: 0.34, side: 0.06, beat: 1, long: 1, rest: 12 },
  pistol: { up: 0.75, side: 0.12, beat: 2, long: 1, rest: 13 },
  shotgun: { up: 2.4, side: 0.35, beat: 2.4, long: 1, rest: 7 },
  sniper: { up: 2.8, side: 0.4, beat: 1.7, long: 1, rest: 5 },
  rocket: { up: 2.2, side: 0.3, beat: 2, long: 1, rest: 6 },
  duck: { up: 1.5, side: 0.4, beat: 2, long: 1, rest: 8 },
  blower: { up: 1.4, side: 0.5, beat: 2, long: 1, rest: 6 },
  claws: { up: 0, side: 0, beat: 1, long: 1, rest: 9 },
  bonk: { up: 0, side: 0, beat: 1, long: 1, rest: 9 },
}
const RAD = Math.PI / 180

export class Recoil {
  /** Still to be added to the view, and what was added and is still to be given back. */
  private push = { yaw: 0, pitch: 0 }
  private climb = { yaw: 0, pitch: 0 }
  private shots = 0
  private since = 9
  private rest = 9

  /** `share` is less for thumbs and while aiming. */
  shot(weapon: WeaponId, share: number) {
    const k = KICKS[weapon]
    if (this.since > 0.28 + (k.up > 1 ? 1 : 0)) this.shots = 0
    const n = this.shots++
    this.push.pitch += k.up * (1 + (k.long - 1) * Math.min(1, n / 9)) * share * RAD
    this.push.yaw += k.side * Math.sin(n * k.beat + 0.6) * share * RAD
    this.rest = k.rest
    this.since = 0
  }

  /** The player turned: what they pull back themselves is not given back again. */
  fight(yaw: number, pitch: number) {
    for (const [k, by] of [['yaw', yaw], ['pitch', pitch]] as const) {
      const c = this.climb[k]
      if (c * by < 0) this.climb[k] = Math.sign(c) * Math.max(0, Math.abs(c) - Math.abs(by))
    }
  }

  /** How far the view moves by itself in this frame. */
  update(dt: number): { yaw: number; pitch: number } {
    this.since += dt
    const go = 1 - Math.exp(-34 * dt), back = this.since > 0.11 ? 1 - Math.exp(-this.rest * dt) : 0, out = { yaw: 0, pitch: 0 }
    for (const k of ['yaw', 'pitch'] as const) {
      const up = this.push[k] * go, down = this.climb[k] * back
      this.push[k] -= up
      this.climb[k] += up - down
      out[k] = up - down
    }
    return out
  }
}
