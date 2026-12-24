// Pure input maths: frame conversions, rays, aim convergence, weapon slots and touch aim assist.
import { PLAYER } from '../../shared/constants.ts'
import type { MapDef, Player, Vec3, WeaponId } from '../../shared/types.ts'

/** Same cycle order as src/shared/combat.ts. */
export const WEAPON_ORDER: readonly WeaponId[] = ['rifle', 'smg', 'burst', 'lmg', 'shotgun', 'sniper', 'pistol', 'rocket', 'duck', 'blower']

/** How many rising-edge Button.Next presses switch to 1-based owned slot `slot`. */
export function weaponSwitchSteps(current: WeaponId, ammo: Partial<Record<WeaponId, number>>, slot: number): number {
  const owned = WEAPON_ORDER.filter((w) => ammo[w] !== undefined)
  if (slot < 1 || slot > owned.length) return 0
  const from = owned.indexOf(current)
  if (from < 0) return 0
  return (slot - 1 - from + owned.length) % owned.length
}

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

/** Gentle pull towards the visible enemy closest to the crosshair. Returns the new yaw and pitch. */
export function aimAssist(yaw: number, pitch: number, players: Player[], self: Player, map: MapDef, dt: number): { yaw: number; pitch: number } {
  const eye = eyeOf(self)
  let best: { dy: number; dp: number; off: number } | null = null
  for (const p of enemies(players, self)) {
    const chest = { x: p.pos.x, y: p.pos.y + 1.15, z: p.pos.z }
    const dist = Math.hypot(chest.x - eye.x, chest.y - eye.y, chest.z - eye.z)
    if (dist > RANGE || dist < 1) continue
    const want = lookAt(eye, chest)
    const dy = wrap(want.yaw - yaw), dp = want.pitch - pitch, off = Math.hypot(dy, dp)
    if (off > CONE || (best && off >= best.off)) continue
    const dir = { x: (chest.x - eye.x) / dist, y: (chest.y - eye.y) / dist, z: (chest.z - eye.z) / dist }
    if (rayWorld(eye, dir, map, dist) < dist - 0.3) continue
    best = { dy, dp, off }
  }
  if (!best || best.off < 1e-4) return { yaw, pitch }
  const k = Math.min(best.off, PULL * dt * (1 - best.off / CONE + 0.25)) / best.off
  return { yaw: yaw + best.dy * k, pitch: clamp(pitch + best.dp * k, -1.4, 1.4) }
}
