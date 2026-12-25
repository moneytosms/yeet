import { BUGGY, DT, PLAYER } from './constants.ts'
import { damage, damageVehicle, friends, unseat } from './combat.ts'
import { RULES } from './modes/index.ts'
import { blocked, cleanInput, keepInside, letGo } from './movement.ts'
import type { World } from './sim.ts'
import { ramPieces } from './build.ts'
import { baseMap, boxesNear } from './space.ts'
import type { ChaosKind, GameEvent, Input, MapDef, Player, Vehicle } from './types.ts'

const REVERSE = 9
/** Boxes this much higher than the wheels are driven over. Enough for the steps of the ramp prop, less than a fence. */
const CLIMB = 1.05
const AXLE = 1.3
const REACH = 3.2
const RAM_GAP_TICKS = 15
/** Walls are met by the body's own shape: circles this wide, this far fore and aft of the middle. */
const BODY = { radius: 1, along: [1.1, 0, -1.1] }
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
function stance(v: Vehicle, map: MapDef) {
  const fx = -Math.sin(v.yaw) * AXLE, fz = -Math.cos(v.yaw) * AXLE, sx = Math.cos(v.yaw) * TRACK, sz = -Math.sin(v.yaw) * TRACK, { x, y, z } = v.pos
  const axle = (ax: number, az: number) => Math.max(groundAt(map, ax, y, az), groundAt(map, ax + sx, y, az + sz), groundAt(map, ax - sx, y, az - sz))
  const front = axle(x + fx, z + fz), rear = axle(x - fx, z - fz)
  return { height: Math.max((front + rear) / 2, groundAt(map, x, y, z)), slope: (front - rear) / (AXLE * 2) }
}

function hitWalls(v: Vehicle, map: MapDef) {
  const { pos, vel } = v, r = BODY.radius, own = baseMap(map).boxes.length
  const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw)
  for (const along of BODY.along) {
    // Each end climbs from the floor under its own axle, so a ramp or stairs never stop the nose.
    const base = along ? Math.max(pos.y, groundAt(map, pos.x + fx * Math.sign(along) * AXLE, pos.y, pos.z + fz * Math.sign(along) * AXLE)) : pos.y
    let near = boxesNear(map, pos.x + fx * along, pos.z + fz * along)
    for (let k = 0; k < near.length; k++) {
      const n = near[k], b = map.boxes[n]
      if (b.max.y <= base + CLIMB || b.min.y >= pos.y + BUGGY.height) continue
      const cx = pos.x + fx * along, cz = pos.z + fz * along
      let nx = cx - Math.min(b.max.x, Math.max(b.min.x, cx)), nz = cz - Math.min(b.max.z, Math.max(b.min.z, cz))
      let d = Math.hypot(nx, nz)
      // The steps of a built ramp are a slope to a buggy.
      if (d >= r || (n >= own && b.max.y <= pos.y + CLIMB + d)) continue
      if (d > 1e-6) { nx /= d; nz /= d } else {
        // Centre inside the box: leave through the closest side.
        const sides: [number, number, number][] = [[cx - b.min.x, -1, 0], [b.max.x - cx, 1, 0], [cz - b.min.z, 0, -1], [b.max.z - cz, 0, 1]]
        const [depth, sx, sz] = sides.reduce((a, c) => (c[0] < a[0] ? c : a))
        d = -depth; nx = sx; nz = sz
      }
      pos.x += nx * (r - d); pos.z += nz * (r - d)
      // Being pushed can bring other boxes near: carry on with the ones after this.
      near = boxesNear(map, pos.x + fx * along, pos.z + fz * along)
      const next = near.findIndex(m => m > n)
      k = (next < 0 ? near.length : next) - 1
      const into = vel.x * nx + vel.z * nz
      if (into < 0) { vel.x -= nx * into * 1.2; vel.z -= nz * into * 1.2 }
    }
  }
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
  for (let n = 0; n < parts; n++) {
    pos.x += vel.x * DT / parts; pos.z += vel.z * DT / parts
    hitWalls(v, map)
  }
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

