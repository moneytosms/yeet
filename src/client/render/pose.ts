// How a soldier holds itself: joint angles for running, hanging, falling, riding and the rest.
import * as THREE from 'three'
import { PLAYER } from '../../shared/constants.ts'
import type { Player } from '../../shared/types.ts'

export type Angles = [number, number, number]
export interface Pose {
  body: Angles; head: Angles; arm_l: Angles; arm_r: Angles; leg_l: Angles; leg_r: Angles
  /** How far each knee bends, 0 straight. */
  knee_l: number; knee_r: number
  /** Metres the hips sink. */
  drop: number
  /** Tilt of the whole figure round its middle. */
  lean: number
  /** Tilt to the side, for hanging from a rope. */
  roll?: number
  gunPitch: number; gunYaw: number; gun: boolean
}
export interface Motion { phase: number; recoil: number; flinch: number; airborne: number; ride: number; /** How hard the last landing still presses, 0 to 1. */ land: number }

/** Turns an arm that hangs down so that it points along d, given in the body's own space. */
const reach = (d: THREE.Vector3): Angles => [Math.atan2(-d.z, -d.y), 0, Math.asin(THREE.MathUtils.clamp(d.x, -1, 1))]

const HIP = 0.731, THIGH = 0.328, SHIN = 0.403, SHOULDER = { x: 0.422, y: 0.506 }
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp

/** Metres a foot travels on the ground per step, and the share of the time it is down. */
const step = (speed: number) => ({ long: clamp(0.3 + speed * 0.1, 0.35, 1.05), down: clamp(0.62 - speed * 0.045, 0.26, 0.6) })
/** How fast the run cycle turns, so that a foot on the ground stays where it is. */
export const cadence = (speed: number) => { const s = step(speed); return (Math.PI * 2 * speed * s.down) / s.long }

/** Bends a leg so that its sole is this far ahead of, beside and above the spot under the hip. */
function plant(P: Pose, side: 'l' | 'r', ahead: number, beside: number, up: number) {
  const low = Math.max(0.15, HIP - P.drop - up), far = Math.min(THIGH + SHIN - 0.004, Math.max(0.16, Math.hypot(ahead, low)))
  const hip = Math.acos(clamp((THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * THIGH * far), -1, 1)), knee = Math.PI - Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - far ** 2) / (2 * THIGH * SHIN), -1, 1))
  P[`leg_${side}`] = [Math.atan2(ahead, low) + hip, 0, Math.atan2(beside, low)]
  P[`knee_${side}`] = knee
}
/** Points an arm at a spot given from the middle of the hips, whichever way the chest is turned. */
function point(P: Pose, side: 1 | -1, to: THREE.Vector3): Angles {
  const d = to.clone().applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...P.body)).invert())
  d.x -= side * SHOULDER.x
  d.y -= SHOULDER.y
  return reach(d.normalize())
}
const CHEST = new THREE.Vector3(0, 0.47, 0), X = new THREE.Vector3(1, 0, 0)
/** A spot in front of the chest, swung up or down with the look. */
const turned = (v: THREE.Vector3, pitch: number) => v.clone().applyAxisAngle(X, pitch).add(CHEST)
/** Both hands on the gun: the right one here, the left one along the barrel, or `free` when it is busy. */
function grip(P: Pose, at: THREE.Vector3, one: boolean, free?: THREE.Vector3) {
  P.arm_r = point(P, 1, at)
  const ahead = one ? 0.02 : 0.3, flat = Math.cos(P.gunPitch) * ahead
  P.arm_l = point(P, -1, free ?? new THREE.Vector3(at.x - Math.sin(P.gunYaw) * flat - 0.03, at.y + Math.sin(P.gunPitch) * ahead, at.z - Math.cos(P.gunYaw) * flat))
}

/** Faster than this through the air counts as being thrown. */
export const THROWN = 13

export function pose(p: Player, a: Motion, yaw: number, pitch: number, aiming: boolean, time: number): Pose {
  const speed = Math.hypot(p.vel.x, p.vel.z)
  const P: Pose = {
    body: [pitch * 0.2, 0, 0], head: [pitch * 0.55, 0, 0],
    arm_r: [1.1 + pitch * 0.85, 0, -0.38], arm_l: [1.3 + pitch * 0.85, 0, 0.72],
    leg_l: [0, 0, 0], leg_r: [0, 0, 0], knee_l: 0, knee_r: 0, drop: 0, lean: 0, gunPitch: pitch, gunYaw: 0, gun: true,
  }
  const swing = Math.sin(time * 5 + p.id)
  const onRope = !!p.hook || p.zip !== null, one = p.weapon === 'pistol' || p.weapon === 'claws'
  /** Where the right hand holds the gun, from the hips: turned with the look, out of a point in the chest. */
  const hold = new THREE.Vector3(aiming ? 0.08 : 0.17, aiming ? 0.02 : -0.2, aiming ? -0.42 : -0.33)
  let across = 0
  if (p.vehicle !== null) {
    P.leg_l = [1.45, 0, -0.08]
    P.leg_r = [1.45, 0, 0.08]
    P.knee_l = P.knee_r = 0.75
    if (p.seat === 0) { P.arm_l = [1.15, 0, 0.12]; P.arm_r = [1.15, 0, -0.12]; P.gun = false; P.body = [0.05, 0, 0]; P.head = [0, 0, 0] }
  } else if (p.hook) {
    // Hangs from the left hand in line with the rope, legs trailing on the way down and kicking up on the way out.
    const turn = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(p.hook.x - p.pos.x, p.hook.y - p.pos.y - 1.4, p.hook.z - p.pos.z).normalize().applyAxisAngle(turn, -yaw)
    const v = new THREE.Vector3(p.vel.x, p.vel.y, p.vel.z).applyAxisAngle(turn, -yaw), flying = Math.min(1, a.airborne * 5)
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
    P.knee_l = (0.25 + Math.max(0, rising) * 0.8 + swing * loose) * flying
    P.knee_r = (0.7 - swing * loose) * flying
  } else if (p.zip !== null) {
    // One hand on the bar, legs dangling and swinging.
    P.lean = 0.16 + Math.sin(time * 3.1 + p.id) * 0.13
    P.arm_l = [2.98 - P.lean, 0, 0.42]
    P.body = [0, Math.sin(time * 1.7) * 0.12, 0]
    P.head = [pitch * 0.6 - P.lean, 0, 0]
    P.leg_l = [0.5 + swing * 0.28, 0, -0.12]
    P.leg_r = [0.05 - swing * 0.34, 0, 0.14]
    P.knee_l = 0.7 - swing * 0.25
    P.knee_r = 0.35 + swing * 0.25
  } else if (p.sliding) {
    // Leading leg out straight, the other folded under, leaning back on it.
    P.drop = 0.46
    P.body = [0.42, -0.25, 0.08]
    P.head = [-0.32 + pitch * 0.4, 0.25, 0]
    P.leg_l = [1.42 + swing * 0.02, 0, 0.05]
    P.knee_l = 0.12
    P.leg_r = [1.75, 0, 0.3]
    P.knee_r = 2.05
    hold.y -= 0.06
  } else if (!p.grounded) {
    // A jump is tidy: knees up on the way up, feet reaching for the ground on the way down. Being thrown is not.
    const panic = aiming ? 0 : THREE.MathUtils.smoothstep(Math.max(-p.vel.y - 9, Math.hypot(speed, p.vel.y) - THROWN), 0, 4) * Math.min(1, a.airborne * 2.5)
    const w = (k: number, o: number) => Math.sin(time * 15 * k + p.id + o), fall = THREE.MathUtils.smoothstep(-p.vel.y, -3, 8), into = Math.min(1, a.airborne * 7)
    P.leg_l = [mix(mix(1.15, 0.5, fall) * into, w(1, 0) * 0.95, panic), 0, mix(-0.04, -0.3, panic)]
    P.leg_r = [mix(mix(-0.15, 0.12, fall) * into, w(1, 3) * 0.95, panic), 0, mix(0.04, 0.3, panic)]
    P.knee_l = mix(mix(1.45, 0.45, fall) * into, 0.7 + w(1.2, 2) * 0.6, panic)
    P.knee_r = mix(mix(0.95, 0.35, fall) * into, 0.7 + w(1.1, 5) * 0.6, panic)
    P.body = [pitch * 0.2 - 0.14 + fall * 0.1, -0.4 * (1 - panic), 0]
    P.head = [mix(pitch * 0.55 + 0.05, 0.45, panic), 0.4 * (1 - panic), 0]
    hold.y += 0.06 - fall * 0.1
    grip(P, turned(hold, pitch), one)
    P.arm_l = P.arm_l.map((v, i) => mix(v, [2.5 + w(1.2, 1) * 0.6, 0, -0.75 + w(1.4, 2) * 0.35][i], panic)) as Angles
    P.arm_r = P.arm_r.map((v, i) => mix(v, [2.1 + w(1.1, 4) * 0.6, 0, 0.6 + w(1.3, 5) * 0.3][i], panic)) as Angles
    P.gunPitch += panic * (0.9 + w(1.1, 4) * 0.5)
    across = -1
  } else {
    // Which way the feet go, seen from the hips.
    const amt = THREE.MathUtils.smoothstep(speed, 0.2, 1.4), sprint = aiming ? 0 : THREE.MathUtils.smoothstep(speed, PLAYER.walk + 0.4, PLAYER.walk + 1.6)
    const go = speed > 0.1 ? { x: (p.vel.x * Math.cos(yaw) - p.vel.z * Math.sin(yaw)) / speed, z: (-p.vel.x * Math.sin(yaw) - p.vel.z * Math.cos(yaw)) / speed } : { x: 0, z: 0 }
    const { long, down } = step(speed), turn = a.phase / (Math.PI * 2), beat = Math.sin(a.phase), breathe = Math.sin(time * 2 + p.id) * (1 - amt)
    P.drop = 0.03 + a.land * 0.24 + (aiming ? 0.05 : 0) + amt * (0.05 + Math.cos(a.phase * 2) * (0.028 + sprint * 0.022)) + breathe * 0.004
    for (const [side, off, out] of [['l', 0, -1], ['r', 0.5, 1]] as const) {
      const f = (((turn + off) % 1) + 1) % 1, air = (f - down) / (1 - down), ease = air * air * (3 - 2 * air)
      const along = f < down ? 0.5 - f / down : -0.5 + ease, lift = f < down ? 0 : Math.sin(Math.PI * air ** 0.8) * (0.13 + speed * 0.014 + sprint * 0.1)
      // Standing: left foot a little ahead, both a little apart.
      const still = (1 - amt) * out * -0.09
      plant(P, side, along * long * go.z * amt + still, along * long * go.x * amt * 0.8 + out * 0.035 * (1 - amt * 0.7), lift * amt)
    }
    const forward = Math.max(0, go.z) * amt
    P.body = [pitch * 0.2 - forward * (0.07 + sprint * 0.24) - a.land * 0.22 + breathe * 0.012, mix(-0.42, beat * 0.16 - 0.15, sprint) + beat * 0.05 * amt, -go.x * amt * 0.09 + beat * 0.025 * amt]
    P.head = [pitch * 0.55 + forward * (0.05 + sprint * 0.16) + a.land * 0.12, -P.body[1], -P.body[2] * 0.7 - (aiming ? 0.14 : 0)]
    hold.y += breathe * 0.008 + Math.cos(a.phase * 2) * 0.014 * amt - a.land * 0.05
    // At a sprint the gun goes across the chest and rocks with the shoulders.
    hold.lerp(new THREE.Vector3(0.24 + beat * 0.05, -0.3 + Math.abs(beat) * 0.04, -0.2 - beat * 0.05), sprint)
    P.gunPitch = mix(P.gunPitch, 0.42 + beat * 0.05, sprint)
    P.gunYaw = mix(P.gunYaw, 0.95 + beat * 0.12, sprint)
  }
  if (P.gun && !onRope && across === 0 && p.vehicle === null || p.vehicle !== null && p.seat === 1) {
    let free: THREE.Vector3 | undefined
    if (p.reloading) {
      // The gun tips up, the left hand goes to the belt and brings a fresh magazine.
      const k = 0.5 + 0.5 * Math.sin(time * 7.5)
      hold.set(0.16, -0.12 + k * 0.02, -0.3)
      P.gunPitch = 0.45 + k * 0.12
      P.gunYaw = 0.35
      P.head[0] = -0.28
      free = new THREE.Vector3(-0.2, 0.02, -0.2).lerp(new THREE.Vector3(0.08, 0.2, -0.42), k)
    }
    hold.z += a.recoil * 0.07
    hold.y += a.recoil * 0.02
    grip(P, p.reloading ? hold.add(CHEST) : turned(hold, P.gunYaw ? 0 : pitch), one, free)
    P.body[0] += a.recoil * 0.05
  }
  P.gunPitch += a.recoil * 0.12
  // Hit: the head and chest snap back and twist.
  P.body[0] += a.flinch * 0.32
  P.body[1] += a.flinch * 0.22
  P.head[0] += a.flinch * 0.35
  return P
}
