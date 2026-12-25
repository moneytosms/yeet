// One gun in one pair of hands: when it fires, reloads and changes, and where each round goes. The server decides with
// this, and the client runs the very same thing ahead of time, so that its own shots are seen the moment they are asked for.
import { DT, PLAYER, RELOAD, SWING, WEAPONS } from './constants.ts'
import { random } from './rng.ts'
import { Button, type Player, type Vec3, type WeaponId } from './types.ts'

/** Times in seconds. */
export interface Trigger {
  /** Until the gun can fire. */
  wait: number
  /** Time a click stays wanted. */
  click: number
  reload: number
  /** This reload began with an empty gun, and its magazine is in. */
  empty: boolean
  filled: boolean
  /** A reload asked for while the hands were busy: it begins as soon as they are free. */
  ask: boolean
  /** Until a gun just drawn is up. */
  draw: number
  /** Time a press for a swing stays wanted, and what is left of the swing. */
  bonk: number
  swing: number
  /** Rounds still to come from this trigger pull. */
  burst: number
  /** Extra spread from the last shots, radians. */
  heat: number
}
export type Hands = Pick<Player, 'weapon' | 'ammo' | 'spare' | 'reloading' | 'vehicle'>

export const SWITCH_SECONDS = 0.25
/** A click this long before the gun is ready still fires, and a swing asked for this long before the hands are free still comes. */
const CLICK_SECONDS = 0.2, BONK_SECONDS = 0.3
/** Seconds between the rounds of a burst: two ticks. */
const BURST_GAP = 2 * DT
/** How much of the spread from firing and from moving is left while aiming. */
const AIMED = { heat: 0.3, move: 0.15 }
/** Seconds an empty power weapon is still held after its last shot. */
const TOSS_SECONDS = 0.4

export const cold = (): Trigger => ({ wait: 0, click: 0, reload: 0, empty: false, filled: false, ask: false, draw: 0, bonk: 0, swing: 0, burst: 0, heat: 0 })

/** Whether someone carrying these has something to swing: everybody but those with claws. */
export const swings = (guns: readonly WeaponId[]) => guns.length > 0 && !guns.includes('claws')

/** The gun in hand after these buttons went down. Slots nobody fills change nothing. Next and Prev go round the guns only. */
export function switched(guns: readonly WeaponId[], weapon: WeaponId, pressed: number): WeaponId {
  if (pressed & Button.Slot4 && swings(guns)) return 'bonk'
  const slot = pressed & Button.Slot1 ? 0 : pressed & Button.Slot2 ? 1 : pressed & Button.Slot3 ? 2 : -1
  if (slot >= 0) return guns[slot] ?? weapon
  const step = (pressed & Button.Next ? 1 : 0) - (pressed & Button.Prev ? 1 : 0)
  if (!step || !guns.length) return weapon
  const now = guns.indexOf(weapon)
  return now < 0 ? guns[step > 0 ? 0 : guns.length - 1] : guns[(now + step + guns.length) % guns.length]
}

export function equip(p: Hands, t: Trigger, weapon: WeaponId) {
  if (p.weapon === weapon) return
  p.weapon = weapon
  p.reloading = t.ask = false
  t.click = t.burst = t.heat = 0
  t.draw = SWITCH_SECONDS
  t.wait = Math.max(t.wait, SWITCH_SECONDS)
}

/** Seconds this reload takes, or one shell of it. */
export function reloadSeconds(weapon: WeaponId, empty: boolean): number {
  const { reload, shells, mag } = WEAPONS[weapon]
  return shells ? reload / mag : reload * (empty ? 1 : RELOAD.topped)
}
/** Share of the reload, or of its shell, that is done. */
export const reloadShare = (p: Hands, t: Trigger) => p.reloading ? Math.max(0, Math.min(1, 1 - t.reload / reloadSeconds(p.weapon, t.empty))) : 0

export interface Did {
  /** The heat the shot left with. */
  fired: number | null
  /** A reload began, and rounds that went into the magazine. */
  reload: boolean
  loaded: number
  /** A swing began, and one landed. */
  swing: boolean
  strike: boolean
  /** Asked for rounds that are not there. */
  dry: boolean
}

/** One tick of a gun. `pressed` holds buttons that went down this tick, `live` is false while nobody may shoot, `endless` spares even the magazine. */
export function pull(p: Hands, t: Trigger, buttons: number, pressed: number, live: boolean, endless: boolean): Did {
  const out: Did = { fired: null, reload: false, loaded: 0, swing: false, strike: false, dry: false }
  // Leftover time below zero carries into the next shot, so the average rate is right at 30 ticks a second.
  t.wait = Math.max(-DT, t.wait - DT)
  t.draw = Math.max(0, t.draw - DT)
  t.click = pressed & Button.Fire ? CLICK_SECONDS : Math.max(0, t.click - DT)
  t.bonk = pressed & Button.Melee ? BONK_SECONDS : Math.max(0, t.bonk - DT)
  const guns = Object.keys(p.ammo) as WeaponId[], afoot = p.vehicle === null
  equip(p, t, switched(guns, p.weapon, afoot ? pressed : pressed & ~Button.Slot4))
  if (p.weapon === 'bonk' && !afoot) equip(p, t, guns[0])
  if (t.swing > 0) {
    const before = t.swing, lands = SWING.seconds - SWING.lands
    t.swing = before - DT < 1e-9 ? 0 : before - DT
    out.strike = before > lands && t.swing <= lands && live
  }
  const free = t.draw <= 1e-9 && t.swing <= 0
  if (free && live && afoot && swings(guns) && (t.bonk > 0 || (p.weapon === 'bonk' && (t.click > 0 || buttons & Button.Fire)))) {
    t.swing = SWING.seconds
    t.wait = Math.max(t.wait, SWING.seconds)
    t.bonk = t.click = t.burst = 0
    p.reloading = t.ask = false
    out.swing = true
    return out
  }
  if (p.weapon === 'bonk') return out

  const gun = p.weapon, def = WEAPONS[gun]
  t.heat *= Math.exp(-DT / def.calm)
  let left = p.ammo[gun] ?? 0, spare = p.spare[gun] ?? Infinity
  if (p.reloading) {
    t.reload -= DT
    if (!t.filled && t.reload <= (def.shells ? 0 : reloadSeconds(gun, t.empty) - def.reload * RELOAD.in) + 1e-9) {
      // Only now do the rounds count.
      out.loaded = Math.max(0, Math.min(def.shells ? 1 : def.mag, def.mag - left, spare))
      p.ammo[gun] = left += out.loaded
      spare -= out.loaded
      if (p.spare[gun] !== undefined) p.spare[gun] = spare
      t.filled = !def.shells
    }
    if (t.reload <= 1e-9) {
      if (def.shells && left < def.mag && spare > 0) t.reload += reloadSeconds(gun, t.empty)
      else p.reloading = false
    }
  }
  // Shooting beats finishing a reload, but an empty gun needs its bolt pulled.
  if (pressed & Button.Fire) {
    t.ask = false
    if (left > 0 && !(t.empty && t.filled)) p.reloading = false
  } else if (pressed & Button.Reload) t.ask = true
  if (p.reloading || left >= def.mag || def.melee) t.ask = false
  else if (spare <= 0) {
    out.dry = t.ask || (left === 0 && (pressed & Button.Fire) !== 0)
    t.ask = false
    if (def.toy && left === 0 && free && guns.length > 1 && t.wait <= Math.max(0, def.interval - TOSS_SECONDS)) {
      delete p.ammo[gun]
      delete p.spare[gun]
      equip(p, t, guns.find(g => g !== gun)!)
      return out
    }
  } else if (free && t.burst === 0 && (t.ask || (left === 0 && t.wait <= 0))) {
    p.reloading = out.reload = true
    t.empty = left === 0
    t.filled = t.ask = false
    t.reload = reloadSeconds(gun, t.empty)
  }
  if (p.reloading || left === 0 || !live) { t.burst = 0; return out }
  const wants = t.burst > 0 || t.click > 0 || (def.auto && (buttons & Button.Fire) !== 0)
  if (!wants || t.wait > 1e-9) return out
  const rounds = def.burst ?? 1
  t.burst = (t.burst || rounds) - 1
  t.wait += t.burst > 0 ? BURST_GAP : def.interval - (rounds - 1) * BURST_GAP
  t.click = 0
  if (!endless && !def.melee) p.ammo[gun] = left - 1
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
