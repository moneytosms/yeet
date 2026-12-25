// Where players, buggies, pickups and goals go.
import type { PickupKind, Team } from '../../types.ts'
/** x, floor height, z, and the point to face. */
export type Spot = [x: number, y: number, z: number, faceX: number, faceZ: number]
/** Team 1 starts west, team 2 in the same places mirrored. All out of sight of the other side and of the streets. */
export const HOME: Spot[] = [
  [-94, 8, -57, -99, -59], [-98, 12, -6, -96, -11], [-88, 4, 38, -88, 43], [-88, 4, 9, -88, 4], [-88, 4, 57, -88, 52], [-88, 4, -39, -88, -44], [-76, 8, 34, -71, 38], [-108, 1, 39, -108, 44],
]
export const FREE: Spot[] = [
  [94, 12, -102, 99, -100], [-100, 12, -101, -105, -99], [48, 20, -97, 52, -101], [-56, 16, -101, -53, -106], [-38, 8, -81, -38, -76], [31, 12, -82, 34, -76], [57, 8, 5, 59, 10], [56, 8, 49, 56, 54],
  [-13, 8, -4, -9, -8], [-8, 8, -50, -10, -55], [-44, 4, -7, -44, -12], [58, 8, 79, 56, 74], [-46, 8, -54, -44, -49], [14, 8, -38.6, 10, -33], [-96, 4, 92, -92, 97], [37, 12, -54, 37, -49],
]
export const SPAWNS: { at: Spot; team: Team }[] = [
  ...HOME.map(at => ({ at, team: 1 as Team })), ...HOME.map(([x, y, z, i, j]) => ({ at: [-x, y, z, -i, j] as Spot, team: 2 as Team })), ...FREE.map(at => ({ at, team: 0 as Team })),
]
export const BUGGIES: Spot[] = [[-66, 4, -44, -66, 0], [66, 4, -44, 66, 0], [-107.5, 1, 30, -107.5, 60], [107.5, 1, 30, 107.5, 60], [-50, 16, 40, 0, 40], [0, 1, -107.5, 40, -107.5]]
export const PICKUPS: [PickupKind, number, number, number][] = [
  // Toys, all somewhere you might regret: the tip of the crane, the karaoke stage, the shrine, the pool, two bare roofs
  ['rocket', 48, 40, -74.5], ['rocket', -4, 8, 47], ['duck', 3, 0, 37], ['duck', 39, 16.25, -51], ['blower', 0, 40, -84], ['blower', -49, 16, -38],
  ['sniper', -9, 32, -50], ['sniper', -34, 16, 57], ['sniper', 0, 1.05, 119],
  ['smg', -53, 4.15, 9], ['smg', 53, 4.15, 9], ['shotgun', 0, 20, -80], ['shotgun', -20, 0, 21], ['lmg', -41, 8, -45], ['burst', 6, 24, -34],
  ['health', -79, 4.15, -36], ['health', 79, 4.15, -36], ['health', -97, 4.15, 35], ['health', 97, 4.15, 35], ['health', -9, 12, -10], ['health', 9, 24, -34], ['health', 24, 0, 21], ['health', -44, 8, -46],
  ['health', 44, 8, -45], ['health', 0, 4, 83], ['health', -53, 4.15, -97], ['health', 53, 4.15, -97], ['health', 44, 1, 113],
]
export const HILLS: [number, number, number, number][] = [[0, 4, 1, 7], [-43, 16, -34, 7], [43, 16, -34, 7], [0, 20, -81, 7], [0, 12, 46, 7], [-10, 0, 22, 5]]
export const FLAGS: [[number, number, number], [number, number, number]] = [[-79, 4, -9], [79, 4, -9]]
export const PLACES: [string, number, number, number, number][] = [
  ['The Slurp Exchange', 0, 4, 2, 16], ['Someday Tower', 0, 4, -86, 16], ['Hotel Quack', 44, 16, -39, 17], ['Gutterball Heights', -44, 16, -39, 17], ['Karaoke Regrets', 0, 12, 46, 17],
  ['Where Did We Park', -44, 16, 46, 17], ['Sock Row', -88, 4, -88, 18], ['Rent Is Due', 88, 4, -88, 18], ['Overtime Offices', -88, 4, -46, 18], ['Upper Management', 44, 4, 46, 18],
  ['The Soggy Bit', 10, 0, 22, 14], ['Fishy Business', 0, 4, 81, 16], ['Slurp Tower', -9, 32, -50, 12],
]
