// Soldiers, their guns and name tags, buggies, and the first-person view model.
import * as THREE from 'three'
import { MODES, PLAYER, ZIP } from '../../shared/constants.ts'
import type { ClassId, Gadget, MapDef, MapLook, Player, Snapshot, Vec3, Vehicle, WeaponId } from '../../shared/types.ts'
import type { CameraState } from './api.ts'
import { Body, MIDDLE } from './bodies.ts'
import { FLASH_SECONDS, starFlash, type Effects } from './effects.ts'
import { casterOf, levelOf, type Detail } from './items.ts'
import type { Level } from './lod.ts'
import { CLASS_IDS, flat, GUNS, joint, type Model, type Models } from './models.ts'
import { floorBelow, type Near } from './near.ts'
import { paintMaterial, type Pool } from './pool.ts'
import { cadence, pose, THROWN, type Angles, type Motion, type Pose } from './pose.ts'
import { Ropes } from './rope.ts'
import { bounce, sunTint } from './world.ts'

export const TEAM_COLOURS = [new THREE.Color(0xe9e4d6), new THREE.Color(0xd4503c), new THREE.Color(0x1f97a2)]
const LONERS = [0xc85a3a, 0x3d8f86, 0x7d8f3f, 0xb4607a, 0xe3d7bd, 0x5c7182, 0x8c4a3c, 0x4e9a64].map((c) => new THREE.Color(c))
export const colourOf = (p: { id: number; team: number }) => (p.team ? TEAM_COLOURS[p.team] : LONERS[p.id % LONERS.length])

/** Head size while the big heads event runs. */
const BIG_HEAD = 2.5
/** Seconds a body lies there before it sinks away. */
const LIE = 2.6

interface Actor extends Motion {
  deadFor: number; muzzle: THREE.Vector3; hand: THREE.Vector3; tag?: THREE.Sprite; tagKey?: string; level?: Level
  /** Head size, and how fast it is changing: a spring. */
  head: number; headSpeed: number
  body?: Body
  /** What the killing blow added, if it came before the body did. */
  blow: THREE.Vector3
  /** Last movement while alive. */
  vel: THREE.Vector3
  trail: number
  /** Steps taken so far. */
  beat: number
}
const newActor = (id: number): Actor => ({ phase: id, deadFor: 0, recoil: 0, flinch: 0, airborne: 0, ride: 0, land: 0, muzzle: new THREE.Vector3(), hand: new THREE.Vector3(), head: 1, headSpeed: 0, blow: new THREE.Vector3(), vel: new THREE.Vector3(), trail: 0, beat: 0 })
type Part = 'body' | 'head' | 'arm_l' | 'arm_r' | 'leg_l' | 'leg_r' | 'shin_l' | 'shin_r' | 'hand'

const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector3()
/** out = parent * translate(x, y, z) * rotate(angles) * scale */
function child(out: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, z: number, a: Angles, order: THREE.EulerOrder = 'XYZ', scale = 1) {
  return out.compose(v.set(x, y, z), q.setFromEuler(e.set(a[0], a[1], a[2], order)), size.setScalar(scale)).premultiply(parent)
}

function nameTag(name: string, colour: THREE.Color): THREE.Sprite {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const g = c.getContext('2d')!
  g.font = '600 32px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const w = Math.min(240, g.measureText(name).width + 40)
  g.fillStyle = 'rgba(24,27,26,0.6)'
  g.beginPath()
  g.roundRect(128 - w / 2, 8, w, 46, 8)
  g.fill()
  g.fillStyle = '#' + colour.getHexString()
  g.fillRect(128 - w / 2 + 8, 46, w - 16, 4)
  g.fillStyle = '#f7f3e8'
  g.fillText(name, 128, 28, 220)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false, toneMapped: false, fog: false }))
  s.scale.set(0.12, 0.03, 1)
  s.renderOrder = 10
  return s
}

const WHEELS = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']

/** Every posable or movable piece, as [full, lod1, lod2] under the names used to draw it. */
export function kinds(models: Models): Map<string, THREE.BufferGeometry[]> {
  const out = new Map<string, THREE.BufferGeometry[]>()
  const add = (kind: string, levels: (THREE.BufferGeometry | null)[]) => {
    const any = levels.find((g) => g)
    // A level without this piece borrows from a finer one.
    if (any) out.set(kind, levels.map((g, i) => g ?? levels[i - 1] ?? any))
  }
  for (const [name, levels] of Object.entries(models)) {
    if (name.startsWith('soldier_')) for (const j of levels[0]) add(`${name}:${j.name}`, levels.map((m) => joint(m, j.name).geo))
    else if (name === 'buggy') {
      // Chassis, seats and anything unnamed move as one body.
      add('buggy:body', levels.map((m) => flat(m, 'body', (n) => !n.startsWith('wheel'))))
      for (const n of WHEELS) add(`buggy:${n}`, levels.map((m) => joint(m, n).geo))
    } else if (name === 'turret') {
      add('turret:base', levels.map((m) => flat(m, 'base', (n) => n !== 'head' && n !== 'muzzle')))
      add('turret:head', levels.map((m) => joint(m, 'head').geo))
    } else if (name === 'vent') {
      add('vent:base', levels.map((m) => flat(m, 'base', (n) => n !== 'blades')))
      add('vent:blades', levels.map((m) => joint(m, 'blades').geo))
    } else add(name, levels.map((m) => flat(m)))
  }
  return out
}

/** What a frame looks like to everything that draws players. */
export interface Frame {
  view: Snapshot; selfId: number; cam: CameraState; time: number; dt: number
  camera: THREE.Camera; frustum: THREE.Frustum; focus: THREE.Vector3; detail: Detail
  pool: Pool; fx: Effects; near: Near; calm: boolean
  /** Your own model and gun are not drawn: first person, or looking through a scope. */
  hidden: boolean
}

export class Actors {
  private actors = new Map<number, Actor>()
  private decoys = new Map<number, { a: Actor; at: THREE.Vector3; speed: number }>()
  private cars = new Map<number, { yaw: number; spin: number; steer: number; roll: number; pitch: number; speed: number; dust: number; matrix: THREE.Matrix4; level?: Level }>()
  private m = { root: new THREE.Matrix4(), body: new THREE.Matrix4(), head: new THREE.Matrix4(), arm_l: new THREE.Matrix4(), arm_r: new THREE.Matrix4(), hand: new THREE.Matrix4(), leg_l: new THREE.Matrix4(), leg_r: new THREE.Matrix4(), shin_l: new THREE.Matrix4(), shin_r: new THREE.Matrix4(), gun: new THREE.Matrix4() }
  private soldiers = new Map<ClassId, Model>()
  private buggy!: Model
  private muzzles = new Map<WeaponId, THREE.Vector3>()
  private ropes: Ropes
  private map!: MapDef

  constructor(private scene: THREE.Scene) { this.ropes = new Ropes(scene) }

  load(models: Models) {
    for (const c of CLASS_IDS) this.soldiers.set(c, models[`soldier_${c}`][0])
    this.buggy = models.buggy[0]
    for (const id of GUNS) this.muzzles.set(id, joint(models[id][0], 'muzzle').pivot.clone())
  }

  /** A new world: nobody from the old one carries over. */
  setMap(map: MapDef) {
    this.map = map
    for (const a of this.actors.values()) this.dropTag(a)
    this.actors.clear()
    this.decoys.clear()
    this.cars.clear()
    this.ropes.clear()
  }

  muzzleOf(id: number): THREE.Vector3 | undefined { return this.actors.get(id)?.muzzle }
  kick(id: number) { const a = this.actors.get(id); if (a) a.recoil = 1 }
  flinch(id: number) { const a = this.actors.get(id); if (a) a.flinch = 1 }
  /** Knocks a body, or whoever is about to become one. */
  strike(id: number, blow: THREE.Vector3) {
    const a = this.actors.get(id)
    if (!a) return
    if (a.body) a.body.vel.add(blow)
    else a.blow.copy(blow)
  }
  /** Where a dead player's body has got to: as feet, for the camera. */
  bodyOf(id: number): Vec3 | undefined {
    const b = this.actors.get(id)?.body
    return b && { x: b.pos.x, y: b.pos.y - 0.4, z: b.pos.z }
  }

  private updateCar(c: Vehicle, { dt, fx, camera, focus, detail: d, pool, near, frustum }: Frame) {
    let s = this.cars.get(c.id)
    if (!s) this.cars.set(c.id, (s = { yaw: c.yaw, spin: 0, steer: 0, roll: 0, pitch: 0, speed: 0, dust: 0, matrix: new THREE.Matrix4() }))
    const fx0 = -Math.sin(c.yaw), fz0 = -Math.cos(c.yaw)
    const speed = c.vel.x * fx0 + c.vel.z * fz0
    const turn = dt > 0 ? Math.atan2(Math.sin(c.yaw - s.yaw), Math.cos(c.yaw - s.yaw)) / dt : 0
    const ease = 1 - Math.exp(-8 * dt)
    s.spin -= (speed * dt) / 0.45
    s.steer += (THREE.MathUtils.clamp(turn * (speed < 0 ? -0.3 : 0.3), -0.5, 0.5) - s.steer) * ease
    // Lean away from the turn and squat under acceleration.
    s.roll += (THREE.MathUtils.clamp(-turn * speed * 0.006, -0.14, 0.14) - s.roll) * ease
    const accel = dt > 0 ? (speed - s.speed) / dt : 0
    // Roads can run over bridges and roofs, not just the ground.
    const H = (dx: number, dz: number) => floorBelow(near.map, c.pos.x + dx, c.pos.y + 0.9, c.pos.z + dz)
    const grounded = c.pos.y - H(0, 0) < 0.6
    const slope = grounded ? Math.atan2(H(fx0 * 1.3, fz0 * 1.3) - H(-fx0 * 1.3, -fz0 * 1.3), 2.6) : THREE.MathUtils.clamp(c.vel.y * 0.03, -0.3, 0.3)
    const side = grounded ? Math.atan2(H(-fz0, fx0) - H(fz0, -fx0), 2) : 0
    s.pitch += (THREE.MathUtils.clamp(slope + accel * 0.003, -0.5, 0.5) - s.pitch) * ease
    s.speed = speed
    s.yaw = c.yaw
    s.matrix.compose(v.set(c.pos.x, c.pos.y, c.pos.z), q.setFromEuler(e.set(s.pitch, c.yaw, side, 'YXZ')), one)
    if (!c.alive || !frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(c.pos.x, c.pos.y + 1, c.pos.z), 5))) return
    const body = child(new THREE.Matrix4(), s.matrix, 0, 0, 0, [0, 0, s.roll])
    s.level = levelOf(s.level, camera.position.distanceTo(v.set(c.pos.x, c.pos.y, c.pos.z)) - 2, d)
    const casts = Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z) < d.shadows
    const draw = { colour: TEAM_COLOURS[0], shadow: casts ? casterOf(s.level) : 0 } as const
    if (!casts) pool.blob(c.pos.x, H(0, 0), c.pos.z, 2.4)
    pool.add('buggy:body', s.level, body, draw)
    for (const n of WHEELS) {
      const p = joint(this.buggy, n).pivot
      pool.add(`buggy:${n}`, s.level, child(new THREE.Matrix4(), s.matrix, p.x, p.y, p.z, [s.spin, n[6] === 'f' ? s.steer : 0, 0], 'YXZ'), draw)
    }
    s.dust += dt * (grounded && Math.abs(speed) > 6 ? Math.abs(speed) : 0)
    while (s.dust > 1.6) {
      s.dust -= 1.6
      for (const x of [-1, 1]) fx.dust(v.set(x, 0.15, 1.4).applyMatrix4(s.matrix), 1)
    }
    if (c.hp < 90 && Math.random() < dt * 8) fx.smoke(v.set(0, 1.2, -1.2).applyMatrix4(s.matrix))
  }

  /** Adds one posed soldier to the pool. m.root must be set; returns nothing, but leaves the hand and muzzle in `a`. */
  private figure(cls: ClassId, P: Pose, a: Actor, weapon: WeaponId, gunYaw: number, gunRoll: number, draw: Parameters<Pool['add']>[3], pool: Pool) {
    const { m } = this, soldier = this.soldiers.get(cls)!
    const place = (name: Part, parent: 'root' | 'body' | 'arm_r' | 'leg_l' | 'leg_r', angles: Angles, scale = 1) => {
      const o = joint(soldier, name).pivot.clone()
      if (parent !== 'root') o.sub(joint(soldier, parent).pivot)
      child(m[name], m[parent], o.x, o.y, o.z, angles, 'XYZ', scale)
    }
    place('body', 'root', P.body)
    place('head', 'body', P.head, a.head)
    place('arm_l', 'body', P.arm_l)
    place('arm_r', 'body', P.arm_r)
    place('hand', 'arm_r', [0, 0, 0])
    place('leg_l', 'root', P.leg_l)
    place('leg_r', 'root', P.leg_r)
    place('shin_l', 'leg_l', [-P.knee_l, 0, 0])
    place('shin_r', 'leg_r', [-P.knee_r, 0, 0])
    for (const j of soldier) if (j.geo) pool.add(`soldier_${cls}:${j.name}`, a.level!, j.name ? m[j.name as Part] : m.root, draw)
    a.hand.set(0, -0.62, 0).applyMatrix4(m.arm_l)
    if (!P.gun) return
    v.setFromMatrixPosition(m.hand)
    m.gun.compose(v, q.setFromEuler(e.set(P.gunPitch, gunYaw + P.gunYaw, gunRoll, 'YXZ')), one)
    pool.add(weapon, a.level!, m.gun, { faded: draw?.faded })
    a.muzzle.copy(this.muzzles.get(weapon)!).applyMatrix4(m.gun)
  }

  /** The head springs towards its size, past it, and back. */
  private swell(a: Actor, want: number, dt: number, calm: boolean) {
    if (calm) { a.head += (want - a.head) * (1 - Math.exp(-6 * dt)); return }
    const h = Math.min(dt, 0.033)
    a.headSpeed += ((want - a.head) * 210 - a.headSpeed * 8.5) * h
    a.head = Math.max(0.5, a.head + a.headSpeed * h)
  }

  private upright(P: Pose, x: number, y: number, z: number, yaw: number) {
    // Leans round the middle, so the feet swing the other way.
    q.setFromEuler(e.set(P.lean, yaw, P.roll ?? 0, 'YXZ'))
    v.set(0, MIDDLE, 0).applyQuaternion(q)
    this.m.root.compose(v.set(x - v.x, y - P.drop + MIDDLE - v.y, z - v.z), q, one)
  }

  /** Decoys run about looking exactly like whoever sent them. */
  private decoy(g: Gadget, f: Frame) {
    const owner = f.view.players.find((p) => p.id === g.owner)
    if (!owner) return
    let s = this.decoys.get(g.id)
    if (!s) this.decoys.set(g.id, (s = { a: newActor(owner.id), at: new THREE.Vector3(g.pos.x, g.pos.y, g.pos.z), speed: PLAYER.sprint }))
    const { a } = s
    // Judged from how it moves, smoothed because snapshots come in steps.
    if (f.dt > 0) s.speed += (Math.min(14, Math.hypot(g.pos.x - s.at.x, g.pos.z - s.at.z) / f.dt) - s.speed) * (1 - Math.exp(-5 * f.dt))
    s.at.set(g.pos.x, g.pos.y, g.pos.z)
    a.phase += f.dt * cadence(s.speed)
    this.swell(a, f.view.chaos?.kind === 'bigheads' ? BIG_HEAD : 1, f.dt, f.calm)
    if (!f.frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(g.pos.x, g.pos.y + 1, g.pos.z), 2))) return
    const fake: Player = { ...owner, pos: g.pos, vel: { x: -Math.sin(g.yaw) * s.speed, y: 0, z: -Math.cos(g.yaw) * s.speed }, yaw: g.yaw, pitch: 0, grounded: true, sliding: false, hook: null, zip: null, vehicle: null, reloading: false }
    const P = pose(fake, a, g.yaw, 0, false, f.time)
    this.upright(P, g.pos.x, g.pos.y, g.pos.z, g.yaw)
    const me = f.view.players.find((p) => p.id === f.selfId)
    this.dress(fake, P, a, f, g.yaw, me !== undefined && owner.id !== me.id && (me.team === 0 || owner.team !== me.team))
  }

  /** Level, shadow and outline, then the figure itself. */
  private dress(p: Player, P: Pose, a: Actor, f: Frame, yaw: number, enemy: boolean) {
    const { focus, detail: d, pool } = f, x = this.m.root.elements[12], y = this.m.root.elements[13], z = this.m.root.elements[14]
    a.level = levelOf(a.level, f.camera.position.distanceTo(v.set(x, y + 1, z)) - 1, d)
    const casts = Math.hypot(x - focus.x, z - focus.z) < d.shadows
    if (p.vehicle === null && p.grounded) pool.blob(p.pos.x, p.pos.y, p.pos.z, casts ? 0.42 : 0.65)
    this.figure(p.cls, P, a, p.weapon, yaw, p.reloading ? 0.5 : 0, { colour: colourOf(p), shadow: casts ? casterOf(a.level) : 0, outline: enemy, faded: p.id === f.selfId && !enemy && f.pool.shown.value < 0.98 }, pool)
  }

  update(f: Frame) {
    const { view, selfId, cam, time, dt, pool } = f
    this.ropes.begin()
    for (const c of view.vehicles) this.updateCar(c, f)
    const me = view.players.find((p) => p.id === selfId)
    const seen = new Set<number>()
    for (const p of view.players) {
      seen.add(p.id)
      let a = this.actors.get(p.id)
      if (!a) this.actors.set(p.id, (a = newActor(p.id)))
      const self = p.id === selfId
      const speed = Math.hypot(p.vel.x, p.vel.z)
      a.phase += dt * cadence(Math.min(speed, 17))
      a.recoil *= Math.exp(-14 * dt)
      a.flinch *= Math.exp(-9 * dt)
      a.land *= Math.exp(-8 * dt)
      if (p.grounded && a.airborne > 0.25 && p.alive) {
        a.land = Math.min(1, a.airborne * 1.1)
        if (a.airborne > 0.45) f.fx.land(p.pos, Math.min(1, a.airborne))
      }
      this.tread(p, a, f, speed)
      a.airborne = p.grounded ? 0 : a.airborne + dt
      a.deadFor = p.alive ? 0 : a.deadFor + dt
      // Your own stays small enough to see past.
      this.swell(a, view.chaos?.kind !== 'bigheads' || !p.alive ? 1 : self ? 1.5 : BIG_HEAD, dt, f.calm)
      const tagged = !self && p.alive && me !== undefined && MODES[view.mode].teams && me.team !== 0 && p.team === me.team
      const tagKey = `${p.name}:${p.team}`
      if (tagged && a.tagKey !== tagKey) {
        this.dropTag(a)
        this.scene.add((a.tag = nameTag(p.name, colourOf(p))))
        a.tagKey = tagKey
      }
      if (a.tag) { a.tag.visible = tagged; a.tag.position.set(p.pos.x, p.pos.y + 1.5 + a.head * 1.15, p.pos.z) }
      a.muzzle.set(p.pos.x, p.pos.y + 1.2, p.pos.z)
      const yaw = self && cam.mode !== 'top' ? cam.yaw : p.yaw, pitch = self ? cam.pitch : p.pitch
      if (!p.alive) { this.dead(p, a, f, yaw); continue }
      a.body = undefined
      a.vel.set(p.vel.x, p.vel.y, p.vel.z)
      this.streak(p, a, f, speed)
      const car = p.vehicle === null ? undefined : this.cars.get(p.vehicle)
      // In first person your own body is replaced by the view model.
      if (self && f.hidden && !car) {
        const from = v.set(p.pos.x, p.pos.y + PLAYER.eye, p.pos.z)
        a.muzzle.set(0.16, -0.14, -0.9).applyEuler(e.set(cam.pitch, cam.yaw, 0, 'YXZ')).add(from)
        a.hand.set(-0.3, -0.28, -0.55).applyEuler(e).add(from)
        this.ropes.update(p.id, a.hand, p.hook, f.camera, dt, pool, 0, a.vel.length())
        continue
      }
      const P = pose(p, a, yaw, pitch, self && cam.aiming, time)
      if (car) {
        const seat = joint(this.buggy, p.seat === 0 ? 'seat_0' : 'seat_1').pivot
        this.m.root.compose(new THREE.Vector3(seat.x, seat.y - 0.78, seat.z).applyMatrix4(car.matrix), q.setFromEuler(e.set(0, p.seat === 0 ? car.yaw : yaw, 0)), one)
      } else this.upright(P, p.pos.x, p.pos.y, p.pos.z, yaw)
      const wide = 2 * a.head
      if (f.frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z), wide))) {
        this.dress(p, P, a, f, yaw, !self && me !== undefined && (me.team === 0 || p.team !== me.team))
        if (p.zip !== null) this.handle(p, f, a.level!)
      } else a.hand.set(p.pos.x, p.pos.y + 1.5, p.pos.z)
      this.ropes.update(p.id, a.hand, p.hook, f.camera, dt, pool, a.level ?? 2, a.vel.length())
    }
    for (const [id, a] of this.actors) if (!seen.has(id)) {
      this.dropTag(a)
      this.actors.delete(id)
    }
    for (const g of view.gadgets) if (g.kind === 'decoy') this.decoy(g, f)
    for (const id of this.decoys.keys()) if (!view.gadgets.some((g) => g.id === id)) this.decoys.delete(id)
    this.ropes.mark(me, view, this.map, cam.yaw, cam.pitch, f.camera, dt, cam.mode !== 'top' && !cam.aiming)
    this.ropes.end()
  }

  /** The bar a rider holds, on the cable. */
  private handle(p: Player, f: Frame, level: Level) {
    const line = this.map.ziplines[p.zip!]
    if (!line) return
    const d = new THREE.Vector3(line.b.x - line.a.x, line.b.y - line.a.y, line.b.z - line.a.z)
    const t = THREE.MathUtils.clamp(((p.pos.x - line.a.x) * d.x + (p.pos.y + ZIP.hang - line.a.y) * d.y + (p.pos.z - line.a.z) * d.z) / d.lengthSq(), 0, 1)
    const at = new THREE.Vector3(line.a.x, line.a.y, line.a.z).addScaledVector(d, t)
    f.pool.add('zip_handle', level, new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.atan2(d.y, Math.hypot(d.x, d.z)), Math.atan2(-d.x, -d.z), 0, 'YXZ')), new THREE.Vector3(1, 0.6, 1)))
    if (Math.random() < f.dt * 22) f.fx.spark(at)
  }

  /** A small puff where each foot comes down at a run. */
  private tread(p: Player, a: Actor, f: Frame, speed: number) {
    const beat = Math.floor(a.phase / Math.PI)
    if (beat === a.beat) return
    a.beat = beat
    if (!p.alive || !p.grounded || p.sliding || p.vehicle !== null || speed < PLAYER.walk - 0.5 || f.camera.position.distanceTo(v.set(p.pos.x, p.pos.y, p.pos.z)) > 26) return
    const side = beat % 2 ? 0.13 : -0.13
    f.fx.tread({ x: p.pos.x + Math.cos(p.yaw) * side, y: p.pos.y + 0.04, z: p.pos.z - Math.sin(p.yaw) * side }, speed > PLAYER.walk + 0.8)
  }

  /** Dust behind anyone thrown far, and behind everyone when they have had too much coffee. */
  private streak(p: Player, a: Actor, f: Frame, speed: number) {
    const thrown = !p.grounded && !p.hook && p.zip === null && p.vehicle === null && a.airborne > 0.12 && Math.hypot(speed, Math.max(0, p.vel.y)) > THROWN
    const wired = f.view.chaos?.kind === 'speed' && p.grounded && speed > 7
    if (!thrown && !wired) return
    a.trail += Math.hypot(speed, p.vel.y) * f.dt
    if (a.trail < (thrown ? 0.9 : 1.8)) return
    a.trail = 0
    f.fx.dust({ x: p.pos.x, y: p.pos.y + (thrown ? 0.8 : 0.1), z: p.pos.z }, thrown ? 2 : 1)
  }

  private dead(p: Player, a: Actor, f: Frame, yaw: number) {
    if (a.deadFor > LIE + 0.6) return
    const map = f.near.map
    if (!a.body) {
      const vel = new THREE.Vector3(p.vel.x, p.vel.y, p.vel.z)
      if (vel.lengthSq() < 1) vel.copy(a.vel).multiplyScalar(0.6)
      vel.add(a.blow)
      if (vel.lengthSq() < 4) vel.add(new THREE.Vector3(Math.sin(yaw) * 2.5, 3, Math.cos(yaw) * 2.5))
      a.body = new Body(new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z), yaw, vel, p.id * 5 + p.deaths, f.calm)
      a.blow.set(0, 0, 0)
    }
    const { body } = a
    const hit = body.step(Math.min(f.dt, 0.05), map, f.view.chaos?.kind === 'moon' ? 7 : PLAYER.gravity)
    if (hit > 3) f.fx.dust({ x: body.pos.x, y: body.pos.y - 0.2, z: body.pos.z }, 5)
    if (body.vel.length() > THROWN && (a.trail += body.vel.length() * f.dt) > 0.9) { a.trail = 0; f.fx.dust(body.pos, 1) }
    const P: Pose = { body: [0, 0, 0], head: [0, 0, 0], arm_l: [0, 0, 0], arm_r: [0, 0, 0], leg_l: [0, 0, 0], leg_r: [0, 0, 0], knee_l: 0.15, knee_r: 0.15, drop: 0, lean: 0, gunPitch: 0, gunYaw: 0, gun: false, ...body.limbs() }
    const sink = Math.max(0, a.deadFor - LIE) * 1.6
    this.m.root.compose(new THREE.Vector3(0, -MIDDLE, 0).applyQuaternion(body.turn).add(body.pos).setY(0), body.turn, one)
    this.m.root.elements[13] = body.pos.y - new THREE.Vector3(0, MIDDLE, 0).applyQuaternion(body.turn).y - sink
    this.dress({ ...p, grounded: false }, P, a, f, yaw, false)
  }

  private dropTag(a: Actor) {
    if (!a.tag) return
    this.scene.remove(a.tag)
    a.tag.material.map?.dispose()
    a.tag.material.dispose()
    a.tag = undefined
  }
}

/** The arm with its sleeve drawn out, so that it leaves the picture instead of ending in it. */
function forearm(arm: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = arm.clone(), P = g.attributes.position
  for (let i = 0; i < P.count; i++) if (P.getY(i) > -0.36) P.setY(i, -0.36 + (P.getY(i) + 0.36) * 2.6)
  return g
}

/** Gun and arms drawn over the world in first person. */
export class ViewModel {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.05, 10)
  private hold = new THREE.Group()
  private guns = new Map<WeaponId, THREE.Mesh>()
  private kickback = 0
  private bob = 0
  private reload = 0
  private ads = 0
  private flash: THREE.Mesh
  private spill = new THREE.PointLight(0xffb060, 0, 2.2, 2)
  private flashLeft = 0
  private lights = { sun: new THREE.DirectionalLight(), fill: new THREE.DirectionalLight(), sky: new THREE.HemisphereLight() }
  /** Sleeves and gloves per class: right, left. */
  private arms = new Map<ClassId, [THREE.Mesh, THREE.Mesh]>()
  /** 1 while the left hand is up at a rope or a zipline. */
  private reach = 0
  private muzzles = new Map<WeaponId, THREE.Vector3>()
  private weapon: WeaponId = 'rifle'

  private rig = new THREE.Group()
  private team = { value: new THREE.Color() }
  private material = paintMaterial(this.team)

  constructor() {
    const { sun, fill, sky } = this.lights
    fill.position.set(-0.5, 0.2, 0.7)
    sun.position.set(0.6, 0.8, 0.4)
    this.scene.add(fill, sun, sky, this.hold)
    const star = starFlash()
    this.flash = new THREE.Mesh(star.geo, star.mat)
    this.flash.visible = false
    this.hold.add(this.rig, this.flash, this.spill)
  }

  setLook(look: MapLook) {
    const { sun, fill, sky } = this.lights
    sun.color.copy(sunTint(look))
    sun.intensity = look.sunPower * 0.92
    fill.color.set(look.ambientSky)
    fill.intensity = look.ambientPower * 0.66
    sky.color.set(look.ambientSky)
    sky.groundColor.copy(bounce(look))
    sky.intensity = look.ambientPower * 2.15
  }

  load(models: Models) {
    this.rig.clear()
    for (const id of GUNS) {
      const g = new THREE.Mesh(flat(models[id][0])!, this.material)
      g.scale.setScalar(0.9)
      this.guns.set(id, g)
      this.rig.add(g)
      this.muzzles.set(id, joint(models[id][0], 'muzzle').pivot.clone().multiplyScalar(0.9))
    }
    for (const c of CLASS_IDS) {
      this.arms.get(c)?.forEach((m) => m.geometry.dispose())
      const pair = (['arm_r', 'arm_l'] as const).map((name) => {
        const arm = new THREE.Mesh(forearm(joint(models[`soldier_${c}`][0], name).geo!), this.material)
        // Slimmer than in the world: this close, the chunky arm would hide the gun.
        arm.scale.set(0.52, 1, 0.52)
        this.rig.add(arm)
        return arm
      }) as unknown as [THREE.Mesh, THREE.Mesh]
      this.arms.set(c, pair)
      this.hang(pair[0], [0.02, -0.06, 0.03], [-0.34, 0.56, -0.75])
    }
  }

  /** Puts a glove at a point, with the forearm running up to it along a direction. */
  private hang(arm: THREE.Mesh, at: Angles, along: Angles) {
    const dir = new THREE.Vector3(...along).normalize()
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)
    // The glove sits about 0.6 below the shoulder pivot.
    arm.position.set(...at).addScaledVector(dir, -0.6)
  }

  kick() {
    this.kickback = 1
    this.flashLeft = FLASH_SECONDS
    this.flash.rotation.z = Math.random() * Math.PI * 2
  }

  /** Where the drawn muzzle appears in the world, for tracers. */
  muzzle(main: THREE.PerspectiveCamera): THREE.Vector3 {
    this.hold.updateMatrix()
    const p = this.muzzles.get(this.weapon)!.clone().applyMatrix4(this.hold.matrix)
    // The gun is drawn with a narrower lens than the world.
    const k = Math.tan(THREE.MathUtils.degToRad(main.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    p.x *= k
    p.y *= k
    return p.applyMatrix4(main.matrixWorld)
  }

  update(p: Player, cam: CameraState, dt: number) {
    for (const [id, g] of this.guns) g.visible = id === p.weapon
    for (const [id, pair] of this.arms) for (const m of pair) m.visible = id === p.cls
    this.weapon = p.weapon
    this.reach += ((p.hook || p.zip !== null ? 1 : 0) - this.reach) * (1 - Math.exp(-20 * dt))
    // From under the barrel to out in front and up, where the rope or the bar is.
    const k = this.reach, near = p.weapon === 'pistol' ? 0.29 : 0, mix = (a: number, b: number) => a + (b - a) * k, up = p.zip === null ? 0 : 0.35
    this.hang(this.arms.get(p.cls)![1], [mix(-0.045, -0.5), mix(0, 0.12 + up), mix(-0.36 + near, -0.42)], [mix(0.74, 0.12), mix(0.5, 0.62 + up), mix(-0.45, -0.75)])
    const muzzle = this.muzzles.get(p.weapon)!
    // Just ahead of the barrel, so the burst is not cut in half by it.
    this.flash.position.set(muzzle.x, muzzle.y, muzzle.z - 0.04)
    this.flash.scale.setScalar(p.weapon === 'rifle' ? 0.22 : 0.3)
    this.spill.position.set(muzzle.x, muzzle.y + 0.1, muzzle.z + 0.05)
    this.flash.visible = this.flashLeft > 0
    this.spill.intensity = this.flashLeft > 0 ? 2.5 : 0
    this.flashLeft -= dt
    this.team.value.copy(colourOf(p))
    const speed = p.grounded && !p.sliding ? Math.hypot(p.vel.x, p.vel.z) : 0
    this.bob += dt * speed * 1.5
    this.kickback *= Math.exp(-13 * dt)
    this.reload += ((p.reloading ? 1 : 0) - this.reload) * (1 - Math.exp(-9 * dt))
    this.ads += ((cam.aiming ? 1 : 0) - this.ads) * (1 - Math.exp(-16 * dt))
    const sway = Math.min(1, speed / PLAYER.walk) * (1 - this.ads * 0.85)
    this.hold.position.set(
      0.3 * (1 - this.ads) + Math.cos(this.bob) * 0.012 * sway,
      -0.33 + this.ads * 0.06 + Math.abs(Math.sin(this.bob)) * 0.016 * sway - this.reload * 0.16,
      -0.74 + this.kickback * 0.09,
    )
    this.hold.rotation.set(this.kickback * 0.1 - this.reload * 0.6, 0.07 * (1 - this.ads) + this.reload * 0.3, this.reload * 0.5)
  }

  /** Narrow screens need the gun pulled towards the middle. */
  resize(aspect: number) {
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }
}
