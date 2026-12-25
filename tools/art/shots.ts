// What is in each poster. Places are metres right of, above and ahead of the middle, as the camera sees it.
import type { ClassId, GameEvent } from '../../src/shared/types.ts'
import type { Pose } from '../../src/client/render/pose.ts'
import { PAINT, type At, type Figure, type Shot, type Stage } from './studio.ts'

const { PI } = Math
const free: Partial<Pose> = { on_l: 0, on_r: 0 }
/** Thrown through the air, every limb its own way. */
const flail = (n: number): Partial<Pose> => {
  const w = (k: number, a: number) => Math.sin(n * k + a)
  return { ...free, left: [-0.55 + w(1, 0) * 0.15, 0.75 + w(1.3, 1) * 0.3, w(1.7, 2) * 0.4], right: [0.55 + w(1.1, 3) * 0.15, 0.7 + w(1.5, 4) * 0.35, w(1.9, 5) * 0.4], leg_l: [0.5 + w(1.2, 1) * 0.7, 0, -0.35], leg_r: [-0.2 + w(1.4, 4) * 0.7, 0, 0.35], knee_l: 0.7 + w(1, 2) * 0.5, knee_r: 0.8 + w(1, 5) * 0.5, head: [w(0.9, 3) * 0.3, w(0.7, 1) * 0.4, w(0.8, 2) * 0.2] }
}
const cheer: Partial<Pose> = { ...free, left: [-0.5, 1.08, -0.12], right: [0.5, 1.1, -0.1], head: [0.25, 0, 0] }
const reach: Partial<Pose> = { ...free, left: [-0.3, 0.62, -0.62], right: [0.34, 0.5, -0.66], head: [0.1, 0, 0] }
/** Flat out over the ground with both arms ahead. */
const dive: Partial<Pose> = { ...free, left: [-0.25, 1.1, -0.2], right: [0.25, 1.12, -0.15], leg_l: [-0.2, 0, -0.12], leg_r: [0.25, 0, 0.12], knee_l: 0.3, knee_r: 0.7, head: [0.7, 0, 0] }
const lift: Partial<Pose> = { at: [0.12, 0.98, -0.12], turn: [0.9, 0.3, 0], on_l: 0, left: [-0.55, 0.62, -0.25] }

const man = (cls: ClassId, paint: number, at: At, face: number, more: Partial<Figure> = {}): Figure => ({ cls, paint, at, face, ...more })
const boom = (s: Stage, at: At, ago: number, sky = false): [number, GameEvent] => [ago, { t: 'boom', pos: s.spot(at, sky) } as GameEvent]
const paper = (s: Stage, at: At, ago: number, sky = true): [number, GameEvent] => [ago, { t: 'gone', kind: 'bomb', pos: s.spot(at, sky) } as GameEvent]
const shot = (s: Stage, from: At, to: At, ago = 0.034, weapon = 'rifle'): [number, GameEvent] => [ago, { t: 'shot', by: 99, weapon, from: s.spot(from, true), to: [s.spot(to, true)] } as GameEvent]
const { red, teal, green, cream, orange, sick } = PAINT

export const MODES: Record<string, Shot> = {
  ffa: {
    map: 'canyon', x: -52, z: 9, yaw: 0.4, eye: [0.2, 0.5, -5.2], to: [0, 1.5, 0], fov: 52, tilt: 0.06,
    figures: [
      man('heavy', red, [-0.2, 0, 0.6], PI + 0.3, { weapon: null, pose: { ...reach, left: [-0.62, 0.55, -0.3], right: [0.66, 0.6, -0.25] } }),
      man('scout', teal, [-1.5, 1.2, 0.2], PI - 1.1, { sky: true, air: true, tip: 1.0, weapon: null, pose: dive }),
      man('engineer', orange, [1.5, 1.3, 0.3], PI + 1.2, { sky: true, air: true, tip: 0.7, roll: 0.4, weapon: null, pose: flail(1) }),
      man('medic', cream, [0.3, 2.2, 0.8], PI + 0.2, { sky: true, air: true, tip: 1.9, roll: 0.3, weapon: null, pose: flail(4) }),
      man('trooper', green, [-1.9, 0, -0.9], PI + 0.9, { pitch: 0.25 }),
      man('sniper', cream, [2.3, 0, -0.4], PI - 1.0, { pitch: 0.2 }),
    ],
    events: (s) => [boom(s, [0.5, 0.5, 3.4], 0.28, true), paper(s, [0, 2, 1.5], 0.4), shot(s, [-1.4, 1.2, -0.6], [2, 2.6, 2])],
  },
  tdm: {
    map: 'island', x: 0, z: 36, yaw: 0, eye: [0, 0.55, -5.6], to: [0, 1.25, 0], fov: 54,
    figures: [
      man('trooper', red, [-1.5, 0, 0], PI / 2 * -1 + 0.35, { run: 7.5, phase: 1 }), man('heavy', red, [-3.1, 0, 0.9], -PI / 2 + 0.2, { run: 6, phase: 3 }), man('engineer', red, [-4.4, 0, -0.5], -PI / 2, { run: 7, phase: 5 }), man('trooper', red, [-3.4, 1.1, 2.6], -PI / 2, { sky: true, air: true, tip: 0.3 }),
      man('scout', teal, [1.5, 0, 0], PI / 2 - 0.35, { run: 7.5, phase: 4 }), man('medic', teal, [3.1, 0, 0.9], PI / 2 - 0.2, { run: 6, phase: 1 }), man('sniper', teal, [4.4, 0, -0.5], PI / 2, { run: 7, phase: 2 }), man('scout', teal, [3.4, 1.2, 2.6], PI / 2, { sky: true, air: true, tip: 0.3 }),
    ],
    events: (s) => [shot(s, [-0.9, 1.1, 0], [3, 1.5, 0.6]), shot(s, [0.9, 1.15, 0], [-3, 1.4, 0.8]), boom(s, [0, 0.4, 6], 0.3, true)],
  },
  koth: {
    map: 'volcano', x: 45, z: 8, yaw: 0, eye: [-0.7, 0.15, -4.7], to: [0.4, 1.85, 0], fov: 54, tilt: -0.05,
    figures: [
      man('heavy', red, [0.3, 0.9, 0.6], PI - 0.4, { sky: true, weapon: null, pose: { ...free, left: [-0.6, 1.0, -0.1], right: [0.52, 0.62, -0.5], leg_r: [0.9, 0, 0.1], knee_r: 0.35 } }),
      man('trooper', teal, [2.5, 1.7, -0.5], PI + 1.4, { sky: true, air: true, tip: -0.9, roll: -0.5, weapon: null, pose: flail(2) }),
      man('scout', cream, [-2, 0, 0.2], -0.9, { weapon: null, pose: reach }),
      man('engineer', green, [-1.2, 0, 1.6], -1.4, { weapon: null, pose: reach }),
    ],
    things: [{ model: 'crate', at: [0.3, -0.45, 0.6], sky: true, turn: [0, 0.3, 0] }],
    view: (s) => ({ mode: 'koth', objective: { hill: { pos: s.spot([0.3, 0, 0.8]), radius: 5, team: 1, contested: false } } }),
    events: (s) => [paper(s, [1.6, 1.6, 0.2], 0.3)],
  },
  ctf: {
    map: 'island', x: -57, z: 36, yaw: 0.39, eye: [-0.5, 0.45, -4.3], to: [0.35, 1.45, 0], fov: 54, tilt: 0.07,
    figures: [
      man('scout', red, [0, 0, -0.6], PI + 0.5, { run: 9, phase: 0.9, weapon: null, pose: { ...free, right: [0.35, 0.62, -0.3], left: [-0.45, 0.2, 0.3], body: [-0.35, 0, 0] } }),
      man('trooper', teal, [2.4, 0, 2.4], PI + 0.5, { run: 9, phase: 2, weapon: null, pose: reach }),
      man('heavy', teal, [0.9, 0, 4.4], PI + 0.35, { run: 7, phase: 4, weapon: null, pose: reach }),
      man('medic', teal, [3.6, 0.8, 4.6], PI + 0.5, { sky: true, air: true, tip: 0.9, weapon: null, pose: dive }),
    ],
    things: [{ model: 'flag', at: [-0.45, 0.6, -0.9], sky: true, turn: [0.2, 1.9, 0.35], paint: teal }],
    view: () => ({ mode: 'ctf' }),
    events: (s) => [boom(s, [-2, 0.2, 5], 0.3, true)],
  },
  zone: {
    map: 'volcano', x: -116, z: 28, yaw: 0, eye: [0.4, 0.5, -4.6], to: [0, 1.5, 0], fov: 56,
    figures: [
      man('sniper', cream, [-0.6, 0, -0.6], PI + 0.25, { run: 9, phase: 1, weapon: null, pose: { ...flail(3), leg_l: [0.9, 0, 0], leg_r: [-0.5, 0, 0], head: [0, 0.5, 0] } }),
      man('medic', teal, [1.6, 0, 0.7], PI - 0.1, { run: 9, phase: 3.6 }), man('trooper', red, [-2.5, 0, 1.2], PI + 0.1, { run: 9, phase: 5 }), man('engineer', orange, [2.9, 0.9, 2.6], PI, { sky: true, air: true, tip: 0.8, weapon: null, pose: dive }),
    ],
    view: (s) => ({ mode: 'zone', objective: { zone: { ...((p) => ({ x: p.x, z: p.z }))(s.spot([0, 0, -26])), radius: 31 } } }),
  },
  gungame: {
    map: 'city', x: -60, z: 33, y: 7, yaw: 0, eye: [0, 0.5, -5], to: [0, 2, 0], fov: 54, tilt: 0.04,
    figures: [
      man('engineer', orange, [0, 0, 0], PI + 0.2, { weapon: null, pose: { ...free, left: [-0.42, 0.72, -0.35], right: [0.42, 0.72, -0.35], head: [0.5, 0, 0], leg_l: [0.35, 0, -0.2], leg_r: [0.2, 0, 0.2], knee_l: 0.7, knee_r: 0.6, drop: 0.14 } }),
      man('trooper', teal, [2.9, 0, 1.8], PI - 0.9, { weapon: 'pistol', pitch: 0.1 }), man('heavy', red, [-2.8, 0, 2.2], PI + 0.8, { weapon: null, pose: { ...free, left: [-0.5, 1, 0], right: [0.5, 1, 0] } }),
    ],
    things: (['lmg', 'rocket', 'shotgun', 'blower', 'sniper', 'burst', 'duck', 'smg', 'rifle'] as const).map((model, i) => ({ model, at: [Math.sin(i * 2.1) * 0.1 + i * 0.03, 1.72 + i * 0.27, -0.3] as At, sky: true, turn: [Math.sin(i * 3) * 0.08, PI / 2 + Math.sin(i * 1.7) * 0.35, Math.sin(i * 2.3) * 0.16] as [number, number, number], size: 1.25 })),
    events: (s) => [paper(s, [0, 3.4, 0.6], 0.5)],
  },
  infection: {
    map: 'city', x: -88, z: 20, y: 12, yaw: 0, eye: [0.3, 0.6, -5.2], to: [0.1, 1.35, 0], fov: 54, tilt: -0.06, rim: 0x9fe0a0,
    figures: [
      man('medic', cream, [-0.9, 0, -1.4], PI + 0.3, { run: 9, phase: 1, weapon: null, pose: { ...flail(5), leg_l: [1, 0, 0], leg_r: [-0.5, 0, 0], head: [0.1, 0.4, 0] } }),
      man('trooper', sick, [0.6, 0, 0.6], PI + 0.2, { run: 8, phase: 2, weapon: 'claws', pose: reach }), man('heavy', sick, [2.2, 0, 1.4], PI, { run: 6, phase: 4, weapon: 'claws', pose: reach }), man('scout', sick, [-1, 1.2, 2.2], PI + 0.1, { sky: true, air: true, tip: 0.8, weapon: 'claws', pose: dive }),
      man('engineer', sick, [1.2, 0, 3.4], PI, { run: 8, phase: 5, weapon: 'claws', pose: reach }), man('sniper', sick, [-2.6, 0, 3], PI + 0.2, { run: 8, phase: 1, weapon: 'claws', pose: reach }),
    ],
    view: () => ({ mode: 'infection' }),
  },
  duckball: {
    map: 'island', x: -21, z: 30, yaw: 0, eye: [2, 0.4, -7], to: [0.2, 2.3, 0], fov: 58, tilt: 0.05,
    figures: [
      man('heavy', red, [1.9, 0, -3.4], 0.5, { weapon: null, pose: { ...free, leg_r: [1.2, 0, 0.1], knee_r: 0.1, left: [-0.6, 0.7, -0.3], right: [0.6, 0.4, 0.4], body: [0.2, 0.3, 0] } }),
      man('scout', teal, [-2.7, 1.4, 3.2], PI - 0.4, { sky: true, air: true, tip: 0.9, roll: 0.5, weapon: null, pose: dive }), man('trooper', red, [-3.4, 0, -1.6], -0.4, { weapon: null, pose: cheer }), man('medic', teal, [2.6, 0, 4], PI, { weapon: null, pose: { ...free, left: [-0.7, 0.75, -0.2], right: [0.7, 0.75, -0.2] } }),
    ],
    view: (s) => ({ mode: 'duckball', objective: { ball: { pos: s.spot([0, 2.9, 0.4], true), vel: { x: 0, y: 3, z: 0 }, radius: 1.6, goals: [{ pos: s.spot([0, 0, 7]), yaw: s.shot.yaw + PI, width: 14, height: 7 }, { pos: s.spot([0, -30, -60]), yaw: 0, width: 14, height: 7 }] } } }),
    events: (s) => [boom(s, [1.4, 0.3, -2.2], 0.3, true)],
  },
  missions: {
    map: 'volcano', x: -98, z: 13, yaw: 4.71, eye: [-0.6, 0.4, -5.6], to: [0.2, 2.5, 2], fov: 56, tilt: -0.04, rim: 0xffb27a,
    figures: [man('trooper', red, [-2.4, 0, -2.6], 0.5, { pitch: 0.4 }), man('medic', teal, [2.6, 0, -2.2], -0.5, { pitch: 0.4 }), man('engineer', orange, [0.6, 0, -1.2], 0.1, { pitch: 0.5 })],
    view: (s) => ({ mode: 'missions', foes: [{ id: 1, kind: 'boss', pos: s.spot([0.3, 0, 7]), yaw: s.shot.yaw + PI, hp: 0.9, act: 'wind' }, { id: 2, kind: 'nipper', pos: s.spot([-3.6, 0, 3]), yaw: s.shot.yaw + PI, hp: 1, act: 'walk' }, { id: 3, kind: 'nipper', pos: s.spot([3.8, 0, 3.4]), yaw: s.shot.yaw + PI, hp: 1, act: 'walk' }] }),
    events: (s) => [shot(s, [-2.2, 1.2, -2.2], [0, 4, 7]), shot(s, [2.4, 1.2, -1.9], [0.6, 3.4, 7]), boom(s, [3, 0.4, 5.6], 0.25, true)],
  },
}

export const MAPS: Record<string, Shot> = {
  island: { map: 'island', x: -10, z: 84, yaw: 0.1, y: 60, eye: [0, 4.4, -3], to: [0, 5, 24], fov: 58 },
  volcano: { map: 'volcano', x: 9, z: 9, yaw: 0, y: 60, eye: [0, 6, -3], to: [0, 6, 24], fov: 58 },
  canyon: { map: 'canyon', x: 0, z: -100, yaw: PI, y: 60, eye: [0, 10, -3], to: [0, 11, 24], fov: 58 },
  city: { map: 'city', x: -60, z: -45, yaw: 4.71, y: 60, eye: [0, 16, -3], to: [0, 11, 24], fov: 58 },
}

export const ENDS: Record<string, Shot> = {
  win: {
    map: 'island', x: -3, z: 51, yaw: 0, eye: [0, 0.5, -5], to: [0, 1.7, 0], fov: 54,
    figures: [
      man('trooper', red, [0, 1.15, 0], PI, { sky: true, weapon: null, pose: cheer }), man('heavy', red, [-1.5, 0, 0.2], PI + 0.3, { weapon: null, pose: { ...cheer, body: [0, 0, 0.12] } }), man('medic', red, [1.5, 0, 0.1], PI - 0.3, { weapon: null, pose: { ...cheer, body: [0, 0, -0.12] } }),
      man('scout', red, [-3, 1.1, 0.8], PI + 0.6, { sky: true, air: true, weapon: null, roll: 0.3, pose: { ...cheer, leg_l: [0.9, 0, -0.3], leg_r: [-0.4, 0, 0.3], knee_l: 1.2, knee_r: 1.2 } }), man('engineer', red, [3, 0.7, 0.9], PI - 0.6, { sky: true, air: true, weapon: null, roll: -0.3, pose: { ...cheer, leg_l: [-0.4, 0, -0.3], leg_r: [0.9, 0, 0.3], knee_l: 1.2, knee_r: 1.2 } }),
    ],
    things: [{ model: 'crate', at: [0, -0.22, 0], sky: true }, { model: 'big_duck', at: [0, 0, 4.4] }],
    events: (s) => [paper(s, [-1.6, 3, 0.5], 0.55), paper(s, [1.6, 3, 0.5], 0.4), paper(s, [0, 3.6, -0.6], 0.3)],
  },
  lose: {
    map: 'canyon', x: -104, z: -11, yaw: 4.32, eye: [0, 0.7, -4.6], to: [0, 0.85, 0], fov: 50,
    figures: [
      man('heavy', teal, [0, -0.35, 0.3], PI + 1.3, { tip: 1.5, weapon: null, pose: { ...flail(2), head: [0.5, 0, 0] } }), man('trooper', teal, [-0.5, 0.2, 0.1], PI - 1.2, { tip: 1.45, weapon: null, pose: flail(5) }), man('engineer', teal, [0.5, 0.65, 0.2], PI + 1, { tip: -1.4, weapon: null, pose: flail(3) }),
      man('medic', teal, [0.1, 1.05, 0.2], PI - 0.1, { weapon: null, pose: { ...free, leg_l: [1.5, 0, -0.1], leg_r: [1.4, 0, 0.1], knee_l: 1, knee_r: 0.8, left: [-0.24, 0.42, -0.42], right: [0.24, 0.42, -0.42], head: [-0.45, 0, 0], body: [-0.3, 0, 0] } }),
    ],
    things: [{ model: 'duck_shell', at: [0.1, 2.65, 0.05], sky: true, turn: [0, PI, 0], size: 1.4 }],
  },
}

/** Views to choose from: drawn into shots/art only. */
export const TRIES: Record<string, Shot> = Object.fromEntries(([
  ['island', -57, 36, 0.39, 6, 2], ['island', -10, 84, 0.1, 5, 4], ['island', 60, 40, 0.8, 12, 6], ['island', -84, -10, -1.9, 7, 3],
  ['volcano', -125, 43, -0.6, 3, 9], ['volcano', -119, 7, 4.71, 4, 9], ['volcano', 9, 9, 0, 6, 6], ['volcano', 0, -140, PI, 5, 12],
  ['canyon', 0, 60, 0, 32, 20], ['canyon', -20, 100, 0, 12, 14], ['canyon', -46, -30, 4.2, 25, 18], ['canyon', 0, -100, PI, 14, 14],
  ['city', -60, 48, 0, 7, 9], ['city', -33, 60, -0.4, 8, 10], ['city', -60, -45, 4.71, 20, 14], ['city', 0, 60, 0, 22, 14],
] as const).map(([map, x, z, yaw, up, to], i) => [`try-${map}-${i % 4}`, { map, x, z, yaw, y: 60, eye: [0, map === 'canyon' || map === 'city' ? up - 4 : up, -3], to: [0, map === 'canyon' || map === 'city' ? to - 4 : to, 24], fov: 58 } as Shot]))
