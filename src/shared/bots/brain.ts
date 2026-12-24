// One bot: looks, remembers, decides where to go, moves, aims and shoots. It only ever returns an Input.
import { BUGGY, DT, PLAYER, ROCKET, TICK_RATE, WEAPONS } from '../constants.ts'
import { random } from '../rng.ts'
import { aimDir, canSee, eyeOf, rayWorld, type Bot, type World } from '../sim.ts'
import { Button, type Input, type Player, type Vec3, type Vehicle, type WeaponId } from '../types.ts'
import { navFor, Search, type Nav } from './nav.ts'
import { persona, SKILLS, type Difficulty, type Persona, type Skill } from './skill.ts'

/** Ticks between looks around. Bots take turns. */
const LOOK_EVERY = 3
const SIGHT = 90
const SCOPE_SIGHT = 170
const MEMORY = 6 * TICK_RATE
const SEARCH_BUDGET = 250
/** Spring and damping of the aim. Under-damped, so a flick goes a little past. */
const STIFF = 90
const DAMP = 11

/** What the bot knows about one enemy. */
interface Memory {
  id: number
  /** Where last seen or heard. */
  pos: Vec3
  tick: number
  visible: boolean
  /** Tick it may act on this enemy. */
  ready: number
  /** Tick this unbroken sighting began. */
  since: number
}
/** 'flag' must be touched, 'zone' must be obeyed, 'perch' is a high place to hold, 'ride' is the other seat. */
type Why = 'roam' | 'hunt' | 'health' | 'gun' | 'cover' | 'objective' | 'flag' | 'zone' | 'perch' | 'buggy' | 'ride'
interface Goal extends Vec3 { why: Why; until: number }
/** On the way to a buggy, or in it: nothing else changes the plan. */
const trip = (g: Goal | null) => g?.why === 'buggy' || g?.why === 'ride'

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const flat = (a: Vec3, b: { x: number; z: number }) => Math.hypot(b.x - a.x, b.z - a.z)
const yawTo = (x: number, z: number) => Math.atan2(-x, -z)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export class Brain implements Bot {
  private readonly dice: { rng: number }
  private readonly skill: Skill
  private readonly me: Persona
  private nav!: Nav
  private search!: Search
  private world: World | null = null
  private seq = 0
  private alive = false
  private last: Vec3 = { x: 0, y: 0, z: 0 }
  private hp: number = PLAYER.hp
  private alarm = 0

  private memory = new Map<number, Memory>()
  private heard = new Map<number, number>()
  private target: Memory | null = null

  private yaw = 0
  private pitch = 0
  private spin = 0
  private tilt = 0
  private errYaw = 0
  private errPitch = 0
  private errUntil = 0
  private burstUntil = 0
  private restUntil = 0
  private trigger = false

  private goal: Goal | null = null
  private path: number[] | null = null
  private pathFor = -1
  private repathAt = 0
  private avoid = new Set<number>()
  private strafe = 1
  private strafeUntil = 0
  private anchor: Vec3 = { x: 0, y: 0, z: 0 }
  private anchorTick = 0
  private stuck = 0
  private shoveUntil = 0
  private shoveYaw = 0
  private cover: { tries: number; turn: number } | null = null
  private coverRest = 0
  private swapAt = 0
  private tapped = 0
  private noDriveUntil = 0
  private reversing = 0
  /** Tick it got behind the wheel. */
  private boarded = 0
  /** Carrying a flag, or going for one. */
  private running = false
  /** A buggy that would not move. */
  private wedged = 0
  /** Where to look with nobody about. */
  private heading = 0

  constructor(seed: number, d: Difficulty) {
    this.dice = { rng: seed | 0 }
    this.skill = SKILLS[d]
    this.me = persona(() => this.random())
  }

  private random() { return random(this.dice) }
  private between([lo, hi]: [number, number]) { return lo + this.random() * (hi - lo) }

  think(w: World, id: number): Input {
    const p = w.players.find(p => p.id === id)
    const idle: Input = { seq: ++this.seq, moveX: 0, moveZ: 0, yaw: this.yaw, pitch: this.pitch, buttons: 0, viewTick: w.tick }
    if (!p) return idle
    if (this.world !== w) {
      this.world = w
      this.nav = navFor(w.map)
      this.search = new Search(this.nav)
      this.alive = false
    }
    if (!p.alive) { this.alive = false; return idle }
    // A new life, or a new match: forget what the last one was doing.
    if (!this.alive || (p.vehicle === null && flat(p.pos, this.last) > 6)) this.reset(w, p)
    this.alive = true
    this.last = { ...p.pos }
    // Running for a flag beats trading shots across the map.
    this.running = this.carrying(w, p) || this.goal?.why === 'flag'
    if (p.hp < this.hp) this.alarm = w.tick + TICK_RATE * 2
    this.hp = p.hp

    if ((w.tick + id) % LOOK_EVERY === 0) this.look(w, p)
    this.target = this.pickTarget(w, p)
    this.decide(w, p)
    this.maybeDrive(w, p)

    const out = idle
    if (p.vehicle !== null) this.drive(w, p, out)
    else this.walk(w, p, out)
    this.aim(w, p, out)
    this.weapons(w, p, out)
    return out
  }

  private reset(w: World, p: Player) {
    this.memory.clear()
    this.heard.clear()
    this.target = null
    this.goal = null
    this.path = null
    this.search.busy = false
    this.cover = null
    this.avoid.clear()
    this.yaw = this.heading = p.yaw
    this.pitch = this.spin = this.tilt = 0
    this.hp = p.hp
    this.alarm = 0
    this.anchor = { ...p.pos }
    this.anchorTick = w.tick
    this.stuck = 0
    this.shoveUntil = this.reversing = this.coverRest = this.swapAt = this.boarded = this.noDriveUntil = 0
    this.burstUntil = this.restUntil = 0
  }

  // ---- senses ----

  private enemies(w: World, p: Player) {
    return w.players.filter(q => q !== p && q.alive && (p.team === 0 || q.team !== p.team))
  }

  private look(w: World, p: Player) {
    const eye = eyeOf(p)
    const range = p.weapon === 'sniper' ? SCOPE_SIGHT : SIGHT
    for (const q of this.enemies(w, p)) {
      const d = Math.hypot(q.pos.x - p.pos.x, q.pos.y - p.pos.y, q.pos.z - p.pos.z)
      const known = this.memory.get(q.id)
      const off = Math.abs(wrap(yawTo(q.pos.x - p.pos.x, q.pos.z - p.pos.z) - this.yaw))
      // In front, very close, already being watched, or looked for after getting hurt.
      const noticed = d < range && (off < this.skill.fov || d < 5 || known?.visible || w.tick < this.alarm)
      const seen = noticed && (canSee(w.map, eye, eyeOf(q)) || canSee(w.map, eye, { x: q.pos.x, y: q.pos.y + 0.9, z: q.pos.z }))
      if (seen) {
        const fresh = !known || !known.visible
        // Someone only just lost is picked up again faster.
        const delay = this.between(this.skill.react) * (known && w.tick - known.tick < TICK_RATE ? 0.6 : 1)
        this.memory.set(q.id, {
          id: q.id, pos: { ...q.pos }, tick: w.tick, visible: true,
          ready: fresh ? w.tick + Math.round(delay * TICK_RATE) : known.ready,
          since: fresh ? w.tick : known.since,
        })
      } else {
        if (known) known.visible = false
        // Gunfire gives away a rough place.
        const ammo = q.ammo[q.weapon] ?? 0, before = this.heard.get(q.id)
        if (before !== undefined && ammo < before && d < 45) {
          const pos = { x: q.pos.x + (this.random() - 0.5) * 8, y: q.pos.y, z: q.pos.z + (this.random() - 0.5) * 8 }
          this.memory.set(q.id, { id: q.id, pos, tick: w.tick, visible: false, ready: w.tick, since: w.tick })
        }
      }
      this.heard.set(q.id, q.ammo[q.weapon] ?? 0)
    }
    for (const m of this.memory.values()) {
      const q = w.players.find(q => q.id === m.id)
      if (!q?.alive || w.tick - m.tick > MEMORY) this.memory.delete(m.id)
    }
  }

  /** The enemy that matters most: seen beats remembered, near beats far, and it sticks with the current one. */
  private pickTarget(w: World, p: Player): Memory | null {
    let best: Memory | null = null, top = -Infinity
    for (const m of this.memory.values()) {
      if (!w.players.some(q => q.id === m.id && q.alive)) continue
      const score = (m.visible && w.tick >= m.ready ? 100 : 0) + (m === this.target ? 12 : 0)
        - flat(p.pos, m.pos) * 0.5 - (w.tick - m.tick) / TICK_RATE * 4
      if (score > top) { top = score; best = m }
    }
    return best
  }

  /** Has someone to fight. On a flag run, only those who are close. */
  private get engaged() {
    const t = this.target
    return t !== null && t.visible && this.world!.tick >= t.ready && !(this.running && flat(this.last, t.pos) > 12)
  }

  // ---- decisions ----

  private setGoal(w: World, to: Vec3, why: Why, seconds: number) {
    let { x, y, z } = to
    const zone = w.objective.zone
    if (zone) {
      // Nothing is worth leaving the circle for.
      const d = Math.hypot(x - zone.x, z - zone.z), max = zone.radius * 0.75
      if (d > max) {
        x = zone.x + (x - zone.x) * (max / d); z = zone.z + (z - zone.z) * (max / d)
        y = w.map.heightAt(x, z)
      }
    }
    if (this.goal?.why === why && Math.hypot(this.goal.x - x, this.goal.z - z) < (why === 'flag' ? 1 : 4)) return
    this.goal = { x, y, z, why, until: w.tick + seconds * TICK_RATE }
    this.repathAt = 0
  }

  private carrying(w: World, p: Player) {
    return w.objective.flags?.some(f => f.carrier === p.id) === true
  }

  private decide(w: World, p: Player) {
    const zone = w.objective.zone
    // Once heading in, go well in: footwork at the edge would otherwise jitter on the spot.
    if (zone && Math.hypot(p.pos.x - zone.x, p.pos.z - zone.z) > zone.radius * (this.goal?.why === 'zone' ? 0.6 : 0.85)) {
      this.cover = null
      if (!trip(this.goal) || Math.hypot(this.goal!.x - zone.x, this.goal!.z - zone.z) > zone.radius * 0.8)
        this.setGoal(w, { x: zone.x, y: w.map.heightAt(zone.x, zone.z), z: zone.z }, 'zone', 4)
      return
    }
    const g = this.goal
    if (g) {
      const there = flat(p.pos, g) < (g.why === 'flag' ? 0.8 : 1.5) && Math.abs(p.pos.y - g.y) < 2
      const stays = g.why === 'cover' || g.why === 'perch' || trip(g)
      const left = zone && Math.hypot(g.x - zone.x, g.z - zone.z) > zone.radius * 0.9
      if (w.tick >= g.until || (there && !stays) || left) {
        this.goal = null
        this.cover = null
      }
    }
    if (trip(this.goal)) return

    const carrying = this.carrying(w, p)
    // Hurt: fetch health, or get out of sight.
    if (p.hp < this.me.caution && !carrying) {
      const heal = this.closest(w, p, 'health', 45)
      if (heal) { this.cover = null; this.setGoal(w, heal, 'health', 8); return }
      if (this.goal?.why === 'cover') return
      if (this.target && p.vehicle === null && w.tick >= this.coverRest) {
        this.cover ??= { tries: 0, turn: this.random() * 6.3 }
        if (this.findCover(w, p, this.target.pos)) return
      }
    }
    if (p.hp < 70) {
      const heal = this.closest(w, p, 'health', carrying ? 6 : this.engaged ? 10 : 30)
      if (heal) { this.setGoal(w, heal, 'health', 8); return }
    }
    if (this.objective(w, p)) return

    if (this.goal?.why === 'perch') return
    if (this.target) {
      // Keep the last seen place as the goal; combat footwork takes over while the enemy is in view.
      this.setGoal(w, this.target.pos, 'hunt', 5)
      return
    }
    const gun = this.closest(w, p, 'gun', 45)
    if (gun) { this.setGoal(w, gun, 'gun', 10); return }
    if (!this.goal) this.roam(w, p)
  }

  private closest(w: World, p: Player, want: 'health' | 'gun', within: number): Vec3 | null {
    let best: Vec3 | null = null, near = within
    const zone = w.objective.zone
    for (const k of w.pickups) {
      if (!k.available) continue
      if (want === 'health' ? k.kind !== 'health' : k.kind === 'health' || (p.ammo[k.kind] ?? 0) > 0) continue
      if (zone && Math.hypot(k.pos.x - zone.x, k.pos.z - zone.z) > zone.radius * 0.8) continue
      const d = flat(p.pos, k.pos)
      if (d < near && this.nav.reachable(this.nav.nodeAt(k.pos.x, k.pos.z, k.pos.y))) { near = d; best = k.pos }
    }
    return best
  }

  /** A high place between `min` and `max` metres from a spot, with a view of it. */
  private perch(w: World, at: Vec3, min: number, max: number): Vec3 | null {
    const near = this.nav.perches.filter(c => {
      const d = Math.hypot(this.nav.x(c) - at.x, this.nav.z(c) - at.z)
      return d >= min && d <= max
    })
    for (let n = 0; n < 4 && near.length; n++) {
      const spot = this.nav.point(near[Math.floor(this.random() * near.length)])
      if (canSee(w.map, eyeOf({ pos: spot }), { x: at.x, y: at.y + 1, z: at.z })) return spot
    }
    return null
  }

  /** Watch a spot: from above when there is a way up, else from somewhere beside it. */
  private guard(w: World, at: Vec3, min: number, max: number) {
    const g = this.goal
    if ((g?.why === 'perch' || g?.why === 'objective') && Math.hypot(g.x - at.x, g.z - at.z) <= max + 1) return
    const high = this.perch(w, at, 0, max)
    if (high) return this.setGoal(w, high, 'perch', 8)
    const a = this.random() * 6.3, r = min + this.random() * (max - min)
    this.setGoal(w, { x: at.x + Math.cos(a) * r, y: at.y, z: at.z + Math.sin(a) * r }, 'objective', 4)
  }

  /** One in three of each team, by joining order, holds back. */
  private defends(w: World, p: Player) {
    return w.players.filter(q => q.team === p.team && q.id < p.id).length % 3 === 1
  }

  /** Goals from the mode. True when one was set. */
  private objective(w: World, p: Player): boolean {
    const { hill, flags } = w.objective
    if (hill) {
      if (p.team && hill.team === p.team && !hill.contested && this.defends(w, p)) {
        this.guard(w, hill.pos, hill.radius * 0.5, hill.radius + 10)
        return true
      }
      const g = this.goal
      if (g?.why !== 'objective' || Math.hypot(g.x - hill.pos.x, g.z - hill.pos.z) > hill.radius * 0.8) {
        const a = this.random() * 6.3, r = Math.sqrt(this.random()) * hill.radius * 0.7
        this.setGoal(w, { x: hill.pos.x + Math.cos(a) * r, y: hill.pos.y, z: hill.pos.z + Math.sin(a) * r }, 'objective', 3)
      }
      return true
    }
    if (flags && p.team) {
      const own = flags[p.team - 1], theirs = flags[2 - p.team], home = w.map.flags[p.team - 1]
      const defends = this.defends(w, p)
      if (theirs.carrier === p.id) this.setGoal(w, home, 'flag', 3)
      // With both flags out nobody can score, so everyone free hunts ours down.
      else if (!own.home && (defends || theirs.carrier !== null || flat(p.pos, own.pos) < 30)) this.setGoal(w, own.pos, 'flag', 3)
      else if (defends) this.guard(w, home, 3, 14)
      // A teammate has it: stay close and take the hits.
      else if (theirs.carrier !== null) this.setGoal(w, theirs.pos, 'objective', 2)
      else this.setGoal(w, theirs.pos, 'flag', 3)
      return true
    }
    return false
  }

  /** Somewhere worth a look: a spawn, a pickup, a high place or any open ground. */
  private roam(w: World, p: Player) {
    const zone = w.objective.zone
    for (let n = 0; n < 8; n++) {
      const roll = this.random()
      const list = roll < 0.35 ? w.map.spawns : roll < 0.55 ? w.map.pickups : null
      const nodes = roll > 0.75 && this.nav.perches.length ? this.nav.perches : this.nav.cells
      const at: Vec3 = list?.length
        ? list[Math.floor(this.random() * list.length)].pos
        : this.nav.point(nodes[Math.floor(this.random() * nodes.length)] ?? 0)
      if (flat(p.pos, at) < 12 || (zone && Math.hypot(at.x - zone.x, at.z - zone.z) > zone.radius * 0.75)) continue
      this.setGoal(w, at, nodes === this.nav.perches && !list ? 'perch' : 'roam', 25)
      return
    }
    this.setGoal(w, { x: zone?.x ?? 0, y: w.map.heightAt(zone?.x ?? 0, zone?.z ?? 0), z: zone?.z ?? 0 }, 'roam', 6)
  }

  private driverOf(w: World, v: Vehicle) {
    return w.players.find(q => q.id === v.seats[0])
  }

  /** The buggy this trip is for: an empty one, or a teammate's with the second seat free. */
  private buggyFor(w: World, p: Player, ride: boolean, within: number) {
    return w.vehicles.find(v => v.alive && v.id !== this.wedged && flat(p.pos, v.pos) < within && (ride
      ? v.seats[1] === null && p.team !== 0 && this.driverOf(w, v)?.team === p.team && Math.hypot(v.vel.x, v.vel.z) < 6
      : v.seats[0] === null && v.seats[1] === null))
  }

  /** A long walk with a buggy nearby: drive it, or ride along. */
  private maybeDrive(w: World, p: Player) {
    const to = this.goal
    if (!to || trip(to) || to.why === 'cover' || p.vehicle !== null || this.engaged || this.carrying(w, p)) return
    const d = flat(p.pos, to)
    if (d < 30) return
    const mate = this.buggyFor(w, p, true, 22)
    if (!mate) {
      if (w.tick < this.noDriveUntil || !this.buggyFor(w, p, false, d > 60 ? 40 : 20)) return
      // Ask once in a while, not every tick.
      this.noDriveUntil = w.tick + 5 * TICK_RATE
      if (this.random() > (d > 60 ? 0.65 + this.me.driver * 0.4 : this.me.driver * 0.6)) return
    }
    this.goal = { x: to.x, y: to.y, z: to.z, why: mate ? 'ride' : 'buggy', until: w.tick + 30 * TICK_RATE }
    this.repathAt = 0
  }

  /** Tries a couple of nearby spots a tick until one is out of the threat's sight. */
  private findCover(w: World, p: Player, threat: Vec3): boolean {
    const c = this.cover!
    for (let n = 0; n < 2; n++) {
      if (c.tries >= 32) { this.cover = null; this.coverRest = w.tick + 4 * TICK_RATE; return false }
      const r = 3 + (c.tries >> 3) * 3, a = c.turn + (c.tries & 7) * 0.785
      c.tries++
      const cell = this.nav.nodeAt(p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r, p.pos.y)
      if (!this.nav.reachable(cell) || Math.abs(this.nav.floor[cell] - p.pos.y) > 2) continue
      const zone = w.objective.zone
      if (zone && Math.hypot(this.nav.x(cell) - zone.x, this.nav.z(cell) - zone.z) > zone.radius * 0.8) continue
      const spot = this.nav.point(cell)
      if (canSee(w.map, eyeOf({ pos: threat }), { x: spot.x, y: spot.y + 1.2, z: spot.z })) continue
      this.setGoal(w, spot, 'cover', 4)
      // Do not live behind the same rock.
      this.coverRest = w.tick + 8 * TICK_RATE
      return true
    }
    return false
  }

  // ---- movement ----

  /** The next spot to head for on the way. Searches a little each tick. */
  private waypoint(w: World, pos: Vec3, to: Vec3): { x: number; z: number } {
    const nav = this.nav, end = nav.nearest(to.x, to.z, to.y)
    if (!this.search.busy && (w.tick >= this.repathAt || !this.path?.length && end !== this.pathFor)) {
      this.search.start(nav.nearest(pos.x, pos.z, pos.y), end)
      this.pathFor = end
      this.repathAt = w.tick + 4 * TICK_RATE
    }
    if (this.search.busy) {
      const found = this.search.work(SEARCH_BUDGET, this.avoid)
      if (found) this.path = found
    }
    const path = this.path
    if (!path?.length) return to
    // Drop what is behind, then cut across open ground.
    let from = 0
    for (let k = 0; k < Math.min(8, path.length); k++) if (Math.hypot(nav.x(path[k]) - pos.x, nav.z(path[k]) - pos.z) < 1.1) from = k + 1
    if (from) path.splice(0, from)
    if (!path.length) return to
    for (let k = Math.min(6, path.length - 1); k > 0; k--)
      if (nav.straight(pos, path[k])) return nav.point(path[k])
    return nav.point(path[0])
  }

  private walk(w: World, p: Player, out: Input) {
    let dx = 0, dz = 0
    let sprint = false, jump = false
    const goal = this.goal, t = this.target
    if (w.tick >= this.strafeUntil) {
      this.strafe = this.random() < 0.5 ? -this.strafe : this.strafe
      if (this.random() < 0.6) this.strafe = -this.strafe
      this.strafeUntil = w.tick + Math.round((0.35 + this.random() * this.me.weave) * TICK_RATE)
    }
    const hill = w.objective.hill
    const errand = goal && (goal.why === 'cover' || goal.why === 'health' || goal.why === 'flag' || goal.why === 'zone' || trip(goal)
      || (goal.why === 'perch' && (flat(p.pos, goal) > 2.5 || Math.abs(p.pos.y - goal.y) > 1.5))
      // Fighting happens on the hill, not wherever the fight drifts to.
      || (goal.why === 'objective' && (hill ? flat(p.pos, hill.pos) > hill.radius * 0.75 : flat(p.pos, goal) > 4)))
    const holding = goal?.why === 'perch' && !errand

    if (this.engaged && !errand) {
      // Footwork: circle, closing or backing off to the range it likes.
      const fx = t!.pos.x - p.pos.x, fz = t!.pos.z - p.pos.z, d = Math.hypot(fx, fz) || 1
      const want = p.weapon === 'shotgun' ? 5 : p.weapon === 'sniper' ? 45 : p.weapon === 'rocket' ? 18 : this.me.range
      const push = clamp((d - want) / 8, -0.8, 1)
      dx = (fx / d) * push - (fz / d) * this.strafe
      dz = (fz / d) * push + (fx / d) * this.strafe
      const len = Math.hypot(dx, dz) || 1
      dx /= len; dz /= len
      if (!this.nav.safe(p.pos.x + dx * 1.3, p.pos.z + dz * 1.3, p.pos.y)) {
        this.strafe = -this.strafe
        dx = -dx; dz = -dz
        if (!this.nav.safe(p.pos.x + dx * 1.3, p.pos.z + dz * 1.3, p.pos.y)) { dx = fx / d; dz = fz / d }
      }
      jump = goal?.why !== 'perch' && this.random() < this.me.jumpy * DT
    } else if (holding) {
      // Pace about up there without stepping off.
      dx = Math.cos(goal.until) * this.strafe
      dz = Math.sin(goal.until) * this.strafe
      if (!this.nav.safe(p.pos.x + dx * 1.3, p.pos.z + dz * 1.3, p.pos.y)) {
        this.strafe = -this.strafe
        dx = -dx; dz = -dz
        if (!this.nav.safe(p.pos.x + dx * 1.3, p.pos.z + dz * 1.3, p.pos.y)) dx = dz = 0
      }
    } else if (goal) {
      // On a buggy trip, the buggy comes first and the destination after.
      let to: Vec3 = goal
      if (trip(goal)) {
        const v = this.buggyFor(w, p, goal.why === 'ride', 50)
        if (v) {
          to = v.pos
          if (flat(p.pos, v.pos) < 2.9 && this.tap(w)) { out.buttons |= Button.Use; this.boarded = this.anchorTick = w.tick; this.stuck = 0 }
        } else { this.goal = null; this.noDriveUntil = w.tick + 8 * TICK_RATE }
      }
      const next = trip(goal) && flat(p.pos, to) < 5 ? to : this.waypoint(w, p.pos, to)
      dx = next.x - p.pos.x; dz = next.z - p.pos.z
      const len = Math.hypot(dx, dz)
      if (len > 0.3) { dx /= len; dz /= len } else { dx = dz = 0 }
      sprint = goal.why !== 'objective' || flat(p.pos, goal) > 8
      const ahead = this.nav.nodeAt(p.pos.x + dx * 1.1, p.pos.z + dz * 1.1, p.pos.y + PLAYER.step)
      jump = this.nav.floor[ahead] - p.pos.y > PLAYER.step || this.nav.hop[ahead] === 1
      // In the sea: keep hopping towards shore.
      if (w.map.waterY - p.pos.y > 0.5) jump = true
    }

    // Standing still too long, for whatever reason: hop, step aside and think again.
    if (flat(this.anchor, p.pos) > 1.2) { this.anchor = { ...p.pos }; this.anchorTick = w.tick; this.stuck = 0 }
    else if (w.tick - this.anchorTick > TICK_RATE) {
      this.anchorTick = w.tick
      this.stuck++
      this.shoveUntil = w.tick + Math.round((0.4 + this.random() * 0.5) * TICK_RATE)
      this.shoveYaw = this.random() * 6.3
      let open = false
      for (let n = 0; n < 8 && !open; n++) {
        this.shoveYaw += 0.785
        open = this.nav.safe(p.pos.x + Math.cos(this.shoveYaw) * 2, p.pos.z + Math.sin(this.shoveYaw) * 2, p.pos.y)
      }
      if (this.path?.length) this.avoid.add(this.path[0])
      if (this.avoid.size > 24) this.avoid.clear()
      this.repathAt = 0
      if (this.stuck > 1) { this.goal = null; this.path = null; this.search.busy = false; this.cover = null }
    }
    if (w.tick < this.shoveUntil) {
      dx = Math.cos(this.shoveYaw); dz = Math.sin(this.shoveYaw)
      jump = true
    }

    // Face the way of travel unless there is someone to look at.
    this.heading = dx || dz ? yawTo(dx, dz) : this.heading
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    out.moveZ = -dx * sin - dz * cos
    out.moveX = dx * cos - dz * sin
    if (sprint && !this.engaged && out.moveZ > 0.5) out.buttons |= Button.Sprint
    if (jump && p.grounded) out.buttons |= Button.Jump
  }

  /** A press the simulation can tell from the last one. */
  private tap(w: World) {
    if (w.tick - this.tapped < 4) return false
    this.tapped = w.tick
    return true
  }

  private drive(w: World, p: Player, out: Input) {
    const v = w.vehicles.find(v => v.id === p.vehicle) as Vehicle
    const goal = this.goal
    const leave = () => {
      if (this.tap(w)) out.buttons |= Button.Use
      this.goal = null
      this.path = null
      this.noDriveUntil = w.tick + 12 * TICK_RATE
    }
    if (p.seat === 1) {
      // Riding along shoots. Get out when nobody drives, when there, or when it goes nowhere.
      if (flat(this.anchor, p.pos) > 2) { this.anchor = { ...p.pos }; this.anchorTick = w.tick }
      if (v.seats[0] === null || (goal && flat(p.pos, goal) < 12) || w.tick - this.anchorTick > TICK_RATE * 3) leave()
      return
    }
    const close = this.engaged && flat(p.pos, this.target!.pos) < 9
    if (!goal || flat(p.pos, goal) < 9 || v.hp < BUGGY.hp * 0.3 || (close && Math.hypot(v.vel.x, v.vel.z) < 8)) return leave()
    // Wait a moment for a teammate who is close enough to hop in.
    if (w.tick - this.boarded < TICK_RATE && v.seats[1] === null && p.team !== 0
      && w.players.some(q => q !== p && q.bot && q.alive && q.team === p.team && q.vehicle === null && flat(q.pos, v.pos) < 14)) {
      this.anchorTick = w.tick
      return
    }
    const next = this.waypoint(w, p.pos, goal)
    const turn = wrap(yawTo(next.x - p.pos.x, next.z - p.pos.z) - v.yaw)
    const speed = Math.hypot(v.vel.x, v.vel.z)
    if (flat(this.anchor, p.pos) > 2) { this.anchor = { ...p.pos }; this.anchorTick = w.tick; this.stuck = 0 }
    else if (w.tick - this.anchorTick > TICK_RATE * 0.8) {
      this.anchorTick = w.tick
      if (++this.stuck > 1) { this.wedged = v.id; return leave() }
      this.reversing = w.tick + TICK_RATE * 0.7
    }
    if (w.tick < this.reversing) { out.moveZ = -1; out.moveX = turn > 0 ? 1 : -1 }
    else {
      // Clumsy driving: full throttle unless the corner is sharp.
      out.moveX = clamp(-turn * 2, -1, 1)
      out.moveZ = Math.abs(turn) > 1 && speed > 7 ? -0.3 : Math.abs(turn) > 0.6 ? 0.45 : 0.85
    }
    this.heading = v.yaw
  }

  // ---- aim and guns ----

  private aim(w: World, p: Player, out: Input) {
    const t = this.target
    let yaw = this.heading, pitch = 0
    const eye = eyeOf(p)
    if (this.engaged) {
      const q = w.players.find(q => q.id === t!.id)!
      const at = { x: q.pos.x, y: q.pos.y + (q.sliding ? 0.7 : 1.05), z: q.pos.z }
      const d = Math.hypot(at.x - eye.x, at.z - eye.z)
      if (p.weapon === 'rocket') {
        // Aim at the feet, a bit ahead of where they are going.
        const flight = d / ROCKET.speed * 0.7
        at.x += q.vel.x * flight; at.z += q.vel.z * flight; at.y = q.pos.y + 0.3
      }
      yaw = yawTo(at.x - eye.x, at.z - eye.z)
      pitch = Math.atan2(at.y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z))
      if (w.tick >= this.errUntil) {
        const tracked = (w.tick - t!.since) / TICK_RATE
        // Harder to hold on something crossing the view or while jumping about.
        const moving = 1 + Math.min(1, Math.hypot(q.vel.x, q.vel.z) / 12) + (p.grounded ? 0 : 0.6)
        const size = this.skill.error * moving * (1 + this.skill.wild * Math.exp(-tracked / this.skill.settle))
        this.errYaw = (this.random() + this.random() - 1) * size * 1.6
        this.errPitch = (this.random() + this.random() - 1) * size * 0.9
        this.errUntil = w.tick + 5 + Math.floor(this.random() * 6)
      }
      yaw += this.errYaw
      pitch += this.errPitch
    } else if (t && w.tick - t.tick < 3 * TICK_RATE && p.vehicle === null) {
      yaw = yawTo(t.pos.x - eye.x, t.pos.z - eye.z)
    } else if (w.tick < this.alarm) {
      // Hurt by someone unseen: swing round to look.
      yaw = this.yaw + 2 * this.strafe
    }
    const max = this.skill.turn
    this.spin = clamp(this.spin + (wrap(yaw - this.yaw) * STIFF - this.spin * DAMP) * DT, -max, max)
    this.tilt = clamp(this.tilt + ((pitch - this.pitch) * STIFF - this.tilt * DAMP) * DT, -max, max)
    this.yaw = wrap(this.yaw + this.spin * DT)
    this.pitch = clamp(this.pitch + this.tilt * DT, -1.5, 1.5)

    // Keep the chosen heading over the ground even though the view just turned.
    const sin0 = Math.sin(out.yaw), cos0 = Math.cos(out.yaw)
    if (p.vehicle === null && (out.moveX || out.moveZ)) {
      const dx = -sin0 * out.moveZ + cos0 * out.moveX, dz = -cos0 * out.moveZ - sin0 * out.moveX
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
      out.moveZ = -dx * sin - dz * cos
      out.moveX = dx * cos - dz * sin
    }
    out.yaw = this.yaw
    out.pitch = this.pitch
  }

  private wanted(p: Player, d: number): WeaponId {
    const has = (k: WeaponId) => (p.ammo[k] ?? 0) > 0
    if (has('shotgun') && d < 11) return 'shotgun'
    if (has('sniper') && d > 35) return 'sniper'
    if (has('rocket') && d > 9 && d < 45) return 'rocket'
    return 'rifle'
  }

  private weapons(w: World, p: Player, out: Input) {
    if (p.vehicle !== null && p.seat === 0) return
    const t = this.target
    const def = WEAPONS[p.weapon]
    const left = p.ammo[p.weapon] ?? 0
    const d = t ? flat(p.pos, t.pos) : 20
    const want = this.wanted(p, d)
    if (want !== p.weapon && w.tick >= this.swapAt) {
      // One cycle press at a time, until the right gun is in hand.
      if (this.tap(w)) out.buttons |= Button.Next
      this.swapAt = w.tick + 6
      return
    }
    if (!this.engaged) {
      if (!p.reloading && left < def.mag && (left === 0 || (!t?.visible && left < def.mag * 0.6)) && this.tap(w)) out.buttons |= Button.Reload
      return
    }
    const long = d > (p.weapon === 'shotgun' ? 20 : 25)
    if (long && p.weapon !== 'rocket') out.buttons |= Button.Aim
    if (d > def.range) return
    const q = w.players.find(q => q.id === t!.id)!
    const eye = eyeOf(p), to = { x: q.pos.x - eye.x, y: q.pos.y + 1 - eye.y, z: q.pos.z - eye.z }
    const len = Math.hypot(to.x, to.y, to.z) || 1
    const dir = aimDir(this.yaw, this.pitch)
    const off = Math.acos(clamp((dir.x * to.x + dir.y * to.y + dir.z * to.z) / len, -1, 1))
    // Pulls the trigger when it looks about right, not when it is exact.
    if (off > Math.atan(1.1 / len) + this.skill.error * 2) return
    if (p.weapon === 'rocket' && rayWorld(w.map, eye, dir, ROCKET.radius + 1) <= ROCKET.radius) return
    if (def.auto) {
      if (w.tick >= this.restUntil && w.tick >= this.burstUntil) {
        const burst = d < 12 ? 0.5 + this.random() * 0.7 : 0.2 + this.random() * 0.35
        this.burstUntil = w.tick + Math.round(burst * TICK_RATE)
        this.restUntil = this.burstUntil + Math.round(this.between(this.skill.pause) * TICK_RATE)
      }
      if (w.tick < this.burstUntil) out.buttons |= Button.Fire
    } else {
      // Single shots need a fresh click each time.
      this.trigger = !this.trigger && w.tick >= this.restUntil
      if (this.trigger) {
        out.buttons |= Button.Fire
        this.restUntil = w.tick + Math.round((def.interval + this.between(this.skill.pause) * 0.5) * TICK_RATE)
      }
    }
  }
}
