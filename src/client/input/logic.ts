// Pure input maths: frame conversions, rays, aim convergence, taps, wheel, touch layout, gyro and aim assist.
import { PLAYER } from '../../shared/constants.ts'
import type { MapDef, Player, Vec3 } from '../../shared/types.ts'

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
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

export const eyeOf = (p: Player): Vec3 => ({ x: p.pos.x, y: p.pos.y + (p.sliding ? 1 : PLAYER.eye), z: p.pos.z })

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

const CONE = 0.12, PULL = 1.1, RANGE = 60

/** The visible enemy closest to the crosshair, as the turn that would face it. */
function nearest(yaw: number, pitch: number, players: Player[], self: Player, map: MapDef) {
  const eye = eyeOf(self)
  let best: { dy: number; dp: number; off: number; dist: number } | null = null
  for (const p of enemies(players, self)) {
    const chest = { x: p.pos.x, y: p.pos.y + 1.15, z: p.pos.z }
    const dist = Math.hypot(chest.x - eye.x, chest.y - eye.y, chest.z - eye.z)
    if (dist > RANGE || dist < 1) continue
    const want = lookAt(eye, chest)
    const dy = wrap(want.yaw - yaw), dp = want.pitch - pitch, off = Math.hypot(dy, dp)
    if (off > CONE || (best && off >= best.off)) continue
    const dir = { x: (chest.x - eye.x) / dist, y: (chest.y - eye.y) / dist, z: (chest.z - eye.z) / dist }
    if (rayWorld(eye, dir, map, dist) < dist - 0.3) continue
    best = { dy, dp, off, dist }
  }
  return best
}

/** Gentle pull towards that enemy. Returns the new yaw and pitch. */
export function aimAssist(yaw: number, pitch: number, players: Player[], self: Player, map: MapDef, dt: number, strength = 1): { yaw: number; pitch: number } {
  const best = strength > 0 ? nearest(yaw, pitch, players, self, map) : null
  if (!best || best.off < 1e-4) return { yaw, pitch }
  const k = Math.min(best.off, PULL * strength * dt * (1 - best.off / CONE + 0.25)) / best.off
  return { yaw: yaw + best.dy * k, pitch: clamp(pitch + best.dp * k, -1.4, 1.4) }
}

/** Look speed while the crosshair is over an enemy: 1 is unchanged. */
export function aimSlow(yaw: number, pitch: number, players: Player[], self: Player, map: MapDef, strength = 1): number {
  const best = strength > 0 ? nearest(yaw, pitch, players, self, map) : null
  // About a body wide at that distance.
  return best && best.off < Math.max(0.02, 0.6 / best.dist) ? 1 - Math.min(0.65, 0.4 * strength) : 1
}

/** Button taps between ticks. A press that follows one just sent waits a tick, so each is seen as new. */
export class Taps {
  private waiting = 0
  private last = 0
  private at = 0
  press(bits: number, now: number) { this.waiting |= bits; this.at = now }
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

export type TouchButton = 'fire' | 'grapple' | 'ability' | 'aim' | 'jump' | 'slide' | 'reload' | 'use' | 'weapon' | 'build'
/** Centre from the button side, centre from the bottom, size: ergonomic thumb arc round a generous fire button. */
const ARC: Record<TouchButton, [number, number, number]> = {
  fire: [60, 108, 92], grapple: [56, 192, 58], ability: [126, 178, 58], aim: [150, 106, 60], jump: [120, 34, 60],
  slide: [188, 34, 56], reload: [42, 28, 56], use: [218, 114, 56], weapon: [198, 182, 56], build: [262, 178, 56],
}
export type BuildButton = 'wall' | 'floor' | 'ramp' | 'turn'
/** What takes the place of the gun buttons while building. */
const PIECES_ARC: Record<BuildButton, [number, number, number]> = { wall: [58, 100, 84], floor: [152, 112, 80], ramp: [242, 100, 80], turn: [146, 192, 56] }

interface Spot { x: number; y: number; size: number }
/** Button centres and sizes in pixels for a screen this tall. size is the player's setting. */
export function touchLayout(height: number, size: number): { scale: number; buttons: Record<TouchButton, Spot>; pieces: Record<BuildButton, Spot> } {
  // The cluster stops short of the camera button in the top corner.
  const scale = clamp(Math.min(size, (height - 130) / 220), 0.86, 1.3)
  const spots = <T extends string>(arc: Record<T, [number, number, number]>) =>
    Object.fromEntries(Object.entries<[number, number, number]>(arc).map(([name, [x, y, s]]) => [name, { x: x * scale, y: y * scale, size: s * scale }])) as Record<T, Spot>
  return { scale, buttons: spots(ARC), pieces: spots(PIECES_ARC) }
}
