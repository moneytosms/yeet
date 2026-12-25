// Finds and checks one Duck ball pitch per map by measuring real terrain heights and solid boxes.
// Pure and deterministic: the same map always produces the same pitch.
import { boxesNear } from './space.ts'
import type { Goal, MapDef, Team, Vec3 } from './types.ts'

export const PITCH_LENGTH = 62
export const PITCH_WIDTH = 36
export const CORNER_RADIUS = 10
export const BARRIER_HEIGHT = 1.2
export const GOAL_WIDTH = 14
export const GOAL_HEIGHT = 7
export const GOAL_DEPTH = 4
export const BALL_RADIUS = 2

export interface PitchStats {
  minY: number
  maxY: number
  wetShare: number
  deepShare: number
  blockedShare: number
  goalBlocked: number
  centerBlocked: number
}

export interface Pitch {
  center: Vec3
  /** Unit forward from team 1's end (goals[1]) towards team 2's end (goals[0], where team 1 scores). */
  yaw: number
  length: number
  width: number
  /** goals[0] is where team 1 scores (team 2 defends). goals[1] is where team 2 scores (team 1 defends). */
  goals: [Goal, Goal]
  /** 4 spawns per team near their own end, facing the ball. */
  spawns: { pos: Vec3; yaw: number; team: Team }[]
  /** 2 buggy spawns per team near their own side, facing the pitch. */
  vehicleSpawns: { pos: Vec3; yaw: number }[]
  stats: PitchStats
}

const cache = new WeakMap<MapDef, [Pitch, Pitch]>()

/** Forward unit vector for a yaw angle: yaw 0 faces -Z. */
export const pitchForward = (yaw: number): { x: number; z: number } => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) })
/** Right unit vector for a yaw angle. */
export const pitchRight = (yaw: number): { x: number; z: number } => ({ x: Math.cos(yaw), z: -Math.sin(yaw) })

/** Effective playable floor height at (x, z), clamping submerged beds up to water level (the duck floats). */
const effHeight = (map: MapDef, x: number, z: number) => Math.max(map.heightAt(x, z), map.waterY)

/** True when a solid box blocks a player/ball-height column at (x, z) with the given horizontal margin. */
function isBlockedAt(map: MapDef, x: number, z: number, baseY: number, pad: number, minClear = 0.9, maxClear = 5.5): boolean {
  for (const bi of boxesNear(map, x, z)) {
    const b = map.boxes[bi]
    if (b.max.y <= baseY + minClear || b.min.y >= baseY + maxClear) continue
    if (x > b.min.x - pad && x < b.max.x + pad && z > b.min.z - pad && z < b.max.z + pad) return true
  }
  return false
}

const nearLava = (map: MapDef, x: number, z: number, pad = 5): boolean =>
  map.lava.some(l => Math.hypot(x - l.pos.x, z - l.pos.z) < l.radius + pad)

/** Measures a candidate rectangle and returns its stats. */
export function measurePitch(map: MapDef, cx: number, cz: number, yaw: number, length: number, width: number): PitchStats {
  const f = pitchForward(yaw), r = pitchRight(yaw)
  let minY = Infinity, maxY = -Infinity, deep = 0, wet = 0, blocked = 0, goalBlocked = 0, centerBlocked = 0, samples = 0
  // Goals: 12 m wide, 6 m high, check mouth + front apron + interior.
  for (const s of [-1, 1]) {
    for (let gu = -3; gu <= GOAL_DEPTH; gu += 3.5) {
      for (let gv = -GOAL_WIDTH / 2 + 1; gv <= GOAL_WIDTH / 2 - 1; gv += 2.5) {
        const x = cx + f.x * (s * (length / 2 + gu)) + r.x * gv
        const z = cz + f.z * (s * (length / 2 + gu)) + r.z * gv
        const y = map.heightAt(x, z), ey = Math.max(y, map.waterY)
        if (isBlockedAt(map, x, z, ey, 0.8, 0.9, GOAL_HEIGHT)) goalBlocked++
      }
    }
  }
  // Center kick-off circle (keep wide and clear so the 4 m duck never spawns pinched against a rock/crate).
  for (const [ou, ov] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [2.2, 2.2], [-2.2, 2.2], [2.2, -2.2], [-2.2, -2.2]] as const) {
    const x = cx + f.x * ou + r.x * ov, z = cz + f.z * ou + r.z * ov
    const ey = effHeight(map, x, z)
    if (isBlockedAt(map, x, z, ey, 1.4, 0.5, BALL_RADIUS * 2.4)) centerBlocked++
  }
  // Interior grid.
  const stepU = Math.max(6, Math.round(length / 13))
  const stepV = Math.max(6, Math.round(width / 7))
  for (let u = -length / 2 + 6; u <= length / 2 - 6; u += stepU) {
    for (let v = -width / 2 + 4; v <= width / 2 - 4; v += stepV) {
      const x = cx + f.x * u + r.x * v, z = cz + f.z * u + r.z * v
      const y = map.heightAt(x, z), ey = Math.max(y, map.waterY)
      samples++
      if (y < map.waterY - 1.1) deep++
      if (y < map.waterY) wet++
      if (ey < minY) minY = ey
      if (ey > maxY) maxY = ey
      if (isBlockedAt(map, x, z, ey, 1.2)) blocked++
    }
  }
  return {
    minY: minY === Infinity ? map.waterY : minY,
    maxY: maxY === -Infinity ? map.waterY : maxY,
    wetShare: wet / Math.max(1, samples),
    deepShare: deep / Math.max(1, samples),
    blockedShare: blocked / Math.max(1, samples),
    goalBlocked,
    centerBlocked,
  }
}

/** Finds a clear, flat-enough ground spot near (tx, tz) for a player or buggy spawn. */
function findClearSpot(map: MapDef, tx: number, tz: number, pad: number, maxDeep = 0.7): Vec3 {
  let best: Vec3 | null = null, bestCost = Infinity
  for (let rad = 0; rad <= 26; rad += rad === 0 ? 2 : 3) {
    const count = rad === 0 ? 1 : 12
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      const x = tx + Math.cos(a) * rad, z = tz + Math.sin(a) * rad
      const y = map.heightAt(x, z)
      if (y < map.waterY - maxDeep) continue
      if (nearLava(map, x, z, 4)) continue
      if (isBlockedAt(map, x, z, y, pad, 0.7, 3.0)) continue
      const cost = rad + Math.max(0, map.waterY - y) * 8
      if (cost < bestCost) { bestCost = cost; best = { x, y, z } }
    }
    if (best && rad <= 6) break
  }
  if (best) return best
  return { x: tx, y: effHeight(map, tx, tz), z: tz }
}

function buildPitch(map: MapDef, cx: number, cz: number, yaw: number, length: number, width: number, stats: PitchStats): Pitch {
  const f = pitchForward(yaw), r = pitchRight(yaw)
  const center: Vec3 = { x: cx, y: effHeight(map, cx, cz), z: cz }
  // goals[0]: at +length/2 along f, faces back onto the pitch (yaw + PI). Team 1 scores here.
  const g0x = cx + f.x * (length / 2), g0z = cz + f.z * (length / 2)
  const g1x = cx - f.x * (length / 2), g1z = cz - f.z * (length / 2)
  const goals: [Goal, Goal] = [
    { pos: { x: g0x, y: effHeight(map, g0x, g0z), z: g0z }, yaw: yaw + Math.PI, width: GOAL_WIDTH, height: GOAL_HEIGHT },
    { pos: { x: g1x, y: effHeight(map, g1x, g1z), z: g1z }, yaw, width: GOAL_WIDTH, height: GOAL_HEIGHT },
  ]
  const spawns: Pitch['spawns'] = []
  const vehicleSpawns: Pitch['vehicleSpawns'] = []
  // Team 1 defends goals[1] (-f side) and attacks towards +f. Team 2 defends goals[0] (+f side) and attacks towards -f.
  for (const team of [1, 2] as const) {
    const s = team === 1 ? -1 : 1
    const face = team === 1 ? yaw : yaw + Math.PI
    const rows: [number, number][] = [
      [s * (length * 0.40), -4.5],
      [s * (length * 0.40), 4.5],
      [s * (length * 0.42), -8.5],
      [s * (length * 0.42), 8.5],
    ]
    for (const [u, v] of rows) {
      const pos = findClearSpot(map, cx + f.x * u + r.x * v, cz + f.z * u + r.z * v, 1.0)
      spawns.push({ pos, yaw: face, team })
    }
    const vRows: [number, number][] = [
      [s * (length * 0.34), -11],
      [s * (length * 0.34), 11],
    ]
    for (const [u, v] of vRows) {
      const pos = findClearSpot(map, cx + f.x * u + r.x * v, cz + f.z * u + r.z * v, 2.2)
      vehicleSpawns.push({ pos, yaw: face })
    }
  }
  return { center, yaw, length, width, goals, spawns, vehicleSpawns, stats }
}

/**
 * Checks that a pitch is genuinely playable on `map`.
 * Throws loudly with map id and reason when blocked, flooded at the goals, or touching lava.
 */
export function validatePitch(map: MapDef, pitch: Pitch): void {
  const { center, yaw, length, width, goals } = pitch
  const f = pitchForward(yaw), r = pitchRight(yaw)
  const fresh = measurePitch(map, center.x, center.z, yaw, length, width)
  const tag = `Duck ball pitch on map "${map.id}" at (${center.x.toFixed(1)}, ${center.z.toFixed(1)}) yaw=${Math.round(yaw * 180 / Math.PI)}deg`
  if (fresh.goalBlocked > 0) throw new Error(`${tag}: ${fresh.goalBlocked} goal mouth sample(s) blocked by solid boxes`)
  if (fresh.centerBlocked > 0) throw new Error(`${tag}: kick-off center blocked (${fresh.centerBlocked} hit(s))`)
  if (fresh.blockedShare > 0.45) throw new Error(`${tag}: too blocked (${Math.round(fresh.blockedShare * 100)}% of pitch interior)`)
  for (let i = 0; i < 2; i++) {
    const g = goals[i]
    const depth = map.waterY - map.heightAt(g.pos.x, g.pos.z)
    if (depth > 1.05) throw new Error(`${tag}: goal ${i} is under deep water (${depth.toFixed(2)} m)`)
    if (nearLava(map, g.pos.x, g.pos.z, 4)) throw new Error(`${tag}: goal ${i} is next to lava`)
  }
  for (let u = -length / 2; u <= length / 2; u += 10) {
    for (let v = -width / 2; v <= width / 2; v += 10) {
      if (nearLava(map, center.x + f.x * u + r.x * v, center.z + f.z * u + r.z * v, 3)) {
        throw new Error(`${tag}: pitch overlaps lava`)
      }
    }
  }
}

/**
 * Searches `map` for the flattest, driest, most open ~90 x 50 m pitch with clear goals and kick-off center.
 * Fails loudly if no playable pitch exists on the map.
 */
export function findPitch(map: MapDef, opts?: { length?: number; width?: number }): Pitch {
  const length = opts?.length ?? Math.min(PITCH_LENGTH, Math.max(52, map.radius * 1.15))
  const width = opts?.width ?? Math.min(PITCH_WIDTH, Math.max(30, map.radius * 0.65))
  const step = Math.max(6, Math.round(map.radius / 18))
  let best: { cx: number; cz: number; yaw: number; stats: PitchStats; score: number } | null = null

  for (let cx = -map.radius + 10; cx <= map.radius - 10; cx += step) {
    for (let cz = -map.radius + 10; cz <= map.radius - 10; cz += step) {
      if (Math.hypot(cx, cz) > map.radius * 0.96) continue
      if (nearLava(map, cx, cz, 12)) continue
      for (let ai = 0; ai < 8; ai++) {
        const yaw = ai * Math.PI / 8
        const f = pitchForward(yaw), r = pitchRight(yaw)
        // Goals and center must be wadeable and dry of lava.
        const g0x = cx + f.x * (length / 2), g0z = cz + f.z * (length / 2)
        const g1x = cx - f.x * (length / 2), g1z = cz - f.z * (length / 2)
        if (map.heightAt(g0x, g0z) < map.waterY - 0.95 || map.heightAt(g1x, g1z) < map.waterY - 0.95) continue
        if (map.heightAt(cx, cz) < map.waterY - 0.95) continue
        if (nearLava(map, g0x, g0z, 6) || nearLava(map, g1x, g1z, 6)) continue
        let hitLava = false
        for (let u = -length / 2; u <= length / 2 && !hitLava; u += 12) {
          for (let v = -width / 2; v <= width / 2 && !hitLava; v += 12) {
            if (nearLava(map, cx + f.x * u + r.x * v, cz + f.z * u + r.z * v, 4)) hitLava = true
          }
        }
        if (hitLava) continue

        const stats = measurePitch(map, cx, cz, yaw, length, width)
        if (stats.goalBlocked > 0 || stats.centerBlocked > 0) continue

        // Count tall boxes along the central lane between goals.
        let laneBlocked = 0
        for (let u = -length / 2 + 8; u <= length / 2 - 8; u += 6) {
          for (let v = -7; v <= 7; v += 7) {
            const x = cx + f.x * u + r.x * v, z = cz + f.z * u + r.z * v
            if (isBlockedAt(map, x, z, effHeight(map, x, z), 1.4)) laneBlocked++
          }
        }
        const g0y = effHeight(map, g0x, g0z), g1y = effHeight(map, g1x, g1z), cy = effHeight(map, cx, cz)
        const span = stats.maxY - stats.minY
        const endDiff = Math.abs(g0y - g1y)
        const hump = Math.abs(cy - (g0y + g1y) * 0.5)
        const outside = Math.max(0, Math.hypot(g0x, g0z) - map.radius * 1.05) + Math.max(0, Math.hypot(g1x, g1z) - map.radius * 1.05)
        // Prefer a level, accessible center (not perched on a raised block/plinth).
        let centerBump = 0
        for (const [ou, ov] of [[6, 0], [-6, 0], [0, 6], [0, -6]] as const) {
          centerBump = Math.max(centerBump, Math.abs(cy - effHeight(map, cx + f.x * ou + r.x * ov, cz + f.z * ou + r.z * ov)))
        }
        const score =
          stats.deepShare * 950 +
          stats.wetShare * 70 +
          stats.blockedShare * 280 +
          laneBlocked * 14 +
          span * 3.5 +
          endDiff * 4.0 +
          hump * 7.0 +
          centerBump * 16.0 +
          outside * 4
        if (!best || score < best.score) best = { cx, cz, yaw, stats, score }
      }
    }
  }

  if (!best) throw new Error(`No valid Duck ball pitch (${length}x${width} m) found on map "${map.id}"`)
  const pitch = buildPitch(map, best.cx, best.cz, best.yaw, length, width, best.stats)
  validatePitch(map, pitch)
  return pitch
}

/** Cached pitch for a map. Deterministic and computed once per MapDef instance. `swapped` has the teams at the other ends. */
export function getPitch(map: MapDef, swapped = false): Pitch {
  let p = cache.get(map)
  if (!p) {
    const one = findPitch(map), other = (team: 1 | 2) => one.spawns.filter(s => s.team === team).map(s => ({ ...s, team: (3 - team) as 1 | 2 }))
    cache.set(map, p = [one, { ...one, yaw: one.yaw + Math.PI, goals: [one.goals[1], one.goals[0]], spawns: [...other(2), ...other(1)] }])
  }
  return p[swapped ? 1 : 0]
}

/** Where a team's flag belongs. */
export const baseOf = (w: { map: MapDef; swapped: boolean }, team: Team): Vec3 => w.map.flags[(team === 1) !== w.swapped ? 0 : 1]
