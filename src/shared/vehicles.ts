import { BUGGY, DT, PLAYER } from './constants.ts'
import { damage, damageVehicle, friends, unseat } from './combat.ts'
import { RULES } from './modes/index.ts'
import { blocked, cleanInput, keepInside, letGo } from './movement.ts'
import type { World } from './sim.ts'
import { ramPieces } from './build.ts'
import { baseMap, boxesNear } from './space.ts'
import type { Box, ChaosKind, GameEvent, Input, MapDef, Player, Vehicle } from './types.ts'

const REVERSE = 9
/** Boxes this much higher than the wheels are driven over: one stair or ramp step, less than a fence. */
const CLIMB = 0.65
const AXLE = 1.3
/** Places along the body, besides the axles, where the floor is felt for, and how far it may poke up into it. */
const OVER = [1.75, 0.5, -0.5, -1.75]
const SAG = 0.4
const STAIR = 0.35
const STEEPEST = 0.7
const REACH = 3.2
const RAM_GAP_TICKS = 15
/** Walls are met by the outline that is drawn: half its width and half its length. */
const BODY = { side: 1, end: 1.9 }
/** A corner clipped by less than this is slid past sideways, this much more readily than the car is stopped. */
const CORNER = 0.45, SIDESTEP = 0.3
/** Obstacles no wider than this are posts, and metres a second the car works its way round one. */
const POST = 1.2, CREEP = 1.8
/** Turn per metre pushed out of a wall at a corner, which lets the car slide off instead of grinding. */
const GLANCE = 0.4
/** How far the wheels stand out from the middle line. */
const TRACK = 0.8

function groundAt(map: MapDef, x: number, y: number, z: number): number {
  let h = map.heightAt(x, z)
  for (const n of boxesNear(map, x, z)) {
    const b = map.boxes[n]
    if (b.max.y > h && b.max.y <= y + CLIMB && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z) h = b.max.y
  }
  return h
}

/** Ground height under the buggy and its slope from rear to front axle. A wheel on a step carries its whole side. */
export function stance(v: Vehicle, map: MapDef) {
  const fx = -Math.sin(v.yaw) * AXLE, fz = -Math.cos(v.yaw) * AXLE, sx = Math.cos(v.yaw) * TRACK, sz = -Math.sin(v.yaw) * TRACK, { x, y, z } = v.pos
  const axle = (ax: number, az: number, from = y) => Math.max(groundAt(map, ax, from, az), groundAt(map, ax + sx, from, az + sz), groundAt(map, ax - sx, from, az - sz))
  const front = axle(x + fx, z + fz), rear = axle(x - fx, z - fz), slope = (front - rear) / (AXLE * 2)
  let height = Math.max((front + rear) / 2, groundAt(map, x, y, z))
  // Over a ledge the line between the wheels says nothing about stairs.
  const lean = Math.max(-STEEPEST, Math.min(STEEPEST, slope))
  // Stairs stand proud of the line from wheel to wheel: the body rides up rather than through them.
  for (const a of OVER) {
    // Walls are kept outside the outline, so whatever is under it may be taken from higher up than a wheel would.
    height = Math.max(height, axle(x + fx / AXLE * a, z + fz / AXLE * a, y + STAIR) - lean * a - SAG)
  }
  return { height, slope }
}

/** The shortest way out of a box for the drawn outline, seen from above, and the corner that leads into it. */
function overlap(v: Vehicle, { min, max }: Box) {
  const { x, z } = v.pos, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), bx = (min.x + max.x) / 2, bz = (min.z + max.z) / 2, hx = (max.x - min.x) / 2, hz = (max.z - min.z) / 2
  let depth = 0, best = Infinity, nx = 0, nz = 0
  // Two rectangles miss each other when they do along either one's sides.
  for (const [ax, az, keen] of [[1, 0, 1], [0, 1, 1], [fx, fz, 1], [-fz, fx, SIDESTEP]]) {
    const apart = (x - bx) * ax + (z - bz) * az
    const d = BODY.end * Math.abs(fx * ax + fz * az) + BODY.side * Math.abs(fx * az - fz * ax) + hx * Math.abs(ax) + hz * Math.abs(az) - Math.abs(apart)
    if (d <= 1e-6) return null
    const cost = d < CORNER ? d * keen : d
    if (cost < best) { best = cost; depth = d; nx = apart < 0 ? -ax : ax; nz = apart < 0 ? -az : az }
  }
  return { depth, nx, nz }
}

/** Is this box a wall to the buggy, rather than something its wheels take? */
function solid(v: Vehicle, map: MapDef, b: Box, built: boolean): boolean {
  const { pos } = v
  if (b.min.y >= pos.y + BUGGY.height || b.max.y <= pos.y + CLIMB) return false
  const x = Math.min(b.max.x, Math.max(b.min.x, pos.x)), z = Math.min(b.max.z, Math.max(b.min.z, pos.z))
  // Each end climbs from the floor under its own axle, so a ramp or stairs never stop the nose.
  const end = Math.sign((pos.x - x) * Math.sin(v.yaw) + (pos.z - z) * Math.cos(v.yaw)) * AXLE
  const base = Math.max(pos.y, groundAt(map, pos.x - Math.sin(v.yaw) * end, pos.y, pos.z - Math.cos(v.yaw) * end))
  const d = Math.hypot(pos.x - x, pos.z - z)
  // The steps of a built ramp are a slope to a buggy, however steep.
  if (b.max.y <= base + CLIMB || (built && b.max.y <= pos.y + CLIMB + d)) return false
  // The next stair up: there is a step to take it from, just before it.
  if (b.max.y > base + CLIMB * 2) return true
  const back = Math.min(1, 0.6 / Math.max(1e-6, d))
  return d === 0 || groundAt(map, x + (pos.x - x) * back, b.max.y - CLIMB, z + (pos.z - z) * back) < b.max.y - CLIMB - 1e-3
}

/** Returns whether a wall pushed it. */
function hitWalls(v: Vehicle, map: MapDef) {
  const { pos, vel } = v, own = baseMap(map).boxes.length
  let pushed = false
  // Twice, because leaving one wall can push into another.
  for (let pass = 0; pass < 2; pass++) {
    // The outline reaches further than one lookup does.
    const near = new Set<number>()
    for (const along of [1.1, -1.1]) for (const n of boxesNear(map, pos.x - Math.sin(v.yaw) * along, pos.z - Math.cos(v.yaw) * along)) near.add(n)
    for (const n of [...near].sort((a, b) => a - b)) {
      const b = map.boxes[n], hit = overlap(v, b)
      if (!hit || !solid(v, map, b, n >= own)) continue
      const { depth, nx, nz } = hit
      pos.x += nx * depth; pos.z += nz * depth
      pushed = true
      const into = vel.x * nx + vel.z * nz
      if (into >= 0) continue
      vel.x -= nx * into * 1.2; vel.z -= nz * into * 1.2
      // A post dead ahead is crept round: the nose is not as square as all that.
      if (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) <= POST) {
        const cos = Math.cos(v.yaw), sin = Math.sin(v.yaw), side = ((b.min.x + b.max.x) / 2 - pos.x) * cos - ((b.min.z + b.max.z) / 2 - pos.z) * sin, go = side > 0 ? -CREEP * DT : CREEP * DT
        pos.x += cos * go; pos.z -= sin * go
      }
      // Hit off centre, the car swings away from it and slides off.
      const off = (Math.min(b.max.x, Math.max(b.min.x, pos.x)) - pos.x) * Math.cos(v.yaw) - (Math.min(b.max.z, Math.max(b.min.z, pos.z)) - pos.z) * Math.sin(v.yaw)
      v.yaw += Math.max(-1, Math.min(1, off)) * Math.min(0.08, -into * GLANCE * DT)
    }
  }
  return pushed
}

/** How far the buggy can rise before its roof meets a box. */
function headroom(v: Vehicle, map: MapDef, up: number) {
  const { pos } = v, side = BUGGY.width / 2
  for (const n of boxesNear(map, pos.x, pos.z)) {
    const { min, max } = map.boxes[n], roof = pos.y + BUGGY.height
    if (min.y >= roof - 0.01 && min.y < roof + up && pos.x > min.x - side && pos.x < max.x + side && pos.z > min.z - side && pos.z < max.z + side) up = Math.max(0, min.y - roof)
  }
  return up
}

/**
 * One tick of driving. Uses only public Vehicle fields, so a client can predict its own buggy with it.
 * Pass the running chaos kind, like for movePlayer. Returns true when a jump pad threw it.
 */
export function driveBuggy(v: Vehicle, raw: Input | null, map: MapDef, chaos: ChaosKind | null = null): boolean {
  const gravity = PLAYER.gravity * (chaos === 'moon' ? PLAYER.moon : 1)
  const i = raw && cleanInput(raw), { pos, vel } = v
  const { height, slope } = stance(v, map), onGround = pos.y <= height + 0.08
  const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw)
  let ahead = -vel.x * sin - vel.z * cos, side = vel.x * cos - vel.z * sin
  const gas = i?.moveZ ?? 0, steer = i?.moveX ?? 0
  if (onGround) {
    const limit = map.waterY - pos.y > 0.4 ? 0.35 : 1
    if (gas !== 0) {
      const top = (gas > 0 ? BUGGY.maxSpeed : REVERSE) * limit, braking = ahead * gas < 0
      ahead += gas * BUGGY.accel * (braking ? 2 : Math.max(-1, 1 - Math.abs(ahead) / top)) * DT
    } else ahead -= Math.sign(ahead) * Math.min(Math.abs(ahead), (i ? 7 : 14) * DT)
    if (gas !== 0 || Math.abs(ahead) > 1) ahead -= gravity * slope * 0.35 * DT
    if (slope * Math.sign(ahead) > 1.1) ahead = 0
    side *= Math.max(0, 1 - BUGGY.grip * DT)
  }
  // Steering bites with speed, reverses in reverse, and is weak in the air.
  v.yaw = (v.yaw - steer * BUGGY.turn * Math.max(-1, Math.min(1, ahead / 7)) * (onGround ? 1 : 0.35) * DT) % (Math.PI * 2)
  vel.x = -sin * ahead + cos * side
  vel.z = -cos * ahead - sin * side
  // Following the slope upwards carries over a crest, which is what makes jumps.
  vel.y = onGround ? Math.max(Math.min(BUGGY.launch, ahead * slope), vel.y > 2 ? vel.y - gravity * DT : -Infinity) : Math.max(-40, vel.y - gravity * BUGGY.float * DT)

  // Short parts, so no wall is skipped at any speed.
  const parts = Math.max(2, Math.ceil(Math.hypot(vel.x, vel.z) * DT / 0.5))
  let against = false
  const from = pos.y
  for (let n = 0; n < parts; n++) {
    pos.x += vel.x * DT / parts; pos.z += vel.z * DT / parts
    against = hitWalls(v, map) || against
    // Up as it goes, so that the stair after next is in reach by the time the nose gets there.
    if (onGround) pos.y = Math.max(pos.y, Math.min(stance(v, map).height, pos.y + CLIMB))
  }
  // The climb was only for meeting walls: up and down are settled below.
  pos.y = from
  // Nose against something, the wheel still turns it, so nobody has to back out of a post.
  if (against && gas && Math.abs(ahead) < 4) v.yaw -= steer * Math.sign(gas) * BUGGY.turn * 0.4 * DT
  keepInside(v, map)
  const floor = stance(v, map).height
  const rise = vel.y > 0 ? headroom(v, map, vel.y * DT) : vel.y * DT
  if (rise < vel.y * DT) vel.y = 0
  pos.y += rise
  if (pos.y <= floor || (onGround && vel.y <= 0 && pos.y - floor < 0.3)) {
    pos.y = floor
    vel.y = Math.max(0, vel.y)
  }
  for (const pad of map.pads) {
    if (vel.y > pad.vel.y / 2 || Math.abs(pos.y - pad.pos.y) > 0.8 || Math.hypot(pos.x - pad.pos.x, pos.z - pad.pos.z) > pad.radius + 0.6) continue
    // Keeps its own way and adds the pad's.
    vel.x += pad.vel.x; vel.z += pad.vel.z; vel.y = pad.vel.y
    const keep = Math.min(1, BUGGY.boost / Math.max(1, Math.hypot(vel.x, vel.z)))
    vel.x *= keep; vel.z *= keep
    return true
  }
  return false
}

/** Puts riders in their seats: driver on the left. */
export function placeRiders(w: World, v: Vehicle) {
  v.seats.forEach((id, seat) => {
    const p = id === null ? undefined : w.players.find(p => p.id === id)
    if (!p) return
    const off = seat === 0 ? -0.45 : 0.45
    p.pos = { x: v.pos.x + Math.cos(v.yaw) * off, y: v.pos.y, z: v.pos.z - Math.sin(v.yaw) * off }
    p.vel = { ...v.vel }
    p.grounded = true; p.sliding = false
  })
}

/** The Use button: get out, or get into the closest free seat. */
export function useBuggy(w: World, p: Player) {
  if (p.vehicle !== null) {
    const v = w.vehicles.find(v => v.id === p.vehicle)!
    const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), out = p.seat === 0 ? -1 : 1
    unseat(w, p)
    p.vel = { x: v.vel.x * 0.5, y: 0, z: v.vel.z * 0.5 }
    p.pos = { x: v.pos.x, y: v.pos.y + BUGGY.height, z: v.pos.z }
    for (const [right, back] of [[out * 1.7, 0], [-out * 1.7, 0], [0, 2.6], [0, -2.6]]) {
      const x = v.pos.x + cos * right + sin * back, z = v.pos.z - sin * right + cos * back
      const y = Math.max(v.pos.y, w.map.heightAt(x, z))
      if (y - v.pos.y < 1.5 && !blocked(w.map, x, y, z)) { p.pos = { x, y, z }; break }
    }
    return
  }
  let best: Vehicle | undefined, near = REACH
  for (const v of w.vehicles) {
    const d = Math.hypot(v.pos.x - p.pos.x, v.pos.y - p.pos.y, v.pos.z - p.pos.z)
    const foe = p.team !== 0 && w.players.some(q => q.vehicle === v.id && !friends(p, q))
    if (v.alive && d < near && !foe && v.seats.includes(null)) { best = v; near = d }
  }
  if (!best) return
  p.seat = best.seats[0] === null ? 0 : 1
  best.seats[p.seat] = p.id
  p.vehicle = best.id
  p.reloading = false
  w.secrets.get(p.id)!.swing = 0
  letGo(p)
  placeRiders(w, best)
}

export function resetVehicle(w: World, v: Vehicle) {
  const list = RULES[w.mode].vehicleSpawns?.(w) ?? w.map.vehicleSpawns
  const home = list[v.id - 1] ?? w.map.vehicleSpawns[0]
  v.pos = { ...home.pos, y: Math.max(home.pos.y, w.map.heightAt(home.pos.x, home.pos.z)) }
  v.yaw = home.yaw
  v.vel = { x: 0, y: 0, z: 0 }
  v.hp = BUGGY.hp
  v.alive = true
  v.seats = [null, null]
  w.tracks.vehicles.delete(v.id)
}

export function stepVehicles(w: World, ev: GameEvent[]) {
  const driverOf = (v: Vehicle) => w.players.find(p => p.id === v.seats[0]) ?? null
  for (const v of w.vehicles) {
    if (!v.alive) { if (w.tick >= (w.vehicleBack.get(v.id) ?? 0)) resetVehicle(w, v); continue }
    const driver = driverOf(v)
    const before = Math.hypot(v.vel.x, v.vel.z)
    if (driveBuggy(v, driver && w.secrets.get(driver.id)!.input, w.map, w.chaos?.kind) && driver) ev.push({ t: 'pad', by: driver.id, pos: { ...v.pos } })
    if (w.pieces.length) ramPieces(w, ev, v, driver, before)
    if (w.map.waterY - v.pos.y > 1 && w.tick % 10 === 0) damageVehicle(w, ev, v, null, 25, 'fall')
  }
  // Buggy against buggy: push apart and trade speed along the line between them.
  w.vehicles.forEach((a, n) => {
    for (const b of w.vehicles.slice(n + 1)) {
      const x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z, d = Math.hypot(x, z) || 1e-6, gap = BUGGY.radius * 2 - d
      if (!a.alive || !b.alive || gap <= 0 || Math.abs(a.pos.y - b.pos.y) > BUGGY.height) continue
      const nx = x / d, nz = z / d, closing = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz
      a.pos.x -= nx * gap / 2; a.pos.z -= nz * gap / 2
      b.pos.x += nx * gap / 2; b.pos.z += nz * gap / 2
      hitWalls(a, w.map); hitWalls(b, w.map)
      if (closing <= 0) continue
      a.vel.x -= nx * closing; a.vel.z -= nz * closing
      b.vel.x += nx * closing; b.vel.z += nz * closing
      if (closing < BUGGY.ramSpeed) continue
      const da = driverOf(a), db = driverOf(b)
      damageVehicle(w, ev, a, db, closing * 3, 'buggy')
      damageVehicle(w, ev, b, da, closing * 3, 'buggy')
    }
  })
  for (const v of w.vehicles) {
    if (!v.alive) continue
    placeRiders(w, v)
    const speed = Math.hypot(v.vel.x, v.vel.z), driver = driverOf(v)
    if (!driver || speed < BUGGY.ramSpeed) continue
    for (const p of w.players) {
      const s = w.secrets.get(p.id)!
      if (!p.alive || p.vehicle !== null || w.tick < s.ramAfter) continue
      if (p.pos.y > v.pos.y + BUGGY.height || p.pos.y + PLAYER.height < v.pos.y) continue
      if (Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) > BUGGY.radius + PLAYER.radius) continue
      if (!damage(w, ev, p, driver, speed * 4.5, 'buggy')) continue
      s.ramAfter = w.tick + RAM_GAP_TICKS
      if (p.alive) { p.vel = { x: v.vel.x * 0.8, y: 6, z: v.vel.z * 0.8 }; p.grounded = false }
    }
  }
}

