// Pure input maths: frame conversions, rays, aim convergence, taps, wheel, touch layout and gyro.
import { PLAYER } from '../../shared/constants.ts'
import type { MapDef, Player, Vec3 } from '../../shared/types.ts'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function direction(yaw: number, pitch: number): Vec3 {
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) }
}

/** Yaw and pitch that look from eye to target. */
export function lookAt(eye: Vec3, target: Vec3): { yaw: number; pitch: number } {
  const dx = target.x - eye.x, dz = target.z - eye.z
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(target.y - eye.y, Math.hypot(dx, dz)) }
}

/** Screen movement (right, up) under the north-up top-down camera, made relative to yaw. */
export function screenToYaw(right: number, up: number, yaw: number): { moveX: number; moveZ: number } {
  const s = Math.sin(yaw), c = Math.cos(yaw)
  return { moveX: right * c + up * s, moveZ: up * c - right * s }
}

/** The same world movement expressed against a different yaw. */
export function rebase(moveX: number, moveZ: number, from: number, to: number): { moveX: number; moveZ: number } {
  const d = to - from, s = Math.sin(d), c = Math.cos(d)
  return { moveX: moveX * c + moveZ * s, moveZ: moveZ * c - moveX * s }
}

/** Floating stick offset in pixels to movement; pushing all the way sprints. */
export function stick(dx: number, dy: number, radius: number): { x: number; y: number; sprint: boolean } {
  const len = Math.hypot(dx, dy)
  if (len < radius * 0.14) return { x: 0, y: 0, sprint: false }
  const k = Math.min(1, len / radius) / len
  return { x: dx * k, y: 0 - dy * k, sprint: len >= radius * 0.96 }
}

function rayBox(o: Vec3, d: Vec3, min: Vec3, max: Vec3): number {
  let near = 0, far = Infinity
  for (const k of ['x', 'y', 'z'] as const) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < min[k] || o[k] > max[k]) return Infinity; continue }
    let a = (min[k] - o[k]) / d[k], b = (max[k] - o[k]) / d[k]
    if (a > b) [a, b] = [b, a]
    near = Math.max(near, a)
    far = Math.min(far, b)
    if (near > far) return Infinity
  }
  return near
}

/** Distance along a unit ray to the first solid, ground or water; max if it hits nothing. */
export function rayWorld(from: Vec3, dir: Vec3, map: MapDef, max: number, pad = 0): number {
  let best = max
  for (const b of map.boxes) {
    // Most solids are nowhere near the line: leave those out before doing anything dearer.
    const x = from.x + dir.x * best, y = from.y + dir.y * best, z = from.z + dir.z * best
    if (b.max.x + pad < Math.min(from.x, x) || b.min.x - pad > Math.max(from.x, x) || b.max.z + pad < Math.min(from.z, z) || b.min.z - pad > Math.max(from.z, z) || b.max.y + pad < Math.min(from.y, y) || b.min.y - pad > Math.max(from.y, y)) continue
    const t = rayBox(from, dir, { x: b.min.x - pad, y: b.min.y - pad, z: b.min.z - pad }, { x: b.max.x + pad, y: b.max.y + pad, z: b.max.z + pad })
    if (t < best) best = t
  }
  const under = (t: number) => {
    const x = from.x + dir.x * t, z = from.z + dir.z * t
    return from.y + dir.y * t < Math.max(map.heightAt(x, z), map.waterY) + pad
  }
  for (let t = 0.5, prev = 0; prev < best; prev = t, t += 0.5) {
    if (!under(Math.min(t, best))) continue
    let lo = prev, hi = Math.min(t, best)
    for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (under(m)) hi = m; else lo = m }
    return hi
  }
  return best
}

const enemies = (players: Player[], self: Player) =>
  players.filter((p) => p.id !== self.id && p.alive && (self.team === 0 || p.team !== self.team))

export { eyeOf } from '../../shared/combat.ts'

/** Distance from `eye` to what is under the crosshair (world or enemy), in metres. */
export function aimDistance(from: Vec3, dir: Vec3, eye: Vec3, players: Player[], self: Player, map: MapDef, max = 320): number {
  const skip = Math.max(0, (eye.x - from.x) * dir.x + (eye.y - from.y) * dir.y + (eye.z - from.z) * dir.z) + 0.5
  const start = { x: from.x + dir.x * skip, y: from.y + dir.y * skip, z: from.z + dir.z * skip }
  let t = rayWorld(start, dir, map, max)
  for (const p of enemies(players, self)) {
    const hit = rayBox(start, dir, { x: p.pos.x - PLAYER.radius, y: p.pos.y, z: p.pos.z - PLAYER.radius }, { x: p.pos.x + PLAYER.radius, y: p.pos.y + PLAYER.height, z: p.pos.z + PLAYER.radius })
    if (hit < t) t = hit
  }
  const hitPos = { x: start.x + dir.x * t, y: start.y + dir.y * t, z: start.z + dir.z * t }
  return Math.hypot(hitPos.x - eye.x, hitPos.y - eye.y, hitPos.z - eye.z)
}

/** The point under the crosshair, ignoring anything between the camera and the player. */
export function aimPoint(from: Vec3, dir: Vec3, eye: Vec3, players: Player[], self: Player, map: MapDef): Vec3 {
  const skip = Math.max(0, (eye.x - from.x) * dir.x + (eye.y - from.y) * dir.y + (eye.z - from.z) * dir.z) + 0.5
  const start = { x: from.x + dir.x * skip, y: from.y + dir.y * skip, z: from.z + dir.z * skip }
  let t = rayWorld(start, dir, map, 150)
  for (const p of enemies(players, self)) {
    const hit = rayBox(start, dir, { x: p.pos.x - PLAYER.radius, y: p.pos.y, z: p.pos.z - PLAYER.radius }, { x: p.pos.x + PLAYER.radius, y: p.pos.y + PLAYER.height, z: p.pos.z + PLAYER.radius })
    if (hit < t) t = hit
  }
  return { x: start.x + dir.x * t, y: start.y + dir.y * t, z: start.z + dir.z * t }
}

/** How far a drag at this speed, in pixels a millisecond, turns the view next to a steady one: slow for aiming, quick for turning round. */
export function dragGain(speed: number): number {
  const t = clamp((speed - 0.08) / 1.7, 0, 1)
  return 0.72 + 1.05 * t * t * (3 - 2 * t)
}

/** Button taps between ticks. A press that follows one just sent waits a tick, so each is seen as new. */
export class Taps {
  private waiting = 0
  private last = 0
  private at = 0
  press(bits: number, now: number) { this.waiting |= bits; this.at = now }
  /** What the next take would give. */
  peek(held: number, now: number): number { return (held | (now - this.at > 250 ? 0 : this.waiting)) & ~(this.waiting & this.last) }
  take(held: number, now: number): number {
    // Taps made while nothing was reading (a menu, a loading screen) are dropped.
    if (now - this.at > 250) this.waiting = 0
    const gap = this.waiting & this.last
    const out = (held | this.waiting) & ~gap
    this.waiting = gap
    if (gap) this.at = now
    this.last = out
    return out
  }
  clear() { this.waiting = this.last = 0 }
}

/** Turns wheel and trackpad scrolling into one step per gesture: +1, -1 or 0. */
export class Wheel {
  private sum = 0
  private last = -Infinity
  private done = 0
  step(delta: number, now: number): number {
    const dir = Math.sign(delta)
    // A pause, or turning back, starts a new gesture. Momentum keeps arriving without a pause.
    if (now - this.last > 160 || (this.done && dir !== this.done && Math.abs(delta) >= 4)) this.sum = this.done = 0
    this.last = now
    if (this.done) return 0
    this.sum += delta
    if (Math.abs(this.sum) < 4) return 0
    return (this.done = Math.sign(this.sum))
  }
}

/** Where the back of the phone points, from deviceorientation angles in degrees. */
export function gyroAim(alpha: number, beta: number, gamma: number): { yaw: number; pitch: number } {
  const r = Math.PI / 180, a = alpha * r, b = beta * r, g = gamma * r
  const x = -Math.sin(g), y = Math.cos(g) * Math.sin(b), z = -Math.cos(g) * Math.cos(b)
  const east = x * Math.cos(a) - y * Math.sin(a), north = x * Math.sin(a) + y * Math.cos(a)
  return { yaw: Math.atan2(-east, north), pitch: Math.asin(clamp(z, -1, 1)) }
}

export type TouchButton = 'fire' | 'grapple' | 'ability' | 'aim' | 'jump' | 'slide' | 'reload' | 'use' | 'weapon' | 'build' | 'melee'
export type BuildButton = 'wall' | 'floor' | 'ramp' | 'turn'

/** Base diameters at scale 1.0: fire largest, jump/hook next, scope/skill next, utilities smallest (all >= 48 px). */
const ARC: Record<TouchButton, number> = {
  fire: 76, jump: 58, grapple: 58, aim: 52, ability: 52,
  slide: 48, reload: 48, weapon: 48, use: 48, build: 48, melee: 48,
}
/** Build pieces: wall, floor and ramp stay >= 64 px even at the smallest setting; turn stays >= 48 px. */
const PIECES_ARC: Record<BuildButton, number> = { wall: 76, floor: 72, ramp: 72, turn: 52 }

const TOUCH_EDGE = 12
const TOUCH_MIN_GAP = 11
/** Clearance from the top edge for tools (48 px) + gap (10 px) + camera (48 px) + gap (10 px) + top margin (12 px). */
const TOUCH_TOP_CLEAR = 128

interface Spot { x: number; y: number; size: number }

function packTouch(scale: number, height: number): { scale: number; buttons: Record<TouchButton, Spot>; pieces: Record<BuildButton, Spot> } {
  const s = (base: number, min = 48) => Math.max(min, Math.round(base * scale))
  const sz = Object.fromEntries((Object.keys(ARC) as TouchButton[]).map((k) => [k, s(ARC[k])])) as Record<TouchButton, number>
  const r = (k: TouchButton) => sz[k] / 2
  const g = Math.max(TOUCH_MIN_GAP, Math.round(12 * scale))
  const buttons = {} as Record<TouchButton, Spot>

  // Right column aligned to fire centre: reload on the bottom baseline, fire above, hook on top.
  const fx = TOUCH_EDGE + r('fire')
  buttons.reload = { x: fx, y: TOUCH_EDGE + r('reload'), size: sz.reload }
  buttons.fire = { x: fx, y: buttons.reload.y + r('reload') + g + r('fire'), size: sz.fire }
  buttons.grapple = { x: fx, y: buttons.fire.y + r('fire') + g + r('grapple'), size: sz.grapple }

  // Bottom baseline aligned at y = TOUCH_EDGE: reload, jump, slide.
  const jy = TOUCH_EDGE + r('jump')
  const jx = Math.max(
    buttons.reload.x + r('reload') + g + r('jump'),
    fx + Math.sqrt(Math.max(0, (r('fire') + g + r('jump')) ** 2 - (buttons.fire.y - jy) ** 2)),
  )
  buttons.jump = { x: jx, y: jy, size: sz.jump }
  buttons.slide = { x: jx + r('jump') + g + r('slide'), y: TOUCH_EDGE + r('slide'), size: sz.slide }

  // Circle-circle outer tangent placement so every arc neighbour shares the exact same edge-to-edge gap.
  const tangent = (a: Spot, b: Spot, sizeK: number, pick: (c1: { x: number; y: number }, c2: { x: number; y: number }) => { x: number; y: number }): Spot => {
    const d1 = a.size / 2 + g + sizeK / 2, d2 = b.size / 2 + g + sizeK / 2
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
    const t = (d1 * d1 - d2 * d2 + d * d) / (2 * d)
    const h = Math.sqrt(Math.max(0, d1 * d1 - t * t))
    const mx = a.x + (t * dx) / d, my = a.y + (t * dy) / d
    const c = pick({ x: mx + h * (-dy / d), y: my + h * (dx / d) }, { x: mx - h * (-dy / d), y: my - h * (dx / d) })
    return { x: c.x, y: c.y, size: sizeK }
  }
  const outer = (a: Spot, b: Spot, sizeK: number) => tangent(a, b, sizeK, (c1, c2) => (c1.x > c2.x ? c1 : c2))
  const edgeGap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y) - (a.size + b.size) / 2

  // Inner concentric arc around fire: scope (aim) and skill (ability).
  buttons.aim = outer(buttons.jump, buttons.fire, sz.aim)
  buttons.ability = outer(buttons.aim, buttons.grapple, sz.ability)
  if (edgeGap(buttons.ability, buttons.fire) < g) {
    buttons.ability = outer(buttons.fire, buttons.grapple, sz.ability)
  }

  // Outer concentric arc around thumb sweep: use, gun switch (weapon), build.
  buttons.use = outer(buttons.slide, buttons.aim, sz.use)
  buttons.weapon = outer(buttons.use, buttons.ability, sz.weapon)
  buttons.build = tangent(buttons.weapon, buttons.ability, sz.build, (c1, c2) => (c1.y > c2.y ? c1 : c2))

  // Build pieces: wall, floor, ramp >= 64 px and turn >= 48 px, packed cleanly around kept buttons.
  const wSize = s(PIECES_ARC.wall, 64), fSize = s(PIECES_ARC.floor, 64), rSize = s(PIECES_ARC.ramp, 64), tSize = s(PIECES_ARC.turn, 48)
  const wx = TOUCH_EDGE + wSize / 2
  const wyMax = buttons.grapple.y - buttons.grapple.size / 2 - g - wSize / 2
  const wyMin = Math.max(TOUCH_EDGE + wSize / 2, buttons.jump.y + Math.sqrt(Math.max(0, (buttons.jump.size / 2 + g + wSize / 2) ** 2 - (buttons.jump.x - wx) ** 2)))
  const wall: Spot = { x: wx, y: Math.min(wyMax, wyMin), size: wSize }
  const floor = outer(buttons.jump, wall, fSize)
  const ramp = outer(buttons.slide, floor, rSize)
  let turn = outer(floor, buttons.grapple, tSize)
  const kept = [buttons.jump, buttons.slide, buttons.grapple, buttons.build, wall, floor, ramp]
  if (kept.some((o) => edgeGap(turn, o) < g - 0.1)) {
    const candidates: Spot[] = [
      { x: buttons.grapple.x + buttons.grapple.size / 2 + g + tSize / 2, y: buttons.grapple.y, size: tSize },
      tangent(floor, ramp, tSize, (c1, c2) => (c1.y > c2.y ? c1 : c2)),
      { x: wall.x + (wall.size / 2 + g + tSize / 2) * 0.7, y: buttons.grapple.y, size: tSize },
      { x: buttons.build.x + buttons.build.size / 2 + g + tSize / 2, y: buttons.build.y, size: tSize },
    ]
    turn = candidates.find((c) => kept.every((o) => edgeGap(c, o) >= g - 0.1)) ?? turn
  }
  const pieces: Record<BuildButton, Spot> = { wall, floor, ramp, turn }

  // The bonk fits in beside the outer arc, as near to the thumb as there is room, clear of the camera button
  // in its corner and of the aiming zone in the middle of a small screen.
  const { slide, use, weapon, build, ability, grapple } = buttons, set: Spot[] = [...Object.values(buttons), { x: 36, y: height - 94, size: 48 }]
  const spots = ([[slide, use], [use, weapon], [weapon, build], [build, ability], [build, grapple], [ability, grapple]] as const)
    .flatMap(([a, b]) => [1, -1].map((side) => tangent(a, b, sz.melee, (c1, c2) => (c1.x - c2.x) * side > 0 ? c1 : c2)))
    .filter((c) => c.x - c.size / 2 >= TOUCH_EDGE && c.y - c.size / 2 >= TOUCH_EDGE && c.x + c.size / 2 <= height * 0.72 && set.every((o) => edgeGap(c, o) >= g - 0.1))
  const reachOf = (c: Spot) => Math.hypot(c.x - buttons.fire.x, c.y - buttons.fire.y)
  buttons.melee = spots.sort((a, b) => reachOf(a) - reachOf(b))[0] ?? { x: slide.x + slide.size / 2 + g + sz.melee / 2, y: TOUCH_EDGE + sz.melee / 2, size: sz.melee }
  return { scale, buttons, pieces }
}

/** Button centres and sizes in pixels for a screen this tall. size is the player's setting (0.85 to 1.3). */
export function touchLayout(height: number, size: number): { scale: number; buttons: Record<TouchButton, Spot>; pieces: Record<BuildButton, Spot> } {
  const limY = height - TOUCH_TOP_CLEAR
  const hi0 = clamp(size, 0.85, 1.3), lo0 = 0.85
  const topOf = (res: ReturnType<typeof packTouch>) =>
    Math.max(...[...Object.values(res.buttons), ...Object.values(res.pieces)].map((b) => b.y + b.size / 2))
  const atHi = packTouch(hi0, height)
  if (topOf(atHi) <= limY) return atHi
  let lo = lo0, hi = hi0, best = packTouch(lo0, height)
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    const next = packTouch(mid, height)
    if (topOf(next) <= limY) { best = next; lo = mid } else hi = mid
  }
  return best
}
