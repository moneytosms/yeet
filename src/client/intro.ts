// Short playable intro: pure spot-finder, solo no-enemy Session, state machine and DOM overlay.
import { advance, SIM } from '../server/sim.ts'
import { BUGGY, DT, HOOK, PLAYER, TICK_RATE, WEAPONS } from '../shared/constants.ts'
import { blocked, floorUnder } from '../shared/movement.ts'
import { snapshot, type World } from '../shared/sim.ts'
import { rayWorld } from '../shared/space.ts'
import { type ClassId, type GameEvent, type Input, type MapDef, type ModeId, type Pickup, type Player, type Rules, type Snapshot, type Vec3, type WeaponId } from '../shared/types.ts'
import { boundKey, keyLabel, type ActionId, type Keys } from './input/keys.ts'
import type { CameraState } from './render/api.ts'
import type { Session } from './session.ts'
import { add, h, text } from './ui/dom.ts'
import { bearing } from './ui/logic.ts'

export const INTRO_STORAGE_KEY = 'intro:state'
export const INTRO_AFTER_KEY = 'intro:after'

export type IntroState = 'unseen' | 'done' | 'skipped' | 'left'
export type IntroStepId = 'run' | 'jump_slide' | 'grapple' | 'zipline' | 'pickup_aim' | 'ducks' | 'ability' | 'buggy'
export type InputDevice = 'mouse' | 'touch' | 'pad'

export interface IntroStepDef {
  id: IntroStepId
  /** At most 8 words, funny but clear. */
  prompt: string
  /** Clearer hint shown after 12 s stuck. */
  hint: string
  /** Short badge label shown alongside the control. */
  badge: string
}

export const INTRO_STEPS: IntroStepDef[] = [
  { id: 'run', prompt: 'Look around, leg it to that flag.', hint: 'Turn the camera, then run into the flag.', badge: 'Move' },
  { id: 'jump_slide', prompt: 'Jump, then slide under the bar.', hint: 'Sprint forward, press Jump, then Slide.', badge: 'Jump + Slide' },
  { id: 'grapple', prompt: 'Hook the roof: hold swings, tap zips.', hint: 'Aim high at the roof edge, hold Hook.', badge: 'Hook' },
  { id: 'zipline', prompt: 'Ride the zipline. Scream if needed.', hint: 'Jump beside the cable to latch on.', badge: 'Ride' },
  { id: 'pickup_aim', prompt: 'Grab a gun. Peek down its sight.', hint: 'Walk over the glowing gun, then aim.', badge: 'Aim' },
  { id: 'ducks', prompt: 'Pop three toy ducks. Zero mercy.', hint: 'Line up the dot and shoot all three.', badge: 'Fire' },
  { id: 'ability', prompt: 'Trigger your ability. Embrace mild chaos.', hint: 'Press it to toss your party bomb.', badge: 'Ability' },
  { id: 'buggy', prompt: 'Drive that buggy through the gate.', hint: 'Walk close, enter, steer between the flags.', badge: 'Drive' },
]

export const STUCK_HINT_SECONDS = 12
export const STUCK_SKIP_SECONDS = 25
const HAPPY_MS = 900

export interface IntroSpots {
  spawn: { pos: Vec3; yaw: number }
  flag: Vec3
  slideStart: { pos: Vec3; yaw: number }
  slideBar: { pos: Vec3; yaw: number }
  roof: {
    box: { min: Vec3; max: Vec3 }
    center: Vec3
    topY: number
    approach: Vec3
    approachYaw: number
  }
  zipline: {
    idx: number
    start: Vec3
    end: Vec3
    /** True when the map has no ziplines yet and the intro adds a practice cable. */
    synthetic: boolean
    a: Vec3
    b: Vec3
    approach: Vec3
    approachYaw: number
  }
  gunPickup: {
    id: number
    kind: Exclude<Pickup['kind'], 'health'>
    pos: Vec3
    approach: Vec3
    approachYaw: number
  }
  ducks: {
    origin: Vec3
    yaw: number
    positions: [Vec3, Vec3, Vec3]
  }
  abilityOrigin: { pos: Vec3; yaw: number }
  buggy: {
    spawnIndex: number
    pos: Vec3
    yaw: number
    approach: Vec3
    approachYaw: number
    gateCenter: Vec3
    gateYaw: number
    gateA: Vec3
    gateB: Vec3
    gateWidth: number
  }
}

export function parseIntroState(raw: string | null): IntroState {
  return raw === 'done' || raw === 'skipped' || raw === 'left' ? raw : 'unseen'
}

const yawTo = (from: Vec3, to: Vec3) => Math.atan2(from.x - to.x, from.z - to.z)
const flatDist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z)

function isDryClear(map: MapDef, x: number, z: number): boolean {
  if (Math.hypot(x, z) > map.radius - 3) return false
  const y = map.heightAt(x, z)
  if (!Number.isFinite(y) || y <= map.waterY + 0.35) return false
  if (map.lava.some((l) => Math.hypot(x - l.pos.x, z - l.pos.z) < l.radius + 1.5)) return false
  return !blocked(map, x, y + 0.05, z)
}

function lineClear(map: MapDef, a: Vec3, b: Vec3, lift = 1.0): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
  const len = Math.hypot(dx, dy, dz)
  if (len < 0.5) return true
  const from = { x: a.x, y: a.y + lift, z: a.z }
  const dir = { x: dx / len, y: dy / len, z: dz / len }
  return rayWorld(map, from, dir, len) > len - 0.6
}

function drySpotNear(map: MapDef, center: Vec3, minR: number, maxR: number, preferYaw?: number): Vec3 {
  const angles = preferYaw !== undefined
    ? [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.57, -1.57, 2.2, -2.2, Math.PI].map((o) => preferYaw + o)
    : Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2)
  for (let r = minR; r <= maxR; r += 2) {
    for (const a of angles) {
      const x = center.x - Math.sin(a) * r
      const z = center.z - Math.cos(a) * r
      if (!isDryClear(map, x, z)) continue
      const y = map.heightAt(x, z)
      if (Math.abs(y - center.y) <= 4.5 && lineClear(map, { x, y, z }, center, 1.1)) return { x, y, z }
    }
  }
  const fallback = map.spawns.find((s) => isDryClear(map, s.pos.x, s.pos.z)) ?? map.spawns[0]
  return { x: fallback.pos.x, y: Math.max(fallback.pos.y, map.heightAt(fallback.pos.x, fallback.pos.z)), z: fallback.pos.z }
}

function findRoof(map: MapDef): IntroSpots['roof'] {
  const spawns = map.spawns.length ? map.spawns : [{ pos: { x: 0, y: map.heightAt(0, 0), z: 0 }, yaw: 0, team: 0 as const }]
  let best: { score: number; roof: IntroSpots['roof'] } | null = null

  for (const b of map.boxes) {
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z
    if (w < 4 || d < 4 || w > 36 || d > 36) continue
    const cx = (b.min.x + b.max.x) * 0.5, cz = (b.min.z + b.max.z) * 0.5
    if (Math.hypot(cx, cz) > map.radius - 4) continue
    const gy = map.heightAt(cx, cz)
    const rise = b.max.y - gy
    if (rise < 3.5 || rise > 18) continue
    // Ensure roof top has standing headroom and isn't buried inside another box.
    if (blocked(map, cx, b.max.y + 0.05, cz)) continue

    // Pick a clean approach point outside the box where the player can hook right up to the edge.
    const halfX = w * 0.5, halfZ = d * 0.5
    const dirs: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]]
    let approach: Vec3 | null = null
    let approachYaw = 0
    for (const [dx, dz] of dirs) {
      const distOut = (dx ? halfX : halfZ) + 12
      const ax = cx + dx * distOut, az = cz + dz * distOut
      if (!isDryClear(map, ax, az)) continue
      const ay = map.heightAt(ax, az)
      const rel = b.max.y - ay
      if (rel < 3.2 || rel > 17) continue
      const edge = { x: cx + dx * (halfX - 0.3), y: b.max.y - 0.3, z: cz + dz * (halfZ - 0.3) }
      const eye = { x: ax, y: ay + PLAYER.eye, z: az }
      const dist = Math.hypot(edge.x - eye.x, edge.y - eye.y, edge.z - eye.z)
      if (dist < 8 || dist > HOOK.range - 5) continue
      if (!lineClear(map, { x: ax, y: ay, z: az }, edge, PLAYER.eye)) continue
      approach = { x: ax, y: ay, z: az }
      approachYaw = yawTo(approach, edge)
      break
    }
    if (!approach) continue

    const nearSpawn = Math.min(...spawns.map((s) => flatDist(s.pos, approach!)))
    const idealRise = Math.abs(rise - 7.5)
    const score = nearSpawn * 0.6 + idealRise * 2
    if (!best || score < best.score) {
      best = {
        score,
        roof: {
          box: { min: { ...b.min }, max: { ...b.max } },
          center: { x: cx, y: b.max.y, z: cz },
          topY: b.max.y,
          approach,
          approachYaw,
        },
      }
    }
  }

  if (best) return best.roof

  // Fallback for any degenerate synthetic map: elevated spot near spawn.
  const s = spawns[0]
  const y = Math.max(s.pos.y, map.heightAt(s.pos.x, s.pos.z))
  const center = { x: s.pos.x, y: y + 5, z: s.pos.z - 12 }
  return {
    box: { min: { x: center.x - 3, y, z: center.z - 3 }, max: { x: center.x + 3, y: center.y, z: center.z + 3 } },
    center,
    topY: center.y,
    approach: { x: s.pos.x, y, z: s.pos.z },
    approachYaw: yawTo({ x: s.pos.x, y, z: s.pos.z }, center),
  }
}

function findOpenLane(map: MapDef, start: Vec3, length: number, minWidth = 2.6, preferYaw?: number): { end: Vec3; yaw: number; clear: boolean } {
  const dirs = preferYaw !== undefined
    ? [0, 0.3, -0.3, 0.6, -0.6, 1.0, -1.0, 1.57, -1.57, 2.2, -2.2, Math.PI].map((o) => preferYaw + o)
    : Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2)
  for (const yaw of dirs) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
    const rx = Math.cos(yaw), rz = -Math.sin(yaw)
    let ok = true
    let prevY = start.y
    for (let d = 2; d <= length; d += 2) {
      const cx = start.x + fx * d, cz = start.z + fz * d
      if (!isDryClear(map, cx, cz)) { ok = false; break }
      const y = map.heightAt(cx, cz)
      if (Math.abs(y - prevY) > 1.8) { ok = false; break }
      prevY = y
      // Check side clearance for buggies / slides.
      const hw = minWidth * 0.5
      if (blocked(map, cx + rx * hw, y + 0.3, cz + rz * hw) || blocked(map, cx - rx * hw, y + 0.3, cz - rz * hw)) {
        ok = false; break
      }
    }
    if (ok) {
      const ex = start.x + fx * length, ez = start.z + fz * length
      const end = { x: ex, y: map.heightAt(ex, ez), z: ez }
      if (lineClear(map, start, end, 1.0)) return { end, yaw, clear: true }
    }
  }
  const yaw = preferYaw ?? 0
  const ex = start.x - Math.sin(yaw) * Math.min(length, 10)
  const ez = start.z - Math.cos(yaw) * Math.min(length, 10)
  return { end: { x: ex, y: map.heightAt(ex, ez), z: ez }, yaw, clear: false }
}

function findZipline(map: MapDef, roof: IntroSpots['roof']): IntroSpots['zipline'] {
  if (map.ziplines.length > 0) {
    let best: { score: number; idx: number; start: Vec3; end: Vec3 } | null = null
    map.ziplines.forEach((z, idx) => {
      for (const [start, end] of [[z.a, z.b], [z.b, z.a]] as const) {
        const floor = floorUnder(map, start.x, start.y, start.z)
        const above = start.y - floor
        // Prefer an end you can easily stand under and jump to grab.
        if (above > 4.2 || above < 0.8) continue
        const score = flatDist(start, roof.center) + Math.abs(above - 2.6) * 6
        if (!best || score < best.score) best = { score, idx, start: { ...start }, end: { ...end } }
      }
    })
    const pick = best ?? { idx: 0, start: { ...map.ziplines[0].a }, end: { ...map.ziplines[0].b } }
    const startFloor = floorUnder(map, pick.start.x, pick.start.y, pick.start.z)
    const approach = { x: pick.start.x, y: startFloor, z: pick.start.z }
    // Step back slightly along the cable if clear so the player sees the whole cable ahead!
    const dx = pick.end.x - pick.start.x, dz = pick.end.z - pick.start.z
    const d = Math.hypot(dx, dz) || 1
    const backX = pick.start.x - (dx / d) * 3.5, backZ = pick.start.z - (dz / d) * 3.5
    const backFloor = floorUnder(map, backX, pick.start.y + 0.5, backZ)
    const useBack = !blocked(map, backX, backFloor + 0.05, backZ) && Math.abs(backFloor - startFloor) < 1.2 && backFloor > map.waterY + 0.2
    const at = useBack ? { x: backX, y: backFloor, z: backZ } : approach
    return {
      idx: pick.idx,
      start: pick.start,
      end: pick.end,
      synthetic: false,
      a: map.ziplines[pick.idx].a,
      b: map.ziplines[pick.idx].b,
      approach: at,
      approachYaw: yawTo(at, pick.end),
    }
  }

  // No zipline on this map yet (e.g. Harbour Isle before rebuild): build a safe practice cable from dry ground/roof.
  const startBase = roof.center
  const startFloor = floorUnder(map, startBase.x, startBase.y + 1, startBase.z)
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2
    const fx = -Math.sin(ang), fz = -Math.cos(ang)
    for (const dist of [28, 24, 20]) {
      const bx = startBase.x + fx * dist, bz = startBase.z + fz * dist
      if (!isDryClear(map, bx, bz)) continue
      const bFloor = map.heightAt(bx, bz)
      if (bFloor > startFloor - 1) continue
      const a = { x: startBase.x, y: startFloor + 2.5, z: startBase.z }
      const b = { x: bx, y: bFloor + 2.5, z: bz }
      if (!lineClear(map, { x: a.x, y: a.y - 0.5, z: a.z }, { x: b.x, y: b.y - 0.5, z: b.z }, 0)) continue
      const approach = { x: startBase.x - fx * 2.2, y: startFloor, z: startBase.z - fz * 2.2 }
      const apFloor = floorUnder(map, approach.x, startFloor + 1, approach.z)
      const useAt = !blocked(map, approach.x, apFloor + 0.05, approach.z) && Math.abs(apFloor - startFloor) < 0.8
        ? { x: approach.x, y: apFloor, z: approach.z }
        : { x: startBase.x, y: startFloor, z: startBase.z }
      return {
        idx: 0, start: a, end: b, synthetic: true, a, b,
        approach: useAt, approachYaw: yawTo(useAt, b),
      }
    }
  }

  // Ultimate fallback: straight clear lane near roof approach.
  const lane = findOpenLane(map, roof.approach, 22, 2.0, roof.approachYaw + Math.PI)
  const a = { x: roof.approach.x, y: roof.approach.y + 2.6, z: roof.approach.z }
  const b = { x: lane.end.x, y: lane.end.y + 2.5, z: lane.end.z }
  return {
    idx: 0, start: a, end: b, synthetic: true, a, b,
    approach: { ...roof.approach },
    approachYaw: yawTo(roof.approach, b),
  }
}

function findGunPickup(map: MapDef, near: Vec3): IntroSpots['gunPickup'] {
  const guns = map.pickups.map((p, i) => ({ ...p, id: i + 1 })).filter((p) => p.kind !== 'health')
  let best = guns[0]
  let bestScore = Infinity
  for (const g of guns) {
    const gy = g.pos.y
    if (gy <= map.waterY + 0.1 || Math.hypot(g.pos.x, g.pos.z) > map.radius - 2) continue
    if (blocked(map, g.pos.x, gy + 0.05, g.pos.z)) continue
    // Strongly favour a gun with a real scope or crisp sight (`burst`, `sniper`, `rifle`, `smg`).
    const scopeBonus = g.kind === 'sniper' ? -28 : g.kind === 'burst' ? -24 : g.kind === 'lmg' ? -10 : 0
    const score = flatDist(g.pos, near) + scopeBonus
    if (score < bestScore) { bestScore = score; best = g }
  }
  const pos = best ? { ...best.pos } : { x: near.x, y: map.heightAt(near.x, near.z), z: near.z }
  const approach = drySpotNear(map, pos, 6, 12)
  return {
    id: best?.id ?? 1,
    kind: (best?.kind ?? 'sniper') as Exclude<Pickup['kind'], 'health'>,
    pos,
    approach,
    approachYaw: yawTo(approach, pos),
  }
}

function findDuckRange(map: MapDef, preferOrigin: Vec3): IntroSpots['ducks'] {
  const tryOrigin = (origin: Vec3): IntroSpots['ducks'] | null => {
    // Prefer open sky above the shooting position so tree canopies don't sit over the camera.
    if (rayWorld(map, { x: origin.x, y: origin.y + 1.2, z: origin.z }, { x: 0, y: 1, z: 0 }, 5) < 4.5) return null
    for (let i = 0; i < 16; i++) {
      const yaw = (i / 16) * Math.PI * 2
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
      const rx = Math.cos(yaw), rz = -Math.sin(yaw)
      const dist = 12
      const offsets: [number, number][] = [[-3.4, dist - 1], [0, dist + 1.2], [3.4, dist - 1]]
      const positions: Vec3[] = []
      let ok = true
      for (const [side, fwd] of offsets) {
        const dx = origin.x + fx * fwd + rx * side
        const dz = origin.z + fz * fwd + rz * side
        if (!isDryClear(map, dx, dz)) { ok = false; break }
        // Keep ducks away from tree trunks / walls so they read cleanly.
        if (map.boxes.some((b) => dx > b.min.x - 1.2 && dx < b.max.x + 1.2 && dz > b.min.z - 1.2 && dz < b.max.z + 1.2)) { ok = false; break }
        const dy = map.heightAt(dx, dz)
        if (Math.abs(dy - origin.y) > 3.5) { ok = false; break }
        if (!lineClear(map, origin, { x: dx, y: dy + 0.85, z: dz }, PLAYER.eye)) { ok = false; break }
        positions.push({ x: dx, y: dy, z: dz })
      }
      if (ok && positions.length === 3) {
        return { origin: { ...origin }, yaw, positions: positions as [Vec3, Vec3, Vec3] }
      }
    }
    return null
  }

  const atGun = tryOrigin(preferOrigin)
  if (atGun) return atGun

  // Try clear spawns near the gun pickup.
  const sorted = [...map.spawns].sort((a, b) => flatDist(a.pos, preferOrigin) - flatDist(b.pos, preferOrigin))
  for (const s of sorted) {
    if (!isDryClear(map, s.pos.x, s.pos.z)) continue
    const got = tryOrigin({ x: s.pos.x, y: map.heightAt(s.pos.x, s.pos.z), z: s.pos.z })
    if (got) return got
  }

  // Fallback directly ahead of preferOrigin.
  const p = preferOrigin
  return {
    origin: { ...p },
    yaw: 0,
    positions: [
      { x: p.x - 3, y: map.heightAt(p.x - 3, p.z - 10), z: p.z - 10 },
      { x: p.x, y: map.heightAt(p.x, p.z - 11), z: p.z - 11 },
      { x: p.x + 3, y: map.heightAt(p.x + 3, p.z - 10), z: p.z - 10 },
    ],
  }
}

function findBuggyAndGate(map: MapDef, near: Vec3): IntroSpots['buggy'] {
  const candidates = map.vehicleSpawns.map((v, spawnIndex) => ({ ...v, spawnIndex }))
  let best: { score: number; buggy: IntroSpots['buggy'] } | null = null

  for (const v of candidates) {
    const lane = findOpenLane(map, v.pos, 22, BUGGY.width + 2.8, v.yaw)
    const gateWidth = 7.4
    const rx = Math.cos(lane.yaw), rz = -Math.sin(lane.yaw)
    const gaX = lane.end.x + rx * (gateWidth * 0.5), gaZ = lane.end.z + rz * (gateWidth * 0.5)
    const gbX = lane.end.x - rx * (gateWidth * 0.5), gbZ = lane.end.z - rz * (gateWidth * 0.5)
    const gateA = { x: gaX, y: Math.max(map.heightAt(gaX, gaZ), map.waterY), z: gaZ }
    const gateB = { x: gbX, y: Math.max(map.heightAt(gbX, gbZ), map.waterY), z: gbZ }
    const approach = drySpotNear(map, v.pos, 3.8, 6.8, lane.yaw + Math.PI)
    const score = flatDist(v.pos, near) * 0.4 + (lane.clear ? 0 : 1000)
    if (!best || score < best.score) {
      best = {
        score,
        buggy: {
          spawnIndex: v.spawnIndex,
          pos: { ...v.pos },
          yaw: lane.yaw,
          approach,
          approachYaw: yawTo(approach, lane.end),
          gateCenter: lane.end,
          gateYaw: lane.yaw,
          gateA,
          gateB,
          gateWidth,
        },
      }
    }
  }

  if (best) return best.buggy

  const fallbackPos = drySpotNear(map, near, 0, 12)
  const lane = findOpenLane(map, fallbackPos, 18, 4)
  const rx = Math.cos(lane.yaw), rz = -Math.sin(lane.yaw)
  return {
    spawnIndex: 0,
    pos: fallbackPos,
    yaw: lane.yaw,
    approach: fallbackPos,
    approachYaw: lane.yaw,
    gateCenter: lane.end,
    gateYaw: lane.yaw,
    gateA: { x: lane.end.x + rx * 3.5, y: lane.end.y, z: lane.end.z + rz * 3.5 },
    gateB: { x: lane.end.x - rx * 3.5, y: lane.end.y, z: lane.end.z - rz * 3.5 },
    gateWidth: 7,
  }
}

/** Finds every intro task location purely from the map's own data (no hardcoded coordinates). */
export function findIntroSpots(map: MapDef): IntroSpots {
  const roof = findRoof(map)

  // Pick a dry spawn closest to the roof approach, with a clear flag lane ahead.
  const drySpawns = map.spawns.filter((s) => isDryClear(map, s.pos.x, s.pos.z))
  const sortedSpawns = (drySpawns.length ? drySpawns : map.spawns)
    .sort((a, b) => flatDist(a.pos, roof.approach) - flatDist(b.pos, roof.approach))
  const baseSpawn = sortedSpawns[0]
  const spawnY = Math.max(baseSpawn.pos.y, map.heightAt(baseSpawn.pos.x, baseSpawn.pos.z))
  const spawnPos = { x: baseSpawn.pos.x, y: spawnY, z: baseSpawn.pos.z }
  const flagLane = findOpenLane(map, spawnPos, 14, 1.8, baseSpawn.yaw)
  const flag = flagLane.end

  const slideLane = findOpenLane(map, flag, 10, 2.4, flagLane.yaw)
  const slideBar = {
    pos: {
      x: (flag.x + slideLane.end.x) * 0.5,
      y: map.heightAt((flag.x + slideLane.end.x) * 0.5, (flag.z + slideLane.end.z) * 0.5),
      z: (flag.z + slideLane.end.z) * 0.5,
    },
    yaw: slideLane.yaw,
  }

  const zipline = findZipline(map, roof)
  const gunPickup = findGunPickup(map, {
    x: zipline.end.x,
    y: floorUnder(map, zipline.end.x, zipline.end.y + 0.5, zipline.end.z),
    z: zipline.end.z,
  })
  const ducks = findDuckRange(map, gunPickup.pos)
  const abilityOrigin = { pos: { ...ducks.origin }, yaw: ducks.yaw }
  const buggy = findBuggyAndGate(map, ducks.origin)

  return {
    spawn: { pos: spawnPos, yaw: flagLane.yaw },
    flag,
    slideStart: { pos: flag, yaw: slideLane.yaw },
    slideBar,
    roof,
    zipline,
    gunPickup,
    ducks,
    abilityOrigin,
    buggy,
  }
}

/** Adds the synthetic practice zipline only when the map itself has none yet. */
export function buildIntroMap(base: MapDef, spots: IntroSpots): MapDef {
  if (!spots.zipline.synthetic) return base
  return { ...base, ziplines: [{ a: spots.zipline.a, b: spots.zipline.b }] }
}

/** Real bound key / gamepad button / touch label for an intro action. */
export function controlLabel(action: ActionId | 'move' | 'look' | 'fire', device: InputDevice, keys: Keys): string {
  if (device === 'pad') {
    const padMap: Partial<Record<ActionId | 'move' | 'look' | 'fire', string>> = {
      move: 'L-stick', look: 'R-stick', jump: 'A', slide: 'B', use: 'X',
      hook: 'LB', ability: 'RB', aim: 'LT', fire: 'RT', reload: 'X',
    }
    return padMap[action] ?? action.toUpperCase()
  }
  if (device === 'touch') {
    const touchMap: Partial<Record<ActionId | 'move' | 'look' | 'fire', string>> = {
      move: 'Move', look: 'Drag', jump: 'Jump', slide: 'Slide', use: 'Use',
      hook: 'Hook', ability: 'Skill', aim: 'Scope', fire: 'Fire', reload: 'Reload',
    }
    return touchMap[action] ?? action
  }
  if (action === 'move') {
    return `${keyLabel(boundKey(keys, 'forward'))}${keyLabel(boundKey(keys, 'left'))}${keyLabel(boundKey(keys, 'back'))}${keyLabel(boundKey(keys, 'right'))}`
  }
  if (action === 'look') return 'Mouse'
  if (action === 'fire') return 'LMB'
  if (action === 'aim') return keys.aim ? keyLabel(boundKey(keys, 'aim')) : 'RMB'
  return keyLabel(boundKey(keys, action))
}

/** Closest point distance from sphere `center` to segment `a -> b`. */
function segmentPointDist(a: Vec3, b: Vec3, center: Vec3): number {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z
  const lenSq = abx * abx + aby * aby + abz * abz
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((center.x - a.x) * abx + (center.y - a.y) * aby + (center.z - a.z) * abz) / lenSq)) : 0
  return Math.hypot(a.x + abx * t - center.x, a.y + aby * t - center.y, a.z + abz * t - center.z)
}

interface DuckTarget { id: number; pos: Vec3; alive: boolean }

/**
 * Solo match session on Harbour Isle with ZERO shooting enemies,
 * real simulation physics, real ziplines, real pickups, real buggies,
 * and 3 standing toy ducks for the target step.
 */
export class IntroSession implements Session {
  readonly selfId: number
  readonly code = null
  readonly host = true
  readonly mapPick = 'island' as const
  readonly map: MapDef
  readonly spots: IntroSpots
  private world: World
  private seq = 0
  private listeners: ((events: GameEvent[]) => void)[] = []
  private closed = false
  private sim = SIM
  private stepIdx = 0
  private ducks: DuckTarget[] = []
  private showFlags: { pos: Vec3; carrier: number | null; home: boolean }[] | null = null
  private missionGoal: { pos: Vec3; radius: number } | null = null
  private missionDone = 0
  /** Wait for a single-tick teleport request. */
  private pendingMove: { pos: Vec3; yaw: number; pitch?: number } | null = null
  private resetAbility = false

  constructor(o: { name: string; baseMap: MapDef; cls?: ClassId; seed?: number }) {
    this.spots = findIntroSpots(o.baseMap)
    this.map = buildIntroMap(o.baseMap, this.spots)
    const seed = o.seed ?? 42
    this.world = this.sim.createWorld({ mode: 'ffa', seed, map: this.map, build: false, skill: 'easy' })
    this.world.chaosAt = this.world.tick + 999_999
    this.world.phaseEnds = this.world.tick + 3600 * TICK_RATE
    this.selfId = this.sim.addPlayer(this.world, { name: o.name, bot: false, cls: o.cls ?? 'trooper' })
    // Start right at the curated dry intro spawn.
    const me = this.me()
    if (me) {
      me.pos = { ...this.spots.spawn.pos }
      me.yaw = this.spots.spawn.yaw
      me.pitch = 0
      me.vel = { x: 0, y: 0, z: 0 }
      me.grounded = true
    }
    this.ducks = this.spots.ducks.positions.map((pos, i) => ({ id: 9001 + i, pos: { ...pos }, alive: false }))
    this.setMission(0, this.spots.flag, 3.5, 0)
    this.showFlags = [{ pos: { ...this.spots.flag }, carrier: null, home: true }]
  }

  private me(): Player | undefined {
    return this.world.players.find((p) => p.id === this.selfId)
  }

  get rules(): Rules { return { build: false, skill: 'easy', players: 1, length: 'normal' } }
  get ducksLeft(): number { return this.ducks.filter((d) => d.alive).length }

  setMission(idx: number, goal: Vec3 | null, radius: number, done: number) {
    this.stepIdx = idx
    this.missionGoal = goal ? { pos: { ...goal }, radius } : null
    this.missionDone = Math.max(0, Math.min(1, done))
  }

  setShowFlags(flags: { pos: Vec3; carrier: number | null; home: boolean }[] | null) {
    this.showFlags = flags
  }

  placePlayer(pos: Vec3, yaw: number, pitch = 0) {
    this.pendingMove = { pos: { ...pos }, yaw, pitch }
  }

  resetGunSlot() {
    const me = this.me()
    if (!me) return
    // Ensure trooper has 2 base guns so walking over the pickup cleanly fills slot 3.
    const baseGuns: WeaponId[] = ['rifle', 'pistol']
    me.ammo = Object.fromEntries(baseGuns.map((g) => [g, WEAPONS[g].mag]))
    me.guns = [...baseGuns]
    me.weapon = baseGuns[0]
    me.reloading = false
    me.reload = 0
    // Re-enable the target gun pickup on the map.
    const pk = this.world.pickups.find((p) => p.id === this.spots.gunPickup.id)
    if (pk) pk.available = true
  }

  spawnDucks() {
    this.ducks = this.spots.ducks.positions.map((pos, i) => ({ id: 9001 + i, pos: { ...pos }, alive: true }))
  }

  clearDucks() {
    for (const d of this.ducks) d.alive = false
  }

  readyAbility() {
    this.resetAbility = true
  }

  prepareBuggy() {
    const v = this.world.vehicles[this.spots.buggy.spawnIndex] ?? this.world.vehicles[0]
    if (!v) return
    v.pos = { ...this.spots.buggy.pos }
    v.yaw = this.spots.buggy.yaw
    v.vel = { x: 0, y: 0, z: 0 }
    v.hp = BUGGY.hp
    v.alive = true
    v.seats = [null, null]
    const me = this.me()
    if (me && me.vehicle !== null) {
      me.vehicle = null
      me.seat = 0
    }
  }

  activeBuggyPos(): Vec3 | null {
    const v = this.world.vehicles[this.spots.buggy.spawnIndex] ?? this.world.vehicles[0]
    return v && v.alive ? v.pos : null
  }

  sendInput(input: Omit<Input, 'seq' | 'viewTick'>) {
    if (this.closed) return
    const me = this.me()
    if (me && this.pendingMove) {
      me.pos = { ...this.pendingMove.pos }
      me.vel = { x: 0, y: 0, z: 0 }
      me.yaw = this.pendingMove.yaw
      me.pitch = this.pendingMove.pitch ?? 0
      me.grounded = true
      me.sliding = false
      me.hook = null
      me.zip = null
      me.vehicle = null
      me.seat = 0
      me.hp = PLAYER.hp
      me.alive = true
      this.pendingMove = null
    }
    if (me && this.resetAbility) {
      me.abilityWait = 0
      this.resetAbility = false
    }

    // Practice rounds are free.
    if (me) me.spare = {}
    // Never let the player run out of ammo during the ducks task or run out of HP / time.
    if (me && this.stepIdx === 5 && (me.ammo[me.weapon] ?? 0) === 0 && !me.reloading) {
      me.ammo[me.weapon] = WEAPONS[me.weapon].mag
    }
    this.world.chaosAt = this.world.tick + 999_999
    this.world.phaseEnds = this.world.tick + 3600 * TICK_RATE

    const inputs = new Map<number, Input>([[this.selfId, { ...input, seq: ++this.seq, viewTick: this.world.tick }]])
    const events = advance(this.sim, this.world, inputs, 'island')

    // Keep player healthy so falls/drowning never interrupt the lesson.
    const afterMe = this.me()
    if (afterMe) {
      if (!afterMe.alive || afterMe.pos.y < this.map.waterY - 0.8) {
        afterMe.alive = true
        afterMe.hp = PLAYER.hp
        const safe = this.missionGoal?.pos ?? this.spots.spawn.pos
        afterMe.pos = { x: safe.x, y: Math.max(safe.y, this.map.heightAt(safe.x, safe.z)), z: safe.z }
        afterMe.vel = { x: 0, y: 0, z: 0 }
        afterMe.hook = null
        afterMe.zip = null
      } else if (afterMe.hp < 50) {
        afterMe.hp = PLAYER.hp
      }
    }

    // Detect shots against our standing toy ducks.
    if (this.ducks.some((d) => d.alive)) {
      const extra: GameEvent[] = []
      for (const e of events) {
        if (e.t !== 'shot' || e.by !== this.selfId) continue
        for (const to of e.to) {
          for (const d of this.ducks) {
            if (!d.alive) continue
        const center = { x: d.pos.x, y: d.pos.y + 0.85, z: d.pos.z }
        if (segmentPointDist(e.from, to, center) <= 1.1) {
              d.alive = false
              extra.push({ t: 'hit', by: this.selfId, to: d.id, dmg: 100, head: true, pos: center })
              extra.push({ t: 'gone', kind: 'bomb', pos: center })
            }
          }
        }
      }
      if (extra.length) events.push(...extra)
    }

    if (events.length) for (const cb of this.listeners) cb(events)
  }

  view(): Snapshot {
    const out = structuredClone(snapshot(this.world))
    const step = INTRO_STEPS[this.stepIdx]
    out.objective = {
      ...(this.showFlags ? { flags: structuredClone(this.showFlags) } : {}),
      mission: {
        stage: this.stepIdx + 1,
        stages: INTRO_STEPS.length,
        text: step?.prompt ?? 'You are ready',
        goal: this.missionGoal ? { pos: { ...this.missionGoal.pos }, radius: this.missionGoal.radius } : null,
        done: this.missionDone,
        lives: 1,
        boss: null,
      },
    }
    // Render standing toy ducks as stationary rubber duck models (`duck_shell`).
    for (const d of this.ducks) {
      if (!d.alive) continue
      out.projectiles.push({
        id: d.id,
        kind: 'duck',
        owner: 0,
        pos: { x: d.pos.x, y: d.pos.y + 0.85, z: d.pos.z },
        vel: { x: 0, y: 0, z: 0.01 },
      })
    }
    return out
  }

  onEvents(cb: (events: GameEvent[]) => void) { this.listeners.push(cb) }
  onClose() {}
  setMode(_mode: ModeId) {}
  setMap() {}
  setRules(_rules: Partial<Rules>) {}
  setClass(cls: ClassId) {
    const me = this.me()
    if (me) me.cls = cls
  }
  ping() { return 0 }
  close() { this.closed = true }
}

export interface IntroUiOptions {
  root: HTMLElement
  session: IntroSession
  touch: boolean
  getKeys(): Keys
  getDevice(): InputDevice
  project?(pos: Vec3): { x: number; y: number; behind: boolean } | null
  setAimCamera?(yaw: number, pitch: number): void
  onExit(state: 'done' | 'skipped' | 'left', next?: 'play' | 'friends'): void
}

interface SubCheck { label: string; done: boolean }

export interface IntroController {
  readonly el: HTMLElement
  readonly stepId: IntroStepId | 'done'
  readonly stepIndex: number
  readonly finished: boolean
  events(ev: GameEvent[], selfId: number): void
  update(view: Snapshot, cam: CameraState, dt: number): void
  skipStep(): void
  skipAll(): void
  dispose(): void
}

function keyChip(label: string, cls = ''): HTMLElement {
  return h('kbd', { class: `intro-key${cls ? ' ' + cls : ''}` }, label)
}

function tickIcon(): HTMLElement {
  const el = h('span', { class: 'intro-tick', 'aria-hidden': 'true' })
  el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.8 4.8L19 7.5"/></svg>'
  return el
}

export function createIntroController(o: IntroUiOptions): IntroController {
  const { session, touch } = o
  const spots = session.spots

  let idx = 0
  let finished = false
  let happyLeft = 0
  let stuckSec = 0
  let initialized = false

  // Per-step real progress flags.
  let startYaw: number | null = null
  let startPitch: number | null = null
  let looked = false
  let didJump = false
  let didSlide = false
  let hookHeldTicks = 0
  let didHoldSwing = false
  let hookTaps = 0
  let hookCount = 0
  let hookWasOn = false
  let onRoof = false
  let rodeZipSec = 0
  let pickedGun = false
  let aimedGun = false
  let hitDucks = 0
  let usedAbility = false
  let enteredBuggy = false
  let droveGate = false
  let prevZip = false
  let lastKeyLabelSig = ''
  let lastPulseTargets = ''
  let lastSubSig = ''

  // DOM: compact task card top-center, always-visible skip controls, world marker, touch pulse layer, finish card.
  const stepNum = h('span', { class: 'intro-num' })
  const dots = INTRO_STEPS.map((_, i) => h('i', { class: 'intro-dot', 'data-i': String(i) }))
  const promptEl = h('p', { class: 'intro-prompt' })
  const hintEl = h('p', { class: 'intro-hint' })
  hintEl.hidden = true
  const keysEl = h('div', { class: 'intro-keys' })
  const subsEl = h('div', { class: 'intro-subs' })
  const happyEl = h('div', { class: 'intro-happy' }, tickIcon(), h('span', {}, 'Nice!'))
  happyEl.hidden = true

  const skipStepBtn = h('button', {
    type: 'button',
    class: 'btn intro-skip-step',
    onclick: (e: Event) => { e.stopPropagation(); skipStep() },
  }, 'Skip step')
  const skipAllBtn = h('button', {
    type: 'button',
    class: 'btn quiet intro-skip-all',
    onclick: (e: Event) => { e.stopPropagation(); skipAll() },
  }, 'Skip intro')

  const card = h('div', { class: 'intro-card', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'intro-head' },
      stepNum,
      h('div', { class: 'intro-dots', 'aria-hidden': 'true' }, ...dots),
      h('div', { class: 'intro-actions' }, skipStepBtn, skipAllBtn)),
    h('div', { class: 'intro-body' },
      h('div', { class: 'intro-copy' }, promptEl, hintEl),
      keysEl),
    subsEl,
    happyEl)

  // World-space target marker (clamps to screen edge when offscreen or behind).
  const markerLabel = h('span', { class: 'intro-marker-lbl' })
  const markerDist = h('b', { class: 'intro-marker-dist' })
  const markerArrow = h('i', { class: 'intro-marker-arrow', 'aria-hidden': 'true' })
  const marker = h('div', { class: 'intro-marker' }, markerArrow, h('div', { class: 'intro-marker-pill' }, markerLabel, markerDist))
  marker.hidden = true

  // Secondary duck markers so all 3 standing ducks stand out immediately.
  const duckMarkers = [0, 1, 2].map(() => {
    const m = h('div', { class: 'intro-duck-mark' }, h('span', {}, 'DUCK'), h('i', { class: 'intro-duck-ring' }))
    m.hidden = true
    return m
  })

  // Pulsing ring overlay placed over real touch buttons (pointer-events: none so taps go right through).
  const pulseLayer = h('div', { class: 'intro-pulses', 'aria-hidden': 'true' })

  // Finish card ("You are ready": Play now or Play with friends).
  // Deliberately avoids `.sheet` class so ui.css `#ui:has(.sheet) .hud` does not hide the live HUD while intro runs.
  const readyCard = h('section', { class: 'intro-ready-sheet' },
    h('div', { class: 'slab intro-ready' },
      h('div', { class: 'intro-ready-badge' }, tickIcon(), h('span', {}, 'Practice complete')),
      h('h2', {}, 'You are ready'),
      h('p', {}, 'Now go ruin a friend’s day with a rubber duck.'),
      h('div', { class: 'intro-ready-actions' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => o.onExit('done', 'play') }, 'Play now'),
        h('button', { type: 'button', class: 'btn second', onclick: () => o.onExit('done', 'friends') }, 'Play with friends'))))
  readyCard.hidden = true

  const el = h('div', { class: 'intro-layer' }, marker, ...duckMarkers, pulseLayer, card, readyCard)
  add(o.root, el)

  function enterStep(nextIdx: number) {
    idx = nextIdx
    stuckSec = 0
    happyLeft = 0
    happyEl.hidden = true
    hintEl.hidden = true
    skipStepBtn.classList.remove('is-urgent')
    lastKeyLabelSig = ''
    lastSubSig = ''

    startYaw = null
    startPitch = null
    looked = false
    didJump = false
    didSlide = false
    hookHeldTicks = 0
    didHoldSwing = false
    hookTaps = 0
    hookCount = 0
    hookWasOn = false
    onRoof = false
    rodeZipSec = 0
    pickedGun = false
    aimedGun = false
    hitDucks = 0
    usedAbility = false
    enteredBuggy = false
    droveGate = false
    prevZip = false

    session.clearDucks()
    session.setShowFlags(null)

    if (idx >= INTRO_STEPS.length) {
      finished = true
      card.hidden = true
      marker.hidden = true
      duckMarkers.forEach((m) => { m.hidden = true })
      pulseLayer.replaceChildren()
      readyCard.hidden = false
      if (document.pointerLockElement) document.exitPointerLock()
      return
    }

    const def = INTRO_STEPS[idx]
    text(stepNum, `${idx + 1}/${INTRO_STEPS.length}`)
    dots.forEach((d, i) => {
      d.classList.toggle('is-done', i < idx)
      d.classList.toggle('is-now', i === idx)
    })
    text(promptEl, def.prompt)
    text(hintEl, def.hint)

    if (def.id === 'run') {
      session.setMission(idx, spots.flag, 3.5, 0)
      session.setShowFlags([{ pos: spots.flag, carrier: null, home: true }])
    } else if (def.id === 'jump_slide') {
      session.setMission(idx, spots.slideBar.pos, 3, 0)
    } else if (def.id === 'grapple') {
      session.setMission(idx, spots.roof.center, 4, 0)
      session.placePlayer(spots.roof.approach, spots.roof.approachYaw, 0.24)
      o.setAimCamera?.(spots.roof.approachYaw, 0.24)
    } else if (def.id === 'zipline') {
      session.setMission(idx, spots.zipline.start, 3.2, 0)
      session.placePlayer(spots.zipline.approach, spots.zipline.approachYaw, 0.14)
      o.setAimCamera?.(spots.zipline.approachYaw, 0.14)
    } else if (def.id === 'pickup_aim') {
      session.resetGunSlot()
      session.setMission(idx, spots.gunPickup.pos, 2.2, 0)
      session.placePlayer(spots.gunPickup.approach, spots.gunPickup.approachYaw, -0.04)
      o.setAimCamera?.(spots.gunPickup.approachYaw, -0.04)
    } else if (def.id === 'ducks') {
      session.spawnDucks()
      session.setMission(idx, spots.ducks.positions[1], 3, 0)
      session.placePlayer(spots.ducks.origin, spots.ducks.yaw, -0.02)
      o.setAimCamera?.(spots.ducks.yaw, -0.02)
    } else if (def.id === 'ability') {
      session.readyAbility()
      session.setMission(idx, null, 0, 0)
    } else if (def.id === 'buggy') {
      session.prepareBuggy()
      session.setMission(idx, spots.buggy.gateCenter, 4.5, 0)
      session.setShowFlags([
        { pos: spots.buggy.gateA, carrier: null, home: true },
        { pos: spots.buggy.gateB, carrier: null, home: true },
      ])
      session.placePlayer(spots.buggy.approach, spots.buggy.approachYaw, -0.06)
      o.setAimCamera?.(spots.buggy.approachYaw, -0.06)
    }
  }

  function completeCurrent() {
    if (happyLeft > 0 || finished) return
    happyLeft = HAPPY_MS / 1000
    happyEl.hidden = false
    card.classList.add('is-happy')
  }

  function skipStep() {
    if (finished) return
    enterStep(idx + 1)
  }

  function skipAll() {
    o.onExit('skipped')
  }

  function currentSubs(): SubCheck[] {
    const id = INTRO_STEPS[idx]?.id
    if (id === 'run') return [{ label: 'Look', done: looked }, { label: 'Flag', done: false }]
    if (id === 'jump_slide') return [{ label: 'Jump', done: didJump }, { label: 'Slide', done: didSlide }]
    if (id === 'grapple') return [{ label: 'Hold swing', done: didHoldSwing || onRoof }, { label: 'Tap / roof', done: hookTaps > 0 || hookCount >= 2 || onRoof }]
    if (id === 'zipline') return [{ label: 'Catch cable', done: rodeZipSec > 0 }]
    if (id === 'pickup_aim') return [{ label: 'Pick up gun', done: pickedGun }, { label: 'Aim sight', done: aimedGun }]
    if (id === 'ducks') return [{ label: `Ducks ${Math.min(3, hitDucks)}/3`, done: hitDucks >= 3 }]
    if (id === 'ability') return [{ label: 'Use ability', done: usedAbility }]
    if (id === 'buggy') return [{ label: 'Enter buggy', done: enteredBuggy }, { label: 'Drive gate', done: droveGate }]
    return []
  }

  function renderKeys(device: InputDevice, keys: Keys) {
    const id = INTRO_STEPS[idx]?.id
    if (!id) return
    const sig = `${id}|${device}|${JSON.stringify(keys)}|${pickedGun}|${enteredBuggy}`
    if (sig === lastKeyLabelSig) return
    lastKeyLabelSig = sig
    const k = (a: ActionId | 'move' | 'look' | 'fire') => controlLabel(a, device, keys)
    const nodes: HTMLElement[] = []
    if (id === 'run') {
      nodes.push(keyChip(k('look')), keyChip(k('move')))
    } else if (id === 'jump_slide') {
      nodes.push(keyChip(k('jump')), keyChip(k('slide')))
    } else if (id === 'grapple') {
      nodes.push(keyChip(k('hook'), 'is-hot'))
    } else if (id === 'zipline') {
      nodes.push(keyChip(k('jump'), 'is-hot'))
    } else if (id === 'pickup_aim') {
      nodes.push(keyChip(pickedGun ? k('aim') : k('use'), 'is-hot'))
      if (!pickedGun) nodes.push(keyChip(k('aim')))
    } else if (id === 'ducks') {
      nodes.push(keyChip(k('fire'), 'is-hot'))
    } else if (id === 'ability') {
      nodes.push(keyChip(k('ability'), 'is-hot'))
    } else if (id === 'buggy') {
      nodes.push(keyChip(enteredBuggy ? k('move') : k('use'), 'is-hot'))
      if (!enteredBuggy) nodes.push(keyChip(k('move')))
    }
    keysEl.replaceChildren(...nodes)
  }

  function touchTargets(id: IntroStepId): string[] {
    if (id === 'run') return ['move']
    if (id === 'jump_slide') return [...(!didJump ? ['jump'] : []), ...(!didSlide ? ['slide'] : [])]
    if (id === 'grapple') return ['grapple']
    if (id === 'zipline') return ['jump']
    if (id === 'pickup_aim') return pickedGun ? ['aim'] : ['use', 'move']
    if (id === 'ducks') return ['fire']
    if (id === 'ability') return ['ability']
    if (id === 'buggy') return enteredBuggy ? ['move'] : ['use', 'move']
    return []
  }

  function updateTouchPulses(id: IntroStepId, device: InputDevice) {
    if (!touch || device === 'pad' || finished) {
      if (lastPulseTargets) { pulseLayer.replaceChildren(); lastPulseTargets = '' }
      return
    }
    const list = touchTargets(id)
    const sig = list.join(',')
    const nodes: HTMLElement[] = []
    for (const target of list) {
      if (target === 'move') {
        const ring = h('div', { class: 'intro-pulse intro-pulse-stick' }, h('span', {}, 'MOVE'))
        nodes.push(ring)
        continue
      }
      const btn = o.root.querySelector<HTMLElement>(`.touch button[data-b="${target}"]`)
      if (!btn || btn.hidden) continue
      const r = btn.getBoundingClientRect()
      if (r.width < 10) continue
      const ring = h('div', { class: 'intro-pulse' })
      ring.style.left = `${r.left - 7}px`
      ring.style.top = `${r.top - 7}px`
      ring.style.width = `${r.width + 14}px`
      ring.style.height = `${r.height + 14}px`
      nodes.push(ring)
    }
    if (sig !== lastPulseTargets || nodes.length !== pulseLayer.children.length) {
      lastPulseTargets = sig
      pulseLayer.replaceChildren(...nodes)
    } else {
      // Keep coordinates aligned if orientation/window changes.
      let ni = 0
      for (const target of list) {
        if (target === 'move') { ni++; continue }
        const btn = o.root.querySelector<HTMLElement>(`.touch button[data-b="${target}"]`)
        if (!btn || btn.hidden) continue
        const r = btn.getBoundingClientRect()
        const ring = pulseLayer.children[ni++] as HTMLElement | undefined
        if (!ring) continue
        ring.style.left = `${r.left - 7}px`
        ring.style.top = `${r.top - 7}px`
        ring.style.width = `${r.width + 14}px`
        ring.style.height = `${r.height + 14}px`
      }
    }
  }

  function placeWorldMarker(elMark: HTMLElement, target: Vec3, me: Player, cam: CameraState, label: string, showDist: boolean) {
    const W = innerWidth, H = innerHeight
    const cardBottom = card.hidden ? 0 : card.getBoundingClientRect().bottom
    const padX = 64, padTop = Math.max(touch ? 132 : 168, cardBottom + 44), padBottom = touch ? 104 : 84
    const dist = Math.round(Math.hypot(target.x - me.pos.x, target.y - me.pos.y, target.z - me.pos.z))
    const p = o.project?.(target)
    if (!p) { elMark.hidden = true; return }

    let x = p.x, y = p.y
    const off = p.behind || x < padX || x > W - padX || y < padTop || y > H - padBottom
    if (off) {
      const ang = bearing(me.pos, cam.yaw, target)
      const dx = Math.sin(ang), dy = -Math.cos(ang)
      const cx = W * 0.5, cy = H * 0.5
      const limX = cx - padX, limY = cy - Math.max(padTop, padBottom)
      const k = Math.min(limX / (Math.abs(dx) || 1e-4), limY / (Math.abs(dy) || 1e-4))
      x = Math.max(padX, Math.min(W - padX, cx + dx * k))
      y = Math.max(padTop, Math.min(H - padBottom, cy + dy * k))
      elMark.style.setProperty('--ang', `${ang}rad`)
    }
    elMark.hidden = false
    elMark.classList.toggle('is-off', off)
    elMark.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`
    if (elMark === marker) {
      text(markerLabel, label)
      text(markerDist, showDist ? `${dist} m` : '')
      markerDist.hidden = !showDist
    }
  }

  function events(ev: GameEvent[], selfId: number) {
    if (finished || happyLeft > 0) return
    const id = INTRO_STEPS[idx]?.id
    for (const e of ev) {
      if (e.t === 'jump' && e.by === selfId && id === 'jump_slide') didJump = true
      if (e.t === 'hook' && e.by === selfId && id === 'grapple') hookCount++
      if (e.t === 'zip' && e.by === selfId && id === 'zipline') rodeZipSec = Math.max(rodeZipSec, DT)
      if (e.t === 'pickup' && e.by === selfId && e.kind !== 'health' && id === 'pickup_aim') pickedGun = true
      if (e.t === 'hit' && e.by === selfId && e.to >= 9000 && id === 'ducks') hitDucks++
      if (e.t === 'ability' && e.by === selfId && id === 'ability') usedAbility = true
    }
  }

  function update(view: Snapshot, cam: CameraState, dt: number) {
    if (!initialized) {
      initialized = true
      enterStep(0)
    }
    if (finished) return

    const me = view.players.find((p) => p.id === session.selfId)
    if (!me) return

    if (happyLeft > 0) {
      happyLeft -= dt
      if (happyLeft <= 0) {
        card.classList.remove('is-happy')
        enterStep(idx + 1)
      }
      return
    }

    stuckSec += dt
    if (stuckSec >= STUCK_HINT_SECONDS) hintEl.hidden = false
    if (stuckSec >= STUCK_SKIP_SECONDS) skipStepBtn.classList.add('is-urgent')

    const def = INTRO_STEPS[idx]
    const device = o.getDevice()
    renderKeys(device, o.getKeys())
    updateTouchPulses(def.id, device)

    // Hide secondary duck markers except during step 6.
    if (def.id !== 'ducks') duckMarkers.forEach((m) => { m.hidden = true })

    // Step checks + world marker placement.
    if (def.id === 'run') {
      if (startYaw === null) { startYaw = cam.yaw; startPitch = cam.pitch }
      const dYaw = Math.abs(Math.atan2(Math.sin(cam.yaw - startYaw), Math.cos(cam.yaw - startYaw)))
      const dPitch = Math.abs(cam.pitch - (startPitch ?? 0))
      if (dYaw >= 0.22 || dPitch >= 0.14) looked = true
      const dist = flatDist(me.pos, spots.flag)
      placeWorldMarker(marker, { x: spots.flag.x, y: spots.flag.y + 2.4, z: spots.flag.z }, me, cam, 'FLAG', true)
      if (looked && dist <= 3.8) completeCurrent()
      else if (dist <= 3.8 && !looked) text(hintEl, 'Turn the camera a bit to finish!')
    } else if (def.id === 'jump_slide') {
      if (!me.grounded && me.vel.y > 4) didJump = true
      if (me.sliding) didSlide = true
      placeWorldMarker(marker, { x: spots.slideBar.pos.x, y: spots.slideBar.pos.y + 1.5, z: spots.slideBar.pos.z }, me, cam, 'SLIDE', false)
      if (didJump && didSlide) completeCurrent()
    } else if (def.id === 'grapple') {
      const hooking = me.hook !== null
      if (hooking) {
        hookHeldTicks++
        if (hookHeldTicks >= 8) didHoldSwing = true
      }
      if (hookWasOn && !hooking) {
        if (hookHeldTicks < 9) hookTaps++
        hookHeldTicks = 0
      }
      hookWasOn = hooking
      const b = spots.roof.box
      if (me.pos.y >= spots.roof.topY - 0.6 && me.pos.x >= b.min.x - 1.5 && me.pos.x <= b.max.x + 1.5 && me.pos.z >= b.min.z - 1.5 && me.pos.z <= b.max.z + 1.5) {
        onRoof = true
      }
      placeWorldMarker(marker, { x: spots.roof.center.x, y: spots.roof.topY + 1.2, z: spots.roof.center.z }, me, cam, 'HOOK ROOF', true)
      if ((didHoldSwing && (hookTaps > 0 || hookCount >= 2)) || (onRoof && (hookCount >= 1 || didHoldSwing)) || hookCount >= 2) {
        completeCurrent()
      }
    } else if (def.id === 'zipline') {
      const onZip = me.zip !== null
      if (onZip) rodeZipSec += dt
      prevZip = prevZip || onZip
      placeWorldMarker(marker, { x: spots.zipline.start.x, y: spots.zipline.start.y + 0.6, z: spots.zipline.start.z }, me, cam, 'ZIPLINE', true)
      if (prevZip && rodeZipSec >= 0.45) completeCurrent()
    } else if (def.id === 'pickup_aim') {
      if (me.guns.length >= 3) pickedGun = true
      if (pickedGun && cam.aiming) aimedGun = true
      if (!pickedGun) {
        placeWorldMarker(marker, { x: spots.gunPickup.pos.x, y: spots.gunPickup.pos.y + 1.4, z: spots.gunPickup.pos.z }, me, cam, 'GUN', true)
      } else {
        marker.hidden = true
      }
      if (pickedGun && aimedGun) completeCurrent()
    } else if (def.id === 'ducks') {
      marker.hidden = true
      const aliveDucks = view.projectiles.filter((p) => p.kind === 'duck' && p.id >= 9000)
      hitDucks = Math.max(hitDucks, 3 - aliveDucks.length)
      duckMarkers.forEach((m, i) => {
        const d = view.projectiles.find((p) => p.id === 9001 + i)
        if (!d) { m.hidden = true; return }
        placeWorldMarker(m, { x: d.pos.x, y: d.pos.y + 0.5, z: d.pos.z }, me, cam, 'DUCK', false)
      })
      if (hitDucks >= 3) completeCurrent()
    } else if (def.id === 'ability') {
      marker.hidden = true
      if (me.abilityWait > 0.1) usedAbility = true
      if (usedAbility) completeCurrent()
    } else if (def.id === 'buggy') {
      if (me.vehicle !== null && me.seat === 0) enteredBuggy = true
      const bPos = session.activeBuggyPos()
      if (enteredBuggy && bPos) {
        if (flatDist(bPos, spots.buggy.gateCenter) <= spots.buggy.gateWidth * 0.65) droveGate = true
        placeWorldMarker(marker, { x: spots.buggy.gateCenter.x, y: spots.buggy.gateCenter.y + 2.4, z: spots.buggy.gateCenter.z }, me, cam, 'GATE', true)
      } else if (bPos) {
        placeWorldMarker(marker, { x: bPos.x, y: bPos.y + 2.2, z: bPos.z }, me, cam, 'BUGGY', true)
      }
      if (droveGate) completeCurrent()
    }

    const subs = currentSubs()
    const subSig = subs.map((s) => `${s.label}:${s.done ? 1 : 0}`).join('|')
    if (subSig !== lastSubSig) {
      lastSubSig = subSig
      subsEl.replaceChildren(...subs.map((s) => h('span', { class: `intro-sub${s.done ? ' is-done' : ''}` }, s.done ? tickIcon() : h('i', { class: 'intro-sub-dot' }), s.label)))
    }
  }

  return {
    el,
    get stepId() { return finished ? 'done' : INTRO_STEPS[idx]?.id ?? 'done' },
    get stepIndex() { return idx },
    get finished() { return finished },
    events,
    update,
    skipStep,
    skipAll,
    dispose() {
      el.remove()
    },
  }
}
