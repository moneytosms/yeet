// The wind-up ducks of the missions mode: how they think, move, hurt and get hurt. They walk along the bots' navigation without
// player physics, which is what makes two dozen of them affordable. The big one per map thinks in boss.ts.
import { makeBoss, stepBoss, type BossMind } from './boss.ts'
import { stretch, overview, type Step, type Taste } from './bots/route.ts'
import { navFor, type Nav } from './bots/nav.ts'
import { damage, launch, record, rayTurned, trackAt } from './combat.ts'
import { DT, FOES, PLAYER, TICK_RATE } from './constants.ts'
import { GADGETS, rayGadget } from './gadgets.ts'
import { MISSIONS } from './modes/stages.ts'
import { floorUnder } from './movement.ts'
import { random } from './rng.ts'
import type { Shell, World } from './sim.ts'
import { canSee, rayBox, rayWorld } from './space.ts'
import type { Foe, FoeKind, GameEvent, Player, Vec3 } from './types.ts'

/** A foe as the simulation holds it. Ticks unless said otherwise. */
export interface LiveFoe extends Foe {
  /** Health left, in the same points as players, and how much it began with. */
  life: number
  max: number
  vel: Vec3
  /** Jumping to a place it chose, ticks left. Nothing is in the way of a jump. */
  hop: { to: Vec3; left: number } | null
  /** Thrown: falls like anything else. `by` threw it. */
  loose: boolean
  by: number | null
  path: Step[]
  planAt: number
  /** Player id, minus a decoy's id, or 0 for whatever the team guards. */
  prey: number
  sees: boolean
  /** When this act is over, and when it may attack again. */
  until: number
  ready: number
  /** Where the attack goes, and whom it hit already. */
  aim: Vec3
  hits: number[]
  fired: number
  /** Where it last got anywhere. */
  spot: Vec3
  since: number
  boss?: BossMind
}

export const MOST_FOES = 24
const GRAVITY = PLAYER.gravity
const POINTS: Record<FoeKind, number> = { nipper: 1, gunner: 2, flyer: 2, roller: 4, nest: 5, boss: 20 }
const WALK: Record<FoeKind, number> = { nipper: 7, gunner: 4.6, roller: 3.6, flyer: 9, boss: 3, nest: 0 }
const TURN: Record<FoeKind, number> = { nipper: 12, gunner: 7, roller: 3.2, flyer: 6, boss: 1.3, nest: 0 }
/** Speed a shove gives, by weight. */
const LIGHT: Record<FoeKind, number> = { nipper: 1.25, gunner: 1, flyer: 1.1, roller: 0.35, boss: 0, nest: 0 }
/** Seconds of warning before each attack. */
const WIND = { nipper: 0.63, gunner: 0.8, roller: 1.1, flyer: 0.75 }
const BITE = { damage: 11, reach: 2.7, speed: 13, ticks: 8, touch: 1.25 }
const CHARGE = { damage: 26, speed: 15, seconds: 1.7, stun: 2.6, throw: 13 }
const CORK = 17
export function ticks(seconds: number) { return Math.round(seconds * TICK_RATE) }
/** Health of whatever the team guards, in points. */
const GUARDED = 700

/** Things ducks shoot, throw and drop. */
const SHOTS = {
  cork: { gravity: 1.5, damage: 11, splash: 0, push: 0 },
  egg: { gravity: 13, damage: 17, splash: 2.7, push: 6 },
  magma: { gravity: 12, damage: 26, splash: 3.6, push: 12 },
  taxi: { gravity: 12, damage: 42, splash: 5, push: 18 },
}
type ShotKind = keyof typeof SHOTS

/** Foes jump like springs, so any way up or down will do. Cables are for people. */
const TASTE: Taste = { ways: { hop: 1, leap: 1, drop: 1, zip: 60, pad: 1.5, vent: 1.2, hook: 1 }, hook: 1, danger: new Map(), salt: 0, drive: false, zone: null }
const NONE = new Set<number>()
/** Long searches this tick. One is allowed, so two dozen foes take turns. */
/** Ducks hold their fire while this much is in the air: nobody could follow more, and neither could the network. */
const MOST_SHOTS = 9
let planned = 0

/** How hard the ducks are, by the room's bot level and how many players there are. */
export function might(w: World) {
  const { tough } = MISSIONS[w.map.id], n = Math.max(1, w.players.length), level = w.skill === 'easy' ? 0 : w.skill === 'hard' ? 2 : 1
  return { hurt: [1.6, 2.05, 1.95][level] * tough * (0.75 + n * 0.0625), wait: [1.2, 1, 0.85][level], life: [0.85, 1, 1.15][level] * (0.8 + n * 0.05), crowd: [0.9, 1.05, 1.15][level] * (0.4 + n * 0.15), level, n }
}

export function addFoe(w: World, kind: FoeKind, pos: Vec3): LiveFoe | null {
  if (w.foes.length >= MOST_FOES && kind !== 'boss' && kind !== 'nest') return null
  const m = might(w), max = Math.round(FOES[kind].hp * m.life * (kind === 'boss' ? 1.9 + m.n * 1.2 : kind === 'nest' ? 1.2 + m.n * 0.5 : 1))
  const f: LiveFoe = {
    id: w.nextFoe++, kind, pos: { ...pos }, yaw: random(w) * 6.28 - 3.14, hp: 1, act: 'walk', life: max, max, vel: { x: 0, y: 0, z: 0 }, hop: null, loose: false, by: null,
    path: [], planAt: 0, prey: 0, sees: false, until: 0, ready: w.tick + ticks(0.8 + random(w)), aim: { ...pos }, hits: [], fired: 0, spot: { ...pos }, since: w.tick,
  }
  if (kind === 'boss') f.boss = makeBoss(pos, w.tick)
  if (kind === 'flyer') f.pos.y += 6
  w.foes.push(f)
  return f
}

// ---- getting hurt ----

const back = (f: Foe, k: number, y: number, at: Vec3 = f.pos): Vec3 => ({ x: at.x + Math.sin(f.yaw) * k, y: at.y + y, z: at.z + Math.cos(f.yaw) * k })
/** The winding key of the boss: the middle of it. */
export const keyOf = (f: Foe): Vec3 => back(f, 4.1, 4.6)

/** The first living foe a ray meets before `max`, as things stood at a tick. `head` is the weak spot: the head, or the key on a big one's back. */
export function rayFoe(w: World, o: Vec3, d: Vec3, max: number, tick = w.tick): { t: number; foe: LiveFoe; head: boolean } | null {
  let best: { t: number; foe: LiveFoe; head: boolean } | null = null
  const meet = (t: number, foe: LiveFoe, head: boolean) => { if (t < (best?.t ?? max)) best = { t, foe, head } }
  for (const f of w.foes) {
    const { radius: r, height: h } = FOES[f.kind], at = trackAt(w.tracks.foes.get(f.id), tick) ?? f.pos
    if (f.kind === 'boss') {
      meet(rayTurned(o, d, at, f.yaw, 2.9, 5.2, 3.3), f, false)
      meet(rayTurned(o, d, back(f, -1.5, 5, at), f.yaw, 1.7, 3.2, 1.8), f, false)
      meet(rayTurned(o, d, back(f, 4.1, 3, at), f.yaw, 1.7, 3.4, 0.9), f, true)
    } else if (f.kind === 'roller') {
      meet(rayTurned(o, d, at, f.yaw, r, h, r), f, false)
      meet(rayTurned(o, d, back(f, 1.45, 0.7, at), f.yaw, 0.7, 1.4, 0.35), f, true)
    } else {
      const t = rayBox(o, d, at.x - r, at.y, at.z - r, at.x + r, at.y + h, at.z + r)
      meet(t, f, f.kind !== 'nest' && t > 0 && o.y + d.y * t - at.y > h * 0.62)
    }
  }
  return best
}

export function hurtFoe(w: World, ev: GameEvent[], foe: LiveFoe, by: Player | null, dmg: number, head: boolean, pos: Vec3): void {
  if (w.phase !== 'playing' || foe.life <= 0) return
  let k = 1
  if (foe.kind === 'roller') k = head ? 1.6 : foe.act === 'stun' ? 1.2 : 0.75
  else if (foe.kind === 'boss') k = head ? 1.5 : foe.boss!.armoured && foe.act !== 'stun' ? 0.2 : foe.act === 'stun' ? 0.9 : 0.5
  const points = Math.max(1, Math.round(dmg * k))
  foe.life -= points
  foe.hp = Math.max(0, foe.life / foe.max)
  if (by) ev.push({ t: 'foehit', by: by.id, to: foe.id, dmg: points, head, pos: { ...pos } })
  if (foe.life > 0) return
  if (by) { by.kills++; by.score += POINTS[foe.kind] }
  ev.push({ t: 'foedown', by: by?.id ?? null, kind: foe.kind, pos: { ...foe.pos } })
  w.foes = w.foes.filter(f => f !== foe)
  w.tracks.foes.delete(foe.id)
  // Now and then one was carrying something useful.
  if (foe.kind !== 'boss' && w.pickups.length < 60 && random(w) < 0.14) {
    const y = floorUnder(w.map, foe.pos.x, foe.pos.y, foe.pos.z)
    if (y > w.map.waterY) w.pickups.push({ id: 61000 + (foe.id % 4000), kind: 'health', pos: { x: foe.pos.x, y, z: foe.pos.z }, available: true, until: w.tick + ticks(20) })
  }
}

/** Off its feet: it flies, lands and takes a moment to get up. */
function toss(f: LiveFoe, x: number, y: number, z: number, by: number | null) {
  const k = LIGHT[f.kind]
  if (!k) return
  f.vel = { x: f.vel.x * 0.3 + x * k, y: Math.max(3, y * k), z: f.vel.z * 0.3 + z * k }
  f.loose = true; f.hop = null; f.by = by; f.path = []
  if (f.kind !== 'roller') { f.act = 'stun'; f.until = 0 }
}

/** An explosion, or with no damage a party bomb. `push` is the speed it gives at the centre. */
export function blastFoes(w: World, ev: GameEvent[], pos: Vec3, by: Player | null, radius: number, dmg: number, push: number): void {
  for (const f of [...w.foes]) {
    const { radius: r, height: h } = FOES[f.kind], x = f.pos.x - pos.x, z = f.pos.z - pos.z, y = Math.max(0, f.pos.y - pos.y, pos.y - f.pos.y - h)
    const near = 1 - Math.hypot(Math.max(0, Math.hypot(x, z) - r), y) / radius
    if (near <= 0 || !canSee(w.map, pos, { x: f.pos.x, y: f.pos.y + h * 0.7, z: f.pos.z })) continue
    const len = Math.hypot(x, z) || 1, k = push * (0.45 + 0.55 * near)
    toss(f, x / len * k * 0.7, k * 0.75, z / len * k * 0.7, by?.id ?? null)
    if (dmg) hurtFoe(w, ev, f, by, dmg * near, false, { x: f.pos.x, y: f.pos.y + h / 2, z: f.pos.z })
  }
}

/** The air cannon: `share` says how much of `shove` reaches a point, 0 for none. */
export function shoveFoes(w: World, d: Vec3, shove: number, share: (at: Vec3) => number): void {
  for (const f of w.foes) {
    const k = shove * share({ x: f.pos.x, y: f.pos.y + FOES[f.kind].height / 2, z: f.pos.z })
    if (k) toss(f, d.x * k, Math.max(0.45, d.y + 0.35) * k, d.z * k, null)
  }
}

// ---- hurting ----

const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z)
const chest = (p: { pos: Vec3 }): Vec3 => ({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z })
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const yawTo = (from: Vec3, to: Vec3) => Math.atan2(from.x - to.x, from.z - to.z)
const ahead = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) })
export function face(f: LiveFoe, to: Vec3, rate = TURN[f.kind]) {
  if (flat(f.pos, to) > 0.05) f.yaw = wrap(f.yaw + Math.max(-rate * DT, Math.min(rate * DT, wrap(yawTo(f.pos, to) - f.yaw))))
}

/** What the team has to look after right now. */
const guarded = (w: World) => w.objective.mission?.things?.find(t => t.kind === 'generator')

/** Hurts and throws a player. `up` and `out` are speeds, away from `from`. */
export function strike(w: World, ev: GameEvent[], p: Player, amount: number, from: Vec3, out = 0, up = 0) {
  const len = flat(p.pos, from) || 1
  if (out || up) launch(w, p, (p.pos.x - from.x) / len * out, up, (p.pos.z - from.z) / len * out)
  damage(w, ev, p, null, amount * might(w).hurt, 'foe', false, chest(p), from)
}
function gnaw(w: World, amount: number) {
  const t = guarded(w)
  const s = MISSIONS[w.map.id].stages[(w.objective.mission?.stage ?? 1) - 1], sturdy = (s.kind === 'defend' && s.sturdy) || 1
  if (t) t.hp = Math.max(0, t.hp - amount * might(w).hurt / (GUARDED * sturdy * (0.5 + might(w).n * 0.125)))
}

export const isFoeShot = (r: Shell): boolean => r.kind in SHOTS

/** Sends something flying so that it lands on `to` after `seconds`. */
export function lob(w: World, kind: ShotKind, from: Vec3, to: Vec3, seconds: number, held = 0) {
  const g = SHOTS[kind].gravity
  w.projectiles.push({
    id: w.nextProjectile++ % 60000, kind, owner: 0, pos: { ...from }, held,
    vel: { x: (to.x - from.x) / seconds, y: (to.y - from.y) / seconds + g * seconds / 2, z: (to.z - from.z) / seconds },
  })
}

/** Moves one thing a duck sent flying. False when it is used up. One that was blown back hurts ducks instead. */
export function flyFoeShot(w: World, ev: GameEvent[], r: Shell): boolean {
  if (r.held) { r.held--; return true }
  const kind = r.kind as ShotKind, def = SHOTS[kind], by = w.players.find(p => p.id === r.owner) ?? null
  r.vel.y -= def.gravity * DT
  const speed = Math.hypot(r.vel.x, r.vel.y, r.vel.z) || 1e-6, d = { x: r.vel.x / speed, y: r.vel.y / speed, z: r.vel.z / speed }, reach = speed * DT
  let t = rayWorld(w.map, r.pos, d, reach), hit = t < reach, prey: Player | null = null, foe: ReturnType<typeof rayFoe> = null
  if (r.owner) { foe = rayFoe(w, r.pos, d, t); if (foe) { t = foe.t; hit = true } }
  else {
    const s = PLAYER.radius + 0.12
    for (const p of w.players) {
      if (!p.alive) continue
      const h = rayBox(r.pos, d, p.pos.x - s, p.pos.y, p.pos.z - s, p.pos.x + s, p.pos.y + (p.sliding ? 1.2 : PLAYER.height), p.pos.z + s)
      if (h < t) { t = h; prey = p; hit = true }
    }
    for (const g of w.gadgets) {
      const h = GADGETS[g.kind].size ? rayGadget(g, r.pos, d) : Infinity
      if (h >= t) continue
      t = h; prey = null; hit = true
      g.hp = Math.max(1, g.hp - def.damage)
      if (g.hp <= 1) g.left = 0
    }
    const gen = guarded(w)
    if (gen && Math.hypot(r.pos.x - gen.pos.x, r.pos.z - gen.pos.z) < 1.6 && r.pos.y < gen.pos.y + 2.6 && r.pos.y > gen.pos.y) { gnaw(w, def.damage); return false }
  }
  r.pos = { x: r.pos.x + d.x * t, y: r.pos.y + d.y * t, z: r.pos.z + d.z * t }
  if (r.pos.y < w.map.waterY) hit = true
  if (!hit) return Math.hypot(r.pos.x, r.pos.z) < w.map.radius + 80
  if (!def.splash) {
    if (prey) strike(w, ev, prey, def.damage, { x: r.pos.x - d.x, y: r.pos.y, z: r.pos.z - d.z }, 2, 0)
    if (foe) hurtFoe(w, ev, foe.foe, by, def.damage * 5, foe.head, r.pos)
    return false
  }
  const at = { x: r.pos.x - d.x * 0.1, y: r.pos.y - d.y * 0.1, z: r.pos.z - d.z * 0.1 }
  ev.push(kind === 'egg' ? { t: 'foeact', kind: 'flyer', pos: at } : { t: 'boom', pos: at })
  if (r.owner) blastFoes(w, ev, at, by, def.splash + 1, def.damage * 4, def.push * 1.5)
  else splash(w, ev, at, def.splash, def.damage, def.push)
  return false
}

/** Hurts and throws everyone near a point, most in the middle. */
export function splash(w: World, ev: GameEvent[], at: Vec3, radius: number, amount: number, push: number) {
  for (const p of w.players) {
    if (!p.alive) continue
    const near = 1 - Math.hypot(Math.max(0, flat(p.pos, at) - PLAYER.radius), Math.max(0, p.pos.y - at.y, at.y - p.pos.y - PLAYER.height)) / radius
    if (near <= 0 || !canSee(w.map, { x: at.x, y: at.y + 0.3, z: at.z }, chest(p))) continue
    strike(w, ev, p, amount * (0.4 + 0.6 * near), at, push * 0.6 * (0.5 + near / 2), push * 0.7 * (0.5 + near / 2))
  }
}

// ---- getting about ----

/** Jumps to a spot in an arc `over` metres above the higher end. */
export function hopTo(f: LiveFoe, to: Vec3, over: number) {
  const top = Math.max(f.pos.y, to.y) + over, up = Math.sqrt(2 * GRAVITY * (top - f.pos.y)), left = Math.max(3, ticks(up / GRAVITY + Math.sqrt(2 * (top - to.y) / GRAVITY)))
  // Worked out for whole ticks, so it lands where it should.
  f.vel = { x: (to.x - f.pos.x) / (left * DT), y: (to.y - f.pos.y) / (left * DT) + GRAVITY * (left + 1) * DT / 2, z: (to.z - f.pos.z) / (left * DT) }
  f.hop = { to: { ...to }, left }
}

/** One tick of a jump or a fall. */
export function sail(w: World, ev: GameEvent[], f: LiveFoe) {
  f.vel.y -= GRAVITY * DT
  if (f.hop) {
    f.pos.x += f.vel.x * DT; f.pos.y += f.vel.y * DT; f.pos.z += f.vel.z * DT
    if (--f.hop.left > 0) return
    f.pos = f.hop.to; f.hop = null; f.vel = { x: 0, y: 0, z: 0 }
    return
  }
  const speed = Math.hypot(f.vel.x, f.vel.z), x = f.vel.x * DT, z = f.vel.z * DT
  if (speed > 0.1 && rayWorld(w.map, { x: f.pos.x, y: f.pos.y + 0.7, z: f.pos.z }, { x: f.vel.x / speed, y: 0, z: f.vel.z / speed }, speed * DT + FOES[f.kind].radius) < speed * DT + FOES[f.kind].radius) {
    f.vel.x *= -0.35; f.vel.z *= -0.35
  } else { f.pos.x += x; f.pos.z += z }
  const floor = floorUnder(w.map, f.pos.x, f.pos.y, f.pos.z), fall = -f.vel.y
  f.pos.y += f.vel.y * DT
  if (f.pos.y > floor || fall < 0) return
  f.pos.y = floor
  const thrower = w.players.find(p => p.id === f.by) ?? null, { map } = w
  const gone = (floor <= map.waterY + 0.01 && map.waterY - map.heightAt(f.pos.x, f.pos.z) > 1.2) || map.lava.some(l => f.pos.y <= l.pos.y + 0.05 && flat(f.pos, l.pos) < l.radius)
  f.loose = false; f.vel = { x: 0, y: 0, z: 0 }; f.path = []; f.planAt = 0
  if (f.kind !== 'flyer') { f.act = 'stun'; f.until = w.tick + ticks(0.7) }
  if (gone) hurtFoe(w, ev, f, thrower, 9999, false, f.pos)
  // Wind-up ducks do not like heights either.
  else if (fall > 13) hurtFoe(w, ev, f, thrower, (fall - 11) * 9, false, f.pos)
}

/** Makes a way to a place. False when it is another foe's turn. */
function plan(w: World, nav: Nav, f: LiveFoe, to: Vec3): boolean {
  if (planned >= 1) return false
  planned++
  let a = nav.here(f.pos)
  if (a < 0) {
    a = nav.nearest(f.pos.x, f.pos.z, f.pos.y)
    if (Math.hypot(flat(f.pos, nav.point(a)), f.pos.y - nav.floor[a]) > 1.6) { hopTo(f, nav.point(a), 1); f.planAt = w.tick + 5; return true }
  }
  const b = nav.nearest(to.x, to.z, to.y)
  f.path = a === b ? [] : stretch(nav, a, b, overview(nav, a, b, TASTE), TASTE, NONE)
  f.planAt = w.tick + 45 + Math.floor(random(w) * 30)
  return true
}

/** One tick along the way to a place. False when there is nowhere to go. */
function walk(w: World, nav: Nav, f: LiveFoe, to: Vec3, speed: number): boolean {
  if (w.tick >= f.planAt || (!f.path.length && w.tick >= f.planAt - 40)) plan(w, nav, f, to)
  if (f.hop) return true
  // Cut corners where the ground allows.
  if (f.path.length > 2 && (w.tick + f.id) % 5 === 0) {
    let k = 0
    while (k < 6 && k + 1 < f.path.length && f.path[k].via === -1 && f.path[k + 1].via === -1) k++
    if (k > 0 && nav.straight(f.pos, f.path[k].node)) f.path.splice(0, k)
  }
  const step = f.path[0]
  if (!step) return false
  const at = nav.point(step.node), dx = at.x - f.pos.x, dz = at.z - f.pos.z, d = Math.hypot(dx, dz), rise = at.y - f.pos.y
  if (step.via !== -1 || rise < -1.3 || (rise > 1 && d < 1.5)) {
    f.path.shift()
    face(f, at, 99)
    hopTo(f, at, step.via >= 0 ? 1.4 : 0.35)
    return true
  }
  face(f, at)
  const go = speed * DT
  if (d <= go + 0.05) f.path.shift()
  const k = Math.min(1, go / (d || 1))
  settle(w, f, f.pos.x + dx * k, f.pos.z + dz * k)
  return true
}

/** Puts it on the floor at (x, z), gently over steps. */
export function settle(w: World, f: LiveFoe, x: number, z: number) {
  const floor = floorUnder(w.map, x, f.pos.y + 0.3, z), rise = floor - f.pos.y
  f.pos = { x, y: Math.abs(rise) < 0.03 ? floor : f.pos.y + rise * 0.45, z }
}

/** Steps straight, if there is safe floor that way. */
function sidle(w: World, nav: Nav, f: LiveFoe, dx: number, dz: number, speed: number): boolean {
  const len = Math.hypot(dx, dz) || 1, x = dx / len, z = dz / len
  if (!nav.safe(f.pos.x + x * 0.9, f.pos.z + z * 0.9, f.pos.y, 1.2)) return false
  settle(w, f, f.pos.x + x * speed * DT, f.pos.z + z * speed * DT)
  return true
}

/** A place for ducks to come from: walkable, `min` to `max` metres from a point and out of everyone's sight if there is one. */
export function hideout(w: World, about: Vec3, min: number, max: number): Vec3 {
  const nav = navFor(w.map)
  let best: Vec3 | null = null, top = -Infinity
  for (let n = 0; n < 9; n++) {
    const a = random(w) * 6.283, r = min + random(w) * (max - min), node = nav.nodeAt(about.x + Math.cos(a) * r, about.z + Math.sin(a) * r, about.y + 6)
    if (!nav.open(node) || nav.weight[node] > 3) continue
    const at = nav.point(node)
    let score = -Math.abs(at.y - about.y)
    for (const p of w.players) if (p.alive) {
      const d = flat(p.pos, at)
      if (d < min * 0.7) score -= 60
      if (d < 70 && canSee(w.map, { x: p.pos.x, y: p.pos.y + PLAYER.eye, z: p.pos.z }, { x: at.x, y: at.y + 1, z: at.z })) score -= 40 - d * 0.3
    }
    if (score > top) { top = score; best = at }
    if (top > -4) break
  }
  return best ?? nav.point(nav.nearest(about.x + min, about.z, about.y))
}

// ---- thinking ----

/** Whom it goes for, or null with nobody left. */
function preyOf(w: World, f: LiveFoe): { pos: Vec3; p: Player | null; wide: number } | null {
  if ((w.tick + f.id) % 10 === 0 || !f.planAt) {
    let best = Infinity
    const near = (at: Vec3) => flat(at, f.pos) + Math.abs(at.y - f.pos.y) * 1.2
    f.prey = 0
    for (const p of w.players) { const d = near(p.pos) + (p.id === f.prey ? -3 : 0); if (p.alive && d < best) { best = d; f.prey = p.id } }
    for (const g of w.gadgets) if (g.kind === 'decoy') { const d = near(g.pos) * 0.6; if (d < best) { best = d; f.prey = -g.id } }
    // Three in five care more for the job than for people, unless one is in the way.
    if (guarded(w) && f.id % 5 < 3 && best > 7) f.prey = 0
  }
  if (f.prey > 0) { const p = w.players.find(p => p.id === f.prey); if (p?.alive) return { pos: p.pos, p, wide: 0.4 } }
  if (f.prey < 0) { const g = w.gadgets.find(g => g.id === -f.prey); if (g) return { pos: g.pos, p: null, wide: 0.4 } }
  const g = guarded(w)
  return g ? { pos: g.pos, p: null, wide: 1.5 } : null
}

const act = (w: World, f: LiveFoe, to: Foe['act'], seconds: number) => { f.act = to; f.until = w.tick + ticks(seconds) }
const over = (w: World, f: LiveFoe, wait: number) => { f.act = 'walk'; f.ready = w.tick + ticks(wait * might(w).wait * (0.8 + random(w) * 0.4)); f.planAt = Math.min(f.planAt, w.tick) }

/** Runs up and bites. */
function nipper(w: World, ev: GameEvent[], nav: Nav, f: LiveFoe, prey: NonNullable<ReturnType<typeof preyOf>>) {
  const d = flat(f.pos, prey.pos) - prey.wide, level = Math.abs(prey.pos.y - f.pos.y) < 1.7
  if (f.act === 'wind') {
    if (f.until - w.tick > 5) face(f, prey.pos)
    if (w.tick < f.until) return
    f.act = 'hit'; f.until = w.tick + BITE.ticks; f.hits = []
    ev.push({ t: 'foeact', kind: 'nipper', pos: { ...f.pos } })
  }
  if (f.act === 'hit') {
    const go = ahead(f.yaw)
    if (d > 0.7) sidle(w, nav, f, go.x, go.z, BITE.speed)
    for (const p of w.players) if (p.alive && !f.hits.includes(p.id) && flat(p.pos, f.pos) < BITE.touch && Math.abs(p.pos.y - f.pos.y) < 1.3) { f.hits.push(p.id); strike(w, ev, p, BITE.damage, f.pos, 4, 2) }
    if (!prey.p && prey.wide > 1 && d < 1.2 && !f.hits.length) { f.hits.push(0); gnaw(w, BITE.damage) }
    if (w.tick >= f.until) over(w, f, 1)
    return
  }
  if (d < BITE.reach && level && w.tick >= f.ready) return act(w, f, 'wind', WIND.nipper)
  if (d < 1.1 && level) return face(f, prey.pos)
  if (d < 12 && level && (w.tick + f.id) % 6 === 0) f.sees = nav.straight(f.pos, nav.nearest(prey.pos.x, prey.pos.z, prey.pos.y))
  if (d < 12 && level && f.sees) {
    face(f, prey.pos)
    // From all sides, not in a row.
    const side = d > 4 ? ((f.id % 3) - 1) * 0.5 : 0, go = ahead(f.yaw + side)
    if (sidle(w, nav, f, go.x, go.z, WALK.nipper)) { f.path = []; f.planAt = w.tick; return }
  }
  walk(w, nav, f, prey.pos, WALK.nipper)
}

/** Keeps its distance and spits corks. */
function gunner(w: World, ev: GameEvent[], nav: Nav, f: LiveFoe, prey: NonNullable<ReturnType<typeof preyOf>>) {
  const muzzle = { x: f.pos.x, y: f.pos.y + 1.25, z: f.pos.z }, d = flat(f.pos, prey.pos), to = chest(prey)
  if ((w.tick + f.id) % 5 === 0) f.sees = d < 34 && canSee(w.map, muzzle, to)
  if (f.act === 'wind') {
    face(f, prey.pos)
    if (w.tick < f.until) return
    f.act = 'hit'; f.until = w.tick; f.fired = 0
  }
  if (f.act === 'hit') {
    if (w.tick < f.until) return
    const go = ahead(f.yaw), from = { x: muzzle.x + go.x * 0.7, y: muzzle.y, z: muzzle.z + go.z * 0.7 }, len = Math.max(1, Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z))
    // It leads a little, never enough for someone who changes direction.
    const lead = prey.p ? len / CORK * 0.4 : 0, x = to.x + (prey.p?.vel.x ?? 0) * lead + (random(w) - 0.5) * len * 0.06, z = to.z + (prey.p?.vel.z ?? 0) * lead + (random(w) - 0.5) * len * 0.06
    lob(w, 'cork', from, { x, y: to.y, z }, len / CORK)
    ev.push({ t: 'foeact', kind: 'gunner', pos: from })
    f.until = w.tick + 7
    if (++f.fired > might(w).level) over(w, f, 2.1)
    return
  }
  if (f.sees && d < 30) {
    face(f, prey.pos)
    if (w.tick >= f.ready && w.projectiles.length < MOST_SHOTS) return act(w, f, 'wind', WIND.gunner)
    const go = ahead(f.yaw), side = f.id % 2 ? 1 : -1
    if (d < 9) { if (!sidle(w, nav, f, -go.x, -go.z, WALK.gunner)) sidle(w, nav, f, go.z * side, -go.x * side, WALK.gunner); return }
    if (d < 21) { if ((w.tick + f.id * 17) % 90 < 45) sidle(w, nav, f, go.z * side, -go.x * side, WALK.gunner * 0.5); return }
  }
  walk(w, nav, f, prey.pos, WALK.gunner)
}

/** Winds itself up and barrels through. */
function roller(w: World, ev: GameEvent[], nav: Nav, f: LiveFoe, prey: NonNullable<ReturnType<typeof preyOf>>) {
  const d = flat(f.pos, prey.pos)
  if (f.act === 'wind') {
    if (f.until - w.tick > 10) face(f, prey.pos)
    if (w.tick < f.until) return
    act(w, f, 'hit', CHARGE.seconds); f.hits = []
    ev.push({ t: 'foeact', kind: 'roller', pos: { ...f.pos } })
  }
  if (f.act === 'hit') {
    const go = ahead(f.yaw), step = CHARGE.speed * DT, wall = rayWorld(w.map, { x: f.pos.x, y: f.pos.y + 1.1, z: f.pos.z }, { x: go.x, y: 0, z: go.z }, 1.3 + step) < 1.3 + step
    if (wall) { ev.push({ t: 'foeact', kind: 'roller', pos: { x: f.pos.x + go.x, y: f.pos.y + 1, z: f.pos.z + go.z } }); act(w, f, 'stun', CHARGE.stun); f.ready = w.tick + ticks(4); return }
    if (!sidle(w, nav, f, go.x, go.z, CHARGE.speed)) { act(w, f, 'stun', CHARGE.stun * 0.6); f.ready = w.tick + ticks(3); return }
    for (const p of w.players) if (p.alive && !f.hits.includes(p.id) && flat(p.pos, f.pos) < 1.9 && Math.abs(p.pos.y - f.pos.y) < 1.8) { f.hits.push(p.id); strike(w, ev, p, CHARGE.damage, f.pos, CHARGE.throw, CHARGE.throw * 0.75) }
    if (!prey.p && prey.wide > 1 && d < 2.8) { gnaw(w, CHARGE.damage * 2); act(w, f, 'stun', 1.2); f.ready = w.tick + ticks(4); return }
    if (w.tick >= f.until) over(w, f, 2.6)
    return
  }
  if ((w.tick + f.id) % 6 === 0) f.sees = d < 18 && Math.abs(prey.pos.y - f.pos.y) < 2 && nav.straight(f.pos, nav.nearest(prey.pos.x, prey.pos.z, prey.pos.y))
  if (f.sees) {
    face(f, prey.pos)
    if (w.tick >= f.ready) return act(w, f, 'wind', WIND.roller)
    if (d < 6) return
  }
  walk(w, nav, f, prey.pos, WALK.roller)
}

/** Circles above everything, swoops and drops eggs. */
function flyer(w: World, ev: GameEvent[], f: LiveFoe, prey: { pos: Vec3 }) {
  const d = flat(f.pos, prey.pos), go = ahead(f.yaw), diving = f.act === 'hit'
  if (f.act === 'wind') {
    // Hangs in the air, wings up.
    face(f, prey.pos)
    f.pos.y += 1.6 * DT
    if (w.tick < f.until) return
    act(w, f, 'hit', 1.5); f.fired = 0
    f.aim = { ...prey.pos }
  }
  let speed = WALK.flyer * (d > 25 ? 1.2 : 0.7)
  if (diving) {
    speed = 13
    if (flat(f.pos, f.aim) > 2 && f.fired === 0) face(f, f.aim, 3)
    if (f.fired < 2 && flat(f.pos, f.aim) < 5.5 - f.fired * 2.5) {
      f.fired++
      const from = { x: f.pos.x, y: f.pos.y - 0.2, z: f.pos.z }
      if (w.projectiles.length < MOST_SHOTS + 4) w.projectiles.push({ id: w.nextProjectile++ % 60000, kind: 'egg', owner: 0, pos: from, vel: { x: go.x * 6, y: -2, z: go.z * 6 } })
    }
    if (w.tick >= f.until) over(w, f, 3)
  } else {
    if (d > 11) face(f, prey.pos)
    else face(f, { x: f.pos.x + go.x * 3 + go.z * 2, y: 0, z: f.pos.z + go.z * 3 - go.x * 2 })
    if (d < 15 && w.tick >= f.ready) return act(w, f, 'wind', WIND.flyer)
  }
  const x = f.pos.x + go.x * speed * DT, z = f.pos.z + go.z * speed * DT
  // Over whatever is there and a little ahead.
  const roof = Math.max(...[0, 4].map(k => { const o = { x: x + go.x * k, y: 90, z: z + go.z * k }; return 90 - rayWorld(w.map, o, { x: 0, y: -1, z: 0 }, 100) }))
  const want = Math.max(roof + 2.5, Math.max(prey.pos.y, w.map.waterY) + (diving ? 4.5 : 8)), rate = roof + 1.5 > f.pos.y ? 14 : 6
  f.pos = { x, y: f.pos.y + Math.max(-rate * DT, Math.min(rate * DT, want - f.pos.y)), z }
}

/** Ducks do not stand inside each other. */
function part(w: World, nav: Nav) {
  for (let i = 0; i < w.foes.length; i++) for (let j = i + 1; j < w.foes.length; j++) {
    const a = w.foes[i], b = w.foes[j]
    if (a.kind === 'nest' || b.kind === 'nest' || Math.abs(a.pos.y - b.pos.y) > 1.5) continue
    const x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z, d = Math.hypot(x, z), room = (a.kind === 'boss' || b.kind === 'boss' ? 4 : 0.15) + FOES[a.kind].radius + FOES[b.kind].radius
    if (d >= room || d < 1e-4) continue
    const push = Math.min(0.08, (room - d) / 2)
    for (const [f, s] of [[a, -1], [b, 1]] as const) {
      if (f.kind === 'boss' || f.hop || f.loose) continue
      const nx = f.pos.x + x / d * push * s, nz = f.pos.z + z / d * push * s
      if (f.kind === 'flyer' || nav.safe(nx, nz, f.pos.y, 0.7)) { f.pos.x = nx; f.pos.z = nz }
    }
  }
}

/** Once a tick while playing or in results, after players have moved and shot. */
export function stepFoes(w: World, ev: GameEvent[]): void {
  if (!w.foes.length) return
  planned = 0
  const nav = navFor(w.map)
  // Whoever was first last time goes later, so that everyone gets a turn at finding the way.
  for (let n = 0; n < w.foes.length; n++) {
    const f = w.foes[(n + w.tick) % w.foes.length]
    if (!f || f.kind === 'nest') continue
    if (f.boss) { if (w.phase === 'playing') stepBoss(w, ev, f); continue }
    if (f.hop || f.loose) { sail(w, ev, f); continue }
    if (w.phase !== 'playing') { f.act = 'walk'; continue }
    if (f.act === 'stun') { if (w.tick >= f.until) f.act = 'walk'; continue }
    const prey = preyOf(w, f)
    if (!prey) { f.act = 'walk'; continue }
    if (f.kind === 'nipper') nipper(w, ev, nav, f, prey)
    else if (f.kind === 'gunner') gunner(w, ev, nav, f, prey)
    else if (f.kind === 'roller') roller(w, ev, nav, f, prey)
    else flyer(w, ev, f, prey)
    // Lost, or left behind by the fight: it turns up again somewhere useful.
    if (flat(f.spot, f.pos) > 1.5 || f.act !== 'walk' || w.tick < f.ready + 60) { f.spot = { ...f.pos }; f.since = w.tick }
    else if (w.tick - f.since > ticks(6) && (!f.sees || flat(f.pos, prey.pos) > 30)) {
      f.pos = hideout(w, prey.pos, 18, 32); f.path = []; f.planAt = 0; f.since = w.tick; f.spot = { ...f.pos }
      if (f.kind === 'flyer') f.pos.y += 6
    }
  }
  part(w, nav)
  for (const f of w.foes) record(w.tracks.foes, f.id, w.tick, f)
}
