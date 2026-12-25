// What class abilities leave in the world. Gadgets never block walking. Bullets, rockets and blasts from their own
// side pass through them. The scout's dash is movement and lives there.
import { aimDir, canSee, damage, explode, eyeOf, launch, rayTurned, rayWorld, record, trace } from './combat.ts'
import { CLASSES, DT, FOES, PLAYER } from './constants.ts'
import { hurtFoe, type LiveFoe } from './foes.ts'
import { movePlayer, type Mover } from './movement.ts'
import { random } from './rng.ts'
import type { World } from './sim.ts'
import { Button, type Gadget, type GadgetKind, type GameEvent, type Input, type MapDef, type Player, type Vec3 } from './types.ts'

/** A gadget as the simulation holds it. */
export interface LiveGadget extends Gadget {
  /** Decoy: the body that runs. */
  body?: Mover
  /** Turret: seconds until it can fire, and what it is after. */
  wait?: number
  target?: Player | LiveGadget | LiveFoe
}

/** Half width, height and half depth are what shots hit. A lit bomb cannot be shot. Lifetimes stay under 25.5 s, the most the wire format holds. */
export const GADGETS: Record<GadgetKind, { hp: number; seconds: number; size: [number, number, number] | null }> = {
  bomb: { hp: 1, seconds: 0.6, size: null },
  decoy: { hp: 1, seconds: 8, size: [PLAYER.radius, PLAYER.height, PLAYER.radius] },
  shield: { hp: 450, seconds: 12, size: [2.4, 2.6, 0.15] },
  turret: { hp: 110, seconds: 15, size: [0.45, 1.1, 0.45] },
  heal: { hp: 90, seconds: 9, size: [0.35, 0.6, 0.35] },
}
const THROW = { speed: 16, lift: 4 }
const POP = { radius: 6, push: 15 }
export const TURRET = { range: 22, damage: 5, interval: 0.25, build: 0.7, turn: 5, spread: 0.03, muzzle: 0.9 }
/** Health per beat; `every` in ticks. */
export const HEAL_RING = { radius: 5, height: 3, amount: 4, every: 8 }

export const isMine = (g: Gadget, p: Player) => g.owner === p.id || (g.team !== 0 && g.team === p.team)

export function rayGadget(g: Gadget, o: Vec3, d: Vec3, at: Vec3 = g.pos): number {
  const size = GADGETS[g.kind].size
  return size ? rayTurned(o, d, at, g.kind === 'shield' ? g.yaw : 0, ...size) : Infinity
}

/** Does a shield stand between two points that stops this player's shots? */
export function shielded(w: World, by: Player, a: Vec3, b: Vec3): boolean {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, len = Math.hypot(x, y, z) || 1e-6, d = { x: x / len, y: y / len, z: z / len }
  return w.gadgets.some(g => g.kind === 'shield' && !isMine(g, by) && rayGadget(g, a, d) < len)
}

/** The first floor below a point, or the water. */
export const floorBelow = (map: MapDef, p: Vec3): Vec3 =>
  ({ x: p.x, y: Math.max(map.waterY, p.y - rayWorld(map, p, { x: 0, y: -1, z: 0 }, 200)), z: p.z })

/** Takes a gadget away and says so. */
function remove(w: World, ev: GameEvent[], g: Gadget) {
  w.gadgets = w.gadgets.filter(o => o !== g)
  w.tracks.gadgets.delete(g.id)
  ev.push({ t: 'gone', kind: g.kind, pos: { ...g.pos } })
}

export function removeGadgets(w: World, ev: GameEvent[], owner: number) {
  for (const g of w.gadgets.filter(g => g.owner === owner)) remove(w, ev, g)
}

/** One gadget each: a new one replaces the old. */
function add(w: World, ev: GameEvent[], p: Player, kind: GadgetKind, pos: Vec3, yaw = p.yaw): LiveGadget {
  removeGadgets(w, ev, p.id)
  const g: LiveGadget = { id: w.nextGadget++, kind, owner: p.id, team: p.team, pos, yaw, hp: GADGETS[kind].hp, left: GADGETS[kind].seconds }
  w.gadgets.push(g)
  return g
}

/** A thrown party bomb came to rest: the fuse starts. */
export const dropBomb = (w: World, ev: GameEvent[], p: Player, at: Vec3) => { add(w, ev, p, 'bomb', floorBelow(w.map, at)) }

/** The floor `ahead` metres in front, or short of the wall in between. */
function inFront(w: World, p: Player, i: Input, ahead: number): Vec3 {
  const o = { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, d = aimDir(i.yaw, 0), t = Math.max(0, rayWorld(w.map, o, d, ahead + 0.5) - 0.5)
  return floorBelow(w.map, { x: o.x + d.x * t, y: o.y, z: o.z + d.z * t })
}

/** The Ability button for every class but the scout. */
export function useAbility(w: World, ev: GameEvent[], p: Player, i: Input, pressed: number) {
  if (p.cls === 'scout') return
  if (!(pressed & Button.Ability) || p.abilityWait > 0 || w.phase !== 'playing') return
  if (p.cls === 'trooper') {
    const d = aimDir(i.yaw, i.pitch)
    w.projectiles.push({
      id: w.nextProjectile++, kind: 'bomb', owner: p.id, pos: eyeOf(p),
      vel: { x: d.x * THROW.speed + p.vel.x * 0.5, y: d.y * THROW.speed + THROW.lift, z: d.z * THROW.speed + p.vel.z * 0.5 },
    })
  } else if (p.cls === 'sniper') {
    const g = add(w, ev, p, 'decoy', { ...p.pos }, i.yaw)
    g.body = { pos: g.pos, vel: { ...p.vel }, yaw: i.yaw, pitch: 0, grounded: p.grounded, sliding: false }
  } else if (p.cls === 'heavy') add(w, ev, p, 'shield', inFront(w, p, i, 2), i.yaw)
  else if (p.cls === 'engineer') add(w, ev, p, 'turret', inFront(w, p, i, 1.5), i.yaw).wait = TURRET.build
  else add(w, ev, p, 'heal', floorBelow(w.map, { x: p.pos.x, y: p.pos.y + 0.5, z: p.pos.z }))
  p.abilityWait = CLASSES[p.cls].cooldown
  ev.push({ t: 'ability', by: p.id, cls: p.cls, pos: { ...p.pos } })
}

export function damageGadget(w: World, ev: GameEvent[], g: Gadget, by: Player, amount: number) {
  if (w.phase !== 'playing' || g.kind === 'bomb' || isMine(g, by) || !w.gadgets.includes(g)) return
  g.hp = Math.max(0, g.hp - Math.round(amount))
  if (g.hp > 0) return
  remove(w, ev, g)
  if (g.kind === 'decoy') pop(w, ev, g, by)
}

/** A shot decoy goes off in the face of whoever shot it, however far away, and of any enemy close by. */
function pop(w: World, ev: GameEvent[], g: Gadget, shooter: Player) {
  const owner = w.players.find(p => p.id === g.owner)
  ev.push({ t: 'shove', pos: { x: g.pos.x, y: g.pos.y + 1, z: g.pos.z }, dir: { x: 0, y: 1, z: 0 } })
  for (const p of w.players) {
    const x = p.pos.x - g.pos.x, z = p.pos.z - g.pos.z, far = Math.hypot(x, z) || 1
    if (!p.alive || isMine(g, p) || (p !== shooter && Math.hypot(far, p.pos.y - g.pos.y) > POP.radius)) continue
    launch(w, p, x / far * POP.push, POP.push * 0.6, z / far * POP.push, owner)
    if (far > POP.radius) ev.push({ t: 'shove', pos: eyeOf(p), dir: { x: x / far, y: 0, z: z / far } })
  }
}

function runDecoy(w: World, g: LiveGadget) {
  const body = g.body!, { x, z } = body.pos
  const stuck = Math.hypot(body.vel.x, body.vel.z) < 2 && g.left < GADGETS.decoy.seconds - 0.5
  if (stuck) g.yaw += 1 + random(w) * 2
  if (w.map.waterY - body.pos.y > 0.5) g.yaw = Math.atan2(x, z)
  movePlayer(body, { seq: 0, moveX: 0, moveZ: 1, yaw: g.yaw, pitch: 0, viewTick: 0, buttons: Button.Sprint | (stuck ? Button.Jump : 0) }, w.map, w.chaos?.kind)
  g.pos = body.pos
  record(w.tracks.gadgets, g.id, w.tick, g)
}

/** Shoots the closest enemy it can see. Decoys fool it. */
function runTurret(w: World, ev: GameEvent[], g: LiveGadget, owner: Player) {
  const from = { x: g.pos.x, y: g.pos.y + TURRET.muzzle, z: g.pos.z }
  const up = (t: object) => 'life' in t ? FOES[(t as LiveFoe).kind].height * 0.6 : 1.1
  const chest = (t: { pos: Vec3 }) => ({ x: t.pos.x, y: t.pos.y + up(t), z: t.pos.z })
  const far = (t: { pos: Vec3 }) => Math.hypot(t.pos.x - from.x, t.pos.y + up(t) - from.y, t.pos.z - from.z)
  g.wait = Math.max(-DT, (g.wait ?? 0) - DT)
  if ((w.tick + g.id) % 6 === 0) {
    const foes = [...w.players.filter(p => p.alive && !isMine(g, p)), ...w.gadgets.filter(o => o.kind === 'decoy' && !isMine(o, owner)), ...w.foes]
    g.target = foes.filter(t => far(t) < TURRET.range).sort((a, b) => far(a) - far(b)).find(t => canSee(w.map, from, chest(t)))
  }
  const t = g.target
  if (!t || ('alive' in t ? !t.alive : 'life' in t ? t.life <= 0 : !w.gadgets.includes(t)) || far(t) > TURRET.range) { g.target = undefined; return }
  const aim = chest(t), len = far(t), turn = Math.atan2(from.x - aim.x, from.z - aim.z) - g.yaw
  const off = turn - Math.PI * 2 * Math.round(turn / (Math.PI * 2))
  g.yaw += Math.max(-TURRET.turn * DT, Math.min(TURRET.turn * DT, off))
  if (Math.abs(off) > 0.2 || g.wait > 1e-9 || w.phase !== 'playing') return
  g.wait += TURRET.interval
  const miss = () => (random(w) - 0.5) * 2 * TURRET.spread
  const d = aimDir(Math.atan2(from.x - aim.x, from.z - aim.z) + miss(), Math.asin((aim.y - from.y) / len) + miss())
  const hit = trace(w, owner, from, d, TURRET.range, w.tick), pos = { x: from.x + d.x * hit.t, y: from.y + d.y * hit.t, z: from.z + d.z * hit.t }
  ev.push({ t: 'shot', by: owner.id, weapon: 'smg', from, to: [pos] })
  if (hit.player) damage(w, ev, hit.player, owner, TURRET.damage, 'turret', false, pos, from)
  if (hit.gadget) damageGadget(w, ev, hit.gadget, owner, TURRET.damage)
  if (hit.foe) hurtFoe(w, ev, hit.foe, owner, TURRET.damage, false, pos)
}

function runHeal(w: World, g: LiveGadget) {
  if ((w.tick + g.id) % HEAL_RING.every !== 0) return
  for (const p of w.players) {
    if (!p.alive || !isMine(g, p) || Math.hypot(p.pos.x - g.pos.x, p.pos.z - g.pos.z) > HEAL_RING.radius || Math.abs(p.pos.y - g.pos.y) > HEAL_RING.height) continue
    p.hp = Math.max(p.hp, Math.min(CLASSES[p.cls].hp, p.hp + HEAL_RING.amount))
  }
}

export function stepGadgets(w: World, ev: GameEvent[]) {
  for (const p of w.players) if (p.cls !== 'scout') p.abilityWait = Math.max(0, p.abilityWait - DT)
  for (const g of [...w.gadgets]) {
    const owner = w.players.find(p => p.id === g.owner)
    // Another gadget may have broken this one a moment ago.
    if (!owner || !w.gadgets.includes(g)) continue
    if ((g.left -= DT) <= 1e-9) {
      remove(w, ev, g)
      if (g.kind === 'bomb') explode(w, ev, { x: g.pos.x, y: g.pos.y + 0.2, z: g.pos.z }, owner, 'bomb')
    } else if (g.kind === 'decoy') runDecoy(w, g)
    else if (g.kind === 'turret') runTurret(w, ev, g, owner)
    else if (g.kind === 'heal') runHeal(w, g)
  }
}
