// Third-person, first-person, top-down and driving views, with a short blend between them.
import * as THREE from 'three'
import { rayWorld, direction } from '../input/logic.ts'
import { PLAYER, SCOPE, WEAPONS } from '../../shared/constants.ts'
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

/** Side lines the camera feels ahead with: turn, lift, and how much of what they find is ignored. */
const FEELERS = [[0.22, 0, 0.25], [-0.22, 0, 0.25], [0.5, 0, 0.6], [-0.5, 0, 0.6], [0, 0.25, 0.45]] as const

/** Metres behind you with a roof overhead. */
const ROOM = 3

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
  /** How far out the camera is now, along its shoulder and behind it. */
  private out = { side: 0.65, back: 3.8, wait: 0, yaw: 0, head: 1.9, way: 1, lift: 0 }
  /** Where the feet were drawn last, and how much of a stair is still to be climbed by the view. */
  private stair = { y: 0, left: 0 }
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
  /** Seconds the gun has been coming up. */
  private raised = 0

  /** Only what is near the player can be in the camera's way. */
  private near!: Near
  private map!: MapDef
  setMap(map: MapDef) {
    this.near = new Near(withHeaders(map), 24)
    this.map = this.near.map
    this.key = ''
    this.landed.depth = this.falling = 0
  }

  /** What stands on the map has changed. */
  setSolids(map: MapDef) { this.near.set(withHeaders(map)) }

  /** How much of the line from one point to another is open. */
  private sees(from: Vec3, to: Vec3): boolean {
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
    const len = Math.hypot(d.x, d.y, d.z) || 1
    return rayWorld(from, { x: d.x / len, y: d.y / len, z: d.z / len }, this.map, len) > len - 0.7
  }

  /** How far the camera can go from pivot towards want before something is in the way. */
  private clear(pivot: Vec3, want: THREE.Vector3, pad = 0.35): number {
    const d = { x: want.x - pivot.x, y: want.y - pivot.y, z: want.z - pivot.z }
    const len = Math.hypot(d.x, d.y, d.z)
    if (len < 1e-3) return 1
    const t = rayWorld(pivot, { x: d.x / len, y: d.y / len, z: d.z / len }, this.map, len, pad)
    return t / len
  }

  /** The same for a direction in metres. Slim things like posts are left out when `slim` is false. */
  private open(from: Vec3, d: Vec3, max: number, slim = true): number {
    const map = slim ? this.map : this.bulky, far = rayWorld(from, d, map, max, 0.3)
    // Squeezed against something already: it may still be passed with less to spare.
    return far > 0.05 ? far : rayWorld(from, d, map, max, 0.12)
  }

  /** The solids near by without posts, trunks and railings, which the view may slide past. */
  private get bulky(): MapDef {
    if (this.bulk?.of !== this.map) this.bulk = { of: this.map, map: { ...this.map, boxes: this.map.boxes.filter((b) => Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > 1.1) } }
    return this.bulk.map
  }
  private bulk: { of: MapDef; map: MapDef } | null = null

  /** Eases a distance: in quickly, out slowly and only once the way has been clear for a moment. */
  private ease(now: number, want: number, dt: number): number {
    if (want < now) return now + (want - now) * (1 - Math.exp(-15 * dt))
    return this.out.wait > 0 ? now : now + (want - now) * (1 - Math.exp(-4 * dt))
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
    const feet = { ...(!self.alive && body ? body : self.pos) }
    // Stairs and kerbs lift the feet in one go. The view follows a little later.
    const jump = feet.y - this.stair.y
    this.stair.y = feet.y
    if (self.alive && self.grounded && self.vehicle === null && Math.abs(jump) > 0.08 && Math.abs(jump) < 0.8) this.stair.left = Math.max(-0.9, Math.min(0.9, this.stair.left - jump))
    this.stair.left *= Math.exp(-11 * dt)
    if (self.alive && self.vehicle === null) feet.y += this.stair.left
    this.map = this.near.follow(feet.x, feet.z)
    this.time += dt
    const sight = cam.zoom ?? WEAPONS[self.weapon].zoom ?? 1.3
    // In first person the scope is brought up to the eye first.
    this.raised = cam.aiming && !self.reloading ? this.raised + dt : 0
    this.scoped = self.alive && !car && cam.mode !== 'top' && cam.aiming && !self.reloading && sight >= SCOPE && (cam.mode !== 'first' || this.raised > 0.15)
    cam.scoped = this.scoped
    const through = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(BASE) / sight))
    const key = this.scoped ? 'scope' : self.alive ? cam.mode + (car ? 'car' : '') : at ? 'dead' : 'dead alone'
    const c = this.camera
    const fresh = key !== this.key || dt > 0.25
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
      fov = cam.aiming ? Math.max(45, through) : 74
      if (this.scoped) {
        fov = through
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
      // Rooms get a closer view, which has less to give up at every door and corner.
      const indoors = rayWorld({ x: feet.x, y: feet.y + 1.2, z: feet.z }, UP, this.map, 6) < 6
      this.dist += ((cam.aiming ? 2.1 : indoors ? ROOM : 4.4) - this.dist) * (1 - Math.exp(-(cam.aiming ? 14 : 5) * dt))
      this.side += ((cam.aiming ? 0.65 : 0.9) - this.side) * ease
      const fwd = direction(cam.yaw, cam.pitch)
      // Lower under a low ceiling, so that the view does not start inside it.
      const tall = self.sliding ? 1.3 : 1.9, low = { x: feet.x, y: self.pos.y + 1.1, z: feet.z }
      const under = (at: Vec3) => { const up = rayWorld(at, UP, this.map, 1.3, 0.3); return 1.1 + Math.max(0.2, up > 0.05 ? up - 0.02 : rayWorld(at, UP, this.map, 1.3) - 0.35) }
      // The head of a door has to be felt before it is reached: inside it the view would have nowhere to go.
      const ahead = this.clear(low, new THREE.Vector3(low.x + self.vel.x * 0.15, low.y, low.z + self.vel.z * 0.15)) * 0.15
      const now = under(low), height = Math.min(tall, now, under({ x: low.x + self.vel.x * ahead, y: low.y, z: low.z + self.vel.z * ahead }))
      this.out.head = fresh ? height : Math.min(now, this.out.head + (height - this.out.head) * (1 - Math.exp(-(height < this.out.head ? 30 : 8) * dt)))
      const head = { x: feet.x, y: Math.max(feet.y + this.out.head, this.map.waterY + 0.8), z: feet.z }
      const shoulder = new THREE.Vector3(head.x + Math.cos(cam.yaw) * this.side, head.y, head.z - Math.sin(cam.yaw) * this.side)
      const out = this.out
      if (fresh) { out.side = this.side * this.clear(head, shoulder); out.back = this.dist }
      // What the line itself hits is a hard stop. Lines fanned out beside it see corners coming, so
      // that the view is already closing in when it gets there.
      const way = cam.shoulder ?? 1
      if (way !== out.way) { out.way = way; out.side = -out.side }
      const right = { x: Math.cos(cam.yaw) * way, y: 0, z: -Math.sin(cam.yaw) * way }, reach = Math.abs(this.side)
      const beside = this.open(head, right, reach + 0.6)
      out.side = Math.min(this.ease(out.side, Math.min(reach, Math.max(0, beside - 0.15)), dt), beside)
      const pivot = new THREE.Vector3(head.x + right.x * out.side, head.y, head.z + right.z * out.side)
      const line = (turn: number, lift = 0) => { const f = direction(cam.yaw + turn, cam.pitch - lift); return { x: -f.x, y: -f.y, z: -f.z } }
      // Only the last hand's width is a hard stop. The rest is closed in on, so a door post passing by is no jolt.
      const stop = rayWorld(pivot, line(0), this.bulky, this.dist, 0.16)
      let soft = Math.min(stop, this.open(pivot, line(0), this.dist))
      for (const [turn, lift, trust] of FEELERS) {
        const d = this.open(pivot, line(turn, lift), this.dist, false)
        soft = Math.min(soft, d + (this.dist - d) * trust)
      }
      // And where the view will be in a moment, at this speed and turning like this.
      const turning = dt > 0 ? Math.max(-4, Math.min(4, Math.atan2(Math.sin(cam.yaw - out.yaw), Math.cos(cam.yaw - out.yaw)) / dt)) : 0
      out.yaw = cam.yaw
      if (!fresh) for (const t of [0.12, 0.26]) {
        const go = { x: self.vel.x * t, y: self.vel.y * t, z: self.vel.z * t }, far = Math.hypot(go.x, go.y, go.z)
        const k = far < 0.05 ? 0 : Math.max(0, this.open(pivot, { x: go.x / far, y: go.y / far, z: go.z / far }, far + 0.2) - 0.2) / far
        const next = { x: pivot.x + go.x * k, y: pivot.y + go.y * k, z: pivot.z + go.z * k }
        const d = this.open(next, line(turning * t), this.dist, false)
        soft = Math.min(soft, d + (this.dist - d) * t)
      }
      out.wait = soft < out.back + 0.05 ? 0.2 : Math.max(0, out.wait - dt)
      out.back = Math.min(this.ease(out.back, soft, dt), stop)
      if (fresh) out.back = soft
      pos.copy(pivot).addScaledVector(new THREE.Vector3(fwd.x, fwd.y, fwd.z), -out.back)
      const room = out.back / this.dist
      // With a wall behind, look over the shoulder from higher up instead of into the rucksack.
      const over = pos.clone()
      over.y += 0.7 * (1 - room)
      const lift = (over.y - pos.y) * this.clear(pos, over)
      out.lift = fresh ? lift : Math.min(out.lift + (lift - out.lift) * (1 - Math.exp(-(lift < out.lift ? 20 : 6) * dt)), lift + 0.25)
      pos.y += Math.min(out.lift, (over.y - pos.y) * this.clear(pos, over, 0.16))
      this.shown = THREE.MathUtils.smoothstep(pos.distanceTo(new THREE.Vector3(head.x, head.y, head.z)), 1, 2.6) * 0.75 + 0.25
      this.tight = pos.distanceTo(new THREE.Vector3(head.x, head.y, head.z)) < (wasTight ? 1.15 : 0.95)
      anchor = head
      look()
      fov = cam.aiming ? Math.max(43, through) : self.sliding && !this.reduceMotion ? 72 : 65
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
    if (anchor && this.blend < 1) {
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
