// Where players, buggies, pickups and goals go. Heights are filled in by map.ts.
import type { PickupKind, Team } from '../types.ts'

/** x, z, and the point the player faces. */
type SpawnSpot = [number, number, number, number]
const TOWN: SpawnSpot[] = [
  [-74, 30, -82, 22], [-80, 4, -86, -6], [-80, 22, -86, 12], [-80, 28, -83, 16], [-64, 32, -70, 42], [-84, 10, -84, -2],
  [-70, -14, -67, -26], [-84, -2, -81, -14],
]
const YARD: SpawnSpot[] = [
  [74, -6, 64, 0], [78, 18, 90, 15], [78, 28, 75, 40], [72, 20, 62, 14], [84, 16, 84, 4], [82, 22, 82, 10],
  [82, -4, 74, 4], [84, 2, 81, -10],
]
const FREE: SpawnSpot[] = [
  [-54, -36, -60, -26], [-34, -64, -24, -58], [-26, -22, -29, -10], [12, -72, 24, -72], [34, -62, 44, -56], [72, -34, 66, -44],
  [22, -24, 28, -14], [26, 20, 18, 28], [-32, 10, -32, -2], [-54, 60, -48, 50], [-22, 78, -12, 72], [52, 54, 40, 51],
  [22, 70, 22, 58], [-58, -24, -46, -21], [42, 38, 30, 35], [-6, -36, -12, -46],
]
export const SPAWNS: { at: SpawnSpot; team: Team }[] =
  [...TOWN.map(at => ({ at, team: 1 as Team })), ...YARD.map(at => ({ at, team: 2 as Team })), ...FREE.map(at => ({ at, team: 0 as Team }))]

export const BUGGIES: SpawnSpot[] = [[-44, 21, -43, 10], [60, 22, 60, 0], [-6, -60, 10, -60], [-8, 57, -20, 57], [8, 36, 22, 33]]


export const PICKUPS: [PickupKind, number, number][] = [
  ['rocket', 0, -19], ['rocket', -6, 92],
  ['sniper', 41, -53], ['sniper', -50, -47],
  ['shotgun', -53, 7], ['smg', 63.5, 12], ['shotgun', -9, 28], ['lmg', -28, -8], ['burst', 33, 47],
  ['health', -73, 22], ['health', 81.5, 9], ['health', 0, -71], ['health', -32, -39], ['health', 15, 66], ['health', 28, 46], ['health', 24, -34],
]
export const HILLS: [number, number, number][] = [[0, -8, 6], [0, -64, 6], [0, 36, 6], [3, 71, 6]]
export const FLAGS: [number, number][] = [[-67, 8], [71, 8]]
