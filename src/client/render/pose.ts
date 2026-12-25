// How a soldier holds itself: joint angles for running, hanging, falling, riding and the rest.
import * as THREE from 'three'
import { PLAYER } from '../../shared/constants.ts'
import type { Player } from '../../shared/types.ts'

export type Angles = [number, number, number]
export interface Pose {
  body: Angles; head: Angles; arm_l: Angles; arm_r: Angles; leg_l: Angles; leg_r: Angles
  /** Metres the hips sink. */
  drop: number
  /** Tilt of the whole figure round its middle. */
  lean: number
  /** Tilt to the side, for hanging from a rope. */
  roll?: number
  gunPitch: number; gunYaw: number; gun: boolean
}
export interface Motion { phase: number; recoil: number; flinch: number; airborne: number; ride: number }

/** Turns an arm that hangs down so that it points along d, given in the body's own space. */
const reach = (d: THREE.Vector3): Angles => [Math.atan2(-d.z, -d.y), 0, Math.asin(THREE.MathUtils.clamp(d.x, -1, 1))]

/** Faster than this through the air counts as being thrown. */
export const THROWN = 13

export function pose(p: Player, a: Motion, yaw: number, pitch: number, aiming: boolean, time: number): Pose {
  const speed = Math.hypot(p.vel.x, p.vel.z)
  const P: Pose = {
    body: [pitch * 0.2, 0, 0], head: [pitch * 0.55, 0, 0],
    arm_r: [1.1 + pitch * 0.85, 0, -0.38], arm_l: [1.3 + pitch * 0.85, 0, 0.72],
    leg_l: [0, 0, 0], leg_r: [0, 0, 0], drop: 0, lean: 0, gunPitch: pitch, gunYaw: 0, gun: true,
  }
  const swing = Math.sin(time * 5 + p.id)
  if (p.vehicle !== null) {
    P.leg_l = [1.45, 0, -0.08]
    P.leg_r = [1.45, 0, 0.08]
    if (p.seat === 0) { P.arm_l = [1.15, 0, 0.12]; P.arm_r = [1.15, 0, -0.12]; P.gun = false; P.body = [0.05, 0, 0]; P.head = [0, 0, 0] }
  } else if (p.hook) {
    // Hangs from the left hand in line with the rope, legs trailing on the way down and kicking up on the way out.
    const turn = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(p.hook.x - p.pos.x, p.hook.y - p.pos.y - 1.4, p.hook.z - p.pos.z).normalize().applyAxisAngle(turn, -yaw)
    const v = new THREE.Vector3(p.vel.x, p.vel.y, p.vel.z).applyAxisAngle(turn, -yaw), flying = Math.min(1, a.airborne * 5), clamp = THREE.MathUtils.clamp
    const forward = clamp(-v.z / 24, -1, 1), rising = clamp(v.y / 16, -1, 1)
    P.lean = clamp(Math.atan2(d.z, Math.max(0.35, d.y)), -1.05, 0.95) * 0.8 * flying
    P.roll = clamp(Math.atan2(-d.x, Math.max(0.35, d.y)), -0.8, 0.8) * 0.75 * flying
    P.body = [-0.12 * flying, d.x * -0.25, 0]
    d.applyEuler(new THREE.Euler(-P.lean - P.body[0], 0, -P.roll, 'ZXY'))
    P.arm_l = reach(d)
    P.head = [pitch * 0.5 - P.lean * 0.75, 0, -P.roll * 0.5]
    P.arm_r = [0.95 + pitch * 0.85 - P.lean, 0, -0.3]
    // Together while fast, pedalling a little while slow.
    const legs = (-0.75 * forward * (1 - Math.max(0, rising)) + 0.95 * Math.max(0, rising) * Math.abs(forward)) * flying, loose = (1 - Math.abs(forward)) * 0.3 + 0.08
    P.leg_l = [legs + (0.12 + swing * loose) * flying, 0, -0.1]
    P.leg_r = [legs * 0.7 - (0.12 + swing * loose) * flying, 0, 0.12]
  } else if (p.zip !== null) {
    // One hand on the bar, legs dangling and swinging.
    P.lean = 0.16 + Math.sin(time * 3.1 + p.id) * 0.13
    P.arm_l = [2.98 - P.lean, 0, 0.42]
    P.body = [0, Math.sin(time * 1.7) * 0.12, 0]
    P.head = [pitch * 0.6 - P.lean, 0, 0]
    P.leg_l = [0.5 + swing * 0.28, 0, -0.12]
    P.leg_r = [0.05 - swing * 0.34, 0, 0.14]
  } else if (p.sliding) {
    P.body = [0.55, 0, 0]
    P.head = [-0.4 + pitch * 0.4, 0, 0]
    P.leg_l = [1.45, 0, 0]
    P.leg_r = [1.15, 0, 0.1]
    P.drop = 0.5
  } else if (!p.grounded) {
    // A jump is tidy. Falling far, or being thrown, is not.
    const panic = aiming ? 0 : THREE.MathUtils.smoothstep(Math.max(-p.vel.y - 9, Math.hypot(speed, p.vel.y) - THROWN), 0, 4) * Math.min(1, a.airborne * 2.5)
    const w = (k: number, o: number) => Math.sin(time * 15 * k + p.id + o), mix = (x: number, y: number) => x + (y - x) * panic
    P.leg_l = [mix(0.85, w(1, 0) * 0.95), 0, mix(0, -0.3)]
    P.leg_r = [mix(-0.3, w(1, 3) * 0.95), 0, mix(0, 0.3)]
    P.arm_l = [mix(P.arm_l[0], 2.5 + w(1.2, 1) * 0.6), 0, mix(P.arm_l[2], -0.75 + w(1.4, 2) * 0.35)]
    P.arm_r = [mix(P.arm_r[0], 2.1 + w(1.1, 4) * 0.6), 0, mix(P.arm_r[2], 0.6 + w(1.3, 5) * 0.3)]
    P.gunPitch += panic * (0.9 + w(1.1, 4) * 0.5)
    P.body[0] -= 0.12
    P.head[0] = mix(P.head[0], 0.45)
  } else if (speed > 0.6) {
    const sprint = speed > PLAYER.walk + 0.6
    const s = Math.sin(a.phase), amt = Math.min(1, speed / PLAYER.walk), stride = sprint ? 1.15 : 0.8
    P.leg_l = [s * stride * amt, 0, 0]
    P.leg_r = [-s * stride * amt, 0, 0]
    P.drop = -Math.abs(Math.cos(a.phase)) * (sprint ? 0.09 : 0.05)
    P.body[0] -= sprint ? 0.3 : 0.08
    P.body[1] = s * 0.1
    if (sprint && !aiming) {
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
    const breathe = Math.sin(time * 2 + p.id) * 0.015
    P.arm_r[0] += breathe
    P.arm_l[0] += breathe
    P.body[0] += breathe
  }
  if (p.reloading) {
    P.arm_r = [0.85, 0, -0.35]
    if (!p.hook && p.zip === null) P.arm_l = [0.75 + Math.sin(time * 11) * 0.3, 0, 0.55]
    P.gunPitch = -0.6
    P.gunYaw = 0.35
    P.head[0] = -0.25
  }
  P.arm_r[0] += a.recoil * 0.18
  if (!p.hook && p.zip === null) P.arm_l[0] += a.recoil * 0.14
  P.gunPitch += a.recoil * 0.12
  // Hit: the head and chest snap back and twist.
  P.body[0] += a.flinch * 0.32
  P.body[1] += a.flinch * 0.22
  P.head[0] += a.flinch * 0.35
  return P
}
