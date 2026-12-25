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
import { boxesNear } from './space.ts'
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
  /** Ticks the hook has been getting nowhere. */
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
const SWING = { take: 170, reel: 2.5, quick: 13, steer: 20, turn: 36, fast: 15, pump: 11, launch: 9, hop: 7, clear: 1.3, least: 6, ticks: 180, stall: 7 }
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

/** Moves along one axis. Anything up to `step` higher than the feet is climbed, 0 for nothing. */
function moveFlat(m: Mover, map: MapDef, axis: 'x' | 'z', d: number, step: number) {
  if (!d) return
  const { pos } = m, old = pos[axis], next = old + d
  const x = axis === 'x' ? next : pos.x, z = axis === 'z' ? next : pos.z
  let to = next, top = -Infinity
  for (const n of boxesNear(map, x, z)) {
    const b = map.boxes[n]
    // A box we already overlap never blocks, so nobody can get stuck inside one.
    if (!touches(b, x, pos.y, z) || touches(b, pos.x, pos.y, pos.z)) continue
    if (step && b.max.y - pos.y <= step + EPS) top = Math.max(top, b.max.y)
    else to = d > 0 ? Math.min(to, b.min[axis] - PLAYER.radius) : Math.max(to, b.max[axis] + PLAYER.radius)
  }
  if (top > -Infinity) {
    if (to === next && !blocked(map, x, top, z)) pos.y = top
    else to = old
  }
  if (to === next) {
    const land = map.heightAt(x, z), rise = land - pos.y
    // A cliff is a wall, and rising ground must not lift anyone into a ceiling.
    if (rise > Math.abs(d) * CLIFF + EPS) to = old
    else if (rise > 0) for (const n of boxesNear(map, x, z)) {
      if (touches(map.boxes[n], x, land, z) && !touches(map.boxes[n], pos.x, pos.y, pos.z)) { to = old; break }
    }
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

/** Moves by a vector in parts short enough that nothing is skipped. Returns what the feet landed on. */
function sweep(m: Mover, map: MapDef, dx: number, dy: number, dz: number, step: number) {
  const parts = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.35))
  let on: 'box' | 'land' | null = null
  for (let n = 0; n < parts; n++) {
    // A wall takes the speed, and with it the rest of the way.
    if (n === 0 || m.vel.x) moveFlat(m, map, 'x', dx / parts, step)
    if (n === 0 || m.vel.z) moveFlat(m, map, 'z', dz / parts, step)
    const got = moveUp(m, map, dy / parts)
    if (got) { on = got; m.vel.y = Math.max(0, m.vel.y); dy = Math.max(0, dy) }
  }
  return on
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

/** Lets go of a zip if it is time to: released, jumped off, pulled long enough, or there. */
function checkZip(m: Mover, s: MoveState, map: MapDef, holding: boolean, jump: boolean): number {
  const { pos, vel } = m, left = Math.hypot(s.hookX - pos.x, s.hookY - pos.y - CHEST, s.hookZ - pos.z)
  const top = left < 4 ? ledge(m, s, map) : null
  if (++s.hookAge <= TAP_TICKS && !holding) s.hookAuto = 1
  // Without an edge to climb, stay hanging there, but not for long unless held.
  const there = left < ARRIVE && (top !== null || pos.y > s.hookY - 0.6)
  if (s.hookAuto && left < ARRIVE + 0.3) s.hookLeft = Math.min(s.hookLeft, 8)
  s.hookLeft--
  if (left < s.hookLen - 0.05) { s.hookLen = left; s.stall = 0 } else s.stall++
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
  if (top !== null && pos.y < top) {
    const d = Math.hypot(s.hookX - pos.x, s.hookZ - pos.z)
    // Arriving lands you on it. Letting go early instead keeps all the speed.
    if (there) vel.y = Math.min(vel.y, VAULT_SPEED)
    s.hookX = (s.hookX - pos.x) / d; s.hookZ = (s.hookZ - pos.z) / d; s.hookY = top
    s.vault = VAULT_TICKS
    m.grounded = false
  } else if (there) {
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
    vel.y += jump ? 7.5 : vel.y > -4 ? 3.5 : 0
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
function pullHook(m: Mover, s: MoveState, wx: number, wz: number) {
  const { pos, vel } = m, dx = s.hookX - pos.x, dy = s.hookY - pos.y - CHEST, dz = s.hookZ - pos.z
  const left = Math.max(EPS, Math.hypot(dx, dy, dz)), x = dx / left, y = dy / left, z = dz / left
  vel.x += wx * PLAYER.airAccel * DT; vel.z += wz * PLAYER.airAccel * DT
  const along = vel.x * x + vel.y * y + vel.z * z, want = Math.min(HOOK.speed, Math.max(0, left - 0.8) * 9)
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
  // Skims over the ground rather than hitting it.
  const over = pos.y - floorUnder(map, pos.x + vel.x * DT * 2, pos.y, pos.z + vel.z * DT * 2)
  if (over < 1.2 && vel.y < 0 && flat > 4) vel.y = Math.max(vel.y, -over * 4)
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
  const speed = clamp((vel.x * x + vel.y * y + vel.z * z) * s.zipDir, 4, ZIP.speed) * s.zipDir
  vel.x = x * speed; vel.y = y * speed; vel.z = z * speed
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
  if (Math.hypot(vel.x - x * along, vel.y - y * along, vel.z - z * along) > 5) return offZip(m, s)
  const speed = Math.min(ZIP.speed, Math.max(0, along * s.zipDir) + ZIP.accel * DT) * s.zipDir
  const at = clamp(s.zipAt + speed * DT, 0, len), step = at - s.zipAt
  // Swing in under the cable over the first few ticks.
  const ox = (a.x + x * s.zipAt - pos.x) * 0.25, oy = (a.y + y * s.zipAt - ZIP.hang - pos.y) * 0.25, oz = (a.z + z * s.zipAt - pos.z) * 0.25
  const tx = pos.x + x * step + ox, tz = pos.z + z * step + oz
  s.zipAt = at
  // Any speed will do here: sweep only looks at whether a wall took it.
  vel.x = vel.z = 1
  // Legs up over the lip of a platform.
  sweep(m, map, x * step + ox, y * step + oy, z * step + oz, 1.3)
  if (Math.hypot(pos.x - tx, pos.z - tz) > 0.05) {
    vel.x = vel.y = vel.z = 0
    return offZip(m, s)
  }
  vel.x = x * speed; vel.y = y * speed; vel.z = z * speed
  if (at > 0 && at < len) return
  // The end: step off running.
  const keep = Math.min(1, PLAYER.sprint / Math.max(EPS, Math.hypot(vel.x, vel.z)))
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
  if (m.grounded) { s.leapt = s.vault = s.wallLeft = 0; s.climb = WALL.ticks }
  if (!has(Button.Grapple)) s.hookAge = m.hook ? s.hookAge : 0

  if (m.cls === 'scout') {
    if (dash(m, s, (pressed & Button.Ability) !== 0, wx, wz)) did |= Moved.Dash
    m.abilityWait = s.dashWait * DT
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
  if (s.dash > 0 && --s.dash === 0 && speed > s.dashKeep) { vel.x *= s.dashKeep / speed; vel.z *= s.dashKeep / speed; speed = s.dashKeep }
  const vent = roped ? undefined : map.vents.find(v => pos.y > v.pos.y - 1 && pos.y < v.top + 1 && Math.hypot(pos.x - v.pos.x, pos.z - v.pos.z) < v.radius)

  if (m.grounded && !m.sliding && !wading && !roped && s.dash === 0 && has(Button.Slide) && s.slideWait === 0 && speed >= SLIDE_FROM) {
    const boost = Math.max(speed, PLAYER.slide * run) / speed
    vel.x *= boost; vel.z *= boost; speed *= boost
    m.sliding = true; s.slideWait = SLIDE_WAIT_TICKS
  }
  if (roped && s.hookMode === Mode.Swing) swingHook(m, s, map, wx, wz, gravity)
  else if (roped) pullHook(m, s, wx, wz)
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
    const bleeding = speed > top + 0.5 && (wx !== 0 || wz !== 0)
    approach(vel, wx * top, wz * top, (bleeding ? PLAYER.accel * 0.4 : PLAYER.accel) * run * DT)
  } else if (s.vault > 0 && wx * s.hookX + wz * s.hookZ > -0.1) {
    s.vault--
    approach(vel, s.hookX * 7, s.hookZ * 7, 90 * DT)
    const rise = s.hookY + 0.1 - pos.y
    // Slows down to just clear the edge, unless thrown past it at full speed.
    if (rise > 0 && vel.y <= VAULT_SPEED) vel.y = Math.min(VAULT_SPEED, rise * 10 + 2) + gravity * DT
    // Over the edge and moving: the rest is falling.
    if (pos.y >= s.hookY && speed > 5) s.vault = 0
  } else if (wx !== 0 || wz !== 0) {
    const reach = Math.max(top, speed)
    approach(vel, wx * reach, wz * reach, PLAYER.airAccel * run * (vent ? 2 : 1) * DT)
  }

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
  const weight = roped && s.hookMode === Mode.Swing ? 0 : gravity * (roped ? 0.5 : 1) * DT
  if (vent) {
    // Rises fast, then hovers just above the top so any ledge up there can be stepped onto.
    const lift = Math.min(VENT_SPEED, (vent.top + 0.5 - pos.y) * 4)
    vel.y = vel.y < lift ? Math.min(lift, vel.y + 70 * DT) : Math.max(lift, vel.y - weight)
  } else if (s.dash > 0) vel.y = 0
  else vel.y = Math.max(-MAX_FALL, vel.y - weight)
  if (vel.y > 0) walking = false

  const fx = vel.x, fz = vel.z, before = Math.hypot(fx, vel.y, fz)
  let on = sweep(m, map, vel.x * DT, vel.y * DT, vel.z * DT, roped ? 1.1 : walking ? PLAYER.step : 0)
  // A wall takes all the speed on its axis.
  if (!m.grounded && s.dash === 0) {
    const side = fx !== 0 && vel.x === 0 ? (fx > 0 ? 1 : 2) : fz !== 0 && vel.z === 0 ? (fz > 0 ? 3 : 4) : 0
    if (side) { s.wall = side; s.wallLeft = WALL.grace }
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
    if (pos.y - floor <= PLAYER.step) { pos.y = floor; vel.y = 0; on = 'box' }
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
