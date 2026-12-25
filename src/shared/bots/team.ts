// What the bots of one match agree on without a word: who shoots at whom, who does which job, which ways are taken, and what
// was heard or called out. Worked out from what can be seen and heard, never from where people hide.
import { TICK_RATE } from '../constants.ts'
import { baseOf } from '../pitches.ts'
import type { World } from '../sim.ts'
import type { Player, Vec3, WeaponId } from '../types.ts'
import type { Persona } from './skill.ts'

/** 'support' stays with `mate`. */
export type Job = { kind: 'attack' | 'defend' } | { kind: 'support'; mate: number }
const ATTACK: Job = { kind: 'attack' }
/** How long somebody still counts as shooting at a target after the last time they meant to. */
const CLAIM = 1.5 * TICK_RATE
/** Mates this close hear each other call out. */
export const CALL = 45
/** Shots carry this far, and are remembered this long. */
const EARSHOT = 150, ECHO = 12 * TICK_RATE

const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z)

export class Huddle {
  private at = -1
  private members = new Map<number, Persona>()
  private claims = new Map<number, { foe: number; tick: number }>()
  private jobs = new Map<number, Job>()
  private planned = -1
  /** Last shot of each player. */
  readonly shots = new Map<number, { pos: Vec3; tick: number }>()
  private rounds = new Map<number, { weapon: WeaponId; left: number; kills: number; alive: boolean }>()
  /** Foes in view of somebody, by team. */
  private readonly calls: Map<number, { pos: Vec3; tick: number; by: Vec3 }>[] = [new Map(), new Map(), new Map()]
  /** Teammates who just fell, and to whom. */
  readonly fallen: { team: number; by: number; pos: Vec3; tick: number }[] = []
  /** Regions on each bot's way. */
  private lanes = new Map<number, number[]>()
  /** Where each human was a while ago: nobody follows someone who went to make tea. */
  private idle = new Map<number, { pos: Vec3; tick: number }>()

  /** Once a tick, whoever thinks first. */
  listen(w: World) {
    if (this.at === w.tick) return
    if (w.tick < this.at) { this.claims.clear(); this.shots.clear(); this.calls.forEach(c => c.clear()); this.fallen.length = 0 }
    this.at = w.tick
    const killers: Player[] = [], dead: Player[] = []
    for (const q of w.players) {
      const left = q.ammo[q.weapon] ?? 0, had = this.rounds.get(q.id)
      if (had) {
        if (q.alive && had.weapon === q.weapon && left < had.left) this.shots.set(q.id, { pos: { ...q.pos }, tick: w.tick })
        if (q.kills > had.kills) killers.push(q)
        if (had.alive && !q.alive) dead.push(q)
        had.weapon = q.weapon; had.left = left; had.kills = q.kills; had.alive = q.alive
      } else this.rounds.set(q.id, { weapon: q.weapon, left, kills: q.kills, alive: q.alive })
      if (!q.bot) {
        const spot = this.idle.get(q.id)
        if (!spot || flat(spot.pos, q.pos) > 6 || !q.alive) this.idle.set(q.id, { pos: { ...q.pos }, tick: w.tick })
      }
    }
    for (const q of dead) {
      const by = killers.find(k => k !== q && (q.team === 0 || k.team !== q.team))
      if (by && q.team) this.fallen.push({ team: q.team, by: by.id, pos: { ...q.pos }, tick: w.tick })
    }
    while (this.fallen.length && w.tick - this.fallen[0].tick > 5 * TICK_RATE) this.fallen.shift()
  }

  join(id: number, me: Persona) { this.members.set(id, me) }

  // ---- who shoots whom ----

  /** Other bots shooting at somebody right now. */
  on(w: World, foe: number, me: number): number {
    let n = 0
    for (const [id, c] of this.claims) if (id !== me && c.foe === foe && w.tick - c.tick <= CLAIM && w.players.some(q => q.id === id && q.alive)) n++
    return n
  }
  /** May this bot shoot at a player? Books the place if so. */
  shoot(w: World, me: number, foe: Player, gang: number): boolean {
    if (!foe.bot && this.on(w, foe.id, me) >= gang) return false
    this.claims.set(me, { foe: foe.id, tick: w.tick })
    return true
  }

  // ---- what was seen and heard ----

  call(w: World, p: Player, foe: number, pos: Vec3) { if (p.team) this.calls[p.team].set(foe, { pos: { ...pos }, tick: w.tick, by: { ...p.pos } }) }
  /** What mates nearby have just seen. */
  called(w: World, p: Player): [number, { pos: Vec3; tick: number; by: Vec3 }][] {
    return p.team ? [...this.calls[p.team]].filter(([, c]) => w.tick - c.tick < TICK_RATE && flat(c.by, p.pos) < CALL) : []
  }
  /** Shots that can still be made out, by players that `who` accepts. The further, the vaguer. */
  heard(w: World, p: Player, who: (q: Player) => boolean): { q: Player; pos: Vec3; far: number; tick: number }[] {
    const out: { q: Player; pos: Vec3; far: number; tick: number }[] = []
    for (const q of w.players) {
      const s = this.shots.get(q.id)
      if (q === p || !q.alive || !s || w.tick - s.tick > ECHO || !who(q)) continue
      const far = flat(s.pos, p.pos)
      if (far < EARSHOT) out.push({ q, pos: s.pos, far, tick: s.tick })
    }
    return out
  }

  // ---- different ways ----

  way(id: number, route: number[]) { this.lanes.set(id, route) }
  /** How many mates are on their way through each region. */
  crowd(w: World, p: Player): Map<number, number> {
    const out = new Map<number, number>()
    if (p.team) for (const q of w.players) if (q !== p && q.alive && q.bot && q.team === p.team) for (const r of this.lanes.get(q.id) ?? []) out.set(r, (out.get(r) ?? 0) + 1)
    return out
  }

  // ---- jobs ----

  job(w: World, p: Player): Job {
    if (this.planned < 0 || w.tick < this.planned || w.tick - this.planned >= TICK_RATE / 2) { this.planned = w.tick; this.share(w) }
    return this.jobs.get(p.id) ?? ATTACK
  }

  private share(w: World) {
    const { hill, flags, ball, mission } = w.objective
    const before = this.jobs
    this.jobs = new Map()
    // Those plan for themselves.
    if (ball || mission) return
    for (const team of [1, 2] as const) {
      const mates = w.players.filter(q => q.team === team), free = mates.filter(q => q.bot && this.members.has(q.id)), people = mates.filter(q => !q.bot && q.alive)
      // Whoever fits best and is close, with a liking for the one who does it already.
      const give = (job: Job, score: (q: Player) => number) => {
        const same = (q: Player) => { const b = before.get(q.id); return b?.kind === job.kind && (b.kind !== 'support' || job.kind !== 'support' || b.mate === job.mate) ? 25 : 0 }
        let best = -1, top = -Infinity
        free.forEach((q, k) => { const s = score(q) + same(q); if (s > top) { top = s; best = k } })
        if (best < 0) return
        this.jobs.set(free[best].id, job)
        free.splice(best, 1)
      }
      const like = (q: Player) => this.members.get(q.id)!
      const beside = (m: Player) => (q: Player) => like(q).loyal * 40 + (q.cls === 'medic' ? 25 : 0) - (q.cls === 'sniper' ? 30 : 0) - Math.min(80, flat(q.pos, m.pos)) * 0.5 - (q.alive ? 0 : 40)
      const busy = (q: Player) => w.tick - (this.idle.get(q.id)?.tick ?? 0) < 12 * TICK_RATE
      const watch = (at: Vec3) => (q: Player) => (q.cls === 'engineer' ? 40 : q.cls === 'sniper' ? 30 : q.cls === 'heavy' ? 20 : 0) + like(q).high * 15 - like(q).loyal * 10 - Math.min(80, flat(q.pos, at)) * 0.2

      if (flags) {
        const home = baseOf(w, team), theirs = flags[2 - team], runner = mates.find(q => q.id === theirs.carrier)
        // Someone at home already may be a person.
        if (!people.some(q => flat(q.pos, home) < 18) || mates.length > 4) give({ kind: 'defend' }, watch(home))
        // Stay with the flag, or with a person who goes for it.
        const lead = runner ?? people.find(q => flat(q.pos, theirs.pos) < 60 && flat(q.pos, theirs.pos) < flat(q.pos, home))
        if (lead) give({ kind: 'support', mate: lead.id }, q => q === lead ? -Infinity : beside(lead)(q))
      } else if (hill && hill.team === team && !hill.contested) give({ kind: 'defend' }, watch(hill.pos))
      if (!free.length || w.mode === 'infection') continue
      // One friend for each person who is up to something, as long as others are left for the rest.
      for (const q of people) if (free.length > (hill || flags ? 1 : 0) && busy(q) && ![...this.jobs.values()].some(j => j.kind === 'support' && j.mate === q.id)) give({ kind: 'support', mate: q.id }, beside(q))
      // Without people about, friends pair up with a bot who has somewhere to be.
      if (!people.length && !hill && !flags && free.length > 2) {
        const lead = free.find(q => q.alive && like(q).loyal < 0.5)
        if (lead) { free.splice(free.indexOf(lead), 1); give({ kind: 'support', mate: lead.id }, beside(lead)) }
      }
    }
  }
}

const huddles = new WeakMap<World, Huddle>()
export function huddleFor(w: World): Huddle {
  let h = huddles.get(w)
  if (!h) huddles.set(w, h = new Huddle())
  return h
}
