// Where players, buggies, pickups and goals go, and everything that throws people about.
// Written for the west side; the east gets the same spots turned half way round. `y` picks the floor: the highest one at or below it.
import type { PickupKind } from '../../types.ts'

/** x, z, floor, and the point the player faces. */
type Spot = [x: number, z: number, y: number, tx: number, tz: number]
const S = 21, M = 11, L = 4

/** Team 1 in Upper Crust; team 2 gets these turned round. */
export const TEAM_SPAWNS: Spot[] = [
  [-65, 19, S, -62, 26], [-74, 7, S, -67, 10], [-57, 26, S, -49, 26], [-77, -31, S, -72, -30], [-90, -17, S, -90, -8],
  [-82, -20, S, -82, -8], [-60, -55, S, -54, -49], [-88, -31, S, -80, -30], [-68, 41, S, -60, 41], [-49, 59, S, -49, 67],
]
/** Everyone for themselves. Each has a twin on the other side. */
export const FREE_SPAWNS: Spot[] = [
  [-33, 60, S, -25, 60], [-70, -48, S, -63, -45], [-100, 12, M, -106, 18], [-50, -7, M, -42, -7], [-44, 33, M, -36, 33],
  [-97, -32, M, -100, -25], [-52, 91, M, -44, 91], [-16, -74, M, -8, -74], [-110, -44, L + 4, -110, -36], [-17, 9, L, -9, 9],
]
export const BUGGIES: [x: number, z: number, y: number, tx: number, tz: number][] = [[-80, 7, S, -70, 9], [-128, 24, L + 4, -131, 34], [-88, -91, M, -70, -90]]

export const PICKUPS: [PickupKind, number, number, number][] = [
  ['health', -50, 8, M], ['health', -30, -14, S], ['health', -78, 21.6, S], ['health', -99, 5, M], ['health', -58, -90, M],
  ['shotgun', -36.5, -8, M], ['burst', -56, 46, S], ['lmg', -61, -87, M],
  // Upstairs, and up in the hay: worth climbing for.
  ['health', -57, 21, S + 5], ['shotgun', -29.5, 44.5, S + 5], ['health', -85.5, -16, S + 4],
  ['sniper', -73, -18, 33],
  // Out at the end of the boom, over a very long drop.
  ['blower', -5, -6.2, 30],
  // In the secret room.
  ['duck', -78, 33, 5],
]
/** On the axis, so there is only one of each: the derailed train, and the top of both arches. */
export const PRIZES: [PickupKind, number, number, number][] = [['rocket', 0, 1.6, 12], ['rocket', 0, -62, 30], ['rocket', 0, 62, 30]]

export const HILLS: [x: number, z: number, y: number, radius: number][] = [[0, 1.6, 12, 5], [0, -62, 30, 5], [0, 62, 30, 5], [-9, 36, L, 6], [9, -36, L, 6], [-47, 0, M, 6], [47, 0, M, 6]]
export const FLAG: [number, number, number] = [-62, 8, S]

/** Cable ends: x, z and the floor below. The east gets its own four. */
export const ZIPLINES: [a: [number, number, number], b: [number, number, number]][] = [
  // Tank deck, over the hotel and the canyon, into the other town.
  [[-66.6, -18.4, 33], [25.5, -37, S]],
  // Top of the arch, down the middle of the canyon to the river bank.
  [[2, -60.5, 30], [8, -14, L]],
  // Hotel roof to the far ledge.
  [[-24.5, -18.5, 30], [16.6, -39, M]],
  // Out of the back of town to the buggies.
  [[-94.7, -14, S], [-126, -26, L + 4]],
]
/** Take-off, and where it should land. `rise` is the top of the flight above the take-off. */
export const PADS: { at: [number, number, number]; to: [number, number, number]; rise: number }[] = [
  // River bank to the rim.
  { at: [-9, -18, L], to: [-28, -26, S], rise: 22.5 },
  // Back shelf to the edge of town.
  { at: [-103, -9, M], to: [-86, -10, S], rise: 14 },
  // Straight across, uninvited.
  { at: [-22.6, 40, S], to: [26, 38, S], rise: 14 },
  // Street to the hotel roof.
  { at: [-40, -21, S], to: [-30, -16, 30], rise: 11.5 },
  // Shelf under the arch, up to the start of it.
  { at: [-20, -76, M], to: [-25, -61, S], rise: 13 },
  // Desert to the shelf.
  { at: [-118, -40, L + 3], to: [-99, -40, M], rise: 11 },
]
/** x, z, floor, top. */
export const VENTS: [number, number, number, number][] = [[-42.5, 0, M, 25], [-73, 0, M, 24.5], [-76.5, 32, 5, 24]]
