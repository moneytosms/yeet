import { BOSS_NAMES, roomy } from '../boss.ts'
import { navFor } from '../bots/nav.ts'
import { overview, stretch, type Step, type Taste } from '../bots/route.ts'
import { DT, TICK_RATE } from '../constants.ts'
import { addFoe, hideout, might, ticks } from '../foes.ts'
import { floorUnder } from '../movement.ts'
import { random } from '../rng.ts'
import type { World } from '../sim.ts'
import { canSee, rayWorld } from '../space.ts'
import type { FoeKind, GameEvent, Mission, MissionThing, Player, Vec3 } from '../types.ts'
import type { ModeRules } from './index.ts'
import { MISSIONS, type Spot, type Stage } from './stages.ts'

const LIVES = 3
const DOWN = 10 * TICK_RATE
/** Seconds to get ready before the first stage, and between stages. */
const READY = 9, PAUSE = 7
/** How close friends must be to push the cart, how close ducks stop it, and its speed. */
const CART = { near: 10, foe: 4.5, speed: 2.6 }
const TOUCH = 1.8
/** What turns up in each stage. */
const MIX: FoeKind[][] = [
  ['nipper', 'nipper', 'nipper', 'gunner'],
  ['nipper', 'nipper', 'gunner', 'flyer'],
  ['nipper', 'gunner', 'flyer', 'nipper', 'roller'],
  ['nipper', 'nipper', 'gunner', 'flyer', 'roller'],
  ['nipper', 'nipper', 'gunner'],
]
const ROLL: Taste = { ways: { hop: 40, leap: 400, drop: 400, zip: 4000, pad: 4000, vent: 4000, hook: 4000 }, hook: 1, danger: new Map(), salt: 0, drive: true, zone: null }
const NONE = new Set<number>()

export interface MissionState {
  mission: Mission
  /** Tick the current stage begins. */
  begins: number
  live: boolean
  /** Players the shared lives were counted for. */
  counted: number
  /** Tick each fallen player may come back. */
  back: Map<number, number>
  /** Next tick more ducks arrive. */
  wave: number
  cart: { path: Step[]; route: number[]; to: number; length: number } | null
  origin: Vec3[]
  nests: number[]
  boss: number
  end: { won: boolean; at: number } | null
}

const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z)
const near = (p: Player, at: Vec3, r: number) => p.alive && flat(p.pos, at) < r && Math.abs(p.pos.y - at.y) < 4
const list = (w: World) => MISSIONS[w.map.id].stages
const snap = (w: World, [x, y, z]: Spot): Vec3 => { const nav = navFor(w.map); return nav.point(nav.nearest(x, z, y)) }
const say = (ev: GameEvent[], text: string) => ev.push({ t: 'objective', text, team: 1 })
const thing = (kind: MissionThing['kind'], pos: Vec3): MissionThing => ({ kind, pos: { ...pos }, yaw: 0, hp: 1, carrier: null })

/** The most open floor near a spot, so that a nest is not hidden between trees. */
function clearing(w: World, s: Spot): Vec3 {
  const nav = navFor(w.map), about = snap(w, s)
  let best = about, top = -1
  for (let n = 0; n < 17; n++) {
    const r = n ? 4 + (n % 2) * 5 : 0, node = nav.nodeAt(about.x + Math.cos(n * 0.785) * r, about.z + Math.sin(n * 0.785) * r, about.y + 2)
    if (!nav.open(node) || Math.abs(nav.floor[node] - about.y) > 4) continue
    const at = nav.point(node), low = { x: at.x, y: at.y + 1.2, z: at.z }
    let seen = 0
    for (let k = 0; k < 10; k++) {
      const x = at.x + Math.cos(k * 0.628) * 10, z = at.z + Math.sin(k * 0.628) * 10
      if (canSee(w.map, low, { x, y: Math.max(at.y, w.map.heightAt(x, z)) + 1.6, z })) seen++
    }
    if (seen > top) { top = seen; best = at }
  }
  return best
}

/** Where the job is. */
function place(w: World, s: Stage): { pos: Vec3; radius: number } {
  if (s.kind === 'nest') return { pos: clearing(w, s.nests[0]), radius: 6 }
  if (s.kind === 'escort') return { pos: snap(w, s.from), radius: 4 }
  return { pos: snap(w, s.at), radius: s.kind === 'hold' ? 9 : s.kind === 'keys' ? 3.5 : s.kind === 'boss' ? 16 : 8 }
}

/** Points the way to a stage and lets everyone breathe. */
function prepare(w: World, st: MissionState, n: number, seconds: number) {
  const s = list(w)[n], m = st.mission
  Object.assign(m, { stage: n + 1, text: s.text, goal: place(w, s), done: 0, things: [], warn: [], boss: null })
  st.begins = w.tick + ticks(seconds)
  st.live = false
  st.cart = null
  if (s.kind === 'defend') m.things = [thing('generator', m.goal!.pos)]
  if (s.kind === 'escort') m.things = [thing('cart', m.goal!.pos)]
  if (s.kind === 'keys') {
    st.origin = s.keys.map(k => snap(w, k))
    m.things = st.origin.map(at => thing('key', at))
  }
}

/** Straight to a stage, for looking at it. */
export function skipTo(w: World, stage: number) {
  prepare(w, w.modeState.missions!, stage - 1, 1)
  for (const p of w.players) Object.assign(p, missions.spawnAt!(w, p))
}

function open(w: World, ev: GameEvent[], st: MissionState, s: Stage) {
  st.live = true
  st.wave = w.tick
  say(ev, s.text)
  if (s.kind === 'nest') st.nests = s.nests.map(at => addFoe(w, 'nest', clearing(w, at))!.id)
  if (s.kind === 'escort') {
    const nav = navFor(w.map), from = st.mission.things![0].pos, a = nav.nearest(from.x, from.z, from.y), to = nav.nearest(s.at[0], s.at[2], s.at[1])
    let route = overview(nav, a, to, ROLL)
    // Too narrow for a cart somewhere: then it squeezes through.
    if (route.at(-1) !== nav.region[to]) route = overview(nav, a, to, { ...ROLL, drive: false })
    st.cart = { path: [], route, to, length: flat(from, nav.point(to)) }
  }
  if (s.kind === 'boss') {
    const f = addFoe(w, 'boss', roomy(w, snap(w, s.at)))!, b = f.boss!
    st.boss = f.id
    b.reach = s.reach
    b.armoured = w.map.id === 'canyon'
    if (s.climb) b.roof = { foot: snap(w, s.climb.foot), top: snap(w, s.climb.top) }
    ev.push({ t: 'foeact', kind: 'boss', pos: { ...f.pos } })
  }
}

/** One tick of a job. True when it is done. */
function work(w: World, ev: GameEvent[], st: MissionState, s: Stage): boolean {
  const m = st.mission, goal = m.goal!
  switch (s.kind) {
    case 'hold': {
      const here = w.players.filter(p => near(p, goal.pos, goal.radius)).length
      if (here) m.done += DT / s.seconds * Math.min(1.5, 0.75 + here * 0.25)
      return m.done >= 1
    }
    case 'defend': {
      const g = m.things![0]
      m.done += DT / s.seconds
      if (g.hp <= 0) {
        // Kicked back to life, at a price.
        g.hp = 1
        m.done *= 0.5
        m.lives = Math.max(0, m.lives - 2)
        ev.push({ t: 'boom', pos: { x: g.pos.x, y: g.pos.y + 1, z: g.pos.z } })
        say(ev, 'Generator broken: two lives lost')
      }
      return m.done >= 1
    }
    case 'keys': {
      const keys = m.things!, brought = 3 - keys.length
      for (const k of [...keys]) {
        const p = w.players.find(p => p.id === k.carrier)
        if (k.carrier !== null && !p?.alive) {
          // It falls where its carrier fell, unless nobody could get it there.
          const nav = navFor(w.map), node = nav.nearest(k.pos.x, k.pos.z, k.pos.y - 2)
          k.pos = nav.point(node); k.carrier = null
        }
        if (k.carrier === null) {
          const by = w.players.find(p => near(p, k.pos, TOUCH) && !keys.some(o => o.carrier === p.id))
          if (by) { k.carrier = by.id; ev.push({ t: 'pickup', by: by.id, kind: 'health', pos: { ...k.pos } }) }
        } else if (p) {
          k.pos = { x: p.pos.x, y: p.pos.y + 2.1, z: p.pos.z }
          if (near(p, goal.pos, goal.radius)) {
            keys.splice(keys.indexOf(k), 1)
            p.score += 5
            say(ev, keys.length ? `${keys.length} key${keys.length > 1 ? 's' : ''} to go` : 'All keys in')
          }
        }
      }
      m.done = brought / 3
      return keys.length === 0
    }
    case 'escort': {
      const c = m.things![0], cart = st.cart!, nav = navFor(w.map)
      const pushing = w.players.some(p => near(p, c.pos, CART.near)), blocked = w.foes.some(f => f.kind !== 'flyer' && flat(f.pos, c.pos) < CART.foe && Math.abs(f.pos.y - c.pos.y) < 3)
      goal.pos = c.pos
      m.text = pushing && blocked ? 'Ducks are blocking the cart' : pushing ? s.text : 'Stay close to the cart'
      if (!pushing || blocked) return false
      if (cart.path.length < 4) {
        const a = cart.path.at(-1)?.node ?? nav.nearest(c.pos.x, c.pos.z, c.pos.y)
        cart.path.push(...stretch(nav, a, cart.to, cart.route, { ...ROLL, drive: cart.route.length > 0 }, NONE))
      }
      const next = cart.path[0]
      if (!next) return true
      const at = nav.point(next.node), dx = at.x - c.pos.x, dz = at.z - c.pos.z, d = Math.hypot(dx, dz), go = CART.speed * DT, k = Math.min(1, go / (d || 1))
      if (d <= go + 0.05) cart.path.shift()
      if (d > 0.1) { const want = Math.atan2(-dx, -dz), off = want - c.yaw; c.yaw += (off - Math.PI * 2 * Math.round(off / (Math.PI * 2))) * 0.12 }
      const x = c.pos.x + dx * k, z = c.pos.z + dz * k, floor = Math.max(floorUnder(w.map, x, c.pos.y + 0.8, z), Math.min(c.pos.y, at.y))
      c.pos = { x, y: c.pos.y + (floor - c.pos.y) * 0.3, z }
      m.done = Math.max(m.done, Math.min(0.99, 1 - flat(c.pos, nav.point(cart.to)) / cart.length))
      return flat(c.pos, nav.point(cart.to)) < 1.5
    }
    case 'nest': {
      const left = w.foes.filter(f => st.nests.includes(f.id))
      m.done = 1 - left.reduce((n, f) => n + f.hp, 0) / st.nests.length
      if (left.length) goal.pos = left[0].pos
      for (const f of left) f.act = w.tick % 90 < 20 ? 'wind' : 'walk'
      return !left.length
    }
    case 'boss': {
      const f = w.foes.find(f => f.id === st.boss)
      m.boss = { name: BOSS_NAMES[w.map.id], hp: f?.hp ?? 0 }
      m.warn = f?.boss?.hazards ?? []
      if (f) goal.pos = f.pos
      m.done = 1 - (f?.hp ?? 0)
      return !f
    }
  }
}

/** Sends in more ducks: never too many at once, always from out of sight, more as it goes on. */
function reinforce(w: World, st: MissionState, s: Stage) {
  if (w.tick < st.wave) return
  const { crowd, wait } = might(w), n = st.mission.stage - 1, most = Math.min(23, Math.round((s.kind === 'boss' ? 6 : 9 + n * 1.5) * crowd))
  st.wave = w.tick + ticks((s.kind === 'boss' ? 8 : 4) * wait)
  const team = w.players.filter(p => p.alive), alive = w.foes.filter(f => f.kind !== 'nest' && f.kind !== 'boss').length
  if (!team.length || alive >= most) return
  const nest = s.kind === 'nest' ? w.foes.filter(f => f.kind === 'nest') : []
  // Around the job, or around whoever is still on the way to it.
  const who = team[Math.floor(random(w) * team.length)], goal = st.mission.goal!.pos, about = flat(who.pos, goal) > 40 || random(w) < 0.4 ? who.pos : goal
  const count = Math.min(most - alive, Math.max(2, Math.round((2 + random(w) * 2) * crowd)))
  const from = nest.length ? null : hideout(w, about, 24, 40)
  for (let k = 0; k < count; k++) {
    const kind = MIX[n][Math.floor(random(w) * MIX[n].length)]
    // Rollers are a treat: two at a time will do.
    if (kind === 'roller' && w.foes.filter(f => f.kind === 'roller').length > 1) continue
    if (nest.length && random(w) < 0.6) { const at = nest[k % nest.length].pos; addFoe(w, kind, hideout(w, at, 2.5, 6)) }
    else addFoe(w, kind, from && k ? hideout(w, from, 1, 5) : from ?? hideout(w, about, 24, 40))
  }
}

/** Everyone who is down may come back at once, for free. */
function revive(w: World, st: MissionState) {
  for (const p of w.players) if (!p.alive) { st.back.set(p.id, -1); w.secrets.get(p.id)!.respawnAt = w.tick }
}

function finish(w: World, ev: GameEvent[], st: MissionState, won: boolean) {
  st.end = { won, at: w.tick + ticks(won ? 6 : 3.5) }
  const m = st.mission
  m.text = won ? `${BOSS_NAMES[w.map.id]} is beaten` : 'The ducks win this time'
  m.goal = null; m.warn = []; m.things = []; m.boss = null
  say(ev, m.text)
  if (won) {
    m.done = 1
    for (const f of w.foes) ev.push({ t: 'foedown', by: null, kind: f.kind, pos: { ...f.pos } })
    w.foes = []
    w.projectiles = w.projectiles.filter(r => r.owner)
    revive(w, st)
  }
}

export const missions: ModeRules = {
  respawns: true,
  // Ducks leave no rounds behind and a wave can last minutes.
  endless: true,
  chaos: false,
  crew: 4,
  respawnSeconds: 10,
  team: () => 1,
  start(w) {
    const st: MissionState = {
      mission: { stage: 1, stages: list(w).length, text: '', goal: null, done: 0, lives: 0, boss: null, things: [], warn: [] },
      begins: 0, live: false, counted: 0, back: new Map(), wave: 0, cart: null, origin: [], nests: [], boss: 0, end: null,
    }
    w.modeState.missions = st
    w.objective.mission = st.mission
    prepare(w, st, 0, READY)
  },
  tick(w, ev) {
    const st = w.modeState.missions!, m = st.mission
    // Whoever joins brings their own lives.
    if (w.players.length > st.counted) { m.lives += (w.players.length - st.counted) * LIVES; st.counted = w.players.length }
    if (st.end) return
    if (w.players.length && m.lives <= 0 && !w.players.some(p => p.alive || st.back.get(p.id) === -1)) return finish(w, ev, st, false)
    const s = list(w)[m.stage - 1]
    if (!st.live) { if (w.tick >= st.begins) open(w, ev, st, s); return }
    reinforce(w, st, s)
    if (!work(w, ev, st, s)) return
    w.teamScores[1] = m.stage
    if (m.stage === m.stages) return finish(w, ev, st, true)
    say(ev, `Stage ${m.stage} done. Everyone is back`)
    revive(w, st)
    prepare(w, st, m.stage, PAUSE)
  },
  onKill(w, _killer, victim) { w.modeState.missions!.back.set(victim.id, w.tick + DOWN) },
  mayRespawn(w, p) {
    const st = w.modeState.missions!, at = st.back.get(p.id) ?? 0
    if (st.end && !st.end.won) return false
    if (at === -1) { st.back.delete(p.id); return true }
    if (w.tick < at || st.mission.lives <= 0) return false
    st.mission.lives--
    return true
  },
  spawnAt(w, p) {
    const st = w.modeState.missions
    if (!st) return null
    const nav = navFor(w.map), mates = w.players.filter(q => q !== p && q.alive), pal = mates.find(q => !q.bot) ?? mates[0]
    const about = pal ? nav.point(nav.nearest(pal.pos.x, pal.pos.z, pal.pos.y)) : w.tick - (st.begins - ticks(READY)) < 30 && st.mission.stage === 1 ? snap(w, MISSIONS[w.map.id].start) : st.mission.goal?.pos ?? snap(w, MISSIONS[w.map.id].start)
    let best = about, top = -Infinity
    for (let n = 0; n < 14; n++) {
      const a = random(w) * 6.283, r = 2 + random(w) * 7, node = nav.nodeAt(about.x + Math.cos(a) * r, about.z + Math.sin(a) * r, about.y + 1)
      if (!nav.open(node) || nav.weight[node] > 3) continue
      const at = nav.point(node), foe = Math.min(12, ...w.foes.map(f => flat(f.pos, at))), crowd = mates.some(q => flat(q.pos, at) < 1.3) ? 20 : 0
      // Not in somebody's bathroom.
      const roof = rayWorld(w.map, { x: at.x, y: at.y + 1.5, z: at.z }, { x: 0, y: 1, z: 0 }, 9) < 9 ? 14 : 0
      const score = foe - Math.abs(at.y - about.y) * 2 - crowd - roof
      if (score > top) { top = score; best = at }
    }
    const look = st.mission.goal?.pos ?? about
    return { pos: best, yaw: Math.atan2(best.x - look.x, best.z - look.z), team: 1 }
  },
  finished(w) { const end = w.modeState.missions?.end; return !!end && w.tick >= end.at },
  winner(w) { return { team: w.modeState.missions?.end?.won ? 1 : 2 } },
}
