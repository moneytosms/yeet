// First-person, third-person, top-down and driving views, with a short blend between them.
import * as THREE from 'three'
import { direction } from '../input/logic.ts'
import { PLAYER, SCOPE, WEAPONS } from '../../shared/constants.ts'
import type { Box, MapDef, Player, Snapshot, Vec3 } from '../../shared/types.ts'
import type { CameraState } from './api.ts'
import { landAround, lightBoxes, Near, sweep } from './near.ts'

const UP = new THREE.Vector3(0, 1, 0), FORWARD = new THREE.Vector3(0, 0, 1)
/** Half the plain field of view, which sights narrow. */
const BASE = (65 * Math.PI) / 360
/** How close to the eye things are still drawn. The corners of the picture reach under 0.2 m, less than a head keeps from any ceiling. */
const NEAR = 0.07
/** Room the camera must keep on every side when it is not in your head, and the room it likes: that is given up smoothly. */
const CUT = 1.1, BALL = 0.16, WIDE = 0.35
/** Metres behind you in the open, under a roof and while aiming. */
const OPEN = 3.4, ROOM = 2.1, AIM = 2, SHOULDER = 0.62
/** Places to watch a fall from: turned off the line from the killer, and height. */
const PERCHES = [3, 5.5].flatMap((up) => [0, 0.6, -0.6, 1.3, -1.3, 2.2, -2.2, Math.PI].map((turn) => ({ turn, up })))

/**
 * Follows a point without its knocks. A sudden change of speed (a landing, a stair, a wall) is taken up by a spring that
 * swings back to nothing, and steady movement is followed without any lag.
 */
class Glide {
  readonly off = new THREE.Vector3()
  private speed = new THREE.Vector3()
  private at = new THREE.Vector3()
  private vel = new THREE.Vector3()
  private fresh = true
  reset() { this.fresh = true }
  /** `flat` and `up` are how stiff the spring is. With feet on the `ground` a sudden rise is a stair, which is climbed evenly. */
  follow({ x, y, z }: Vec3, dt: number, flat: number, up: number, ground = false): Vec3 {
    const far = Math.hypot(x - this.at.x, y - this.at.y, z - this.at.z)
    if (this.fresh || far > 2.5 || dt > 0.25) {
      this.fresh = false
      this.off.set(0, 0, 0); this.speed.set(0, 0, 0); this.vel.set(0, 0, 0)
    } else if (dt > 0) {
      const now = { x: (x - this.at.x) / dt, y: (y - this.at.y) / dt, z: (z - this.at.z) / dt }, steady = Math.max(0, this.vel.y)
      if (ground && now.y > steady + 6) { this.off.y -= (now.y - steady) * dt; now.y = steady }
      for (const k of ['x', 'y', 'z'] as const) {
        const w = k === 'y' ? up : flat, e = Math.exp(-w * dt), v = this.speed[k] - (now[k] - this.vel[k]), pull = (v + w * this.off[k]) * dt
        this.off[k] = (this.off[k] + pull) * e
        this.speed[k] = (v - w * pull) * e
        this.vel[k] = now[k]
      }
    }
    this.at.set(x, y, z)
    return { x: x + this.off.x, y: y + this.off.y, z: z + this.off.z }
  }
}

/** A length that gives way at once and comes back slowly, once there has been room for a moment. */
class Arm {
  now = 0
  private wait = 0
  set(to: number) { this.now = to; this.wait = 0 }
  /** `hard` is as far as there is room at all, `soft` as far as there is plenty. */
  reach(want: number, soft: number, hard: number, dt: number): number {
    const to = Math.min(want, soft)
    if (to < this.now - 0.02) { this.now += (to - this.now) * (1 - Math.exp(-11 * dt)); if (soft < want) this.wait = 0.45 }
    else if ((this.wait -= dt) <= 0) this.now += (to - this.now) * (1 - Math.exp(-3.5 * dt))
    if (hard < this.now) { this.now = hard; this.wait = 0.45 }
    return this.now
  }
}

/** Hardest push on the camera, m/s², and its top speed, m/s, on the way in when a wall comes between. */
const PUSH = 330, PACE = 11
/** The same length with some weight: it sets off and stops softly, however suddenly the room is gone. */
class Boom {
  now = 0
  private speed = 0
  private wait = 0
  set(to: number) { this.now = to; this.speed = this.wait = 0 }
  /** No further than this, and not back out for a moment. */
  stop(at: number) { if (at < this.now) { this.now = at; this.speed = Math.min(0, this.speed); this.wait = 0.45 } }
  reach(to: number, dt: number): number {
    const inward = to < this.now - 0.02
    if (inward) this.wait = 0.45
    else if (to > this.now + 0.02 && (this.wait -= dt) > 0) to = this.now
    // As fast as it can still stop in time.
    const gap = to - this.now, top = inward ? PACE : 5, want = Math.sign(gap) * Math.min(top, Math.abs(gap) * (inward ? 14 : 3.5))
    this.speed += THREE.MathUtils.clamp(want - this.speed, -PUSH * dt, PUSH * dt)
    return (this.now = Math.max(0, this.now + this.speed * dt))
  }
}

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(65, 16 / 9, NEAR, 700)
  /** What shadows and detail follow. */
  readonly focus = new THREE.Vector3()
  recoil = 0
  shake = 0
  /** Turns off shake, kick, dips, leaning and the widening of the view at speed. */
  reduceMotion = false
  private key = ''
  private blend = 1
  /** Raising a sight must feel instant. */
  private swift = false
  private fromPos = new THREE.Vector3()
  private fromQuat = new THREE.Quaternion()
  private fromFov = 65
  private fov = 65
  private wide = 0
  private roll = 0
  private body = new Glide()
  /** Height of the eyes, and how fast it changes: standing up and going down for a slide take a moment. */
  private tall: number = PLAYER.eye
  private rise = 0
  /** Behind you, and out to the side. */
  private back = new Arm()
  private boom = new Boom()
  private side = new Boom()
  /** A wall has come between, and the camera is on its way in through it. */
  private passing = false
  private last = new THREE.Vector3()
  /** While a wall is between: how much is cut out of it round the line to your head, in metres, to be drawn without it. */
  cut = 0
  private up = new Arm()
  private way = 1
  private dist = OPEN
  /** Seconds until the camera believes it is outside again. */
  private roofed = 0
  private fell = new THREE.Vector3()
  private perch = { turn: 0, up: 3 }

  /** Looking through a sight: no body, no gun, a narrow view. */
  scoped = false
  /** How solid your own body is drawn: it fades as the camera is pushed into it. */
  shown = 1
  /** Things between the camera and this point are drawn as glass. */
  readonly subject = new THREE.Vector3()
  /** How much nearer things look than through the plain lens. */
  zoom = 1
  private time = 0
  /** Seconds the gun has been coming up. */
  private raised = 0

  /** Only what is near the player, and big enough, can be in the camera's way. */
  private near!: Near
  private map!: MapDef
  /** The same with everything small as well, for the eye in your head. */
  private all!: Near
  private light = new Set<Box>()
  setMap(map: MapDef) {
    this.light = lightBoxes(map)
    this.near = new Near(this.bulky(map), 24)
    this.map = this.near.map
    this.all = new Near(map, 8)
    this.key = ''
    this.body.reset()
  }

  /** What stands on the map has changed. */
  setSolids(map: MapDef) { this.near.set(this.bulky(map)); this.all.set(map) }
  private bulky(map: MapDef): MapDef { return { ...map, boxes: map.boxes.filter((b) => !this.light.has(b)) } }

  /** Moves from a safe point towards another, as far as there is room. */
  private go(from: Vec3, to: Vec3, radius = BALL, map = this.map): THREE.Vector3 {
    return new THREE.Vector3(from.x, from.y, from.z).lerp(new THREE.Vector3(to.x, to.y, to.z), sweep(map, from, to, radius))
  }
  private roofOver(x: number, y: number, z: number) { return sweep(this.map, { x, y, z }, { x, y: y + 5, z }, 0.05) < 1 }

  /** High above the island, slowly circling. */
  overview(angle: number) {
    const c = this.camera, r = this.map.radius
    c.fov = c.aspect < 1.5 ? Math.min(80, 40 * 1.5 / c.aspect) : 40
    c.position.set(Math.sin(angle) * r * 1.75, r * 1.05, Math.cos(angle) * r * 1.75)
    c.lookAt(0, -r * 0.14, 0)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    this.focus.set(0, 0, 0)
    this.subject.copy(c.position)
    this.zoom = 1
    this.scoped = false
    this.key = ''
  }

  /** body is where a dead player has been thrown to. */
  update(view: Snapshot, self: Player, cam: CameraState, dt: number, killer?: Player, body?: Vec3) {
    const car = self.vehicle === null ? undefined : view.vehicles.find((v) => v.id === self.vehicle)
    // A killer who has left, or is down themselves, is nobody to watch.
    const at = killer?.alive ? killer.pos : undefined
    this.time += dt
    const sight = cam.zoom ?? WEAPONS[self.weapon].zoom ?? 1.3
    // In first person the scope is brought up to the eye first.
    this.raised = cam.aiming && !self.reloading ? this.raised + dt : 0
    this.scoped = self.alive && !car && cam.mode !== 'top' && cam.aiming && !self.reloading && sight >= SCOPE && (cam.mode !== 'first' || this.raised > 0.15)
    cam.scoped = this.scoped
    const through = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(BASE) / sight))
    const key = this.scoped ? 'scope' : self.alive ? cam.mode + (car ? 'car' : '') : 'dead'
    const c = this.camera, fresh = key !== this.key, calm = this.reduceMotion
    if (fresh) {
      this.swift = this.key === 'scope' || key === 'scope'
      this.start(key !== 'dead' && this.key === 'dead' ? 1 : 0)
      // Sights share the body's movement; anything else starts anew.
      if (!this.swift) this.body.reset()
      this.key = key
    }
    const ease = 1 - Math.exp(-14 * dt)
    this.recoil *= Math.exp(-11 * dt)
    this.shake *= Math.exp(-6 * dt)
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion()
    this.shown = 1
    this.cut = 0
    let fov = 65, lean = 0
    const look = () => quat.setFromEuler(new THREE.Euler(cam.pitch + (calm ? 0 : this.recoil), cam.yaw, 0, 'YXZ'))
    /** A point the camera has a clear line to, whatever it is doing. */
    let anchor: Vec3

    if (!self.alive) {
      // Whoever is thrown far is watched from where it began.
      if (fresh) this.fell.set(self.pos.x, self.pos.y, self.pos.z)
      const feet = new THREE.Vector3().subVectors((body ?? self.pos) as THREE.Vector3, this.fell).clampLength(0, 4).add(this.fell)
      this.map = this.near.follow(feet.x, feet.z)
      this.focus.set(feet.x, feet.y, feet.z)
      // A body under water is watched from above the surface.
      const low = Math.max(feet.y, this.map.waterY, this.map.heightAt(feet.x, feet.z)) + 0.5
      const mid = this.body.follow({ x: feet.x, y: low, z: feet.z }, dt, 7, 7), foot = { x: feet.x, y: low, z: feet.z }
      const pivot = this.go(this.go(foot, mid), { x: mid.x, y: mid.y + 0.9, z: mid.z })
      const seat = ({ turn, up }: typeof this.perch) => ({ x: pivot.x + Math.sin(turn) * 5, y: pivot.y + up, z: pivot.z + Math.cos(turn) * 5 })
      if (fresh) {
        // On the far side from whoever did it, or the next best place with room and a view of them. Then it stays there.
        const behind = at ? Math.atan2(feet.x - at.x, feet.z - at.z) : cam.yaw
        let best = -1
        for (const { turn, up } of PERCHES) {
          const try_ = { turn: behind + turn, up }, room = sweep(this.map, pivot, seat(try_), BALL), eye = pivot.clone().lerp(seat(try_) as THREE.Vector3, room)
          const score = Math.min(room, 0.8) + (!at || sweep(this.map, eye, { x: at.x, y: at.y + 1.4, z: at.z }, 0.02) > 0.97 ? 0.6 : 0)
          if (score > best + 0.01) { best = score; this.perch = try_ }
        }
        this.back.set(sweep(this.map, pivot, seat(this.perch), BALL))
      }
      pos.copy(pivot).lerp(seat(this.perch) as THREE.Vector3, this.back.reach(1, sweep(this.map, pivot, seat(this.perch), WIDE), sweep(this.map, pivot, seat(this.perch), BALL), dt))
      anchor = pivot
      if (body) this.shown = this.fade(pos, body)
      const target = at ? new THREE.Vector3(at.x, at.y + 1, at.z) : new THREE.Vector3(pivot.x, pivot.y - 0.8, pivot.z)
      quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, target, UP))
      fov = 58
    } else if (cam.mode === 'top') {
      const at = car ? car.pos : self.pos, mid = this.body.follow(at, dt, 25, 12)
      this.map = this.near.follow(at.x, at.z)
      pos.set(mid.x, mid.y + (car ? 38 : 27), mid.z + (car ? 14 : 10))
      quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, new THREE.Vector3(mid.x, mid.y + 1, mid.z), UP))
      fov = 42
      this.focus.set(at.x, at.y, at.z)
      anchor = pos
    } else if (car) {
      this.map = this.near.follow(car.pos.x, car.pos.z)
      this.focus.set(car.pos.x, car.pos.y, car.pos.z)
      const fwd = direction(cam.yaw, cam.pitch * 0.7 - 0.12), seat = { x: car.pos.x, y: car.pos.y + 1.2, z: car.pos.z }
      const mid = this.body.follow(seat, dt, 25, 14), pivot = this.go(this.go(seat, mid), { x: mid.x, y: mid.y + 1.1, z: mid.z })
      // Under a roof the camera comes in low and close.
      this.roofed = this.roofOver(pivot.x, pivot.y, pivot.z) ? 0.6 : this.roofed - dt
      const want = this.roofed > 0 ? 5 : 7.8
      this.dist = fresh ? want : this.dist + (want - this.dist) * (1 - Math.exp(-3 * dt))
      const rear = (o: Vec3) => ({ x: o.x - fwd.x * 7.8, y: o.y - fwd.y * 7.8 + 0.4, z: o.z - fwd.z * 7.8 }), behind = (o: Vec3, r: number) => sweep(this.map, o, rear(o), r) * 7.8
      // Where the buggy will be in a moment counts already.
      const next = this.go(pivot, { x: pivot.x + car.vel.x * 0.15, y: pivot.y, z: pivot.z + car.vel.z * 0.15 }), room = behind(pivot, 0.2), soft = Math.min(this.dist, behind(pivot, 0.7), behind(next, 0.2))
      const along = (long: number) => pos.copy(pivot).lerp(rear(pivot) as THREE.Vector3, long / 7.8)
      if (fresh) this.boom.set(Math.min(this.dist, room))
      this.boom.reach(soft, dt)
      along(this.boom.now)
      if (this.through(room < this.boom.now, pos, fresh, this.boom.now - room)) { this.boom.stop(room); along(this.boom.now) }
      if (this.passing) this.cut = CUT * 1.6
      this.last.copy(pos)
      anchor = pivot
      look()
      fov = 70 + this.widen(Math.hypot(car.vel.x, car.vel.z) - 8, dt)
    } else {
      const feet = self.pos, first = cam.mode === 'first' || this.scoped, { x: vx, z: vz } = self.vel
      this.map = this.near.follow(feet.x, feet.z)
      this.focus.set(feet.x, feet.y, feet.z)
      const all = this.all.follow(feet.x, feet.z), low = (self.sliding ? 1 : PLAYER.eye) - this.tall
      if (fresh || calm) { this.tall += low; this.rise = 0 }
      else { this.rise += (low * 256 - this.rise * 32) * Math.min(dt, 0.03); this.tall += this.rise * Math.min(dt, 0.03) }
      const eye = this.eye(feet, this.tall, all)
      const want = this.body.follow(eye, dt, first ? 17 : 13, calm ? 45 : first ? 19 : 13, self.grounded)
      const head = this.go(eye, want, 0.19, all), speed = Math.hypot(vx, vz), right = { x: Math.cos(cam.yaw), z: -Math.sin(cam.yaw) }
      const rush = cam.aiming ? 0 : Math.hypot(speed, self.hook || self.zip !== null ? self.vel.y : 0) - PLAYER.walk
      if (first) {
        pos.copy(head)
        anchor = head
        fov = this.scoped ? through : cam.aiming ? Math.max(45, through) : 74 + this.widen(rush, dt)
        if (cam.aiming) this.wide = 0
        // Into the turn a little, more on a rope, and away from a wall being run up.
        const side = (vx * right.x + vz * right.z) / PLAYER.sprint, rope = self.hook ? new THREE.Vector3(self.hook.x - eye.x, self.hook.y - eye.y, self.hook.z - eye.z).normalize() : null
        lean = cam.aiming ? 0 : rope ? (rope.x * right.x + rope.z * right.z) * -0.075 : THREE.MathUtils.clamp(side, -1.4, 1.4) * -0.019
        const wall = (self as { move?: { wall: number; wallLeft: number } }).move
        if (wall?.wallLeft && !self.grounded) lean = (wall.wall < 3 ? (wall.wall === 1 ? 1 : -1) * right.x : (wall.wall === 3 ? 1 : -1) * right.z) * 0.06
      } else {
        // One boom: up to the top of the head, out over the shoulder, and back.
        const top = this.go(head, { x: head.x, y: head.y + 0.2, z: head.z })
        // Under a roof, or about to be, the camera rests closer and stays there.
        const soon = this.go(top, { x: top.x + vx * 0.3, y: top.y, z: top.z + vz * 0.3 })
        this.roofed = this.roofOver(top.x, top.y, top.z) || this.roofOver(soon.x, soon.y, soon.z) ? 0.8 : this.roofed - dt
        const long = cam.aiming ? AIM : this.roofed > 0 ? ROOM : OPEN
        this.dist = fresh ? long : this.dist + (long - this.dist) * (1 - Math.exp(-(cam.aiming ? 12 : 3.5) * dt))
        // Looking up, the camera sinks only a little: it would end up on the ground behind your heels.
        const fwd = direction(cam.yaw, cam.pitch > 0.15 ? 0.15 + (cam.pitch - 0.15) * 0.3 : cam.pitch)
        // To the other shoulder it goes by way of the middle.
        const side = cam.shoulder ?? 1
        if (fresh || (side !== this.way && this.side.now < 0.03)) { this.way = side; this.side.set(0) }
        const way = this.way
        const beside = (o: Vec3, r: number) => sweep(this.map, o, { x: o.x + right.x * way * SHOULDER, y: o.y, z: o.z + right.z * way * SHOULDER }, r) * SHOULDER
        const seat = (o: Vec3, out: number, long: number) => new THREE.Vector3(o.x + right.x * way * out - fwd.x * long, o.y - fwd.y * long, o.z + right.z * way * out - fwd.z * long)
        const behind = (o: Vec3, out: number, r: number) => sweep(this.map, seat(o, out, 0), seat(o, out, OPEN), r) * OPEN
        // Where the body will be in a moment counts already, so a door is left with the camera on its way in.
        const next = this.go(top, { x: top.x + vx * 0.15, y: top.y, z: top.z + vz * 0.15 })
        const hard = beside(top, BALL), soft = Math.min(hard, beside(next, BALL), beside(top, WIDE))
        if (fresh) { this.side.set(soft); this.boom.set(Math.min(this.dist, behind(top, soft, BALL))) }
        this.side.reach(side !== way ? 0 : this.passing ? soft - 0.05 : soft, dt)
        const clear = Math.min(this.side.now, hard), room = behind(top, clear, BALL)
        this.boom.reach(Math.min(this.dist, this.passing ? room - 0.15 : room, behind(next, Math.min(this.side.now, beside(next, BALL)), BALL), behind(top, clear, WIDE)), dt)
        pos.copy(seat(top, this.side.now, this.boom.now))
        const blocked = clear < this.side.now || room < this.boom.now
        if (this.through(blocked, pos, fresh, this.boom.now - room)) { this.side.stop(clear); this.boom.stop(room); pos.copy(seat(top, clear, this.boom.now)) }
        if (this.passing) this.cut = CUT
        this.last.copy(pos)
        // With a wall right behind, up and over the head instead of into the neck.
        const over = this.up.reach(0.6, 0.6 * (1 - Math.min(1, pos.distanceTo(top) / 1.5)), 9, dt)
        if (over > 0.01) pos.copy(this.go(pos, { x: pos.x, y: pos.y + over, z: pos.z }))
        this.shown = this.fade(pos, head)
        anchor = head
        fov = cam.aiming ? Math.max(43, through) : 65 + this.widen(rush, dt) * 0.8
      }
      look()
      if (this.scoped && !calm) {
        // Breathing: the picture drifts and tilts, but its middle stays where shots go.
        const t = this.time, side = Math.sin(t * 0.9) * 0.014 + Math.sin(t * 2.3) * 0.004
        pos.x += right.x * side
        pos.z += right.z * side
        pos.y += Math.sin(t * 1.3) * 0.012
        quat.multiply(new THREE.Quaternion().setFromAxisAngle(FORWARD, Math.sin(t * 0.7) * 0.011))
      }
    }

    this.roll += ((calm ? 0 : lean) - this.roll) * (1 - Math.exp(-7 * dt))
    if (Math.abs(this.roll) > 1e-4) quat.multiply(new THREE.Quaternion().setFromAxisAngle(FORWARD, this.roll))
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
      // Not through walls on the way either.
      c.position.copy(this.go(anchor, c.position, 0.18))
      if (this.key === 'third') this.shown = this.fade(c.position, anchor)
    }
    this.subject.copy(anchor as THREE.Vector3)
    if (this.shake > 0.002 && !calm) {
      const t = this.time
      c.rotateZ((Math.sin(t * 61) + Math.sin(t * 97 + 1)) * this.shake * 0.014)
      c.rotateX((Math.sin(t * 73 + 2) + Math.sin(t * 109)) * this.shake * 0.012)
    }
    // Keep a sensible vertical view on tall screens.
    if (c.aspect < 1) f = Math.min(95, f / Math.sqrt(c.aspect))
    c.fov = f
    this.zoom = Math.max(1, Math.tan(BASE) / Math.tan((f * Math.PI) / 360))
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  }

  /** Where the eyes are: out of the water if there is room, and not in a cliff the body leans on. */
  private eye(feet: Vec3, tall: number, map: MapDef): THREE.Vector3 {
    const eye = new THREE.Vector3(feet.x, feet.y + tall, feet.z), sea = map.waterY + 0.3
    if (eye.y < sea) eye.copy(this.go(eye, { x: eye.x, y: sea, z: eye.z }, 0.19, map))
    for (let i = 0; i < 4 && landAround(map, eye.x, eye.z, 0.2) > eye.y - 0.12; i++) {
      const dx = map.heightAt(eye.x - 0.3, eye.z) - map.heightAt(eye.x + 0.3, eye.z), dz = map.heightAt(eye.x, eye.z - 0.3) - map.heightAt(eye.x, eye.z + 0.3), d = Math.hypot(dx, dz)
      if (d < 1e-3) break
      eye.x += dx / d * 0.08
      eye.z += dz / d * 0.08
    }
    return eye
  }

  /** How solid you are drawn from here. */
  private fade(eye: THREE.Vector3, head: Vec3) { return THREE.MathUtils.smoothstep(eye.distanceTo(head as THREE.Vector3), 0.6, 1.5) }

  /**
   * The camera may slide in through a wall that came between. Against one it was itself turned or carried into it stops
   * short, unless that would be a leap of more than half a metre: `gap` is how far in it would have to go.
   * True when it has to stop.
   */
  private through(blocked: boolean, pos: THREE.Vector3, fresh: boolean, gap: number): boolean {
    if (!blocked) this.passing = false
    else if (!this.passing) this.passing = !fresh && this.blend === 1 && (gap > 0.5 || sweep(this.map, this.last, pos, 0.1) === 1)
    return blocked && !this.passing
  }

  /** Begins a blend from the picture as it is, or a cut. */
  private start(blend: number) {
    this.fromPos.copy(this.camera.position)
    this.fromQuat.copy(this.camera.quaternion)
    this.fromFov = this.camera.fov
    this.blend = this.key ? blend : 1
  }

  /** Degrees the view widens for this much speed over a walk. */
  private widen(over: number, dt: number): number {
    const want = this.reduceMotion || over <= 0 ? 0 : 10 * (1 - Math.exp(-over / 5))
    return (this.wide += (want - this.wide) * (1 - Math.exp(-5 * dt)))
  }
}
