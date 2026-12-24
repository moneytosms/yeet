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
type Why = 'roam' | 'hunt' | 'health' | 'gun' | 'cover' | 'objective' | 'buggy'
interface Goal { x: number; z: number; why: Why; until: number }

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
    this.shoveUntil = this.reversing = this.coverRest = this.swapAt = 0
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

  private get engaged() {
    return this.target !== null && this.target.visible && this.world!.tick >= this.target.ready
  }

  // ---- decisions ----

  private setGoal(w: World, x: number, z: number, why: Why, seconds: number) {
    if (this.goal?.why === why && Math.hypot(this.goal.x - x, this.goal.z - z) < 4) return
    this.goal = { x, z, why, until: w.tick + seconds * TICK_RATE }
    this.repathAt = 0
  }

  private decide(w: World, p: Player) {
    const zone = w.objective.zone
    if (zone && Math.hypot(p.pos.x - zone.x, p.pos.z - zone.z) > zone.radius * 0.85) {
      this.cover = null
      this.setGoal(w, zone.x, zone.z, 'objective', 4)
      return
    }
    if (this.goal && (w.tick >= this.goal.until || (flat(p.pos, this.goal) < 1.5 && this.goal.why !== 'buggy' && this.goal.why !== 'cover'))) {
      this.goal = null
      this.cover = null
    }
    if (this.goal?.why === 'buggy') return

    const carrying = w.objective.flags?.some(f => f.carrier === p.id)
    // Hurt: fetch health, or get out of sight.
    if (p.hp < this.me.caution && !carrying) {
      const heal = this.closest(w, p, 'health', 45)
      if (heal) { this.cover = null; this.setGoal(w, heal.x, heal.z, 'health', 8); return }
      if (this.goal?.why === 'cover') return
      if (this.target && p.vehicle === null && w.tick >= this.coverRest) {
        this.cover ??= { tries: 0, turn: this.random() * 6.3 }
        if (this.findCover(w, p, this.target.pos)) return
      }
    }
    if (p.hp < 70) {
      const heal = this.closest(w, p, 'health', this.engaged ? 10 : 30)
      if (heal) { this.setGoal(w, heal.x, heal.z, 'health', 8); return }
    }
    if (this.objective(w, p)) return

    if (this.target) {
      // Keep the last seen place as the goal; combat footwork takes over while the enemy is in view.
      this.setGoal(w, this.target.pos.x, this.target.pos.z, 'hunt', 5)
      return
    }
    const gun = this.closest(w, p, 'gun', 45)
    if (gun) { this.setGoal(w, gun.x, gun.z, 'gun', 10); return }
    if (!this.goal) this.roam(w, p)
  }

  private closest(w: World, p: Player, want: 'health' | 'gun', within: number): Vec3 | null {
    let best: Vec3 | null = null, near = within
    for (const k of w.pickups) {
      if (!k.available) continue
      if (want === 'health' ? k.kind !== 'health' : k.kind === 'health' || (p.ammo[k.kind] ?? 0) > 0) continue
      const d = flat(p.pos, k.pos)
      if (d < near && this.nav.reachable(this.nav.cell(k.pos.x, k.pos.z))) { near = d; best = k.pos }
    }
    return best
  }

  /** Goals from the mode. True when one was set. */
  private objective(w: World, p: Player): boolean {
    const { hill, flags } = w.objective
    if (hill) {
      if (this.goal?.why !== 'objective' || Math.hypot(this.goal.x - hill.pos.x, this.goal.z - hill.pos.z) > hill.radius) {
        const a = this.random() * 6.3, r = Math.sqrt(this.random()) * hill.radius * 0.75
        this.setGoal(w, hill.pos.x + Math.cos(a) * r, hill.pos.z + Math.sin(a) * r, 'objective', 3)
      }
      return true
    }
    if (flags && p.team) {
      const own = flags[p.team - 1], theirs = flags[2 - p.team], home = w.map.flags[p.team - 1]
      let to: Vec3 = theirs.pos
      if (theirs.carrier === p.id) to = home
      else if (!own.home) to = own.pos
      else if (this.me.defender) {
        if (this.goal?.why === 'objective') return true
        const a = this.random() * 6.3
        to = { x: home.x + Math.cos(a) * 8, y: home.y, z: home.z + Math.sin(a) * 8 }
      }
      this.setGoal(w, to.x, to.z, 'objective', 3)
      return true
    }
    return false
  }

  /** Somewhere worth a look: a spawn, a pickup or any open ground. */
  private roam(w: World, p: Player) {
    const zone = w.objective.zone
    for (let n = 0; n < 8; n++) {
      const roll = this.random()
      const list = roll < 0.4 ? w.map.spawns : roll < 0.6 ? w.map.pickups : null
      const at: { x: number; z: number } | undefined = list?.length
        ? list[Math.floor(this.random() * list.length)].pos
        : this.nav.point(this.nav.cells[Math.floor(this.random() * this.nav.cells.length)] ?? 0)
      if (flat(p.pos, at) < 12 || (zone && Math.hypot(at.x - zone.x, at.z - zone.z) > zone.radius * 0.8)) continue
      this.setGoal(w, at.x, at.z, 'roam', 25)
      return
    }
    this.setGoal(w, zone?.x ?? 0, zone?.z ?? 0, 'roam', 6)
  }

  /** A long walk with an empty buggy nearby: maybe take it. */
  private maybeDrive(w: World, p: Player) {
    const to = this.goal
    if (!to || to.why === 'cover' || this.engaged || p.vehicle !== null || w.tick < this.noDriveUntil || flat(p.pos, to) < 30) return
    const v = w.vehicles.find(v => v.alive && !v.seats[0] && !v.seats[1] && flat(p.pos, v.pos) < 22)
    if (!v) return
    // Ask once in a while, not every tick.
    this.noDriveUntil = w.tick + 6 * TICK_RATE
    if (this.random() > this.me.driver) return
    this.goal = { x: to.x, z: to.z, why: 'buggy', until: w.tick + 20 * TICK_RATE }
    this.repathAt = 0
  }

  /** Tries a couple of nearby spots a tick until one is out of the threat's sight. */
  private findCover(w: World, p: Player, threat: Vec3): boolean {
    const c = this.cover!
    for (let n = 0; n < 2; n++) {
      if (c.tries >= 32) { this.cover = null; this.coverRest = w.tick + 4 * TICK_RATE; return false }
      const r = 3 + (c.tries >> 3) * 3, a = c.turn + (c.tries & 7) * 0.785
      c.tries++
      const cell = this.nav.cell(p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r)
      if (!this.nav.reachable(cell) || Math.abs(this.nav.floor[cell] - p.pos.y) > 2) continue
      const spot = this.nav.point(cell)
      if (canSee(w.map, eyeOf({ pos: threat }), { x: spot.x, y: spot.y + 1.2, z: spot.z })) continue
      this.setGoal(w, spot.x, spot.z, 'cover', 4)
      // Do not live behind the same rock.
      this.coverRest = w.tick + 8 * TICK_RATE
      return true
    }
    return false
  }

  // ---- movement ----

  /** The next spot to head for on the way to (x, z). Searches a little each tick. */
  private waypoint(w: World, pos: Vec3, x: number, z: number): { x: number; z: number; cell: number } {
    const nav = this.nav, end = nav.nearest(x, z)
    if (!this.search.busy && (w.tick >= this.repathAt || !this.path?.length && end !== this.pathFor)) {
      this.search.start(nav.nearest(pos.x, pos.z), end)
      this.pathFor = end
      this.repathAt = w.tick + 4 * TICK_RATE
    }
    if (this.search.busy) {
      const found = this.search.work(SEARCH_BUDGET, this.avoid)
      if (found) this.path = found
    }
    const path = this.path
    if (!path?.length) return { x, z, cell: end }
    // Drop what is behind, then cut across open ground.
    let from = 0
    for (let k = 0; k < Math.min(8, path.length); k++) if (Math.hypot(nav.x(path[k]) - pos.x, nav.z(path[k]) - pos.z) < 1.1) from = k + 1
    if (from) path.splice(0, from)
    if (!path.length) return { x, z, cell: end }
    for (let k = Math.min(6, path.length - 1); k > 0; k--)
      if (nav.straight(pos.x, pos.z, path[k])) return { x: nav.x(path[k]), z: nav.z(path[k]), cell: path[k] }
    return { x: nav.x(path[0]), z: nav.z(path[0]), cell: path[0] }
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
    const errand = goal && (goal.why === 'cover' || goal.why === 'health' || goal.why === 'buggy' || (goal.why === 'objective' && flat(p.pos, goal) > 4))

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
      jump = this.random() < this.me.jumpy * DT
    } else if (goal) {
      const next = this.waypoint(w, p.pos, goal.x, goal.z)
      dx = next.x - p.pos.x; dz = next.z - p.pos.z
      const len = Math.hypot(dx, dz)
      if (len > 0.3) { dx /= len; dz /= len } else { dx = dz = 0 }
      sprint = goal.why !== 'objective' || flat(p.pos, goal) > 8
      const ahead = this.nav.cell(p.pos.x + dx * 1.1, p.pos.z + dz * 1.1)
      jump = this.nav.floor[ahead] - p.pos.y > PLAYER.step || this.nav.hop[ahead] === 1
      // In the sea: keep hopping towards shore.
      if (w.map.waterY - p.pos.y > 0.5) jump = true
      if (goal.why === 'buggy') this.board(w, p, out)
    }

    // Standing still too long, for whatever reason: hop, step aside and think again.
    if (flat(this.anchor, p.pos) > 1.2) { this.anchor = { ...p.pos }; this.anchorTick = w.tick; this.stuck = 0 }
    else if (w.tick - this.anchorTick > TICK_RATE * 1.2) {
      this.anchorTick = w.tick
      this.stuck++
      this.shoveUntil = w.tick + Math.round((0.4 + this.random() * 0.5) * TICK_RATE)
      this.shoveYaw = this.random() * 6.3
      for (let n = 0; n < 8; n++) {
        const open = this.nav.safe(p.pos.x + Math.cos(this.shoveYaw) * 2, p.pos.z + Math.sin(this.shoveYaw) * 2, p.pos.y)
        if (open) break
        this.shoveYaw += 0.785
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

  private board(w: World, p: Player, out: Input) {
    const v = w.vehicles.find(v => v.alive && !v.seats[0] && flat(p.pos, v.pos) < 20)
    if (!v) { this.goal = null; this.noDriveUntil = w.tick + 15 * TICK_RATE; return }
    // Head for the buggy first; the trip comes after.
    const d = flat(p.pos, v.pos)
    const next = d < 5 ? v.pos : this.waypoint(w, p.pos, v.pos.x, v.pos.z)
    const dx = next.x - p.pos.x, dz = next.z - p.pos.z, len = Math.hypot(dx, dz) || 1
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    this.heading = yawTo(dx, dz)
    out.moveZ = -(dx / len) * sin - (dz / len) * cos
    out.moveX = (dx / len) * cos - (dz / len) * sin
    if (d < 2.9 && this.tap(w)) out.buttons |= Button.Use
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
      this.noDriveUntil = w.tick + 20 * TICK_RATE
    }
    if (p.seat === 1) {
      // Riding along shoots; with nobody driving, get out.
      if (v.seats[0] === null) leave()
      return
    }
    const close = this.engaged && flat(p.pos, this.target!.pos) < 9
    if (!goal || flat(p.pos, goal) < 9 || v.hp < BUGGY.hp * 0.3 || (close && Math.hypot(v.vel.x, v.vel.z) < 8)) return leave()
    const next = this.waypoint(w, p.pos, goal.x, goal.z)
    const turn = wrap(yawTo(next.x - p.pos.x, next.z - p.pos.z) - v.yaw)
    const speed = Math.hypot(v.vel.x, v.vel.z)
    if (flat(this.anchor, p.pos) > 2) { this.anchor = { ...p.pos }; this.anchorTick = w.tick; this.stuck = 0 }
    else if (w.tick - this.anchorTick > TICK_RATE) {
      this.anchorTick = w.tick
      if (++this.stuck > 1) return leave()
      this.reversing = w.tick + TICK_RATE * 0.8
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
