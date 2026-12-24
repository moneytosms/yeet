// Ways to fly: ziplines, jump pads and air vents. Laid out as loops, so there is always another way on.
import { PLAYER } from '../../constants.ts'
import type { MapDef, Vec3 } from '../../types.ts'
import { G, QUAY } from './terrain.ts'

type P = [x: number, y: number, z: number]
const vec = ([x, y, z]: P): Vec3 => ({ x, y, z })
/** Cable height over the platform it starts from. */
const HANG = 2.15

/** Platform to platform: x, floor height, z at both ends. */
const LINES: [P, P][] = [
  // The long way down from Someday Tower
  [[-9.6, 40, -78.4], [-40, 16, -58]], [[9.6, 40, -90], [48, 24, -95]],
  // Slurp Tower to the market side, and to the car park
  [[-3.4, 32, -47.5], [31, 16, -9]], [[-14.5, 32, -47.5], [-29.5, 16, 31]],
  // Laundry lines
  [[-57, 24, -92], [-75, 24, -58]], [[57, 24, -92], [75, 24, -58]],
  // Out to sea
  [[-59.3, 16, 59.4], [-66, QUAY, 111]], [[0, 12, 59.4], [0, 1, 109]], [[59.3, 20, 59.4], [66, QUAY, 111]],
]
export const ZIPLINES: MapDef['ziplines'] = LINES.map(([[ax, ay, az], [bx, by, bz]]) => ({ a: { x: ax, y: ay + HANG, z: az }, b: { x: bx, y: by + HANG, z: bz } }))

/** From, to, and how high the arc goes. */
const THROWS: [P, P, number][] = [
  [[-66, G, -13], [-52, 16, -36], 24], [[66, G, -13], [52, 16, -36], 24],
  [[-44, QUAY, -113], [-53, 24, -97], 30], [[44, QUAY, -113], [53, 24, -97], 30],
  [[-112, QUAY, 88], [-97, 20, 57], 27], [[112, QUAY, 88], [97, 20, 57], 27],
  [[-38.6, 0, 18.6], [-40, 16, 39], 22], [[38.6, 0, 18.6], [36, 16, 37], 22],
  [[3, G, 12], [4, 12, 40], 18], [[-13, 12, 46], [-36, 16, 52], 22], [[0, G, 84.5], [0, 12, 50], 20],
  [[9, 16, -53], [40, 16, -38], 24], [[-9, 24, -39], [-36, 16, -36], 29],
  [[0, QUAY, -113], [0, 40, -86], 47],
]
function toss(from: P, to: P, apex: number): Vec3 {
  const g = PLAYER.gravity, up = Math.sqrt(2 * g * (apex - from[1])), time = up / g + Math.sqrt(2 * (apex - to[1]) / g)
  return { x: (to[0] - from[0]) / time, y: up, z: (to[2] - from[2]) / time }
}
export const PADS: MapDef['pads'] = THROWS.map(([from, to, apex]) => ({ pos: vec(from), radius: 1.3, vel: toss(from, to, apex) }))

export const VENTS: MapDef['vents'] = [
  // The market's extractor fan, straight up out of the tunnel
  { pos: { x: 0, y: 0, z: 22 }, radius: 1.8, top: 15 },
  // Lift shaft without a lift
  { pos: { x: -7, y: G, z: -93.6 }, radius: 1.8, top: 40 },
  // Slurp Tower's kitchen
  { pos: { x: 0, y: G, z: -44 }, radius: 1.8, top: 32 },
  // Soup of the day
  { pos: { x: 0, y: G + 0.4, z: 7 }, radius: 1.9, top: 27 },
  // Two leaky manholes
  { pos: { x: -62.5, y: G, z: 62.5 }, radius: 1.5, top: 17 }, { pos: { x: 62.5, y: G, z: 62.5 }, radius: 1.5, top: 21 },
]
