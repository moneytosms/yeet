// The wind-up ducks: they waddle, wind up, bite, roll and fall over. Also what a mission puts in the world, and the marks on
// the ground that say where the boss will strike.
import * as THREE from 'three'
import { FOES } from '../../shared/constants.ts'
import type { Foe, FoeKind, GameEvent, MapDef, MapId, Vec3 } from '../../shared/types.ts'
import type { Frame } from './actors.ts'
import { casterOf, levelOf } from './items.ts'
import type { Level } from './lod.ts'
import { joint, type Models } from './models.ts'
import { floorBelow } from './near.ts'

export const FOE_PARTS = ['body', 'head', 'jaw', 'wing_l', 'wing_r', 'foot_l', 'foot_r', 'key'] as const
type Part = (typeof FOE_PARTS)[number]
/** What moves with what. */
export const FOE_PARENT: Record<Part, Part | null> = { body: null, head: 'body', jaw: 'head', wing_l: 'body', wing_r: 'body', foot_l: null, foot_r: null, key: 'body' }
const COAT: Record<FoeKind, number> = { nipper: 0xf6d25a, gunner: 0xe9c08a, roller: 0xd8694a, flyer: 0xf1e2c0, nest: 0xffffff, boss: 0xf6cf54 }
/** One boss per map, each with its own coat. */
const BOSS_COAT: Record<MapId, number> = { island: 0xf6cf54, volcano: 0x8a7468, canyon: 0xe0a066, city: 0xf0dfc0 }
const EMBER = 0xff7a42, FOAM = 0xf2f8f0, WHITE = new THREE.Color(1, 1, 1)

interface Seen { kind: FoeKind; age: number; at: THREE.Vector3; walked: number; speed: number; act: Foe['act']; since: number; hp: number; flash: number; key: number; roll: number; level?: Level }
/** What is left of a beaten foe: its pieces, flying. */
interface Scrap { kind: string; at: THREE.Vector3; vel: THREE.Vector3; turn: THREE.Quaternion; spin: THREE.Vector3; age: number; size: number; colour: THREE.Color; floor: number }

const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)
const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

export class FoeCrowd {
  private seen = new Map<number, Seen>()
  private scraps: Scrap[] = []
  private pivots = new Map<string, Map<string, THREE.Vector3>>()
  private levels = new Map<string, Level>()
  private map?: MapDef
  private m = Object.fromEntries(['root', ...FOE_PARTS].map((n) => [n, new THREE.Matrix4()])) as Record<Part | 'root', THREE.Matrix4>
  private hatAt = new THREE.Vector3()

  load(models: Models, map: MapDef) {
    this.map = map
    for (const [name, lods] of Object.entries(models)) if (name.startsWith('foe_') || name === 'generator') this.pivots.set(name, new Map(lods[0].map((j) => [j.name, j.pivot])))
    const hat = models[`hat_${map.id}` as keyof Models]
    if (hat) this.hatAt.copy(joint(hat[0], 'hat').pivot)
    this.seen.clear(); this.scraps = []; this.levels.clear()
  }

  events(ev: GameEvent[], fx: Frame['fx']) {
    if (!this.map) return
    for (const e of ev) {
      if (e.t === 'foehit') {
        fx.hit(e.pos, e.head)
        const s = this.seen.get(e.to)
        if (s) s.flash = 1
      } else if (e.t === 'foedown') this.burst(e.kind, e.pos, fx)
      else if (e.t === 'foeact') {
        if (e.kind === 'flyer') fx.poof(e.pos, 0xf7efdc, 14)
        else if (e.kind === 'roller') fx.dust(e.pos, 16)
        else if (e.kind === 'boss') fx.dust(e.pos, 40)
      }
    }
  }

  /** It comes apart: springs, a spinning key and feathers. */
  private burst(kind: FoeKind, pos: Vec3, fx: Frame['fx']) {
    const h = FOES[kind].height, name = `foe_${kind}`, mid = { x: pos.x, y: pos.y + h / 2, z: pos.z }
    if (kind === 'boss' || kind === 'nest') { fx.boom(mid); fx.confetti({ ...mid, y: mid.y + h / 3 }, kind === 'boss' ? 260 : 60) }
    fx.poof(mid, 0xfaf0d8, kind === 'boss' ? 60 : 14)
    const s = [...this.seen.values()].find((s) => s.kind === kind && s.at.distanceTo(new THREE.Vector3(pos.x, pos.y, pos.z)) < 3)
    const yaw = Math.random() * 6.28, parts = kind === 'nest' ? ['key'] : ['body', 'head', 'key', 'wing_l', 'wing_r', 'foot_l', 'foot_r'], k = kind === 'boss' ? 1.6 : 1
    for (const p of parts) {
      const pivot = this.pivots.get(name)?.get(p) ?? new THREE.Vector3(), a = Math.random() * 6.28, out = (2 + Math.random() * 3.5) * k
      this.scraps.push({
        kind: `${name}:${p}`, at: pivot.clone().applyAxisAngle(Y, yaw).add(pos as THREE.Vector3), turn: new THREE.Quaternion().setFromAxisAngle(Y, yaw), size: 1, age: 0,
        vel: new THREE.Vector3(Math.cos(a) * out, (p === 'key' ? 10 : 4 + Math.random() * 4) * k, Math.sin(a) * out), spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(kind === 'boss' ? 6 : 18),
        colour: s ? this.coat(kind) : WHITE, floor: pos.y,
      })
    }
    if (this.scraps.length > 90) this.scraps.splice(0, this.scraps.length - 90)
  }
  private coat(kind: FoeKind) { return new THREE.Color(kind === 'boss' ? BOSS_COAT[this.map!.id] : COAT[kind]) }
  private pick(key: string, at: THREE.Vector3, size: number, f: Frame): Level {
    const level = levelOf(this.levels.get(key), Math.max(0, at.distanceTo(f.camera.position) / size), f.detail)
    this.levels.set(key, level)
    return level
  }

  update(f: Frame) {
    // Still on their way.
    if (!this.map) return
    const { map } = this, { view, pool, fx, dt, time, calm } = f, ground = (x: number, z: number, y: number) => Math.max(map.heightAt(x, z), y)
    for (const foe of view.foes) this.duck(foe, f)
    for (const id of this.seen.keys()) if (!view.foes.some((q) => q.id === id)) this.seen.delete(id)

    // Pieces bounce a little, lie there and sink.
    const m = new THREE.Matrix4()
    this.scraps = this.scraps.filter((s) => (s.age += dt) < 2.6)
    for (const s of this.scraps) {
      s.vel.y -= 20 * dt
      s.at.addScaledVector(s.vel, dt)
      const floor = ground(s.at.x, s.at.z, s.floor - 3) + 0.12
      if (s.at.y < floor && s.vel.y < 0) { s.at.y = floor; s.vel.multiplyScalar(0.45); s.vel.y *= -1; s.spin.multiplyScalar(0.4) }
      const w = s.spin.length()
      if (w > 0.1) s.turn.premultiply(new THREE.Quaternion().setFromAxisAngle(s.spin.clone().normalize(), w * dt))
      pool.add(s.kind, 1, m.compose(s.at, s.turn, new THREE.Vector3().setScalar(s.size * (1 - ease(2, 2.6, s.age)))), { colour: s.colour })
    }

    const mission = view.objective.mission
    if (!mission) return
    const spin = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1)
    for (const [n, t] of (mission.things ?? []).entries()) {
      const at = new THREE.Vector3(t.pos.x, t.pos.y, t.pos.z), near = at.distanceTo(f.focus) < f.detail.shadows
      if (t.kind === 'key') {
        const held = t.carrier !== null, bob = calm ? 0 : Math.sin(time * 2.4 + n) * 0.12
        at.y += (held ? 0.1 : 1.05) + bob
        spin.setFromAxisAngle(Y, time * 1.8 + n)
        pool.add('mission_key', this.pick('key' + n, at, 1, f), m.compose(at, spin, one.clone().setScalar(held ? 0.8 : 1.5)), { shadow: near ? 2 : 0 })
        fx.signs.add({ shape: 'glow', at: at.clone(), size: 2.6, colour: EMBER, alpha: 0.35, light: true })
        if (!held) fx.signs.add({ shape: 'ring', at: new THREE.Vector3(t.pos.x, t.pos.y + 0.08, t.pos.z), flat: true, size: 2.4, thick: 0.08, alpha: 0.85, colour: EMBER })
      } else if (t.kind === 'generator') {
        const low = t.hp < 0.4, shake = calm ? 0 : Math.sin(time * 60) * 0.012
        at.x += shake
        const level = this.pick('gen', at, 1.6, f)
        pool.add('generator:body', level, m.compose(at, spin.identity(), one), { shadow: near ? casterOf(level) : 0 })
        const p = this.pivots.get('generator')?.get('key') ?? Y
        pool.add('generator:key', level, m.compose(at.clone().add(p), spin.setFromAxisAngle(Z, time * 3), one))
        fx.signs.add({ shape: 'glow', at: new THREE.Vector3(at.x, at.y + 1.5, at.z), size: 3, colour: low && Math.sin(time * 12) > 0 ? 0xe2583c : 0xffb070, alpha: 0.45, light: true })
        if (Math.random() < dt * (low ? 16 : 3)) fx.dust({ x: at.x, y: at.y + 1.9, z: at.z + 0.2 }, 1)
      } else {
        const level = this.pick('cart', at, 1.6, f)
        spin.setFromAxisAngle(Y, t.yaw)
        pool.add('duck_cart', level, m.compose(at, spin, one), { shadow: near ? casterOf(level) : 0 })
        fx.signs.add({ shape: 'ring', at: new THREE.Vector3(at.x, at.y + 0.1, at.z), flat: true, size: 20, thick: 0.02, alpha: 0.35, colour: 0xf6eedd })
      }
    }
    // Lights rise from where the job is, to be seen over walls.
    const free = (mission.things ?? []).filter((t) => t.kind === 'key' && t.carrier === null)
    if (mission.goal && !mission.boss) for (const at of free.length ? free.map((t) => t.pos) : [mission.goal.pos]) for (let i = 0; i < 7; i++) {
      const k = calm ? (i + 0.5) / 7 : (i / 7 + time * 0.09) % 1
      fx.signs.add({ shape: 'glow', at: new THREE.Vector3(at.x, at.y + 2.5 + k * 13, at.z), size: 1.5 - k * 0.5, colour: 0xffb37a, alpha: 0.95 * Math.min(1, k * 6, (1 - k) * 3), light: true })
    }
    if (mission.goal && !mission.boss && !(mission.things ?? []).some((t) => t.kind === 'cart')) {
      const { pos, radius } = mission.goal
      fx.signs.add({ shape: 'ring', at: new THREE.Vector3(pos.x, pos.y + 0.1, pos.z), flat: true, size: radius * 2, thick: 0.04, alpha: 0.75, colour: 0xf6eedd })
    }

    const waves = (mission.warn ?? []).filter((h) => h.kind === 'wave').length
    for (const h of mission.warn ?? []) {
      if (h.kind === 'wave') {
        // A wall of foam, or of grit, that runs over the ground.
        const n = Math.min(waves > 2 ? 34 : 52, Math.max(18, Math.round(h.radius * 3.2))), wet = map.id === 'island', fade = 1 - ease(0.85, 1, h.done)
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + (i % 2) * 0.03, x = h.pos.x + Math.cos(a) * h.radius, z = h.pos.z + Math.sin(a) * h.radius, y = Math.max(map.waterY, map.heightAt(x, z))
          const size = Math.max(1.3, h.radius * 0.17) * (1 + 0.25 * Math.sin(i * 2.7 + time * 9))
          fx.signs.add({ shape: 'glow', at: new THREE.Vector3(x, Math.abs(y - h.pos.y) < 5 ? y + 0.4 : h.pos.y + 0.4, z), size: size * 1.5, colour: wet ? FOAM : i % 3 ? 0xffb27a : EMBER, alpha: 0.85 * fade })
        }
        for (const [k, alpha] of [[2, 0.9], [1.9, 0.5]] as const) fx.signs.add({ shape: 'ring', at: new THREE.Vector3(h.pos.x, h.pos.y + 0.25, h.pos.z), flat: true, size: h.radius * k, thick: Math.min(0.3, 1 / h.radius), alpha: alpha * fade, colour: wet ? FOAM : EMBER })
      } else if (h.kind === 'spot') {
        const at = new THREE.Vector3(h.pos.x, h.pos.y + 0.14, h.pos.z), beat = calm ? 1 : 0.8 + 0.2 * Math.sin(time * (8 + h.done * 18))
        fx.signs.add({ shape: 'ring', at, flat: true, size: h.radius * 2, thick: 0.07, alpha: 0.95, colour: 0xd8432a })
        fx.signs.add({ shape: 'glow', at: at.clone(), flat: true, size: h.radius * 2.6 * (0.3 + h.done * 0.7), alpha: 0.75 * beat, colour: 0xd8432a })
        fx.signs.add({ shape: 'ring', at: at.clone(), flat: true, size: h.radius * 2 * (1 - h.done * 0.95), thick: 0.06, alpha: 0.8, colour: EMBER })
      } else {
        const gx = -Math.sin(h.yaw), gz = -Math.cos(h.yaw)
        for (let d = 4; d < h.radius; d += 2.6) {
          const x = h.pos.x + gx * d, z = h.pos.z + gz * d, y = map.heightAt(x, z), lit = (d / h.radius + 1 - ((time * 1.8) % 1)) % 1
          if (Math.abs(y - h.pos.y) < 4) fx.signs.add({ shape: 'glow', at: new THREE.Vector3(x, y + 0.25, z), flat: true, size: 8, alpha: 0.35 + 0.5 * lit, colour: 0xd8432a })
        }
      }
    }
  }

  private duck(foe: Foe, f: Frame) {
    const map = this.map!, { pool, fx, dt, time, calm, detail } = f, { kind } = foe, big = kind === 'boss', { height, radius } = FOES[kind]
    let s = this.seen.get(foe.id)
    const at = new THREE.Vector3(foe.pos.x, foe.pos.y, foe.pos.z)
    if (!s) this.seen.set(foe.id, (s = { kind, age: 0, at: at.clone(), walked: Math.random() * 6, speed: 0, act: foe.act, since: 0, hp: foe.hp, flash: 0, key: Math.random() * 6, roll: 0 }))
    s.age += dt; s.since += dt
    if (s.act !== foe.act) { s.act = foe.act; s.since = 0 }
    const moved = Math.min(2, Math.hypot(at.x - s.at.x, at.z - s.at.z)), rise = at.y - s.at.y
    s.at.copy(at)
    s.walked += moved / (big ? 1.5 : height * 0.42)
    s.speed += ((dt ? moved / dt : 0) - s.speed) * Math.min(1, dt * 10)
    s.flash = Math.max(0, s.flash - dt * 7)
    const wind = foe.act === 'wind', hit = foe.act === 'hit', out = foe.act === 'stun', pace = Math.min(1, s.speed / 2)
    s.key += dt * (wind ? 22 : hit ? 14 : out ? 0 : 3 + s.speed * 0.6)
    s.level = levelOf(s.level, Math.max(0, at.distanceTo(f.camera.position) - radius) / (big ? 5 : kind === 'roller' ? 1.6 : 1), detail)
    if (!f.frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(at.x, at.y + height / 2, at.z), height * 1.1))) return

    const name = `foe_${kind}`, pivots = this.pivots.get(name)
    if (!pivots) return
    const casts = at.distanceTo(f.focus) - radius < detail.shadows, colour = this.coat(kind).lerp(WHITE, s.flash * 0.9)
    const grow = calm || kind === 'nest' ? 1 : ease(0, 0.35, s.age), step = Math.sin(s.walked), air = Math.abs(rise) > 0.02 * (dt * 60 || 1) && s.speed > 1 && kind !== 'flyer'
    const tremble = wind && !calm ? Math.sin(time * 75) * (big ? 0.012 : 0.05) * Math.min(1, s.since * 2) : 0
    const e = new THREE.Euler(0, foe.yaw, 0, 'YXZ'), body = new THREE.Euler(0, 0, 0, 'YXZ'), head = new THREE.Euler(), jaw = new THREE.Euler(), wing = { l: new THREE.Euler(), r: new THREE.Euler() }, feet = { l: new THREE.Euler(), r: new THREE.Euler() }
    let lift = 0, squash = 1
    if (kind === 'flyer') {
      const beat = wind ? 1.05 : hit ? 0.35 + Math.sin(time * 5) * 0.08 : Math.sin(time * 15 + foe.id) * 0.62
      wing.l.z = -beat; wing.r.z = beat
      e.x = wind ? 0.5 : hit ? -0.32 : 0
      lift = calm ? 0 : Math.sin(time * 3 + foe.id) * 0.12
      feet.l.x = feet.r.x = -0.9
    } else if (kind === 'nest') {
      squash = 1 + (wind && !calm ? Math.sin(time * 22) * 0.05 : 0)
    } else {
      // The waddle of something that was wound up too tight.
      body.z = step * (big ? 0.075 : 0.2) * pace
      lift = Math.abs(Math.cos(s.walked)) * height * 0.035 * pace
      feet.l.x = step * 0.75 * pace; feet.r.x = -step * 0.75 * pace
      head.x = Math.cos(s.walked * 2) * 0.06 * pace
      const flap = big ? 0.12 : 0.25
      wing.l.z = -flap * pace * (0.5 + 0.5 * step); wing.r.z = flap * pace * (0.5 - 0.5 * step)
      if (air) { wing.l.z = -1.1 - Math.sin(time * 30) * 0.3; wing.r.z = 1.1 + Math.sin(time * 30) * 0.3; feet.l.x = feet.r.x = -0.7 }
    }
    s.roll = kind === 'roller' && hit ? s.roll + moved / 0.95 : 0
    if (wind && kind !== 'flyer' && kind !== 'nest') {
      // Crouches, leans back, opens its beak: it means it.
      const k = ease(0, 0.35, s.since)
      squash = 1 - 0.13 * k
      body.x = (kind === 'gunner' ? 0.06 : 0.24) * k
      head.x = (kind === 'gunner' ? 0.05 : -0.12) * k
      jaw.x = (kind === 'gunner' ? 0 : 0.5) * k
      wing.l.z = -0.95 * k; wing.r.z = 0.95 * k
      if (kind === 'roller' && Math.random() < dt * 20) fx.dust({ x: at.x, y: at.y + 0.2, z: at.z }, 1)
    } else if (hit && kind !== 'flyer' && kind !== 'nest') {
      if (kind === 'roller') { body.x = -s.roll; lift = 0.35; if (Math.random() < dt * 25) fx.dust({ x: at.x, y: at.y + 0.2, z: at.z }, 1) }
      else { body.x = kind === 'gunner' ? 0.16 * Math.max(0, 1 - s.since * 6) : -0.3; jaw.x = kind === 'nipper' ? 0.55 * Math.abs(Math.cos(s.since * 16)) : 0.4; wing.l.z = -0.7; wing.r.z = 0.7 }
    } else if (out) {
      const k = ease(0, 0.2, s.since)
      body.z = (big ? 0.1 : 0.35) * Math.sin(time * 5) * k; body.x = (big ? -0.3 : 0.2) * k
      head.z = 0.35 * Math.sin(time * 6 + 1) * k; jaw.x = 0.35 * k
      feet.l.x = -0.5 * k; feet.r.x = 0.4 * k
      lift = big ? -1.1 * k : 0
      for (let i = 0; i < 4; i++) {
        const a = time * 4 + (i / 4) * 6.283, r = radius * (big ? 0.6 : 1.1)
        fx.signs.add({ shape: 'star', at: new THREE.Vector3(at.x + Math.cos(a) * r, at.y + height * (big ? 0.98 : 1.18), at.z + Math.sin(a) * r), size: big ? 1.6 : 0.42, colour: 0xfff0c0, turn: time * 3 + i })
      }
    }
    const M = this.m, q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), wide = 1 / Math.sqrt(squash)
    M.root.compose(new THREE.Vector3(at.x + tremble, at.y + lift, at.z), q.setFromEuler(e), new THREE.Vector3(grow * wide, grow * squash, grow * wide))
    const level = s.level
    const put = (p: Part, turn: THREE.Euler, about?: number) => {
      const pivot = pivots.get(p)
      if (!pivot) return
      const up = FOE_PARENT[p], from = (up && pivots.get(up)) || ZERO, rel = pivot.clone().sub(from)
      // A ball rolls about its middle, not about its hips.
      if (about) M[p].makeTranslation(0, about, 0).multiply(new THREE.Matrix4().makeRotationFromEuler(turn)).multiply(new THREE.Matrix4().makeTranslation(0, pivot.y - about, 0)).premultiply(M.root)
      else M[p].compose(rel, q.setFromEuler(turn), one).premultiply(up ? M[up] : M.root)
      pool.add(`${name}:${p}`, level, M[p], { colour, shadow: casts && (p !== 'jaw' && p !== 'key' || big) ? casterOf(level) : 0 })
    }
    put('body', body, kind === 'roller' && hit ? 1.1 : undefined)
    put('head', head); put('jaw', jaw)
    put('wing_l', wing.l); put('wing_r', wing.r)
    if (!(kind === 'roller' && hit)) { put('foot_l', feet.l); put('foot_r', feet.r) }
    put('key', new THREE.Euler(0, 0, s.key))
    if (big) {
      const hat = `hat_${map.id}`, neck = pivots.get('head')!
      pool.add(hat, level, new THREE.Matrix4().makeTranslation(this.hatAt.x - neck.x, this.hatAt.y - neck.y, this.hatAt.z - neck.z).premultiply(M.head), { shadow: casts ? casterOf(level) : 0 })
      // The one thing worth hitting.
      const key = new THREE.Vector3(0, 0, 1.2).applyMatrix4(M.key)
      fx.signs.add({ shape: 'ring', at: key, size: 4.4 + Math.sin(time * 5) * 0.3, thick: 0.06, colour: EMBER, alpha: out ? 1 : 0.55 })
      if (out) fx.signs.add({ shape: 'glow', at: key.clone(), size: 7, colour: EMBER, alpha: 0.5, light: true })
    }
    if (!casts || f.detail.shadows === 0 || kind === 'flyer') {
      const floor = kind === 'flyer' ? floorBelow(f.near.map, at.x, at.y, at.z) : at.y
      pool.blob(at.x, floor, at.z, radius * 1.3)
    }
    // Eyes light up before it strikes.
    if (wind && !big && kind !== 'nest') {
      const p = new THREE.Vector3(0, 0.3 * radius, -radius * 0.9).applyMatrix4(M.head), k = Math.min(1, s.since / 0.6)
      fx.signs.add({ shape: 'glow', at: p, size: height * (0.5 + k * 0.9), colour: EMBER, alpha: 0.75 * k, light: true })
      fx.signs.add({ shape: 'ring', at: new THREE.Vector3(at.x, (kind === 'flyer' ? map.heightAt(at.x, at.z) : at.y) + 0.1, at.z), flat: true, size: radius * 5 * (1.4 - k * 0.7), thick: 0.12, alpha: 0.9 * k, colour: 0xd8432a })
    }
  }
}
const ZERO = new THREE.Vector3()
