// Soldiers, their guns and name tags, buggies, and the first-person view model.
import * as THREE from 'three'
import { MODES, PLAYER } from '../../shared/constants.ts'
import type { MapDef, Player, Snapshot, Vehicle, WeaponId } from '../../shared/types.ts'
import type { CameraState } from './api.ts'
import { FLASH_SECONDS, starFlash, type Effects } from './effects.ts'
import { casterOf, levelOf, type Detail } from './items.ts'
import type { Level } from './lod.ts'
import { flat, GUN_MODEL, joint, type Model, type Models } from './models.ts'
import { paintMaterial, type Pool } from './pool.ts'

export const TEAM_COLOURS = [new THREE.Color(0xe9e4d6), new THREE.Color(0xd4503c), new THREE.Color(0x1f97a2)]
const LONERS = [0xc85a3a, 0x3d8f86, 0x7d8f3f, 0xb4607a, 0xe3d7bd, 0x5c7182, 0x8c4a3c, 0x4e9a64].map((c) => new THREE.Color(c))
export const colourOf = (p: { id: number; team: number }) => (p.team ? TEAM_COLOURS[p.team] : LONERS[p.id % LONERS.length])

const GUNS: WeaponId[] = ['rifle', 'smg', 'shotgun', 'lmg', 'burst', 'sniper', 'pistol', 'rocket', 'duck', 'blower']
type Angles = [number, number, number]
interface Pose { body: Angles; head: Angles; arm_l: Angles; arm_r: Angles; leg_l: Angles; leg_r: Angles; drop: number; gunPitch: number; gunYaw: number; gun: boolean }

interface Actor { phase: number; deadFor: number; recoil: number; flinch: number; muzzle: THREE.Vector3; tag?: THREE.Sprite; tagKey?: string; level?: Level }

const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1)
/** out = parent * translate(x, y, z) * rotate(angles) */
function child(out: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, z: number, a: Angles, order: THREE.EulerOrder = 'XYZ') {
  return out.compose(v.set(x, y, z), q.setFromEuler(e.set(a[0], a[1], a[2], order)), one).premultiply(parent)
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
    if (name === 'soldier') for (const j of levels[0]) add(`soldier:${j.name}`, levels.map((m) => joint(m, j.name).geo))
    else if (name === 'buggy') {
      // Chassis, seats and anything unnamed move as one body.
      add('buggy:body', levels.map((m) => flat(m, (n) => !n.startsWith('wheel'))))
      for (const n of WHEELS) add(`buggy:${n}`, levels.map((m) => joint(m, n).geo))
    } else add(name, levels.map((m) => flat(m)))
  }
  return out
}

export class Actors {
  private actors = new Map<number, Actor>()
  private cars = new Map<number, { yaw: number; spin: number; steer: number; roll: number; pitch: number; speed: number; dust: number; matrix: THREE.Matrix4; level?: Level }>()
  private m = { root: new THREE.Matrix4(), body: new THREE.Matrix4(), head: new THREE.Matrix4(), arm_l: new THREE.Matrix4(), arm_r: new THREE.Matrix4(), hand: new THREE.Matrix4(), leg_l: new THREE.Matrix4(), leg_r: new THREE.Matrix4(), gun: new THREE.Matrix4() }
  private soldier!: Model
  private buggy!: Model
  private muzzles = new Map<WeaponId, THREE.Vector3>()

  constructor(private scene: THREE.Scene, models: Models, private map: MapDef) { this.load(models) }

  load(models: Models) {
    this.soldier = models.soldier[0]
    this.buggy = models.buggy[0]
    for (const id of GUNS) this.muzzles.set(id, joint(models[GUN_MODEL[id]][0], 'muzzle').pivot.clone())
  }

  muzzleOf(id: number): THREE.Vector3 | undefined { return this.actors.get(id)?.muzzle }
  kick(id: number) { const a = this.actors.get(id); if (a) a.recoil = 1 }
  flinch(id: number) { const a = this.actors.get(id); if (a) a.flinch = 1 }

  private updateCar(c: Vehicle, dt: number, fx: Effects, camera: THREE.Camera, focus: THREE.Vector3, d: Detail, pool: Pool) {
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
    const H = (dx: number, dz: number) => Math.max(this.map.heightAt(c.pos.x + dx, c.pos.z + dz), this.map.waterY)
    const grounded = c.pos.y - H(0, 0) < 0.6
    const slope = grounded ? Math.atan2(H(fx0 * 1.3, fz0 * 1.3) - H(-fx0 * 1.3, -fz0 * 1.3), 2.6) : THREE.MathUtils.clamp(c.vel.y * 0.03, -0.3, 0.3)
    const side = grounded ? Math.atan2(H(-fz0, fx0) - H(fz0, -fx0), 2) : 0
    s.pitch += (THREE.MathUtils.clamp(slope + accel * 0.003, -0.5, 0.5) - s.pitch) * ease
    s.speed = speed
    s.yaw = c.yaw
    s.matrix.compose(v.set(c.pos.x, c.pos.y, c.pos.z), q.setFromEuler(e.set(s.pitch, c.yaw, side, 'YXZ')), one)
    if (!c.alive) return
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

  private pose(p: Player, a: Actor, speed: number, time: number, self: boolean, cam: CameraState): Pose {
    const pitch = self ? cam.pitch : p.pitch
    const P: Pose = {
      body: [pitch * 0.2, 0, 0], head: [pitch * 0.55, 0, 0],
      arm_r: [1.1 + pitch * 0.85, 0, -0.38], arm_l: [1.3 + pitch * 0.85, 0, 0.72],
      leg_l: [0, 0, 0], leg_r: [0, 0, 0], drop: 0, gunPitch: pitch, gunYaw: 0, gun: true,
    }
    const breathe = Math.sin(time * 2 + p.id) * 0.015
    if (p.vehicle !== null) {
      P.leg_l = [1.45, 0, -0.08]
      P.leg_r = [1.45, 0, 0.08]
      if (p.seat === 0) { P.arm_l = [1.15, 0, 0.12]; P.arm_r = [1.15, 0, -0.12]; P.gun = false; P.body = [0.05, 0, 0]; P.head = [0, 0, 0] }
    } else if (p.sliding) {
      P.body = [0.55, 0, 0]
      P.head = [-0.4 + pitch * 0.4, 0, 0]
      P.leg_l = [1.45, 0, 0]
      P.leg_r = [1.15, 0, 0.1]
      P.drop = 0.5
    } else if (!p.grounded) {
      P.leg_l = [0.85, 0, 0]
      P.leg_r = [-0.3, 0, 0]
      P.body[0] -= 0.12
    } else if (speed > 0.6) {
      const sprint = speed > PLAYER.walk + 0.6
      const s = Math.sin(a.phase), amt = Math.min(1, speed / PLAYER.walk)
      P.leg_l = [s * (sprint ? 1.15 : 0.8) * amt, 0, 0]
      P.leg_r = [-s * (sprint ? 1.15 : 0.8) * amt, 0, 0]
      P.drop = -Math.abs(Math.cos(a.phase)) * (sprint ? 0.09 : 0.05)
      P.body[0] -= sprint ? 0.3 : 0.08
      P.body[1] = s * 0.1
      if (sprint && !(self && cam.aiming)) {
        P.arm_r = [0.5 + s * 0.55, 0, -0.3]
        P.arm_l = [0.3 - s * 1.1, 0, 0.2]
        P.gunPitch = -0.55
        P.gunYaw = 0.45
        P.head[0] = 0.12
      } else {
        P.arm_r[0] += s * 0.06
        P.arm_l[0] += s * 0.06
      }
    } else {
      P.arm_r[0] += breathe
      P.arm_l[0] += breathe
      P.body[0] += breathe
    }
    if (p.reloading) {
      P.arm_r = [0.85, 0, -0.35]
      P.arm_l = [0.75 + Math.sin(time * 11) * 0.3, 0, 0.55]
      P.gunPitch = -0.6
      P.gunYaw = 0.35
      P.head[0] = -0.25
    }
    P.arm_r[0] += a.recoil * 0.18
    P.arm_l[0] += a.recoil * 0.14
    P.gunPitch += a.recoil * 0.12
    // Hit: the head and chest snap back and twist.
    P.body[0] += a.flinch * 0.32
    P.body[1] += a.flinch * 0.22
    P.head[0] += a.flinch * 0.35
    return P
  }

  update(view: Snapshot, selfId: number, cam: CameraState, time: number, dt: number, fx: Effects, camera: THREE.Camera, focus: THREE.Vector3, d: Detail, pool: Pool) {
    for (const c of view.vehicles) this.updateCar(c, dt, fx, camera, focus, d, pool)
    const me = view.players.find((p) => p.id === selfId)
    const seen = new Set<number>()
    for (const p of view.players) {
      seen.add(p.id)
      let a = this.actors.get(p.id)
      if (!a) this.actors.set(p.id, (a = { phase: p.id, deadFor: 0, recoil: 0, flinch: 0, muzzle: new THREE.Vector3() }))
      const self = p.id === selfId
      const speed = Math.hypot(p.vel.x, p.vel.z)
      a.phase += dt * (3 + speed * 1.15)
      a.recoil *= Math.exp(-14 * dt)
      a.flinch *= Math.exp(-9 * dt)
      a.deadFor = p.alive ? 0 : a.deadFor + dt
      const tagged = !self && p.alive && me !== undefined && MODES[view.mode].teams && me.team !== 0 && p.team === me.team
      const tagKey = `${p.name}:${p.team}`
      if (tagged && a.tagKey !== tagKey) {
        this.dropTag(a)
        this.scene.add((a.tag = nameTag(p.name, colourOf(p))))
        a.tagKey = tagKey
      }
      if (a.tag) { a.tag.visible = tagged; a.tag.position.set(p.pos.x, p.pos.y + 2.15, p.pos.z) }
      a.muzzle.set(p.pos.x, p.pos.y + 1.2, p.pos.z)
      if (a.deadFor > 2.6) continue
      const P = this.pose(p, a, speed, time, self, cam)
      const yaw = self && cam.mode !== 'top' ? cam.yaw : p.yaw
      const { m } = this
      const car = p.vehicle === null ? undefined : this.cars.get(p.vehicle)
      if (car) {
        const seat = joint(this.buggy, p.seat === 0 ? 'seat_0' : 'seat_1').pivot
        v.set(seat.x, seat.y - 0.78, seat.z).applyMatrix4(car.matrix)
        const facing = p.seat === 0 ? car.yaw : yaw
        m.root.compose(v, q.setFromEuler(e.set(0, facing, 0)), one)
      } else {
        const fall = Math.min(1, a.deadFor / 0.45) ** 2
        const sink = Math.max(0, a.deadFor - 2) * 0.7
        // A body in the sea floats, so there is something to look at.
        const y = p.pos.y - P.drop + fall * 0.2
        m.root.compose(v.set(p.pos.x, (p.alive ? y : Math.max(y, this.map.waterY - 0.05)) - sink, p.pos.z), q.setFromEuler(e.set(fall * 1.52, yaw, 0, 'YXZ')), one)
        if (!p.alive) { P.arm_l = [fall * 2.4, 0, -0.5]; P.arm_r = [fall * 2.1, 0, 0.6]; P.leg_l = [fall * 0.25, 0, -0.15]; P.leg_r = [0, 0, 0.2]; P.head = [0.3, 0.5, 0]; P.body = [0, 0, 0]; P.gun = false }
      }
      // In first person your own body is replaced by the view model.
      if (self && cam.mode === 'first' && p.alive) {
        a.muzzle.set(0.16, -0.14, -0.9).applyEuler(e.set(cam.pitch, cam.yaw, 0, 'YXZ')).add(v.set(p.pos.x, p.pos.y + PLAYER.eye, p.pos.z))
        continue
      }
      const off = (name: string, parent: string) => joint(this.soldier, name).pivot.clone().sub(joint(this.soldier, parent).pivot)
      const place = (name: 'body' | 'head' | 'arm_l' | 'arm_r' | 'leg_l' | 'leg_r' | 'hand', parent: 'root' | 'body' | 'arm_r', angles: Angles) => {
        const o = off(name, parent === 'root' ? '' : parent)
        child(m[name], m[parent], o.x, o.y, o.z, angles)
      }
      place('body', 'root', P.body)
      place('head', 'body', P.head)
      place('arm_l', 'body', P.arm_l)
      place('arm_r', 'body', P.arm_r)
      place('hand', 'arm_r', [0, 0, 0])
      place('leg_l', 'root', P.leg_l)
      place('leg_r', 'root', P.leg_r)
      a.level = levelOf(a.level, camera.position.distanceTo(v.set(p.pos.x, p.pos.y + 1, p.pos.z)) - 1, d)
      const casts = Math.hypot(p.pos.x - focus.x, p.pos.z - focus.z) < d.shadows
      const enemy = !self && p.alive && me !== undefined && (me.team === 0 || p.team !== me.team)
      const draw = { colour: colourOf(p), shadow: casts ? casterOf(a.level) : 0, outline: enemy } as const
      if (!casts && !car && p.grounded) pool.blob(p.pos.x, p.pos.y, p.pos.z, 0.65)
      for (const j of this.soldier) if (j.geo) pool.add(`soldier:${j.name}`, a.level, j.name ? m[j.name as keyof typeof m] : m.root, draw)
      if (P.gun) {
        v.setFromMatrixPosition(m.hand)
        m.gun.compose(v, q.setFromEuler(e.set(P.gunPitch, yaw + P.gunYaw, p.reloading ? 0.5 : 0, 'YXZ')), one)
        pool.add(p.weapon, a.level, m.gun)
        a.muzzle.copy(this.muzzles.get(p.weapon)!).applyMatrix4(m.gun)
      }
    }
    for (const [id, a] of this.actors) if (!seen.has(id)) {
      this.dropTag(a)
      this.actors.delete(id)
    }
  }

  private dropTag(a: Actor) {
    if (!a.tag) return
    this.scene.remove(a.tag)
    a.tag.material.map?.dispose()
    a.tag.material.dispose()
    a.tag = undefined
  }
}

/** The arm from just above the rolled sleeve down: cuff, forearm, wrap and glove. */
function forearm(arm: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = arm.clone()
  const P = g.attributes.position
  // Squash rather than cut: greedy-meshed faces are long, and cutting them leaves holes.
  for (let i = 0; i < P.count; i++) P.setY(i, Math.min(P.getY(i), -0.36))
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
  private muzzles = new Map<WeaponId, THREE.Vector3>()
  private weapon: WeaponId = 'rifle'

  private rig = new THREE.Group()
  private team = { value: new THREE.Color() }
  private material = paintMaterial(this.team)

  constructor(models: Models) {
    const fill = new THREE.DirectionalLight(0xbfd8ee, 0.8)
    fill.position.set(-0.5, 0.2, 0.7)
    const sun = new THREE.DirectionalLight(0xffd8ac, 2.4)
    sun.position.set(0.6, 0.8, 0.4)
    this.scene.add(fill, sun, new THREE.HemisphereLight(0xd3e9f7, 0xb39d76, 2.6), this.hold)
    const star = starFlash()
    this.flash = new THREE.Mesh(star.geo, star.mat)
    this.flash.visible = false
    this.hold.add(this.rig, this.flash, this.spill)
    this.load(models)
  }

  load(models: Models) {
    this.rig.clear()
    for (const id of GUNS) {
      const g = new THREE.Mesh(flat(models[GUN_MODEL[id]][0])!, this.material)
      g.scale.setScalar(0.9)
      this.guns.set(id, g)
      this.rig.add(g)
      this.muzzles.set(id, joint(models[GUN_MODEL[id]][0], 'muzzle').pivot.clone().multiplyScalar(0.9))
    }
    // Where the gloves hold the gun, and the way each forearm runs from there.
    for (const [name, at, along] of [
      ['arm_r', [0.02, -0.06, 0.03], [-0.34, 0.56, -0.75]],
      ['arm_l', [-0.045, 0.0, -0.36], [0.74, 0.5, -0.45]],
    ] as const) {
      const whole = joint(models.soldier[0], name).geo
      if (!whole) continue
      const arm = new THREE.Mesh(forearm(whole), this.material)
      const dir = new THREE.Vector3(...along).normalize()
      arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)
      // Slimmer than in the world: this close, the chunky arm would hide the gun.
      arm.scale.set(0.52, 1, 0.52)
      // The glove sits about 0.6 below the shoulder pivot.
      arm.position.set(at[0], at[1], at[2]).addScaledVector(dir, -0.6)
      this.rig.add(arm)
    }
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
    this.weapon = p.weapon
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
