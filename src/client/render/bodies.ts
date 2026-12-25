// The dead tumble: a body flies with the force that killed it, bounces, and comes to rest looking silly.
import * as THREE from 'three'
import type { MapDef } from '../../shared/types.ts'
import { floorBelow } from './near.ts'
import { swung, type Angles, type Pose } from './pose.ts'

/** Half way up a soldier: what a body spins round. */
export const MIDDLE = 0.95
const RADIUS = 0.36

/** How a body can end up: tilt of the whole body, height of its middle, and the limbs. */
interface Rest { pitch: number; roll: number; height: number; limbs: (t: number) => Partial<Pose> }
const RESTS: Rest[] = [
  // Starfish on the back.
  { pitch: Math.PI / 2, roll: 0, height: 0.17, limbs: () => ({ left: swung(-1, [0.2, 0, -1.9]), right: swung(1, [0.2, 0, 1.9]), leg_l: [0.1, 0, -0.55], leg_r: [0.1, 0, 0.55], head: [0.2, 0.5, 0], knee_l: 0.7, knee_r: 0.15 }) },
  // Head first in the ground, legs still going.
  { pitch: Math.PI, roll: 0.12, height: 0.42, limbs: (t) => ({ left: swung(-1, [0, 0, -1.7]), right: swung(1, [0, 0, 1.7]), leg_l: [Math.sin(t * 9) * 0.55 * fade(t), 0, -0.2], leg_r: [-Math.sin(t * 9) * 0.55 * fade(t), 0, 0.2], head: [0, 0, 0], knee_l: 0.7 + Math.sin(t * 9 + 1) * 0.6 * fade(t), knee_r: 0.5 - Math.sin(t * 9 + 1) * 0.5 * fade(t) }) },
  // Face down with the backside in the air.
  { pitch: -2.15, roll: 0, height: 0.62, limbs: () => ({ left: swung(-1, [-0.35, 0, -0.3]), right: swung(1, [-0.35, 0, 0.3]), leg_l: [1.55, 0, -0.18], leg_r: [1.55, 0, 0.18], head: [0.5, 0.2, 0], knee_l: 1.5, knee_r: 1.35 }) },
  // Sat down, thinking about it.
  { pitch: 0.18, roll: 0, height: 0.24, limbs: (t) => ({ left: swung(-1, [0.15, 0, -0.25]), right: swung(1, [0.15, 0, 0.25]), leg_l: [1.45, 0, -0.3], leg_r: [1.45, 0, 0.3], head: [-0.65, Math.sin(t * 2) * 0.15, 0], knee_l: 0.1, knee_r: 0.5 }) },
]
const fade = (t: number) => Math.max(0, 1 - t / 1.8)

export class Body {
  /** Middle of the body. */
  readonly pos: THREE.Vector3
  readonly vel: THREE.Vector3
  readonly turn = new THREE.Quaternion()
  private axis: THREE.Vector3
  private spin: number
  private age = 0
  private rested = 0
  private still = false
  private rest: Rest
  private goal = new THREE.Quaternion()

  constructor(feet: THREE.Vector3, yaw: number, vel: THREE.Vector3, private seed: number, calm: boolean) {
    this.pos = feet.clone().setY(feet.y + MIDDLE)
    this.vel = vel
    this.turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    // Head over heels in the direction of flight, with a twist.
    this.axis = new THREE.Vector3(vel.z, 0, -vel.x)
    if (this.axis.lengthSq() < 0.5) this.axis.set(Math.cos(yaw), 0, -Math.sin(yaw))
    this.axis.normalize().addScaledVector(new THREE.Vector3(0, 1, 0), ((seed * 0.37) % 1) - 0.5).normalize()
    this.spin = calm ? 0 : Math.min(15, 4 + vel.length() * 0.62)
    this.rest = calm ? RESTS[0] : RESTS[seed % RESTS.length]
    this.aim(yaw)
  }

  private aim(yaw: number) {
    this.goal.setFromEuler(new THREE.Euler(this.rest.pitch, yaw, this.rest.roll, 'YXZ'))
  }

  /** Returns how hard it hit something this step, 0 if it did not. */
  step(dt: number, map: MapDef, gravity: number): number {
    this.age += dt
    if (this.still) {
      this.rested += dt
      this.turn.slerp(this.goal, 1 - Math.exp(-13 * dt))
      const floor = floorBelow(map, this.pos.x, this.pos.y + 0.6, this.pos.z)
      this.pos.y += (floor + this.rest.height - this.pos.y) * (1 - Math.exp(-14 * dt))
      return 0
    }
    const { pos, vel } = this
    let hit = 0
    vel.y -= gravity * dt
    const steps = Math.max(1, Math.ceil((vel.length() * dt) / 0.3)), h = dt / steps
    for (let i = 0; i < steps; i++) {
      pos.addScaledVector(vel, h)
      for (const b of map.boxes) {
        // The shallowest way out of any solid it got into.
        const out = [pos.x - b.min.x + RADIUS, b.max.x + RADIUS - pos.x, pos.y - b.min.y + RADIUS, b.max.y + RADIUS - pos.y, pos.z - b.min.z + RADIUS, b.max.z + RADIUS - pos.z]
        const least = Math.min(...out)
        if (least <= 0) continue
        const side = out.indexOf(least), axis = (['x', 'y', 'z'] as const)[side >> 1], sign = side % 2 ? 1 : -1
        pos[axis] += least * sign
        if (vel[axis] * sign < 0) {
          hit = Math.max(hit, Math.abs(vel[axis]))
          vel[axis] *= -0.45
          if (side === 3) this.scrape()
        }
      }
      const floor = Math.max(map.heightAt(pos.x, pos.z), map.waterY - 0.2) + RADIUS
      if (pos.y < floor) {
        pos.y = floor
        if (vel.y < 0) { hit = Math.max(hit, -vel.y); vel.y *= -0.46; this.scrape() }
      }
    }
    this.turn.premultiply(new THREE.Quaternion().setFromAxisAngle(this.axis, this.spin * dt)).normalize()
    if ((hit > 0 && vel.length() < 2.6) || this.age > 2.6) this.settle()
    return hit
  }

  private scrape() {
    this.vel.x *= 0.68
    this.vel.z *= 0.68
    this.spin *= 0.8
    this.axis.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(this.seed + this.age * 40) * 0.8)
  }

  private settle() {
    this.still = true
    // Lands facing whichever way it was turning.
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.turn)
    this.aim(Math.hypot(f.x, f.z) > 0.2 ? Math.atan2(-f.x, -f.z) : this.seed)
  }

  get lying() { return this.still }

  limbs(): Partial<Pose> {
    if (this.still) return this.rest.limbs(this.rested)
    const t = this.age * 13 + this.seed, w = (k: number, a: number) => Math.sin(t * k + a)
    const flail = (a: number, side: number): Angles => [1.4 + w(1, a) * 1.5, 0, side * (0.7 + w(1.3, a) * 0.5)]
    return { left: swung(-1, flail(0, -1), 0.5 + w(0.8, 2) * 0.1), right: swung(1, flail(2, 1), 0.5 + w(0.9, 5) * 0.1), leg_l: [w(1.1, 1) * 1.1, 0, -0.25], leg_r: [w(1.1, 4) * 1.1, 0, 0.25], head: [w(0.9, 3) * 0.4, w(0.7, 1) * 0.5, 0], knee_l: 0.8 + w(1.2, 2) * 0.6, knee_r: 0.8 + w(1.1, 5) * 0.6 }
  }
}
