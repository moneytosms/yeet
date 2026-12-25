// One bot: looks, remembers, decides where to go, moves, aims and shoots. It only ever returns an Input.
import { BOLD, highBand, meeting, PLANS } from './plans.ts'
import { peril } from '../boss.ts'
import { BUGGY, CARRY, CLASSES, DT, FOES, ROCKET, SCOPE, TICK_RATE, WEAPONS } from '../constants.ts'
import { keyOf } from '../foes.ts'
import { lowOn, pickupInReach } from '../guns.ts'
import { INFECTED_TEAM, lag } from '../modes/infection.ts'
import { baseOf } from '../pitches.ts'
import { random } from '../rng.ts'
import { baseMap } from '../space.ts'
import { aimDir, canSee, eyeOf, rayWorld, type Bot, type MovingPlayer, type World } from '../sim.ts'
import { Button, type Input, type Player, type Vec3, type Vehicle, type WeaponId } from '../types.ts'
import { Builder } from './builder.ts'
import { flat, Legs, still, wrap, yawTo, type Move } from './legs.ts'
import { persona, SKILLS, type Difficulty, type Persona, type Skill } from './skill.ts'
import { CALL, huddleFor, type Huddle, type Job } from './team.ts'

/** Ticks between looks around, and between decisions. Bots take turns. */
const LOOK_EVERY = 3
const MEMORY = 6 * TICK_RATE
/** Spring and damping of the aim. Under-damped, so a flick goes a little past. */
const STIFF = 90
const DAMP = 11
/** Flight of a thrown duck: speed, upward speed, gravity. */
const LOB = { speed: 21, lift: 3, gravity: 18 }

/** Something to shoot at: an enemy, or a decoy or turret of theirs, whose ids are negative. Wind-up ducks have ids from DUCKS down, and `up` says how high to aim. */
interface Foe { id: number; pos: Vec3; vel: Vec3; low: boolean; ammo: number; up?: number; worth?: number }
const DUCKS = -1e6
/** What the bot knows about one foe. */
interface Memory {
  id: number
  /** Where last seen or heard. */
  pos: Vec3
  tick: number
  visible: boolean
  /** Tick it may act on this foe. */
  ready: number
  /** Tick this unbroken sighting began. */
  since: number
}
/**
 * 'flag' must be touched, 'zone' must be obeyed, 'post' is a spot to hold on purpose, 'ride' is the other seat of a buggy,
 * 'revenge' follows one enemy anywhere, 'flank' is a way round to a target's side.
 */
type Why = 'roam' | 'hunt' | 'health' | 'gun' | 'cover' | 'objective' | 'flag' | 'zone' | 'post' | 'buggy' | 'ride' | 'revenge' | 'flank' | 'friend' | 'flee'
interface Goal extends Vec3 { why: Why; until: number }
/** On the way to a buggy, or in it: nothing else changes the plan. */
const trip = (g: Goal | null) => g?.why === 'buggy' || g?.why === 'ride'
/** Goals worth running for past an enemy. */
const ERRANDS: Why[] = ['cover', 'health', 'flag', 'zone', 'buggy', 'ride', 'flee', 'flank']

/** How gladly each found gun is carried: a better one is worth a swap. */
const WORTH: Record<WeaponId, number> = { rocket: 6, duck: 6, blower: 5, sniper: 4, lmg: 4, shotgun: 4, burst: 3, rifle: 3, smg: 2, pistol: 1, claws: 0, bonk: 0 }

const NOWHERE: Vec3 = { x: 0, y: 0, z: 0 }
const far = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
/** Rounds left for a gun, in it and in the pocket. */
const stock = (p: Player, k: WeaponId) => p.ammo[k] === undefined ? 0 : p.ammo[k] + (p.spare[k] ?? Infinity)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))


export class Brain implements Bot {
  private readonly dice: { rng: number }
  private readonly skill: Skill
  readonly me: Persona
  private legs!: Legs
  private w!: World
  private team!: Huddle
  private job!: Job
  private map: World['map'] | null = null
  private readonly builder = new Builder(() => this.random())
  private seq = 0
  private alive = false
  private last: Vec3 = NOWHERE
  private hp = 0
  private alarm = 0

  private foes: Foe[] = []
  private memory = new Map<number, Memory>()
  private heard = new Map<number, number>()
  private target: Memory | null = null
  /** Everyone's kills at the last tick, to tell who got us. */
  private tally = new Map<number, number>()
  private nemesis = 0
  /** Enough others shoot at this one already. */
  private barred = false
  /** 0 to 1, new with every life: which of its likings it gives in to. */
  private mood = 0
  private self = 0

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
  private swapAt = 0
  /** Shots from this spot. */
  private shots = 0
  private rounds = 0

  private goal: Goal | null = null
  private strafe = 1
  private strafeUntil = 0
  private cover: { tries: number; turn: number } | null = null
  private coverRest = 0
  private flankRest = 0
  private noDriveUntil = 0
  private reversing = 0
  /** Tick it got behind the wheel. */
  private boarded = 0
  /** Carrying a flag, or going for one. */
  private running = false
  /** A buggy that would not move. */
  private wedged = 0
  private driveAt = 0
  private driveFrom: Vec3 = NOWHERE
  private driveStuck = 0
  /** Where the driving got stuck first. */
  private snag: Vec3 = { x: 0, y: 0, z: 0 }
  /** Where to look with nobody about. */
  private heading = 0
  private danceUntil = 0
  private stuntAt = 0
  /** At the spot it is meant to hold. */
  private posted = false
  /** Where it has been for a while, how often it had to get away from there, and the way out. */
  private pin: { at: Vec3; tick: number; tries: number } = { at: NOWHERE, tick: 0, tries: 0 }
  private out: { yaw: number; until: number } | null = null
  /** Standing still on purpose. */
  holding = false
  /** The pickup it is close to, and those it gave up on. */
  private chase: { at: Vec3; since: number } | null = null
  private spurned: { at: Vec3; until: number }[] = []

  constructor(seed: number, d: Difficulty) {
    this.dice = { rng: seed | 0 }
    this.skill = SKILLS[d]
    this.me = persona(seed, () => this.random())
  }

  /** What it is up to, for tests. */
  get doing() { return `${this.goal?.why ?? 'nothing'}${this.legs.ride ? ` by ${this.legs.ride.special.way}` : ''}${this.engaged ? ' fighting' : ''}` }

  private random() { return random(this.dice) }
  private between([lo, hi]: [number, number]) { return lo + this.random() * (hi - lo) }
  /** True about `n` times a second. */
  private often(n: number) { return this.random() < n * DT }

  think(w: World, id: number): Input {
    const p = w.players.find(p => p.id === id)
    const out: Input = { seq: ++this.seq, moveX: 0, moveZ: 0, yaw: this.yaw, pitch: this.pitch, buttons: 0, viewTick: w.tick }
    if (!p) return out
    this.w = w
    this.self = id
    this.team = huddleFor(w)
    this.team.listen(w)
    this.team.join(id, this.me)
    if (this.map !== baseMap(w.map)) {
      this.map = baseMap(w.map)
      this.legs = new Legs(w, { ways: this.me.ways, hook: 1, danger: new Map(), crowd: new Map(), salt: 0, drive: false, zone: null }, () => this.random())
      this.alive = false
    }
    if (!p.alive) {
      if (this.alive) this.died(w, p)
      this.alive = false
      return out
    }
    // A new life, or a new match: forget what the last one was doing.
    if (!this.alive || (p.vehicle === null && far(p.pos, this.last) > 8)) this.reset(w, p)
    this.alive = true
    this.last = { ...p.pos }
    if (p.hp < this.hp) this.alarm = w.tick + TICK_RATE * 2
    this.hp = p.hp
    this.watchKills(w, p)
    // Running for a flag beats trading shots across the map.
    this.running = this.carrying(w, p) || this.goal?.why === 'flag'
    this.legs.taste.zone = w.objective.zone ?? null

    const turn = (w.tick + id) % LOOK_EVERY
    if (turn === 2) { this.team.way(id, this.legs.lane); this.legs.taste.crowd = this.team.crowd(w, p) }
    if (turn === 0) this.look(w, p)
    this.target = this.pickTarget(w, p)
    if (w.build) this.builder.sense(w, p, this.target && !this.target.visible && w.tick - this.target.tick < 2.5 * TICK_RATE ? this.target.pos : null)
    if (turn === 1) { this.decide(w, p); this.maybeDrive(w, p) }

    const move = still()
    this.holding = false
    if (p.vehicle !== null) this.drive(w, p, move, out)
    else { this.walk(w, p, move); this.getAway(w, p, move) }
    if (w.build && p.vehicle === null && !this.legs.busy) this.builder.steer(w, p, move)
    this.aim(w, p, move)
    this.press(p, move, out)
    this.weapons(w, p, out)
    if (p.vehicle === null) this.ability(w, p, out)
    if (w.build && !this.legs.busy) {
      const built = this.builder.build(w, p, this.yaw, w.tick > this.alarm - TICK_RATE * 1.5, this.target?.pos ?? null, this.goal)
      if (built) out.buttons = (out.buttons & ~Button.Fire) | built
    }
    return out
  }

  /** Turns a wish to move into stick and buttons, seen from where the bot looks. */
  private press(p: Player, move: Move, out: Input) {
    out.yaw = this.yaw; out.pitch = this.pitch
    out.buttons |= move.buttons
    if (p.vehicle !== null) return
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    out.moveZ = -move.dx * sin - move.dz * cos
    out.moveX = move.dx * cos - move.dz * sin
    if (move.sprint && out.moveZ > 0.3) out.buttons |= Button.Sprint
    if (move.jump && p.grounded) out.buttons |= Button.Jump
  }

  private reset(w: World, p: Player) {
    this.memory.clear()
    this.heard.clear()
    this.target = null
    this.goal = null
    this.cover = null
    this.legs.reset(w, p)
    this.builder.reset()
    this.yaw = this.heading = p.yaw
    this.pitch = this.spin = this.tilt = 0
    this.hp = p.hp
    this.alarm = this.shots = this.driveStuck = 0
    this.pin = { at: { ...p.pos }, tick: w.tick, tries: 0 }
    this.out = null
    this.reversing = this.coverRest = this.swapAt = this.boarded = this.noDriveUntil = this.flankRest = this.danceUntil = 0
    this.burstUntil = this.restUntil = 0
    this.stuntAt = w.tick + this.me.stunts * this.random() * TICK_RATE
    this.mood = this.random()
    this.barred = false
  }

  /** Remembers who did it, and stays away from the place next time. */
  private died(w: World, p: Player) {
    const { taste, nav } = this.legs, near = nav.nearest(p.pos.x, p.pos.z, p.pos.y)
    for (const [r, v] of taste.danger) if (v < 8) taste.danger.delete(r); else taste.danger.set(r, v * 0.7)
    taste.danger.set(nav.region[near], 60)
    for (const o of nav.out[nav.region[near]]) taste.danger.set(o.to, Math.max(25, taste.danger.get(o.to) ?? 0))
    const killer = w.players.find(q => q !== p && q.kills > (this.tally.get(q.id) ?? 0))
    if (killer && killer.team !== (p.team || -1) && this.random() < this.me.grudge) this.nemesis = killer.id
    for (const q of w.players) this.tally.set(q.id, q.kills)
  }

  private watchKills(w: World, p: Player) {
    if (p.kills > (this.tally.get(p.id) ?? 0)) {
      const even = this.nemesis !== 0 && !w.players.find(q => q.id === this.nemesis)?.alive
      if (even) this.nemesis = 0
      // Some cannot help themselves.
      if (even || this.random() < this.me.tricks * 0.9) this.danceUntil = w.tick + 1.4 * TICK_RATE
    }
    for (const q of w.players) this.tally.set(q.id, q.kills)
  }

  // ---- senses ----

  private look(w: World, p: Player) {
    const eye = eyeOf(p), scoped = (WEAPONS[p.weapon].zoom ?? 1) >= SCOPE
    const { beast } = this
    this.foes = []
    for (const q of w.players) if (q !== p && q.alive && (p.team === 0 || q.team !== p.team))
      this.foes.push({ id: q.id, pos: q.pos, vel: q.vel, low: q.sliding, ammo: q.ammo[q.weapon] ?? 0 })
    for (const g of w.gadgets) if ((g.kind === 'decoy' || g.kind === 'turret') && g.owner !== p.id && (g.team === 0 || g.team !== p.team))
      this.foes.push({ id: -g.id, pos: g.pos, vel: NOWHERE, low: g.kind === 'turret', ammo: 0 })
    if (w.foes.length) {
      const near = w.foes.filter(f => f.kind === 'boss' || far(f.pos, p.pos) < 60).sort((a, b) => far(a.pos, p.pos) - far(b.pos, p.pos)).slice(0, 9)
      for (const f of near) {
        if (f.kind !== 'boss') { this.foes.push({ id: DUCKS - f.id, pos: f.pos, vel: f.vel, worth: f.kind === 'nest' ? 9 : 0, low: f.kind !== 'gunner' && f.kind !== 'roller', ammo: 0, up: FOES[f.kind].height * 0.6 }); continue }
        // The key when it can be seen from here, else its big round belly.
        const key = keyOf(f), behind = (p.pos.x - f.pos.x) * Math.sin(f.yaw) + (p.pos.z - f.pos.z) * Math.cos(f.yaw) > 2
        this.foes.push({ id: DUCKS - f.id, pos: behind ? { ...key, y: key.y - 1.2 } : f.pos, vel: NOWHERE, low: false, ammo: 0, up: behind ? 1.2 : 3 })
      }
    }
    for (const q of this.foes) {
      const d = far(q.pos, p.pos), known = this.memory.get(q.id)
      const range = q.id <= DUCKS ? 70 : q.id < 0 ? 35 : scoped ? this.skill.scope : this.skill.sight
      const off = Math.abs(wrap(yawTo(q.pos.x - p.pos.x, q.pos.z - p.pos.z) - this.yaw))
      // In front, very close, already being watched, or looked for after getting hurt.
      const noticed = d < range && (off < this.skill.fov || d < 5 || known?.visible || w.tick < this.alarm)
      const seen = noticed && (canSee(w.map, eye, { x: q.pos.x, y: q.pos.y + (q.up ?? (q.low ? 0.7 : 1.1)), z: q.pos.z }) || (!q.low && canSee(w.map, eye, eyeOf(q))))
      if (seen) {
        const fresh = !known || !known.visible
        // Someone only just lost is picked up again faster.
        const delay = this.between(this.skill.react) * (known && w.tick - known.tick < TICK_RATE ? 0.6 : 1)
        this.memory.set(q.id, {
          id: q.id, pos: { ...q.pos }, tick: w.tick, visible: true,
          ready: fresh ? w.tick + Math.round(delay * TICK_RATE) : known.ready,
          since: fresh ? w.tick : known.since,
        })
        if (fresh) this.errUntil = 0
        if (q.id > 0) this.team.call(w, p, q.id, q.pos)
      } else {
        if (known) known.visible = false
        // Gunfire gives away a rough place, and so do running feet close by. The infected have sharp ears.
        const before = this.heard.get(q.id), steps = d < (10 + 8 * this.skill.wits) * (beast ? 3 : 1) && !q.low && Math.hypot(q.vel.x, q.vel.z) > 7
        if (steps || (before !== undefined && q.ammo < before && d < 30 + 25 * this.skill.wits)) {
          const blur = 3 + d * 0.15
          // A guess is kept until the noise plainly comes from elsewhere: a new one every look makes the eyes twitch.
          const pos = known && far(known.pos, q.pos) < blur ? known.pos : { x: q.pos.x + (this.random() - 0.5) * blur, y: q.pos.y, z: q.pos.z + (this.random() - 0.5) * blur }
          this.memory.set(q.id, { id: q.id, pos, tick: w.tick, visible: false, ready: w.tick, since: w.tick })
        }
      }
      this.heard.set(q.id, q.ammo)
    }
    // Mates nearby point people out, and with their last breath whoever got them.
    const told = (id: number, pos: Vec3, tick: number) => {
      const known = this.memory.get(id)
      if (!known || (!known.visible && tick - known.tick > TICK_RATE / 2)) this.memory.set(id, { id, pos: { ...pos }, tick, visible: false, ready: w.tick, since: w.tick })
    }
    for (const [id, c] of this.team.called(w, p)) told(id, c.pos, c.tick)
    for (const f of this.team.fallen) if (f.team === p.team && far(f.pos, p.pos) < CALL) {
      const shot = this.team.shots.get(f.by)
      if (shot && f.tick - shot.tick < TICK_RATE) told(f.by, shot.pos, f.tick)
    }
    for (const m of this.memory.values()) if (w.tick - m.tick > MEMORY || !this.foes.some(q => q.id === m.id)) this.memory.delete(m.id)
  }

  private foe(id: number): Foe | undefined { return this.foes.find(q => q.id === id) }

  /** The foe that matters most: seen beats remembered, near beats far, and it sticks with the current one. */
  private pickTarget(w: World, p: Player): Memory | null {
    const ball = w.objective.ball
    const myBallDist = ball ? far(p.pos, ball.pos) : Infinity
    let best: Memory | null = null, top = -Infinity
    for (const m of this.memory.values()) {
      if (m.id > 0 && !w.players.some(q => q.id === m.id && q.alive)) continue
      // Duck ball: only shoot enemies within 12 m AND nearer the ball than we are.
      if (ball && (far(p.pos, m.pos) > 12 || far(m.pos, ball.pos) >= myBallDist)) continue
      let score = (m.visible && w.tick >= m.ready ? 100 : 0) + (m.id === this.target?.id ? 12 : 0)
        - far(p.pos, m.pos) * 0.5 - (w.tick - m.tick) / TICK_RATE * 4
      if (m.id < 0 && m.id > DUCKS) score -= 15
      if (m.id <= DUCKS) score += this.foe(m.id)?.worth ?? 0
      if (m.id === this.nemesis) score += 60
      // One each, before two on one. Nobody joins a crowd around a person.
      const others = this.team.on(w, m.id, p.id)
      if (p.weapon !== 'claws') score -= others * 14 + (others >= this.gang && w.players.some(q => q.id === m.id && !q.bot) ? 60 : 0)
      // A teammate just fell to this one: even the score.
      if (this.team.fallen.some(f => f.by === m.id && f.team === p.team)) score += 25
      if (score > top) { top = score; best = m }
    }
    return best
  }

  /** One of the infected. */
  private get beast() { return this.w.mode === 'infection' && this.w.players.some(q => q.id === this.self && q.team === INFECTED_TEAM) }

  /** Most bots that may shoot at one person: an easy room stays easy, whoever is in it. */
  private get gang() { return Math.min(this.skill.gang, SKILLS[this.w.skill].gang) }

  /** What it shoots at and since when: an enemy it sees, else a piece in its way. */
  private get prey(): { foe: Foe; since: number } | null {
    const foe = this.engaged ? this.foe(this.target!.id) : undefined, { mark, breach } = this.builder
    if (foe) return { foe, since: this.target!.since }
    return !this.engaged && mark ? { foe: { id: 0, pos: mark, vel: NOWHERE, low: false, ammo: 0 }, since: breach!.since } : null
  }

  /** Has someone to fight. On a flag run, only those who are close. */
  private get engaged() {
    const t = this.target
    return t !== null && t.visible && this.w.tick >= t.ready && !(this.running && far(this.last, t.pos) > 14)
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
    if (this.goal?.why === why && far(this.goal, { x, y, z }) < (why === 'flag' ? 1 : 4)) { this.goal.until = Math.max(this.goal.until, w.tick + 30); return }
    this.goal = { x, y, z, why, until: w.tick + seconds * TICK_RATE }
  }

  private carrying(w: World, p: Player) {
    return w.objective.flags?.some(f => f.carrier === p.id) === true
  }

  private decide(w: World, p: Player) {
    if (this.legs.busy) return
    const zone = w.objective.zone, { wits } = this.skill
    this.job = this.team.job(w, p)
    // Once heading in, go well in: footwork at the edge would otherwise jitter on the spot.
    if (zone && Math.hypot(p.pos.x - zone.x, p.pos.z - zone.z) > zone.radius * (this.goal?.why === 'zone' ? 0.6 : 0.85)) {
      this.cover = null
      if (!trip(this.goal) || Math.hypot(this.goal!.x - zone.x, this.goal!.z - zone.z) > zone.radius * 0.8)
        this.setGoal(w, { x: zone.x, y: w.map.heightAt(zone.x, zone.z), z: zone.z }, 'zone', 4)
      return
    }
    const g = this.goal
    if (g) {
      const there = flat(p.pos, g) < (g.why === 'flag' ? 0.8 : g.why === 'post' ? 3 : 1.6) && Math.abs(p.pos.y - g.y) < 2
      const stays = g.why === 'cover' || g.why === 'post' || trip(g)
      const left = zone && Math.hypot(g.x - zone.x, g.z - zone.z) > zone.radius * 0.9
      if ((g.why === 'post' && there ? w.tick >= g.until : w.tick >= g.until && !(g.why === 'post' && w.tick < g.until + 25 * TICK_RATE)) || (there && !stays) || left) {
        this.goal = null
        this.cover = null
        // Nobody where they were last seen: forget it, or have a look round the corner.
        const lost = this.target
        if (g.why === 'hunt' && there && lost && !lost.visible && flat(lost.pos, g) < 6) {
          this.memory.delete(lost.id)
          this.target = null
          const next = this.random() < wits ? this.beside(g, this.random() * 6.3) : null
          if (next) this.setGoal(w, next, 'roam', 4)
        }
      }
    }
    if (trip(this.goal)) return
    // Duck ball: think of the ball first; nobody roams for guns, health or revenge.
    if (w.objective.ball && p.team !== 0) { this.objective(w, p); return }
    // So near and yet so far: forget about a pickup it cannot get to.
    if (g && (g.why === 'gun' || g.why === 'health') && flat(p.pos, g) < 12) {
      if (!this.chase || far(this.chase.at, g) > 1) this.chase = { at: { x: g.x, y: g.y, z: g.z }, since: w.tick }
      else if (w.tick - this.chase.since > 7 * TICK_RATE) this.spurn(w)
    } else this.chase = null

    const carrying = this.carrying(w, p), full = CLASSES[p.cls].hp, t = this.target
    // Someone gets too close for comfort: time to be elsewhere (except melee infected who always chase).
    if (this.mood < this.me.wary && p.weapon !== 'claws' && !carrying && t && w.tick >= this.flankRest && (w.tick < this.alarm || (this.engaged && far(p.pos, t.pos) < 16))) {
      const to = this.refuge(p, t.pos)
      this.flankRest = w.tick + 12 * TICK_RATE
      if (to) { this.setGoal(w, to, 'flee', 7); if (this.random() < wits) this.stuntAt = w.tick; return }
    }
    if (this.goal?.why === 'flee') return
    // The infected fear nothing and need nothing.
    if (this.beast) { if (t) this.setGoal(w, t.pos, 'hunt', 5); else if (!this.goal) this.prowl(w, p); return }
    // Hurt: fetch health, or get out of sight.
    if (p.hp < this.me.caution && !carrying) {
      const heal = this.closest(w, p, ['health'], 45)
      if (heal) { this.cover = null; this.setGoal(w, heal, 'health', 10); return }
      if (this.goal?.why === 'cover') return
      if (t && p.vehicle === null && w.tick >= this.coverRest) {
        this.cover ??= { tries: 0, turn: this.random() * 6.3 }
        if (this.findCover(w, p, t.pos)) return
      }
    }
    // The clever ones reload behind something.
    if (p.reloading && t?.visible && !carrying && p.vehicle === null && w.tick >= this.coverRest && far(p.pos, t.pos) > 6 && this.random() < wits * 0.4) {
      this.cover ??= { tries: 0, turn: this.random() * 6.3 }
      if (this.findCover(w, p, t.pos)) return
    }
    // Health packs have rounds in them too.
    if (p.hp < full * 0.7 || this.short(p)) {
      const heal = this.closest(w, p, ['health'], carrying ? 8 : this.engaged ? 10 : 32)
      if (heal) { this.setGoal(w, heal, 'health', 10); return }
    }
    if (!carrying && this.heal(w, p)) return
    if (!carrying && this.job.kind === 'support' && this.follow(w, p, this.job.mate)) return
    const armed = (['rocket', 'duck', 'blower'] as const).some(k => stock(p, k) > 0)
    // Toys close by are worth a detour in any mode.
    if (!carrying && !this.engaged && !armed) {
      const toy = this.closest(w, p, ['rocket', 'duck', 'blower'], 14 + this.me.toys * (w.objective.hill || w.objective.flags ? 15 : 60))
      if (toy) { this.setGoal(w, toy, 'gun', 15); return }
    }
    if (this.nemesis && !carrying && !w.objective.hill && !w.objective.flags) {
      // As far as it knows where they are.
      const heard = this.team.heard(w, p, q => q.id === this.nemesis)[0], at = this.memory.get(this.nemesis)?.pos ?? (heard && this.vague(heard))
      if (this.goal?.why === 'revenge' && !this.memory.has(this.nemesis)) return
      if (at) { this.setGoal(w, at, 'revenge', 5); return }
    }
    if (this.objective(w, p)) return

    if (p.weapon !== 'claws' && (p.cls === 'sniper' || this.mood < this.me.high) && this.snipe(w, p, null)) return
    if (this.goal?.why === 'post') return
    if (t) {
      const q = w.players.find(q => q.id === t.id)
      if (this.goal?.why === 'flank') return
      if (q && w.tick >= this.flankRest && far(p.pos, t.pos) > 14 && far(p.pos, t.pos) < 60) {
        this.flankRest = w.tick + 8 * TICK_RATE
        const likes = Math.max(this.me.flank, p.cls === 'scout' ? 0.7 : 0, wits * 0.6, this.barred ? 1 : 0) * (0.3 + wits * 0.7)
        const to = this.random() < likes ? this.beside(t.pos, t.visible ? q.yaw : this.random() * 6.3) : null
        if (to) { this.setGoal(w, to, 'flank', 6); return }
      }
      // Keep the last seen place as the goal; combat footwork takes over while the enemy is in view.
      this.setGoal(w, t.pos, 'hunt', 5)
      return
    }
    const gun = p.cls === 'sniper' ? null : this.closest(w, p, ['shotgun', 'sniper', 'lmg', 'burst', 'rifle', 'smg'], w.map.radius >= 110 ? 14 : 25)
    if (gun) { this.setGoal(w, gun, 'gun', 10); return }
    if (!this.goal || this.goal.why === 'hunt') this.roam(w, p)
  }

  /** Hardly any rounds left for any of its guns. */
  private short(p: Player) { return p.guns.length > 0 && p.guns.every(g => lowOn(p, g)) }

  /** A medic goes to whoever is hurt nearby and lays the ring at their feet. True when on the way. */
  private heal(w: World, p: Player): boolean {
    if (p.cls !== 'medic' || !p.team || p.abilityWait > 2) return false
    let pal: Player | null = null, top = 40
    for (const q of w.players) {
      if (q === p || !q.alive || q.team !== p.team || q.vehicle !== null || q.hp > CLASSES[q.cls].hp * 0.7) continue
      const score = far(p.pos, q.pos) - (q.bot ? 0 : 12)
      if (score < top) { top = score; pal = q }
    }
    if (!pal) return false
    this.setGoal(w, pal.pos, 'friend', 1.5)
    return true
  }

  /** Stays around a teammate, a little ahead of where they go, or takes the other seat of their buggy. */
  private follow(w: World, p: Player, id: number): boolean {
    const m = w.players.find(q => q.id === id && q.alive), { nav } = this.legs
    if (!m) return false
    if (m.vehicle !== null && this.buggyFor(w, p, true, 25)) {
      this.goal = { ...m.pos, why: 'ride', until: w.tick + 8 * TICK_RATE }
      return true
    }
    if (this.carrying(w, m) && far(p.pos, m.pos) > 20) {
      // No catching up with a flag on the run: meet it on the way home.
      const home = baseOf(w, p.team), k = flat(p.pos, home) < flat(m.pos, home) ? 0.35 : 0.8
      const at = nav.nearest(m.pos.x + (home.x - m.pos.x) * k, m.pos.z + (home.z - m.pos.z) * k, m.pos.y + (home.y - m.pos.y) * k)
      this.setGoal(w, nav.point(at), 'friend', 2)
      return true
    }
    const g = this.goal
    if (g?.why === 'friend' && flat(g, m.pos) < 9 && Math.abs(g.y - m.pos.y) < 3) return true
    const a = this.random() * 6.3, r = 3 + this.random() * 4
    const at = nav.nodeAt(m.pos.x + m.vel.x * 0.7 + Math.cos(a) * r, m.pos.z + m.vel.z * 0.7 + Math.sin(a) * r, m.pos.y + 1)
    this.setGoal(w, nav.open(at) && Math.abs(nav.floor[at] - m.pos.y) < 3 ? nav.point(at) : m.pos, 'friend', 3)
    return true
  }

  /** A gun it does not have, and would rather carry than the one it found before, or one it has hardly any rounds left for. */
  private wants(w: World, p: Player, k: WeaponId): boolean {
    if (w.chaos?.kind === 'rockets') return false
    return p.ammo[k] === undefined ? p.guns.length < CARRY || WORTH[k] > WORTH[p.guns[CARRY - 1]] : lowOn(p, k)
  }

  /** Gives up on the pickup it is after, for a minute. */
  private spurn(w: World) {
    if (this.goal) this.spurned = [...this.spurned.slice(-3), { at: { ...this.goal }, until: w.tick + 60 * TICK_RATE }]
    this.chase = this.goal = null
  }

  /** The closest pickup of some kinds that is there and that we could use. */
  private closest(w: World, p: Player, kinds: string[], within: number): Vec3 | null {
    let best: Vec3 | null = null, near = within
    const zone = w.objective.zone, g = this.goal
    // Stay with the one it is after: on stairs another looks closer on every floor.
    if (g && (g.why === 'gun' || g.why === 'health')) for (const k of w.pickups) if (k.available && kinds.includes(k.kind) && far(k.pos, g) < 0.5 && !zone) return k.pos
    for (const k of w.pickups) {
      if (!k.available || !kinds.includes(k.kind) || (k.kind !== 'health' && !this.wants(w, p, k.kind))) continue
      if (zone && Math.hypot(k.pos.x - zone.x, k.pos.z - zone.z) > zone.radius * 0.8) continue
      if (this.spurned.some(s => w.tick < s.until && far(s.at, k.pos) < 1)) continue
      // Other floors are further than they look.
      const d = flat(p.pos, k.pos) + Math.abs(p.pos.y - k.pos.y) * 1.5
      if (d < near) { near = d; best = k.pos }
    }
    return best
  }

  /** The best of a few high places between `min` and `max` metres from a spot, with a view of it. */
  private high(w: World, at: Vec3, min: number, max: number, tries: number, not: Vec3 | null = null): Vec3 | null {
    const { nav } = this.legs, { perches } = nav
    let best: Vec3 | null = null, top = 0
    for (let n = 0; n < tries * 12 && tries > 0 && perches.length; n++) {
      const a = perches[Math.floor(this.random() * perches.length)], d = Math.hypot(nav.x(a) - at.x, nav.z(a) - at.z)
      if (d < min || d > max) continue
      const spot = nav.point(a), score = spot.y - at.y - d * 0.05
      if (score <= top || (not && far(not, spot) < Math.min(15, max * 0.5))) continue
      tries--
      if (canSee(w.map, eyeOf({ pos: spot }), { x: at.x, y: at.y + 1.4, z: at.z })) { best = spot; top = score }
    }
    return best
  }

  /** Snipers hold high places and move after two shots. True when the goal is set. */
  private snipe(w: World, p: Player, over: Vec3 | null): boolean {
    const g = this.goal, long = p.weapon === 'sniper', moved = this.shots >= (long ? 2 : 12)
    if (g?.why === 'post' && !moved) return true
    // Between posts it fights like anyone when somebody is on top of it.
    if (this.target?.visible && far(p.pos, this.target.pos) < 14) return false
    const at = over ?? this.target?.pos ?? this.rumour(w, p)
    // Never the same spot twice in a row: whoever looks for the sniper there finds nobody.
    const spot = at && this.high(w, at, 12, long ? 85 : 40, 6, p.pos)
    if (!spot) return false
    this.shots = 0
    this.setGoal(w, spot, 'post', 10)
    return true
  }

  /** Watch a spot: from above when there is a way up, else from somewhere beside it. */
  private guard(w: World, p: Player, at: Vec3, min: number, max: number) {
    const g = this.goal
    if (g?.why === 'post' && flat(g, at) <= max + 1) return
    if (p.cls === 'sniper' && this.snipe(w, p, at)) return
    const high = p.cls === 'engineer' ? null : this.high(w, at, 0, max, 2, p.pos)
    if (high) return this.setGoal(w, high, 'post', 5)
    // A round of the place, each stop well away from the last.
    const a = Math.atan2(p.pos.z - at.z, p.pos.x - at.x) + this.strafe * (1 + this.random() * 1.2), r = min + this.random() * (max - min)
    this.setGoal(w, { x: at.x + Math.cos(a) * r, y: at.y, z: at.z + Math.sin(a) * r }, 'post', 2.5)
  }

  /** Goals from the mode. True when one was set. */
  private objective(w: World, p: Player): boolean {
    const plan = PLANS[w.mode]?.(w, p, this.foes.flatMap(q => this.memory.get(q.id)?.pos ?? []))
    if (plan) { this.setGoal(w, plan.at, 'objective', plan.seconds); return true }
    const { hill, flags } = w.objective
    if (hill) {
      if (p.team && (this.job.kind === 'defend' || (p.cls === 'sniper' && w.players.some(q => q !== p && q.team === p.team && q.cls !== 'sniper')))) {
        this.guard(w, p, hill.pos, hill.radius * 0.5, p.cls === 'sniper' ? 70 : hill.radius + 10)
        return true
      }
      const g = this.goal
      if (g?.why !== 'objective' || flat(g, hill.pos) > hill.radius * 0.8 || Math.abs(g.y - hill.pos.y) > 3) {
        const a = this.random() * 6.3, r = Math.sqrt(this.random()) * hill.radius * 0.7
        this.setGoal(w, { x: hill.pos.x + Math.cos(a) * r, y: hill.pos.y, z: hill.pos.z + Math.sin(a) * r }, 'objective', 3)
      }
      return true
    }
    if (flags && p.team) {
      const own = flags[p.team - 1], theirs = flags[2 - p.team], home = baseOf(w, p.team)
      const defends = this.job.kind === 'defend'
      if (theirs.carrier === p.id) {
        // Nobody can score with ours gone: wait near home, on the move.
        if (own.home || flat(p.pos, home) > 12) this.setGoal(w, home, 'flag', 3)
        else this.guard(w, p, home, 2, 9)
      } else if (!own.home && (defends || theirs.carrier !== null || flat(p.pos, own.pos) < 40)) this.setGoal(w, own.pos, 'flag', 3)
      else if (defends) this.guard(w, p, home, 3, 16)
      // A teammate has it: stay close and take the hits.
      else if (theirs.carrier !== null) this.setGoal(w, theirs.pos, 'objective', 2)
      else this.setGoal(w, theirs.pos, 'flag', 3)
      return true
    }
    return false
  }

  /** Where a noise seemed to come from: the further off, the less certain. */
  private vague({ pos, far }: { pos: Vec3; far: number }): Vec3 {
    const blur = 6 + far * 0.35
    return { x: pos.x + (this.random() - 0.5) * blur, y: pos.y, z: pos.z + (this.random() - 0.5) * blur }
  }
  /** Nobody in sight for the infected: the meeting place while survivors are bold, else up where frightened people go. */
  private prowl(w: World, p: Player) {
    const { nav } = this.legs, high = highBand(nav), noise = this.rumour(w, p)
    if (noise) return this.setGoal(w, noise, 'roam', 6)
    if (lag(w) > BOLD && w.map.hills.length && this.random() < 0.7) return this.setGoal(w, meeting(w), 'roam', 15)
    let best: Vec3 | null = null
    for (let n = 0; n < 12 && high.length; n++) {
      const at = nav.point(high[Math.floor(this.random() * high.length)]), d = flat(at, p.pos)
      if (d > 12 && d < 90 && at.y > (best?.y ?? -Infinity)) best = at
    }
    if (best) this.setGoal(w, best, 'roam', 15)
    else this.roam(w, p)
  }
  /** The closest gunfire it can make out. */
  private rumour(w: World, p: Player): Vec3 | null {
    let best = null, top = Infinity
    for (const h of this.team.heard(w, p, q => p.team === 0 || q.team !== p.team)) {
      const s = (h.far + Math.abs(h.pos.y - p.pos.y) * 1.5) * (0.9 + this.random() * 0.2) + (w.tick - h.tick) / TICK_RATE * 4
      if (s < top) { top = s; best = h }
    }
    return best && this.vague(best)
  }

  /** Somewhere worth a look: near gunfire, else a pickup, a spawn, a high place or any open ground. With one life, guns before trouble. */
  private roam(w: World, p: Player) {
    const { nav } = this.legs, zone = w.objective.zone, { spawns, places } = w.map
    for (let n = 0; n < 8; n++) {
      const roll = this.random(), noise = roll < (zone ? 0.15 : 0.95) && n < 3 ? this.rumour(w, p) : null
      const pick = <T,>(list: T[]) => list[Math.floor(this.random() * list.length)]
      const at = noise ?? (roll < 0.4 && w.pickups.length ? pick(w.pickups).pos : roll < 0.75 && spawns.length ? pick(spawns).pos : roll < 0.82 && places.length ? pick(places).pos
        : nav.point(pick(roll < 0.95 && nav.perches.length ? nav.perches : nav.cells) ?? 0))
      const d = flat(p.pos, at)
      if (d < 10 || (!noise && d > 90 && n < 6) || (zone && Math.hypot(at.x - zone.x, at.z - zone.z) > zone.radius * 0.75)) continue
      this.setGoal(w, at, 'roam', noise ? 4 : 25)
      return
    }
    this.setGoal(w, { x: zone?.x ?? 0, y: w.map.heightAt(zone?.x ?? 0, zone?.z ?? 0), z: zone?.z ?? 0 }, 'roam', 6)
  }

  /** A spot to the side of or behind someone who faces `yaw`. */
  private beside(q: Vec3, yaw: number): Vec3 | null {
    const { nav } = this.legs
    for (let n = 0; n < 4; n++) {
      const a = yaw + (this.random() < 0.5 ? 1 : -1) * (1.4 + this.random() * 1.6), r = 7 + this.random() * 5
      const at = nav.nodeAt(q.x - Math.sin(a) * r, q.z - Math.cos(a) * r, q.y + 1)
      if (nav.open(at) && Math.abs(nav.floor[at] - q.y) < 5) return nav.point(at)
    }
    return null
  }

  /** Somewhere well away from a threat, higher if possible. */
  private refuge(p: Player, threat: Vec3): Vec3 | null {
    const { nav } = this.legs
    let best: Vec3 | null = null, top = -Infinity
    for (let n = 0; n < 40; n++) {
      const list = n % 2 && nav.perches.length ? nav.perches : nav.cells, spot = nav.point(list[Math.floor(this.random() * list.length)]), d = flat(p.pos, spot)
      if (d < 15 || d > 70) continue
      const score = flat(threat, spot) - d * 0.8 + (spot.y - p.pos.y)
      if (score > top) { top = score; best = spot }
    }
    return best
  }

  /** Tries a couple of nearby spots a turn until one is out of the threat's sight. */
  private findCover(w: World, p: Player, threat: Vec3): boolean {
    const c = this.cover!, { nav } = this.legs, zone = w.objective.zone
    for (let n = 0; n < 5; n++) {
      if (c.tries >= 32) { this.cover = null; this.coverRest = w.tick + 4 * TICK_RATE; return false }
      const r = 3 + (c.tries >> 3) * 3, a = c.turn + (c.tries & 7) * 0.785
      c.tries++
      const at = nav.nodeAt(p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r, p.pos.y)
      if (!nav.open(at) || Math.abs(nav.floor[at] - p.pos.y) > 2) continue
      const spot = nav.point(at)
      if (zone && Math.hypot(spot.x - zone.x, spot.z - zone.z) > zone.radius * 0.8) continue
      if (canSee(w.map, eyeOf({ pos: threat }), { x: spot.x, y: spot.y + 1.2, z: spot.z })) continue
      this.setGoal(w, spot, 'cover', 2.8)
      // Do not live behind the same rock.
      this.coverRest = w.tick + 8 * TICK_RATE
      return true
    }
    return false
  }

  // ---- movement ----

  private walk(w: World, p: Player, move: Move) {
    const { legs } = this, goal = this.goal, t = this.target, chaos = w.chaos?.kind
    if (w.tick >= this.strafeUntil) {
      if (this.random() < 0.6) this.strafe = -this.strafe
      this.strafeUntil = w.tick + Math.round((0.35 + this.random() * this.me.weave) * (1.4 - this.skill.wits * 0.8) * TICK_RATE)
    }
    legs.ahead = 0
    if (legs.busy) {
      legs.go(w, p, goal ?? p.pos, move)
      if (move.dx || move.dz) this.heading = yawTo(move.dx, move.dz)
      return
    }
    const danger = peril(w, p)
    if (danger.jump && p.grounded && this.random() < 0.2 + this.skill.fov * 0.3) move.jump = true
    const bomb = danger.from ?? this.bomb(w, p)
    if (bomb) {
      // Run, screaming if we could.
      const x = p.pos.x - bomb.x, z = p.pos.z - bomb.z, len = Math.hypot(x, z) || 1
      this.step(p, x / len, z / len, move)
      move.sprint = true
      move.jump = !danger.from
      this.heading = yawTo(move.dx, move.dz)
      return
    }
    // Before the first shot and after the last, or with a rival freshly dead at our feet: party.
    if ((w.phase === 'results' || (w.tick < this.danceUntil && !this.engaged))) return this.dance(w, p, move)

    const hill = w.objective.hill
    const posted = goal?.why === 'post' && flat(p.pos, goal) < (this.posted ? 3 : 1.3) && Math.abs(p.pos.y - goal.y) < 1.5
    this.posted = posted
    const errand = goal && (p.weapon === 'claws'
      ? (goal.why === 'zone' || (goal.why === 'objective' && Math.abs(goal.y - p.pos.y) > 4))
      : (ERRANDS.includes(goal.why) || (goal.why === 'post' && !posted) || (goal.why === 'friend' && flat(p.pos, goal) > 14)
        // Fighting happens on the hill, not wherever the fight drifts to.
        || (goal.why === 'objective' && (w.objective.ball ? true : hill ? flat(p.pos, hill.pos) > hill.radius * 0.75 || Math.abs(p.pos.y - hill.pos.y) > 3 : flat(p.pos, goal) > 6))))

    if (this.engaged && !errand) this.fight(w, p, move, posted)
    else if (posted) {
      this.holding = true
      legs.still(w, p)
      // Pace about up there without stepping off.
      if (flat(p.pos, goal) > 2) this.step(p, (goal.x - p.pos.x) / 4, (goal.z - p.pos.z) / 4, move, true)
      else if (p.cls !== 'sniper' || !t) this.step(p, Math.cos(goal.until) * this.strafe * 0.6, Math.sin(goal.until) * this.strafe * 0.6, move, true)
      if (chaos === 'moon' && this.often(1)) move.jump = true
    } else if (goal) {
      // On a buggy trip, the buggy comes first and the destination after.
      let to: Vec3 = goal
      if (trip(goal)) {
        const v = this.buggyFor(w, p, goal.why === 'ride', 50)
        if (v) {
          to = v.pos
          if (far(p.pos, v.pos) < 2.9 && legs.tap(w)) { move.buttons |= Button.Use; this.boarded = this.driveAt = w.tick; this.driveFrom = { ...p.pos }; this.driveStuck = 0 }
        } else { this.goal = null; this.noDriveUntil = w.tick + 8 * TICK_RATE }
      }
      const d = flat(p.pos, goal), ball = w.objective.ball
      // A spot to wait at, well off the duck: ease onto it and pace. Sprinting at it overshoots and turns about for ever.
      if (ball && goal.why === 'objective' && d < 2.5 && Math.abs(p.pos.y - goal.y) < 2 && flat(goal, ball.pos) > 8) {
        this.holding = true
        const x = ball.pos.x - p.pos.x, z = ball.pos.z - p.pos.z, pace = Math.sin(w.tick / 18 + p.id) * 1.2 / (Math.hypot(x, z) || 1)
        const dx = (goal.x - z * pace - p.pos.x) / 2, dz = (goal.z + x * pace - p.pos.z) / 2
        if (!this.deadly(p, dx, dz)) { move.dx = dx; move.dz = dz }
      } else if (trip(goal) && flat(p.pos, to) < 4 && Math.abs(to.y - p.pos.y) < 1.5 && legs.nav.straight(p.pos, legs.nav.nearest(to.x, to.z, to.y))) this.step(p, (to.x - p.pos.x) / 4, (to.z - p.pos.z) / 4, move)
      else {
        legs.go(w, p, to, move)
        if (!legs.busy) this.flair(w, p, move, d)
      }
      move.sprint ||= goal.why !== 'objective' || d > 8
      // Circling the hill or the flag beats standing on the exact spot.
      if (!this.holding && !move.dx && !move.dz && !legs.busy) this.step(p, Math.cos(w.tick / 25) * this.strafe, Math.sin(w.tick / 25) * this.strafe, move, true)
    }
    if (!p.grounded && !legs.busy) legs.catchFall(p, move)

    // Standing still too long, for whatever reason.
    if (!this.holding && !legs.busy && legs.unstick(w, p, move)) { if (goal?.why === 'gun' || goal?.why === 'health') this.spurn(w); this.goal = null; this.cover = null }
    // Never stroll into lava or the deep, whatever the plan says. At a crawl, up to the next waypoint is far enough to look.
    const look = legs.ahead > 0 && Math.hypot(p.vel.x, p.vel.z) < 2.5 ? Math.min(1.4, legs.ahead) : 1.4
    if (!legs.busy && p.grounded && legs.stuck < 4 && (move.jump ? [1] : [0.3, 0.65, 1]).some(k => this.deadly(p, (move.dx * look + p.vel.x * 0.12) * k, (move.dz * look + p.vel.z * 0.12) * k))) {
      this.step(p, move.dx, move.dz, move)
      move.jump = move.sprint = false
      move.buttons &= ~Button.Slide
    }
    legs.slip(w, p, move)
    // Look before leaping.
    if (move.jump && !legs.busy && p.grounded && legs.stuck < 4 && this.w.map.waterY - p.pos.y < 0.5) {
      const speed = Math.max(4, Math.hypot(p.vel.x, p.vel.z)), t = w.chaos?.kind === 'moon' ? 1.5 : 0.8
      if ([0.6, 1].some(k => this.deadly(p, (move.dx || p.vel.x / speed) * speed * t * k, (move.dz || p.vel.z / speed) * speed * t * k))) move.jump = false
    }
    if (move.dx || move.dz) this.heading = yawTo(move.dx, move.dz)
  }

  /** Two seconds on one spot without meaning to, whatever the reason: drop everything and leave, the second time by hook. */
  private getAway(w: World, p: Player, move: Move) {
    const { pin, legs } = this, gone = Math.hypot(p.pos.x - pin.at.x, (p.pos.y - pin.at.y) * 0.4, p.pos.z - pin.at.z)
    // On a post it may take its time, but a ledge too small to pace about on is no place to stay.
    if (gone > (this.holding ? 0.5 : 1.5)) {
      this.pin = { at: { ...p.pos }, tick: w.tick, tries: gone > 6 || this.holding ? 0 : pin.tries }
      if (this.holding) this.out = null
    } else if (w.tick - pin.tick > (this.holding ? 2.7 : 2) * TICK_RATE) {
      pin.tick = w.tick
      pin.tries++
      if (this.goal?.why === 'gun' || this.goal?.why === 'health') this.spurn(w)
      legs.giveUp()
      this.goal = this.cover = null
      if ((pin.tries % 2 === 0 || legs.nav.here(p.pos) < 0) && legs.yank(w, p)) return
      let top = 0
      for (let n = 0; n < 12; n++) {
        const yaw = n * 0.524, x = -Math.sin(yaw), z = -Math.cos(yaw)
        if ([1, 2.2].some(r => this.deadly(p, x * r, z * r))) continue
        const room = [0.7, 1.5].map(y => rayWorld(w.map, { x: p.pos.x, y: p.pos.y + y, z: p.pos.z }, { x, y: 0, z }, 8)), score = Math.min(...room) * (0.5 + this.random())
        if (score > top) { top = score; this.out = { yaw, until: w.tick + TICK_RATE } }
      }
    }
    if (!this.out) return
    if (w.tick >= this.out.until) { this.out = null; return }
    // Wedged: only a hook gets it out.
    if (this.out.until - w.tick < TICK_RATE / 2 && Math.hypot(p.vel.x, p.vel.z) < 0.5 && legs.yank(w, p)) { this.out = null; return }
    move.dx = -Math.sin(this.out.yaw); move.dz = -Math.cos(this.out.yaw)
    move.jump = this.out.until - w.tick > TICK_RATE / 2
    move.sprint = true
    if (this.deadly(p, move.dx, move.dz)) this.out = null
  }

  /** Would going this much further end in lava or the sea? */
  private deadly(p: Player, dx: number, dz: number): boolean {
    return this.legs.nav.fatal(p.pos.x + dx, p.pos.z + dz, p.pos.y + 0.6)
  }

  /** Steps in a direction if there is floor that way, else the other way. */
  private step(p: Player, dx: number, dz: number, move: Move, timid = false) {
    const { nav } = this.legs, len = Math.hypot(dx, dz) || 1, reach = 1.3 / len, drop = timid ? 0.8 : 2.5
    const own = nav.nodeAt(p.pos.x, p.pos.z, p.pos.y), edgy = own < 0 ? 99 : nav.weight[own]
    for (const turn of timid ? [0, Math.PI] : [0, 0.9, -0.9, 1.8, -1.8, Math.PI]) {
      const cos = Math.cos(turn), sin = Math.sin(turn), x = dx * cos - dz * sin, z = dx * sin + dz * cos
      if ((!this.builder.raised && !nav.safe(p.pos.x + x * reach, p.pos.z + z * reach, p.pos.y, drop, edgy)) || this.deadly(p, x * reach / 2, z * reach / 2)) continue
      if (turn === Math.PI) this.strafe = -this.strafe
      move.dx = x; move.dz = z
      return
    }
    move.dx = move.dz = 0
  }

  /** Footwork: circle, closing or backing off to the range it likes. */
  private fight(w: World, p: Player, move: Move, posted: boolean) {
    const t = this.target!, fx = t.pos.x - p.pos.x, fz = t.pos.z - p.pos.z, d = Math.hypot(fx, fz) || 1, chaos = w.chaos?.kind
    if (p.weapon === 'sniper' && posted && d > 15) {
      // Holds its breath.
      this.holding = true
      this.legs.still(w, p)
      return
    }
    const melee = WEAPONS[p.weapon].melee === true
    const want = melee ? 1.4 : this.me.wary > 0.5 && p.weapon !== 'shotgun' ? this.me.range : chaos === 'bumper' || p.weapon === 'blower' ? 4 : p.weapon === 'shotgun' ? 5 : p.weapon === 'sniper' ? 45
      : p.weapon === 'rocket' || p.weapon === 'duck' ? 16 : p.cls === 'heavy' ? 9 : p.cls === 'scout' ? 8 : this.me.range
    // Nobody lets claws come close who can help it, except with the horde far behind: then they get cocky.
    const cocky = w.mode === 'infection' ? lag(w) : 0
    const clawed = p.weapon !== 'claws' && cocky < BOLD && w.players.some(q => q.id === t.id && q.weapon === 'claws')
    if (clawed && d < 12) move.sprint = true
    const push = clawed && d < 14 ? -1.6 : melee ? (d > 1.2 ? 1.2 : 0.4) : posted ? 0 : clamp((d - (cocky > BOLD ? 3 : want)) / 8, -0.8, 1)
    const dx = (fx / d) * push - (fz / d) * this.strafe * (melee ? 0.35 : 1), dz = (fz / d) * push + (fx / d) * this.strafe * (melee ? 0.35 : 1), len = Math.hypot(dx, dz) || 1
    this.step(p, dx / len, dz / len, move, posted)
    if (melee) move.sprint = true
    move.jump = !posted && this.often(this.me.jumpy * (0.5 + this.skill.wits) + (chaos === 'moon' ? 1.5 : 0) + (p.weapon === 'rocket' ? 0.5 : 0))
    // Sliding under the shots.
    if (d > 6 && this.often((p.cls === 'scout' ? 0.9 : 0.25 + this.me.tricks * 0.5) * (0.4 + this.skill.wits * 0.8))) { move.sprint = true; move.buttons |= Button.Slide }
    // On another floor for a while, or a target bobbing over a vent: go there instead.
    if ((!posted && Math.abs(t.pos.y - p.pos.y) > 5 && d < 12) || this.legs.lifted(w, p)) this.legs.go(w, p, t.pos, move)
  }

  /** A live bomb, a duck or a rocket about to go off near us, a moment after noticing. */
  private bomb(w: World, p: Player): Vec3 | null {
    for (const g of w.gadgets) if (g.kind === 'bomb' && far(g.pos, p.pos) < 7.5 && this.random() < 0.8) return g.pos
    for (const r of w.projectiles) {
      if (r.owner === p.id || (r.kind === 'rocket' && this.skill.wits < 0.9) || far(r.pos, p.pos) > 7) continue
      if ((p.pos.x - r.pos.x) * r.vel.x + (p.pos.z - r.pos.z) * r.vel.z > 0) return r.pos
    }
    return null
  }

  /** Hops, spins and slides on the spot. */
  private dance(w: World, p: Player, move: Move) {
    this.legs.still(w, p)
    this.holding = true
    const a = w.tick / 5 * this.strafe
    this.step(p, Math.cos(a), Math.sin(a), move, true)
    move.jump = w.tick % 20 < 3
    move.gaze = { yaw: this.yaw + 2.6 * this.strafe, pitch: w.tick % 16 < 8 ? -0.6 : 0.5 }
  }

  /** Things done on a long walk just because it is fun. */
  private flair(w: World, p: Player, move: Move, d: number) {
    const chaos = w.chaos?.kind, { tricks } = this.me, flees = this.goal?.why === 'flee'
    if (chaos === 'moon' && p.grounded && this.often(2.5)) move.jump = true
    if (p.grounded && d > 10 && this.often(chaos === 'speed' ? 0.8 : p.cls === 'scout' ? 0.4 : 0.1 + tricks * 0.5)) move.buttons |= Button.Slide
    if (tricks > 0.9 && !p.grounded && p.vel.y > 1 && !this.target) move.gaze = { yaw: this.yaw + 2.6 * this.strafe, pitch: 0 }
    if (w.tick < this.stuntAt || d < 25 || p.hookWait > 0 || (this.engaged && !flees && !this.beast) || !p.grounded) return
    this.stuntAt = w.tick + (0.6 + this.random()) * this.me.stunts * (1.4 - this.skill.wits * 0.7) * (this.beast ? 0.2 : p.cls === 'scout' ? 0.5 : 1) * TICK_RATE
    if (this.goal) this.legs.soar(w, p, this.goal)
  }

  // ---- buggies ----

  private driverOf(w: World, v: Vehicle) { return w.players.find(q => q.id === v.seats[0]) }

  /** The buggy this trip is for: an empty one, or a teammate's with the second seat free. */
  private buggyFor(w: World, p: Player, ride: boolean, within: number) {
    return w.vehicles.find(v => v.alive && v.id !== this.wedged && far(p.pos, v.pos) < within && !this.legs.nav.bad(v.pos.x, v.pos.z, v.pos.y) && (ride
      ? v.seats[1] === null && p.team !== 0 && this.driverOf(w, v)?.team === p.team && Math.hypot(v.vel.x, v.vel.z) < 6
      : v.seats[0] === null && v.seats[1] === null))
  }

  /** A long walk with a buggy nearby: drive it, or ride along. */
  private maybeDrive(w: World, p: Player) {
    const to = this.goal
    if (!to || trip(to) || this.legs.busy || this.beast || to.why === 'cover' || to.why === 'flee' || p.vehicle !== null || this.engaged || this.carrying(w, p)) return
    const d = flat(p.pos, to)
    if (d < (w.objective.ball ? 12 : 40)) return
    const mate = this.buggyFor(w, p, true, 22)
    if (!mate) {
      if (w.tick < this.noDriveUntil || !this.buggyFor(w, p, false, d > 80 ? 45 : 25)) return
      // Ask once in a while, not every tick.
      this.noDriveUntil = w.tick + 5 * TICK_RATE
      if (this.random() > 0.35 + this.me.driver * 0.7 || !this.legs.drivable(w, p, to)) return
    }
    this.goal = { x: to.x, y: to.y, z: to.z, why: mate ? 'ride' : 'buggy', until: w.tick + 35 * TICK_RATE }
  }

  private drive(w: World, p: Player, move: Move, out: Input) {
    const v = w.vehicles.find(v => v.id === p.vehicle) as Vehicle, goal = this.goal, { legs } = this
    const leave = () => {
      if (legs.tap(w)) move.buttons |= Button.Use
      this.goal = null
      legs.forget()
      this.noDriveUntil = w.tick + 12 * TICK_RATE
    }
    legs.still(w, p)
    if (flat(this.driveFrom, p.pos) > 2) { this.driveFrom = { ...p.pos }; this.driveAt = w.tick; if (p.seat === 0 && flat(this.snag, p.pos) > 8) this.driveStuck = 0 }
    if (p.seat === 1) {
      // Riding along shoots. Get out when nobody drives, when there, or when it goes nowhere.
      const guest = this.job?.kind === 'support' && v.seats[0] === this.job.mate
      if (v.seats[0] === null || (goal && !guest && flat(p.pos, goal) < 12) || w.tick - this.driveAt > TICK_RATE * 2.5) leave()
      return
    }
    const close = this.engaged && far(p.pos, this.target!.pos) < 9, speed = Math.hypot(v.vel.x, v.vel.z)
    if (!goal || flat(p.pos, goal) < 10 || v.hp < BUGGY.hp * 0.3 || (close && speed < 8)) return leave()
    // Wait a moment for a teammate who is close enough to hop in.
    if (w.tick - this.boarded < TICK_RATE && v.seats[1] === null && p.team !== 0
      && w.players.some(q => q !== p && q.bot && q.alive && q.team === p.team && q.vehicle === null && far(q.pos, v.pos) < 14)) {
      this.driveAt = w.tick
      return
    }
    // Someone in the road ahead: a small detour is worth it.
    const prey = this.engaged && speed > 9 && Math.abs(this.target!.pos.y - v.pos.y) < 1.5 && far(p.pos, this.target!.pos) < 25 ? this.target!.pos : null
    const next = prey && this.legs.nav.straight(v.pos, this.legs.nav.nodeAt(prey.x, prey.z, prey.y)) ? prey : legs.steer(w, p, goal)
    // As near as the road goes.
    if (next === goal && !legs.path.length && flat(p.pos, goal) < 30) return leave()
    const turn = wrap(yawTo(next.x - p.pos.x, next.z - p.pos.z) - v.yaw)
    // The way leads over lava: the rest is on foot.
    if (legs.path.slice(0, 14).some(s => legs.nav.weight[s.node] > 4)) {
      if (speed < 6) { this.wedged = v.id; return leave() }
      out.moveZ = -1
      out.moveX = clamp(-turn * 2, -1, 1)
      this.heading = v.yaw
      return
    }
    // Not going anywhere shows sooner when the wheels have stopped.
    const halted = speed < 1.5 && w.tick > this.reversing + TICK_RATE * 0.4 && w.tick - this.boarded > TICK_RATE * 1.4 && w.tick - this.driveAt > TICK_RATE * 0.4
    if (halted || w.tick - this.driveAt > TICK_RATE * 0.8) {
      this.driveAt = w.tick
      // Backing off a little is not getting away.
      if (!this.driveStuck) this.snag = { ...p.pos }
      if (++this.driveStuck > 1) { this.wedged = v.id; return leave() }
      this.reversing = w.tick + TICK_RATE * 0.7
    }
    // Lava right behind or ahead: go the other way, and get out when it is all around.
    const nose = 3.2, ahead = this.deadly(p, -Math.sin(v.yaw) * nose, -Math.cos(v.yaw) * nose), behind = this.deadly(p, Math.sin(v.yaw) * nose, Math.cos(v.yaw) * nose)
    if (ahead && speed < 3) { this.wedged = v.id; return leave() }
    if (behind) this.reversing = 0
    if (speed > 3 && [0.2, 0.45, 0.7].some(t => this.deadly(p, v.vel.x * t, v.vel.z * t))) { out.moveZ = -1; out.moveX = clamp(-turn * 2, -1, 1) }
    else if (w.tick < this.reversing) { out.moveZ = -1; out.moveX = turn > 0 ? 1 : -1 }
    else {
      // Clumsy driving: full throttle unless the corner is sharp.
      out.moveX = clamp(-turn * 2, -1, 1)
      out.moveZ = Math.abs(turn) > 1 && speed > 7 ? -0.3 : Math.abs(turn) > 0.6 ? 0.45 : speed > 17 && this.me.tricks < 0.9 ? 0.3 : 0.9
      // The road was found for feet: feel ahead with both front corners and steer round palms and posts.
      const reach = 3 + speed * 0.3, left = this.feel(v, -1, reach), right = this.feel(v, 1, reach)
      if (left < reach || right < reach) out.moveX = left === right ? (turn > 0 ? -1 : 1) : left < right ? 1 : -1
    }
    this.heading = v.yaw
  }

  /** How far it is clear ahead of one front corner, above what the wheels climb. */
  private feel(v: Vehicle, side: number, reach: number): number {
    const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), off = side * BUGGY.width / 2 * 1.15
    return rayWorld(this.w.map, { x: v.pos.x + cos * off, y: v.pos.y + 0.75, z: v.pos.z - sin * off }, { x: -sin, y: 0, z: -cos }, reach)
  }

  // ---- aim and guns ----

  private aim(w: World, p: Player, move: Move) {
    const t = this.target
    let yaw = this.heading, pitch = 0, idle = false
    const eye = eyeOf(p), prey = this.prey, q = prey?.foe
    const shotBall = this.duckShot(w, p)
    if (move.gaze) ({ yaw, pitch } = move.gaze)
    else if (shotBall) {
      yaw = yawTo(shotBall.x - eye.x, shotBall.z - eye.z)
      pitch = Math.atan2(shotBall.y - 0.5 - eye.y, Math.max(2, flat(eye, shotBall)))
    } else if (q) {
      const at = { x: q.pos.x, y: q.pos.y + (q.up ?? (q.low ? 0.7 : w.chaos?.kind === 'bigheads' ? 1.7 : 1.05)), z: q.pos.z }
      const d = Math.hypot(at.x - eye.x, at.z - eye.z)
      if (p.weapon === 'rocket' || p.weapon === 'duck') {
        // Aim at the feet, a bit ahead of where they are going.
        const flight = d / (p.weapon === 'duck' ? LOB.speed : ROCKET.speed)
        at.x += q.vel.x * flight * 0.7; at.z += q.vel.z * flight * 0.7; at.y = q.pos.y + 0.3
        if (p.weapon === 'duck') at.y += Math.min(d, LOB.gravity / 2 * flight * flight - LOB.lift * flight)
      }
      yaw = yawTo(at.x - eye.x, at.z - eye.z)
      pitch = Math.atan2(at.y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z))
      if (w.tick >= this.errUntil) {
        const tracked = (w.tick - prey!.since) / TICK_RATE
        // Harder to hold on something crossing the view or while jumping about.
        const moving = 1 + Math.min(1, Math.hypot(q.vel.x, q.vel.z) / 12) + (p.grounded ? 0 : 0.6)
        // A scope steadies the hand, given time.
        const steady = p.weapon === 'sniper' && d > 15 ? Math.max(0.85, 1 - this.skill.wits * 0.3) : 1
        const size = this.skill.error * steady * moving * (1 + this.skill.wild * Math.exp(-tracked / this.skill.settle))
        this.errYaw = (this.random() + this.random() - 1) * size * 1.6
        this.errPitch = (this.random() + this.random() - 1) * size * 0.9
        // The first shots whizz past: a warning, and a fright.
        const beside = 0.75 / Math.max(6, d)
        if (tracked < 0.5 && Math.abs(this.errYaw) < beside) this.errYaw = beside * (this.errYaw < 0 ? -1 : 1)
        this.errUntil = w.tick + 5 + Math.floor(this.random() * 6)
      }
      yaw += this.errYaw
      pitch += this.errPitch
    } else if (t && w.tick - t.tick < 3 * TICK_RATE && p.vehicle === null && !this.running) {
      idle = true
      yaw = yawTo(t.pos.x - eye.x, t.pos.z - eye.z)
      pitch = Math.atan2(t.pos.y + 1 - eye.y, Math.max(4, flat(eye, t.pos))) * 0.7
    } else if (w.tick < this.alarm) {
      // Hurt by someone unseen: swing round to look.
      yaw = this.yaw + 2 * this.strafe
    } else if (this.holding && w.objective.ball) {
      // Keeps an eye on the duck.
      yaw = yawTo(w.objective.ball.pos.x - eye.x, w.objective.ball.pos.z - eye.z)
    } else if (this.holding && this.goal) {
      idle = true
      // Scan the view from a post.
      yaw = this.goal.until + Math.sin(w.tick / 40) * 1.3
      pitch = -0.15
    } else if (p.vehicle === null) {
      idle = true
      // Eyes wander on the way, not nailed to the next step.
      yaw += Math.sin(w.tick / 33 + this.self * 2) * 0.35
    }
    // Nobody stares at a wall: with nothing to shoot, look where there is something to see.
    if (idle) ({ yaw, pitch } = this.open(w, eye, yaw, pitch))
    const max = move.gaze ? 9 : this.skill.turn
    this.spin = clamp(this.spin + (wrap(yaw - this.yaw) * STIFF - this.spin * DAMP) * DT, -max, max)
    this.tilt = clamp(this.tilt + ((pitch - this.pitch) * STIFF - this.tilt * DAMP) * DT, -max, max)
    this.yaw = wrap(this.yaw + this.spin * DT)
    this.pitch = clamp(this.pitch + this.tilt * DT, -1.5, 1.5)
  }

  /** The way it meant to look, or the nearest one to it that is not a wall in the face. */
  private open(w: World, eye: Vec3, yaw: number, pitch: number): { yaw: number; pitch: number } {
    if (rayWorld(w.map, eye, aimDir(yaw, pitch), 4) >= 4) return { yaw, pitch }
    let best = yaw, most = 0
    for (const off of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI]) {
      const a = yaw + off * this.strafe, far = rayWorld(w.map, eye, aimDir(a, 0), 8)
      if (far > most) { most = far; best = a }
      if (far >= 6) break
    }
    return { yaw: best, pitch: 0 }
  }

  /** How much it likes each gun it holds, at some distance. */
  private rate(w: World, p: Player, k: WeaponId, d: number): number {
    const left = stock(p, k), stay = k === p.weapon ? 9 : 0, duck = this.me.toys > 0.9
    if (k === 'rocket') return w.chaos?.kind === 'rockets' ? 500 : left && d > 8 && d < 55 ? 86 + stay : 5
    if (k === 'duck') return left && (duck || (d > 6 && d < 32)) ? (duck ? 300 : 88) + stay : 5
    if (k === 'blower') return left && d < 11 ? 87 + stay : 3
    const base = { rifle: 62, smg: d < 20 ? 74 : 45, lmg: 64, burst: 63, shotgun: d < 10 ? 90 : d < 16 ? 58 : 12, sniper: d > 24 ? 85 : d > 12 ? 40 : 15, pistol: 44, claws: 200, bonk: 0 }[k]
    // Drawing the pistol beats reloading in someone's face.
    return left === 0 ? 0 : base + stay - (p.ammo[k] === 0 && d < 20 ? 40 : 0)
  }

  /** Duck ball: when lined up behind the ball toward the enemy goal, aim through it with the air cannon. */
  private duckShot(w: World, p: Player): Vec3 | null {
    const ball = w.objective.ball
    if (!ball || p.team === 0 || (p.ammo.blower ?? 0) <= 0 || (p.vehicle !== null && p.seat === 0)) return null
    const d = flat(p.pos, ball.pos)
    if (d > 15 || Math.abs(ball.pos.y - p.pos.y) > 8) return null
    const attack = ball.goals[p.team - 1]
    const ax = attack.pos.x - ball.pos.x, az = attack.pos.z - ball.pos.z, al = Math.hypot(ax, az) || 1
    const bx = ball.pos.x - p.pos.x, bz = ball.pos.z - p.pos.z, bl = Math.hypot(bx, bz) || 1
    if ((bx * ax + bz * az) / (bl * al) < 0.88) return null
    // Aim straight down the ball->goal line so the air cannon drives shots on target.
    return { x: ball.pos.x + (ax / al) * 1.2, y: ball.pos.y - 0.5, z: ball.pos.z + (az / al) * 1.2 }
  }

  private weapons(w: World, p: Player, out: Input) {
    if ((p.vehicle !== null && p.seat === 0) || this.legs.busy) return
    const ballTarget = this.duckShot(w, p)
    if (ballTarget) {
      if (p.weapon !== 'blower') {
        if (this.legs.tap(w)) out.buttons |= Button.Next
        return
      }
      const dir = aimDir(this.yaw, this.pitch)
      const dx = ballTarget.x - p.pos.x, dz = ballTarget.z - p.pos.z, l = Math.hypot(dx, dz) || 1
      if ((dx * dir.x + dz * dir.z) / l > 0.94) out.buttons |= Button.Fire
      return
    }
    const t = this.target, def = WEAPONS[p.weapon], left = p.ammo[p.weapon] ?? 0, lying = pickupInReach(w, p)
    if (lying && lying.kind !== 'health' && this.wants(w, p, lying.kind) && this.legs.tap(w)) { out.buttons |= Button.Use; return }
    if (left < this.rounds) this.shots++
    this.rounds = left
    const mark = this.builder.mark, d = mark && !this.engaged ? far(p.pos, mark) : t ? far(p.pos, t.pos) : 30
    // Close enough to bonk: quicker than a reload, and more fun than most guns.
    const swings = p.vehicle === null && p.weapon !== 'claws' && w.chaos?.kind !== 'rockets'
    if (swings && t?.visible && !mark && d < 2.4 && this.often(left === 0 || p.reloading ? 9 : 2.5 + this.me.tricks * 2) && this.legs.tap(w)) { out.buttons |= Button.Melee; return }
    // Nothing left to shoot with.
    if (swings && p.weapon !== 'bonk' && p.guns.every(g => stock(p, g) === 0)) { if (this.legs.tap(w)) out.buttons |= Button.Slot4; return }
    if (w.tick >= this.swapAt) {
      let want = p.weapon, top = 0
      for (const k of Object.keys(p.ammo) as WeaponId[]) { const r = this.rate(w, p, k, d); if (r > top) { top = r; want = k } }
      if (want !== p.weapon) {
        // One cycle press at a time, until the right gun is in hand.
        if (this.legs.tap(w)) out.buttons |= Button.Next
        this.swapAt = w.tick + 6
        return
      }
    }
    const prey = this.prey, q = prey?.foe
    if (!q) {
      if (!p.reloading && left < def.mag && (left === 0 || (!t?.visible && left < def.mag * (w.tick > this.alarm + 2 * TICK_RATE ? 1 : 0.6))) && stock(p, p.weapon) > left && this.legs.tap(w)) out.buttons |= Button.Reload
      return
    }
    // Halfway through a reload with next to nothing in the gun: get on with it.
    if (p.reloading && left < def.mag * 0.4) return
    const lob = p.weapon === 'duck' || p.weapon === 'rocket', spam = w.chaos?.kind === 'rockets'
    if (!lob && d > (p.weapon === 'shotgun' ? 20 : p.weapon === 'sniper' ? 12 : 25)) out.buttons |= Button.Aim
    this.barred = false
    if (d > def.range) return
    const eye = eyeOf(p), to = { x: q.pos.x - eye.x, y: q.pos.y + (q.up ?? 1) - eye.y, z: q.pos.z - eye.z }, len = Math.hypot(to.x, to.y, to.z) || 1
    const dir = aimDir(this.yaw, this.pitch)
    const off = p.weapon === 'duck' ? Math.abs(wrap(yawTo(to.x, to.z) - this.yaw)) : Math.acos(clamp((dir.x * to.x + dir.y * to.y + dir.z * to.z) / len, -1, 1))
    // Pulls the trigger when it looks about right, not when it is exact.
    if (off > (def.melee ? 0.65 : p.weapon === 'blower' ? 0.35 : p.weapon === 'sniper' ? Math.atan(0.7 / len) : Math.atan(1.1 / len) + this.skill.error * (lob ? 3 : 2))) return
    // Lining up a scope takes a moment, and the glint of it is the warning.
    if (p.weapon === 'sniper' && w.tick - prey!.since < (1.3 + this.skill.settle * 0.8) * TICK_RATE) return
    if (p.weapon === 'rocket' && rayWorld(w.map, eye, dir, ROCKET.radius + 1) <= (spam ? 2.5 : ROCKET.radius)) return
    const who = def.melee ? undefined : w.players.find(o => o.id === q.id)
    if (who && !this.team.shoot(w, p.id, who, this.gang)) { this.barred = true; return }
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
        this.restUntil = w.tick + Math.round((def.interval + this.between(this.skill.pause) * (spam ? 0.1 : 0.5)) * TICK_RATE)
      }
    }
  }

  /** Six metres of firm ground the way it is going. */
  private dashable(p: Player): boolean {
    const v = Math.hypot(p.vel.x, p.vel.z)
    if (v < 3) return false
    for (let r = 2; r <= 8; r += 1.5) if (this.deadly(p, p.vel.x / v * r, p.vel.z / v * r)) return false
    return true
  }

  /** The class ability, when it makes sense. */
  private ability(w: World, p: Player, out: Input) {
    // A scout still has its second dash while the wait shows.
    const second = ((p as MovingPlayer).move?.dashOpen ?? 0) > 0
    if ((p.abilityWait > 0 && !second) || this.legs.busy || w.phase !== 'playing') return
    const t = this.target, close = this.engaged && (t!.id > 0 || t!.id <= DUCKS), d = t ? far(p.pos, t.pos) : Infinity, hurt = w.tick < this.alarm
    const facing = close && Math.abs(wrap(yawTo(t!.pos.x - p.pos.x, t!.pos.z - p.pos.z) - this.yaw)) < 0.3
    const goal = this.goal, chaos = w.chaos?.kind, { gadget } = this.me
    let use = false
    switch (p.cls) {
      case 'trooper': use = (facing && d < 13 && this.often(1.5 * gadget)) || (chaos === 'moon' && !t && p.grounded && this.often(0.15)); break
      case 'scout': use = p.grounded && this.dashable(p)
        && ((close && d < 25 && this.often(1.2 * gadget)) || (goal !== null && ERRANDS.includes(goal.why) && this.often(0.8)) || hurt && this.often(3)); break
      case 'sniper': use = (hurt && d < 60) || (this.shots >= 2 && this.often(1.5)); break
      case 'heavy': use = facing && d > 6 && d < 50 && this.often((hurt ? 5 : 0.7) * gadget); break
      case 'engineer': use = (this.holding && goal?.why === 'post' && this.often(1)) || (goal?.why === 'objective' && flat(p.pos, goal) < 6 && this.often(1)) || (facing && d > 5 && d < 24 && this.often(gadget)); break
      case 'medic': use = p.hp < CLASSES.medic.hp * 0.65 || (p.team !== 0 && w.players.some(q => q !== p && q.alive && q.team === p.team && q.hp < CLASSES[q.cls].hp * 0.72 && far(q.pos, p.pos) < 4)); break
    }
    if (use && this.legs.tap(w)) out.buttons |= Button.Ability
  }
}
