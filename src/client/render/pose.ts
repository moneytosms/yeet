// How a soldier holds itself. `pose` says where everything wants to be, `Soft` keeps any change from snapping,
// and `rig` turns the result into one matrix per joint, bending elbows so that the hands are always on the gun.
import * as THREE from 'three'
import { PLAYER, SWING } from '../../shared/constants.ts'
import type { ClassId, Player } from '../../shared/types.ts'
import type { Model } from './models.ts'

export type Angles = [number, number, number]
/** Places are metres from the middle of the hips: x right, y up, z back, turned the way the player faces. */
export interface Pose {
  body: Angles; head: Angles; leg_l: Angles; leg_r: Angles
  /** Where a hand is when it does not hold the gun. */
  left: Angles; right: Angles
  /** The grip of the gun, and its pitch, yaw and roll against the way the player faces. */
  at: Angles; turn: Angles
  /** How far each knee bends, 0 straight, and each foot tips up. */
  knee_l: number; knee_r: number; foot_l: number; foot_r: number
  /** Metres the hips sink. */
  drop: number
  /** Tilt of the whole figure round its middle, forward and to the side. */
  lean: number; roll: number
  /** Turn of the legs against the chest. */
  hips: number
  /** 1 while that hand is on the gun. */
  on_l: number; on_r: number
}
const TRIPLES = ['body', 'head', 'leg_l', 'leg_r', 'left', 'right', 'at', 'turn'] as const
const SINGLES = ['knee_l', 'knee_r', 'foot_l', 'foot_r', 'drop', 'lean', 'roll', 'hips', 'on_l', 'on_r'] as const

/** What a soldier is in the middle of, as smoothed by whoever draws it. */
export interface Motion {
  phase: number; recoil: number; flinch: number; airborne: number
  /** How hard the last landing still presses, 0 to 1. */ land: number
  /** 0 to 1 while a new gun comes up. */ swap?: number
  /** Speeding up, in metres a second squared: x right, z back, against the way it faces. */ push?: { x: number; z: number }
  /** Smoothed turn of the legs. */ hips?: number
  /** Running up a wall. */ climb?: boolean
  /** Seconds since a swing began. */ swung?: number
}

// Lengths of the figures in assets/models/classes.ts, in metres.
const HIP = 0.731, THIGH = 0.328, SHIN = 0.291, ANKLE = 0.112, SHOULDER = { x: 0.381, y: 0.478 }
const { clamp, lerp: mix, smoothstep: ramp } = THREE.MathUtils

/** Metres a foot travels on the ground per step, and the share of the time it is down. */
const step = (speed: number) => ({ long: clamp(0.3 + speed * 0.1, 0.35, 1.15), down: clamp(0.62 - speed * 0.045, 0.26, 0.6) })
/** How fast the run cycle turns, so that a foot on the ground stays where it is. */
export const cadence = (speed: number) => { const s = step(speed); return (Math.PI * 2 * speed * s.down) / s.long }

/** Bends a leg so that its sole is this far ahead of, beside and above the spot under the hip, with the toes up by `toe`. */
function plant(P: Pose, side: 'l' | 'r', ahead: number, beside: number, up: number, toe: number) {
  // A foot tips over its toes or its heel, which lifts the ankle.
  const ankle = ANKLE + (toe < 0 ? -Math.sin(toe) * 0.13 : Math.sin(toe) * 0.08)
  const low = Math.max(0.12, HIP - P.drop - up - ankle), far = clamp(Math.hypot(ahead, low), 0.14, THIGH + SHIN - 0.003)
  const hip = Math.acos(clamp((THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * THIGH * far), -1, 1)), knee = Math.PI - Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - far ** 2) / (2 * THIGH * SHIN), -1, 1))
  const leg = Math.atan2(ahead, low) + hip
  P[`leg_${side}`] = [leg, 0, Math.atan2(beside, low)]
  P[`knee_${side}`] = knee
  P[`foot_${side}`] = clamp(toe - leg + knee, -1.1, 0.9)
}
/** Where the hand of an arm ends up that is swung to these angles from hanging down. */
export function swung(side: 1 | -1, a: Angles, long = 0.6): Angles {
  const d = new THREE.Vector3(0, -long, 0).applyEuler(new THREE.Euler(...a))
  return [side * SHOULDER.x + d.x, SHOULDER.y + d.y, d.z]
}

/** Faster than this through the air counts as being thrown. */
export const THROWN = 13
/** What is worn in front pushes the gun out, and up. */
const ROOM: Partial<Record<ClassId, [number, number]>> = { heavy: [-0.09, 0.02], sniper: [-0.05, 0.05], scout: [-0.02, 0], medic: [-0.02, 0] }

export const rest = (): Pose => ({
  body: [0, 0, 0], head: [0, 0, 0], leg_l: [0, 0, 0], leg_r: [0, 0, 0], left: swung(-1, [0.2, 0, -0.15]), right: swung(1, [0.2, 0, 0.15]), at: [0.1, 0.3, -0.25], turn: [0, 0, 0],
  knee_l: 0, knee_r: 0, foot_l: 0, foot_r: 0, drop: 0, lean: 0, roll: 0, hips: 0, on_l: 1, on_r: 1,
})
/** Where a hand is on a gun without a place for it: under the right one. */
export const CUPPED = new THREE.Vector3(-0.02, -0.03, 0.01)

export function pose(p: Player, a: Motion, yaw: number, pitch: number, aiming: boolean, time: number): Pose {
  const speed = Math.hypot(p.vel.x, p.vel.z), P = rest(), swing = Math.sin(time * 5 + p.id), one = p.weapon === 'pistol' || p.weapon === 'claws' || p.weapon === 'bonk', [out, lift] = ROOM[p.cls] ?? [0, 0]
  /** The grip seen from a point in the chest, round which it turns with the look. */
  const hold = new THREE.Vector3(aiming ? 0.06 : 0.11, (aiming ? 0.05 : -0.13) + lift, (aiming ? -0.3 : -0.25) + out)
  if (one) hold.set(0.07, aiming ? 0.06 : -0.06, -0.42 + out * 0.5)
  P.turn[0] = pitch
  let look = pitch
  if (p.vehicle !== null) {
    P.leg_l = [1.45, 0, -0.08]
    P.leg_r = [1.45, 0, 0.08]
    P.knee_l = P.knee_r = 0.75
    P.foot_l = P.foot_r = 0.2
    if (p.seat === 0) { P.left = [-0.19, 0.27, -0.44]; P.right = [0.19, 0.27, -0.44]; P.on_l = P.on_r = 0; P.body = [0.05, 0, 0]; return P }
    P.body = [pitch * 0.2, -0.45, 0]
    P.head = [pitch * 0.55, 0.45, 0]
  } else if (p.hook) {
    // Hangs from the left hand in line with the rope, legs trailing on the way down and kicking up on the way out.
    const turn = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(p.hook.x - p.pos.x, p.hook.y - p.pos.y - 1.4, p.hook.z - p.pos.z).normalize().applyAxisAngle(turn, -yaw)
    const v = new THREE.Vector3(p.vel.x, p.vel.y, p.vel.z).applyAxisAngle(turn, -yaw), flying = Math.min(1, a.airborne * 5)
    const forward = clamp(-v.z / 20, -1, 1), rising = clamp(v.y / 14, -1, 1), aside = clamp(v.x / 20, -1, 1)
    P.lean = clamp(Math.atan2(d.z, Math.max(0.35, d.y)), -1.05, 0.95) * 0.8 * flying
    P.roll = clamp(Math.atan2(-d.x, Math.max(0.35, d.y)), -0.8, 0.8) * 0.75 * flying
    P.body = [-0.16 * flying, 0.3 * flying + d.x * -0.25, 0.1 * flying]
    d.applyEuler(new THREE.Euler(-P.lean, 0, -P.roll, 'ZXY'))
    P.left = [-SHOULDER.x * 0.8 + d.x * 0.6, SHOULDER.y + 0.02 + d.y * 0.6, d.z * 0.6 - 0.05]
    P.on_l = 0
    P.head = [clamp(pitch * 0.5 - P.lean * 0.75 + 0.1, -0.7, 0.8), -P.body[1], -P.roll * 0.5]
    P.at = [0.36, 0.3, -0.24]
    // Together while fast, one tucked behind the other; pedalling a little while slow.
    const up = Math.max(0, rising), legs = (-0.95 * forward * (1 - up) + 1.05 * up * Math.abs(forward)) * flying, loose = (1 - Math.abs(forward)) * 0.32 + 0.07
    P.leg_l = [legs + (0.16 + swing * loose) * flying, 0, -0.08 - aside * 0.4 * flying]
    P.leg_r = [legs * 0.72 - (0.1 + swing * loose) * flying, 0, 0.12 - aside * 0.4 * flying]
    P.knee_l = (0.3 + up * 0.85 + swing * loose + Math.max(0, -legs) * 0.35) * flying
    P.knee_r = (0.85 - swing * loose + Math.max(0, -legs) * 0.5) * flying
    P.foot_l = P.foot_r = -0.65 * flying
  } else if (p.zip !== null) {
    // One hand on the bar, legs dangling and swinging.
    P.lean = 0.16 + Math.sin(time * 3.1 + p.id) * 0.13
    P.left = [-0.12, SHOULDER.y + 0.58, -0.02]
    P.on_l = 0
    P.body = [0, 0.18 + Math.sin(time * 1.7) * 0.12, -0.1]
    P.head = [pitch * 0.6 - P.lean, -P.body[1], 0.05]
    P.at = [0.34, 0.3, -0.26]
    P.leg_l = [0.5 + swing * 0.28, 0, -0.12]
    P.leg_r = [0.05 - swing * 0.34, 0, 0.14]
    P.knee_l = 0.7 - swing * 0.25
    P.knee_r = 0.35 + swing * 0.25
    P.foot_l = P.foot_r = -0.5
  } else if (a.climb) {
    // Up a wall: hands reach over each other, knees pump.
    const beat = Math.sin(time * 17 + p.id)
    P.body = [-0.1, beat * 0.22, beat * 0.08]
    P.head = [0.45, -beat * 0.2, 0]
    P.left = [-0.24, 0.74 + beat * 0.24, -0.36]
    P.on_l = 0
    P.leg_l = [1.05 - beat * 0.55, 0, -0.08]
    P.leg_r = [1.05 + beat * 0.55, 0, 0.08]
    P.knee_l = 1.35 - beat * 0.5
    P.knee_r = 1.35 + beat * 0.5
    P.foot_l = P.foot_r = 0.35
    P.at = [0.3, 0.42 - beat * 0.12, -0.3]
    P.turn[0] = Math.max(pitch, 0.7)
  } else {
    if (p.sliding) {
      // Leading leg out straight, the other folded under, leaning back on it.
      P.drop = 0.44
      P.body = [0.4, -0.45, 0.1]
      P.head = [-0.3 + pitch * 0.4, 0.42, -0.08]
      P.leg_l = [1.42 + swing * 0.02, 0, 0.02]
      P.knee_l = 0.1
      P.foot_l = 0.3
      P.leg_r = [1.75, 0, 0.3]
      P.knee_r = 2.05
      P.foot_r = -0.4
      hold.y -= 0.02
      hold.z -= 0.03
    } else if (!p.grounded) {
      // A jump is tidy: knees up on the way up, feet reaching for the ground on the way down. Being thrown is not.
      const panic = aiming ? 0 : ramp(Math.max(-p.vel.y - 9, Math.hypot(speed, p.vel.y) - THROWN), 0, 4) * Math.min(1, a.airborne * 2.5)
      const w = (k: number, o: number) => Math.sin(time * 15 * k + p.id + o), fall = ramp(-p.vel.y, -4, 9), on = ramp(speed, 1, 6)
      // Off the ground stretched out, then the front knee comes up.
      const tuck = ramp(a.airborne, 0, 0.16)
      P.leg_l = [mix(mix(mix(0.5, 1.3, on), 0.62, fall) * tuck, w(1, 0) * 0.95, panic), 0, mix(-0.05, -0.3, panic)]
      P.leg_r = [mix(mix(mix(0.3, -0.35, on), 0.2, fall) * tuck, w(1, 3) * 0.95, panic), 0, mix(0.06, 0.3, panic)]
      P.knee_l = mix(mix(1.45, 0.62, fall) * tuck, 0.7 + w(1.2, 2) * 0.6, panic)
      P.knee_r = mix(mix(1.05, 0.5, fall) * tuck, 0.7 + w(1.1, 5) * 0.6, panic)
      P.foot_l = P.foot_r = mix(mix(-0.75, 0.15, fall), -0.3, panic)
      P.body = [pitch * 0.2 - 0.16 + fall * 0.14, -0.45 * (1 - panic), 0]
      P.head = [mix(pitch * 0.55 + 0.05, 0.45, panic), 0.42 * (1 - panic), 0]
      hold.y += 0.03 - fall * 0.05
      P.left = swung(-1, [2.5 + w(1.2, 1) * 0.6, 0, -0.75 + w(1.4, 2) * 0.35])
      P.right = swung(1, [2.1 + w(1.1, 4) * 0.6, 0, 0.6 + w(1.3, 5) * 0.3])
      P.on_l = 1 - panic
      if (panic) { const at = hold.clone().applyAxisAngle(X, pitch).add(CHEST); P.at = [0, 1, 2].map((k) => mix(at.getComponent(k), P.right[k], panic)) as Angles; P.turn[0] = pitch + panic * (0.9 + w(1.1, 4) * 0.5) }
      if (panic) hold.set(P.at[0], P.at[1], P.at[2])
      if (panic) look = NaN
    } else {
      // Which way the feet go, seen from the hips: x right, z ahead.
      const amt = ramp(speed, 0.2, 1.8), sprint = aiming || one ? 0 : ramp(speed, PLAYER.walk + 0.4, PLAYER.walk + 1.6)
      const go = speed > 0.1 ? { x: (p.vel.x * Math.cos(yaw) - p.vel.z * Math.sin(yaw)) / speed, z: (-p.vel.x * Math.sin(yaw) - p.vel.z * Math.cos(yaw)) / speed } : { x: 0, z: 0 }
      P.hips = (a.hips ?? 0) * amt
      const c = Math.cos(P.hips), s = Math.sin(P.hips), side = go.x * c + go.z * s, ahead = -go.x * s + go.z * c
      const { long, down } = step(speed), turn = a.phase / (Math.PI * 2), beat = Math.sin(a.phase), breathe = Math.sin(time * 2 + p.id) * (1 - amt), run = clamp(speed / PLAYER.sprint, 0, 1.3)
      P.drop = 0.035 + a.land * 0.26 + (aiming ? 0.05 : 0) + amt * (0.045 + Math.cos(a.phase * 2) * (0.03 + sprint * 0.03)) + breathe * 0.005
      for (const [leg, off, out] of [['l', 0, -1], ['r', 0.5, 1]] as const) {
        const f = (((turn + off) % 1) + 1) % 1, u = f / down, air = (f - down) / (1 - down), ease = air * air * (3 - 2 * air)
        const along = f < down ? 0.5 - u : -0.5 + ease, high = f < down ? 0 : Math.sin(Math.PI * air ** 0.75) * (0.12 + speed * 0.016 + sprint * 0.14)
        // Down on the heel, over the ball, off the toes, and up again before the next.
        const roll = f < down ? 0.38 * (1 - ramp(u, 0, 0.25)) - 0.75 * ramp(u, 0.55, 1) : mix(-0.75, 0.38, ramp(air, 0.15, 0.95)) - Math.sin(Math.PI * air) * 0.35
        const wait = (1 - amt) * out * -0.1
        plant(P, leg, along * long * ahead * amt + wait, along * long * side * amt * 0.85 + out * (0.045 * (1 - amt) - 0.02 * amt), high * amt, roll * amt * Math.min(1, run + 0.2) * (ahead > -0.2 ? 1 : 0.25))
      }
      // Weight goes into the turn and the start, and back into the stop.
      const push = a.push ?? { x: 0, z: 0 }, dive = clamp(-push.z * 0.006, -0.24, 0.24), tip = clamp(-push.x * 0.006, -0.22, 0.22), forward = Math.max(0, go.z) * amt
      P.body = [pitch * 0.2 - forward * (0.09 + sprint * 0.24) - dive - a.land * 0.26 + breathe * 0.014, mix(-0.5, beat * 0.2 - 0.22, sprint) + beat * 0.06 * amt, -go.x * amt * 0.1 + tip + beat * 0.035 * amt]
      P.head = [pitch * 0.55 + forward * (0.07 + sprint * 0.18) + dive * 0.7 + a.land * 0.14 + Math.cos(a.phase * 2 + 0.6) * 0.02 * amt, -P.body[1], -P.body[2] * 0.75 - (aiming ? 0.16 : 0)]
      hold.y += breathe * 0.008 + Math.cos(a.phase * 2 - 0.5) * 0.016 * amt - a.land * 0.06
      hold.x += beat * 0.012 * amt
      // At a sprint the gun goes across the chest and rocks with the shoulders.
      hold.lerp(new THREE.Vector3(0.2 + beat * 0.05, -0.2 + Math.abs(beat) * 0.03 + lift, -0.25 - beat * 0.05 + out), sprint)
      P.turn[0] = mix(pitch, 0.38 + beat * 0.06, sprint)
      P.turn[1] = mix(0, 0.9 + beat * 0.12, sprint)
      look *= 1 - sprint
    }
    if (!Number.isNaN(look)) P.at = hold.applyAxisAngle(X, look).add(CHEST).toArray() as Angles
  }
  const t = p.reloading ? p.reload : 0, busy = p.reloading ? ramp(t, 0, 0.1) * (1 - ramp(t, 0.88, 1)) : 0, swap = a.swap ?? 0
  if (p.reloading) {
    // The gun tips up, the left hand goes to the belt and brings a fresh magazine, then slaps it home.
    const down = ramp(t, 0.1, 0.32) * (1 - ramp(t, 0.42, 0.66)), slap = ramp(t, 0.66, 0.72) * (1 - ramp(t, 0.72, 0.8))
    P.turn = [P.turn[0] + busy * 0.42 + slap * 0.12, P.turn[1] + busy * 0.32, P.turn[2] + busy * 0.45]
    P.at = [P.at[0] + busy * 0.02, P.at[1] + busy * 0.05 + slap * 0.03, P.at[2] + busy * 0.02]
    P.head = [P.head[0] - busy * 0.24, P.head[1] + busy * 0.06, P.head[2]]
    if (!p.hook && p.zip === null) {
      P.left = [mix(P.at[0] - 0.05, -0.27, down), mix(P.at[1] - 0.1 + slap * 0.07, -0.02, down), mix(P.at[2] - 0.12, -0.1, down)]
      P.on_l *= 1 - ramp(t, 0.04, 0.14) * (1 - ramp(t, 0.8, 0.94))
    }
  }
  // A new gun comes up from the hip.
  P.at = [P.at[0] + swap * 0.06, P.at[1] - swap * 0.24, P.at[2] + swap * 0.08]
  P.turn = [P.turn[0] - swap * 0.9, P.turn[1] + swap * 0.3, P.turn[2]]
  const w = a.swung ?? 9
  if (w < SWING.seconds) {
    // Up behind the ear, down on somebody's head, and back.
    const up = ramp(w, 0, 0.1) * (1 - ramp(w, 0.11, SWING.lands)), over = ramp(w, 0.11, SWING.lands) * (1 - ramp(w, 0.28, 0.5))
    P.at = [P.at[0] + up * 0.16 - over * 0.12, P.at[1] + up * 0.42 - over * 0.02, P.at[2] + up * 0.26 - over * 0.2]
    P.turn = [P.turn[0] + up * 1.1 - over * 1.35, P.turn[1] * (1 - over), P.turn[2] - up * 0.3 + over * 0.35]
    P.body = [P.body[0] + up * 0.16 - over * 0.34, P.body[1] - up * 0.4 + over * 0.55, P.body[2]]
    if (!p.hook && p.zip === null) { P.left = swung(-1, [0.5 + up * 0.5, 0, -0.5]); P.on_l = 0 }
  }
  // A shot goes back through the shoulder.
  P.at[2] += a.recoil * 0.075
  P.at[1] += a.recoil * 0.012
  P.turn[0] += a.recoil * 0.11
  P.body[0] += a.recoil * 0.07
  P.body[1] -= a.recoil * 0.1
  P.head[0] -= a.recoil * 0.03
  // Hit: the head and chest snap back and twist.
  P.body[0] += a.flinch * 0.32
  P.body[1] += a.flinch * 0.24
  P.head[0] += a.flinch * 0.35
  P.head[2] += a.flinch * 0.15
  return P
}
const CHEST = new THREE.Vector3(0, 0.44, 0), X = new THREE.Vector3(1, 0, 0)

/** Seconds a change of what somebody does is spread over. */
const BLEND = 0.13
/** Carries what was shown over into the next thing done: the difference fades, so nothing jumps. */
export class Soft {
  private off: number[] = []
  private want: number[] = []
  private key = ''
  private age = 1
  ease(P: Pose, key: string, dt: number): Pose {
    const now = [...TRIPLES.flatMap((k) => P[k]), ...SINGLES.map((k) => P[k])], { want } = this, first = !want.length
    this.age += dt
    const left = (1 - ramp(this.age, 0, BLEND)), limit = 0.3 + 24 * dt
    if (!first && (key !== this.key || now.some((v, i) => Math.abs(v - want[i]) > limit))) {
      this.off = want.map((v, i) => v + (this.off[i] ?? 0) * left - now[i])
      this.age = 0
    }
    this.key = key
    this.want = now
    const w = 1 - ramp(this.age, 0, BLEND)
    if (w <= 0) return P
    const v = now.map((n, i) => n + (this.off[i] ?? 0) * w), out = {} as Pose
    TRIPLES.forEach((k, i) => { out[k] = [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]] })
    SINGLES.forEach((k, i) => { out[k] = v[TRIPLES.length * 3 + i] })
    return out
  }
}

// ---------- joints ----------

export const JOINTS = ['body', 'head', 'top', 'arm_l', 'arm_r', 'fore_l', 'fore_r', 'hand_l', 'hand_r', 'leg_l', 'leg_r', 'shin_l', 'shin_r', 'foot_l', 'foot_r'] as const
export type JointName = (typeof JOINTS)[number]
export type Rig = Record<JointName | 'root' | 'gun', THREE.Matrix4>
export const newRig = () => Object.fromEntries([...JOINTS, 'root', 'gun'].map((k) => [k, new THREE.Matrix4()])) as Rig

const q = new THREE.Quaternion(), e = new THREE.Euler(), size = new THREE.Vector3(), o = new THREE.Vector3()
const basis = new THREE.Matrix4(), inv = new THREE.Matrix4(), hinge = new THREE.Vector3(), pole = new THREE.Vector3(), d = new THREE.Vector3(), upper = new THREE.Vector3(), fore = new THREE.Vector3(), side = new THREE.Vector3(), grip = new THREE.Vector3(), axis = new THREE.Vector3()
/** Turns a limb that hangs down so that it points along `along`, bending about `about`. */
const hang = (out: THREE.Quaternion, along: THREE.Vector3, about: THREE.Vector3) => {
  const y = along.clone().negate(), x = about.clone().addScaledVector(y, -about.dot(y)).normalize()
  return out.setFromRotationMatrix(basis.makeBasis(x, y, side.crossVectors(x, y)))
}

/**
 * Works out every joint. m.root must be set: feet on the ground, facing the player's way. `yaw` is that way in the world,
 * `hold` where the left hand goes on this gun, in the gun's own space.
 */
export function rig(m: Rig, model: Model, P: Pose, yaw: number, hold: THREE.Vector3, head = 1, top: Angles = [0, 0, 0]) {
  const at = (n: string) => model.find((j) => j.name === n)!.pivot
  const child = (n: JointName, parent: JointName | 'root', a: Angles, scale = 1) => {
    o.copy(at(n)).sub(parent === 'root' ? ORIGIN : at(parent))
    m[n].compose(o, q.setFromEuler(e.set(a[0], a[1], a[2], 'XYZ')), size.setScalar(scale)).premultiply(m[parent])
  }
  child('body', 'root', P.body)
  child('head', 'body', P.head, head)
  child('top', 'head', top)
  for (const s of ['l', 'r'] as const) {
    // Legs hang from hips that turn by themselves.
    const leg = m[`leg_${s}`], pivot = at(`leg_${s}`), c = Math.cos(P.hips), n = Math.sin(P.hips)
    e.set(...P[`leg_${s}`], 'XYZ')
    leg.compose(o.set(pivot.x * c, pivot.y, -pivot.x * n), new THREE.Quaternion().setFromAxisAngle(UP, P.hips).multiply(q.setFromEuler(e)), size.setScalar(1)).premultiply(m.root)
    child(`shin_${s}`, `leg_${s}`, [-P[`knee_${s}`], 0, 0])
    child(`foot_${s}`, `shin_${s}`, [P[`foot_${s}`], 0, 0])
  }
  // The gun first: it points where the player looks, whichever way the body leans.
  const hips = at('body')
  o.set(P.at[0], P.at[1] + hips.y, P.at[2]).applyMatrix4(m.root)
  m.gun.compose(o, q.setFromEuler(e.set(P.turn[0], yaw + P.turn[1], P.turn[2], 'YXZ')), size.setScalar(1))
  inv.copy(m.body).invert()
  for (const [s, k] of [['r', 1], ['l', -1]] as const) {
    const arm = at(`arm_${s}`), A = arm.y - at(`fore_${s}`).y, F = at(`fore_${s}`).y - at(`hand_${s}`).y, on = P[`on_${s}`], free = s === 'l' ? P.left : P.right, shoulder = new THREE.Vector3().copy(arm).sub(hips)
    const reach = (A + F) * 0.995
    d.set(free[0], free[1] + hips.y, free[2]).applyMatrix4(m.root)
    if (on > 0) {
      grip.copy(s === 'l' ? hold : ORIGIN).applyMatrix4(m.gun)
      if (s === 'l') {
        // Too long for this arm: the hand slides back along the barrel.
        for (let i = 0; i < 4 && o.copy(grip).applyMatrix4(inv).distanceTo(shoulder) > reach; i++) grip.lerp(axis.setFromMatrixPosition(m.gun), 0.14)
      }
      d.lerp(grip, on)
    }
    d.applyMatrix4(inv).sub(shoulder)
    const long = clamp(d.length(), 0.13, reach)
    d.normalize()
    // Elbows point down and out, and a little back.
    pole.set(k * 0.55, -1, 0.45).addScaledVector(d, -pole.dot(d)).normalize()
    const cos = clamp((A * A + long * long - F * F) / (2 * A * long), -1, 1), sin = Math.sqrt(1 - cos * cos)
    upper.copy(d).multiplyScalar(cos).addScaledVector(pole, sin)
    fore.copy(d).multiplyScalar(long).addScaledVector(upper, -A).normalize()
    hinge.crossVectors(pole, d).normalize()
    m[`arm_${s}`].compose(shoulder, hang(q, upper, hinge), size.setScalar(1)).premultiply(m.body)
    m[`fore_${s}`].compose(o.copy(shoulder).addScaledVector(upper, A), hang(q, fore, hinge), size).premultiply(m.body)
    // The fist turns on the wrist so that what it holds runs through it.
    const fist = m[`hand_${s}`]
    o.copy(shoulder).addScaledVector(d, long)
    if (on > 0) {
      const wrist = q.clone()
      axis.set(0, s === 'l' ? 0 : 1, s === 'l' ? -1 : 0).transformDirection(m.gun).transformDirection(inv)
      const y = s === 'l' ? new THREE.Vector3(-1, -0.45, 0).transformDirection(m.gun).transformDirection(inv) : fore.clone().negate()
      const z = axis.negate(), x = side.crossVectors(y, z).normalize().clone()
      q.setFromRotationMatrix(basis.makeBasis(x, y.crossVectors(z, x), z)).slerp(wrist, 1 - on)
    }
    fist.compose(o, q, size).premultiply(m.body)
  }
}
const ORIGIN = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
