import { BUGGY, DT, HELP, PLAYER, RESPAWN_SECONDS, REWIND_MS, ROCKET, SWING, TICK_RATE, WEAPONS } from './constants.ts'
import { blastPieces, hurtPiece, rayPiece } from './build.ts'
import { blastFoes, flyFoeShot, hurtFoe, isFoeShot, rayFoe, shoveFoes, type LiveFoe } from './foes.ts'
import { damageGadget, dropBomb, isMine, rayGadget, shielded } from './gadgets.ts'
import { RULES } from './modes/index.ts'
import { letGo } from './movement.ts'
import { addRounds, dropGun } from './guns.ts'
import type { Secret, Shell, World } from './sim.ts'
import { canSee, rayBox, rayWorld } from './space.ts'
import { pull, rounds, spreadOf } from './trigger.ts'
import { Button, type Gadget, type GameEvent, type Input, type MapDef, type Piece, type Player, type Projectile, type Vec3, type Vehicle, type WeaponId } from './types.ts'

export { canSee, rayWorld }
export { equip } from './trigger.ts'

type Cause = Extract<GameEvent, { t: 'kill' }>['weapon']
/** Where something was at the end of a tick. `low` is a sliding player. */
export interface Track { tick: number; x: number; y: number; z: number; yaw: number; low: boolean }

const REWIND_TICKS = REWIND_MS / 1000 * TICK_RATE
/** Hull height. Riders stick out above it. */
const HULL = 1
/** A sliding player is a lower target. */
const LOW = { height: 1.2, headFrom: 0.85 }
/** The head during the big heads event: this wide each way, from just below the neck to this far above the usual top. */
const BIG_HEAD = { radius: 0.7, below: 0.15, above: 0.75 }
/** Damage is full up to this share of the range, then drops to `least` at the end of it. Scoped rifles never lose any. */
const FALLOFF = { from: 0.4, least: 0.5 }
/** Speed a hit adds during the bumper event. */
const BUMP = { out: 15, up: 7 }
/** Falling into the sea or lava this long after a shove is the shover's kill. */
const BLAME_SECONDS = 6
const TOP_SPEED = 45

/** Thrown things that fall and bounce. */
const DUCK = { speed: 21, lift: 3, gravity: 18, bounces: 3, keep: 0.8, hop: 6.5, sniff: 10 }
const BOMB = { gravity: 20, keep: 0.45 }
/** `up` is the least share of the push that goes upwards. `all` also throws friends, and hurts neither them nor the thrower. */
const BLASTS = {
  rocket: { radius: ROCKET.radius, push: ROCKET.push, damage: WEAPONS.rocket.damage, up: 0.55, all: false },
  duck: { radius: 5, push: 21, damage: WEAPONS.duck.damage, up: 0.55, all: false },
  bomb: { radius: 7, push: 23, damage: 12, up: 0.85, all: true },
}
/** The air cannon: half angle of its cone as a cosine, and how close a surface must be to push back. */
const BLOW = { cone: Math.cos(0.42), kick: 5 }

/** Lower while sliding, as the first-person view is. */
export const eyeOf = (p: { pos: Vec3; sliding?: boolean }): Vec3 => ({ x: p.pos.x, y: p.pos.y + (p.sliding ? 1 : PLAYER.eye), z: p.pos.z })
export const aimDir = (yaw: number, pitch: number): Vec3 =>
  ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) })
const along = (o: Vec3, d: Vec3, t: number): Vec3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t })
export const friends = (a: Player, b: Player) => a !== b && a.team !== 0 && a.team === b.team

export function record(tracks: Map<number, Track[]>, id: number, tick: number, o: { pos: Vec3; yaw: number; sliding?: boolean }) {
  let list = tracks.get(id)
  if (!list) tracks.set(id, list = [])
  list.push({ tick, x: o.pos.x, y: o.pos.y, z: o.pos.z, yaw: o.yaw, low: o.sliding === true })
  if (list.length > REWIND_TICKS + 2) list.shift()
}

/** Where a target was at a (possibly fractional) tick. */
export function trackAt(list: Track[] | undefined, tick: number): Track | undefined {
  if (!list?.length) return undefined
  let after = list.length - 1
  while (after > 0 && list[after - 1].tick >= tick) after--
  const b = list[after], a = list[after - 1]
  if (!a || tick >= b.tick) return b
  const k = (tick - a.tick) / (b.tick - a.tick), mix = (p: number, q: number) => p + (q - p) * k
  return { tick, x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw: k < 0.5 ? a.yaw : b.yaw, low: k < 0.5 ? a.low : b.low }
}

interface Struck { t: number; player?: Player; head: boolean; vehicle?: Vehicle; gadget?: Gadget; foe?: LiveFoe; piece?: Piece }

/** Distance along a ray to a box that stands on `at` and is turned by `yaw`. */
export function rayTurned(o: Vec3, d: Vec3, at: Vec3, yaw: number, halfWidth: number, height: number, halfLength: number): number {
  const sin = Math.sin(yaw), cos = Math.cos(yaw)
  const turn = (x: number, y: number, z: number): Vec3 => ({ x: x * cos - z * sin, y, z: x * sin + z * cos })
  return rayBox(turn(o.x - at.x, o.y - at.y, o.z - at.z), turn(d.x, d.y, d.z), -halfWidth, 0, -halfLength, halfWidth, height, halfLength)
}

/** First thing a ray meets: the world, an enemy, their gadget or a buggy. Teammates, their gadgets and the shooter's own buggy let it pass. */
export function trace(w: World, by: Player, o: Vec3, d: Vec3, max: number, tick: number): Struck {
  const hit: Struck = { t: rayWorld(w.map, o, d, max), head: false }
  const piece = rayPiece(w, o, d, hit.t)
  if (piece) { hit.t = piece.t; hit.piece = piece.piece }
  const r = PLAYER.radius, big = w.chaos?.kind === 'bigheads'
  for (const p of w.players) {
    if (!p.alive || p === by || friends(p, by) || (p.vehicle !== null && p.vehicle === by.vehicle)) continue
    const at = trackAt(w.tracks.players.get(p.id), tick) ?? { ...p.pos, low: p.sliding }
    const { height, headFrom } = at.low ? LOW : PLAYER
    const t = rayBox(o, d, at.x - r, at.y, at.z - r, at.x + r, at.y + height, at.z + r)
    if (t < hit.t) { hit.t = t; hit.player = p; hit.vehicle = undefined; hit.head = t > 0 && o.y + d.y * t - at.y >= headFrom }
    if (!big) continue
    const R = BIG_HEAD.radius, h = rayBox(o, d, at.x - R, at.y + headFrom - BIG_HEAD.below, at.z - R, at.x + R, at.y + height + BIG_HEAD.above, at.z + R)
    // Anything that touches the head counts, even if it met the chest first.
    if (h <= hit.t || (hit.player === p && h < Infinity)) { hit.t = Math.min(hit.t, h); hit.player = p; hit.head = true }
  }
  for (const v of w.vehicles) {
    if (!v.alive || v.id === by.vehicle) continue
    const at = trackAt(w.tracks.vehicles.get(v.id), tick) ?? { ...v.pos, yaw: v.yaw }
    const t = rayTurned(o, d, at, at.yaw, BUGGY.width / 2, HULL, BUGGY.length / 2)
    if (t < hit.t) { hit.t = t; hit.vehicle = v; hit.player = undefined; hit.head = false }
  }
  for (const g of w.gadgets) {
    if (isMine(g, by)) continue
    const t = rayGadget(g, o, d, trackAt(w.tracks.gadgets.get(g.id), tick))
    if (t < hit.t) { hit.t = t; hit.gadget = g; hit.vehicle = hit.player = undefined; hit.head = false }
  }
  const foe = rayFoe(w, o, d, hit.t, tick)
  if (foe) { hit.t = foe.t; hit.foe = foe.foe; hit.gadget = hit.vehicle = hit.player = undefined; hit.head = foe.head }
  if (hit.foe || hit.gadget || hit.vehicle || hit.player) hit.piece = undefined
  return hit
}

/** Throws a player on foot into the air, off any hook or cable. `by` gets the kill if they land somewhere deadly. */
export function launch(w: World, p: Player, x: number, y: number, z: number, by?: Player | null) {
  if (p.vehicle !== null) return
  // A falling player still goes up.
  const vel = { x: p.vel.x + x, y: y > 0 ? Math.max(0, p.vel.y) + y : p.vel.y + y, z: p.vel.z + z }
  const k = Math.min(1, TOP_SPEED / (Math.hypot(vel.x, vel.y, vel.z) || 1))
  p.vel = { x: vel.x * k, y: vel.y * k, z: vel.z * k }
  p.grounded = false; p.sliding = false
  letGo(p)
  if (by && by !== p) w.secrets.get(p.id)!.shover = { id: by.id, until: w.tick + BLAME_SECONDS * TICK_RATE }
}

/** Unit direction over the ground from one point to another. */
function away(from: Vec3, to: Vec3) {
  const x = to.x - from.x, z = to.z - from.z, len = Math.hypot(x, z) || 1
  return { x: x / len, z: z / len }
}

/** Takes a player out of their seat, leaving them where they sat. */
export function unseat(w: World, p: Player) {
  const v = w.vehicles.find(v => v.id === p.vehicle)
  if (v?.seats[p.seat] === p.id) v.seats[p.seat] = null
  p.vehicle = null; p.seat = 0; p.grounded = false
}

/** Hurts a player. Returns false when the rules forbid it. `by` is null for the sea, lava or the zone. `from` is where the hit came from. */
export function damage(w: World, ev: GameEvent[], to: Player, by: Player | null, amount: number, cause: Cause, head = false, pos: Vec3 = eyeOf(to), from = by?.pos): boolean {
  if (w.phase !== 'playing' || !to.alive || (by && friends(by, to))) return false
  const dmg = Math.round(amount)
  if (dmg <= 0) return false
  to.hp = Math.max(0, to.hp - dmg)
  if (by) ev.push({ t: 'hit', by: by.id, to: to.id, dmg, head, pos: { ...pos } })
  const out = from && by !== to ? away(from, to.pos) : { x: 0, z: 0 }
  if (w.chaos?.kind === 'bumper' && by && by !== to && to.vehicle === null) {
    // Set, not added, so a machine gun juggles its victim instead of sending them into orbit.
    to.vel = { x: 0, y: 0, z: 0 }
    launch(w, to, out.x * BUMP.out, BUMP.up, out.z * BUMP.out, by)
  }
  if (to.hp > 0) return true
  dropGun(w, to)
  unseat(w, to)
  to.alive = false; to.reloading = false; to.sliding = false
  letGo(to)
  // The body keeps its speed, plus a push from the last hit, so the client can throw it.
  to.vel.x += out.x * 5; to.vel.y += 4; to.vel.z += out.z * 5
  to.deaths++
  const s = w.secrets.get(to.id)!
  s.respawnAt = w.tick + (RULES[w.mode].respawnSeconds ?? RESPAWN_SECONDS) * TICK_RATE
  if (!by && (cause === 'fall' || cause === 'lava') && s.shover && w.tick < s.shover.until) by = w.players.find(p => p.id === s.shover!.id) ?? null
  const killer = by === to ? null : by
  if (killer) {
    killer.kills++
    // A magazine for the gun in hand, or for the first one while swinging something silly.
    const gun = killer.ammo[killer.weapon] === undefined ? (Object.keys(killer.ammo) as WeaponId[])[0] : killer.weapon
    if (gun) addRounds(killer, gun, WEAPONS[gun].mag)
  }
  ev.push({ t: 'kill', by: by?.id ?? null, to: to.id, weapon: cause })
  RULES[w.mode].onKill(w, killer, to)
  return true
}

export function damageVehicle(w: World, ev: GameEvent[], v: Vehicle, by: Player | null, amount: number, cause: Cause) {
  if (w.phase !== 'playing' || !v.alive) return
  const riders = w.players.filter(p => p.vehicle === v.id)
  if (by && riders.some(p => friends(p, by))) return
  if (by && w.chaos?.kind === 'bumper' && by.vehicle !== v.id) {
    const out = away(by.pos, v.pos)
    v.vel.x = out.x * BUMP.out; v.vel.z = out.z * BUMP.out; v.vel.y = Math.max(v.vel.y, BUMP.up)
  }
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

/** Nothing solid and no enemy shield in the way. */
const clear = (w: World, by: Player, a: Vec3, b: Vec3) => canSee(w.map, a, b) && !shielded(w, by, a, b)

export function explode(w: World, ev: GameEvent[], pos: Vec3, by: Player | undefined, kind: keyof typeof BLASTS) {
  const blast = BLASTS[kind]
  ev.push(kind === 'bomb' ? { t: 'shove', pos, dir: { x: 0, y: 1, z: 0 } } : { t: 'boom', pos })
  if (!by || w.phase !== 'playing') return
  /** Outwards and always well upwards: flying is the point. */
  const push = (to: Vec3, near: number, share: number): Vec3 => {
    const x = to.x - pos.x, y = to.y - pos.y, z = to.z - pos.z, len = Math.hypot(x, y, z) || 1, force = blast.push * share * (0.45 + 0.55 * near)
    return { x: x / len * force, y: Math.max(blast.up, y / len) * force, z: z / len * force }
  }
  for (const p of w.players) {
    if (!p.alive || (!blast.all && friends(p, by))) continue
    const dx = Math.max(0, Math.abs(p.pos.x - pos.x) - PLAYER.radius), dz = Math.max(0, Math.abs(p.pos.z - pos.z) - PLAYER.radius)
    const dy = Math.max(0, p.pos.y - pos.y, pos.y - p.pos.y - PLAYER.height)
    const near = 1 - Math.hypot(dx, dy, dz) / blast.radius
    if (near <= 0) continue
    const chest = { x: p.pos.x, y: p.pos.y + 0.9, z: p.pos.z }
    if (!clear(w, by, pos, chest) && !clear(w, by, pos, eyeOf(p))) continue
    const v = push(chest, near, 1)
    launch(w, p, v.x, v.y, v.z, friends(p, by) ? null : by)
    if (p !== by) damage(w, ev, p, by, blast.damage * near, kind, false, chest, pos)
    else if (!blast.all) damage(w, ev, p, by, blast.damage * near * ROCKET.selfMul, kind, false, chest, pos)
  }
  for (const v of w.vehicles) {
    if (!v.alive) continue
    const near = 1 - Math.max(0, Math.hypot(v.pos.x - pos.x, v.pos.y + 0.5 - pos.y, v.pos.z - pos.z) - BUGGY.radius) / blast.radius
    if (near <= 0 || !clear(w, by, pos, { x: v.pos.x, y: v.pos.y + HULL, z: v.pos.z })) continue
    const f = push({ x: v.pos.x, y: v.pos.y + 0.8, z: v.pos.z }, near, 0.7)
    v.vel.x += f.x; v.vel.y += f.y; v.vel.z += f.z
    damageVehicle(w, ev, v, by, blast.damage * near, kind)
  }
  for (const g of [...w.gadgets]) {
    const near = 1 - Math.hypot(g.pos.x - pos.x, g.pos.y + 0.6 - pos.y, g.pos.z - pos.z) / blast.radius
    if (near > 0) damageGadget(w, ev, g, by, blast.damage * near)
  }
  blastFoes(w, ev, pos, by, blast.radius, kind === 'bomb' ? 0 : blast.damage, blast.push)
  if (kind !== 'bomb') blastPieces(w, ev, pos, by, blast.radius, blast.damage)
  RULES[w.mode].push?.(w, ev, by, pos, null, blast.radius, blast.push)
}

/** Which way the surface faces that a flying thing at `p`, moving along `d`, is about to touch. */
function facing(map: MapDef, p: Vec3, d: Vec3): Vec3 {
  const q = along(p, d, 0.12)
  if (map.heightAt(q.x, q.z) >= q.y - 0.02) {
    const x = map.heightAt(q.x - 0.25, q.z) - map.heightAt(q.x + 0.25, q.z), z = map.heightAt(q.x, q.z - 0.25) - map.heightAt(q.x, q.z + 0.25)
    const len = Math.hypot(x * 2, 1, z * 2)
    return { x: x * 2 / len, y: 1 / len, z: z * 2 / len }
  }
  for (const a of ['y', 'x', 'z'] as const) {
    const n = { x: 0, y: 0, z: 0 }
    n[a] = Math.sign(d[a])
    if (n[a] && rayWorld(map, p, n, 0.13) < 0.13) { n[a] = -n[a]; return n }
  }
  return { x: -d.x, y: -d.y, z: -d.z }
}

/** The closest enemy a duck can smell, as a direction over the ground. */
function sniff(w: World, r: Projectile, by: Player | undefined) {
  let best: Player | undefined, near = DUCK.sniff
  for (const p of w.players) {
    const d = Math.hypot(p.pos.x - r.pos.x, p.pos.y - r.pos.y, p.pos.z - r.pos.z)
    if (p.alive && by && p !== by && !friends(p, by) && d < near && canSee(w.map, r.pos, eyeOf(p))) { best = p; near = d }
  }
  let to: Vec3 | undefined = best?.pos
  for (const f of w.foes) {
    const d = Math.hypot(f.pos.x - r.pos.x, f.pos.y - r.pos.y, f.pos.z - r.pos.z)
    if (d < near && canSee(w.map, r.pos, { x: f.pos.x, y: f.pos.y + 0.8, z: f.pos.z })) { to = f.pos; near = d }
  }
  return to && away(r.pos, to)
}

/** Moves one flying thing. False when it is used up. */
function fly(w: World, ev: GameEvent[], r: Shell): boolean {
  if (isFoeShot(r)) return flyFoeShot(w, ev, r)
  const by = w.players.find(p => p.id === r.owner)
  if (r.kind !== 'rocket') r.vel.y -= (r.kind === 'duck' ? DUCK : BOMB).gravity * DT
  const speed = Math.hypot(r.vel.x, r.vel.y, r.vel.z) || 1e-6, d = { x: r.vel.x / speed, y: r.vel.y / speed, z: r.vel.z / speed }
  const reach = speed * DT
  // An owner who left still leaves a rocket that has to hit walls.
  const hit: Struck = by ? trace(w, by, r.pos, d, reach, w.tick) : { t: rayWorld(w.map, r.pos, d, reach), head: false }
  const end = along(r.pos, d, hit.t), wet = end.y < w.map.waterY
  if (hit.t >= reach && !wet) {
    r.pos = end
    return r.pos.y < 200 && Math.hypot(r.pos.x, r.pos.z) < w.map.radius + 80
  }
  const at = along(r.pos, d, Math.max(0, hit.t - 0.1)), struck = hit.player ?? hit.vehicle ?? hit.gadget ?? hit.foe
  if (r.kind === 'rocket' || (r.kind === 'duck' && (struck || (r.bounces ?? 0) >= DUCK.bounces))) { explode(w, ev, at, by, r.kind); return false }
  // Ducks skip off water like everything else.
  const n = wet ? { x: 0, y: 1, z: 0 } : facing(w.map, at, d)
  if (r.kind === 'bomb' && (struck || n.y > 0.6)) { if (by) dropBomb(w, ev, by, at); return false }
  const into = 2 * (r.vel.x * n.x + r.vel.y * n.y + r.vel.z * n.z), keep = (r.kind === 'duck' ? DUCK : BOMB).keep
  r.vel = { x: (r.vel.x - into * n.x) * keep, y: (r.vel.y - into * n.y) * keep, z: (r.vel.z - into * n.z) * keep }
  r.pos = wet ? { ...at, y: w.map.waterY + 0.05 } : at
  if (r.kind === 'duck') {
    r.bounces = (r.bounces ?? 0) + 1
    if (n.y > 0.5) r.vel.y = Math.max(DUCK.hop, r.vel.y)
    const to = sniff(w, r, by), pace = Math.max(8, Math.hypot(r.vel.x, r.vel.z))
    if (to) { r.vel.x = to.x * pace; r.vel.z = to.z * pace }
  }
  return true
}

export function stepProjectiles(w: World, ev: GameEvent[]) {
  w.projectiles = w.projectiles.filter(r => fly(w, ev, r))
}

/** The air cannon: shoves everything loose in a cone, and the shooter off any surface close in front. */
function blow(w: World, ev: GameEvent[], p: Player, from: Vec3, d: Vec3) {
  const { range, shove = 0 } = WEAPONS.blower
  /** Share of the full shove for something at `at`, 0 outside the cone. */
  const share = (at: Vec3) => {
    const x = at.x - from.x, y = at.y - from.y, z = at.z - from.z, len = Math.hypot(x, y, z)
    // Point blank always counts: the cone is thin there and people are not.
    if (len > range || (len > 1.6 && x * d.x + y * d.y + z * d.z < len * BLOW.cone) || !clear(w, p, from, at)) return 0
    return 1 - 0.6 * len / range
  }
  for (const q of w.players) {
    if (!q.alive || q === p || friends(p, q)) continue
    const k = shove * share({ x: q.pos.x, y: q.pos.y + 0.9, z: q.pos.z })
    if (k) launch(w, q, d.x * k, Math.max(0.4, d.y + 0.3) * k, d.z * k, p)
  }
  for (const v of w.vehicles) {
    if (!v.alive || v.id === p.vehicle) continue
    const k = shove * 0.8 * share({ x: v.pos.x, y: v.pos.y + 1.1, z: v.pos.z })
    if (k) { v.vel.x += d.x * k; v.vel.y += Math.max(0.35, d.y) * k; v.vel.z += d.z * k }
  }
  for (const r of w.projectiles) {
    if (!share(r.pos)) continue
    // Return to sender: it is yours now.
    const speed = Math.max(shove, Math.hypot(r.vel.x, r.vel.y, r.vel.z))
    r.vel = { x: d.x * speed, y: d.y * speed, z: d.z * speed }
    r.owner = p.id
  }
  shoveFoes(w, d, shove, share)
  RULES[w.mode].push?.(w, ev, p, from, d, range, shove, true)
  const wall = rayWorld(w.map, from, d, BLOW.kick)
  if (wall < BLOW.kick) {
    const k = -shove * 0.8 * (1 - 0.5 * wall / BLOW.kick)
    launch(w, p, d.x * k, d.y * k, d.z * k)
  }
  ev.push({ t: 'shove', pos: along(from, d, 0.8), dir: d })
}

/** The enemy a round only just missed, if the shooter's device gets help, nothing is in the way and it was close enough. */
function nearMiss(w: World, p: Player, i: Input, o: Vec3, d: Vec3, max: number, tick: number): { t: number; player: Player } | null {
  let angle = HELP.angles[(i.buttons & Button.HelpA ? 1 : 0) + (i.buttons & Button.HelpB ? 2 : 0)]
  if (p.weapon === 'sniper' && i.buttons & Button.Aim) angle = Math.min(angle, HELP.scope)
  if (!angle || p.bot) return null
  let best: { t: number; player: Player } | null = null
  for (const q of w.players) {
    if (!q.alive || q === p || friends(p, q) || (q.vehicle !== null && q.vehicle === p.vehicle)) continue
    const at = trackAt(w.tracks.players.get(q.id), tick) ?? { ...q.pos, low: q.sliding }, height = at.low ? LOW.height : PLAYER.height, r = PLAYER.radius
    const t = Math.max(0, (at.x - o.x) * d.x + (at.y + height / 2 - o.y) * d.y + (at.z - o.z) * d.z), m = Math.min(HELP.most, t * angle)
    if (t >= (best?.t ?? max) || rayBox(o, d, at.x - r - m, at.y - m, at.z - r - m, at.x + r + m, at.y + height + m, at.z + r + m) >= max) continue
    // The part of them it went past has to be in plain sight.
    const near = along(o, d, t), b = { x: Math.max(at.x - r, Math.min(at.x + r, near.x)), y: Math.max(at.y, Math.min(at.y + height, near.y)), z: Math.max(at.z - r, Math.min(at.z + r, near.z)) }
    if (Math.hypot(b.x - near.x, b.y - near.y, b.z - near.z) > m || !clear(w, p, o, b)) continue
    const x = b.x - o.x, y = b.y - o.y, z = b.z - o.z, len = Math.hypot(x, y, z) || 1
    if (rayPiece(w, o, { x: x / len, y: y / len, z: z / len }, len)) continue
    best = { t, player: q }
  }
  return best
}

/** `heat` is the spread left over from the shots before. */
function shoot(w: World, ev: GameEvent[], p: Player, i: Input, heat: number) {
  const def = WEAPONS[p.weapon], weapon = p.weapon, from = eyeOf(p)
  const seen = Math.min(w.tick, Math.max(w.tick - REWIND_TICKS, i.viewTick))
  const to: Vec3[] = [], hurt = new Map<Player, { dmg: number; head: boolean; pos: Vec3; hits: number }>(), wrecked = new Map<Vehicle, number>(), broken = new Map<Gadget, number>()
  const foes = new Map<LiveFoe, { dmg: number; head: boolean; pos: Vec3 }>(), chipped = new Map<Piece, number>()
  for (const d of rounds(p, i.yaw, i.pitch, spreadOf(p, (i.buttons & Button.Aim) !== 0, heat))) {
    if (weapon === 'rocket' || weapon === 'duck') {
      const speed = weapon === 'duck' ? DUCK.speed : ROCKET.speed, lift = weapon === 'duck' ? DUCK.lift : 0
      w.projectiles.push({ id: w.nextProjectile++, kind: weapon, owner: p.id, pos: { ...from }, vel: { x: d.x * speed, y: d.y * speed + lift, z: d.z * speed } })
      to.push(along(from, d, 1))
      continue
    }
    if (weapon === 'blower') { to.push(along(from, d, def.range)); blow(w, ev, p, from, d); continue }
    const hit = trace(w, p, from, d, def.range, seen)
    if (!hit.player && !hit.foe && !hit.vehicle && !hit.gadget && !def.melee) Object.assign(hit, nearMiss(w, p, i, from, d, hit.t, seen))
    if (hit.player) hit.piece = undefined
    const pos = along(from, d, hit.t)
    const far = weapon === 'sniper' ? 0 : Math.max(0, hit.t / def.range - FALLOFF.from) / (1 - FALLOFF.from)
    const dmg = def.damage * (1 - far * (1 - FALLOFF.least))
    to.push(pos)
    RULES[w.mode].push?.(w, ev, p, from, d, hit.t, dmg)
    if (hit.piece) chipped.set(hit.piece, (chipped.get(hit.piece) ?? 0) + dmg)
    if (hit.foe) {
      const sum = foes.get(hit.foe)
      foes.set(hit.foe, { dmg: (sum?.dmg ?? 0) + dmg * (hit.head ? def.headMul : 1), head: hit.head || sum?.head === true, pos })
    }
    if (hit.vehicle) wrecked.set(hit.vehicle, (wrecked.get(hit.vehicle) ?? 0) + dmg)
    if (hit.gadget) broken.set(hit.gadget, (broken.get(hit.gadget) ?? 0) + dmg)
    if (hit.player) {
      const sum = hurt.get(hit.player)
      hurt.set(hit.player, { dmg: (sum?.dmg ?? 0) + dmg * (hit.head ? def.headMul : 1), head: hit.head || sum?.head === true, pos, hits: (sum?.hits ?? 0) + 1 })
    }
  }
  ev.push({ t: 'shot', by: p.id, weapon, from, to })
  for (const [q, h] of hurt) {
    if (def.shove && w.phase === 'playing') {
      const out = away(p.pos, q.pos), k = def.shove * h.hits / def.pellets
      launch(w, q, out.x * k, k * 0.5, out.z * k, p)
    }
    damage(w, ev, q, p, h.dmg, weapon, h.head, h.pos)
  }
  for (const [f, h] of foes) hurtFoe(w, ev, f, p, h.dmg, h.head, h.pos)
  for (const [q, dmg] of chipped) hurtPiece(w, ev, q, p, dmg)
  for (const [g, dmg] of broken) damageGadget(w, ev, g, p, dmg)
  for (const [v, dmg] of wrecked) damageVehicle(w, ev, v, p, dmg, weapon)
}

/** Where a swing feels for something to hit, as turns of yaw and pitch in the order they are tried: straight ahead first. */
const FAN = [[0, 0], [0.14, 0], [-0.14, 0], [0, -0.16], [0, 0.16], [0.28, -0.08], [-0.28, -0.08]]
/** From how far round, as a cosine, a swing counts as coming from behind. */
const BEHIND = 0.45

/** The silly thing lands: on the first enemy it meets, else on whatever stands there. Walls and shields stop it. */
function bonk(w: World, ev: GameEvent[], p: Player, i: Input) {
  const def = WEAPONS.bonk, from = eyeOf(p), seen = Math.min(w.tick, Math.max(w.tick - REWIND_TICKS, i.viewTick))
  const reach = def.range + (!p.bot && i.buttons & (Button.HelpA | Button.HelpB) ? SWING.help : 0)
  let hit: Struck | null = null, d = aimDir(i.yaw, i.pitch)
  for (const [yaw, pitch] of FAN) {
    const way = aimDir(i.yaw + yaw, i.pitch + pitch), met = trace(w, p, from, way, reach, seen)
    if (met.t >= reach) continue
    if (met.player || met.foe) { hit = met; d = way; break }
    if (!hit || ((met.gadget || met.vehicle || met.piece) && !hit.gadget && !hit.vehicle && !hit.piece)) { hit = met; d = way }
  }
  RULES[w.mode].push?.(w, ev, p, from, d, hit?.t ?? reach, def.damage)
  if (!hit) return
  const pos = along(from, d, hit.t), { player: q, foe, vehicle, gadget, piece } = hit
  if (q) {
    const yaw = trackAt(w.tracks.players.get(q.id), seen)?.yaw ?? q.yaw, out = away(p.pos, q.pos), ahead = aimDir(yaw, 0)
    const back = out.x * ahead.x + out.z * ahead.z > BEHIND, shove = def.shove!
    ev.push({ t: 'bonk', by: p.id, on: back ? 'back' : 'body', pos })
    if (w.phase === 'playing') launch(w, q, out.x * shove, shove * 0.5, out.z * shove, p)
    damage(w, ev, q, p, def.damage * (back ? SWING.back : 1), 'bonk', false, pos)
    return
  }
  ev.push({ t: 'bonk', by: p.id, on: foe ? 'body' : 'thing', pos })
  if (foe) {
    hurtFoe(w, ev, foe, p, def.damage, false, pos)
    shoveFoes(w, d, def.shove!, at => Math.hypot(at.x - foe.pos.x, at.z - foe.pos.z) < 0.01 ? 1 : 0)
  } else if (gadget) damageGadget(w, ev, gadget, p, def.damage)
  else if (vehicle) damageVehicle(w, ev, vehicle, p, def.damage, 'bonk')
  else if (piece) hurtPiece(w, ev, piece, p, def.damage)
}

/** Switching, reloading, swinging and firing for one player. `pressed` holds buttons that went down this tick. */
export function useWeapon(w: World, ev: GameEvent[], p: Player, s: Secret, i: Input, pressed: number) {
  // The rockets event never runs dry.
  const did = pull(p, s, i.buttons, pressed, w.phase === 'playing', w.chaos?.kind === 'rockets')
  if (did.reload) ev.push({ t: 'reload', by: p.id })
  if (did.swing) ev.push({ t: 'swing', by: p.id })
  if (did.strike) bonk(w, ev, p, i)
  if (did.fired !== null) shoot(w, ev, p, i, did.fired)
}
