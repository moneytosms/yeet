// Third-person, first-person, top-down and driving views, with a short blend between them.
import * as THREE from 'three'
import { rayWorld, direction } from '../input/logic.ts'
import { PLAYER, WEAPONS } from '../../shared/constants.ts'
import type { MapDef, Player, Snapshot, Vec3 } from '../../shared/types.ts'
import type { CameraState } from './api.ts'
import { Near } from './near.ts'

const UP = new THREE.Vector3(0, 1, 0), FORWARD = new THREE.Vector3(0, 0, 1)
/** Half the plain field of view, which sights narrow. */
const BASE = (65 * Math.PI) / 360

/** The warehouse model hangs a sign beam over each open end that nobody can touch, so it has no
 * collision box. The camera still has to treat it as solid. */
function withHeaders(map: MapDef): MapDef {
  const headers = map.props.filter((p) => p.model === 'warehouse').flatMap((p) => [-7.8, 7.8].map((end) => {
    const turned = p.rot % 2 === 1
    const x = p.pos.x + (turned ? end : 0), z = p.pos.z + (turned ? 0 : end)
    const hx = turned ? 0.3 : 6, hz = turned ? 6 : 0.3
    return { min: { x: x - hx, y: p.pos.y + 4.3, z: z - hz }, max: { x: x + hx, y: p.pos.y + 6.5, z: z + hz } }
  }))
  return { ...map, boxes: [...map.boxes, ...headers] }
}

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.15, 700)
  /** What shadows and detail follow. */
  readonly focus = new THREE.Vector3()
  recoil = 0
  shake = 0
  /** Turns off shake, kick and the widening of the view at speed. */
  reduceMotion = false
  private landed = { depth: 0, time: 0 }
  private falling = 0
  private key = ''
  private blend = 1
  /** Raising a sight must feel instant. */
  private swift = false
  private fromPos = new THREE.Vector3()
  private fromQuat = new THREE.Quaternion()
  private fromFov = 65
  private dist = 3.8
  private side = 0.65
  private fov = 65

  /** Looking through a sight: no body, no gun, a narrow view. */
  scoped = false
  /** Third person with a wall right behind: the camera is inside your own body. */
  tight = false
  /** How solid your own body is drawn: it fades as the camera is pushed into it. */
  shown = 1
  /** How much nearer things look than through the plain lens. */
  zoom = 1
  private time = 0

  /** Only what is near the player can be in the camera's way. */
  private near!: Near
  private map!: MapDef
  setMap(map: MapDef) {
    this.near = new Near(withHeaders(map), 24)
    this.map = this.near.map
    this.key = ''
    this.landed.depth = this.falling = 0
  }

  /** How much of the line from one point to another is open. */
  private sees(from: Vec3, to: Vec3): boolean {
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
    const len = Math.hypot(d.x, d.y, d.z) || 1
    return rayWorld(from, { x: d.x / len, y: d.y / len, z: d.z / len }, this.map, len) > len - 0.7
  }

  /** How far the camera can go from pivot towards want before something is in the way. */
  private clear(pivot: Vec3, want: THREE.Vector3): number {
    const d = { x: want.x - pivot.x, y: want.y - pivot.y, z: want.z - pivot.z }
    const len = Math.hypot(d.x, d.y, d.z)
    if (len < 1e-3) return 1
    const t = rayWorld(pivot, { x: d.x / len, y: d.y / len, z: d.z / len }, this.map, len, 0.35)
    return t / len
  }

  /** The ground, or the water lying over it. */
  private surface(x: number, z: number): number {
    return Math.max(this.map.heightAt(x, z), this.map.waterY)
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
    this.zoom = 1
    this.scoped = false
    this.key = ''
  }

  /** body is where a dead player has been thrown to. */
  update(view: Snapshot, self: Player, cam: CameraState, dt: number, killer?: Player, body?: Vec3) {
    const car = self.vehicle === null ? undefined : view.vehicles.find((v) => v.id === self.vehicle)
    // A killer who has left, or is down themselves, is nobody to watch.
    const at = killer?.alive ? killer.pos : undefined
    const feet = !self.alive && body ? body : self.pos
    this.map = this.near.follow(feet.x, feet.z)
    this.time += dt
    const sight = WEAPONS[self.weapon].zoom
    this.scoped = self.alive && !car && cam.mode !== 'top' && cam.aiming && sight !== undefined
    const key = this.scoped ? 'scope' : self.alive ? cam.mode + (car ? 'car' : '') : at ? 'dead' : 'dead alone'
    const c = this.camera
    if (key !== this.key) {
      this.swift = this.key === 'scope' || key === 'scope'
      if (this.key) { this.fromPos.copy(c.position); this.fromQuat.copy(c.quaternion); this.fromFov = c.fov; this.blend = 0 }
      this.key = key
    }
    const ease = 1 - Math.exp(-14 * dt)
    this.recoil *= Math.exp(-11 * dt)
    this.shake *= Math.exp(-6 * dt)
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), wasTight = this.tight
    this.tight = false
    this.shown = 1
    let fov = 65
    const look = () => quat.setFromEuler(new THREE.Euler(cam.pitch + (this.reduceMotion ? 0 : this.recoil), cam.yaw, 0, 'YXZ'))
    this.focus.set(feet.x, feet.y, feet.z)
    /** The camera must be able to see this point: walls pull it in towards it. */
    let anchor: Vec3 | null = null

    if (!self.alive) {
      // Pull back from the body, on the far side from whoever did it, and watch them.
      const behind = at ? Math.atan2(feet.x - at.x, feet.z - at.z) : cam.yaw
      // A body under water is watched from above the surface.
      const floor = Math.max(feet.y, this.map.waterY)
      const pivot = { x: feet.x, y: floor + 1.6, z: feet.z }
      // Straight behind if that works, otherwise swing round, and climb, until there is room
      // and the killer is in sight.
      let best = -1
      search: for (const height of [4, 7]) for (const turn of [0, 0.6, -0.6, 1.3, -1.3, 2.2, -2.2, Math.PI]) {
        const want = new THREE.Vector3(feet.x + Math.sin(behind + turn) * 6, floor + height, feet.z + Math.cos(behind + turn) * 6)
        const room = this.clear(pivot, want)
        want.lerp(new THREE.Vector3(pivot.x, pivot.y, pivot.z), 1 - room)
        const seen = !at || this.sees(want, { x: at.x, y: at.y + 1.2, z: at.z })
        const score = room + (seen ? 1 : 0)
        if (score <= best) continue
        best = score
        pos.copy(want)
        if (score > 1.9) break search
      }
      anchor = pivot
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
      // Under a roof the camera comes in low and close.
      const roofed = rayWorld(pivot, { x: 0, y: 1, z: 0 }, this.map, 5) < 5
      const back = roofed ? 5.5 : cam.mode === 'first' ? 6 : 8.5
      const want = new THREE.Vector3(pivot.x - fwd.x * back, roofed ? pivot.y + 0.4 : pivot.y - fwd.y * back + 0.6, pivot.z - fwd.z * back)
      pos.copy(want).lerp(new THREE.Vector3(pivot.x, pivot.y, pivot.z), 1 - this.clear(pivot, want))
      anchor = pivot
      look()
      fov = 70
      this.focus.set(car.pos.x, car.pos.y, car.pos.z)
    } else if (cam.mode === 'first' || this.scoped) {
      pos.set(feet.x, feet.y + (self.sliding ? 1.0 : 1.6), feet.z)
      look()
      fov = cam.aiming ? 52 : 74
      if (this.scoped) {
        fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(BASE) / sight!))
        if (!this.reduceMotion) {
          // Breathing: the picture drifts and tilts, but its middle stays where shots go.
          const t = this.time, side = Math.sin(t * 0.9) * 0.014 + Math.sin(t * 2.3) * 0.004
          pos.x += Math.cos(cam.yaw) * side
          pos.z -= Math.sin(cam.yaw) * side
          pos.y += Math.sin(t * 1.3) * 0.012
          quat.multiply(new THREE.Quaternion().setFromAxisAngle(FORWARD, Math.sin(t * 0.7) * 0.011))
        }
      }
    } else {
      this.dist += ((cam.aiming ? 2.1 : 4.4) - this.dist) * ease
      this.side += ((cam.aiming ? 0.65 : 0.9) - this.side) * ease
      const fwd = direction(cam.yaw, cam.pitch)
      const head = { x: feet.x, y: Math.max(feet.y + (self.sliding ? 1.3 : 1.9), this.map.waterY + 0.8), z: feet.z }
      const shoulder = new THREE.Vector3(head.x + Math.cos(cam.yaw) * this.side, head.y, head.z - Math.sin(cam.yaw) * this.side)
      const k = this.clear(head, shoulder)
      const pivot = new THREE.Vector3(head.x, head.y, head.z).lerp(shoulder, k)
      const want = pivot.clone().addScaledVector(new THREE.Vector3(fwd.x, fwd.y, fwd.z), -this.dist)
      const room = this.clear(pivot, want)
      pos.copy(pivot).lerp(want, room)
      // With a wall behind, look over the shoulder from higher up instead of into the rucksack.
      const over = pos.clone()
      over.y += 0.7 * (1 - room)
      pos.lerp(over, this.clear(pos, over))
      this.shown = THREE.MathUtils.smoothstep(pos.distanceTo(new THREE.Vector3(head.x, head.y, head.z)), 1, 2.6) * 0.75 + 0.25
      this.tight = pos.distanceTo(new THREE.Vector3(head.x, head.y, head.z)) < (wasTight ? 1.15 : 0.95)
      anchor = head
      look()
      fov = cam.aiming ? 50 : self.sliding && !this.reduceMotion ? 72 : 65
    }

    const onFoot = self.alive && !car && cam.mode !== 'top'
    const sprinting = onFoot && !self.sliding && !cam.aiming && Math.hypot(self.vel.x, self.vel.z) > PLAYER.walk + 0.6
    if (sprinting && !this.reduceMotion) fov += 6
    else if (onFoot && !this.reduceMotion && !cam.aiming && (self.hook || self.zip !== null)) fov += 10
    // The view dips on landing, deeper after a longer fall.
    if (!onFoot || self.hook || self.zip !== null) this.landed.depth = this.falling = 0
    else if (!self.grounded) this.falling = Math.min(this.falling, self.vel.y)
    else {
      if (this.falling < -3) this.landed = { depth: Math.min(0.28, -this.falling * 0.025), time: 0 }
      this.falling = 0
    }
    this.landed.time += dt

    this.fov += (fov - this.fov) * (this.swift ? 1 - Math.exp(-40 * dt) : ease)
    c.position.copy(pos)
    c.quaternion.copy(quat)
    let f = this.fov
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / (this.swift ? 0.1 : this.key === 'dead' ? 0.8 : 0.35))
      const t = this.blend * this.blend * (3 - 2 * this.blend)
      c.position.lerpVectors(this.fromPos, pos, t)
      c.quaternion.slerpQuaternions(this.fromQuat, quat, t)
      f = this.fromFov + (this.fov - this.fromFov) * t
    }
    // Also while blending between views, which would otherwise cut through walls.
    if (anchor) {
      const room = this.clear(anchor, c.position)
      if (room < 1) c.position.lerp(new THREE.Vector3(anchor.x, anchor.y, anchor.z), 1 - room)
    }
    const t = this.landed.time / 0.09
    c.position.y -= this.landed.depth * t * Math.exp(1 - t)
    // Never under the ground or the sea.
    c.position.y = Math.max(c.position.y, this.surface(c.position.x, c.position.z) + 0.3)
    if (this.shake > 0.002 && !this.reduceMotion) {
      c.rotateZ((Math.random() - 0.5) * this.shake * 0.06)
      c.rotateX((Math.random() - 0.5) * this.shake * 0.05)
    }
    // Keep a sensible vertical view on tall screens.
    if (c.aspect < 1) f = Math.min(95, f / Math.sqrt(c.aspect))
    c.fov = f
    this.zoom = Math.max(1, Math.tan(BASE) / Math.tan((f * Math.PI) / 360))
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  }
}
