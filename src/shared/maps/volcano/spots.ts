// Where players, buggies, pickups, goals and shortcuts go. volcano.ts fills in heights.
// `up` picks a floor by its rough height when there are several; otherwise it is the ground.
import type { PickupKind, Team } from '../../types.ts'
import { polar } from './terrain.ts'

export interface Spot { x: number; z: number; up?: number }
const p = (x: number, z: number, up?: number): Spot => ({ x, z, up })
const a = (deg: number, r: number, up?: number): Spot => { const [x, z] = polar(deg, r); return { x, z, up } }
const flip = (s: Spot): Spot => ({ ...s, x: -s.x, z: -s.z })

/** x, z, and the point the player faces. */
export type SpawnSpot = [x: number, z: number, tx: number, tz: number, team: Team]
const EAST: [number, number, number, number][] = [
  [138, 14, 130, 8], [132, 26, 124, 20], [134, -30, 124, -28], [134, -20, 124, -22], [140, -14, 132, -9], [144, 14, 136, 18], [136, 20.4, 126, 21], [142, -8, 134, -8],
]
/** One on the beach, three on the middle terrace and two higher up, and again half a turn on. */
const FREE: [number, number, number, number][] = [[24, 134, 14, 126], [38, 82, 44, 84], [76, 52, 82, 44], [58, 32, 62, 38], [-56, 74, -64, 70], [-54, 46, -48, 52]]
export const SPAWNS: SpawnSpot[] = [
  ...EAST.map(([x, z, i, j]): SpawnSpot => [x, z, i, j, 2]), ...EAST.map(([x, z, i, j]): SpawnSpot => [-x, -z, -i, -j, 1]),
  ...FREE.map(([x, z, i, j]): SpawnSpot => [x, z, i, j, 0]), ...FREE.map(([x, z, i, j]): SpawnSpot => [-x, -z, -i, -j, 0]),
]

/** x, z and the point it faces. */
export const BUGGIES: [number, number, number, number][] = [[121, -17, 117, -30], [-121, 17, -117, 30], [14, 118.5, 30, 115], [-14, -118.5, -30, -115], [58, 78, 70, 67], [-58, -78, -70, -67]]

export const FLAGS: [Spot, Spot] = [p(-124.6, 3.2), p(124.6, -3.2)]

export const HILLS: [Spot, number][] = [[p(0, 2.6, 27), 5.5], [p(0, 131), 6], [p(0, -125), 6], [p(0, 65, 32), 6], [p(0, -89, 17), 6], [p(0.6, 0.6, 7.6), 5]]

export const PICKUPS: [PickupKind, Spot][] = [
  // Power weapons, where taking one is a decision.
  ['rocket', p(-1.4, 1.4, 7.6)], ['rocket', p(0, -89, 24.6)],
  ['duck', p(65, -7.4)], ['duck', p(0, 65.6, 37.6)],
  ['blower', p(-66.4, 9)], ['blower', p(0, 0, 27)],
  ['sniper', a(8, 48, 46)], ['sniper', a(188, 48, 46)],
  ['shotgun', p(99, 3.4)], ['shotgun', p(-99, -3.4)], ['smg', p(5.4, 128)], ['shotgun', p(0, -91, 17)],
  // Inside the crater wall.
  ['lmg', a(98, 36, 27)], ['burst', a(278, 36, 27)],
  // Kits near every fight, never in the middle of one.
  ['health', a(90, 36, 27)], ['health', a(270, 36, 27)], ['health', p(48, 7)], ['health', p(-48, -7)], ['health', p(137.6, 6.4)], ['health', p(-137.6, -6.4)],
  ['health', a(128, 47, 46)], ['health', a(308, 47, 46)], ['health', p(-6.6, 88)], ['health', p(13, -80.4)], ['health', p(-5.6, 134)], ['health', p(20, -124)],
  ['health', a(48, 138)], ['health', a(228, 138)],
]

export interface End extends Spot { /** Metres of roof or deck to stand on instead of a launch step. */ top?: true }
/** Cables from step to step. */
export const ZIPS: { a: End; b: End }[] = [
  // The cable car: one line to the spa, one towards each village.
  { a: { ...p(-1.6, 70.6, 37.6), top: true }, b: a(96, 142) },
  { a: { ...p(6.4, 71, 37.6), top: true }, b: a(44, 136) },
  { a: { ...p(-6, 70, 37.6), top: true }, b: a(128, 136) },
  // From behind the temple down to the north beach.
  { a: a(276.6, 72), b: a(280, 136) },
  // From the rim into the middle of the crater, over the lava.
  { a: a(357, 43.2), b: { ...p(5.2, 1.8, 27), top: true } },
  { a: a(177, 43.2), b: { ...p(-5.2, -1.8, 27), top: true } },
  // From the rim to the edge of a village, and from the peaks to the beach.
  { a: a(16, 52.4), b: a(16, 136) },
  { a: a(196, 52.4), b: a(196, 136) },
  { a: a(84, 52.4), b: a(68, 136) },
  { a: a(264, 52.4), b: a(248, 136) },
]

const two = <T extends { from: Spot; to: Spot }>(o: T): T[] => [o, { ...o, from: flip(o.from), to: flip(o.to) }]
/** Thrown from one spot to land near another; `over` is how far the flight rises above the higher end. */
export const PADS: { from: Spot; to: Spot; over: number; radius: number }[] = [
  ...two({ from: a(80, 121.5), to: a(80, 99), over: 5, radius: 1.3 }),
  ...two({ from: a(7.4, 118), to: a(7.4, 98.6), over: 5, radius: 1.3 }),
  ...two({ from: a(74, 88), to: a(74, 67.6), over: 5, radius: 1.3 }),
  ...two({ from: a(18, 65.6), to: a(18, 47), over: 5, radius: 1.3 }),
  ...two({ from: a(50, 28.2, 8), to: p(2.4, 4.4, 27), over: 6, radius: 1.3 }),
  // The commute: rim to rim, over everything.
  ...two({ from: a(103, 46.4), to: a(278.4, 48), over: 17, radius: 1.5 }),
]

/** Middle, radius, and how far up it carries. */
export const VENTS: [Spot, number, number][] = [
  [a(352, 34.1, 8), 1.6, 53], [a(172, 34.1, 8), 1.6, 53],
  [p(90, -6.4), 1.8, 23], [p(-90, 6.4), 1.8, 23],
  [p(0, 131), 1.8, 16], [a(253, 85.4), 1.8, 40],
]
