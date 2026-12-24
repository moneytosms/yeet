// Third-person, first-person, top-down and driving views, with a short blend between them.
import * as THREE from 'three'
import { rayWorld, direction } from '../input/logic.ts'
import type { MapDef, Player, Snapshot, Vec3 } from '../../shared/types.ts'
import type { CameraState } from './api.ts'

const UP = new THREE.Vector3(0, 1, 0)

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.15, 700)
  /** What shadows and detail follow. */
  readonly focus = new THREE.Vector3()
  recoil = 0
  shake = 0
  private key = ''
  private blend = 1
  private fromPos = new THREE.Vector3()
  private fromQuat = new THREE.Quaternion()
  private fromFov = 65
  private dist = 3.8
  private side = 0.65
  private fov = 65

  constructor(private map: MapDef) {}

  /** How far the camera can go from pivot towards want before something is in the way. */
  private clear(pivot: Vec3, want: THREE.Vector3): number {
    const d = { x: want.x - pivot.x, y: want.y - pivot.y, z: want.z - pivot.z }
    const len = Math.hypot(d.x, d.y, d.z)
    if (len < 1e-3) return 1
    const t = rayWorld(pivot, { x: d.x / len, y: d.y / len, z: d.z / len }, this.map, len, 0.2)
    return t / len
  }

  /** High above the island, slowly circling. */
  overview(angle: number) {
    const c = this.camera, r = this.map.radius
    c.fov = c.aspect < 1.5 ? Math.min(80, 40 * 1.5 / c.aspect) : 40
    c.position.set(Math.sin(angle) * r * 1.75, r * 1.05, Math.cos(angle) * r * 1.75)
    c.lookAt(0, -r * 0.14, 0)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    this.focus.set(0, 0, 0)
    this.key = ''
  }

  update(view: Snapshot, self: Player, cam: CameraState, dt: number, killer?: Player) {
    const car = self.vehicle === null ? undefined : view.vehicles.find((v) => v.id === self.vehicle)
    const key = self.alive ? cam.mode + (car ? 'car' : '') : 'dead'
    const c = this.camera
    if (key !== this.key) {
      if (this.key) { this.fromPos.copy(c.position); this.fromQuat.copy(c.quaternion); this.fromFov = c.fov; this.blend = 0 }
      this.key = key
    }
    const ease = 1 - Math.exp(-14 * dt)
    this.recoil *= Math.exp(-11 * dt)
    this.shake *= Math.exp(-6 * dt)
    const feet = self.pos
    const scoped = cam.aiming && self.weapon === 'sniper'
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion()
    let fov = 65
    const look = () => quat.setFromEuler(new THREE.Euler(cam.pitch + this.recoil, cam.yaw, 0, 'YXZ'))
    this.focus.set(feet.x, feet.y, feet.z)

    if (!self.alive) {
      // Pull back from the body, on the far side from whoever did it, and watch them.
      const at = killer?.pos
      const yaw = at ? Math.atan2(feet.x - at.x, feet.z - at.z) : cam.yaw
      const pivot = { x: feet.x, y: feet.y + 1.6, z: feet.z }
      const want = new THREE.Vector3(feet.x + Math.sin(yaw) * 6, feet.y + 4, feet.z + Math.cos(yaw) * 6)
      pos.copy(want).lerp(new THREE.Vector3(pivot.x, pivot.y, pivot.z), 1 - this.clear(pivot, want))
      const target = at ? new THREE.Vector3(at.x, at.y + 1, at.z) : new THREE.Vector3(feet.x, feet.y + 0.4, feet.z)
      quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, target, UP))
      fov = 58
    } else if (cam.mode === 'top') {
      const at = car ? car.pos : feet
      pos.set(at.x, at.y + (car ? 38 : 27), at.z + (car ? 14 : 10))
      quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, new THREE.Vector3(at.x, at.y + 1, at.z), UP))
      fov = 42
      this.focus.set(at.x, at.y, at.z)
    } else if (car) {
      const fwd = direction(cam.yaw, cam.pitch * 0.7 - 0.12)
      const pivot = { x: car.pos.x, y: car.pos.y + 2.3, z: car.pos.z }
      const back = cam.mode === 'first' ? 6 : 8.5
      const want = new THREE.Vector3(pivot.x - fwd.x * back, pivot.y - fwd.y * back + 0.6, pivot.z - fwd.z * back)
      pos.copy(want).lerp(new THREE.Vector3(pivot.x, pivot.y, pivot.z), 1 - this.clear(pivot, want))
      look()
      fov = 70
      this.focus.set(car.pos.x, car.pos.y, car.pos.z)
    } else if (cam.mode === 'first') {
      pos.set(feet.x, feet.y + (self.sliding ? 1.0 : 1.6), feet.z)
      look()
      fov = cam.aiming ? (scoped ? 24 : 52) : 74
    } else {
      this.dist += ((cam.aiming ? 1.9 : 3.7) - this.dist) * ease
      this.side += ((cam.aiming ? 0.65 : 0.9) - this.side) * ease
      const fwd = direction(cam.yaw, cam.pitch)
      const head = { x: feet.x, y: feet.y + (self.sliding ? 1.3 : 1.9), z: feet.z }
      const shoulder = new THREE.Vector3(head.x + Math.cos(cam.yaw) * this.side, head.y, head.z - Math.sin(cam.yaw) * this.side)
      const k = this.clear(head, shoulder)
      const pivot = new THREE.Vector3(head.x, head.y, head.z).lerp(shoulder, k)
      const want = pivot.clone().addScaledVector(new THREE.Vector3(fwd.x, fwd.y, fwd.z), -this.dist)
      pos.copy(pivot).lerp(want, this.clear(pivot, want))
      look()
      fov = cam.aiming ? (scoped ? 30 : 50) : self.sliding ? 72 : 65
    }

    this.fov += (fov - this.fov) * ease
    c.position.copy(pos)
    c.quaternion.copy(quat)
    let f = this.fov
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / (this.key === 'dead' ? 0.8 : 0.35))
      const t = this.blend * this.blend * (3 - 2 * this.blend)
      c.position.lerpVectors(this.fromPos, pos, t)
      c.quaternion.slerpQuaternions(this.fromQuat, quat, t)
      f = this.fromFov + (this.fov - this.fromFov) * t
    }
    if (this.shake > 0.002) {
      c.rotateZ((Math.random() - 0.5) * this.shake * 0.06)
      c.rotateX((Math.random() - 0.5) * this.shake * 0.05)
    }
    // Keep a sensible vertical view on tall screens.
    if (c.aspect < 1) f = Math.min(95, f / Math.sqrt(c.aspect))
    c.fov = f
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  }
}
