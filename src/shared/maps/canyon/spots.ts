// Where players, buggies, pickups and goals go, and everything that throws people about.
// Written for the west side; the east gets the same spots turned half way round. `y` picks the floor: the highest one at or below it.
import type { PickupKind } from '../../types.ts'

/** x, z, floor, and the point the player faces. */
type Spot = [x: number, z: number, y: number, tx: number, tz: number]
const S = 21, M = 11, L = 4

/** Team 1 in Upper Crust; team 2 gets these turned round. */
export const TEAM_SPAWNS: Spot[] = [
  [-71, 24, S, -71, 9], [-74.5, 16.5, S, -66, 9], [-58, 27, S, -46, 27], [-72, -31, S, -60, -34], [-84, -24, S, -84, -10],
  [-77, -12, S, -62, -10], [-60, -58, S, -48, -50], [-46, -64, S, -40, -50], [-72, 44, S, -60, 40], [-48, 56, S, -40, 48],
]
/** Everyone for themselves. Each has a twin on the other side. */
export const FREE_SPAWNS: Spot[] = [
  [-35, 57, S, -30, 50], [-68, -48, S, -56, -50], [-94, 14, L + 14, -84, 9], [-49, -7, M, -42, -4], [-44, 33, M, -44, 20],
  [-98, -30, M, -98, -44], [-52, 91, M, -40, 90], [-17, -72, M, -17, -84], [-112, 12, L + 5, -104, 4], [-10, 47, L, -8, 36],
]
export const BUGGIES: [x: number, z: number, y: number, tx: number, tz: number][] = [[-80, 7, S, -70, 9], [-128, 24, L + 4, -131, 34], [-88, -91, M, -70, -90]]

export const PICKUPS: [PickupKind, number, number, number][] = [
  ['health', -50, 8, M], ['health', -30, -14, S], ['health', -9, 36, L], ['health', -56, 22, S], ['health', -99, 5, M], ['health', -58, -90, M],
  ['shotgun', -36.5, -8, M], ['shotgun', -52, 44, S],
  ['sniper', -73, -18, 33],
  // Out at the end of the boom, over a very long drop.
  ['blower', -5, -6.2, 30],
  // In the secret room.
  ['duck', -78, 33, 5],
]
/** On the axis, so there is only one of each: the derailed train, and the top of both arches. */
export const PRIZES: [PickupKind, number, number, number][] = [['rocket', 0, 1.6, 12], ['rocket', 0, -62, 30], ['rocket', 0, 62, 30]]

export const HILLS: [x: number, z: number, y: number, radius: number][] = [[0, 0, 12, 5], [0, -62, 30, 5], [0, 62, 30, 5], [-9, 36, L, 6], [9, -36, L, 6], [-47, 0, M, 6], [47, 0, M, 6]]
export const FLAG: [number, number, number] = [-62, 8, S]

/** Cable ends: x, z and the floor below. The east gets its own four. */
export const ZIPLINES: [a: [number, number, number], b: [number, number, number]][] = [
  // Tank deck, over the hotel and the canyon, into the other town.
  [[-66.6, -18.4, 33], [25.5, -37, S]],
  // Top of the arch, down the middle of the canyon to the river bank.
  [[2, -60.5, 30], [8, -12, L]],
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
  { at: [-99, -9, M], to: [-86, -10, S], rise: 13.5 },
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
