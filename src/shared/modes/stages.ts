// What happens on each map in the missions mode: four jobs and a giant duck. Places are [x, y, z] and snap to the closest floor.
import type { MapId } from '../types.ts'

export type Spot = [x: number, y: number, z: number]
export type Stage =
  /** Stand in a circle until it is yours. */
  | { kind: 'hold'; text: string; at: Spot; seconds: number }
  /** Bring all keys to `at`. */
  | { kind: 'keys'; text: string; at: Spot; keys: [Spot, Spot, Spot] }
  | { kind: 'defend'; text: string; at: Spot; seconds: number; /** Times as hard to break, where the land helps the ducks. */ sturdy?: number }
  /** The cart only rolls with friends beside it. */
  | { kind: 'escort'; text: string; from: Spot; at: Spot }
  | { kind: 'nest'; text: string; nests: Spot[] }
  | { kind: 'boss'; text: string; at: Spot; reach: number; climb?: { foot: Spot; top: Spot } }

/** Where the team begins, facing the first job, and the jobs in order. `tough` evens out how much the land helps the ducks. */
export const MISSIONS: Record<MapId, { start: Spot; tough: number; stages: Stage[] }> = {
  island: {
    start: [0, 2, 66],
    tough: 1,
    stages: [
      { kind: 'keys', text: 'Bring three winding keys to the crossroads', at: [0, 2, 36], keys: [[-56, 1, 8], [56, 1, 8], [0, 10, -10]] },
      { kind: 'defend', text: 'Guard the generator on the hill', at: [0, 10, -8], seconds: 130, sturdy: 2 },
      { kind: 'nest', text: 'Break the nests in the north', nests: [[-34, 3, -42], [28, 6, -52]] },
      { kind: 'escort', text: 'Walk the duck cart to the beach', from: [0, 2, -60], at: [4, 0, 62] },
      { kind: 'boss', text: 'Get the key on its back', at: [26, 1, 58], reach: 16 },
    ],
  },
  volcano: {
    start: [24, 1, 134],
    tough: 0.82,
    stages: [
      { kind: 'hold', text: 'Take back the Simmering Arms', at: [0, 2, 131], seconds: 105 },
      { kind: 'keys', text: 'Bring three winding keys to the cable car', at: [0, 32, 65], keys: [[38, 17, 82], [-38, 17, 82], [52, 19, 74]] },
      { kind: 'nest', text: 'Break the nests on the slope', nests: [[64, 3, 100], [100, 3, 64]] },
      { kind: 'defend', text: 'Guard the generator in Ashby', at: [134, 2, 4], seconds: 130, sturdy: 5 },
      { kind: 'boss', text: 'Dodge the lava eggs, get the key', at: [104, 6, 40], reach: 14 },
    ],
  },
  canyon: {
    start: [-68, 20, 41],
    tough: 1.12,
    stages: [
      { kind: 'hold', text: 'Clear the square of Upper Crust', at: [-57, 20, 14], seconds: 105 },
      { kind: 'keys', text: 'Bring three winding keys to the yacht club', at: [-109, 8, 44], keys: [[-47, 10, 0], [-97, 10, -32], [-73, 4, 32]] },
      { kind: 'nest', text: 'Break the nests under the cliffs', nests: [[-108, 9, -20], [-60, 10, -84]] },
      { kind: 'escort', text: 'Walk the duck cart to the river', from: [-40, 10, -88], at: [-12, -1, -130] },
      { kind: 'boss', text: 'Lead it into the rocks', at: [-12, -1, -140], reach: 26 },
    ],
  },
  city: {
    start: [0, 4, 24],
    tough: 1.25,
    stages: [
      { kind: 'defend', text: 'Guard the noodle generator', at: [0, 4, 0], seconds: 125, sturdy: 2.3 },
      { kind: 'keys', text: 'Bring three winding keys to the harbour', at: [0, 4, 80], keys: [[-44, 12, 44], [0, 12, 40], [44, 4, 44]] },
      { kind: 'escort', text: 'Walk the duck cart downtown', from: [22, 4, 74], at: [22, 4, -20] },
      { kind: 'nest', text: 'Break the nests at Someday Tower', nests: [[-22, 4, -66], [22, 4, -66]] },
      { kind: 'boss', text: 'Chase it off the hotel', at: [22, 4, -22], reach: 14, climb: { foot: [44, 4, -25], top: [44, 16, -37] } },
    ],
  },
}
