// Gets a bot from where it is to where it wants to be: plans, follows the path, takes rides, and gets unstuck.
import { PLAYER, TICK_RATE, ZIP } from '../constants.ts'
import type { World } from '../sim.ts'
import { Button, type Player, type Vec3 } from '../types.ts'
import { navFor, type Nav, type Special } from './nav.ts'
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

/** One bot plans per tick in each world, so that costs never pile up. */
const turns = new WeakMap<World, number>()
function myTurn(w: World): boolean {
  if (turns.get(w) === w.tick) return false
  turns.set(w, w.tick)
  return true
}

interface Ride { special: Special; index: number; stage: number; since: number; begun: number }

export class Legs {
  readonly nav: Nav
  /** Specials that failed, and nodes it got stuck at. */
  private avoid = new Set<number>()
  private route: number[] = []
  path: Step[] = []
  private goal: Vec3 | null = null
  private end = -1
  private replanAt = 0
  private driving = false
  ride: Ride | null = null
  /** A hook thrown for speed or show, not as part of a path. */
  private swing: { at: Vec3; until: number; bit: boolean } | null = null
  private anchor: Vec3 = { x: 0, y: 0, z: 0 }
  private anchorTick = 0
  /** Times in a row it noticed that it was not getting anywhere. */
  stuck = 0
  private shoveUntil = 0
  private shoveYaw = 0
  private tapped = -9

  constructor(w: World, readonly taste: Taste, private readonly random: () => number) { this.nav = navFor(w.map) }

  reset(w: World, p: Player) {
    this.forget()
    this.taste.salt = Math.floor(this.random() * 1e9)
    this.still(w, p)
    this.shoveUntil = 0
  }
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
    const lost = next !== null && next.via < 0 && Math.hypot(nav.x(next.node) - p.pos.x, (nav.floor[next.node] - p.pos.y) * 1.5, nav.z(next.node) - p.pos.z) > (drive ? 14 : 6)
    // A goal that moved a little does not spoil a long path at once.
    const moved = this.route.length > 0 && nav.region[this.end] !== this.route[this.route.length - 1]
    const fresh = !path.length || lost || drive !== this.driving || w.tick >= this.replanAt || (moved && w.tick >= this.replanAt - 7 * TICK_RATE)
    if (fresh) {
      const from = nav.nearest(p.pos.x, p.pos.z, p.pos.y)
      if (from === this.end && !drive) { this.path = []; return }
      if ((!p.grounded && p.vehicle === null && path.length) || !myTurn(w)) return
      this.taste.drive = this.driving = drive
      this.route = overview(nav, from, this.end, this.taste)
      this.path = stretch(nav, from, this.end, this.route, this.taste, this.avoid)
      this.replanAt = w.tick + 8 * TICK_RATE
    } else if (path.length < (drive ? 14 : 7) && last !== this.end && nav.region[last] !== this.route[this.route.length - 1] && myTurn(w)) {
      this.taste.drive = drive
      path.push(...stretch(nav, last, this.end, this.route, this.taste, this.avoid))
    } else if (path.length < 7 && last !== this.end && nav.region[last] === nav.region[this.end] && myTurn(w)) {
      path.push(...stretch(nav, last, this.end, this.route, this.taste, this.avoid))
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

  /** Walks towards a place, however far. */
  go(w: World, p: Player, to: Vec3, move: Move) {
    if (this.swing) return this.swinging(w, p, move)
    if (this.ride) return this.riding(w, p, move)
    this.plan(w, p, to, false)
    const { nav, path } = this
    let from = 0
    for (let k = 0; k < Math.min(8, path.length) && this.plain(path[k]); k++) {
      const c = path[k].node
      if (Math.abs(nav.floor[c] - p.pos.y) < 0.9 && Math.hypot(nav.x(c) - p.pos.x, nav.z(c) - p.pos.z) < 1) from = k + 1
    }
    if (from) path.splice(0, from)
    let next: Vec3 = to
    if (path.length) {
      const first = path[0]
      if (!this.plain(first)) {
        const special = nav.specials[first.via], start = nav.point(special.from), off = flat(p.pos, start)
        if (off < 0.8 && Math.abs(start.y - p.pos.y) < 1 && p.grounded) {
          // The hook is still winding in: find another way.
          if (special.way === 'hook' && p.hookWait > 0.7) { this.avoid.add(-first.via - 1); this.path = []; return }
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
    this.head(p, next, move)
    if (!p.grounded) this.catchFall(p, move)
    // In the sea: keep hopping towards shore.
    if (w.map.waterY - p.pos.y > 0.5) move.jump = true
  }
  private head(p: Player, to: { x: number; z: number }, move: Move) {
    const x = to.x - p.pos.x, z = to.z - p.pos.z, len = Math.hypot(x, z)
    if (len > 0.25) { move.dx = x / len; move.dz = z / len } else move.dx = move.dz = 0
  }

  /** In the air with something deadly below: steer for firm ground. */
  catchFall(p: Player, move: Move) {
    const { nav } = this, t = 0.35, x = p.pos.x + p.vel.x * t, z = p.pos.z + p.vel.z * t
    if (nav.below(x, z, p.pos.y) !== null) return
    this.head(p, nav.point(nav.nearest(p.pos.x + p.vel.x * 0.15, p.pos.z + p.vel.z * 0.15, p.pos.y)), move)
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

  private riding(w: World, p: Player, move: Move) {
    const r = this.ride!, { special: s } = r, { nav } = this, to = nav.point(s.to), start = nav.point(s.from)
    const spent = (w.tick - r.since) / TICK_RATE, d = flat(p.pos, to)
    const stage = (n: number) => { r.stage = n; r.since = w.tick }
    this.still(w, p)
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
    } else if (s.way === 'drop') {
      if (p.grounded && p.pos.y < start.y - 1) this.finish(true)
      else if (spent > (p.grounded ? 1.2 : 6)) this.finish(false)
      else if (!p.grounded && d < 0.6) move.dx = move.dz = 0
    } else if (s.way === 'pad') {
      if (r.stage === 0) {
        this.head(p, s.at, move)
        if (!p.grounded && p.vel.y > 6) stage(1)
        else if (spent > 3) this.finish(false)
      } else if (p.grounded && spent > 0.3) this.finish(true)
      else if (d < 1) move.dx = move.dz = 0
    } else if (s.way === 'vent') {
      if (p.pos.y < to.y + 0.3) this.head(p, s.at, move)
      if (r.stage === 0 && !p.grounded && p.pos.y > start.y + 1.5) stage(1)
      if (r.stage === 0 ? spent > 3 : spent > 9) this.finish(false)
      else if (r.stage === 1 && p.grounded) this.finish(p.pos.y > to.y - 1.5)
    } else if (s.way === 'zip') {
      if (r.stage === 0) {
        this.head(p, s.at, move)
        if (p.zip !== null) stage(1)
        else if (spent > 3) this.finish(false)
        else if (flat(p.pos, s.at) < ZIP.reach - 0.3 && this.tap(w)) move.buttons |= Button.Use
      } else if (p.zip === null && p.grounded) this.finish(true)
    } else this.hooking(w, p, move, r, to)
  }

  private hooking(w: World, p: Player, move: Move, r: Ride, to: Vec3) {
    const spent = (w.tick - r.since) / TICK_RATE
    move.gaze = r.stage < 2 ? lookAt(p, r.special.at) : null
    if (r.stage === 0) {
      move.dx = move.dz = 0
      if (p.hook) { r.stage = 1; r.since = w.tick }
      else if (spent > 3) return this.finish(false)
      else if (p.hookWait <= 0 && spent > 0.15 && this.aimed(p, move.gaze!) && this.tap(w)) move.buttons |= Button.Grapple
    }
    // Held to the end, the pull lands us over the edge.
    if (r.stage === 1 && p.hook) move.buttons |= Button.Grapple
    else if (r.stage === 1) { r.stage = 2; r.since = w.tick }
    if (r.stage === 2 && p.grounded) this.finish(p.pos.y > to.y - 1.5)
    else if (r.stage === 2 && spent > 3) this.finish(false)
  }
  private aimed(p: Player, gaze: { yaw: number; pitch: number }) {
    return Math.abs(wrap(p.yaw - gaze.yaw)) < 0.03 && Math.abs(p.pitch - gaze.pitch) < 0.03
  }

  /** Throws the hook at a point and swings off it. */
  stunt(w: World, at: Vec3) { this.swing = { at, until: w.tick + 2.6 * TICK_RATE, bit: false } }
  private swinging(w: World, p: Player, move: Move) {
    const s = this.swing!
    move.gaze = lookAt(p, s.at)
    move.sprint = true
    this.head(p, s.at, move)
    const near = Math.hypot(s.at.x - p.pos.x, s.at.y - p.pos.y - 1, s.at.z - p.pos.z)
    if (p.hook) {
      if (!s.bit) { s.bit = true; s.until = w.tick + 1.6 * TICK_RATE }
      // Let go in full flight, not dangling at the end of the rope.
      const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z)
      if (near > 5 && (speed > 6 || s.until - w.tick > 1.2 * TICK_RATE)) move.buttons |= Button.Grapple
    }
    else if (s.bit) { this.swing = null; this.path = []; return }
    else if (this.aimed(p, move.gaze) && p.hookWait <= 0 && this.tap(w)) move.buttons |= Button.Grapple
    if (w.tick > s.until) { this.swing = null; this.path = [] }
  }

  /** Standing about for no reason: hop, step aside and think again. Returns true when the goal itself looks hopeless. */
  unstick(w: World, p: Player, move: Move): boolean {
    let hopeless = false
    if (Math.hypot(this.anchor.x - p.pos.x, this.anchor.y - p.pos.y, this.anchor.z - p.pos.z) > 1.2) this.still(w, p)
    else if (w.tick - this.anchorTick > TICK_RATE) {
      this.anchorTick = w.tick
      this.stuck++
      this.shoveUntil = w.tick + Math.round((0.4 + this.random() * 0.5) * TICK_RATE)
      this.shoveYaw = this.random() * 6.3
      for (let n = 0; n < 8; n++) {
        this.shoveYaw += 0.785
        if (this.nav.safe(p.pos.x + Math.cos(this.shoveYaw) * 1.6, p.pos.z + Math.sin(this.shoveYaw) * 1.6, p.pos.y)) break
      }
      if (this.path.length) this.avoid.add(this.path[0].node)
      if (this.avoid.size > 60) this.avoid.clear()
      this.path = []
      hopeless = this.stuck > 1
    }
    if (w.tick < this.shoveUntil) { move.dx = Math.cos(this.shoveYaw); move.dz = Math.sin(this.shoveYaw); move.jump = true }
    return hopeless
  }
}
