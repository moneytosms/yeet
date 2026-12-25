// What the grapple hook would grab. Pure, so the simulation, prediction and the HUD marker all agree.
import { FOES, HOOK, PLAYER } from './constants.ts'
import { boxesNear, rayBox, rayWorld } from './space.ts'
import type { Foe, MapDef, Pickup, Player, Vec3 } from './types.ts'

/** Highest edge above an anchor that still counts as being at it. */
export const LEDGE = 2.5
/** A swing needs its anchor this far above the eyes. */
const HIGH = 4.5
/** Closer than this there is no room to swing. */
const CLOSE = 7
/** Something this close is just in the way. */
const NEAR = 4
/** Anchors looked at properly, best looking first. */
const TRIES = 6
const TURNS = [0, 0.22, -0.22, 0.45, -0.45, 0.7, -0.7, 0.95, -0.95]

/** Where to look around a throw that would miss: below first, there the edges are. */
const ASKEW = [[0, -0.035], [0.035, 0], [-0.035, 0], [0, 0.035]]

export interface Aimer { pos: Vec3; vel: Vec3; yaw: number; pitch: number; grounded: boolean; id?: number; team?: number }
/** What can be pulled over: found guns, first aid and enemies. A mission's boss is big enough to swing from. */
export interface Loot { players: Pick<Player, 'id' | 'team' | 'pos' | 'alive' | 'vehicle'>[]; pickups: Pick<Pickup, 'id' | 'pos' | 'available'>[]; foes?: Pick<Foe, 'kind' | 'pos'>[] }
/** `swing`: held, you hang from it. `zip`: straight there. `tug`: it comes to you, `id` is the pickup, or minus the player. */
export interface Target { kind: 'swing' | 'zip' | 'tug'; pos: Vec3; id: number }

/** The top of whatever is solid at a point, seen in direction (fx, fz), or null when no edge is near above. */
export function brow(map: MapDef, at: Vec3, fx: number, fz: number): number | null {
  const x = at.x + fx * 0.05, z = at.z + fz * 0.05
  let top = at.y
  // Climb boxes stacked on each other.
  for (let up = true; up;) {
    up = false
    for (const n of boxesNear(map, x, z)) {
      const { min, max } = map.boxes[n]
      if (max.y > top && min.y <= top + 0.3 && x > min.x && x < max.x && z > min.z && z < max.z) { top = max.y; up = true }
    }
  }
  const land = (k: number) => map.heightAt(at.x + fx * k, at.z + fz * k), rim = Math.max(land(0.5), land(1), land(1.5))
  if (rim > top) {
    // Still climbing further in: no edge here.
    if (land(2.2) > rim + 0.9) return null
    top = rim
  }
  return top - at.y > LEDGE ? null : top
}

/** Room to hang and swing below it, rather than straight into the wall it is on. */
function swings(map: MapDef, p: Aimer, eye: Vec3, at: Vec3): boolean {
  const x = at.x - eye.x, z = at.z - eye.z, d = Math.hypot(x, z)
  if (at.y - eye.y < HIGH || d < 5) return false
  const speed = Math.hypot(p.vel.x, p.vel.z), going = speed > 6 ? (p.vel.x * x + p.vel.z * z) / speed : -Math.sin(p.yaw) * x - Math.cos(p.yaw) * z
  return going < d * 0.92 || rayWorld(map, eye, { x: x / d, y: 0, z: z / d }, d + 1) > d + 0.3
}

/** The best thing near where you look and move: high edges ahead to swing from, else any edge to get onto. */
function seek(map: MapDef, p: Aimer, eye: Vec3): Vec3 | null {
  const speed = Math.hypot(p.vel.x, p.vel.z)
  let hx = -Math.sin(p.yaw), hz = -Math.cos(p.yaw)
  if (speed > 6 && hx * p.vel.x + hz * p.vel.z > 0) { hx += p.vel.x / speed * 0.5; hz += p.vel.z / speed * 0.5 }
  const len = Math.hypot(hx, hz)
  hx /= len; hz /= len
  const rise = Math.min(1.1, Math.max(0.65, p.pitch)), wantF = Math.cos(rise) * 23, wantU = Math.sin(rise) * 23
  const ix = eye.x + hx * wantF, iy = eye.y + wantU, iz = eye.z + hz * wantF
  const ahead = rayWorld(map, eye, { x: hx, y: 0, z: hz }, HOOK.range)
  /** Lower is better. */
  const cost = (x: number, y: number, z: number) => {
    const dx = x - eye.x, dz = z - eye.z, f = dx * hx + dz * hz, s = Math.abs(dx * hz - dz * hx), u = y - eye.y
    if (f < 0.2 || u < 0.5 || s > f * 1.3 + 2 || Math.hypot(dx, u, dz) > HOOK.range - 1) return Infinity
    // Better not on a wall we would swing right into.
    return Math.abs(f - wantF) * 0.5 + s * 0.8 + Math.abs(u - wantU) * 0.7 + Math.max(0, f + 6 - ahead) * 0.3 + (u < HIGH || f * f + s * s < 25 ? 14 : 0)
  }
  const best: { x: number; y: number; z: number; c: number; n: number; cable: boolean }[] = []
  const add = (x: number, y: number, z: number, n: number, cable = false) => {
    const c = cost(x, y, z)
    if (c === Infinity || (best.length === TRIES && c >= best[TRIES - 1].c) || (n >= 0 && best.some(b => b.n === n))) return
    if (best.length === TRIES) best.pop()
    let i = best.length
    while (i > 0 && best[i - 1].c > c) i--
    best.splice(i, 0, { x, y, z, c, n, cable })
  }
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  for (let f = 0; f <= 36; f += 4) for (let s = -20; s <= 20; s += 4) {
    if (Math.abs(s) > f * 1.3 + 4) continue
    for (const n of boxesNear(map, eye.x + hx * f - hz * s, eye.z + hz * f + hx * s)) {
      const { min, max } = map.boxes[n]
      if (max.y < eye.y + 0.7) continue
      // The upper edge of the side we see, unless that is far too high.
      // Never right on a corner: there the smallest rounding would decide between a hit and a miss.
      const px = Math.min(0.15, (max.x - min.x) / 2), pz = Math.min(0.15, (max.z - min.z) / 2)
      const x = clamp(ix, min.x + px, max.x - px) - eye.x, z = clamp(iz, min.z + pz, max.z - pz) - eye.z
      const k = rayBox({ x: eye.x, y: 0, z: eye.z }, { x, y: 0, z }, min.x, -1, min.z, max.x, 1, max.z)
      if (k === 0) add(eye.x + x, min.y, eye.z + z, n)
      else add(eye.x + x * Math.min(1, k), Math.max(min.y, Math.min(max.y - 0.2, iy + 5)), eye.z + z * Math.min(1, k), n)
    }
  }
  // Land: the brow against the sky, on a fan of lines.
  for (const turn of TURNS) {
    const c = Math.cos(turn), s = Math.sin(turn), dx = hx * c - hz * s, dz = hz * c + hx * s
    let top = 0, at = 0
    for (let r = 5; r < HOOK.range - 3; r += 3) {
      const slope = (map.heightAt(eye.x + dx * r, eye.z + dz * r) - eye.y) / r
      if (slope > top) { top = slope; at = r }
    }
    if (at) add(eye.x + dx * at, eye.y + top * at - 0.3, eye.z + dz * at, -1)
  }
  for (const { a, b } of map.ziplines) {
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z
    const t = clamp(((ix - a.x) * x + (iy - a.y) * y + (iz - a.z) * z) / (x * x + y * y + z * z), 0.02, 0.98)
    add(a.x + x * t, a.y + y * t, a.z + z * t, -1, true)
  }
  let found: Vec3 | null = null, least = Infinity
  for (const b of best) {
    if (b.c >= least) break
    const dx = b.x - eye.x, dy = b.y - eye.y, dz = b.z - eye.z, d = Math.hypot(dx, dy, dz), u = { x: dx / d, y: dy / d, z: dz / d }
    const t = rayWorld(map, eye, u, b.cable ? d : d + 1)
    // It sticks to whatever the line really meets.
    if (b.cable ? t < d - 0.1 : t >= d + 1) continue
    const at = { x: eye.x + u.x * t, y: eye.y + u.y * t, z: eye.z + u.z * t }, c = cost(at.x, at.y, at.z)
    if (c < least) { least = c; found = at }
  }
  return found
}

/** The found gun or enemy under the crosshair, give or take. */
function tug(map: MapDef, p: Aimer, eye: Vec3, aim: Vec3, loot: Loot): Target | null {
  let best: Target | null = null, least = Infinity
  const look = (at: Vec3, id: number, range: number, slack: number) => {
    const x = at.x - eye.x, y = at.y - eye.y, z = at.z - eye.z, along = x * aim.x + y * aim.y + z * aim.z
    const off = Math.hypot(x - aim.x * along, y - aim.y * along, z - aim.z * along), d = Math.hypot(x, y, z)
    if (d < 3 || d > range || along < 0 || off > slack || off >= least) return
    if (rayWorld(map, eye, { x: x / d, y: y / d, z: z / d }, d) < d - 0.4) return
    least = off; best = { kind: 'tug', pos: at, id }
  }
  for (const k of loot.pickups) if (k.available) look({ x: k.pos.x, y: k.pos.y + 0.5, z: k.pos.z }, k.id, HOOK.tug, 0.9)
  for (const q of loot.players) if (q.alive && q.id !== p.id && q.vehicle === null && (!p.team || q.team !== p.team)) look({ x: q.pos.x, y: q.pos.y + 1, z: q.pos.z }, -q.id, HOOK.yank, 0.9)
  return best
}

/** What a press of the hook would do right now, or null for nothing in reach. */
export function hookTarget(map: MapDef, p: Aimer, loot?: Loot): Target | null {
  const eye = { x: p.pos.x, y: p.pos.y + PLAYER.eye, z: p.pos.z }, flat = Math.cos(p.pitch)
  const aim = { x: -Math.sin(p.yaw) * flat, y: Math.sin(p.pitch), z: -Math.cos(p.yaw) * flat }
  const catchable = loot && tug(map, p, eye, aim, loot)
  if (catchable) return catchable
  for (const f of loot?.foes ?? []) {
    if (f.kind !== 'boss') continue
    // The rope goes over its head, so a swing carries you round to the key on its back.
    const { radius, height } = FOES.boss, d = rayBox(eye, aim, f.pos.x - radius, f.pos.y, f.pos.z - radius, f.pos.x + radius, f.pos.y + height + 1, f.pos.z + radius)
    if (d < HOOK.range && d > 1 && rayWorld(map, eye, aim, d) >= d - 0.01) return { kind: 'swing', pos: { x: f.pos.x, y: f.pos.y + height + 4, z: f.pos.z }, id: 0 }
  }
  let t = rayWorld(map, eye, aim, HOOK.range)
  // Just past an edge: what was meant is the thing beside the crosshair.
  if (t >= HOOK.range) for (const [yaw, pitch] of ASKEW) {
    const a = p.yaw + yaw, b = p.pitch + pitch, d = { x: -Math.sin(a) * Math.cos(b), y: Math.sin(b), z: -Math.cos(a) * Math.cos(b) }
    const far = rayWorld(map, eye, d, HOOK.range)
    if (far < HOOK.range && eye.y + d.y * far > eye.y - 0.6) { t = far; Object.assign(aim, d); break }
  }
  const at = { x: eye.x + aim.x * t, y: eye.y + aim.y * t, z: eye.z + aim.z * t }
  // Too close to pull, out of range, or on the sea floor.
  const hit = t >= 2 && t < HOOK.range && at.y > map.waterY - 0.3
  if (hit && t > CLOSE && swings(map, p, eye, at)) return { kind: 'swing', pos: at, id: 0 }
  const zip: Target | null = hit ? { kind: 'zip', pos: at, id: 0 } : null
  // An edge to land on about level with us: go there. In full flight only when it is close, or that would stop a swing.
  const flying = !p.grounded && Math.hypot(p.vel.x, p.vel.y, p.vel.z) > 9
  const top = hit && t > NEAR && t < (flying ? 14 : Infinity) && at.y > eye.y - 2.5 ? brow(map, at, -Math.sin(p.yaw), -Math.cos(p.yaw)) : null
  if (top !== null && top > p.pos.y + 1) return zip
  const high = seek(map, p, eye)
  return high ? { kind: swings(map, p, eye, high) ? 'swing' : 'zip', pos: high, id: 0 } : zip
}
