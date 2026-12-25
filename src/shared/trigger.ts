// One gun in one pair of hands: when it fires, reloads and changes, and where each round goes. The server decides with
// this, and the client runs the very same thing ahead of time, so that its own shots are seen the moment they are asked for.
import { DT, PLAYER, WEAPONS } from './constants.ts'
import { random } from './rng.ts'
import { Button, type Player, type Vec3, type WeaponId } from './types.ts'

/** Times in seconds. */
export interface Trigger {
  /** Until the gun can fire. */
  wait: number
  /** Time a click stays wanted. */
  click: number
  reload: number
  /** Rounds still to come from this trigger pull. */
  burst: number
  /** Extra spread from the last shots, radians. */
  heat: number
}
export type Hands = Pick<Player, 'weapon' | 'ammo' | 'reloading'>

export const SWITCH_SECONDS = 0.25
/** A click this long before the gun is ready still fires. */
const CLICK_SECONDS = 0.2
/** Seconds between the rounds of a burst: two ticks. */
const BURST_GAP = 2 * DT
/** How much of the spread from firing and from moving is left while aiming. */
const AIMED = { heat: 0.3, move: 0.15 }

export const cold = (): Trigger => ({ wait: 0, click: 0, reload: 0, burst: 0, heat: 0 })

/** The gun in hand after these buttons went down. Slots nobody fills change nothing. */
export function switched(guns: readonly WeaponId[], weapon: WeaponId, pressed: number): WeaponId {
  const slot = pressed & Button.Slot1 ? 0 : pressed & Button.Slot2 ? 1 : pressed & Button.Slot3 ? 2 : -1
  if (slot >= 0) return guns[slot] ?? weapon
  const step = (pressed & Button.Next ? 1 : 0) - (pressed & Button.Prev ? 1 : 0)
  return step && guns.length ? guns[(guns.indexOf(weapon) + step + guns.length) % guns.length] : weapon
}

export function equip(p: Hands, t: Trigger, weapon: WeaponId) {
  if (p.weapon === weapon) return
  p.weapon = weapon
  p.reloading = false
  t.click = t.burst = t.heat = 0
  t.wait = Math.max(t.wait, SWITCH_SECONDS)
}

/** One tick of a gun. `pressed` holds buttons that went down this tick, `live` is false while nobody may shoot, `endless` spares the rounds. `fired` is the heat the shot left with, or null; `reload` that one began, `loaded` that it ended. */
export function pull(p: Hands, t: Trigger, buttons: number, pressed: number, live: boolean, endless: boolean): { fired: number | null; reload: boolean; loaded: boolean } {
  const out = { fired: null as number | null, reload: false, loaded: false }
  // Leftover time below zero carries into the next shot, so the average rate is right at 30 ticks a second.
  t.wait = Math.max(-DT, t.wait - DT)
  t.click = pressed & Button.Fire ? CLICK_SECONDS : Math.max(0, t.click - DT)
  equip(p, t, switched(Object.keys(p.ammo) as WeaponId[], p.weapon, pressed))
  const def = WEAPONS[p.weapon]
  t.heat *= Math.exp(-DT / def.calm)
  if (p.reloading && (t.reload -= DT) <= 1e-9) {
    p.reloading = false
    out.loaded = true
    p.ammo[p.weapon] = def.mag
  }
  const left = p.ammo[p.weapon] ?? 0
  // Shooting beats finishing a reload.
  if (p.reloading && left > 0 && pressed & Button.Fire) p.reloading = false
  if (!p.reloading && left < def.mag && (pressed & Button.Reload || (left === 0 && t.wait <= 0))) {
    p.reloading = out.reload = true
    t.reload = def.reload
  }
  if (p.reloading || left === 0 || !live) { t.burst = 0; return out }
  const wants = t.burst > 0 || t.click > 0 || (def.auto && (buttons & Button.Fire) !== 0)
  if (!wants || t.wait > 1e-9) return out
  const rounds = def.burst ?? 1
  t.burst = (t.burst || rounds) - 1
  t.wait += t.burst > 0 ? BURST_GAP : def.interval - (rounds - 1) * BURST_GAP
  t.click = 0
  if (!endless && !def.melee) p.ammo[p.weapon] = left - 1
  out.fired = t.heat
  t.heat = Math.min(def.most, t.heat + def.bloom)
  return out
}

/** How far off a round can go, radians. Standing still or aiming, most guns put the first one exactly where they point. */
export function spreadOf(p: Pick<Player, 'weapon' | 'vel'>, aiming: boolean, heat: number): number {
  const def = WEAPONS[p.weapon], pace = Math.min(1.2, Math.hypot(p.vel.x, p.vel.z) / PLAYER.walk)
  return aiming ? def.aimSpread + heat * AIMED.heat + def.move * pace * AIMED.move : def.spread + heat + def.move * pace
}

/** Which way each round of a shot goes. Shooter and server work it out alike: chance comes from the aim and the rounds left. */
export function rounds(p: Pick<Player, 'id' | 'weapon' | 'ammo'>, yaw: number, pitch: number, spread: number): Vec3[] {
  const turn = Math.PI * 2, { pellets } = WEAPONS[p.weapon]
  const dice = { rng: Math.imul(Math.round((((yaw % turn) + turn) % turn) * 1e4), 73856093) ^ Math.imul(Math.round(pitch * 1e4), 19349663) ^ Math.imul((p.ammo[p.weapon] ?? 0) * 32 + p.id, 83492791) }
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), first = random(dice) * turn
  return Array.from({ length: pellets }, (_, n) => {
    // Pellets make an even flower, so that a good shot always pays the same.
    const a = pellets > 1 ? first + n * 2.4 : first, r = spread * (pellets > 1 ? Math.sqrt((n + 0.4 * random(dice)) / pellets) : Math.sqrt(random(dice)))
    const rx = Math.cos(a) * r, ry = Math.sin(a) * r
    const x = -sy * cp + cy * rx + sy * sp * ry, y = sp + cp * ry, z = -cy * cp - sy * rx + cy * sp * ry, len = Math.hypot(x, y, z)
    return { x: x / len, y: y / len, z: z / len }
  })
}
