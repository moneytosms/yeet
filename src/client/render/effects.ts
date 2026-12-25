// Pooled bits, smoke, tracers and glows. Nothing is allocated per effect.
import * as THREE from 'three'
import type { ClassId, Vec3 } from '../../shared/types.ts'
import { FLASH_SECONDS, flashCard, Marks, Tracers } from './gunfire.ts'
import { Signs, type Sign } from './signs.ts'
import { BEHIND, Smoke } from './smoke.ts'
import type { Surface } from './surface.ts'

interface Bit { life: number; max: number; size: number; grow: number; gravity: number; drag: number; flat: number; spin: number; pos: THREE.Vector3; vel: THREE.Vector3; color: THREE.Color }

const PAPER = [0xf0643c, 0x35a7a0, 0xf7e9c8, 0xf58fa8, 0x8cc152, 0x6cc4e8]
const SOIL = new THREE.Color(0x9a8160), shade = new THREE.Color()
const tmp = new THREE.Object3D()

/** A chip of stone or wood: uneven, with no square side. */
function shard(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.62, 0), p = g.attributes.position as THREE.BufferAttribute
  // Corners that are one point move as one.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.4 * Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7))
    p.setXYZ(i, x * k, y * k * 0.62, z * k)
  }
  g.computeVertexNormals()
  return g
}

class Bits {
  private bits: Bit[]
  private next = 0
  readonly mesh: THREE.InstancedMesh
  constructor(scene: THREE.Scene, max: number, mat: THREE.Material, geo: THREE.BufferGeometry) {
    this.bits = Array.from({ length: max }, () => ({ life: 0, max: 1, size: 0.1, grow: 0, gravity: 0, drag: 0, flat: 1, spin: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), color: new THREE.Color() }))
    this.mesh = new THREE.InstancedMesh(geo, mat, max)
    this.mesh.setColorAt(0, new THREE.Color())
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    scene.add(this.mesh)
  }
  emit(p: Vec3, color: number, size: number, life: number, spread: number, up: number, gravity: number, grow = 0, drag = 1) {
    const b = this.bits[this.next = (this.next + 1) % this.bits.length]
    b.pos.set(p.x, p.y, p.z)
    b.vel.set((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread + up, (Math.random() - 0.5) * spread)
    b.color.set(color).multiplyScalar(0.85 + Math.random() * 0.3)
    b.size = size * (0.6 + Math.random() * 0.8)
    b.life = b.max = life * (0.7 + Math.random() * 0.6)
    b.gravity = gravity
    b.grow = grow
    b.drag = drag
    b.flat = 1
    b.spin = 0
    return b
  }
  update(dt: number, eye?: THREE.Vector3) {
    let n = 0
    for (const b of this.bits) {
      if (b.life <= 0) continue
      b.life -= dt
      b.vel.y -= b.gravity * dt
      b.vel.multiplyScalar(Math.max(0, 1 - b.drag * dt))
      b.pos.addScaledVector(b.vel, dt)
      const t = Math.max(0, b.life / b.max)
      tmp.position.copy(b.pos)
      // Small near the eye, so nothing flies in your face.
      const turn = (b.max - b.life) * b.spin
      tmp.rotation.set(b.max * 7 + turn, b.max * 13 + turn * 0.7, 0)
      tmp.scale.setScalar(b.size * (1 + b.grow * (1 - t)) * Math.min(1, t * 2.5) * (eye ? THREE.MathUtils.smoothstep(b.pos.distanceTo(eye), 0.2, 1.8) : 1))
      tmp.scale.y *= b.flat
      tmp.updateMatrix()
      this.mesh.setMatrixAt(n, tmp.matrix)
      this.mesh.setColorAt(n++, b.color)
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }
}

export class Effects {
  private solid: Bits
  private puff = new Smoke(260, false)
  private glow = new Smoke(200, true)
  private brass: Bits
  private paper: Bits
  private marks: Marks
  private tracers: Tracers
  private flashes = Array.from({ length: 8 }, () => ({ life: 0, at: new THREE.Vector3(), size: 0.25, roll: 0 }))
  private nextFlash = 0
  private flashMesh: THREE.InstancedMesh
  /** Spill from the latest flash. Always in the scene, so shaders are never rebuilt. */
  private light = new THREE.PointLight(0xffb060, 0, 5, 2)
  /** How fast it dies away: at once after a shot, slower after a blast. */
  private fade = 60
  /** Rings and bursts that grow and fade by themselves. */
  private shows: { sign: Sign; from: number; to: number; life: number; max: number }[] = []
  readonly signs: Signs
  /** Less confetti, no growing rings. */
  calm = false

  constructor(private scene: THREE.Scene) {
    this.signs = new Signs(scene)
    this.solid = new Bits(scene, 400, new THREE.MeshLambertMaterial(), shard())
    this.paper = new Bits(scene, 500, new THREE.MeshLambertMaterial(), new THREE.BoxGeometry(1, 1, 1))
    scene.add(this.puff.mesh, this.glow.mesh)
    this.brass = new Bits(scene, 60, new THREE.MeshLambertMaterial(), new THREE.CylinderGeometry(0.5, 0.5, 2.4, 8))
    this.marks = new Marks(scene)
    this.tracers = new Tracers(scene)
    const card = flashCard()
    this.flashMesh = new THREE.InstancedMesh(card.geo, card.mat, this.flashes.length)
    this.flashMesh.frustumCulled = false
    this.flashMesh.count = 0
    scene.add(this.flashMesh, this.light)
  }

  get clouds() { return this.puff.mesh }
  /** On high, smoke is drawn apart from the rest and thins out where it meets a wall. */
  soft(on: boolean) {
    BEHIND.uSoft.value = on ? 1 : 0
    if (on) this.puff.mesh.removeFromParent()
    else this.scene.add(this.puff.mesh)
  }

  muzzle(p: Vec3, size: number) {
    const f = this.flashes[this.nextFlash = (this.nextFlash + 1) % this.flashes.length]
    f.at.set(p.x, p.y, p.z)
    f.size = size
    f.roll = Math.random() * Math.PI * 2
    f.life = FLASH_SECONDS
    this.light.position.copy(f.at)
    this.light.intensity = 3 + size * 5
    this.light.distance = 5
    this.fade = 45
  }
  tracer(from: Vec3, to: Vec3) { this.tracers.add(from, to) }
  /** A round goes in: each kind of surface answers in its own way. */
  impact(p: Vec3, s: Surface, size: number) {
    const n = s.normal ?? { x: 0, y: 0.6, z: 0 }, at = { x: p.x + n.x * 0.04, y: p.y + n.y * 0.04, z: p.z + n.z * 0.04 }
    if (s.normal) this.marks.add(p, s.normal, s.colour, size)
    /** Away from the wall. */
    const off = <T extends { vel: THREE.Vector3 }>(b: T, speed: number) => { b.vel.x += n.x * speed; b.vel.y += n.y * speed; b.vel.z += n.z * speed; return b }
    if (s.stuff === 'metal') {
      this.glow.emit(at, 0xffe2b0, 0.09, 0.06, 0, 0, 0)
      for (let i = 0; i < 7; i++) off(this.glow.emit(at, i % 3 ? 0xffb35c : 0xffe9c0, 0.03, 0.2, 5, 1, 13), 2.4)
      return
    }
    // Out of the ground comes soil, whatever grows on it.
    const dust = s.stuff === 'earth' ? shade.set(s.colour).lerp(SOIL, 0.7).getHex() : s.colour
    for (let i = 0; i < 3; i++) off(this.puff.emit(at, dust, 0.045, 0.34, 1.1, 0.3, -0.2, 1.4, 5), 1 + i)
    if (s.stuff === 'earth') {
      off(this.puff.emit(at, dust, 0.11, 0.55, 0.4, 0.8, 0.4, 2, 3), 1.2)
      for (let i = 0; i < 4; i++) off(this.solid.emit(at, s.colour, 0.035, 0.4, 2, 1, 13), 2.2)
    } else if (s.stuff === 'wood') for (let i = 0; i < 6; i++) {
      const b = off(this.solid.emit(at, i % 2 ? s.colour : 0xe0bd8a, 0.075, 0.45, 2.6, 0.7, 11), 2)
      b.flat = 0.18; b.spin = 14
    } else for (let i = 0; i < 4; i++) off(this.solid.emit(at, s.colour, 0.03, 0.38, 2.6, 0.6, 14), 2)
  }
  /** What hangs in the air after a big gun. */
  wisp(p: Vec3, dir: THREE.Vector3) {
    for (let i = 0; i < 3; i++) this.puff.emit(p, 0xe8e2d6, 0.04, 0.5, 0.3, 0.4, -0.5, 1.6, 4).vel.addScaledVector(dir, 1.5 + i)
  }
  hit(p: Vec3, head: boolean) {
    // They light up for an instant, and a head rings like a bell.
    const at = new THREE.Vector3(p.x, p.y, p.z)
    this.show({ shape: 'glow', at, colour: head ? 0xffd9a0 : 0xffb48a, alpha: 0.75, light: true, back: -0.3 }, 0.5, 1.1, 0.09)
    if (head) this.show({ shape: 'star', at, colour: 0xfff1c9, alpha: 0.9, turn: Math.random() * 6 }, 0.1, 0.42, 0.12)
    for (let i = 0; i < (head ? 7 : 4); i++) this.solid.emit(p, i % 3 ? 0xe8674a : 0xf7e9c8, 0.04, 0.32, 3.4, 1.4, 13)
  }
  /** Somebody is out: one clean pop where they stood. */
  down(p: Vec3) {
    const at = new THREE.Vector3(p.x, p.y + 1, p.z)
    this.show({ shape: 'ring', at, colour: 0xfff3cf, alpha: 0.9, thick: 0.18 }, 0.3, 2.3, 0.24)
    this.show({ shape: 'star', at, colour: 0xf0643c, alpha: 0.9, turn: Math.random() * 6, back: 0.05 }, 0.3, 1.3, 0.16)
    for (let i = 0; i < (this.calm ? 5 : 14); i++) this.paper.emit(at, PAPER[i % PAPER.length], 0.08, 0.5, 6, 2.6, 13)
  }
  boom(p: Vec3) {
    const at = new THREE.Vector3(p.x, p.y + 0.3, p.z)
    this.light.position.copy(at)
    this.light.intensity = this.calm ? 12 : 60
    this.light.distance = 14
    this.fade = 11
    // A white-hot instant, then the fire below takes over.
    const high = at.clone().setY(at.y + 0.7)
    this.show({ shape: 'glow', at: high, colour: 0xffa050, alpha: this.calm ? 0.6 : 0.95, light: true, back: -1.4 }, 4, 7, 0.24)
    if (!this.calm) this.show({ shape: 'glow', at: high, colour: 0xfff0d0, alpha: 1, light: true, back: -1.5 }, 2, 5, 0.12)
    this.show({ shape: 'ring', at, colour: 0xfff0cf, alpha: 0.6, thick: 0.08, flat: true }, 1, 9.5, 0.3)
    // A ball of fire that rolls up into smoke, a skirt of dust along the ground, and sparks.
    for (let i = 0; i < 12; i++) this.puff.emit(at, i % 3 ? 0x6a625a : 0x90867a, 1.35, 1.6, 7, 2.6, -1.6, 0.8, 3.2, 0.75 + Math.random() * 0.5)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, b = this.puff.emit(p, 0xb5a68e, 0.75, 1.2, 1, 0.5, -0.2, 1.3, 3.6)
      b.vel.x += Math.cos(a) * 9; b.vel.z += Math.sin(a) * 9
    }
    for (let i = 0; i < 16; i++) this.glow.emit(at, i % 3 ? 0xff7a2e : 0xffc055, 0.1, 0.55, 17, 5, 14, 0, 1.2)
    for (let i = 0; i < 20; i++) this.solid.emit(p, i % 2 ? 0x8a6444 : 0x3a3530, 0.12, 0.8, 14, 6, 20)
  }
  sparkle(p: Vec3, color: number) {
    for (let i = 0; i < 18; i++) this.glow.emit(p, color, 0.13, 0.6, 3, 2.2, 3)
  }
  casing(p: Vec3, side: THREE.Vector3, shell: boolean, size: number) {
    const b = this.brass.emit(p, shell ? 0xb8402f : 0xd9a548, 1, 0.6, 0.5, 1.9, 12)
    b.size = size
    b.spin = 22
    b.vel.addScaledVector(side, 1.8)
  }
  dust(p: Vec3, amount: number) {
    for (let i = 0; i < amount; i++) this.puff.emit(p, 0xd8c8a8, 0.28, 0.6, 1.6, 0.8, -0.3, 1.4, 3)
  }
  /** A foot comes down at a run. */
  tread(p: Vec3, fast: boolean) { for (let i = 0; i < (fast ? 2 : 1); i++) this.puff.emit(p, 0xcbb591, 0.11, 0.42, 0.9, 0.55, 0.6, 0.9, 3) }
  /** Feet hit the ground after a real drop: a low ring of dust. */
  land(p: Vec3, hard: number) {
    const n = Math.round(5 + hard * 7)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = this.puff.emit({ x: p.x + Math.cos(a) * 0.25, y: p.y + 0.06, z: p.z + Math.sin(a) * 0.25 }, 0xcbb591, 0.18, 0.5, 0.3, 0.25, 0.2, 1, 5)
      b.vel.x += Math.cos(a) * (2 + hard * 2.4)
      b.vel.z += Math.sin(a) * (2 + hard * 2.4)
    }
  }
  /** A shape that grows from one size to another while it fades. */
  show(sign: Sign, from: number, to: number, life: number) {
    if (this.shows.length < 60) this.shows.push({ sign, from: this.calm ? to * 0.6 : from, to: this.calm ? to * 0.6 : to, life, max: life })
  }
  /** Comic-book wallop: a jagged star with rings running out of it. */
  wallop(p: Vec3, size = 1) {
    const at = new THREE.Vector3(p.x, p.y, p.z)
    this.show({ shape: 'star', at, colour: 0xfff3cf, alpha: 1, turn: Math.random() * 6 }, 0.4 * size, 1.5 * size, 0.24)
    this.show({ shape: 'star', at, colour: 0xf0643c, alpha: 0.95, turn: Math.random() * 6, back: 0.05 }, 0.7 * size, 2.1 * size, 0.28)
    this.show({ shape: 'ring', at, colour: 0xfff3cf, alpha: 0.95, thick: 0.16 }, 0.5 * size, 3.2 * size, 0.38)
    this.show({ shape: 'ring', at, colour: 0x35a7a0, alpha: 0.8, thick: 0.1 }, 0.2 * size, 4.4 * size, 0.55)
  }
  /** Paper everywhere. */
  confetti(p: Vec3, amount = 130) {
    for (let i = 0; i < (this.calm ? amount * 0.3 : amount); i++) {
      const b = this.paper.emit(p, PAPER[i % PAPER.length], 0.17, 2.6, 13, 6.5, 4.5, 0, 2.1)
      b.flat = 0.12
      b.spin = 6 + Math.random() * 12
    }
    for (let i = 0; i < 12; i++) this.puff.emit({ x: p.x, y: p.y + 0.4, z: p.z }, [0xf2a48c, 0xf3e2c4, 0x8fcac2, 0xf0b6c2][i & 3], 0.8, 0.9, 8, 2.2, -0.8, 1, 3.4)
    const at = new THREE.Vector3(p.x, p.y + 0.1, p.z)
    this.show({ shape: 'ring', at, colour: 0xfff3cf, alpha: 0.9, thick: 0.08, flat: true }, 1, 13, 0.5)
    this.show({ shape: 'star', at, colour: 0xf58fa8, alpha: 0.9, turn: 1 }, 1, 5, 0.22)
  }
  /** A gulp of air: rings that fly along a direction, or spread over the ground when it has none. */
  gust(p: Vec3, dir: Vec3) {
    const d = new THREE.Vector3(dir.x, dir.y, dir.z), along = Math.hypot(d.x, d.z) > 0.2
    d.normalize()
    for (let i = 0; i < 4; i++) {
      const at = new THREE.Vector3(p.x, p.y, p.z).addScaledVector(d, along ? 0.8 + i * 1.5 : 0)
      this.show({ shape: 'ring', at, colour: 0xf4fbf6, alpha: 0.75 - i * 0.12, thick: 0.14, ...(along ? { along: d.clone() } : { flat: true }) }, 0.3 + i * 0.3, 1.6 + i * 1.1, 0.3 + i * 0.07)
    }
    for (let i = 0; i < 12; i++) this.puff.emit(p, 0xf1ece0, 0.26, 0.6, 5, 0.5, -0.5, 1.5, 3).vel.addScaledVector(d, along ? 16 : 3)
  }
  /** Something appears or goes with a puff. */
  poof(p: Vec3, colour = 0xece4d4, amount = 16) {
    for (let i = 0; i < amount; i++) this.puff.emit({ x: p.x, y: p.y + 0.6, z: p.z }, colour, 0.5, 0.75, 4.5, 1, -0.6, 1.1, 3)
  }
  ability(cls: ClassId, p: Vec3) {
    const at = new THREE.Vector3(p.x, p.y + 0.15, p.z)
    if (cls === 'scout') {
      this.dust(p, 8)
      this.show({ shape: 'ring', at: at.setY(p.y + 0.9), colour: 0xf4fbf6, alpha: 0.8, thick: 0.12 }, 0.4, 2.6, 0.25)
    } else if (cls === 'medic') this.show({ shape: 'ring', at, colour: 0x6fe0a8, alpha: 0.9, thick: 0.1, flat: true }, 0.5, 7, 0.5)
    else if (cls !== 'trooper') this.poof(p)
  }
  /** The hook bites: sparks and chips. */
  bite(p: Vec3) {
    for (let i = 0; i < 8; i++) this.glow.emit(p, 0xffd08a, 0.09, 0.25, 6, 1.5, 12)
    for (let i = 0; i < 7; i++) this.solid.emit(p, 0x9a9184, 0.1, 0.6, 5, 1.5, 14)
  }
  spark(p: Vec3) { this.glow.emit(p, 0xffd9a0, 0.07, 0.22, 2.5, 0.4, 9) }
  heal(p: Vec3) { this.glow.emit(p, 0x74e8ad, 0.14, 1.1, 0.2, 1.5, 0) }
  ember(p: Vec3) { this.glow.emit(p, 0xff7a2e, 0.13, 1.4, 1.2, 2.2, 0.4) }
  smoke(p: Vec3) {
    this.puff.emit(p, 0xcfc8bc, 0.24, 0.8, 0.5, 0.4, -0.5, 2.2, 2, 0.45)
    this.glow.emit(p, 0xff9a3d, 0.22, 0.08, 0, 0, 0)
  }

  /** A new map has clean walls. */
  wipe() { this.marks.wipe() }

  update(dt: number, camera: THREE.Camera) {
    let stars = 0
    for (const f of this.flashes) {
      if (f.life <= 0) continue
      tmp.position.copy(f.at)
      tmp.quaternion.copy(camera.quaternion)
      tmp.rotateZ(f.roll)
      tmp.scale.setScalar(f.size * (0.6 + 0.4 * f.life / FLASH_SECONDS))
      tmp.updateMatrix()
      this.flashMesh.setMatrixAt(stars++, tmp.matrix)
      f.life -= dt
    }
    this.flashMesh.count = stars
    this.flashMesh.visible = stars > 0
    this.flashMesh.instanceMatrix.needsUpdate = true
    this.light.intensity = this.light.intensity < 0.05 ? 0 : this.light.intensity * Math.exp(-this.fade * dt)
    this.tracers.update(dt)
    this.marks.update(dt)
    this.solid.update(dt, camera.position)
    this.paper.update(dt, camera.position)
    this.puff.update(dt, camera)
    this.glow.update(dt, camera)
    this.brass.update(dt)
    this.shows = this.shows.filter((s) => (s.life -= dt) > 0)
    for (const s of this.shows) {
      const t = 1 - s.life / s.max, out = 1 - (1 - t) ** 3
      this.signs.add({ ...s.sign, size: s.from + (s.to - s.from) * out, alpha: (s.sign.alpha ?? 1) * (1 - t * t) })
    }
    this.signs.end(camera)
  }
}
