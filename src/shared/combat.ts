import { BUGGY, DT, PLAYER, RESPAWN_SECONDS, REWIND_MS, ROCKET, TICK_RATE, WEAPONS } from './constants.ts'
import { RULES } from './modes/index.ts'
import { random } from './rng.ts'
import type { Secret, World } from './sim.ts'
import { Button, type GameEvent, type Input, type MapDef, type Player, type Vec3, type Vehicle, type WeaponId } from './types.ts'

type Cause = Extract<GameEvent, { t: 'kill' }>['weapon']
/** Where something was at the end of a tick. `low` is a sliding player. */
export interface Track { tick: number; x: number; y: number; z: number; yaw: number; low: boolean }

const ORDER: WeaponId[] = ['rifle', 'smg', 'burst', 'lmg', 'shotgun', 'sniper', 'pistol', 'rocket', 'duck', 'blower']
const SWITCH_SECONDS = 0.3
/** A click this long before the gun is ready still fires. */
const CLICK_SECONDS = 0.2
const REWIND_TICKS = REWIND_MS / 1000 * TICK_RATE
/** Hull height. Riders stick out above it. */
const HULL = 1
/** A sliding player is a lower target. */
const LOW = { height: 1.2, headFrom: 0.85 }

export const eyeOf = (p: { pos: Vec3 }): Vec3 => ({ x: p.pos.x, y: p.pos.y + PLAYER.eye, z: p.pos.z })
export const aimDir = (yaw: number, pitch: number): Vec3 =>
  ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) })
const along = (o: Vec3, d: Vec3, t: number): Vec3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t })
export const friends = (a: Player, b: Player) => a !== b && a.team !== 0 && a.team === b.team

/** Distance along the ray to an axis-aligned box, 0 from inside, Infinity for a miss. */
function rayBox(o: Vec3, d: Vec3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number {
  let near = 0, far = Infinity
  for (let a = 0; a < 3; a++) {
    const p = a === 0 ? o.x : a === 1 ? o.y : o.z, v = a === 0 ? d.x : a === 1 ? d.y : d.z
    const lo = a === 0 ? x0 : a === 1 ? y0 : z0, hi = a === 0 ? x1 : a === 1 ? y1 : z1
    if (Math.abs(v) < 1e-12) { if (p < lo || p > hi) return Infinity; continue }
    const t0 = (lo - p) / v, t1 = (hi - p) / v
    near = Math.max(near, Math.min(t0, t1)); far = Math.min(far, Math.max(t0, t1))
    if (near > far) return Infinity
  }
  return near
}

/** Distance along a unit ray to the first box or terrain, or `max` if clear. */
export function rayWorld(map: MapDef, o: Vec3, d: Vec3, max: number): number {
  let best = max
  for (const b of map.boxes) best = Math.min(best, rayBox(o, d, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z))
  // March over the terrain: long strides while high above it, then halve down to the surface.
  const above = (t: number) => o.y + d.y * t - map.heightAt(o.x + d.x * t, o.z + d.z * t)
  let from = 0, gap = above(0)
  if (gap < 0) return 0
  while (from < best) {
    const to = Math.min(best, from + Math.min(6, Math.max(0.4, gap * 0.4)))
    gap = above(to)
    if (gap < 0) {
      let lo = from, hi = to
      for (let n = 0; n < 12; n++) { const mid = (lo + hi) / 2; if (above(mid) < 0) hi = mid; else lo = mid }
      return lo
    }
    from = to
  }
  return best
}

/** True when nothing solid is between two points. */
export function canSee(map: MapDef, a: Vec3, b: Vec3): boolean {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, len = Math.hypot(x, y, z)
  return len < 1e-6 || rayWorld(map, a, { x: x / len, y: y / len, z: z / len }, len) >= len - 1e-3
}

export function record(tracks: Map<number, Track[]>, id: number, tick: number, o: { pos: Vec3; yaw: number; sliding?: boolean }) {
  let list = tracks.get(id)
  if (!list) tracks.set(id, list = [])
  list.push({ tick, x: o.pos.x, y: o.pos.y, z: o.pos.z, yaw: o.yaw, low: o.sliding === true })
  if (list.length > REWIND_TICKS + 2) list.shift()
}

/** Where a target was at a (possibly fractional) tick. */
function trackAt(list: Track[] | undefined, tick: number): Track | undefined {
  if (!list?.length) return undefined
  let after = list.length - 1
  while (after > 0 && list[after - 1].tick >= tick) after--
  const b = list[after], a = list[after - 1]
  if (!a || tick >= b.tick) return b
  const k = (tick - a.tick) / (b.tick - a.tick), mix = (p: number, q: number) => p + (q - p) * k
  return { tick, x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw: k < 0.5 ? a.yaw : b.yaw, low: k < 0.5 ? a.low : b.low }
}

interface Struck { t: number; player?: Player; head: boolean; vehicle?: Vehicle }

/** First thing a ray meets: the world, an enemy or a buggy. Teammates and the shooter's own buggy let it pass. */
function trace(w: World, by: Player, o: Vec3, d: Vec3, max: number, tick: number): Struck {
  const hit: Struck = { t: rayWorld(w.map, o, d, max), head: false }
  const r = PLAYER.radius
  for (const p of w.players) {
    if (!p.alive || p === by || friends(p, by) || (p.vehicle !== null && p.vehicle === by.vehicle)) continue
    const at = trackAt(w.tracks.players.get(p.id), tick) ?? { ...p.pos, low: p.sliding }
    const { height, headFrom } = at.low ? LOW : PLAYER
    const t = rayBox(o, d, at.x - r, at.y, at.z - r, at.x + r, at.y + height, at.z + r)
    if (t < hit.t) { hit.t = t; hit.player = p; hit.vehicle = undefined; hit.head = t > 0 && o.y + d.y * t - at.y >= headFrom }
  }
  for (const v of w.vehicles) {
    if (!v.alive || v.id === by.vehicle) continue
    const at = trackAt(w.tracks.vehicles.get(v.id), tick) ?? { ...v.pos, yaw: v.yaw }
    const sin = Math.sin(at.yaw), cos = Math.cos(at.yaw)
    const turn = (x: number, y: number, z: number): Vec3 => ({ x: x * cos - z * sin, y, z: x * sin + z * cos })
    const t = rayBox(turn(o.x - at.x, o.y - at.y, o.z - at.z), turn(d.x, d.y, d.z), -BUGGY.width / 2, 0, -BUGGY.length / 2, BUGGY.width / 2, HULL, BUGGY.length / 2)
    if (t < hit.t) { hit.t = t; hit.vehicle = v; hit.player = undefined; hit.head = false }
  }
  return hit
}

/** Takes a player out of their seat, leaving them where they sat. */
export function unseat(w: World, p: Player) {
  const v = w.vehicles.find(v => v.id === p.vehicle)
  if (v?.seats[p.seat] === p.id) v.seats[p.seat] = null
  p.vehicle = null; p.seat = 0; p.grounded = false
}

/** Hurts a player. Returns false when the rules forbid it. `by` is null for the sea or the zone. */
export function damage(w: World, ev: GameEvent[], to: Player, by: Player | null, amount: number, cause: Cause, head = false, pos: Vec3 = eyeOf(to)): boolean {
  if (w.phase !== 'playing' || !to.alive || (by && friends(by, to))) return false
  const dmg = Math.round(amount)
  if (dmg <= 0) return false
  to.hp = Math.max(0, to.hp - dmg)
  if (by) ev.push({ t: 'hit', by: by.id, to: to.id, dmg, head, pos: { ...pos } })
  if (to.hp > 0) return true
  unseat(w, to)
  to.alive = false; to.reloading = false; to.sliding = false
  to.vel = { x: 0, y: 0, z: 0 }
  to.deaths++
  w.secrets.get(to.id)!.respawnAt = w.tick + RESPAWN_SECONDS * TICK_RATE
  const killer = by === to ? null : by
  if (killer) killer.kills++
  ev.push({ t: 'kill', by: by?.id ?? null, to: to.id, weapon: cause })
  RULES[w.mode].onKill(w, killer, to)
  return true
}

export function damageVehicle(w: World, ev: GameEvent[], v: Vehicle, by: Player | null, amount: number, cause: Cause) {
  if (w.phase !== 'playing' || !v.alive) return
  const riders = w.players.filter(p => p.vehicle === v.id)
  if (by && riders.some(p => friends(p, by))) return
  v.hp = Math.max(0, v.hp - Math.round(amount))
  if (v.hp > 0) return
  v.alive = false
  v.vel = { x: 0, y: 0, z: 0 }
  w.vehicleBack.set(v.id, w.tick + BUGGY.respawn * TICK_RATE)
  ev.push({ t: 'boom', pos: { x: v.pos.x, y: v.pos.y + 0.6, z: v.pos.z } })
  for (const p of riders) {
    unseat(w, p)
    p.vel.y = 7
    damage(w, ev, p, by, 60, cause)
  }
}

function explode(w: World, ev: GameEvent[], pos: Vec3, by: Player | undefined) {
  ev.push({ t: 'boom', pos })
  if (!by || w.phase !== 'playing') return
  const push = (o: { vel: Vec3 }, cx: number, cy: number, cz: number, force: number) => {
    const x = cx - pos.x, y = cy - pos.y, z = cz - pos.z, len = Math.hypot(x, y, z) || 1
    o.vel.x += x / len * force; o.vel.y += y / len * force; o.vel.z += z / len * force
  }
  for (const p of w.players) {
    if (!p.alive || friends(p, by)) continue
    const dx = Math.max(0, Math.abs(p.pos.x - pos.x) - PLAYER.radius), dz = Math.max(0, Math.abs(p.pos.z - pos.z) - PLAYER.radius)
    const dy = Math.max(0, p.pos.y - pos.y, pos.y - p.pos.y - PLAYER.height)
    const near = 1 - Math.hypot(dx, dy, dz) / ROCKET.radius
    if (near <= 0) continue
    const chest = { x: p.pos.x, y: p.pos.y + 0.9, z: p.pos.z }
    if (!canSee(w.map, pos, chest) && !canSee(w.map, pos, eyeOf(p))) continue
    if (p.vehicle === null) {
      push(p, chest.x, chest.y, chest.z, ROCKET.push * near)
      p.grounded = false
    }
    damage(w, ev, p, by, WEAPONS.rocket.damage * near * (p === by ? ROCKET.selfMul : 1), 'rocket', false, chest)
  }
  for (const v of w.vehicles) {
    if (!v.alive) continue
    const near = 1 - Math.max(0, Math.hypot(v.pos.x - pos.x, v.pos.y + 0.5 - pos.y, v.pos.z - pos.z) - BUGGY.radius) / ROCKET.radius
    if (near <= 0 || !canSee(w.map, pos, { x: v.pos.x, y: v.pos.y + HULL, z: v.pos.z })) continue
    push(v, v.pos.x, v.pos.y + 0.8, v.pos.z, ROCKET.push * 0.5 * near)
    damageVehicle(w, ev, v, by, WEAPONS.rocket.damage * near, 'rocket')
  }
}

export function stepProjectiles(w: World, ev: GameEvent[]) {
  w.projectiles = w.projectiles.filter(r => {
    const by = w.players.find(p => p.id === r.owner)
    const speed = Math.hypot(r.vel.x, r.vel.y, r.vel.z), d = { x: r.vel.x / speed, y: r.vel.y / speed, z: r.vel.z / speed }
    const reach = speed * DT
    // An owner who left still leaves a rocket that has to hit walls.
    const t = by ? trace(w, by, r.pos, d, reach, w.tick).t : rayWorld(w.map, r.pos, d, reach)
    const wet = along(r.pos, d, t).y < w.map.waterY
    if (t < reach || wet) { explode(w, ev, along(r.pos, d, Math.max(0, t - 0.1)), by); return false }
    r.pos = along(r.pos, d, reach)
    return r.pos.y < 100 && Math.hypot(r.pos.x, r.pos.z) < w.map.radius + 80
  })
}

function shoot(w: World, ev: GameEvent[], p: Player, i: Input) {
  const def = WEAPONS[p.weapon], weapon = p.weapon, from = eyeOf(p)
  const fwd = aimDir(i.yaw, i.pitch), right = { x: Math.cos(i.yaw), y: 0, z: -Math.sin(i.yaw) }
  const up = { x: right.y * fwd.z - right.z * fwd.y, y: right.z * fwd.x - right.x * fwd.z, z: right.x * fwd.y - right.y * fwd.x }
  const spread = i.buttons & Button.Aim ? def.aimSpread : def.spread
  const seen = Math.min(w.tick, Math.max(w.tick - REWIND_TICKS, i.viewTick))
  const to: Vec3[] = [], hurt = new Map<Player, { dmg: number; head: boolean; pos: Vec3 }>(), wrecked = new Map<Vehicle, number>()
  for (let n = 0; n < def.pellets; n++) {
    const a = random(w) * Math.PI * 2, r = Math.sqrt(random(w)) * spread, rx = Math.cos(a) * r, ry = Math.sin(a) * r
    const x = fwd.x + right.x * rx + up.x * ry, y = fwd.y + right.y * rx + up.y * ry, z = fwd.z + right.z * rx + up.z * ry
    const len = Math.hypot(x, y, z), d = { x: x / len, y: y / len, z: z / len }
    if (weapon === 'rocket') {
      w.projectiles.push({ id: w.nextProjectile++, kind: 'rocket', owner: p.id, pos: { ...from }, vel: { x: d.x * ROCKET.speed, y: d.y * ROCKET.speed, z: d.z * ROCKET.speed } })
      to.push(along(from, d, 1))
      continue
    }
    const hit = trace(w, p, from, d, def.range, seen), pos = along(from, d, hit.t)
    to.push(pos)
    if (hit.vehicle) wrecked.set(hit.vehicle, (wrecked.get(hit.vehicle) ?? 0) + def.damage)
    if (hit.player) {
      const sum = hurt.get(hit.player)
      hurt.set(hit.player, { dmg: (sum?.dmg ?? 0) + def.damage * (hit.head ? def.headMul : 1), head: hit.head || sum?.head === true, pos })
    }
  }
  ev.push({ t: 'shot', by: p.id, weapon, from, to })
  for (const [q, h] of hurt) damage(w, ev, q, p, h.dmg, weapon, h.head, h.pos)
  for (const [v, dmg] of wrecked) damageVehicle(w, ev, v, p, dmg, weapon)
}

export function equip(p: Player, s: Secret, weapon: WeaponId) {
  if (p.weapon === weapon) return
  p.weapon = weapon
  p.reloading = false
  s.click = 0
  s.wait = Math.max(s.wait, SWITCH_SECONDS)
}

/** Switching, reloading and firing for one player. `pressed` holds buttons that went down this tick. */
export function useWeapon(w: World, ev: GameEvent[], p: Player, s: Secret, i: Input, pressed: number) {
  // Leftover time below zero carries into the next shot, so the average rate is right at 30 ticks a second.
  s.wait = Math.max(-DT, s.wait - DT)
  s.click = pressed & Button.Fire ? CLICK_SECONDS : Math.max(0, s.click - DT)
  if (pressed & Button.Next) {
    const owned = ORDER.filter(k => p.ammo[k] !== undefined)
    equip(p, s, owned[(owned.indexOf(p.weapon) + 1) % owned.length])
  }
  const def = WEAPONS[p.weapon]
  if (p.reloading && (s.reload -= DT) <= 1e-9) {
    p.reloading = false
    p.ammo[p.weapon] = def.mag
  }
  const left = p.ammo[p.weapon] ?? 0
  const wants = s.click > 0 || (def.auto && (i.buttons & Button.Fire) !== 0)
  if (!p.reloading && left < def.mag && (pressed & Button.Reload || (left === 0 && s.wait <= 0))) {
    p.reloading = true
    s.reload = def.reload
    ev.push({ t: 'reload', by: p.id })
  }
  if (!wants || p.reloading || left === 0 || s.wait > 1e-9 || w.phase !== 'playing') return
  s.wait += def.interval
  s.click = 0
  p.ammo[p.weapon] = left - 1
  shoot(w, ev, p, i)
}
