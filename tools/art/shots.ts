// What is in each poster. Places are metres right of, above and ahead of the middle, as the camera sees it.
import type { ClassId, GameEvent, MapId } from '../../src/shared/types.ts'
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
    map: 'canyon', x: -52, z: 9, yaw: 0.4, eye: [0.2, 0.45, -4.5], to: [0, 1.6, 0], fov: 54, tilt: 0.06,
    figures: [
      man('heavy', red, [-0.2, 0, 0.6], PI + 0.3, { weapon: null, pose: { ...reach, left: [-0.62, 0.55, -0.3], right: [0.66, 0.6, -0.25] } }),
      man('scout', teal, [-1.5, 1.2, 0.2], PI - 1.1, { sky: true, air: true, tip: 1.0, weapon: null, pose: dive }),
      man('engineer', orange, [1.5, 1.3, 0.3], PI + 1.2, { sky: true, air: true, tip: 0.7, roll: 0.4, weapon: null, pose: flail(1) }),
      man('medic', cream, [0.3, 2.2, 0.8], PI + 0.2, { sky: true, air: true, tip: 1.9, roll: 0.3, weapon: null, pose: flail(4) }),
      man('trooper', green, [-1.8, 0, -0.9], PI + 0.9, { pitch: 0.25 }),
      man('sniper', cream, [2.3, 0, -0.4], PI - 1.0, { pitch: 0.2 }),
    ],
    events: (s) => [boom(s, [0.5, 0.5, 3.4], 0.28, true), paper(s, [0, 2, 1.5], 0.4), shot(s, [-1.4, 1.2, -0.6], [2, 2.6, 2])],
  },
  tdm: {
    map: 'island', x: 0, z: 36, yaw: 0, eye: [0, 0.4, -4.1], to: [0, 1.3, 0], fov: 52,
    figures: [
      man('trooper', red, [-1.25, 0, -0.3], -PI / 2 - 0.55, { run: 7.5, phase: 1 }), man('heavy', red, [-2.7, 0, 0.9], -PI / 2 - 0.5, { run: 6, phase: 3 }), man('engineer', red, [-4.4, 0, -0.5], -PI / 2, { run: 7, phase: 5 }), man('trooper', red, [-1.7, 1.5, 2.4], -PI / 2 - 0.4, { sky: true, air: true, tip: 0.3 }),
      man('scout', teal, [1.25, 0, -0.3], PI / 2 + 0.55, { run: 7.5, phase: 4 }), man('medic', teal, [2.7, 0, 0.9], PI / 2 + 0.5, { run: 6, phase: 1 }), man('sniper', teal, [4.4, 0, -0.5], PI / 2, { run: 7, phase: 2 }), man('medic', teal, [1.9, 1.6, 2.4], PI / 2 + 0.4, { sky: true, air: true, tip: 0.3 }),
    ],
    events: (s) => [shot(s, [-0.9, 1.1, 0], [3, 1.5, 0.6]), shot(s, [0.9, 1.15, 0], [-3, 1.4, 0.8]), boom(s, [0, 0.4, 6], 0.3, true)],
  },
  koth: {
    map: 'volcano', x: 45, z: 8, yaw: 0, eye: [-0.5, 0.15, -3.9], to: [0.6, 1.8, 0], fov: 56, tilt: -0.05,
    figures: [
      man('heavy', red, [0.3, 0.9, 0.6], PI - 0.4, { sky: true, weapon: null, pose: { ...free, left: [-0.6, 1.0, -0.1], right: [0.52, 0.62, -0.5], leg_r: [0.9, 0, 0.1], knee_r: 0.35 } }),
      man('trooper', teal, [2.2, 1.7, -0.4], PI + 1.4, { sky: true, air: true, tip: -0.9, roll: -0.5, weapon: null, pose: flail(2) }),
      man('scout', cream, [-2, 0, 0.2], -0.9, { weapon: null, pose: reach }),
      man('engineer', green, [-1.2, 0, 1.6], -1.4, { weapon: null, pose: reach }),
    ],
    things: [{ model: 'crate', at: [0.3, -0.45, 0.6], sky: true, turn: [0, 0.3, 0] }],
    view: (s) => ({ mode: 'koth', objective: { hill: { pos: s.spot([0.3, 0, 0.8]), radius: 5, team: 1, contested: false } } }),
    events: (s) => [paper(s, [1.2, 1.2, 2.4], 0.3)],
  },
  ctf: {
    map: 'island', x: -57, z: 36, yaw: 0.39, eye: [-0.4, 0.45, -3.9], to: [0.55, 1.45, 0], fov: 56, tilt: 0.07,
    figures: [
      man('scout', red, [0, 0, -0.6], PI + 0.5, { run: 9, phase: 0.9, weapon: null, pose: { ...free, right: [0.35, 0.62, -0.3], left: [-0.45, 0.2, 0.3], body: [-0.35, 0, 0] } }),
      man('trooper', teal, [1.9, 0, 0.9], PI + 0.5, { run: 9, phase: 2, weapon: null, pose: reach }),
      man('heavy', teal, [0.75, 0, 2.6], PI + 0.35, { run: 7, phase: 4, weapon: null, pose: reach }),
      man('medic', teal, [3.1, 1.2, 2.2], PI + 0.5, { sky: true, air: true, tip: 0.9, weapon: null, pose: dive }),
    ],
    things: [{ model: 'flag', at: [-0.35, 0.35, -0.75], sky: true, turn: [0.1, 1.9, 0.42], paint: teal }],
    view: () => ({ mode: 'ctf' }),
    events: (s) => [boom(s, [-2, 0.2, 5], 0.3, true)],
  },
  zone: {
    map: 'volcano', x: -116, z: 28, yaw: 0, eye: [0.4, 0.4, -4.1], to: [0.1, 1.5, 0], fov: 58,
    figures: [
      man('sniper', cream, [-0.6, 0, -0.6], PI + 0.25, { run: 9, phase: 1, weapon: null, pose: { ...flail(3), leg_l: [0.9, 0, 0], leg_r: [-0.5, 0, 0], head: [0, 0.5, 0] } }),
      man('medic', teal, [1.6, 0, 0.7], PI - 0.1, { run: 9, phase: 3.6 }), man('trooper', red, [-2.5, 0, 1.2], PI + 0.1, { run: 9, phase: 5 }), man('engineer', orange, [2.9, 0.9, 2.6], PI, { sky: true, air: true, tip: 0.8, weapon: null, pose: dive }),
    ],
    wall: 4.2,
  },
  gungame: {
    map: 'canyon', x: -62, z: 29, yaw: 0.12, eye: [0.2, 0.35, -3.9], to: [0, 1.95, 0], fov: 60, tilt: 0.04,
    figures: [
      man('engineer', orange, [0, 0, 0], PI + 0.2, { weapon: null, pose: { ...free, left: [-0.42, 0.72, -0.35], right: [0.42, 0.72, -0.35], head: [0.5, 0, 0], leg_l: [0.35, 0, -0.2], leg_r: [0.2, 0, 0.2], knee_l: 0.7, knee_r: 0.6, drop: 0.14 } }),
      man('trooper', teal, [2.3, 0, 0.9], PI - 0.9, { weapon: 'pistol', pitch: 0.1 }), man('heavy', red, [-2.4, 0, 1.4], PI + 0.8, { weapon: null, pose: { ...free, left: [-0.5, 1, 0], right: [0.5, 1, 0] } }),
    ],
    things: (['lmg', 'rocket', 'shotgun', 'blower', 'sniper', 'duck', 'burst'] as const).map((model, i) => ({ model, at: [Math.sin(i * 2.1) * 0.12 + i * 0.05 + 0.05, 1.98 + i * 0.25, -0.2] as At, sky: true, turn: [Math.sin(i * 3) * 0.08, PI / 2 + Math.sin(i * 1.7) * 0.35, Math.sin(i * 2.3) * 0.16] as [number, number, number], size: 1.7 })),
    
  },
  infection: {
    map: 'city', x: -88, z: 20, y: 12, yaw: 0, eye: [0.2, 0.45, -4.6], to: [0.35, 1.35, 0], fov: 54, tilt: -0.06, rim: 0x9fe0a0,
    figures: [
      man('medic', cream, [-0.9, 0, -1.4], PI + 0.3, { run: 9, phase: 1, weapon: null, pose: { ...flail(5), leg_l: [1, 0, 0], leg_r: [-0.5, 0, 0], head: [0.1, 0.4, 0] } }),
      man('trooper', sick, [0.7, 0, -0.5], PI + 0.2, { run: 8, phase: 2, weapon: 'claws', pose: reach }), man('heavy', sick, [2.1, 0, 0.3], PI, { run: 6, phase: 4, weapon: 'claws', pose: reach }), man('scout', sick, [0.1, 1.7, 1.6], PI + 0.1, { sky: true, air: true, tip: 0.8, weapon: 'claws', pose: dive }),
      man('engineer', sick, [3.1, 0, 2.2], PI, { run: 8, phase: 5, weapon: 'claws', pose: reach }), man('sniper', sick, [-2.5, 0, 1.6], PI + 0.2, { run: 8, phase: 1, weapon: 'claws', pose: reach }),
    ],
    view: () => ({ mode: 'infection' }),
  },
  duckball: {
    map: 'island', x: -21, z: 30, yaw: 0, eye: [1.4, 0.4, -7.6], to: [0.1, 2.4, 0], fov: 56, tilt: 0.05,
    figures: [
      man('heavy', red, [2.5, 0, -2.6], 0.7, { weapon: null, pose: { ...free, leg_r: [1.2, 0, 0.1], knee_r: 0.1, left: [-0.6, 0.7, -0.3], right: [0.6, 0.4, 0.4], body: [0.2, 0.3, 0] } }),
      man('scout', teal, [-3, 1.6, 2.6], PI - 0.4, { sky: true, air: true, tip: 0.9, roll: 0.5, weapon: null, pose: dive }), man('trooper', red, [-3.4, 0, -1.6], -0.4, { weapon: null, pose: cheer }), man('medic', teal, [2.6, 0, 4], PI, { weapon: null, pose: { ...free, left: [-0.7, 0.75, -0.2], right: [0.7, 0.75, -0.2] } }),
    ],
    view: (s) => ({ mode: 'duckball', objective: { ball: { pos: s.spot([-0.2, 2.7, 1.2], true), vel: { x: -2, y: 5, z: 1.6 }, radius: 1.6, goals: [{ pos: s.spot([0, 0, 7]), yaw: s.shot.yaw + PI, width: 14, height: 7 }, { pos: s.spot([0, -30, -60]), yaw: 0, width: 14, height: 7 }] } } }),
    events: (s) => [boom(s, [2.6, 0.2, 6], 0.25, true)],
  },
  missions: {
    map: 'volcano', x: -98, z: 13, yaw: 4.71, eye: [-0.3, 0.35, -5], to: [0.1, 2.3, 2], fov: 58, tilt: -0.04, rim: 0xffb27a,
    figures: [man('trooper', red, [-2.4, 0, -2.6], 0.5, { pitch: 0.4 }), man('medic', teal, [2.6, 0, -2.2], -0.5, { pitch: 0.4 }), man('engineer', orange, [-1.1, 0, 0.4], -0.35, { pitch: 0.5 })],
    view: (s) => ({ mode: 'missions', foes: [{ id: 1, kind: 'boss', pos: s.spot([0.5, 0, 6.2]), yaw: s.shot.yaw + PI, hp: 0.9, act: 'wind' }, { id: 2, kind: 'nipper', pos: s.spot([-3.6, 0, 3]), yaw: s.shot.yaw + PI, hp: 1, act: 'walk' }, { id: 3, kind: 'nipper', pos: s.spot([3.8, 0, 3.4]), yaw: s.shot.yaw + PI, hp: 1, act: 'walk' }] }),
    events: (s) => [shot(s, [-2.2, 1.2, -2.2], [0, 3, 4.6]), shot(s, [2.4, 1.2, -1.9], [0.8, 2.6, 4.6]), boom(s, [3.4, 0.4, 7.6], 0.25, true)],
  },
}

/** Looks from one place on the map to another. People in it are placed right of and ahead of the eye, at a height on the map. */
const from = (map: MapId, [x, y, z]: At, [tx, ty, tz]: At, fov: number, more: Partial<Shot> = {}): Shot => ({ map, x, z, base: 0, yaw: Math.atan2(x - tx, z - tz), eye: [0, y, 0], to: [0, ty, Math.hypot(tx - x, tz - z)], fov, ...more })

const kick: Partial<Pose> = { ...free, leg_l: [0.9, 0, -0.35], leg_r: [-0.35, 0, 0.35], knee_l: 0.4, knee_r: 0.9 }
const hang: Partial<Pose> = { ...kick, left: [-0.16, 1.12, -0.08], right: [0.16, 1.12, -0.08], head: [0.2, 0, 0] }

export const MAPS: Record<string, Shot> = {
  island: from('island', [-6, 1.1, 110], [-3, 12.5, -10], 30, {
    tilt: 0.04, focus: 16,
    figures: [
      man('heavy', red, [2.75, 0.85, 14.7], PI - 0.4, { sky: true, weapon: null, pose: cheer }),
      man('scout', teal, [-1.7, 3.7, 14], PI + 0.5, { sky: true, air: true, tip: 0.5, weapon: null, pose: dive }),
      man('engineer', orange, [0.2, 0, 24], PI, { weapon: null, pose: cheer }),
    ],
    things: [{ model: 'big_duck', at: [2.6, -1.25, 14.4], sky: true, turn: [0, -0.45, 0.06], size: 0.5 }],
  }),
  volcano: from('volcano', [-28, 15, 14], [2, 22, -5], 66, {
    tilt: -0.07, focus: 8,
    figures: [
      man('trooper', teal, [-2.5, 18.3, 6.4], PI - 0.25, { sky: true, air: true, tip: 0.35, roll: 0.45, weapon: null, pose: flail(2) }),
      man('heavy', red, [-7, 27.1, 4.6], PI, { world: true, weapon: null, pose: cheer }), man('medic', cream, [-5, 27.1, 6.6], PI, { world: true, weapon: null, pose: cheer }),
    ],
    events: (s) => [boom(s, [-6.2, 9, 21], 0.25, true)],
  }),
  canyon: from('canyon', [7, 17.5, 83], [-1, 23, 62], 62, {
    tilt: 0.06, focus: 10,
    figures: [
      man('engineer', orange, [4.3, 16.9, 76.6], PI - 0.15, { world: true, air: true, tip: -0.5, roll: 0.35, weapon: null, pose: hang }),
      man('scout', teal, [-3.6, 19.4, 7.5], PI + 0.6, { sky: true, air: true, tip: 0.7, roll: 0.3, weapon: null, pose: flail(4) }),
      man('heavy', red, [-3, 27, 64.6], PI, { world: true, weapon: null, pose: cheer }),
    ],
    ropes: [[[0.5, 25.6, 63], [4.32, 18.62, 76.35]]],
  }),
  city: from('city', [24.5, 19, -5], [7.5, 24, -50], 60, {
    tilt: -0.06, focus: 12,
    figures: [
      man('heavy', red, [25.2, 18.62, -15.5], PI - 0.3, { world: true, air: true, weapon: null, pose: hang }),
      man('scout', teal, [25.2, 17.2, -15.4], PI + 0.3, { world: true, air: true, roll: 0.2, weapon: null, pose: hang }),
      man('medic', cream, [-4.6, 22.6, 8.5], PI + 0.4, { sky: true, air: true, tip: 0.2, roll: 0.5, weapon: null, pose: flail(1) }),
    ],
    things: [{ model: 'zip_handle', at: [25.2, 20.7, -15.5], world: true }],
  }),
}

export const ENDS: Record<string, Shot> = {
  win: {
    map: 'island', x: -3, z: 51, yaw: 0, eye: [0, 0.45, -4.3], to: [0, 1.7, 0], fov: 54,
    figures: [
      man('trooper', red, [0, 1.15, 0], PI, { sky: true, weapon: null, pose: cheer }), man('heavy', red, [-1.5, 0, 0.2], PI + 0.3, { weapon: null, pose: { ...cheer, body: [0, 0, 0.12] } }), man('medic', red, [1.5, 0, 0.1], PI - 0.3, { weapon: null, pose: { ...cheer, body: [0, 0, -0.12] } }),
      man('scout', red, [-3, 1.1, 0.8], PI + 0.6, { sky: true, air: true, weapon: null, roll: 0.3, pose: { ...cheer, leg_l: [0.9, 0, -0.3], leg_r: [-0.4, 0, 0.3], knee_l: 1.2, knee_r: 1.2 } }), man('engineer', red, [3, 0.7, 0.9], PI - 0.6, { sky: true, air: true, weapon: null, roll: -0.3, pose: { ...cheer, leg_l: [-0.4, 0, -0.3], leg_r: [0.9, 0, 0.3], knee_l: 1.2, knee_r: 1.2 } }),
    ],
    things: [{ model: 'crate', at: [0, -0.22, 0], sky: true }, { model: 'big_duck', at: [3.6, 0, 6] }],
    events: (s) => [paper(s, [-3, 1.6, 4], 0.6), paper(s, [0, 4.4, 6], 0.5)],
  },
  lose: {
    map: 'canyon', x: -104, z: -11, yaw: 4.32, eye: [0.2, 0.6, -4], to: [0, 1.15, 0], fov: 50,
    figures: [
      man('heavy', teal, [0, -0.35, 0.3], PI + 1.3, { tip: 1.5, weapon: null, pose: { ...flail(2), head: [0.5, 0, 0] } }), man('trooper', teal, [-0.5, 0.2, 0.1], PI - 1.2, { tip: 1.45, weapon: null, pose: flail(5) }), man('engineer', teal, [0.5, 0.65, 0.2], PI + 1, { tip: -1.4, weapon: null, pose: flail(3) }),
      man('medic', teal, [0.1, 1.05, 0.2], PI - 0.1, { weapon: null, pose: { ...free, leg_l: [1.5, 0, -0.1], leg_r: [1.4, 0, 0.1], knee_l: 1, knee_r: 0.8, left: [-0.24, 0.42, -0.42], right: [0.24, 0.42, -0.42], head: [-0.45, 0, 0], body: [-0.3, 0, 0] } }),
    ],
    things: [{ model: 'duck_shell', at: [0.1, 2.65, 0.05], sky: true, turn: [0, PI, 0], size: 1.4 }],
  },
}

/** Views to choose from: drawn into shots/art only. */
export const TRIES: Record<string, Shot> = Object.fromEntries(([
  ['island', [-36, 1, 106], [-2, 12, -10], 30], ['island', [-22, 0.6, 106], [-2, 12, -10], 32], ['island', [-44, 1, 98], [0, 12, -10], 34], ['island', [-30, 0.5, 100], [2, 12, -10], 38], ['island', [-6, 0.6, 108], [-2, 10, -10], 32], ['island', [-90, 1, 60], [0, 14, -14], 36],
  ['volcano', [30, 10, -20], [-3, 22, 5], 66], ['volcano', [28, 9.5, -24], [-6, 21, 6], 60], ['volcano', [-28, 9.5, 24], [3, 21, -4], 66], ['volcano', [22, 24, 18], [-14, 24, -14], 62], ['volcano', [34, 22, -6], [-4, 24, 0], 62], ['volcano', [-32, 20, 14], [0, 24, -4], 66],
  ['canyon', [-5, 19, 82], [0, 25, 62], 62], ['canyon', [-3, 17, -44], [1, 25.5, -62], 66], ['canyon', [-8, 17, -40], [2, 24, -62], 62], ['canyon', [8, 18, 84], [-1, 24, 62], 62], ['canyon', [-12, 22, -42], [2, 25, -62], 62], ['canyon', [0, 22, 78], [0, 26, 62], 70],
  ['city', [24, 19, 2], [2, 25, -50], 62], ['city', [22, 12, 4], [2, 24, -50], 62], ['city', [18, 5.5, 2], [4, 22, -50], 66], ['city', [22, 5.5, -10], [0, 22, -60], 66], ['city', [33, 20.5, -4], [8, 20, -50], 62], ['city', [26, 24, -4], [4, 22, -50], 62],
] as [MapId, At, At, number][]).map(([map, eye, to, fov], i) => [`try-${map}-${i % 6}`, from(map, eye, to, fov)]))
