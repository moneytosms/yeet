// Movement on foot. The simulation and client prediction both call exactly `movePlayer`, so it depends only on the
// player object, the input, the map and the running chaos kind.
//
// For the simulation:
// - `movePlayer` returns what happened this tick as `Moved` bits, 0 for nothing. Turn them into events:
//     Moved.Jump -> { t: 'jump', by }          Moved.Hook -> { t: 'hook', by, pos: p.hook }, the hook bit
//     Moved.Pad  -> { t: 'pad', by, pos }      Moved.Zip  -> { t: 'zip', by }, got onto a zipline
//     Moved.Dash -> { t: 'ability', by, cls: 'scout', pos }
//   This replaces guessing jumps from a change in vel.y, which pads and hooks would also set off.
// - It counts `hookWait` down for everyone and `abilityWait` for scouts only. Other classes' abilityWait is left alone.
// - Call `letGo(p)` when a player dies or is taken off their feet some other way: it drops the hook and the zipline.
//   Getting into a buggy already does.
// - A late input is repeated without most buttons (REPEATED in sim.ts). Keep Button.Grapple in there, or one lost
//   message drops the hook.
import { DT, PLAYER } from './constants.ts'
import { boxesNear } from './space.ts'
import { Button, type Box, type ChaosKind, type Input, type MapDef, type Vec3 } from './types.ts'

/**
 * Every movement timer besides the public Player fields. They live on the player object as `move`, and the
 * snapshot trailer carries every key at full precision, so adding one here is enough. Missing means all zero.
 */
export const ZERO_MOVE = { coyote: 0, buffer: 0, slideWait: 0 }
export type MoveState = { -readonly [K in keyof typeof ZERO_MOVE]: number }
export interface Mover {
  pos: Vec3; vel: Vec3; yaw: number; pitch: number; grounded: boolean; sliding: boolean
  alive?: boolean; vehicle?: number | null; move?: MoveState
}

/** What `movePlayer` reports, as bits. */
export const Moved = { Jump: 1, Hook: 2, Pad: 4, Zip: 8, Dash: 16 } as const

const EPS = 1e-4
const COYOTE_TICKS = 4
const BUFFER_TICKS = 4
const SLIDE_WAIT_TICKS = 12
const SLIDE_FROM = 7
const SLIDE_END = 5.5
const SLIDE_FRICTION = 8
const MAX_FALL = 40
/** Terrain steeper than this (rise over run) cannot be stood on. */
const MAX_SLOPE = 1.2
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
    yaw: num(i.yaw) % (Math.PI * 2), pitch: clamp(num(i.pitch), -1.55, 1.55), buttons: num(i.buttons) & 1023,
    // Without a usable view tick, no rewind.
    viewTick: Number.isFinite(i.viewTick) ? i.viewTick : Number.MAX_SAFE_INTEGER,
  }
}

const overColumn = (b: Box, x: number, z: number) =>
  x + PLAYER.radius > b.min.x + EPS && x - PLAYER.radius < b.max.x - EPS &&
  z + PLAYER.radius > b.min.z + EPS && z - PLAYER.radius < b.max.z - EPS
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

function moveFlat(m: Mover, map: MapDef, axis: 'x' | 'z', d: number, canStep: boolean) {
  if (!d) return
  const { pos } = m, old = pos[axis], next = old + d
  const x = axis === 'x' ? next : pos.x, z = axis === 'z' ? next : pos.z
  let to = next, top = -Infinity
  for (const n of boxesNear(map, x, z)) {
    const b = map.boxes[n]
    // A box we already overlap never blocks, so nobody can get stuck inside one.
    if (!touches(b, x, pos.y, z) || touches(b, pos.x, pos.y, pos.z)) continue
    if (canStep && b.max.y - pos.y <= PLAYER.step + EPS) top = Math.max(top, b.max.y)
    else to = d > 0 ? Math.min(to, b.min[axis] - PLAYER.radius) : Math.max(to, b.max[axis] + PLAYER.radius)
  }
  if (top > -Infinity) {
    if (to === next && !blocked(map, x, top, z)) pos.y = top
    else to = old
  }
  if (to !== next) m.vel[axis] = 0
  pos[axis] = to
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

/** One tick of on-foot movement. Returns `Moved` bits. */
export function movePlayer(p: { pos: Vec3 }, raw: Input, map: MapDef, _chaos: ChaosKind | null = null): number {
  const m = p as Mover
  if (m.alive === false || m.vehicle != null) return 0
  const i = cleanInput(raw), { pos, vel } = m
  const s = (m.move ??= { ...ZERO_MOVE })
  const has = (b: number) => (i.buttons & b) !== 0
  m.yaw = i.yaw; m.pitch = i.pitch

  const sin = Math.sin(i.yaw), cos = Math.cos(i.yaw)
  const wx = -sin * i.moveZ + cos * i.moveX, wz = -cos * i.moveZ - sin * i.moveX
  const wading = map.waterY - pos.y > 0.5
  const top = (has(Button.Aim) ? PLAYER.aim : has(Button.Sprint) && i.moveZ > 0.1 ? PLAYER.sprint : PLAYER.walk) * (wading ? 0.6 : 1)
  let speed = Math.hypot(vel.x, vel.z)

  s.coyote = m.grounded ? COYOTE_TICKS : Math.max(0, s.coyote - 1)
  s.buffer = has(Button.Jump) ? BUFFER_TICKS : Math.max(0, s.buffer - 1)
  if (!m.sliding) s.slideWait = Math.max(0, s.slideWait - 1)

  if (m.grounded && !m.sliding && !wading && has(Button.Slide) && s.slideWait === 0 && speed >= SLIDE_FROM) {
    const boost = Math.max(speed, PLAYER.slide) / speed
    vel.x *= boost; vel.z *= boost; speed *= boost
    m.sliding = true; s.slideWait = SLIDE_WAIT_TICKS
  }
  if (m.sliding) {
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
    const bleeding = speed > top + 0.5 && (wx !== 0 || wz !== 0)
    approach(vel, wx * top, wz * top, (bleeding ? PLAYER.accel * 0.4 : PLAYER.accel) * DT)
  } else if (wx !== 0 || wz !== 0) {
    const reach = Math.max(top, speed)
    approach(vel, wx * reach, wz * reach, PLAYER.airAccel * DT)
  }

  let walking = m.grounded, did = 0
  if (s.buffer > 0 && s.coyote > 0) {
    vel.y = PLAYER.jump
    s.buffer = 0; s.coyote = 0
    m.sliding = false; walking = false
    did |= Moved.Jump
  }
  vel.y = Math.max(-MAX_FALL, vel.y - PLAYER.gravity * DT)
  if (vel.y > 0) walking = false

  const parts = Math.max(1, Math.ceil(Math.max(Math.abs(vel.x), Math.abs(vel.y), Math.abs(vel.z)) * DT / 0.35))
  let on: 'box' | 'land' | null = null
  for (let n = 0; n < parts; n++) {
    moveFlat(m, map, 'x', vel.x * DT / parts, walking)
    moveFlat(m, map, 'z', vel.z * DT / parts, walking)
    const got = moveUp(m, map, vel.y * DT / parts)
    if (got) { on = got; vel.y = Math.max(0, vel.y) }
  }
  keepInside(m, map)

  if (!on && walking) {
    // Stay on the ground when walking down slopes and steps.
    let floor = map.heightAt(pos.x, pos.z)
    for (const n of boxesNear(map, pos.x, pos.z)) {
      const b = map.boxes[n]
      if (b.max.y <= pos.y + EPS && overColumn(b, pos.x, pos.z)) floor = Math.max(floor, b.max.y)
    }
    if (pos.y - floor <= PLAYER.step) { pos.y = floor; vel.y = 0; on = 'box' }
  }
  if (on === 'land') {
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
  return did
}
