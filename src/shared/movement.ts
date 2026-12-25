// Movement on foot. The simulation and client prediction both call exactly `movePlayer`, so it depends only on the
// player object, the input, the map and the running chaos kind.
//
// For the simulation:
// - `movePlayer` returns what happened this tick as `Moved` bits, 0 for nothing. Turn them into events:
//     Moved.Jump -> { t: 'jump', by }          Moved.Hook -> { t: 'hook', by, pos: p.hook }, the hook bit
//     Moved.Pad  -> { t: 'pad', by, pos }      Moved.Zip  -> { t: 'zip', by }, got onto a zipline
//     Moved.Dash -> { t: 'ability', by, cls: 'scout', pos }
//     Moved.Tug  -> the hook caught something loose: call `startTug` with `move.hookLen`. Comes with Moved.Hook.
//   This replaces guessing jumps from a change in vel.y, which pads and hooks would also set off.
// - It counts `hookWait` down for everyone and `abilityWait` for scouts only. Other classes' abilityWait is left alone.
// - Call `letGo(p)` when a player dies or is taken off their feet some other way: it drops the hook and the zipline.
//   Getting into a buggy already does.
// - A late input is repeated without most buttons (REPEATED in sim.ts). Keep Button.Grapple in there, or one lost
//   message drops the hook.
// - Pass the chaos kind to both `movePlayer` and `driveBuggy`, in the simulation and in prediction. Buggy pads already
//   raise their own 'pad' event in stepVehicles.
import { brow, hookTarget, type Loot } from './anchor.ts'
import { CLASSES, DT, HOOK, PLAYER, TICK_RATE, WEAPONS, ZIP } from './constants.ts'
import { boxesNear, rayWorld } from './space.ts'
import { Button, type Box, type ChaosKind, type ClassId, type Input, type MapDef, type Vec3, type WeaponId } from './types.ts'

/**
 * Every movement timer besides the public Player fields. They live on the player object as `move`, and the
 * snapshot trailer carries every key at full precision, so adding one here is enough. Missing means all zero.
 */
export const ZERO_MOVE = {
  coyote: 0, buffer: 0, slideWait: 0,
  /** Buttons of the last tick, to spot new presses. */
  held: 0,
  /** The anchor while hooked. While `vault` runs: the direction over the ledge, and its height. */
  hookX: 0, hookY: 0, hookZ: 0,
  /** Ticks: a press stays wanted, the pull still lasts, the hook is not ready, the push over a ledge still lasts. */
  hookWant: 0, hookLeft: 0, hookWait: 0, vault: 0,
  /** What the hook does (`Mode`), rope length, or what was caught (see `Target.id`), ticks since it bit, 1 once a tap has set it going by itself. */
  hookMode: 0, hookLen: 0, hookAge: 0, hookAuto: 0,
  /** Ticks the hook has been getting nowhere, or ticks on this cable. */
  stall: 0,
  /** Side a wall was touched in the air (1 +x, 2 -x, 3 +z, 4 -z), ticks it still counts, ticks of running up it left. */
  wall: 0, wallLeft: 0, climb: 0,
  /** Metres along the cable from its `a` end, the way we ride (1 is towards `b`), and ticks until we can grab one again. */
  zipAt: 0, zipDir: 0, zipWait: 0,
  /** 1 while in the air because of a jump. */
  leapt: 0,
  padWait: 0,
  /** Ticks this dash lasts, the speed kept after it, ticks left to use the second one, ticks until both are back. */
  dash: 0, dashKeep: 0, dashOpen: 0, dashWait: 0,
  /** Building: ticks until everything used up can be carried again, and until the next piece can be placed. */
  spent: 0, buildWait: 0,
  /** Ticks a press of Slide still counts as timed to the landing. */
  hop: 0,
  /** Metres a stair or kerb just lifted the feet, fading out: whoever draws the body takes it off its height. */
  rise: 0,
}
export type MoveState = { -readonly [K in keyof typeof ZERO_MOVE]: number }
export interface Mover {
  pos: Vec3; vel: Vec3; yaw: number; pitch: number; grounded: boolean; sliding: boolean
  alive?: boolean; vehicle?: number | null; move?: MoveState
  id?: number; team?: number
  cls?: ClassId; weapon?: WeaponId; hook?: Vec3 | null; zip?: number | null; hookWait?: number; abilityWait?: number
}

/** What `movePlayer` reports, as bits. */
export const Moved = { Jump: 1, Hook: 2, Pad: 4, Zip: 8, Dash: 16, Tug: 32 } as const
/** What the hook is doing. */
const Mode = { Zip: 0, Swing: 1, Tug: 2 } as const

const EPS = 1e-4
const BUTTONS = Object.values(Button).reduce((a, b) => a | b, 0)
const COYOTE_TICKS = 4
const BUFFER_TICKS = 4
const SLIDE_WAIT_TICKS = 12
const SLIDE_FROM = 7
const SLIDE_END = 5.5
const SLIDE_FRICTION = 8
/** A slide pressed within `ticks` before landing gains `gain`, up to `most`. */
const HOP = { ticks: 6, gain: 1.4, most: 15 }
const MAX_FALL = 40
/** Terrain steeper than this (rise over run) cannot be stood on. */
const MAX_SLOPE = 1.2
/** Terrain steeper than this is a wall. */
const CLIFF = 4
/** Height on the body the rope pulls at, and the closest it pulls. */
const CHEST = 1
const ARRIVE = 1.5
const VAULT_TICKS = 24
const VAULT_SPEED = 14
/** Let go within this many ticks and it was a tap: the hook takes you all the way by itself. */
const TAP_TICKS = 8
/** `take`: hardest the rope slows a fall, so that it bites over a few ticks. `reel`: metres a second it gets shorter, `quick` to clear the ground. */
const SWING = { take: 130, reel: 2.5, quick: 13, steer: 20, turn: 36, fast: 15, pump: 11, launch: 9, hop: 7, clear: 1.3, least: 6, ticks: 180, stall: 7 }
/** Running up a wall, and jumping off it. */
const WALL = { ticks: 9, speed: 6.5, off: 8.5, up: 8.5, grace: 5 }
const ZIP_WAIT_TICKS = 12
const PAD_WAIT_TICKS = 8
const VENT_SPEED = 15
const DASH = { speed: 28, ticks: 6, after: 13, open: 2.5 }
/** How far past the land edge anyone can get. */
export const SEA_MARGIN = 12

const num = (v: unknown) => (Number.isFinite(v) ? (v as number) : 0)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Makes any client input safe. Applying it twice changes nothing. */
export function cleanInput(i: Input): Input {
  let moveX = clamp(num(i.moveX), -1, 1), moveZ = clamp(num(i.moveZ), -1, 1)
  const len = Math.hypot(moveX, moveZ)
  if (len > 1 + 1e-9) { moveX /= len; moveZ /= len }
  return {
    seq: Math.max(0, Math.floor(num(i.seq))), moveX, moveZ,
    yaw: num(i.yaw) % (Math.PI * 2), pitch: clamp(num(i.pitch), -1.55, 1.55), buttons: num(i.buttons) & BUTTONS,
    // Without a usable view tick, no rewind.
    viewTick: Number.isFinite(i.viewTick) ? i.viewTick : Number.MAX_SAFE_INTEGER,
  }
}

/** The body is round, seen from above. */
const overColumn = (b: Box, x: number, z: number) => {
  const dx = x - clamp(x, b.min.x, b.max.x), dz = z - clamp(z, b.min.z, b.max.z)
  return dx * dx + dz * dz < (PLAYER.radius - EPS) ** 2
}
const touches = (b: Box, x: number, y: number, z: number) =>
  y + PLAYER.height > b.min.y + EPS && y < b.max.y - EPS && overColumn(b, x, z)

/** Would a player with feet here be inside a box? */
export const blocked = (map: MapDef, x: number, y: number, z: number) => boxesNear(map, x, z).some(n => touches(map.boxes[n], x, y, z))

/** Terrain rise per metre along x and z. */
function gradient(map: MapDef, x: number, z: number): [number, number] {
  const e = 0.5
  return [map.heightAt(x + e, z) - map.heightAt(x - e, z), map.heightAt(x, z + e) - map.heightAt(x, z - e)]
}

/** Keeps a point inside the playable circle and removes outward speed. */
export function keepInside(o: { pos: Vec3; vel: Vec3 }, map: MapDef) {
  const d = Math.hypot(o.pos.x, o.pos.z), max = map.radius + SEA_MARGIN
  if (d <= max) return
  const nx = o.pos.x / d, nz = o.pos.z / d, out = Math.max(0, o.vel.x * nx + o.vel.z * nz)
  o.pos.x = nx * max; o.pos.z = nz * max
  o.vel.x -= nx * out; o.vel.z -= nz * out
}

/** What a move ran into: the direction away from it, 0 0 for nothing. */
interface Hit { nx: number; nz: number }
/** Takes away whatever part of v points into a wall. */
function along(v: { x: number; z: number }, nx: number, nz: number) {
  const into = v.x * nx + v.z * nz
  if (into < 0) { v.x -= nx * into; v.z -= nz * into }
}

/**
 * Moves over the ground by less than the radius, sliding round corners and along walls: `d` and the speed lose what
 * points into them. Anything up to `step` higher than the feet is climbed, 0 for nothing.
 */
function moveFlat(m: Mover, map: MapDef, d: { x: number; z: number }, step: number, hit: Hit) {
  if (!d.x && !d.z) return
  const { pos } = m, ox = pos.x, oz = pos.z, { y } = pos, near = boxesNear(map, ox + d.x, oz + d.z), far = Math.hypot(d.x, d.z)
  // A box we already overlap never blocks, so nobody can get stuck inside one.
  const solid = near.map(n => map.boxes[n]).filter(b => y + PLAYER.height > b.min.y + EPS && !touches(b, ox, y, oz))
  const stop = (nx: number, nz: number) => { hit.nx = nx; hit.nz = nz; along(d, nx, nz); along(m.vel, nx, nz) }
  let x = ox + d.x, z = oz + d.z
  /** Pushes out of everything higher than `low`, the deepest first. False when there is no room. */
  const push = (low: number) => {
    for (let n = 0; n < 6; n++) {
      let deep = EPS, nx = 0, nz = 0
      for (const b of solid) {
        if (b.max.y <= low + EPS) continue
        const dx = x - clamp(x, b.min.x, b.max.x), dz = z - clamp(z, b.min.z, b.max.z), gap = Math.hypot(dx, dz)
        if (PLAYER.radius - gap > deep && gap > 0) { deep = PLAYER.radius - gap; nx = dx / gap; nz = dz / gap }
      }
      if (!nx && !nz) return !solid.some(b => b.max.y > low + EPS && overColumn(b, x, z))
      x += nx * deep; z += nz * deep
      stop(nx, nz)
    }
    return false
  }
  let ok = push(y + step)
  if (ok && step) {
    let top = -Infinity
    for (const b of solid) if (b.max.y > y + EPS && overColumn(b, x, z)) top = Math.max(top, b.max.y)
    if (top > -Infinity) {
      if (!near.some(n => touches(map.boxes[n], x, top, z))) { m.move!.rise += top - y; pos.y = top }
      else ok = push(y)
    }
  }
  /** A cliff is a wall, and rising ground must not lift anyone into a ceiling. */
  const land = (x: number, z: number) => {
    const at = map.heightAt(x, z), rise = at - pos.y
    return rise <= EPS || (rise <= far * CLIFF && !near.some(n => touches(map.boxes[n], x, at, z) && !touches(map.boxes[n], ox, pos.y, oz)))
  }
  if (ok && !land(x, z)) {
    // Along the foot of it.
    const [gx, gz] = gradient(map, x, z), steep = Math.max(EPS, Math.hypot(gx, gz)), nx = -gx / steep, nz = -gz / steep
    const go = { x: x - ox, z: z - oz }
    along(go, nx, nz)
    ok = false
    for (const [tx, tz] of [[go.x, go.z], [x - ox, 0], [0, z - oz]]) {
      if ((!tx && !tz) || !land(ox + tx, oz + tz) || solid.some(b => touches(b, ox + tx, pos.y, oz + tz))) continue
      if (tx === go.x && tz === go.z) stop(nx, nz)
      else { if (!tx) d.x = m.vel.x = 0; else d.z = m.vel.z = 0; hit.nx = nx; hit.nz = nz }
      x = ox + tx; z = oz + tz
      ok = true
      break
    }
  }
  if (ok) { pos.x = x; pos.z = z; return }
  // Wedged.
  pos.y = y
  hit.nx = -d.x / far || hit.nx; hit.nz = -d.z / far || hit.nz
  d.x = d.z = m.vel.x = m.vel.z = 0
}

/** Metres a corner may be in the way for the feet to go round it by themselves, and the fastest they step aside. */
const ROUND = { most: 0.5, speed: 4.5 }
/** How far to step aside this tick for a corner or door post just ahead that would only be clipped. */
function sidestep(m: Mover, map: MapDef, step: number, wx: number, wz: number): { x: number; z: number } | null {
  const { pos, vel } = m, going = Math.hypot(vel.x, vel.z), want = Math.hypot(wx, wz)
  // Already stopped against it, what counts is where the feet want to go.
  const pushing = going < 3 && step > 0 && want > 0.5
  if (going < 3 && !pushing) return null
  const speed = Math.max(3, going), fx = pushing ? wx / want : vel.x / going, fz = pushing ? wz / want : vel.z / going, y = pos.y + step
  for (let far = 0.35; far <= Math.max(0.7, speed * 0.16); far += 0.35) {
    const x = pos.x + fx * far, z = pos.z + fz * far
    let left = 0, right = 0
    for (const n of boxesNear(map, x, z)) {
      const b = map.boxes[n]
      if (b.max.y <= y + EPS || !touches(b, x, pos.y, z) || touches(b, pos.x, pos.y, pos.z)) continue
      // How wide it is across our way.
      for (const cx of [b.min.x, b.max.x]) for (const cz of [b.min.z, b.max.z]) {
        const side = (cx - pos.x) * -fz + (cz - pos.z) * fx
        right = Math.max(right, side + PLAYER.radius); left = Math.min(left, side - PLAYER.radius)
      }
    }
    if (!left && !right) continue
    const go = right < -left ? right : left, sx = -fz * go, sz = fx * go
    if (Math.abs(go) > ROUND.most || blocked(map, x + sx, y, z + sz)) return null
    const part = Math.min(1, ROUND.speed * DT / Math.abs(go), speed * DT / Math.max(EPS, far - 0.2))
    return { x: sx * part, z: sz * part }
  }
  return null
}

/** Returns what the feet landed on. */
function moveUp(m: Mover, map: MapDef, d: number): 'box' | 'land' | null {
  const { pos } = m
  let to = pos.y + d, on: 'box' | 'land' | null = null
  for (const n of boxesNear(map, pos.x, pos.z)) {
    const b = map.boxes[n]
    if (!overColumn(b, pos.x, pos.z)) continue
    if (d <= 0 && pos.y >= b.max.y - EPS && to <= b.max.y) { to = b.max.y; on = 'box' }
    else if (d > 0 && pos.y + PLAYER.height <= b.min.y + EPS && to + PLAYER.height > b.min.y) { to = b.min.y - PLAYER.height; m.vel.y = 0 }
  }
  const land = map.heightAt(pos.x, pos.z)
  if (to <= land) { to = land; on = 'land' }
  pos.y = to
  return on
}

/** Moves (vx, vz) towards a target velocity by at most `by`. */
function approach(v: Vec3, tx: number, tz: number, by: number) {
  const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz)
  if (d <= by) { v.x = tx; v.z = tz } else { v.x += dx / d * by; v.z += dz / d * by }
}

/** Lets go of the hook and the zipline, keeping the speed. */
export function letGo(p: { hook?: Vec3 | null; zip?: number | null }): void {
  p.hook = null; p.zip = null
}

/** Moves by a vector in parts short enough that nothing is skipped. `on` is what the feet landed on. */
function sweep(m: Mover, map: MapDef, dx: number, dy: number, dz: number, step: number) {
  const parts = Math.max(1, Math.ceil(Math.max(Math.hypot(dx, dz), Math.abs(dy)) / 0.35)), d = { x: dx / parts, z: dz / parts }
  const out = { on: null as 'box' | 'land' | null, nx: 0, nz: 0 }
  for (let n = 0; n < parts; n++) {
    moveFlat(m, map, d, step, out)
    const got = moveUp(m, map, dy / parts)
    if (got) { out.on = got; m.vel.y = Math.max(0, m.vel.y); dy = Math.max(0, dy) }
  }
  return out
}

/** Highest edge above the feet that hands reach, and how fast they pull up. */
const MANTLE = { high: 1.35, speed: 8 }
/** Pulls up onto an edge in front, when there is one in reach with room on it. */
function mantle(m: Mover, s: MoveState, map: MapDef, nx: number, nz: number, far = 0) {
  const { pos } = m, reach = PLAYER.radius + far + 0.02
  const top = brow(map, { x: pos.x - nx * reach, y: pos.y + 0.3, z: pos.z - nz * reach }, -nx, -nz)
  if (top === null || top <= pos.y + 0.31 && !blocked(map, pos.x - nx * (far + 0.3), pos.y, pos.z - nz * (far + 0.3)) || top - pos.y > MANTLE.high) return
  if (blocked(map, pos.x, top + 0.01, pos.z) || blocked(map, pos.x - nx * (far + 0.35), top + 0.01, pos.z - nz * (far + 0.35))) return
  s.vault = VAULT_TICKS
  s.hookX = -nx; s.hookZ = -nz; s.hookY = top
}

/** Metres to whatever stops us that way, up to 2. */
function roomTo(map: MapDef, { x, y, z }: Vec3, dx: number, dz: number) {
  let far = 0
  while (far < 2 && !blocked(map, x + dx * (far + 0.1), y, z + dz * (far + 0.1))) far += 0.1
  return far
}

/** Holds the change since `was` to what a body can take in one tick. */
function gently(v: Vec3, was: Vec3, most = 5.5) {
  const x = v.x - was.x, y = v.y - was.y, z = v.z - was.z, k = most / Math.max(most, Math.hypot(x, y, z))
  v.x = was.x + x * k; v.y = was.y + y * k; v.z = was.z + z * k
}

/** In fast flight towards a wall: turns the speed along it, or up it when met head on, before it is reached. */
function skirt(m: Mover, map: MapDef, roped: boolean) {
  const { pos, vel } = m, flat = Math.hypot(vel.x, vel.z)
  if (flat < 7) return
  const fx = vel.x / flat, fz = vel.z / flat, far = flat * 0.4 + 1
  // Hanging on a rope the height will change; in free flight only what lies on the way counts.
  const rise = roped ? 0 : vel.y / flat, k = 1 / Math.hypot(1, rise)
  const look = (side: number) => {
    const o = { x: pos.x - fz * side, y: pos.y + 0.5, z: pos.z + fx * side }, t = rayWorld(map, o, { x: fx * k, y: rise * k, z: fz * k }, far) * k
    if (t >= far * k - EPS) return null
    const x = o.x + fx * t, z = o.z + fz * t
    // Coming down on a floor is no wall.
    return roped || rayWorld(map, { x: x - fx * 0.5, y: o.y + rise * t + 0.6, z: z - fz * 0.5 }, { x: fx, y: 0, z: fz }, 0.8) < 0.8 ? { x, z, t } : null
  }
  const l = look(-0.35), r = look(0.35)
  if (!l && !r) return
  // The way out of the wall: square to the line between both hits, or sideways from the one.
  let nx = -fx, nz = -fz
  if (l && r) {
    const x = r.x - l.x, z = r.z - l.z, d = Math.max(EPS, Math.hypot(x, z))
    nx = z / d; nz = -x / d
    if (nx * fx + nz * fz > 0) { nx = -nx; nz = -nz }
  } else { const away = l ? 1 : -1; nx = -fx * 0.5 - fz * away; nz = -fz * 0.5 + fx * away; const d = Math.hypot(nx, nz); nx /= d; nz /= d }
  const into = -(vel.x * nx + vel.z * nz), room = Math.max(0, Math.min(l?.t ?? Infinity, r?.t ?? Infinity) * Math.max(0.2, -(nx * fx + nz * fz)) - PLAYER.radius)
  const may = room * 6
  if (into <= may) return
  const speed = Math.hypot(flat, vel.y), tx = vel.x + nx * into, tz = vel.z + nz * into, ty = Math.max(vel.y, 0) + into * 0.35, side = Math.max(EPS, Math.hypot(tx, ty, tz))
  const go = Math.sqrt(Math.max(0, speed * speed - may * may)) * 0.96 / side
  vel.x = tx * go - nx * may; vel.y = ty * go; vel.z = tz * go - nz * may
}

/** The top of what we are hooked to, when it is close above the anchor and there is room to get up there. */
function ledge(m: Mover, s: MoveState, map: MapDef): number | null {
  const { pos } = m, dx = s.hookX - pos.x, dz = s.hookZ - pos.z, d = Math.hypot(dx, dz)
  if (d < 0.05 || d > 2.5) return null
  const top = brow(map, { x: s.hookX, y: s.hookY, z: s.hookZ }, dx / d, dz / d)
  if (top === null) return null
  for (let y = pos.y; y < top; y += PLAYER.height * 0.9) if (blocked(map, pos.x, y, pos.z)) return null
  return blocked(map, pos.x, top + 0.01, pos.z) ? null : top
}

function unhook(m: Mover, s: MoveState, wait: number = HOOK.cooldown) {
  m.hook = null
  s.hookWait = Math.round(wait * TICK_RATE)
}

/** From here on the hook pulls us straight there without being held. */
function zipOn(s: MoveState) {
  s.hookMode = Mode.Zip
  s.hookAuto = 1
  s.hookLeft = Math.round(HOOK.hold * TICK_RATE)
  s.hookLen = HOOK.range * 2
  s.stall = 0
}

/** Where a zip pulls the chest to: just over the edge it is hooked to, when there is one with room on it, else the anchor. */
function zipEnd(m: Mover, s: MoveState, map: MapDef): { x: number; y: number; z: number; top: number | null; left: number } {
  const { pos } = m, x = s.hookX - pos.x, z = s.hookZ - pos.z, d = Math.hypot(x, z)
  let top = d > 0.05 ? brow(map, { x: s.hookX, y: s.hookY, z: s.hookZ }, x / d, z / d) : null
  if (top !== null && blocked(map, s.hookX + x / d * 0.5, top + 0.01, s.hookZ + z / d * 0.5)) top = null
  const y = (top === null ? s.hookY : top + CHEST + 0.3) - pos.y - CHEST
  return { x, y, z, top, left: Math.max(EPS, Math.hypot(x, y, z)) }
}

/** Lets go of a zip if it is time to: released, jumped off, pulled long enough, or there. */
function checkZip(m: Mover, s: MoveState, map: MapDef, holding: boolean, jump: boolean): number {
  const { pos, vel } = m, { left, top: crest } = zipEnd(m, s, map), top = left < 4 ? ledge(m, s, map) : null
  if (++s.hookAge <= TAP_TICKS && !holding) s.hookAuto = 1
  // Without an edge to climb, stay hanging there, but not for long unless held.
  const there = left < ARRIVE && (top !== null || crest !== null || pos.y > s.hookY - 0.6)
  if (s.hookAuto && left < ARRIVE + 0.3) s.hookLeft = Math.min(s.hookLeft, 8)
  s.hookLeft--
  // A fall being caught is no hold-up.
  if (left < s.hookLen - 0.05 || vel.y < -2) { s.hookLen = left; s.stall = 0 } else s.stall++
  // Caught on something on the way: drop off with a hop, and ready to throw again.
  const caught = s.stall > 9 && (left > ARRIVE || m.grounded)
  if (caught && !jump) {
    unhook(m, s, HOOK.miss)
    vel.y = Math.max(vel.y, 6)
    m.grounded = false
    return 0
  }
  if ((holding || s.hookAuto) && !jump && !there && s.hookLeft > 0) return 0
  unhook(m, s)
  if (there && crest !== null) vel.y = Math.min(vel.y, Math.max(4, vel.y - 5))
  if (top !== null && pos.y < top) {
    const d = Math.hypot(s.hookX - pos.x, s.hookZ - pos.z)
    // Arriving lands you on it. Letting go early instead keeps all the speed.
    if (there) vel.y = Math.min(vel.y, VAULT_SPEED)
    s.hookX = (s.hookX - pos.x) / d; s.hookZ = (s.hookZ - pos.z) / d; s.hookY = top
    s.vault = VAULT_TICKS
    m.grounded = false
  } else if (there && crest === null) {
    const keep = Math.min(1, 12 / Math.max(EPS, Math.hypot(vel.x, vel.y, vel.z)))
    vel.x *= keep; vel.y *= keep; vel.z *= keep
  }
  // On the ground, or still able to jump, the normal jump does it.
  if (!jump || m.grounded) return 0
  vel.y += s.vault ? 0 : 4
  s.buffer = 0
  return Moved.Jump
}

/** Ends a swing when released, jumped off or at the top of the far side, with a kick onwards. A tap turns it into a zip. */
function checkSwing(m: Mover, s: MoveState, holding: boolean, jump: boolean): number {
  const { pos, vel } = m, x = s.hookX - pos.x, y = s.hookY - pos.y - CHEST, z = s.hookZ - pos.z
  s.hookAge++
  if (!holding && !jump && s.hookAge <= TAP_TICKS) { zipOn(s); return 0 }
  const past = x * vel.x + z * vel.z < 0
  // Far enough up the other side: hanging on would only swing us back, or over the top.
  const out = Math.hypot(x, z), over = past && s.hookAge > TAP_TICKS && (out > y * 0.8 || (vel.y < 1.5 && out > y * 0.6))
  if (s.stall > SWING.stall && !over && !jump && holding) { zipOn(s); return 0 }
  if (holding && !jump && !over && --s.hookLeft > 0) return 0
  const speed = Math.hypot(vel.x, vel.y, vel.z), good = speed > 8
  unhook(m, s, good ? HOOK.chain : HOOK.cooldown)
  if (good && !m.grounded) {
    const flat = Math.hypot(vel.x, vel.z), more = flat > 1 ? 1 + 2.5 / flat : 1
    vel.x *= more; vel.z *= more
    // On the way up it lifts, on the way down it only lets go.
    vel.y += jump ? 7.5 : clamp(3.4 + vel.y * 0.2, 0, 5) * clamp(1 + vel.y / 4, 0, 1)
    limit(vel, HOOK.top)
  } else if (jump && !m.grounded) vel.y += 5
  if (!jump || m.grounded) return 0
  s.buffer = 0
  return Moved.Jump
}

function limit(v: Vec3, top: number) {
  const k = top / Math.max(top, Math.hypot(v.x, v.y, v.z))
  v.x *= k; v.y *= k; v.z *= k
}

/** Throws the hook. Returns what it did, 0 for nothing in reach. `chained` never pulls us down. */
function fireHook(m: Mover, s: MoveState, map: MapDef, loot: Loot | undefined, chained: boolean): number {
  const t = hookTarget(map, m, chained ? undefined : loot), { vel } = m
  if (!t || (chained && t.kind !== 'swing' && (m.grounded || t.pos.y < m.pos.y + PLAYER.eye))) {
    s.hookWait = Math.round(HOOK.miss * TICK_RATE)
    return 0
  }
  s.hookWant = 0
  m.hook = { x: s.hookX = t.pos.x, y: s.hookY = t.pos.y, z: s.hookZ = t.pos.z }
  s.hookAge = s.hookAuto = s.stall = 0
  if (t.kind === 'tug') {
    s.hookMode = Mode.Tug
    s.hookLen = t.id
    s.hookLeft = 24
    if (t.id < 0) {
      // An enemy: we fly at each other.
      const x = t.pos.x - m.pos.x, z = t.pos.z - m.pos.z, d = Math.max(EPS, Math.hypot(x, z))
      vel.x = x / d * 11; vel.z = z / d * 11; vel.y = Math.max(vel.y, 5)
      m.grounded = m.sliding = false
      s.coyote = s.vault = 0
      s.hookLeft = 9
    }
    return Moved.Hook | Moved.Tug
  }
  s.vault = 0
  m.sliding = false
  s.hookMode = t.kind === 'swing' ? Mode.Swing : Mode.Zip
  s.hookLeft = t.kind === 'swing' ? SWING.ticks : Math.round(HOOK.hold * TICK_RATE)
  s.hookLen = Math.hypot(s.hookX - m.pos.x, s.hookY - m.pos.y - CHEST, s.hookZ - m.pos.z)
  if (t.kind === 'swing' && m.grounded) {
    // Off the ground with a leap towards it.
    const x = s.hookX - m.pos.x, z = s.hookZ - m.pos.z, d = Math.max(EPS, Math.hypot(x, z)), along = (vel.x * x + vel.z * z) / d
    if (along < SWING.launch) { vel.x += x / d * (SWING.launch - along); vel.z += z / d * (SWING.launch - along) }
    vel.y = Math.max(vel.y, SWING.hop)
    m.grounded = false
    s.coyote = 0
  }
  return Moved.Hook
}

/** Keeps the line on what it caught until that is here. */
function holdTug(m: Mover, s: MoveState, loot: Loot | undefined) {
  const id = s.hookLen, thing = id > 0 ? loot?.pickups.find(k => k.id === id && k.available) : loot?.players.find(q => q.id === -id && q.alive)
  if (thing) m.hook = { x: s.hookX = thing.pos.x, y: s.hookY = thing.pos.y + (id > 0 ? 0.5 : 1), z: s.hookZ = thing.pos.z }
  const d = Math.hypot(s.hookX - m.pos.x, s.hookY - m.pos.y - CHEST, s.hookZ - m.pos.z)
  if (--s.hookLeft <= 0 || d < 1.8 || (loot && !thing)) unhook(m, s, id > 0 ? HOOK.miss : HOOK.yankWait)
}

/** The rope of a zip: a spring along it, a pendulum across it. */
function pullHook(m: Mover, s: MoveState, map: MapDef, wx: number, wz: number) {
  const { vel } = m, { left, top, ...to } = zipEnd(m, s, map), x = to.x / left, y = to.y / left, z = to.z / left
  vel.x += wx * PLAYER.airAccel * DT; vel.z += wz * PLAYER.airAccel * DT
  const along = vel.x * x + vel.y * y + vel.z * z, want = Math.min(HOOK.speed, top === null ? Math.max(0, left - 0.8) * 6 : 8 + left * 4)
  const pull = along < want ? Math.min(HOOK.pull * DT, want - along) : left < 6 ? want - along : 0
  const swing = 1 - 1.8 * DT
  vel.x = (vel.x - x * along) * swing + x * (along + pull)
  vel.y = (vel.y - y * along) * swing + y * (along + pull)
  vel.z = (vel.z - z * along) * swing + z * (along + pull)
}

/** The highest thing to stand on at or below y. */
export function floorUnder(map: MapDef, x: number, y: number, z: number): number {
  let floor = Math.max(map.waterY, map.heightAt(x, z))
  for (const n of boxesNear(map, x, z)) {
    const b = map.boxes[n]
    if (b.max.y <= y + 0.6 && b.max.y > floor && overColumn(b, x, z)) floor = b.max.y
  }
  return floor
}

/** The rope of a swing: a pendulum that never touches the ground and is worth steering. */
function swingHook(m: Mover, s: MoveState, map: MapDef, wx: number, wz: number, gravity: number) {
  const { pos, vel } = m
  let speed = Math.hypot(vel.x, vel.y, vel.z)
  // Steering turns fast flight, it does not speed it up; that is what the bottom of the arc is for.
  const fast = speed > SWING.fast, steer = (fast ? SWING.turn : SWING.steer) * DT
  vel.x += wx * steer; vel.z += wz * steer
  if (fast) limit(vel, speed)
  vel.y -= gravity * DT

  const dx = s.hookX - pos.x, dy = s.hookY - pos.y - CHEST, dz = s.hookZ - pos.z
  const d = Math.max(EPS, Math.hypot(dx, dy, dz)), x = dx / d, y = dy / d, z = dz / d
  // Low point of the arc against what lies ahead of us.
  let floor = -Infinity
  for (const t of [0, 0.3, 0.6]) floor = Math.max(floor, floorUnder(map, pos.x + vel.x * t, pos.y, pos.z + vel.z * t))
  const most = Math.max(SWING.least, s.hookY - floor - CHEST - SWING.clear)
  // Slack is wound in at once.
  s.hookLen = Math.min(s.hookLen, d + 0.4)
  s.hookLen = Math.max(Math.min(SWING.least, s.hookLen), s.hookLen - clamp((s.hookLen - most) * 0.5, SWING.reel * DT, SWING.quick * DT))

  // Speed away from the anchor beyond what the rope has left is taken up over a few ticks and turned into speed along the arc.
  const away = -(vel.x * x + vel.y * y + vel.z * z), may = clamp((s.hookLen - d) * 7, -SWING.quick, 60)
  if (away > may) {
    const next = Math.max(may, away - SWING.take * DT), tx = vel.x + x * away, ty = vel.y + y * away, tz = vel.z + z * away, along = Math.hypot(tx, ty, tz)
    const more = along > 0.5 && away > 0 ? Math.sqrt(along * along + Math.max(0, away * away - Math.max(0, next) ** 2) * 0.85) / along : 1
    vel.x = tx * more - x * next; vel.y = ty * more - y * next; vel.z = tz * more - z * next
  }
  // The push at the bottom.
  speed = Math.hypot(vel.x, vel.y, vel.z)
  const flat = Math.hypot(vel.x, vel.z)
  if (y > 0.55 && flat > 2 && (wx * vel.x + wz * vel.z) > 0.2 * flat && speed < HOOK.top - 2) {
    const k = 1 + SWING.pump * (y - 0.4) * DT / speed
    vel.x *= k; vel.y *= k; vel.z *= k
  }
  limit(vel, HOOK.top)
  // Skims over the ground rather than hitting it: what falling loses goes forwards.
  const over = Math.max(0, pos.y - floorUnder(map, pos.x + vel.x * DT * 2, pos.y, pos.z + vel.z * DT * 2)), sink = -over * 6
  if (vel.y < sink && flat > 4) {
    const go = Math.hypot(vel.x, vel.z), more = Math.sqrt(go * go + (vel.y * vel.y - sink * sink) * 0.7) / go
    vel.x *= more; vel.z *= more; vel.y = sink
  }
}

const cable = (map: MapDef, n: number) => {
  const { a, b } = map.ziplines[n], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, len = Math.hypot(x, y, z)
  return { a, len, x: x / len, y: y / len, z: z / len }
}

/** Grabs the closest cable in reach of the hands. */
function grabZip(m: Mover, s: MoveState, map: MapDef, aim: Vec3): boolean {
  const { pos, vel } = m, hands = pos.y + ZIP.hang
  let best = ZIP.reach, found = -1, at = 0
  for (let n = 0; n < map.ziplines.length; n++) {
    const { a, len, x, y, z } = cable(map, n)
    const t = clamp((pos.x - a.x) * x + (hands - a.y) * y + (pos.z - a.z) * z, 0, len)
    const d = Math.hypot(a.x + x * t - pos.x, a.y + y * t - hands, a.z + z * t - pos.z)
    if (d <= best) { best = d; found = n; at = t }
  }
  if (found < 0) return false
  const { len, x, y, z } = cable(map, found)
  s.zipAt = at
  s.zipDir = aim.x * x + aim.y * y + aim.z * z >= 0 ? 1 : -1
  // Standing at an end, there is only one way to go.
  if (at < 2) s.zipDir = 1
  else if (len - at < 2) s.zipDir = -1
  // What does not go along the cable is swung out over the first ticks.
  const go = vel.x * x + vel.y * y + vel.z * z, speed = clamp(go * s.zipDir, 4, ZIP.speed) * s.zipDir
  vel.x += x * (speed - go); vel.y += y * (speed - go); vel.z += z * (speed - go)
  limit(vel, ZIP.speed)
  s.stall = 0
  m.zip = found
  m.grounded = false; m.sliding = false
  s.leapt = 0; s.vault = 0; s.coyote = 0; s.buffer = 0
  return true
}

function offZip(m: Mover, s: MoveState) {
  m.zip = null
  s.zipWait = ZIP_WAIT_TICKS
}

/** One tick along the cable. */
function rideZip(m: Mover, s: MoveState, map: MapDef) {
  const { pos, vel } = m, { a, len, x, y, z } = cable(map, m.zip!), along = vel.x * x + vel.y * y + vel.z * z
  // A blast or an air cannon knocks riders off.
  const ease = Math.min(0.25, 0.05 * ++s.stall), young = s.stall < 8, swing = young ? 0.7 : 0
  const px = (vel.x - x * along) * swing, py = (vel.y - y * along) * swing, pz = (vel.z - z * along) * swing
  if (!young && Math.hypot(vel.x - x * along, vel.y - y * along, vel.z - z * along) > 5) return offZip(m, s)
  const speed = Math.min(ZIP.speed, Math.max(0, along * s.zipDir) + ZIP.accel * DT) * s.zipDir
  const at = clamp(s.zipAt + speed * DT, 0, len), step = at - s.zipAt
  // Swing in under the cable over the first few ticks.
  const ox = (a.x + x * s.zipAt - pos.x) * ease + px * DT, oy = (a.y + y * s.zipAt - ZIP.hang - pos.y) * ease + py * DT, oz = (a.z + z * s.zipAt - pos.z) * ease + pz * DT
  const tx = pos.x + x * step + ox, tz = pos.z + z * step + oz
  s.zipAt = at
  // Legs up over the lip of a platform.
  sweep(m, map, x * step + ox, y * step + oy, z * step + oz, 1.3)
  if (Math.hypot(pos.x - tx, pos.z - tz) > 0.05) {
    vel.x = vel.y = vel.z = 0
    return offZip(m, s)
  }
  vel.x = x * speed + px; vel.y = y * speed + py; vel.z = z * speed + pz
  if (at > 0 && at < len) return
  // The end: step off running.
  const flat = Math.max(EPS, Math.hypot(vel.x, vel.z)), keep = Math.min(1, Math.max(PLAYER.sprint, flat - 5) / flat)
  vel.x *= keep; vel.z *= keep; vel.y = 0
  offZip(m, s)
}

/** The scout's double dash. Returns whether one started. */
function dash(m: Mover, s: MoveState, press: boolean, wx: number, wz: number): boolean {
  if (s.dashOpen > 0 && --s.dashOpen === 0) s.dashWait = Math.round(CLASSES.scout.cooldown * TICK_RATE)
  else s.dashWait = Math.max(0, s.dashWait - 1)
  if (!press || s.dashWait > 0) return false
  if (s.dashOpen > 0) { s.dashOpen = 0; s.dashWait = Math.round(CLASSES.scout.cooldown * TICK_RATE) }
  else s.dashOpen = Math.round(DASH.open * TICK_RATE)
  if (m.hook) unhook(m, s)
  if (m.zip != null) offZip(m, s)
  const { vel } = m, before = Math.hypot(vel.x, vel.z), len = Math.hypot(wx, wz), speed = Math.max(DASH.speed, before)
  vel.x = (len > 0.1 ? wx / len : -Math.sin(m.yaw)) * speed
  vel.z = (len > 0.1 ? wz / len : -Math.cos(m.yaw)) * speed
  // A dash into a second dash must not keep dash speed for ever.
  s.dashKeep = Math.max(DASH.after, s.dash > 0 ? s.dashKeep : before)
  s.dash = DASH.ticks
  s.vault = 0
  m.sliding = false
  return true
}

/** One tick of on-foot movement. `loot` is what the hook can pull over. Returns `Moved` bits. */
export function movePlayer(p: { pos: Vec3 }, raw: Input, map: MapDef, chaos: ChaosKind | null = null, loot?: Loot): number {
  const m = p as Mover
  if (m.alive === false || m.vehicle != null) return 0
  const i = cleanInput(raw), { pos, vel } = m
  const s = (m.move ??= { ...ZERO_MOVE })
  const has = (b: number) => (i.buttons & b) !== 0
  const pressed = i.buttons & ~s.held
  s.held = i.buttons
  m.yaw = i.yaw; m.pitch = i.pitch
  const landed = m.grounded && s.leapt === 1
  let did = 0

  const gravity = PLAYER.gravity * (chaos === 'moon' ? PLAYER.moon : 1)
  const run = (CLASSES[m.cls ?? 'trooper'] ?? CLASSES.trooper).speed * (m.weapon && WEAPONS[m.weapon].melee ? 1.15 : 1) * (chaos === 'speed' ? PLAYER.coffee : 1)
  const sin = Math.sin(i.yaw), cos = Math.cos(i.yaw), flat = Math.cos(i.pitch)
  const wx = -sin * i.moveZ + cos * i.moveX, wz = -cos * i.moveZ - sin * i.moveX
  const aim = { x: -sin * flat, y: Math.sin(i.pitch), z: -cos * flat }
  const wading = map.waterY - pos.y > 0.5
  const top = (has(Button.Aim) ? PLAYER.aim : has(Button.Sprint) && i.moveZ > 0.1 ? PLAYER.sprint : PLAYER.walk) * (wading ? 0.6 : 1) * run

  s.coyote = m.grounded ? COYOTE_TICKS : Math.max(0, s.coyote - 1)
  s.buffer = has(Button.Jump) ? BUFFER_TICKS : Math.max(0, s.buffer - 1)
  if (!m.sliding) s.slideWait = Math.max(0, s.slideWait - 1)
  s.hookWait = Math.max(0, s.hookWait - 1)
  // Pressed too early, or with nothing in reach: it goes on trying for as long as it is held.
  s.hookWant = pressed & Button.Grapple ? BUFFER_TICKS : has(Button.Grapple) && s.hookWant > 0 ? s.hookWant : Math.max(0, s.hookWant - 1)
  s.zipWait = Math.max(0, s.zipWait - 1)
  s.padWait = Math.max(0, s.padWait - 1)
  s.wallLeft = Math.max(0, s.wallLeft - 1)
  s.spent = Math.max(0, s.spent - 1)
  s.buildWait = Math.max(0, s.buildWait - 1)
  s.hop = pressed & Button.Slide ? HOP.ticks : Math.max(0, s.hop - 1)
  s.rise = Math.abs(s.rise) < 0.002 ? 0 : s.rise * 0.62
  if (m.grounded) { s.leapt = s.vault = s.wallLeft = 0; s.climb = WALL.ticks }
  if (!has(Button.Grapple)) s.hookAge = m.hook ? s.hookAge : 0

  if (m.cls === 'scout') {
    if (dash(m, s, (pressed & Button.Ability) !== 0, wx, wz)) did |= Moved.Dash
    // While the second dash is still to be had, show the whole wait it will end in: pressing Q must be seen to do something.
    m.abilityWait = s.dashOpen > 0 ? s.dashOpen * DT + CLASSES.scout.cooldown : s.dashWait * DT
  }
  const jump = (pressed & Button.Jump) !== 0, holding = has(Button.Grapple)
  if (m.hook) {
    // Pressed again while it flies us somewhere: drop that and throw a new one.
    if (s.hookAuto && pressed & Button.Grapple) unhook(m, s, HOOK.chain)
    else if (s.hookMode === Mode.Tug) holdTug(m, s, loot)
    else did |= s.hookMode === Mode.Swing ? checkSwing(m, s, holding, jump) : checkZip(m, s, map, holding, jump)
  } else if (holding && s.hookWait === 0 && s.dash === 0 && (s.hookWant > 0 || (m.grounded ? s.hookMode === Mode.Swing && s.hookAge > 0 : vel.y < -2 && s.vault === 0))) {
    // Held on while falling, or after a swing that ended on the ground, it finds the next thing by itself.
    const got = fireHook(m, s, map, loot, s.hookWant === 0)
    if (got && m.zip != null) offZip(m, s)
    did |= got
  }
  m.hookWait = s.hookWait * DT
  /** Hanging on the rope, not just holding the other end of something. */
  const roped = m.hook != null && s.hookMode !== Mode.Tug

  if (m.zip != null && !map.ziplines[m.zip]) m.zip = null
  if (m.zip != null && pressed & (Button.Jump | Button.Use)) {
    offZip(m, s)
    s.buffer = 0
    if (pressed & Button.Jump) { vel.y = Math.max(0, vel.y) + ZIP.hop; did |= Moved.Jump }
  } else if (m.zip == null && !roped && s.zipWait === 0 && s.dash === 0) {
    const jumping = !m.grounded && (s.leapt === 1 || (pressed & Button.Jump) !== 0)
    if ((jumping || pressed & Button.Use) && grabZip(m, s, map, aim)) did |= Moved.Zip
  }
  if (m.zip != null) {
    rideZip(m, s, map)
    return did
  }

  let speed = Math.hypot(vel.x, vel.z)
  if (s.dash > 0) s.dash--
  else if (s.dashKeep > 0) {
    // The rest of a dash runs out over a few ticks.
    const to = Math.max(s.dashKeep, speed - 4.5)
    if (speed > to && !roped) { vel.x *= to / speed; vel.z *= to / speed; speed = to }
    if (speed <= s.dashKeep || roped) s.dashKeep = 0
  }
  const vent = roped ? undefined : map.vents.find(v => pos.y > v.pos.y - 1 && pos.y < v.top + 1 && Math.hypot(pos.x - v.pos.x, pos.z - v.pos.z) < v.radius)

  if (m.grounded && !m.sliding && !wading && !roped && s.dash === 0 && has(Button.Slide) && s.slideWait === 0 && speed >= SLIDE_FROM) {
    // Pressed just before touching down, a slide out of a jump gains a little every time.
    const most = HOP.most * run, gain = landed && s.hop > 0 && speed < most ? Math.min(most, speed + HOP.gain) : speed
    const boost = Math.max(gain, Math.min(speed + 4.5, PLAYER.slide * run)) / speed
    vel.x *= boost; vel.z *= boost; speed *= boost
    m.sliding = true; s.slideWait = SLIDE_WAIT_TICKS
  }
  const was = { ...vel }
  if (roped && s.hookMode === Mode.Swing) { swingHook(m, s, map, wx, wz, gravity); skirt(m, map, true); gently(vel, was) }
  else if (roped) { pullHook(m, s, map, wx, wz); if (speed > 7) skirt(m, map, true); gently(vel, was) }
  else if (s.dash > 0) { /* Straight on. */ }
  else if (m.sliding) {
    // Steer without gaining speed, lose speed to friction, gain it downhill.
    const [gx, gz] = gradient(map, pos.x, pos.z)
    const onLand = pos.y - map.heightAt(pos.x, pos.z) < 0.05
    vel.x += wx * 10 * DT; vel.z += wz * 10 * DT
    const keep = Math.max(0, speed - SLIDE_FRICTION * DT) / Math.max(EPS, Math.hypot(vel.x, vel.z))
    vel.x *= keep; vel.z *= keep
    if (onLand) { vel.x -= gx * PLAYER.gravity * 0.6 * DT; vel.z -= gz * PLAYER.gravity * 0.6 * DT }
    if (Math.hypot(vel.x, vel.z) < SLIDE_END || wading) m.sliding = false
  } else if (m.grounded) {
    // Speed above the running limit (from a slide or a blast) bleeds off gently.
    const bleeding = speed > top + 0.5, idle = wx === 0 && wz === 0
    approach(vel, wx * top, wz * top, (bleeding ? PLAYER.accel * (idle ? 0.8 : 0.35) : idle ? PLAYER.stop : PLAYER.accel) * run * DT)
  } else if (s.vault > 0 && wx * s.hookX + wz * s.hookZ > -0.1) {
    s.vault--
    const rise = s.hookY + 0.1 - pos.y, go = Math.min(clamp(wx * s.hookX + wz * s.hookZ, 0, 1) * (Math.max(top, speed) - 7) + 7, rise > 0 ? roomTo(map, pos, s.hookX, s.hookZ) / (rise / MANTLE.speed + DT) : Infinity)
    approach(vel, s.hookX * go, s.hookZ * go, 120 * DT)
    // Slows down to just clear the edge, unless thrown past it at full speed.
    if (rise > 0 && vel.y <= VAULT_SPEED) vel.y = Math.min(vel.y + 4, Math.max(Math.min(vel.y, VAULT_SPEED), MANTLE.speed), rise * 10 + 2) + gravity * DT
    // Over the edge and moving: the rest is falling.
    if (pos.y >= s.hookY && speed > 5) s.vault = 0
  } else if (wx !== 0 || wz !== 0) {
    const reach = Math.max(top, speed)
    approach(vel, wx * reach, wz * reach, PLAYER.airAccel * run * (vent ? 2 : 1) * DT)
    // Turning in the air costs no speed.
    const now = Math.hypot(vel.x, vel.z)
    if (now < speed && now > 1 && wx * vel.x + wz * vel.z > 0.5 * now) { vel.x *= speed / now; vel.z *= speed / now }
  }

  if (!roped && !m.grounded && !vent && s.vault === 0 && s.dash === 0 && speed > 11 && (wx !== 0 || wz !== 0)) { skirt(m, map, false); gently(vel, was) }

  let walking = m.grounded && !roped
  if (s.buffer > 0 && s.coyote > 0 && !roped && s.dash === 0) {
    vel.y = PLAYER.jump
    s.buffer = 0; s.coyote = 0; s.leapt = 1
    m.sliding = false; walking = false
    did |= Moved.Jump
  } else if (jump && s.wallLeft > 0 && !m.grounded && !roped && s.dash === 0) {
    // Off the wall, and a little up.
    const out = s.wall & 1 ? -WALL.off : WALL.off
    if (s.wall < 3) vel.x = out; else vel.z = out
    vel.y = Math.max(vel.y, WALL.up)
    s.wallLeft = s.buffer = 0; s.leapt = 1
    did |= Moved.Jump
  } else if (s.wallLeft > 0 && s.climb > 0 && has(Button.Sprint) && !roped && !vent && s.vault === 0 && s.dash === 0 && vel.y > -6) {
    // Still pushing into it: a few steps up.
    const push = s.wall < 3 ? wx : wz
    if ((s.wall & 1 ? push : -push) > 0.6) { s.climb--; vel.y = Math.max(vel.y, WALL.speed + gravity * DT) }
  }
  // The rope of a zip carries half the weight; a swing has seen to its own.
  const weight = roped && s.hookMode === Mode.Swing ? 0 : gravity * (roped ? 0.5 : vel.y < 0 && s.leapt === 1 ? PLAYER.fall : 1) * DT
  if (vent) {
    // Rises fast, then hovers just above the top so any ledge up there can be stepped onto.
    const lift = Math.min(VENT_SPEED, (vent.top + 0.5 - pos.y) * 4)
    vel.y = vel.y < lift ? Math.min(lift, vel.y + 70 * DT) : Math.max(lift, vel.y - weight)
  } else if (s.dash > 0) vel.y = 0
  else vel.y = Math.max(-MAX_FALL, vel.y - weight)
  if (vel.y > 0) walking = false

  const before = Math.hypot(vel.x, vel.y, vel.z), step = roped ? 1.1 : walking ? PLAYER.step : 0
  const aside = roped || speed >= 3 && wx * vel.x + wz * vel.z <= 0.6 * speed ? null : sidestep(m, map, step, wx, wz)
  const { nx, nz, ...feet } = sweep(m, map, vel.x * DT + (aside?.x ?? 0), vel.y * DT, vel.z * DT + (aside?.z ?? 0), step)
  let { on } = feet
  if (!m.grounded && s.dash === 0 && (nx || nz)) {
    s.wall = Math.abs(nx) > Math.abs(nz) ? (nx < 0 ? 1 : 2) : nz < 0 ? 3 : 4
    s.wallLeft = WALL.grace
    if (!roped && !vent && s.vault === 0 && on === null && vel.y > -12 && wx * nx + wz * nz < -0.5) mantle(m, s, map, nx, nz)
  }
  // Seen coming, the edge is climbed without bumping into it first.
  else if (!m.grounded && on === null && !roped && !vent && s.vault === 0 && s.dash === 0 && speed > 4 && vel.y > -6 && wx * vel.x + wz * vel.z > 0.7 * speed) {
    const go = Math.hypot(vel.x, vel.z), dx = vel.x / go, dz = vel.z / go, far = roomTo(map, pos, dx, dz)
    if (go > 4 && far < go * 0.14) {
      // Edges run along x or z: up it squarely.
      const flat = Math.abs(dx) > Math.abs(dz)
      if (Math.max(Math.abs(dx), Math.abs(dz)) > 0.8) mantle(m, s, map, flat ? -Math.sign(dx) : 0, flat ? 0 : -Math.sign(dz), far)
    }
  }
  keepInside(m, map)
  if (roped && s.hookMode === Mode.Swing) {
    // Smack into a wall: straight up it instead of dangling there.
    const now = Math.hypot(vel.x, vel.y, vel.z)
    s.stall = before - now > 7 ? SWING.stall + 1 : now < 5 ? s.stall + 1 : 0
  }

  if (!on && walking) {
    // Stay on the ground when walking down slopes and steps.
    let floor = map.heightAt(pos.x, pos.z)
    for (const n of boxesNear(map, pos.x, pos.z)) {
      const b = map.boxes[n]
      if (b.max.y <= pos.y + EPS && overColumn(b, pos.x, pos.z)) floor = Math.max(floor, b.max.y)
    }
    if (pos.y - floor <= PLAYER.step) { if (floor > map.heightAt(pos.x, pos.z) + EPS || pos.y - floor > 0.2) s.rise += floor - pos.y; pos.y = floor; vel.y = 0; on = 'box' }
  }
  if (on === 'land' && !roped) {
    const [gx, gz] = gradient(map, pos.x, pos.z), slope = Math.hypot(gx, gz)
    if (slope > MAX_SLOPE) {
      // Too steep: lose uphill speed and slip down.
      const nx = gx / slope, nz = gz / slope, up = Math.max(0, vel.x * nx + vel.z * nz) + 1.5
      vel.x -= nx * up; vel.z -= nz * up
      on = null
    }
  }
  m.grounded = on !== null && vel.y <= 0
  if (m.grounded) vel.y = 0
  else m.sliding = false

  if (s.padWait === 0) for (const pad of map.pads) {
    if (Math.abs(pos.y - pad.pos.y) > 0.6 || Math.hypot(pos.x - pad.pos.x, pos.z - pad.pos.z) > pad.radius) continue
    if (m.hook) unhook(m, s)
    vel.x = pad.vel.x; vel.y = pad.vel.y; vel.z = pad.vel.z
    m.grounded = false; m.sliding = false
    s.padWait = PAD_WAIT_TICKS
    s.coyote = s.buffer = s.dash = s.vault = s.leapt = 0
    did |= Moved.Pad
    break
  }
  return did
}
