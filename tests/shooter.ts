// A person with shaky hands, for measuring guns and aim help: sees late, follows with a wobble, fires when it looks right.
import { Assist, helpBits, type Device } from '../src/client/input/assist.ts'
import { Recoil } from '../src/client/input/recoil.ts'
import { eyeOf } from '../src/shared/combat.ts'
import { WEAPONS } from '../src/shared/constants.ts'
import { random } from '../src/shared/rng.ts'
import { Button, type GameEvent, type Input, type Player } from '../src/shared/types.ts'
import type { World } from '../src/shared/sim.ts'
import { TEST_MAP } from './helpers.ts'

const DEG = Math.PI / 180, FRAMES = 2, DT = 1 / 30 / FRAMES
/** Seconds behind, how hard the hand follows, wobble in degrees, share of a target's movement foreseen. */
export const SKILL = {
  weak: { late: 0.28, gain: 4, wobble: 3, lead: 0.3 },
  medium: { late: 0.22, gain: 7, wobble: 1.7, lead: 0.6 },
  good: { late: 0.16, gain: 11, wobble: 0.7, lead: 0.85 },
}
type Seen = { yaw: number; pitch: number; turn: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Shooter {
  yaw = 0
  pitch = 0
  private assist = new Assist()
  private recoil = new Recoil()
  private past: Seen[] = []
  private shake = { yaw: 0, pitch: 0 }
  private side = 1
  private turnAt = 0
  private bearing: number | null = null
  private wasFiring = false
  constructor(private me: Player, private foe: Player, private skill: keyof typeof SKILL, private help: number, private dice: { rng: number }, private device: Device = 'mouse', private bullets = help) {
    const b = this.look()
    this.yaw = b.yaw + (this.chance() - 0.5) * 6 * DEG
    this.pitch = b.pitch + (this.chance() - 0.5) * 3 * DEG
  }
  private chance() { return random(this.dice) }
  private look() {
    const o = eyeOf(this.me), x = this.foe.pos.x - o.x, y = this.foe.pos.y + 1.1 - o.y, z = this.foe.pos.z - o.z
    return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }
  }
  heard(ev: GameEvent[]) {
    for (const e of ev) this.assist.heard(e, this.me.id)
    for (const e of ev) if (e.t === 'shot' && e.by === this.me.id) this.recoil.shot(e.weapon, (this.aims() ? 0.75 : 1) * (this.device === 'mouse' ? 1 : 0.6))
  }
  private aims() { return Math.hypot(this.me.pos.x - this.foe.pos.x, this.me.pos.z - this.foe.pos.z) > (this.me.weapon === 'sniper' ? 3 : 12) }
  /** One tick. */
  input(w: World): Partial<Input> {
    const s = SKILL[this.skill], aiming = this.aims()
    // Sights and scopes make small movements easier.
    const calm = aiming ? 1 / Math.sqrt(WEAPONS[this.me.weapon].zoom ?? 1) : 1
    let firing = this.wasFiring
    for (let f = 0; f < FRAMES; f++) {
      const real = this.look(), turn = this.bearing === null ? 0 : wrap(real.yaw - this.bearing) / DT
      this.bearing = real.yaw
      this.past.push({ ...real, turn })
      // The enemy is seen late, but people know what their own hand just did and guess where a runner has got to.
      const then = this.past.length > s.late / DT ? this.past.shift()! : this.past[0]
      const old = { yaw: wrap(then.yaw + then.turn * s.late * s.lead - this.yaw), pitch: then.pitch - this.pitch, turn: then.turn }
      for (const k of ['yaw', 'pitch'] as const) this.shake[k] += -this.shake[k] * DT / 0.3 + (this.chance() - 0.5) * s.wobble * DEG * calm * Math.sqrt(12 * 2 * DT / 0.3) * (k === 'yaw' ? 1 : 0.6)
      firing = Math.hypot(old.yaw, old.pitch) < (WEAPONS[this.me.weapon].auto ? 3 : 1.5) * DEG * calm + Math.atan(0.4 / Math.hypot(this.me.pos.x - this.foe.pos.x, this.me.pos.z - this.foe.pos.z))
      const dy = ((old.yaw + this.shake.yaw) * s.gain + old.turn * s.lead) * DT * this.assist.slow, dp = (old.pitch + this.shake.pitch) * s.gain * DT * this.assist.slow
      this.assist.look()
      this.recoil.fight(dy, dp)
      const kick = this.recoil.update(DT)
      const by = this.assist.update({ from: eyeOf(this.me), yaw: this.yaw, pitch: this.pitch, players: [this.me, this.foe], self: this.me, map: TEST_MAP, dt: DT, device: this.device, setting: this.help, firing, aiming })
      this.yaw += dy + kick.yaw + by.yaw
      this.pitch += dp + kick.pitch + by.pitch
    }
    if (w.tick >= this.turnAt) { this.side = this.chance() < 0.15 ? 0 : -Math.sign(this.side || this.chance() - 0.5); this.turnAt = w.tick + 10 + Math.floor(this.chance() * 26) }
    const press = firing && (WEAPONS[this.me.weapon].auto || !this.wasFiring)
    this.wasFiring = press
    return { yaw: this.yaw, pitch: this.pitch, moveX: this.side, viewTick: w.tick, buttons: (press ? Button.Fire : 0) | (aiming ? Button.Aim : 0) | helpBits(this.device, this.assist.share(this.bullets)) }
  }
}
