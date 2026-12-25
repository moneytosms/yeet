// The giant duck at the end of each mission. It walks about its own ground, turns slowly and always shows what comes next.
// Its key is on its back, so whoever swings round it on the hook gets there first.
import { DT } from './constants.ts'
import { addFoe, face, hideout, hopTo, lob, might, sail, settle, splash, strike, ticks, type LiveFoe } from './foes.ts'
import { floorUnder } from './movement.ts'
import { random } from './rng.ts'
import type { World } from './sim.ts'
import { rayWorld } from './space.ts'
import type { GameEvent, MapId, Player, Vec3, Warning } from './types.ts'

type Move = 'walk' | 'roar' | 'stomp' | 'tide' | 'flop' | 'magma' | 'quake' | 'charge' | 'climb' | 'taxi'
/** Something about to hurt. A ring grows from `start` on; a spot or a line is only a warning. */
interface Hazard extends Warning { start: number; end: number; speed: number; most: number; damage: number; up: number; hits: number[] }
export interface BossMind {
  home: Vec3
  /** How far from home it goes. */
  reach: number
  move: Move
  /** Part of the move, and the tick it began. */
  step: number
  since: number
  next: number
  phase: 1 | 2 | 3
  turn: number
  target: number
  hazards: Hazard[]
  /** Only its key can be hurt until it knocks itself out. */
  armoured: boolean
  /** A wall to climb: where it starts, and the roof. */
  roof: { foot: Vec3; top: Vec3 } | null
  up: boolean
}

export const makeBoss = (home: Vec3, tick: number): BossMind =>
  ({ home: { ...home }, reach: 13, move: 'roar', step: 0, since: tick, next: tick + 60, phase: 1, turn: 0, target: 0, hazards: [], armoured: false, roof: null, up: false })

const TRICKS: Record<MapId, Move[]> = {
  island: ['tide', 'flop', 'stomp'],
  volcano: ['magma', 'quake', 'magma', 'stomp'],
  canyon: ['charge', 'charge', 'stomp'],
  city: ['taxi', 'stomp', 'climb'],
}
export const BOSS_NAMES: Record<MapId, string> = { island: 'Admiral Quack', volcano: 'Old Scorchbeak', canyon: 'Sheriff Waddle', city: 'The Concierge' }
/** Seconds between moves, by phase. */
const REST = [2.6, 2, 1.5]
const SPEED = [2.6, 3.2, 4]

const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z)
const ahead = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) })

function warn(w: World, b: BossMind, kind: Warning['kind'], pos: Vec3, radius: number, seconds: number, yaw = 0) {
  b.hazards.push({ kind, pos: { ...pos }, radius, yaw, done: 0, start: w.tick, end: w.tick + ticks(seconds), speed: 0, most: radius, damage: 0, up: 0, hits: [] })
}
/** A ring over the ground: be in the air when it comes past. */
function ring(w: World, b: BossMind, at: Vec3, speed: number, most: number, damage: number, up: number) {
  b.hazards.push({ kind: 'wave', pos: { ...at }, radius: 2.5, yaw: 0, done: 0, start: w.tick, end: w.tick + ticks(most / speed), speed, most, damage, up, hits: [] })
}

function stepHazards(w: World, ev: GameEvent[], b: BossMind) {
  for (const h of b.hazards) {
    h.done = Math.min(1, (w.tick - h.start) / Math.max(1, h.end - h.start))
    if (h.kind !== 'wave') continue
    const before = h.radius
    h.radius = Math.min(h.most, h.radius + h.speed * DT)
    for (const p of w.players) {
      if (!p.alive || h.hits.includes(p.id)) continue
      const d = flat(p.pos, h.pos), floor = floorUnder(w.map, p.pos.x, p.pos.y, p.pos.z)
      if (d < before - 0.9 || d > h.radius + 0.3 || p.pos.y - floor > 0.45 || Math.abs(p.pos.y - h.pos.y) > 4) continue
      h.hits.push(p.id)
      strike(w, ev, p, h.damage, h.pos, h.up * 0.7, h.up)
    }
  }
  b.hazards = b.hazards.filter(h => w.tick < h.end)
}

/** Whom it looks at: the closest, but not always the same one. */
function victim(w: World, f: LiveFoe, b: BossMind): Player | null {
  const old = w.players.find(p => p.id === b.target && p.alive)
  if (old && (b.move !== 'walk' || w.tick % 60)) return old
  let best: Player | null = null, top = Infinity
  for (const p of w.players) if (p.alive) { const d = flat(p.pos, f.pos) * (0.6 + random(w) * 0.8); if (d < top) { top = d; best = p } }
  b.target = best?.id ?? 0
  return best
}

function begin(w: World, b: BossMind, move: Move) { b.move = move; b.step = 0; b.since = w.tick }
function rest(w: World, f: LiveFoe, b: BossMind) {
  begin(w, b, 'walk')
  f.act = 'walk'
  b.next = w.tick + ticks(REST[b.phase - 1] * might(w).wait)
}
/** Lies there with its key in reach. */
function dazed(w: World, f: LiveFoe, b: BossMind, seconds: number) { begin(w, b, 'walk'); f.act = 'stun'; f.until = w.tick + ticks(seconds); b.next = f.until + ticks(1) }

/** Somewhere near a player, on the floor. */
function aimAt(w: World, p: Player, off: number): Vec3 {
  const a = random(w) * 6.283, r = random(w) * off, x = p.pos.x + p.vel.x * 0.5 + Math.cos(a) * r, z = p.pos.z + p.vel.z * 0.5 + Math.sin(a) * r
  return { x, y: floorUnder(w.map, x, p.pos.y, z), z }
}
function within(b: BossMind, at: Vec3, reach: number): Vec3 {
  const d = flat(at, b.home), k = Math.min(1, reach / (d || 1))
  return { x: b.home.x + (at.x - b.home.x) * k, y: at.y, z: b.home.z + (at.z - b.home.z) * k }
}

/** Whether something this size fits here. It towers over poles and trunks. */
function fits(w: World, x: number, y: number, z: number): boolean {
  const r = 2.4
  return !w.map.boxes.some(({ min, max }) => max.x > x - r && min.x < x + r && max.z > z - r && min.z < z + r && max.y > y + 1.4 && min.y < y + 6 && (max.x - min.x > 1.4 || max.z - min.z > 1.4))
}
/** The nearest place with enough room. */
export function roomy(w: World, at: Vec3): Vec3 {
  for (let n = 0; n < 60; n++) {
    const r = n ? 2 + Math.floor(n / 10) * 2.2 : 0, a = n * 0.628, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, y = floorUnder(w.map, x, at.y + 1.5, z)
    if (Math.abs(y - at.y) < 2.5 && y > w.map.waterY + 0.1 && fits(w, x, y, z)) return { x, y, z }
  }
  return { ...at }
}

export function stepBoss(w: World, ev: GameEvent[], f: LiveFoe) {
  const b = f.boss!, age = w.tick - b.since, p = victim(w, f, b), m = might(w), late = b.phase - 1
  stepHazards(w, ev, b)
  const share = f.life / f.max, phase = share > 0.66 ? 1 : share > 0.33 ? 2 : 3
  if (phase > b.phase && !f.hop && b.move === 'walk' && !b.up) {
    // It has had enough: a roar, and friends.
    b.phase = phase as 2 | 3
    f.act = 'wind'
    begin(w, b, 'roar')
    ev.push({ t: 'foeact', kind: 'boss', pos: { ...f.pos } })
    const kinds = ['nipper', 'gunner', 'nipper', 'flyer', 'roller', 'nipper', 'gunner', 'nipper'] as const
    for (let n = 0; n < Math.round((2 + b.phase) * m.crowd); n++) addFoe(w, kinds[n % kinds.length], hideout(w, b.home, 18, 34))
    return
  }
  if (f.act === 'stun') { if (w.tick >= f.until) f.act = 'walk'; return }
  const go = ahead(f.yaw)
  switch (b.move) {
    case 'roar':
      f.act = 'wind'
      if (p) face(f, p.pos)
      if (age > ticks(1.4)) rest(w, f, b)
      return
    case 'walk': {
      if (!p) return
      face(f, p.pos)
      const to = within(b, p.pos, b.reach), d = flat(f.pos, to)
      if (flat(f.pos, p.pos) > 7 && d > 1) {
        // Straight on, or along whatever is in the way.
        const step = Math.min(d, SPEED[late] * DT), way = Math.atan2(to.x - f.pos.x, to.z - f.pos.z), stuck = !fits(w, f.pos.x, f.pos.y, f.pos.z)
        for (const off of [0, 0.8, -0.8, 1.5, -1.5]) {
          const x = f.pos.x + Math.sin(way + off) * step, z = f.pos.z + Math.cos(way + off) * step
          if (Math.abs(floorUnder(w.map, x, f.pos.y + 0.6, z) - f.pos.y) > 2 || !(stuck || fits(w, x, f.pos.y, z))) continue
          settle(w, f, x, z)
          break
        }
      }
      if (w.tick < b.next) return
      const list = TRICKS[w.map.id]
      let move = list[b.turn++ % list.length]
      if (move === 'stomp' && flat(f.pos, p.pos) > 14) move = list[0]
      if (move === 'climb' && !b.roof) move = 'taxi'
      return begin(w, b, move)
    }
    case 'stomp':
      f.act = 'wind'
      if (age === 0) warn(w, b, 'spot', f.pos, 12, 0.85)
      if (age < ticks(0.85)) return
      ev.push({ t: 'boom', pos: { ...f.pos } })
      ring(w, b, f.pos, 14, 15, 18, 9)
      return rest(w, f, b)
    case 'tide': case 'quake': {
      // Rears up, then sends rings out one after another.
      const wet = b.move === 'tide', rings = wet ? 1 + (late > 0 ? 1 : 0) : 2 + late, gap = ticks(wet ? 1.5 : 0.95), start = ticks(1.05)
      f.act = age % gap < start && age >= start && !wet ? 'hit' : 'wind'
      if (age < start || (age - start) % gap) return
      if (b.step++ >= rings) return rest(w, f, b)
      ev.push({ t: 'foeact', kind: 'boss', pos: { ...f.pos } }, { t: 'boom', pos: { x: f.pos.x + go.x * 3, y: f.pos.y, z: f.pos.z + go.z * 3 } })
      return ring(w, b, f.pos, wet ? 12 : 13, wet ? 42 : 32, wet ? 24 : 15, wet ? 13 : 8)
    }
    case 'flop': {
      if (f.hop) {
        sail(w, ev, f)
        if (f.hop) return
        ev.push({ t: 'boom', pos: { ...f.pos } }, { t: 'foeact', kind: 'boss', pos: { ...f.pos } })
        splash(w, ev, f.pos, 8.5, 48, 20)
        ring(w, b, f.pos, 14, 18, 14, 8)
        b.up = false
        return dazed(w, f, b, 3.4)
      }
      f.act = 'wind'
      if (p && age < ticks(0.5)) return face(f, p.pos, 3)
      if (b.step === 0 && p) {
        b.step = 1
        const to = within(b, aimAt(w, p, 1), b.reach + 5)
        f.aim = roomy(w, { ...to, y: floorUnder(w.map, to.x, b.home.y + 3, to.z) })
        warn(w, b, 'spot', f.aim, 8.5, 0.5 + 2.1)
      }
      if (age < ticks(1)) return
      f.act = 'hit'
      return hopTo(f, f.aim, 14)
    }
    case 'magma': {
      f.act = age < ticks(1) ? 'wind' : 'hit'
      if (p) face(f, p.pos)
      if (age < ticks(1) || (age - ticks(1)) % 6) return
      const alive = w.players.filter(q => q.alive)
      if (b.step++ >= 4 + late * 3 || !alive.length) return rest(w, f, b)
      const to = aimAt(w, alive[Math.floor(random(w) * alive.length)], 4)
      lob(w, 'magma', { x: f.pos.x + go.x * 3, y: f.pos.y + 7, z: f.pos.z + go.z * 3 }, to, 1.7)
      return warn(w, b, 'spot', to, 3.6, 1.7)
    }
    case 'charge': {
      if (b.step === 0) {
        f.act = 'wind'
        if (p && age < ticks(0.9)) return face(f, p.pos, 3.5)
        if (age === ticks(0.9)) warn(w, b, 'line', f.pos, 40, 0.75, f.yaw)
        if (age < ticks(1.5)) return
        b.step = 1; b.since = w.tick; f.hits = []
        ev.push({ t: 'foeact', kind: 'boss', pos: { ...f.pos } })
        return
      }
      f.act = 'hit'
      const step = (17 + late * 2) * DT, from = { x: f.pos.x, y: f.pos.y + 2.2, z: f.pos.z }, x = f.pos.x + go.x * step, z = f.pos.z + go.z * step
      const hit = rayWorld(w.map, from, { x: go.x, y: 0, z: go.z }, 3.6 + step) < 3.6 + step || w.map.heightAt(x + go.x * 2.5, z + go.z * 2.5) - f.pos.y > 2.6
      if (hit) {
        // Straight into the rock, as planned by somebody else.
        ev.push({ t: 'boom', pos: { x: f.pos.x + go.x * 3.4, y: f.pos.y + 2.5, z: f.pos.z + go.z * 3.4 } })
        return dazed(w, f, b, 5)
      }
      const drop = f.pos.y - floorUnder(w.map, x, f.pos.y + 0.6, z)
      if (drop > 2.5 || floorUnder(w.map, x, f.pos.y + 0.6, z) <= w.map.waterY || age > ticks(2.6)) { b.next = w.tick; return rest(w, f, b) }
      settle(w, f, x, z)
      for (const q of w.players) if (q.alive && !f.hits.includes(q.id) && flat(q.pos, f.pos) < 3.6 && Math.abs(q.pos.y - f.pos.y) < 4) { f.hits.push(q.id); strike(w, ev, q, 38, f.pos, 18, 12) }
      return
    }
    case 'climb': {
      const { foot, top } = b.roof!
      f.act = 'walk'
      if (b.step === 0) {
        const d = flat(f.pos, foot), k = Math.min(1, 7 * DT / (d || 1))
        face(f, d > 0.5 ? foot : top, 4)
        if (d > 0.3) return settle(w, f, f.pos.x + (foot.x - f.pos.x) * k, f.pos.z + (foot.z - f.pos.z) * k)
        b.step = 1
      }
      if (b.step === 1) {
        // Straight up the wall, key to the street.
        face(f, top, 6)
        f.pos.y += 5 * DT
        if (f.pos.y < top.y) return
        b.step = 2; b.up = true
        return hopTo(f, top, 1.5)
      }
      sail(w, ev, f)
      if (f.hop) return
      return begin(w, b, 'taxi')
    }
    case 'taxi': {
      const every = ticks(1.5), n = Math.floor(age / every), at = age % every
      if (at === 0 && n >= (b.up ? 3 + late : 1 + late)) {
        if (!b.up) return rest(w, f, b)
        // Down again, on somebody's head.
        return begin(w, b, 'flop')
      }
      if (p) face(f, p.pos, 2.5)
      f.act = at < ticks(0.9) ? 'wind' : 'hit'
      const hand = { x: f.pos.x + go.x * 1.5, y: f.pos.y + 9.4, z: f.pos.z + go.z * 1.5 }
      if (at === 0 && p) {
        // Held over its head for everyone to see.
        const to = aimAt(w, p, 2), T = 1.25
        lob(w, 'taxi', hand, to, T, ticks(0.9))
        warn(w, b, 'spot', to, 5, 0.9 + T)
      }
    }
  }
}

/** For bots: the ring about to reach a player, or the marked spot they stand in. */
export function peril(w: World, p: Player): { jump: boolean; from: Vec3 | null } {
  for (const h of w.objective.mission?.warn ?? []) {
    const d = flat(p.pos, h.pos)
    if (h.kind === 'wave') { if (d > h.radius && d - h.radius < 2.6 && Math.abs(p.pos.y - h.pos.y) < 4) return { jump: true, from: null } }
    else if (h.kind === 'spot' && d < h.radius + 1 && Math.abs(p.pos.y - h.pos.y) < 5) return { jump: false, from: h.pos }
    else if (h.kind === 'line') {
      const x = p.pos.x - h.pos.x, z = p.pos.z - h.pos.z, go = ahead(h.yaw), along = x * go.x + z * go.z, off = x * go.z - z * go.x
      if (along > 0 && along < h.radius && Math.abs(off) < 5) return { jump: false, from: { x: h.pos.x + go.x * along, y: p.pos.y, z: h.pos.z + go.z * along } }
    }
  }
  return { jump: false, from: null }
}
