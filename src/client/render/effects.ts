// Pooled voxel particles, tracers and glows. Nothing is allocated per effect.
import * as THREE from 'three'
import type { ClassId, Vec3 } from '../../shared/types.ts'
import { Signs, type Sign } from './signs.ts'

interface Bit { life: number; max: number; size: number; grow: number; gravity: number; drag: number; flat: number; spin: number; pos: THREE.Vector3; vel: THREE.Vector3; color: THREE.Color }
interface Tracer { life: number; from: THREE.Vector3; dir: THREE.Vector3; len: number }

const PAPER = [0xf0643c, 0x35a7a0, 0xf7e9c8, 0xf58fa8, 0x8cc152, 0x6cc4e8]
const tmp = new THREE.Object3D()

/** Seconds a muzzle flash stays on screen. */
export const FLASH_SECONDS = 0.04

/** A flat five-pointed burst, 1 across, with a bright middle. */
export function starFlash(): { geo: THREE.BufferGeometry; mat: THREE.MeshBasicMaterial } {
  const pos: number[] = [], col: number[] = []
  const tip = new THREE.Color(0xff8a24), core = new THREE.Color(0xfff0c4)
  const at = (k: number, r: number) => [Math.cos((k * Math.PI) / 5) * r, Math.sin((k * Math.PI) / 5) * r, 0]
  for (let k = 0; k < 10; k++) {
    // Uneven spikes read as fire rather than a badge.
    const r = (j: number) => (j % 2 ? 0.14 : [0.5, 0.34, 0.46, 0.3, 0.42][(j % 10) / 2])
    pos.push(0, 0, 0, ...at(k, r(k)), ...at(k + 1, r((k + 1) % 10)))
    for (const j of [-1, k, k + 1]) col.push(...(j >= 0 && j % 2 === 0 ? tip : core).toArray())
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return { geo, mat: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }) }
}

class Cubes {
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
  update(dt: number) {
    let n = 0
    for (const b of this.bits) {
      if (b.life <= 0) continue
      b.life -= dt
      b.vel.y -= b.gravity * dt
      b.vel.multiplyScalar(Math.max(0, 1 - b.drag * dt))
      b.pos.addScaledVector(b.vel, dt)
      const t = Math.max(0, b.life / b.max)
      tmp.position.copy(b.pos)
      const turn = (b.max - b.life) * b.spin
      tmp.rotation.set(b.max * 7 + turn, b.max * 13 + turn * 0.7, 0)
      tmp.scale.setScalar(b.size * (1 + b.grow * (1 - t)) * Math.min(1, t * 2.5))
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
  private solid: Cubes
  /** Round, see-through dust and smoke. */
  private puff: Cubes
  private glow: Cubes
  private brass: Cubes
  /** Scorched dots where bullets went in, oldest first to go. */
  private marks: THREE.InstancedMesh
  private marked = 0
  private tracerMesh: THREE.InstancedMesh
  private tracers: Tracer[] = Array.from({ length: 64 }, () => ({ life: 0, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0 }))
  private nextTracer = 0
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

  constructor(scene: THREE.Scene) {
    this.signs = new Signs(scene)
    const additive = () => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    this.solid = new Cubes(scene, 900, new THREE.MeshLambertMaterial(), new THREE.BoxGeometry(1, 1, 1))
    this.puff = new Cubes(scene, 260, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), new THREE.SphereGeometry(0.62, 8, 5))
    this.puff.mesh.renderOrder = 2
    this.glow = new Cubes(scene, 200, additive(), new THREE.OctahedronGeometry(0.7, 1))
    this.brass = new Cubes(scene, 60, new THREE.MeshLambertMaterial(), new THREE.CylinderGeometry(0.5, 0.5, 2.4, 8))
    this.marks = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 7), new THREE.MeshBasicMaterial({ color: 0x1c1712, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 120)
    this.marks.frustumCulled = false
    this.marks.count = 0
    scene.add(this.marks)
    const mat = additive()
    mat.color.set(0xffc27a)
    this.tracerMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, this.tracers.length)
    this.tracerMesh.frustumCulled = false
    this.tracerMesh.count = 0
    const star = starFlash()
    this.flashMesh = new THREE.InstancedMesh(star.geo, star.mat, this.flashes.length)
    this.flashMesh.frustumCulled = false
    this.flashMesh.count = 0
    scene.add(this.tracerMesh, this.flashMesh, this.light)
  }

  muzzle(p: Vec3, size: number) {
    const f = this.flashes[this.nextFlash = (this.nextFlash + 1) % this.flashes.length]
    f.at.set(p.x, p.y, p.z)
    f.size = size
    f.roll = Math.random() * Math.PI * 2
    f.life = FLASH_SECONDS
    this.light.position.copy(f.at)
    this.light.intensity = 4 + size * 8
    this.light.distance = 5
    this.fade = 45
  }
  tracer(from: Vec3, to: Vec3) {
    const t = this.tracers[this.nextTracer = (this.nextTracer + 1) % this.tracers.length]
    t.from.set(from.x, from.y, from.z)
    t.dir.set(to.x - from.x, to.y - from.y, to.z - from.z)
    t.len = t.dir.length()
    t.dir.normalize()
    t.life = 1
  }
  /** `normal` is the way the surface looks, if it can keep a mark. */
  impact(p: Vec3, normal?: Vec3 | null, size = 0.07) {
    if (normal) {
      tmp.position.set(p.x + normal.x * 0.015, p.y + normal.y * 0.015, p.z + normal.z * 0.015)
      tmp.lookAt(tmp.position.x + normal.x, tmp.position.y + normal.y, tmp.position.z + normal.z)
      tmp.rotateZ(Math.random() * 6)
      tmp.scale.setScalar(size)
      tmp.updateMatrix()
      const max = this.marks.instanceMatrix.count
      this.marks.setMatrixAt(this.marked++ % max, tmp.matrix)
      this.marks.count = Math.min(max, this.marked)
      this.marks.instanceMatrix.needsUpdate = true
    }
    this.glow.emit(p, 0xffd9a0, 0.16, 0.07, 0, 0, 0)
    this.puff.emit(p, 0xcdbd9f, 0.12, 0.28, 0.5, 0.7, 0, 1.6, 3)
    for (let i = 0; i < 4; i++) this.solid.emit(p, i % 2 ? 0xa98e6a : 0x8d877c, 0.045, 0.4, 4, 2, 14)
    for (let i = 0; i < 2; i++) this.glow.emit(p, 0xffb35c, 0.05, 0.16, 6, 1.5, 10)
  }
  hit(p: Vec3, head: boolean) {
    const at = new THREE.Vector3(p.x, p.y, p.z)
    this.show({ shape: 'star', at, colour: head ? 0xfff1c9 : 0xff8a66, alpha: 0.95, turn: Math.random() * 6 }, 0.12, head ? 0.62 : 0.36, 0.11)
    for (let i = 0; i < (head ? 9 : 5); i++) this.solid.emit(p, i % 3 ? 0xd4503c : 0xf7e9c8, 0.055, 0.36, 4, 1.6, 13)
  }
  /** Somebody is out: one clean pop where they stood. */
  down(p: Vec3) {
    const at = new THREE.Vector3(p.x, p.y + 1, p.z)
    this.show({ shape: 'ring', at, colour: 0xfff3cf, alpha: 0.9, thick: 0.18 }, 0.3, 2.3, 0.24)
    this.show({ shape: 'star', at, colour: 0xf0643c, alpha: 0.9, turn: Math.random() * 6, back: 0.05 }, 0.3, 1.3, 0.16)
    for (let i = 0; i < (this.calm ? 5 : 14); i++) this.solid.emit(at, PAPER[i % PAPER.length], 0.08, 0.5, 6, 2.6, 13)
  }
  boom(p: Vec3) {
    const at = new THREE.Vector3(p.x, p.y + 0.3, p.z)
    this.light.position.copy(at)
    this.light.intensity = this.calm ? 12 : 60
    this.light.distance = 14
    this.fade = 11
    // A drawn burst in front of the first smoke, two colours deep. With less motion it is a soft glow instead.
    const high = at.clone().setY(at.y + 0.7), turn = Math.random() * 6
    if (this.calm) this.show({ shape: 'glow', at: high, colour: 0xffa050, alpha: 0.7, back: -1.4 }, 5, 5, 0.3)
    else {
      this.show({ shape: 'star', at: high, colour: 0xf0643c, alpha: 1, turn, back: -1.4 }, 2.4, 6.4, 0.26)
      this.show({ shape: 'star', at: high, colour: 0xffd98a, alpha: 1, turn: turn + 0.4, back: -1.6 }, 1.4, 4, 0.2)
    }
    for (let i = 0; i < 11; i++) this.glow.emit(p, i % 3 ? 0xff7a2e : 0xffc055, 0.5, 0.22, 9, 1.5, 0, 0.4, 4)
    this.show({ shape: 'ring', at, colour: 0xfff0cf, alpha: 0.85, thick: 0.12, flat: true }, 1, 9.5, 0.3)
    for (let i = 0; i < 9; i++) this.puff.emit(p, i % 3 ? 0x6d655b : 0x978d80, 0.75, 0.62, 5, 2.4, -1.4, 1, 3)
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
    for (let i = 0; i < amount; i++) this.puff.emit(p, 0xd8c8a8, 0.2, 0.42, 1.6, 0.8, -0.3, 1.4, 3)
  }
  /** A foot comes down at a run. */
  tread(p: Vec3, fast: boolean) { for (let i = 0; i < (fast ? 2 : 1); i++) this.puff.emit(p, 0xcbb591, 0.07, 0.32, 0.9, 0.55, 0.6, 0.9, 3) }
  /** Feet hit the ground after a real drop: a low ring of dust. */
  land(p: Vec3, hard: number) {
    const n = Math.round(5 + hard * 7)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = this.puff.emit({ x: p.x + Math.cos(a) * 0.25, y: p.y + 0.06, z: p.z + Math.sin(a) * 0.25 }, 0xcbb591, 0.11, 0.38, 0.3, 0.25, 0.2, 1, 5)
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
      const b = this.solid.emit(p, PAPER[i % PAPER.length], 0.17, 2.6, 13, 6.5, 4.5, 0, 2.1)
      b.flat = 0.12
      b.spin = 6 + Math.random() * 12
    }
    const at = new THREE.Vector3(p.x, p.y + 0.1, p.z)
    this.show({ shape: 'ring', at, colour: 0xfff3cf, alpha: 0.9, thick: 0.12, flat: true }, 1, 13, 0.5)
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
    for (let i = 0; i < 12; i++) this.puff.emit(p, 0xf1ece0, 0.16, 0.5, 5, 0.5, -0.5, 1.5, 3).vel.addScaledVector(d, along ? 16 : 3)
  }
  /** Something appears or goes with a puff. */
  poof(p: Vec3, colour = 0xece4d4, amount = 16) {
    for (let i = 0; i < amount; i++) this.puff.emit({ x: p.x, y: p.y + 0.6, z: p.z }, colour, 0.3, 0.55, 4.5, 1, -0.6, 1.1, 3)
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
    this.puff.emit(p, 0xcfc8bc, 0.18, 0.5, 0.5, 0.4, -0.5, 2, 2)
    this.glow.emit(p, 0xff9a3d, 0.22, 0.08, 0, 0, 0)
  }

  /** A new map has clean walls. */
  wipe() { this.marks.count = this.marked = 0 }

  update(dt: number, camera: THREE.Camera) {
    let stars = 0
    for (const f of this.flashes) {
      if (f.life <= 0) continue
      tmp.position.copy(f.at)
      tmp.quaternion.copy(camera.quaternion)
      tmp.rotateZ(f.roll)
      tmp.scale.setScalar(f.size)
      tmp.updateMatrix()
      this.flashMesh.setMatrixAt(stars++, tmp.matrix)
      f.life -= dt
    }
    this.flashMesh.count = stars
    this.flashMesh.visible = stars > 0
    this.flashMesh.instanceMatrix.needsUpdate = true
    this.light.intensity = this.light.intensity < 0.05 ? 0 : this.light.intensity * Math.exp(-this.fade * dt)
    let n = 0
    for (const t of this.tracers) {
      if (t.life <= 0) continue
      // A short streak that flies from muzzle to target.
      const head = (1 - t.life) * 260 + 2
      const tail = Math.max(0, head - 7)
      t.life -= dt
      if (tail >= t.len) { t.life = 0; continue }
      const end = Math.min(head, t.len), mid = (tail + end) / 2
      tmp.position.copy(t.from).addScaledVector(t.dir, mid)
      tmp.lookAt(tmp.position.x + t.dir.x, tmp.position.y + t.dir.y, tmp.position.z + t.dir.z)
      tmp.scale.set(0.022, 0.022, Math.max(0.1, end - tail))
      tmp.updateMatrix()
      this.tracerMesh.setMatrixAt(n++, tmp.matrix)
    }
    this.tracerMesh.count = n
    this.tracerMesh.visible = n > 0
    this.tracerMesh.instanceMatrix.needsUpdate = true
    this.solid.update(dt)
    this.puff.update(dt)
    this.glow.update(dt)
    this.brass.update(dt)
    this.shows = this.shows.filter((s) => (s.life -= dt) > 0)
    for (const s of this.shows) {
      const t = 1 - s.life / s.max, out = 1 - (1 - t) ** 3
      this.signs.add({ ...s.sign, size: s.from + (s.to - s.from) * out, alpha: (s.sign.alpha ?? 1) * (1 - t * t) })
    }
    this.signs.end(camera)
  }
}
