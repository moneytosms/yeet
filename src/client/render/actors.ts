// Soldiers, their guns and name tags, and buggies.
import * as THREE from 'three'
import { MODES, PLAYER, SWING, ZIP } from '../../shared/constants.ts'
import type { ClassId, Gadget, MapDef, Player, Snapshot, Vec3, Vehicle, WeaponId } from '../../shared/types.ts'
import { stance } from '../../shared/vehicles.ts'
import type { CameraState } from './api.ts'
import { Body, MIDDLE } from './bodies.ts'
import type { Effects } from './effects.ts'
import { casterOf, levelOf, type Detail } from './items.ts'
import type { Level } from './lod.ts'
import { CLASS_IDS, flat, gunOf, GUNS, joint, type GunName, type Model, type Models } from './models.ts'
import { floorBelow, type Near } from './near.ts'
import type { Occluders } from './occlude.ts'
import type { Pool } from './pool.ts'
import { cadence, CUPPED, newRig, pose, rest, rig, Soft, THROWN, type Angles, type Motion, type Pose } from './pose.ts'
import { Ropes } from './rope.ts'

export const TEAM_COLOURS = [new THREE.Color(0xe9e4d6), new THREE.Color(0xd4503c), new THREE.Color(0x1f97a2)]
/** Distinct moss-lime tint so infected stand out at a distance on every map. */
const INFECTED_COLOUR = new THREE.Color(0x7fb02e)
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
  /** Getting in or out of a buggy: which, where from, and seconds since. */
  ride?: number | null; from?: THREE.Vector3; riding?: number
  /** What the killing blow added, if it came before the body did. */
  blow: THREE.Vector3
  /** Last movement while alive. */
  vel: THREE.Vector3
  trail: number
  /** Steps taken so far. */
  beat: number
  soft: Soft
  /** The gun it is seen with, which lags behind the one it has, and how far the change has got. */
  weapon?: WeaponId; swapping: number
  push: { x: number; z: number }; hips: number
  /** Seconds since a swing began. */
  swung: number
  /** What recoil and flinch are on their way to, and the spring in the knees. */
  kicked: number; hurt: number; landSpeed: number
  /** Hats, snorkels and ducks wobble: tilt forward and aside, and its speed. */
  top: Angles; topSpeed: [number, number]
  /** Seconds it has been rising without slowing down. */
  steady: number
}
const newActor = (id: number): Actor => ({ phase: id, deadFor: 0, recoil: 0, flinch: 0, airborne: 0, land: 0, soft: new Soft(), swapping: 1, swung: 9, push: { x: 0, z: 0 }, hips: 0, kicked: 0, hurt: 0, landSpeed: 0, top: [0, 0, 0], topSpeed: [0, 0], steady: 0, muzzle: new THREE.Vector3(), hand: new THREE.Vector3(), head: 1, headSpeed: 0, blow: new THREE.Vector3(), vel: new THREE.Vector3(), trail: 0, beat: 0 })
/** Drawn as part of what they hang from when far away. */
const SMALL = new Set(['top', 'hand_l', 'hand_r', 'foot_l', 'foot_r'])
/** Seconds in which one gun goes down and the next comes up. */
const SWAP = 0.3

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
    } else if (name.startsWith('foe_')) for (const j of levels[0]) add(`${name}:${j.name}`, levels.map((m) => joint(m, j.name).geo))
    else if (name === 'generator') {
      add('generator:body', levels.map((m) => flat(m, 'body', (n) => n !== 'key')))
      add('generator:key', levels.map((m) => joint(m, 'key').geo))
    } else add(name, levels.map((m) => flat(m)))
  }
  return out
}

/** What a frame looks like to everything that draws players. */
export interface Frame {
  view: Snapshot; selfId: number; cam: CameraState; time: number; dt: number
  camera: THREE.Camera; frustum: THREE.Frustum; focus: THREE.Vector3; detail: Detail
  pool: Pool; fx: Effects; near: Near; calm: boolean
  /** Big walls, and what they hide. */
  walls: Occluders
  /** How solid you are drawn, 0 to 1, and the point things must not hide. */
  shown: number; subject: THREE.Vector3
  /** Your own model and gun are not drawn: first person, or looking through a scope. */
  hidden: boolean
}

/** What is seen in the hand: the silly thing comes out for a quick swing. */
const inHand = (p: Player, a: Actor): WeaponId => a.swung < SWING.seconds * 0.85 ? 'bonk' : a.weapon ?? p.weapon

export class Actors {
  private actors = new Map<number, Actor>()
  private decoys = new Map<number, { a: Actor; at: THREE.Vector3; speed: number }>()
  private cars = new Map<number, { yaw: number; spin: number; steer: number; roll: number; pitch: number; speed: number; dust: number; matrix: THREE.Matrix4; level?: Level }>()
  private m = { ...newRig(), spare: new THREE.Matrix4() }
  private soldiers = new Map<ClassId, Model>()
  private buggy!: Model
  private muzzles = new Map<GunName, THREE.Vector3>()
  private holds = new Map<GunName, THREE.Vector3>()
  private ropes: Ropes
  private map!: MapDef

  constructor(private scene: THREE.Scene) { this.ropes = new Ropes(scene) }

  load(models: Models) {
    for (const c of CLASS_IDS) this.soldiers.set(c, models[`soldier_${c}`][0])
    this.buggy = models.buggy[0]
    for (const id of GUNS) {
      this.muzzles.set(id, joint(models[id][0], 'muzzle').pivot.clone())
      const hold = joint(models[id][0], 'hold').pivot
      this.holds.set(id, hold.lengthSq() > 0 ? hold.clone() : CUPPED)
    }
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

  /** What stands on the map has changed: for the hook's mark. */
  setSolids(map: MapDef) { this.map = map }

  muzzleOf(id: number): THREE.Vector3 | undefined { return this.actors.get(id)?.muzzle }
  kick(id: number) { const a = this.actors.get(id); if (a) a.kicked = 1 }
  swing(id: number) { const a = this.actors.get(id); if (a) a.swung = 0 }
  flinch(id: number) { const a = this.actors.get(id); if (a) a.hurt = 1 }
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
    const ease = 1 - Math.exp(-8 * dt), seen = c.alive && frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(c.pos.x, c.pos.y + 1, c.pos.z), 5))
    s.spin -= (speed * dt) / 0.45
    s.steer += (THREE.MathUtils.clamp(turn * (speed < 0 ? -0.3 : 0.3), -0.5, 0.5) - s.steer) * ease
    // Lean away from the turn and squat under acceleration.
    s.roll += (THREE.MathUtils.clamp(-turn * speed * 0.006, -0.14, 0.14) - s.roll) * ease
    const accel = dt > 0 ? (speed - s.speed) / dt : 0
    // Roads can run over bridges and roofs, not just the ground.
    const H = (dx: number, dz: number) => floorBelow(near.map, c.pos.x + dx, c.pos.y + 0.9, c.pos.z + dz)
    // Out of sight nobody sees how it leans, and looking for the floor under four corners is dear.
    const floor = seen ? H(0, 0) : -Infinity, grounded = c.pos.y - floor < 0.6
    const slope = grounded ? Math.atan(stance(c, near.map).slope) : THREE.MathUtils.clamp(c.vel.y * 0.03, -0.3, 0.3)
    const side = grounded ? Math.atan2(H(-fz0, fx0) - H(fz0, -fx0), 2) : 0
    s.pitch += (THREE.MathUtils.clamp(slope + accel * 0.003, -0.5, 0.5) - s.pitch) * ease
    s.speed = speed
    s.yaw = c.yaw
    s.matrix.compose(v.set(c.pos.x, c.pos.y, c.pos.z), q.setFromEuler(e.set(s.pitch, c.yaw, side, 'YXZ')), one)
    if (!seen) return
    const body = child(new THREE.Matrix4(), s.matrix, 0, 0, 0, [0, 0, s.roll])
    s.level = levelOf(s.level, (camera.position.distanceTo(v.set(c.pos.x, c.pos.y, c.pos.z)) - 2) * (d.budget < 100_000 ? 2 : 1), d)
    const casts = Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z) < d.shadows
    const draw = { colour: TEAM_COLOURS[0], shadow: casts ? casterOf(s.level) : 0 } as const
    if (!casts) pool.blob(c.pos.x, floor, c.pos.z, 2.4)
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

  /** Adds one posed soldier to the pool. m.root must be set; leaves the hand and muzzle in `a`. */
  private figure(cls: ClassId, P: Pose, a: Actor, weapon: WeaponId, guns: WeaponId[], yaw: number, armed: boolean, draw: NonNullable<Parameters<Pool['add']>[3]>, pool: Pool) {
    const { m } = this, soldier = this.soldiers.get(cls)!, level = a.level!, gun = gunOf(weapon, cls)
    rig(m, soldier, P, yaw, this.holds.get(gun)!, a.head, a.top)
    const plain = { ...draw, shadow: level ? 0 : draw.shadow } as typeof draw
    for (const j of soldier) if (j.geo && !(level === 2 && SMALL.has(j.name))) pool.add(`soldier_${cls}:${j.name}`, level, j.name ? m[j.name as 'body'] : m.root, SMALL.has(j.name) ? plain : draw)
    a.hand.setFromMatrixPosition(m.hand_l)
    if (!armed) return
    // Half as big again: a joke has to be seen from across the field.
    if (weapon === 'bonk') m.gun.scale(size.setScalar(1.5))
    pool.add(gun, level, m.gun, { solid: draw.solid })
    // The next gun hangs across the back.
    const spare = guns.find((g) => g !== weapon && g !== 'pistol' && g !== 'claws')
    if (spare) pool.add(gunOf(spare, cls), level, child(m.spare, m.body, 0.1, 0.42, 0.42, [Math.PI / 2 - 0.35, Math.PI / 2, 0], 'YXZ'), { solid: draw.solid })
    a.muzzle.copy(this.muzzles.get(gun)!).applyMatrix4(m.gun)
  }

  /** Everything about a soldier that carries weight: legs that turn, knees that give, hats that wobble. */
  private weigh(p: Player, a: Actor, f: Frame, yaw: number, speed: number) {
    const dt = f.dt, h = Math.min(dt, 0.033)
    const near = (from: number, to: number, rate: number) => from + (to - from) * (1 - Math.exp(-rate * dt))
    a.kicked *= Math.exp(-15 * dt)
    a.hurt *= Math.exp(-10 * dt)
    a.recoil = near(a.recoil, a.kicked, 75)
    a.flinch = near(a.flinch, a.hurt, 45)
    if (a.weapon !== p.weapon && a.swapping >= 1) a.swapping = a.weapon ? 0 : 1
    a.swapping = Math.min(1, a.swapping + dt / SWAP)
    if (a.swapping > 0.35) a.weapon = p.weapon
    a.swap = THREE.MathUtils.smoothstep(a.swapping < 0.35 ? a.swapping / 0.35 : (1 - a.swapping) / 0.65, 0, 1)
    a.swung += dt
    const c = Math.cos(yaw), s = Math.sin(yaw), x = p.vel.x * c - p.vel.z * s, z = p.vel.x * s + p.vel.z * c
    const dx = p.vel.x - a.vel.x, dy = p.vel.y - a.vel.y, dz = p.vel.z - a.vel.z, ax = dx * c - dz * s, az = dx * s + dz * c
    if (dt > 0) { a.push.x = near(a.push.x, THREE.MathUtils.clamp(ax / dt, -60, 60), 11); a.push.z = near(a.push.z, THREE.MathUtils.clamp(az / dt, -60, 60), 11) }
    // Legs run the way they go, or backwards when that is nearer.
    let turn = speed > 0.6 ? Math.atan2(-x, -z) : 0
    if (Math.abs(turn) > (Math.abs(a.hips) > 0.2 && a.hips * turn < 0 ? 1.4 : 1.85)) turn -= Math.PI * Math.sign(turn)
    a.hips = near(a.hips, THREE.MathUtils.clamp(turn * 0.75, -0.95, 0.95), 12)
    a.steady = !p.grounded && !p.hook && p.zip === null && p.vehicle === null && p.vel.y > 3 && Math.abs(dy) < 8 * dt ? a.steady + dt : 0
    a.climb = a.steady > 0.03 && this.map.boxes.some((b) => p.pos.x > b.min.x - 0.8 && p.pos.x < b.max.x + 0.8 && p.pos.z > b.min.z - 0.8 && p.pos.z < b.max.z + 0.8 && p.pos.y + 0.8 > b.min.y && p.pos.y < b.max.y)
    a.landSpeed += (-a.land * 250 - a.landSpeed * 19) * h
    a.land = THREE.MathUtils.clamp(a.land + a.landSpeed * h, -0.5, 1)
    a.topSpeed[0] += THREE.MathUtils.clamp(-az * 0.5 + Math.abs(dy) * 0.16, -5, 5)
    a.topSpeed[1] += THREE.MathUtils.clamp(ax * 0.5, -5, 5)
    for (const [i, k] of [[0, 0], [1, 2]] as const) {
      const sway = p.grounded ? Math.sin(a.phase * (i ? 1 : 2)) * speed * 1.1 : Math.sin(f.time * 11 + i) * Math.min(12, a.vel.length())
      a.topSpeed[i] += (sway - a.top[k] * 210 - a.topSpeed[i] * 8) * h
      a.top[k] = THREE.MathUtils.clamp(a.top[k] + a.topSpeed[i] * h, -0.45, 0.45)
    }
    if (f.calm) a.top.fill(0)
    a.vel.set(p.vel.x, p.vel.y, p.vel.z)
  }

  /** The pose, with every change of what somebody does spread out. */
  private hold(p: Player, a: Actor, yaw: number, pitch: number, aiming: boolean, f: Frame) {
    const doing = p.vehicle !== null ? `car${p.seat}` : p.hook ? 'hook' : p.zip !== null ? 'zip' : a.climb ? 'climb' : p.sliding ? 'slide' : p.grounded ? 'ground' : 'air'
    return a.soft.ease(pose({ ...p, weapon: inHand(p, a), reloading: p.reloading && a.swung > SWING.seconds }, a, yaw, pitch, aiming, f.time), `${doing} ${p.reloading} ${aiming}`, f.dt)
  }

  /** The head springs towards its size, past it, and back. */
  private swell(a: Actor, want: number, dt: number, calm: boolean) {
    if (calm) { a.head += (want - a.head) * (1 - Math.exp(-6 * dt)); return }
    const h = Math.min(dt, 0.033)
    a.headSpeed += ((want - a.head) * 210 - a.headSpeed * 8.5) * h
    a.head = Math.max(0.5, a.head + a.headSpeed * h)
  }

  /** Climbs in and out of a buggy in a quarter of a second instead of being there at once. */
  private board(p: Player, a: Actor, dt: number) {
    const { elements: at } = this.m.root, was = (a.from ??= new THREE.Vector3())
    if (a.ride !== undefined && a.ride !== p.vehicle) a.riding = 0
    a.ride = p.vehicle
    if (a.riding !== undefined && (a.riding += dt) < 0.25) {
      const t = THREE.MathUtils.smoothstep(a.riding / 0.25, 0, 1)
      at[12] = was.x + (at[12] - was.x) * t; at[13] = was.y + (at[13] - was.y) * t; at[14] = was.z + (at[14] - was.z) * t
    } else { a.riding = undefined; was.set(at[12], at[13], at[14]) }
  }

  private upright(P: Pose, a: Actor, x: number, y: number, z: number, yaw: number) {
    // Leans round the middle, so the feet swing the other way.
    q.setFromEuler(e.set(P.lean, yaw, P.roll, 'YXZ'))
    v.set(0, MIDDLE, 0).applyQuaternion(q)
    // Stretches when it jumps, squashes when it lands.
    this.m.root.compose(v.set(x - v.x, y - P.drop + MIDDLE - v.y, z - v.z), q, size.set(1 + a.land * 0.05, 1 - a.land * 0.09, 1 + a.land * 0.05))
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
    this.weigh(fake, a, f, g.yaw, s.speed)
    const P = this.hold(fake, a, g.yaw, 0, false, f)
    this.upright(P, a, g.pos.x, g.pos.y, g.pos.z, g.yaw)
    const me = f.view.players.find((p) => p.id === f.selfId)
    this.dress(fake, P, a, f, g.yaw, me !== undefined && owner.id !== me.id && (me.team === 0 || owner.team !== me.team))
  }

  /** Level, shadow and outline, then the figure itself. */
  private dress(p: Player, P: Pose, a: Actor, f: Frame, yaw: number, enemy: boolean) {
    const { focus, detail: d, pool } = f, x = this.m.root.elements[12], y = this.m.root.elements[13], z = this.m.root.elements[14]
    // A crowd close by is the dearest picture there is, so phones go to the plainer figure at half the distance.
    const far = f.camera.position.distanceTo(v.set(x, y + 1, z))
    a.level = levelOf(a.level, (far - 1) * (d.budget < 100_000 ? 2 : 1), d)
    const casts = Math.hypot(x - focus.x, z - focus.z) < d.shadows
    if (p.vehicle === null && p.grounded) pool.blob(x, y, z, casts ? 0.42 : 0.65)
    const infected = f.view.mode === 'infection' && p.team === 1
    // Your own body, your decoy and friends never fill the picture.
    const solid = enemy ? 1 : Math.min(p.id === f.selfId ? f.shown : 1, THREE.MathUtils.smoothstep(far, 0.8, 1.9))
    this.figure(p.cls, P, a, inHand(p, a), p.guns, yaw, p.alive && !(p.vehicle !== null && p.seat === 0), { colour: infected ? INFECTED_COLOUR : colourOf(p), shadow: casts ? casterOf(a.level) : 0, outline: enemy || (infected && p.id !== f.selfId), solid, lit: a.flinch ** 2 * 0.55 }, pool)
  }

  update(f: Frame) {
    const { view, selfId, cam, dt, pool } = f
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
      if (p.grounded && a.airborne > 0.12 && p.alive) {
        a.landSpeed = Math.min(1, 0.25 + a.airborne * 0.8) * 32
        if (a.airborne > 0.45) f.fx.land(p.pos, Math.min(1, a.airborne))
      }
      this.tread(p, a, f, speed)
      if (!p.grounded && a.airborne === 0 && p.vel.y > 5) a.landSpeed = -13
      a.airborne = p.grounded ? 0 : a.airborne + dt
      a.deadFor = p.alive ? 0 : a.deadFor + dt
      // Your own stays small enough to see past.
      this.swell(a, view.chaos?.kind !== 'bigheads' || !p.alive ? 1 : self ? 1.5 : BIG_HEAD, dt, f.calm)
      const tagged = !self && p.alive && me !== undefined && MODES[view.mode].teams && me.team !== 0 && p.team === me.team
      const isInfected = view.mode === 'infection' && p.team === 1
      const tagKey = `${p.name}:${p.team}:${isInfected ? 1 : 0}`
      if (tagged && a.tagKey !== tagKey) {
        this.dropTag(a)
        this.scene.add((a.tag = nameTag(p.name, isInfected ? INFECTED_COLOUR : colourOf(p))))
        a.tagKey = tagKey
      }
      if (a.tag) { a.tag.visible = tagged; a.tag.position.set(p.pos.x, p.pos.y + 1.5 + a.head * 1.15, p.pos.z) }
      a.muzzle.set(p.pos.x, p.pos.y + 1.2, p.pos.z)
      const yaw = self && cam.mode !== 'top' ? cam.yaw : p.yaw, pitch = self ? cam.pitch : p.pitch
      if (!p.alive) { a.ride = undefined; this.dead(p, a, f, yaw); continue }
      a.body = undefined
      this.weigh(p, a, f, yaw, speed)
      this.streak(p, a, f, speed)
      const car = p.vehicle === null ? undefined : this.cars.get(p.vehicle)
      // In first person your own body is replaced by the view model.
      if (self && f.hidden && !car) {
        a.ride = null
        ;(a.from ??= new THREE.Vector3()).set(p.pos.x, p.pos.y, p.pos.z)
        const from = v.set(p.pos.x, p.pos.y + PLAYER.eye, p.pos.z)
        a.muzzle.set(0.16, -0.14, -0.9).applyEuler(e.set(cam.pitch, cam.yaw, 0, 'YXZ')).add(from)
        // In the palm of the view model, which is drawn through a 58 degree lens of its own.
        const lens = 1 / (f.camera.projectionMatrix.elements[5] * Math.tan(29 * Math.PI / 180))
        f.camera.localToWorld(a.hand.set(-0.215 * lens, 0.01 * lens, -0.55))
        this.ropes.update(p.id, a.hand, p.hook, f.camera, dt, pool, 0, a.vel.length())
        continue
      }
      const P = this.hold(p, a, yaw, pitch, self && cam.aiming, f)
      if (car) {
        const seat = joint(this.buggy, p.seat === 0 ? 'seat_0' : 'seat_1').pivot
        this.m.root.compose(new THREE.Vector3(seat.x, seat.y - 0.78, seat.z).applyMatrix4(car.matrix), q.setFromEuler(e.set(0, p.seat === 0 ? car.yaw : yaw, 0)), one)
      } else this.upright(P, a, p.pos.x, p.pos.y, p.pos.z, yaw)
      this.board(p, a, dt)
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
    const P = a.soft.ease({ ...rest(), knee_l: 0.15, knee_r: 0.15, on_l: 0, on_r: 0, ...body.limbs() }, body.lying ? 'lying' : 'thrown', f.dt)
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
