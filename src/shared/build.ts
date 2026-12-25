// Building: walls, floors and ramps on a 3 m grid, for rooms that allow it. What stands is a list on the world and,
// as solids, a layer over its map (`w.map`), so walking, shots, hooks and buggies meet pieces without knowing about them.
// The client places its own pieces with the same `place`, before the server has heard of them.
import { BUGGY, BUILD, PLAYER, TICK_RATE } from './constants.ts'
import { floorBelow } from './gadgets.ts'
import { blocked, floorUnder, ZERO_MOVE, type MoveState } from './movement.ts'
import type { World } from './sim.ts'
import { baseMap, boxesNear, rayBox, withBoxes } from './space.ts'
import { Button, type Box, type GameEvent, type Input, type MapDef, type Piece, type PieceKind, type Player, type Snapshot, type Vec3, type Vehicle } from './types.ts'

const G = BUILD.grid
/** Thickness of walls and floors. A floor's top is what lies on the grid, level with the top of a wall. */
const THICK = 0.3
export const FLOOR = 0.2
const STEPS = 8
/** The steps start this far in, so that feet on them are where the drawn slope is. */
const LIP = 0.2
/** Two solids this close hold on to each other. */
const TOUCH = 0.12
/** Ticks between two pieces, and after a refusal. */
const WAIT = 5, REFUSED = 3
/** Ticks between two falling pieces of a collapse. */
const COLLAPSE = 2
const perCharge = () => BUILD.every * TICK_RATE
/** The last seconds of Infection, when hiding is over. */
const LAST_STAND = 30

export const rotDir = (rot: number) => ({ x: [0, -1, 0, 1][rot & 3], z: [-1, 0, 1, 0][rot & 3] })

/** The solids of a piece. */
export function pieceBoxes(p: Pick<Piece, 'kind' | 'pos' | 'rot'>): Box[] {
  const { x, y, z } = p.pos, h = G / 2
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box => ({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } })
  if (p.kind === 'floor') return [box(x - h, y, z - h, x + h, y + FLOOR, z + h)]
  if (p.kind === 'wall') return p.rot & 1 ? [box(x - THICK / 2, y, z - h, x + THICK / 2, y + G, z + h)] : [box(x - h, y, z - THICK / 2, x + h, y + G, z + THICK / 2)]
  const d = rotDir(p.rot)
  return Array.from({ length: STEPS }, (_, n) => {
    // From the front of this step to the back of the ramp.
    const a = n * G / STEPS + LIP - h, x0 = d.x ? d.x * a : -h, x1 = d.x ? d.x * h : h, z0 = d.z ? d.z * a : -h, z1 = d.z ? d.z * h : h
    return box(x + Math.min(x0, x1), y, z + Math.min(z0, z1), x + Math.max(x0, x1), y + (n + 1) * G / STEPS, z + Math.max(z0, z1))
  })
}
/** All of it in one box. */
function hull(p: Pick<Piece, 'kind' | 'pos' | 'rot'>): Box {
  const b = pieceBoxes(p)
  return p.kind === 'ramp' ? { min: b[0].min, max: b[STEPS - 1].max } : b[0]
}
/** Height of a piece above its bottom. */
export const pieceTop = (p: Pick<Piece, 'kind'>) => (p.kind === 'floor' ? FLOOR : G)
const overlap = (a: Box, b: Box, by: number) => a.min.x < b.max.x + by && a.max.x > b.min.x - by && a.min.y < b.max.y + by && a.max.y > b.min.y - by && a.min.z < b.max.z + by && a.max.z > b.min.z - by
/** Distance over the ground from a point to a box. */
const gap = (b: Box, x: number, z: number) => Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z))

/** Keeps the map with pieces on it for as long as the same ones stand. */
export class Layer {
  private base: MapDef | null = null
  private ids: number[] = []
  private map!: MapDef
  of(map: MapDef, pieces: Piece[]): MapDef {
    const base = baseMap(map), { ids } = this
    if (base === this.base && pieces.length === ids.length && pieces.every((p, n) => p.id === ids[n])) return this.map
    this.base = base
    this.ids = pieces.map(p => p.id)
    return this.map = withBoxes(base, pieces.flatMap(pieceBoxes))
  }
}

// ---- where a piece goes ----

/** What placing depends on. A world has it all; a client puts it together from a snapshot. `map` includes the pieces. */
export type Site = Pick<Snapshot, 'mode' | 'phase' | 'timeLeft' | 'players' | 'vehicles' | 'objective' | 'build' | 'pieces'> & { map: MapDef }
/** Where a piece would go, and why it may not. */
export interface Plan { kind: PieceKind; pos: Vec3; rot: Piece['rot']; why: string | null }

/** Whether this mode has building at this moment. */
export const buildingOpen = (q: Pick<Site, 'build' | 'mode' | 'timeLeft' | 'phase'>) =>
  q.build && q.phase === 'playing' && q.mode !== 'duckball' && !(q.mode === 'infection' && q.timeLeft < LAST_STAND)
/** The infected have no hands for it. */
export const canBuild = (q: Site, p: Pick<Player, 'alive' | 'vehicle' | 'weapon' | 'team'>) => buildingOpen(q) && p.alive && p.vehicle === null && !(q.mode === 'infection' && p.team === 1)
/** Pieces a player can place right now. */
export const carried = (p: { move?: MoveState }) => BUILD.hold - Math.ceil((p.move?.spent ?? 0) / perCharge())

export const kindOf = (buttons: number): PieceKind => buttons & Button.PieceA ? 'floor' : buttons & Button.PieceB ? 'ramp' : 'wall'
export const buttonsFor = (kind: PieceKind, turn = 0) =>
  Button.Build | (kind === 'floor' ? Button.PieceA : kind === 'ramp' ? Button.PieceB : 0) | (turn & 1 ? Button.TurnA : 0) | (turn & 2 ? Button.TurnB : 0)

const cell = (v: number) => (Math.floor(v / G) + 0.5) * G
const line = (v: number) => Math.round(v / G) * G

/** The spot a piece snaps to, from where a player stands and looks. */
function aim(q: Site, p: Pick<Player, 'pos'>, yaw: number, pitch: number, kind: PieceKind, turn: number): Omit<Plan, 'why'> {
  const { map } = q, { pos } = p, facing = (Math.round(yaw / (Math.PI / 2)) & 3) as Piece['rot'], f = rotDir(facing), up = pitch > 0.55
  const at = (x: number, y: number, z: number, rot: number) => ({ kind, rot: (rot & 3) as Piece['rot'], pos: { x: x + 0, y: Math.round(y * 100) / 100 + 0, z: z + 0 } })
  /** Height of the grid here: that of a piece next to it, else of the ground, closest to our own feet. */
  const level = (x: number, z: number, points: number[][], want: number) => {
    let y = Math.min(...points.map(([i, j]) => floorUnder(map, x + i, pos.y + 0.6, z + j)))
    if (y < pos.y - 1.5) y = pos.y
    if (want > pos.y + 1) y += G
    let best = y, off = Infinity
    for (const o of q.pieces) {
      if (Math.abs(o.pos.x - x) > G * 0.8 || Math.abs(o.pos.z - z) > G * 0.8) continue
      const low = o.kind === 'floor' ? o.pos.y + FLOOR : o.pos.y
      for (const l of [low - G, low, low + G]) if (Math.abs(l - want) < off && Math.abs(l - want) < 1.45) { off = Math.abs(l - want); best = l }
    }
    return best
  }
  const want = pos.y + (up ? G : 0)
  if (kind === 'wall') {
    const side = turn & 1, rot = (facing + side) & 1, r = rotDir(facing + 3)
    // The closest grid line that leaves room to stand; turned, the one beside us.
    const n = side ? r : f, ahead = side ? 1.3 : 2.1
    let x = pos.x + n.x * ahead, z = pos.z + n.z * ahead
    if (side) { x += f.x * 1.5; z += f.z * 1.5 }
    if (rot) { x = line(x); z = cell(z) } else { x = cell(x); z = line(z) }
    return at(x, level(x, z, rot ? [[0, -1.3], [0, 0], [0, 1.3]] : [[-1.3, 0], [0, 0], [1.3, 0]], want), z, rot)
  }
  const points = [-1.4, 0, 1.4].flatMap(i => [-1.4, 0, 1.4].map(j => [i, j])), x0 = cell(pos.x), z0 = cell(pos.z)
  if (kind === 'ramp') {
    // The next cell, unless we stand well back in our own and the ramp starts in front of our toes.
    const to = { x: x0 + f.x * G, z: z0 + f.z * G }
    return at(to.x, level(to.x, to.z, points, want), to.z, facing + turn)
  }
  // A floor goes to the first cell ahead without one: out over the edge. On open ground it is a roof.
  const flat = (x: number, z: number, y: number) => points.every(([i, j]) => floorUnder(map, x + i, y, z + j) > y - 0.35)
  if (!up) for (let n = 0; n < 3; n++) {
    const x = x0 + f.x * G * n, z = z0 + f.z * G * n, y = level(x, z, [[0, 0]], pos.y), top = Math.abs(y - pos.y) < 1.45 && y > pos.y - 0.7 ? y : pos.y
    if (!flat(x, z, top)) return at(x, top - FLOOR, z, 0)
  }
  const n = pitch > 1 ? 0 : 1, x = x0 + f.x * G * n, z = z0 + f.z * G * n
  return at(x, level(x, z, [[0, 0]], pos.y + G) - FLOOR, z, 0)
}

/** Does the ground or a building carry it? */
function rooted(base: MapDef, p: Pick<Piece, 'kind' | 'pos' | 'rot'>): boolean {
  const b = hull(p), xs = [b.min.x, (b.min.x + b.max.x) / 2, b.max.x], zs = [b.min.z, (b.min.z + b.max.z) / 2, b.max.z]
  if (xs.some(x => zs.some(z => base.heightAt(x, z) > b.min.y - 0.35))) return true
  return boxesNear(base, p.pos.x, p.pos.z).some(n => overlap(base.boxes[n], b, TOUCH))
}
const roots = new WeakMap<Piece, boolean>()
const isRooted = (base: MapDef, p: Piece) => { let r = roots.get(p); if (r === undefined) roots.set(p, r = rooted(base, p)); return r }
const joined = (a: Pick<Piece, 'kind' | 'pos' | 'rot'>, b: Pick<Piece, 'kind' | 'pos' | 'rot'>) => Math.abs(a.pos.x - b.pos.x) < G * 1.2 && Math.abs(a.pos.z - b.pos.z) < G * 1.2 && overlap(hull(a), hull(b), TOUCH)

/** Can someone still walk a few steps away from here in some direction? */
export function open(map: MapDef, pos: Vec3): boolean {
  const S = 0.75, R = 7, n = R * 2 + 1, seen = new Float64Array(n * n).fill(NaN), todo = [R * n + R]
  seen[todo[0]] = pos.y
  while (todo.length) {
    const c = todo.pop()!, i = c % n, j = (c - i) / n, y = seen[c]
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const e = (j + b) * n + i + a, x = pos.x + (i + a - R) * S, z = pos.z + (j + b - R) * S
      if (!Number.isNaN(seen[e])) continue
      // As high as a jump, as deep as it goes.
      const to = floorUnder(map, x, y + 0.9, z)
      if (to > y + 1.45 || blocked(map, x, Math.max(to, y) + 0.05, z)) continue
      if (Math.abs(i + a - R) === R || Math.abs(j + b - R) === R) return true
      seen[e] = to
      todo.push(e)
    }
  }
  return false
}

/** Why a piece may not stand somewhere, or null. */
function refuse(q: Site, p: Plan | Omit<Plan, 'why'>): string | null {
  const { map, objective: { flags, hill, ball } } = q, base = baseMap(map), b = hull(p), mid = { x: p.pos.x, y: (b.min.y + b.max.y) / 2, z: p.pos.z }
  if (Math.hypot(mid.x, mid.z) > map.radius || b.max.y > 300) return 'Edge of the map'
  if (b.max.y < map.waterY + 0.5) return 'Too deep'
  if (q.pieces.some(o => o.kind === p.kind && (p.kind !== 'wall' || (o.rot & 1) === (p.rot & 1)) && Math.abs(o.pos.x - p.pos.x) < 0.1 && Math.abs(o.pos.z - p.pos.z) < 0.1 && Math.abs(o.pos.y - p.pos.y) < 1)) return 'Already built'
  const near = (at: Vec3, r: number, tall = 4) => gap(b, at.x, at.z) < r && at.y > b.min.y - tall && at.y < b.max.y + 1
  for (const s of map.spawns) {
    const x = -Math.sin(s.yaw), z = -Math.cos(s.yaw)
    if (near(s.pos, 2) || [1.5, 3, 4.5].some(k => near({ x: s.pos.x + x * k, y: s.pos.y, z: s.pos.z + z * k }, 0.9))) return 'People arrive here'
  }
  if (flags && ([...map.flags, ...flags.map(f => f.pos)].some(f => near(f, 3)))) return 'Leave the flag open'
  if (hill && near(hill.pos, 2.5)) return 'Leave the hill open'
  if (ball?.goals.some(g => near(g.pos, g.width))) return 'Leave the goal open'
  if (map.pads.some(o => near(o.pos, o.radius + 1)) || map.vents.some(o => near(o.pos, o.radius + 0.5, o.top - o.pos.y))) return 'Something flies here'
  if (map.ziplines.some(l => near(l.a, 2.5) || near(l.b, 2.5))) return 'The zipline ends here'
  if (map.vehicleSpawns.some(o => near(o.pos, 2.5))) return 'Buggy parking'
  if (map.pickups.some(o => near(o.pos, 0.6, 1))) return 'Something lies here'
  const solid = pieceBoxes(p), r = PLAYER.radius
  const body = (at: Vec3, r: number, tall: number): Box => ({ min: { x: at.x - r, y: at.y + 0.02, z: at.z - r }, max: { x: at.x + r, y: at.y + tall, z: at.z + r } })
  if (q.players.some(o => o.alive && o.vehicle === null && solid.some(s => overlap(s, body(o.pos, r, PLAYER.height), 0)))) return 'Someone stands here'
  if (q.vehicles.some(o => o.alive && solid.some(s => overlap(s, body(o.pos, BUGGY.radius, BUGGY.height), 0)))) return 'A buggy is in the way'
  // A corner in a house is fine, a wall inside a wall is not.
  const inside = [0.2, 0.5, 0.8].flatMap(i => [0.2, 0.5, 0.8].map(j => p.kind === 'wall'
    ? { x: b.min.x + (b.max.x - b.min.x) * (p.rot & 1 ? 0.5 : i), y: b.min.y + G * j, z: b.min.z + (b.max.z - b.min.z) * (p.rot & 1 ? i : 0.5) }
    : { x: b.min.x + G * i, y: p.kind === 'floor' ? mid.y : b.min.y + 0.4, z: b.min.z + G * j }))
  const by = boxesNear(base, p.pos.x, p.pos.z).map(n => base.boxes[n])
  const full = inside.filter(o => base.heightAt(o.x, o.z) > o.y + 0.5 || by.some(s => o.x > s.min.x && o.x < s.max.x && o.y > s.min.y && o.y < s.max.y && o.z > s.min.z && o.z < s.max.z)).length
  if (full > 5) return 'No room here'
  if (!rooted(base, p) && !q.pieces.some(o => joined(o, p))) return 'Nothing holds it up'
  // Nobody may be shut in, whoever builds it.
  const close = q.players.filter(o => o.alive && gap(b, o.pos.x, o.pos.z) < 5.5 && Math.abs(o.pos.y - b.min.y) < 5)
  if (close.length) {
    const after = withBoxes(base, [...q.pieces.flatMap(pieceBoxes), ...solid])
    if (close.some(o => !open(after, o.pos) && open(map, o.pos))) return 'Would shut someone in'
  }
  return null
}

/** What a press would build now. For the ghost, the bots and the real thing. */
export function planPiece(q: Site, p: Pick<Player, 'pos'>, yaw: number, pitch: number, kind: PieceKind, turn = 0): Plan {
  const spot = aim(q, p, yaw, pitch, kind, turn)
  return { ...spot, why: refuse(q, spot) }
}

/** Placing for one player this tick, in the simulation and in prediction. Uses up a charge; null when nothing was built. */
export function place(q: Site, p: Player & { move?: MoveState }, i: Pick<Input, 'buttons' | 'yaw' | 'pitch'>, id: number): Piece | null {
  if (!(i.buttons & Button.Build) || !canBuild(q, p)) return null
  const s = (p.move ??= { ...ZERO_MOVE })
  if (s.buildWait > 0 || carried(p) < 1) return null
  const { kind, pos, rot, why } = planPiece(q, p, i.yaw, i.pitch, kindOf(i.buttons), (i.buttons & Button.TurnA ? 1 : 0) | (i.buttons & Button.TurnB ? 2 : 0))
  s.buildWait = why ? REFUSED : WAIT
  if (why) return null
  s.spent += perCharge()
  return { id, kind, pos, rot, owner: p.id, team: p.team, hp: 1 }
}

// ---- the world ----

interface State { layer: Layer; checked: number; loose: Piece[] }
const states = new WeakMap<World, State>()
function stateOf(w: World): State {
  let s = states.get(w)
  if (!s) states.set(w, s = { layer: new Layer(), checked: 0, loose: [] })
  return s
}

function change(w: World, pieces: Piece[]) {
  w.pieces = pieces
  w.piecesRev++
  w.map = stateOf(w).layer.of(w.map, pieces)
}

/** Takes pieces down and lets what lay on them fall. */
function remove(w: World, ev: GameEvent[], gone: Piece[]) {
  if (!gone.length) return
  change(w, w.pieces.filter(p => !gone.includes(p)))
  for (const p of gone) {
    const b = hull(p)
    ev.push({ t: 'broke', pos: { x: p.pos.x, y: (b.min.y + b.max.y) / 2, z: p.pos.z } })
    for (const o of [...w.gadgets.filter(g => g.kind !== 'decoy'), ...w.pickups.filter(k => k.until !== undefined)])
      if (gap(b, o.pos.x, o.pos.z) < 0.5 && o.pos.y > b.min.y && o.pos.y < b.max.y + 0.6) o.pos = floorBelow(w.map, { ...o.pos, y: o.pos.y + 0.1 })
  }
}

/** Placing, for one player on foot, once a tick. `pressed` holds the buttons that went down this tick. */
export function useBuild(w: World, ev: GameEvent[], p: Player, i: Input, _pressed: number): void {
  const piece = place(w, p, i, w.nextPiece)
  if (!piece) return
  w.nextPiece = w.nextPiece % 60000 + 1
  // The oldest makes room.
  const mine = w.pieces.filter(o => o.owner === p.id), old = mine.length >= BUILD.most ? mine[0] : w.pieces.length >= BUILD.total ? w.pieces[0] : null
  if (old) remove(w, ev, [old])
  change(w, [...w.pieces, piece])
  ev.push({ t: 'built', by: p.id, pos: { ...piece.pos } })
}

/** Once a tick: unsupported pieces fall, one after the other from the bottom. */
export function stepPieces(w: World, ev: GameEvent[]): void {
  if (!w.pieces.length) return
  if (w.phase === 'playing' && !buildingOpen(w)) return remove(w, ev, w.pieces)
  const s = stateOf(w)
  if (s.checked !== w.piecesRev) {
    s.checked = w.piecesRev
    const base = baseMap(w.map), todo = w.pieces.filter(p => isRooted(base, p)), held = new Set(todo)
    while (todo.length) { const a = todo.pop()!; for (const b of w.pieces) if (!held.has(b) && joined(a, b)) { held.add(b); todo.push(b) } }
    s.loose = held.size === w.pieces.length ? [] : w.pieces.filter(p => !held.has(p))
  }
  if (s.loose.length && w.tick % COLLAPSE === 0) remove(w, ev, [s.loose.reduce((a, b) => (b.pos.y < a.pos.y ? b : a))])
}

/** Takes everything down: a new match, a new map, or building was switched off. */
export function clearPieces(w: World): void {
  if (w.pieces.length) change(w, [])
}

/** The first piece a ray meets, up to and including `max`. */
export function rayPiece(w: World, o: Vec3, d: Vec3, max: number): { t: number; piece: Piece } | null {
  let best: { t: number; piece: Piece } | null = null
  const ray = (b: Box) => rayBox(o, d, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z)
  for (const piece of w.pieces) {
    const all = ray(hull(piece))
    if (all > (best?.t ?? max)) continue
    const t = piece.kind === 'ramp' ? Math.min(...pieceBoxes(piece).map(ray)) : all
    if (t <= (best?.t ?? max)) best = { t, piece }
  }
  return best
}

/** Cracks show in quarters, so clients need not hear of every bullet. */
export const cracks = (hp: number) => Math.min(3, Math.floor((1 - hp) * 4))

/** Everything hits pieces twice as hard as people: a wall buys a second or two, not a stalemate. */
const SOFT = 2
export function hurtPiece(w: World, ev: GameEvent[], piece: Piece, _by: Player | null, dmg: number): void {
  if (w.phase !== 'playing' || dmg <= 0 || !w.pieces.includes(piece)) return
  const before = cracks(piece.hp)
  piece.hp -= dmg * SOFT / BUILD.hp
  if (piece.hp <= 1e-6) remove(w, ev, [piece])
  else if (cracks(piece.hp) !== before) { w.piecesRev++; stateOf(w).checked = w.piecesRev }
}

export function blastPieces(w: World, ev: GameEvent[], pos: Vec3, by: Player | null, radius: number, dmg: number): void {
  for (const p of [...w.pieces]) {
    const b = hull(p), near = 1 - Math.hypot(gap(b, pos.x, pos.z), Math.max(b.min.y - pos.y, 0, pos.y - b.max.y)) / radius
    if (near > 0) hurtPiece(w, ev, p, by, dmg * near)
  }
}

/** A buggy goes through a wall if it is fast enough, and feels it. `speed` is how fast it was before the wall stopped it. */
export function ramPieces(w: World, ev: GameEvent[], v: Vehicle, driver: Player | null, speed: number): void {
  const now = Math.hypot(v.vel.x, v.vel.z)
  if (speed < BUGGY.ramSpeed || now > speed * 0.75) return
  for (const p of w.pieces.filter(p => { const b = hull(p); return gap(b, v.pos.x, v.pos.z) < BUGGY.radius + 0.15 && b.max.y > v.pos.y + 0.6 && b.min.y < v.pos.y + BUGGY.height })) hurtPiece(w, ev, p, driver, speed * 5)
}
