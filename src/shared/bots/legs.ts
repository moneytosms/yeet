// Gets a bot from where it is to where it wants to be: plans, follows the path, takes rides, and gets unstuck.
import { HOOK, PLAYER, TICK_RATE, ZIP } from '../constants.ts'
import { hookTarget } from '../anchor.ts'
import { movePlayer, type Mover } from '../movement.ts'
import { rayWorld } from '../space.ts'
import type { World } from '../sim.ts'
import { Button, type MapDef, type Player, type Vec3 } from '../types.ts'
import { JUMP, navFor, type Nav, type Special } from './nav.ts'
import { overview, stretch, type Step, type Taste } from './route.ts'

/** What the legs want this tick. */
export interface Move {
  /** Direction over the ground, length 0 to 1. */
  dx: number; dz: number
  sprint: boolean
  jump: boolean
  buttons: number
  /** The view is needed for this, such as to aim the hook. */
  gaze: { yaw: number; pitch: number } | null
}
export const still = (): Move => ({ dx: 0, dz: 0, sprint: false, jump: false, buttons: 0, gaze: null })

export const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
export const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(b.x - a.x, b.z - a.z)
export const yawTo = (x: number, z: number) => Math.atan2(-x, -z)
export const lookAt = (p: Player, at: Vec3) => {
  const x = at.x - p.pos.x, y = at.y - p.pos.y - PLAYER.eye, z = at.z - p.pos.z
  return { yaw: yawTo(x, z), pitch: Math.atan2(y, Math.hypot(x, z)) }
}

/** Where bots got stuck, per room and map: the grid itself is shared by all rooms and outlives them. */
const snags = new WeakMap<World, { nav: Nav; nodes: Map<number, number> }>()

/** One bot plans per tick in each world, so that costs never pile up. */
const turns = new WeakMap<World, number>()
function myTurn(w: World): boolean {
  if (turns.get(w) === w.tick) return false
  turns.set(w, w.tick)
  return true
}

/** Rides a special once with the real movement, slow feet and a slow neck, before anyone trusts it. */
export function works(nav: Nav, map: MapDef, k: number): boolean {
  const special = nav.specials[k]
  if (special.works !== undefined || special.way === 'hop' || special.way === 'zip') return special.works ?? true
  const w = { map, tick: 0 } as World, start = nav.point(special.from), end = nav.point(special.to)
  const body: Mover = { pos: start, vel: { x: 0, y: 0, z: 0 }, yaw: yawTo(end.x - start.x, end.z - start.z), pitch: 0, grounded: true, sliding: false, cls: 'heavy', hook: null, zip: null, hookWait: 0 }
  const legs = new Legs(w, { ways: {} as Taste['ways'], hook: 1, danger: new Map(), crowd: new Map(), salt: 0, drive: false, zone: null }, () => 0.5), p = body as Player
  legs.ride = { special, index: k, stage: 0, since: 0, begun: 0 }
  while (legs.ride && w.tick < 7 * TICK_RATE) {
    w.tick++
    const m = still()
    legs.riding(w, p, m)
    if (m.gaze) { p.yaw += wrap(m.gaze.yaw - p.yaw) * 0.3; p.pitch += (m.gaze.pitch - p.pitch) * 0.3 } else if (m.dx || m.dz) p.yaw = yawTo(m.dx, m.dz)
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw)
    movePlayer(p, { seq: 0, viewTick: 0, yaw: p.yaw, pitch: p.pitch, moveX: m.dx * cos - m.dz * sin, moveZ: -m.dx * sin - m.dz * cos,
      buttons: m.buttons | (m.jump ? Button.Jump : 0) | (m.sprint ? Button.Sprint : 0) }, map)
    if (nav.bad(p.pos.x, p.pos.z, p.pos.y, 0)) break
  }
  special.works = !legs.ride && flat(p.pos, end) < 6 && Math.abs(p.pos.y - end.y) < 1.8
  if (!special.works) nav.spoil(k)
  return special.works
}

interface Ride { special: Special; index: number; stage: number; since: number; begun: number; fired?: boolean }

export class Legs {
  readonly nav: Nav
  /** Specials that failed. */
  private avoid = new Set<number>()
  private route: number[] = []
  path: Step[] = []
  private goal: Vec3 | null = null
  private end = -1
  private replanAt = 0
  private driving = false
  ride: Ride | null = null
  /** A hook thrown for speed or show, not as part of a path. */
  private swing: { at: Vec3; until: number; bit: boolean; calm: boolean; to: Vec3; moved?: number } | null = null
  private anchor: Vec3 = { x: 0, y: 0, z: 0 }
  private anchorTick = 0
  /** The spot before this one: it got here from there, so it can go back. */
  private last: Vec3 = { x: 0, y: 0, z: 0 }
  /** Times in a row it noticed that it was not getting anywhere. */
  stuck = 0
  private shoveUntil = 0
  private shoveYaw = 0
  private hopping = false
  private tapped = -9
  private slipping = 0
  private wedged = 0
  private slideUntil = 0
  private slideWay = 0
  /** Where this walk began, or 6 m ago, and when it last walked. */
  private from: Vec3 = { x: 0, y: 0, z: 0 }
  private fromTick = 0
  private wentAt = -9
  /** Metres to the next waypoint. */
  ahead = 0
  /** Plans in a row that led nowhere. */
  private dead = 0
  /** Rides begun lately, to notice going round in circles. */
  private rides: number[] = []
  /** Tick it trusts the hook again after a miss. */
  private noHook = 0

  constructor(w: World, readonly taste: Taste, private readonly random: () => number) {
    this.nav = navFor(w.map)
    let known = snags.get(w)
    if (known?.nav !== this.nav) snags.set(w, known = { nav: this.nav, nodes: new Map() })
    taste.snags = known.nodes
  }
  private snag(node: number) { const known = this.taste.snags!; known.set(node, Math.min(60, (known.get(node) ?? 0) + 12)) }

  reset(w: World, p: Player) {
    this.forget()
    this.taste.salt = Math.floor(this.random() * 1e9)
    this.still(w, p)
    this.shoveUntil = 0
  }
  /** The regions still ahead, without the ends, which cannot be chosen. */
  get lane() { return this.route.slice(2, -2) }
  /** Drops the plan. */
  forget() { this.path = []; this.route = []; this.goal = null; this.end = -1; this.ride = null; this.swing = null; this.replanAt = 0 }
  /** Standing here is fine. */
  still(w: World, p: Player) { this.anchor = { ...p.pos }; this.anchorTick = w.tick; this.stuck = 0 }
  get busy() { return this.ride !== null || this.swing !== null }

  /** A press the simulation can tell from the last one. */
  tap(w: World) {
    if (w.tick - this.tapped < 4) return false
    this.tapped = w.tick
    return true
  }

  /** True when a buggy can get close to a place. */
  drivable(w: World, p: Player, to: Vec3): boolean {
    if (!myTurn(w)) return false
    const { nav } = this, way = overview(nav, nav.nearest(p.pos.x, p.pos.z, p.pos.y), nav.nearest(to.x, to.z, to.y), { ...this.taste, drive: true })
    return way.length > 3 && flat(nav.mid[way[way.length - 1]], to) < 25
  }

  private plan(w: World, p: Player, to: Vec3, drive: boolean) {
    const { nav } = this
    if (!this.goal || Math.hypot(this.goal.x - to.x, this.goal.y - to.y, this.goal.z - to.z) > 1.5) {
      this.goal = { ...to }
      this.end = nav.nearest(to.x, to.z, to.y)
    }
    const { path } = this, last = path.length ? path[path.length - 1].node : -1
    const next = path.length ? path[0] : null
    // Too far off the path, or fallen off the stairs.
    const lost = next !== null && next.via < 0 && ((p.grounded && !drive && nav.floor[next.node] - p.pos.y > JUMP + 0.2) || Math.hypot(nav.x(next.node) - p.pos.x, (nav.floor[next.node] - p.pos.y) * 1.5, nav.z(next.node) - p.pos.z) > (drive ? 14 : 6))
    // A goal that moved a little does not spoil a long path at once.
    const moved = this.route.length > 0 && nav.region[this.end] !== this.route[this.route.length - 1]
    const fresh = !path.length || lost || drive !== this.driving || w.tick >= this.replanAt || (moved && w.tick >= this.replanAt - 7 * TICK_RATE)
    if (fresh) {
      const here = nav.here(p.pos), from = here >= 0 ? here : nav.nearest(p.pos.x, p.pos.z, p.pos.y)
      if (from === this.end && !drive) { this.path = flat(p.pos, nav.point(from)) > 0.4 && flat(p.pos, to) > 1 ? [{ node: from, via: -1 }] : []; return }
      if ((!p.grounded && p.vehicle === null && path.length) || !myTurn(w)) return
      this.taste.drive = this.driving = drive
      this.taste.hook = w.tick < this.noHook ? 30 : 1
      this.route = overview(nav, from, this.end, this.taste)
      this.path = stretch(nav, from, this.end, this.route, this.taste, this.avoid)
      this.replanAt = w.tick + 8 * TICK_RATE
      // The regions connect, but not from here: go round, and give up the goal if that keeps happening.
      const tip = this.path.length ? this.path[this.path.length - 1].node : from, k = this.route.indexOf(nav.region[from])
      if (tip !== this.end && !drive && k >= 0 && k + 1 < this.route.length && this.path.length < 6 && !this.path.some(s => s.via >= 0) && nav.region[tip] === nav.region[from]) {
        this.dead++
        const r = this.route[k + 1]
        this.taste.danger.set(r, (this.taste.danger.get(r) ?? 0) + 60)
        this.replanAt = w.tick + 10
      } else if (this.route[this.route.length - 1] !== nav.region[this.end] && this.path.length < 3) this.dead++
      else this.dead = 0
    } else if (path.length < (drive ? 14 : 7) && last !== this.end && nav.region[last] !== this.route[this.route.length - 1] && myTurn(w)) {
      this.taste.drive = drive
      path.push(...stretch(nav, last, this.end, this.route, this.taste, this.avoid))
    } else if (path.length < 7 && last !== this.end && nav.region[last] === nav.region[this.end] && myTurn(w)) {
      path.push(...stretch(nav, last, this.end, this.route, this.taste, this.avoid))
    }
  }

  /** Tries out the next ride of the path ahead of time, one a tick. */
  private vet(w: World) {
    const { nav } = this, next = this.path.find(s => s.via >= 0 && nav.specials[s.via].works === undefined && nav.specials[s.via].way !== 'hop' && nav.specials[s.via].way !== 'zip')
    if (next && myTurn(w) && !works(nav, nav.map, next.via)) {
      // Keep walking that way while thinking again.
      this.path.splice(this.path.indexOf(next))
      this.replanAt = w.tick
    }
  }

  private plain(s: Step) { return s.via < 0 || this.nav.specials[s.via].way === 'hop' }

  /** The next point to drive towards. */
  steer(w: World, p: Player, to: Vec3): Vec3 {
    this.plan(w, p, to, true)
    const { path, nav } = this
    let from = 0
    for (let k = 0; k < Math.min(10, path.length); k++) if (flat(p.pos, nav.point(path[k].node)) < 3) from = k + 1
    path.splice(0, from)
    return path.length ? nav.point(path[Math.min(3, path.length - 1)].node) : to
  }

  /** The air vent holding it up. */
  lifted(w: World, p: Player) {
    return p.grounded || p.hook ? undefined : w.map.vents.find(v => flat(p.pos, v.pos) < v.radius + 0.6 && p.pos.y > v.pos.y + 1.5 && p.pos.y < v.top + 2)
  }

  /** Walks towards a place, however far. */
  go(w: World, p: Player, to: Vec3, move: Move) {
    if (this.swing) return this.swinging(w, p, move)
    if (this.ride) return this.riding(w, p, move)
    const { nav } = this, { pos } = p
    // Seconds of walking and still around here: the next steps do not work the way they look.
    if (w.tick - this.wentAt > 5 || Math.hypot(pos.x - this.from.x, pos.y - this.from.y, pos.z - this.from.z) > 6 || flat(pos, to) < 8) { this.from = { ...pos }; this.fromTick = w.tick }
    else if (w.tick - this.fromTick > 6 * TICK_RATE) {
      // Everyone learns from it, for good: not from things that will be shot down in a minute.
      if (!w.pieces.length) for (const s of this.path.slice(0, 3)) if (this.plain(s)) this.snag(s.node)
      this.path = []
      this.fromTick = w.tick
    }
    this.wentAt = w.tick
    this.plan(w, p, to, false)
    this.vet(w)
    const { path } = this
    // A pad throws whoever touches its rim, planned or not: go with it, and think again up there.
    const pad = p.grounded || p.vel.y < 14 ? undefined : w.map.pads.find(q => flat(p.pos, q.pos) < 3 && p.pos.y > q.pos.y - 1 && p.pos.y < q.pos.y + 6)
    const index = pad ? nav.specials.findIndex(s => s.way === 'pad' && s.at === pad.pos) : -1
    if (index >= 0) {
      const special = nav.specials[index]
      const k = path.findIndex(s => s.via === index)
      this.path = k < 0 ? [] : path.slice(k)
      this.ride = { special, index, stage: 1, since: w.tick, begun: w.tick }
      return this.riding(w, p, move)
    }
    // Caught by an air vent on the way elsewhere: ride it to the landing nearest the goal.
    const vent = this.lifted(w, p)
    // What it wants floats up there with it.
    const prize = w.map.vents.find(v => flat(to, v.pos) < v.radius && to.y > v.pos.y + 2)
    if (prize && (vent === prize || (flat(p.pos, prize.pos) < prize.radius + 3 && to.y - p.pos.y < 6))) {
      this.path = []
      return this.head(p, to, move)
    }
    if (vent) {
      let best = -1, short = Infinity
      for (let index = 0; index < nav.specials.length; index++) {
        const { way, at, to: end, works } = nav.specials[index]
        if (way !== 'vent' || at !== vent.pos) continue
        const far = flat(nav.point(end), to) + (works === false || this.avoid.has(-index - 1) ? 1000 : 0)
        if (far < 1000 && far < short) { short = far; best = index }
      }
      // Bobbing in the air with no landing left to try: out, whichever way is open.
      if (best < 0) {
        const a = Math.floor(w.tick / 45) * 2.4
        this.path = []
        return this.head(p, { x: p.pos.x + Math.cos(a) * 5, z: p.pos.z + Math.sin(a) * 5 }, move)
      }
      if (best >= 0) {
        this.path = []
        this.ride = { special: nav.specials[best], index: best, stage: 1, since: w.tick, begun: w.tick }
        return this.riding(w, p, move)
      }
    }
    let from = 0
    for (let k = 0; k < Math.min(8, path.length) && this.plain(path[k]); k++) {
      const c = path[k].node
      // Beside a ledge is not on it.
      if (!p.grounded && path[k].via === -2 && flat(p.pos, nav.point(c)) > 0.4) break
      if (Math.abs(nav.floor[c] - p.pos.y) < 0.9 && Math.hypot(nav.x(c) - p.pos.x, nav.z(c) - p.pos.z) < 1) from = k + 1
    }
    // Not round the corner yet: the next one is behind an edge, or under a low eave.
    if (from && from < path.length && path[from].via === -1 && p.grounded) {
      const c = path[from - 1].node
      if (Math.hypot(nav.x(c) - p.pos.x, nav.z(c) - p.pos.z) > 0.45 && !nav.straight(p.pos, path[from].node)) from--
    }
    if (from) path.splice(0, from)
    let next: Vec3 = to
    if (path.length) {
      const first = path[0]
      if (!this.plain(first)) {
        const special = nav.specials[first.via], start = nav.point(special.from), off = flat(p.pos, start)
        if (off < 0.8 && Math.abs(start.y - p.pos.y) < 1 && p.grounded) {
          // Third time lucky, but not a fourth.
          this.rides.push(first.via)
          if (this.rides.length > 8) this.rides.shift()
          if (this.rides.filter(k => k === first.via).length > 3) { this.rides = []; this.avoid.add(-first.via - 1); this.path = []; return }
          this.ride = { special, index: first.via, stage: 0, since: w.tick, begun: w.tick }
          return this.riding(w, p, move)
        }
        if (off > 5 || Math.abs(start.y - p.pos.y) > 3) this.replanAt = Math.min(this.replanAt, w.tick)
        next = start
      } else {
        next = nav.point(first.node)
        // Cut across open ground.
        if (p.grounded && first.via === -1) for (let k = Math.min(7, path.length - 1); k > 0; k--) {
          let open = true
          for (let j = 1; open && j <= k; j++) open = path[j].via === -1
          if (open && nav.straight(p.pos, path[k].node)) { next = nav.point(path[k].node); break }
        }
        if (first.via !== -1 && flat(p.pos, next) < 1.7) move.jump = true
      }
    } else if (nav.nodeAt(to.x, to.z, to.y) < 0 || (flat(p.pos, to) > 1.5 && !nav.safe(p.pos.x, p.pos.z, p.pos.y))) {
      next = nav.point(nav.nearest(p.pos.x, p.pos.z, p.pos.y))
    }
    this.ahead = flat(p.pos, next)
    this.head(p, next, move)
    if (!p.grounded) this.catchFall(p, move)
    // In the sea: keep hopping towards shore.
    if (w.map.waterY - p.pos.y > 0.5) move.jump = true
  }
  private head(p: Player, to: { x: number; z: number }, move: Move) {
    const x = to.x - p.pos.x, z = to.z - p.pos.z, len = Math.hypot(x, z)
    if (len > 0.25) { move.dx = x / len; move.dz = z / len } else move.dx = move.dz = 0
  }

  /** In the air: steer so as to come down right there, braking when too fast. */
  private land(p: Player, to: Vec3, move: Move) {
    const t = (p.vel.y + Math.sqrt(Math.max(0, p.vel.y ** 2 + 2 * PLAYER.gravity * (p.pos.y - to.y)))) / PLAYER.gravity
    this.head(p, { x: to.x - p.vel.x * t, z: to.z - p.vel.z * t }, move)
  }

  /** In the air with something deadly below: steer for firm ground. */
  catchFall(p: Player, move: Move) {
    const { nav } = this, t = 0.35, x = p.pos.x + p.vel.x * t, z = p.pos.z + p.vel.z * t
    if (nav.below(x, z, p.pos.y) !== null) return
    this.land(p, nav.point(nav.nearest(p.pos.x + p.vel.x * 0.15, p.pos.z + p.vel.z * 0.15, p.pos.y)), move)
  }

  /** The step onto this special is done, or was given up. */
  private finish(ok: boolean) {
    const r = this.ride!
    this.ride = null
    if (this.path.length && this.path[0].via === r.index) this.path.shift()
    if (ok) return
    this.avoid.add(-r.index - 1)
    if (this.avoid.size > 60) this.avoid.clear()
    this.path = []
  }

  riding(w: World, p: Player, move: Move) {
    this.slip(w, p, move)
    if (!this.ride) return
    const r = this.ride!, { special: s } = r, { nav } = this, to = nav.point(s.to), start = nav.point(s.from)
    const spent = (w.tick - r.since) / TICK_RATE, d = flat(p.pos, to)
    const stage = (n: number) => { r.stage = n; r.since = w.tick }
    if ((w.tick - r.begun) / TICK_RATE > 14) return this.finish(false)
    this.head(p, to, move)
    if (s.way === 'leap') {
      move.sprint = true
      if (r.stage === 0) {
        const ahead = nav.nodeAt(p.pos.x + move.dx * 0.45, p.pos.z + move.dz * 0.45, p.pos.y)
        if (ahead < 0 || nav.floor[ahead] < p.pos.y - 0.7 || flat(p.pos, start) > 0.9) { move.jump = true; if (!p.grounded) stage(1) }
        if (spent > 1.2) this.finish(false)
      } else if (p.grounded) this.finish(Math.abs(p.pos.y - to.y) < 1.2)
      else if (spent > 2.5) this.finish(false)
      else this.land(p, to, move)
    } else if (s.way === 'drop') {
      if (p.grounded && (p.pos.y < Math.min(start.y - 1, to.y + 1.6) || (d < 0.8 && Math.abs(p.pos.y - to.y) < 1))) this.finish(true)
      else if (spent > (p.grounded && Math.hypot(p.vel.x, p.vel.z) < 3 ? 1.2 : 6)) this.finish(false)
      else if (!p.grounded && p.pos.y - nav.ground(p.pos.x, p.pos.z) > 1) this.land(p, to, move)
      // A crack or a kerb in the way.
      else if (p.grounded && spent > 0.3 && Math.hypot(p.vel.x, p.vel.z) < 2) move.jump = true
    } else if (s.way === 'pad') {
      if (r.stage === 0) {
        this.head(p, s.at, move)
        if (!p.grounded && p.vel.y > 6) stage(1)
        else if (spent > 3) this.finish(false)
      } else if (p.grounded && spent > 0.3) this.finish(true)
      else if (p.vel.y < 5) this.land(p, to, move)
    } else if (s.way === 'vent') {
      // Up with the air, then over to the landing, also when the lift ends a little below it.
      if (p.pos.y < to.y + 0.3 && (r.stage === 0 || p.vel.y > 1.5 || p.pos.y < start.y + 3)) this.head(p, s.at, move)
      if (r.stage === 0 && !p.grounded && p.pos.y > start.y + 1.5) stage(1)
      if (r.stage === 0 ? spent > 3 : spent > (to.y - start.y) / 8 + 3) this.finish(false)
      else if (r.stage === 1 && p.grounded) this.finish(p.pos.y > to.y - 1.5)
    } else if (s.way === 'zip') {
      if (r.stage === 0) {
        this.head(p, s.at, move)
        if (p.zip !== null) stage(1)
        else if (spent > 3) this.finish(false)
        else if (flat(p.pos, s.at) < ZIP.reach - 0.3 && this.tap(w)) move.buttons |= Button.Use
      } else if (p.zip === null && p.grounded) this.finish(true)
      // The cable scrapes along something: hop off.
      else if (p.zip !== null && spent > 0.7 && Math.hypot(p.vel.x, p.vel.y, p.vel.z) < 2) { move.jump = true; this.finish(false) }
    } else this.hooking(w, p, move, r, to)
  }

  private hooking(w: World, p: Player, move: Move, r: Ride, to: Vec3) {
    const spent = (w.tick - r.since) / TICK_RATE
    move.gaze = r.stage < 2 ? lookAt(p, r.special.at) : null
    if (r.stage === 0) {
      move.dx = move.dz = 0
      if (p.hook) { r.stage = 1; r.since = w.tick }
      else if (spent > 2.2 || (r.fired && p.hookWait > 0)) { this.noHook = w.tick + 5 * TICK_RATE; return this.finish(false) }
      else if (p.hookWait <= 0 && spent > 0.15 && this.aimed(p, move.gaze!, r.special.at) && this.tap(w)) { move.buttons |= Button.Grapple; r.fired = true }
    }
    // A tap is enough: it lands us over the edge by itself.
    if (r.stage === 1 && !p.hook) { r.stage = 2; r.since = w.tick }
    if (r.stage === 2 && p.grounded) this.finish(p.pos.y > to.y - 1.5)
    else if (r.stage === 2 && spent > 3) this.finish(false)
  }
  private aimed(p: Player, gaze: { yaw: number; pitch: number }, at: Vec3) {
    const slack = 0.22 / Math.max(5, Math.hypot(at.x - p.pos.x, at.y - p.pos.y, at.z - p.pos.z))
    return Math.abs(wrap(p.yaw - gaze.yaw)) < slack * 2 && Math.abs(p.pitch - gaze.pitch) < slack
  }

  /** Is there firm ground all along the next stretch? */
  private firm(p: Player, dx: number, dz: number) {
    for (let k = 3; k < 40; k += 3) if (this.nav.below(p.pos.x + dx * k, p.pos.z + dz * k, p.pos.y + 14) === null) return false
    return true
  }
  /** Swings towards a place, line after line, when there is something to swing from. */
  soar(w: World, p: Player, to: Vec3): boolean {
    const x = to.x - p.pos.x, z = to.z - p.pos.z, d = Math.hypot(x, z)
    if (d < 25 || !this.firm(p, x / d, z / d)) return false
    const t = hookTarget(w.map, { ...p, yaw: yawTo(x, z), pitch: 0.3 })
    // A low ceiling is no sky.
    if (t?.kind !== 'swing' || t.pos.y - p.pos.y < 5) return false
    this.swing = { at: t.pos, until: w.tick + 1.5 * TICK_RATE, bit: false, calm: false, to: { ...to } }
    return true
  }
  private swinging(w: World, p: Player, move: Move) {
    const s = this.swing!, end = () => { this.swing = null; this.path = [] }
    if (w.tick > s.until) return end()
    if (s.calm) {
      // Taking aim from a tight spot means not walking off it.
      move.gaze = lookAt(p, s.at)
      if (p.hook) { s.bit = true; this.head(p, s.at, move) }
      else if (s.bit) end()
      else if (this.aimed(p, move.gaze, s.at) && p.hookWait <= 0 && this.tap(w)) move.buttons |= Button.Grapple
      return
    }
    const x = s.to.x - p.pos.x, z = s.to.z - p.pos.z, d = Math.max(0.1, Math.hypot(x, z)), yaw = yawTo(x, z)
    move.sprint = true
    this.head(p, s.to, move)
    if (p.hook) {
      // Lets go by itself at the far side; the button stays down for the next one.
      if (!s.bit) { s.bit = true; s.until = w.tick + 10 * TICK_RATE }
      // Hanging there like a lamp.
      if (Math.hypot(p.vel.x, p.vel.y, p.vel.z) > 2.5) s.moved = w.tick
      else if (w.tick - (s.moved ??= w.tick) > TICK_RATE / 2) return end()
      move.buttons |= Button.Grapple
      return
    }
    move.gaze = { yaw, pitch: 0.3 }
    if (s.bit) {
      if (p.grounded || d < 22 || !this.firm(p, x / d, z / d)) return end()
      move.buttons |= Button.Grapple
    } else if (Math.abs(wrap(p.yaw - yaw)) < 0.2 && p.hookWait <= 0 && this.tap(w)) move.buttons |= Button.Grapple
  }

  /** Throws the hook at something well off, mostly up, to be pulled out of a tight spot. */
  yank(w: World, p: Player): boolean {
    if ((p.hookWait ?? 0) > 0 || this.swing) return false
    const o = { x: p.pos.x, y: p.pos.y + PLAYER.eye, z: p.pos.z }
    let top = 0, at: Vec3 | null = null
    for (let n = 0; n < 24; n++) {
      const a = n * 0.785, up = [1.3, 0.8, 0.35][n >> 3], d = { x: Math.cos(a) * Math.cos(up), y: Math.sin(up), z: Math.sin(a) * Math.cos(up) }, t = rayWorld(w.map, o, d, HOOK.range)
      const score = (t + d.y * t) * (0.4 + this.random())
      if (t < HOOK.range - 1 && t > 3 && score > top) { top = score; at = { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t } }
    }
    if (at) { this.ride = null; this.swing = { at, until: w.tick + 2.6 * TICK_RATE, bit: false, calm: true, to: at } }
    return at !== null
  }

  /** Nothing worked: this ride, this path and these steps are no good. */
  giveUp() {
    if (this.ride) this.avoid.add(-this.ride.index - 1)
    for (const s of this.path.slice(0, 2)) this.snag(s.node)
    this.forget()
  }

  /** On land too steep to stand on or climb: stop pushing uphill and slide down, or along when lava waits below. */
  slip(w: World, p: Player, move: Move) {
    const { nav } = this, { x, y, z } = p.pos, land = w.map.heightAt
    if (w.tick >= this.slideUntil) {
      const stalled = !p.grounded && !p.hook && p.zip === null && Math.abs(p.vel.y) < 2 && Math.hypot(p.vel.x, p.vel.z) < 2.5 && y - land(x, z) < 0.6
      if (!stalled) { this.slipping = 0; return }
      if (++this.slipping < 9) return
      // Wedged between a cliff and a wall: the hook, or a shuffle along the wall.
      if (this.wedged > 0 && (p.hookWait ?? 0) <= 0 && !this.swing) {
        if (this.yank(w, p)) { this.wedged = 0; this.slipping = 0; return }
      }
      this.wedged++
      let gx = land(x + 0.3, z) - land(x - 0.3, z), gz = land(x, z + 0.3) - land(x, z - 0.3)
      const len = Math.hypot(gx, gz)
      if (len < 0.3) { this.slipping = 0; return }
      gx /= -len; gz /= -len
      const ends = (dx: number, dz: number) => [2, 4, 7].some(r => nav.fatal(x + dx * r, z + dz * r, y))
      // The roomier side first.
      const room = (dx: number, dz: number) => rayWorld(w.map, { x, y: y + 1, z }, { x: dx, y: 0, z: dz }, 12), sides = [[-gz, gx], [gz, -gx]]
      if (room(gz, -gx) > room(-gz, gx)) sides.reverse()
      const down = [[gx, gz], [gx - gz, gz + gx], [gx + gz, gz - gx], ...sides, [-gx, -gz]]
      const way = (this.wedged > 0 ? [sides[this.wedged % 4 > 2 ? 1 : 0], ...down] : down).find(([dx, dz]) => !ends(dx * 0.8, dz * 0.8)) ?? [gx, gz]
      this.slideWay = yawTo(way[0], way[1])
      this.slideUntil = w.tick + (this.wedged > 0 ? 24 : 12)
      this.slipping = 0
      this.ride = null
      this.path = []
    }
    move.dx = -Math.sin(this.slideWay); move.dz = -Math.cos(this.slideWay)
    move.jump = false
    move.gaze = null
    if (p.grounded) this.slideUntil = this.wedged = 0
  }

  /** Standing about for no reason: hop, step aside and think again. Returns true when the goal itself looks hopeless. */
  unstick(w: World, p: Player, move: Move): boolean {
    let hopeless = this.dead > 3
    if (hopeless) this.dead = 0
    // Hopping on the spot is not getting anywhere either.
    if (Math.hypot(this.anchor.x - p.pos.x, (this.anchor.y - p.pos.y) * 0.3, this.anchor.z - p.pos.z) > 1.2) { this.last = this.anchor; this.still(w, p) }
    else if (w.tick - this.anchorTick > TICK_RATE) {
      this.anchorTick = w.tick
      this.stuck++
      this.shoveUntil = w.tick + Math.round((0.4 + this.random() * 0.5) * TICK_RATE)
      this.shoveYaw = this.random() * 6.3
      for (let n = 0; n < 8; n++) {
        this.shoveYaw += 0.785
        if ([0.4, 1.6].every(r => this.nav.safe(p.pos.x + Math.cos(this.shoveYaw) * r, p.pos.z + Math.sin(this.shoveYaw) * r, p.pos.y))) break
      }
      this.hopping = this.stuck % 2 === 1 || flat(p.pos, this.last) > 6
      if (!this.hopping) this.shoveYaw = Math.atan2(this.last.z - p.pos.z, this.last.x - p.pos.x)
      if (this.path.length && !w.pieces.length) this.snag(this.path[0].node)
      this.path = []
      hopeless = this.stuck > 1
      if (this.stuck === 2 && this.yank(w, p)) return true
    }
    if (w.tick < this.shoveUntil) { move.dx = Math.cos(this.shoveYaw); move.dz = Math.sin(this.shoveYaw); move.jump = this.hopping }
    return hopeless
  }
}
