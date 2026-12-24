// Pooled voxel particles, tracers and glows. Nothing is allocated per effect.
import * as THREE from 'three'
import type { Vec3 } from '../../shared/types.ts'

interface Bit { life: number; max: number; size: number; grow: number; gravity: number; drag: number; pos: THREE.Vector3; vel: THREE.Vector3; color: THREE.Color }
interface Tracer { life: number; from: THREE.Vector3; dir: THREE.Vector3; len: number }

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
    this.bits = Array.from({ length: max }, () => ({ life: 0, max: 1, size: 0.1, grow: 0, gravity: 0, drag: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), color: new THREE.Color() }))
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
      tmp.rotation.set(b.max * 7, b.max * 13, 0)
      tmp.scale.setScalar(b.size * (1 + b.grow * (1 - t)) * Math.min(1, t * 2.5))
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
  private glow: Cubes
  private tracerMesh: THREE.InstancedMesh
  private tracers: Tracer[] = Array.from({ length: 64 }, () => ({ life: 0, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0 }))
  private nextTracer = 0
  private flashes = Array.from({ length: 8 }, () => ({ life: 0, at: new THREE.Vector3(), size: 0.25, roll: 0 }))
  private nextFlash = 0
  private flashMesh: THREE.InstancedMesh
  /** Spill from the latest flash. Always in the scene, so shaders are never rebuilt. */
  private light = new THREE.PointLight(0xffb060, 0, 3, 2)

  constructor(scene: THREE.Scene) {
    const additive = () => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    this.solid = new Cubes(scene, 500, new THREE.MeshLambertMaterial(), new THREE.BoxGeometry(1, 1, 1))
    this.glow = new Cubes(scene, 160, additive(), new THREE.OctahedronGeometry(0.7, 1))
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

  muzzle(p: Vec3, big: boolean) {
    const f = this.flashes[this.nextFlash = (this.nextFlash + 1) % this.flashes.length]
    f.at.set(p.x, p.y, p.z)
    f.size = big ? 0.34 : 0.25
    f.roll = Math.random() * Math.PI * 2
    f.life = FLASH_SECONDS
    this.light.position.copy(f.at)
    this.light.intensity = 3
  }
  tracer(from: Vec3, to: Vec3) {
    const t = this.tracers[this.nextTracer = (this.nextTracer + 1) % this.tracers.length]
    t.from.set(from.x, from.y, from.z)
    t.dir.set(to.x - from.x, to.y - from.y, to.z - from.z)
    t.len = t.dir.length()
    t.dir.normalize()
    t.life = 1
  }
  impact(p: Vec3) {
    this.glow.emit(p, 0xffc98a, 0.14, 0.08, 0, 0, 0)
    for (let i = 0; i < 5; i++) this.solid.emit(p, i % 2 ? 0xa98e6a : 0x8d877c, 0.08, 0.5, 4, 1.5, 12)
  }
  hit(p: Vec3, head: boolean) {
    this.glow.emit(p, head ? 0xfff1c9 : 0xff7a5c, head ? 0.34 : 0.22, 0.1, 0, 0, 0)
    for (let i = 0; i < (head ? 12 : 6); i++) this.solid.emit(p, 0xc23b2e, 0.08, 0.45, 3.5, 1, 10)
  }
  boom(p: Vec3) {
    this.glow.emit(p, 0xffd9a0, 2.6, 0.14, 0, 0, 0, 0.6)
    for (let i = 0; i < 18; i++) this.glow.emit(p, i % 3 ? 0xff7a2e : 0xffc055, 0.9, 0.3, 7, 1.5, 0, 0.5, 4)
    for (let i = 0; i < 26; i++) this.solid.emit(p, i % 3 ? 0x4b463f : 0x77706a, 0.55, 1.1, 6, 2.2, -1.2, 1.2, 2.2)
    for (let i = 0; i < 30; i++) this.solid.emit(p, i % 2 ? 0x8a6444 : 0x2f2c29, 0.16, 1, 14, 6, 18)
  }
  sparkle(p: Vec3, color: number) {
    for (let i = 0; i < 18; i++) this.glow.emit(p, color, 0.13, 0.6, 3, 2.2, 3)
  }
  casing(p: Vec3, side: THREE.Vector3, shell: boolean) {
    const b = this.solid.emit(p, shell ? 0xb8402f : 0xd9a548, shell ? 0.045 : 0.03, 0.55, 0.7, 1.7, 12)
    b.vel.addScaledVector(side, 1.8)
  }
  dust(p: Vec3, amount: number) {
    for (let i = 0; i < amount; i++) this.solid.emit(p, 0xcbb591, 0.17, 0.6, 1.6, 0.9, -0.3, 1.4, 2.5)
  }
  smoke(p: Vec3) {
    this.solid.emit(p, 0xbdb6ab, 0.18, 0.7, 0.5, 0.4, -0.5, 2, 2)
    this.glow.emit(p, 0xff9a3d, 0.22, 0.08, 0, 0, 0)
  }

  update(dt: number, camera: THREE.Camera) {
    let lit = 0, stars = 0
    for (const f of this.flashes) {
      if (f.life <= 0) continue
      tmp.position.copy(f.at)
      tmp.quaternion.copy(camera.quaternion)
      tmp.rotateZ(f.roll)
      tmp.scale.setScalar(f.size)
      tmp.updateMatrix()
      this.flashMesh.setMatrixAt(stars++, tmp.matrix)
      f.life -= dt
      lit = 1
    }
    this.flashMesh.count = stars
    this.flashMesh.visible = stars > 0
    this.flashMesh.instanceMatrix.needsUpdate = true
    if (!lit) this.light.intensity = 0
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
    this.glow.update(dt)
  }
}
