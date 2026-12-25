// Props made for the volcano map.
import type { Part, PropDef } from './def.ts'
import { box, gable, planParts, range, stairs, type Plan } from './build.ts'

type Wall = Plan['walls'][number]
/** One room, a door, and two windows to leave by. */
export const HUT: Plan = {
  walls: [
    { along: 'x', at: 2.85, from: -3.5, to: 3.5, y: 0, h: 3.4, t: 0.3, holes: [{ u: 0, w: 2.2, y: 0, h: 2.7 }] },
    { along: 'x', at: -2.85, from: -3.5, to: 3.5, y: 0, h: 3.4, t: 0.3, holes: [{ u: 1.2, w: 2, y: 0.8, h: 2 }] },
    ...[-3.35, 3.35].map((at): Wall => ({ along: 'z', at, from: -2.7, to: 2.7, y: 0, h: 3.4, t: 0.3, ...(at > 0 && { holes: [{ u: 0, w: 2, y: 0.8, h: 2 }] }) })),
  ],
  floors: [], stairs: [],
  roof: [box(-4, 4, 3.4, 3.7, -3.5, 3.5), ...gable('x', -4, 4, 3.5, 3.7, 2, 8)],
  things: { bunk: box(-3.1, -2.1, 0, 0.9, -2.6, -0.5), bar: box(-3.1, -1.7, 0, 1.1, 1.2, 1.9) },
}
/** A room on legs with doors front and back and a window at each end. */
export const STILTS: Plan = {
  walls: [
    ...[-2.9, 2.9].map((at): Wall => ({ along: 'z', at, from: -2.85, to: 2.85, y: 3, h: 3.3, t: 0.3, holes: [{ u: 0, w: 1.8, y: 0.8, h: 2 }] })),
    ...[-2.7, 2.7].map((at): Wall => ({ along: 'x', at, from: -2.75, to: 2.75, y: 3, h: 3.3, t: 0.3, holes: [{ u: 0, w: 3, y: 0, h: 2.8 }] })),
  ],
  floors: [box(-3.5, 3.5, 2.7, 3, -3.5, 3.5), ...[-2.9, 2.9].flatMap(x => [-2.9, 2.9].map(z => box(x - 0.25, x + 0.25, 0, 2.7, z - 0.25, z + 0.25)))],
  stairs: [],
  roof: [box(-3.5, 3.5, 6.3, 6.6, -3.5, 3.5), ...gable('x', -3.5, 3.5, 3.4, 6.6, 1.8, 7)],
  things: { chest: box(-2.7, -1.9, 3, 3.8, 1.4, 2.5) },
}
/** The village bar: open below, stairs up the side to a roofed terrace, and a very large face on top. */
export const BAR: Plan = {
  walls: [
    { along: 'x', at: -3.85, from: -4.5, to: 4.5, y: 0, h: 3.5, t: 0.3, holes: [{ u: 2.5, w: 2, y: 0, h: 2.8 }] },
    { along: 'z', at: -4.35, from: -3.7, to: 4, y: 0, h: 3.5, t: 0.3, holes: [{ u: 1, w: 2.2, y: 0.8, h: 2 }] },
    { along: 'x', at: 3.85, from: -4.2, to: 4.5, y: 0, h: 3.5, t: 0.3, holes: [{ u: -1, w: 3, y: 0, h: 2.9 }] },
  ],
  // The floor above, its rail and the posts of the roof.
  floors: [
    box(-4.5, 4.5, 3.5, 3.8, -4, 1.6), box(-4.5, 2.4, 3.5, 3.8, 1.6, 4), box(4.15, 4.45, 0, 3.5, -4, -3.7), box(4.15, 4.45, 0, 3.5, 3.7, 4),
    box(-4.5, 2.4, 3.8, 4.7, 3.85, 4), box(-4.5, 4.5, 3.8, 4.7, -4, -3.85), box(-4.5, -4.35, 3.8, 4.7, -3.85, 1),
    ...[-4.3, 4.3].flatMap(x => [-3.8, 1.4].map(z => box(x - 0.15, x + 0.15, 3.8, 7.2, z - 0.15, z + 0.15))),
  ],
  stairs: stairs('z', -2.6, 2.4, 2.8, 4.2, 0, 3.8, 8, 0.8),
  roof: [box(-4.9, 4.9, 7.2, 7.5, -4.4, 2), box(-1.6, 1.6, 7.5, 10.6, -1.8, -0.6)],
  things: { counter: box(-2.6, 1.2, 0, 1.1, -1.6, -0.9), shelf: box(-2.6, 1.2, 0, 2.2, -3.7, -3.2), table: box(-3.4, -2.2, 3.8, 4.6, -1.4, -0.2) },
}
export const LAB: Plan = {
  walls: [
    ...[-3.35, 3.35].map((at): Wall => ({ along: 'z', at, from: -2.5, to: 2.5, y: 0, h: 3.3, t: 0.3, holes: [{ u: 0, w: 1.8, y: 0.8, h: 2 }] })),
    ...[-2.35, 2.35].map((at): Wall => ({ along: 'x', at, from: -3.2, to: 3.2, y: 0, h: 3.3, t: 0.3, holes: [{ u: 0, w: 2.4, y: 0, h: 2.8 }] })),
  ],
  floors: [], stairs: [], roof: [box(-3.5, 3.5, 3.3, 3.7, -2.5, 2.5)],
  things: { desk: box(-3.1, -2.3, 0, 1, -2.1, -0.7), shelf: box(2.6, 3.15, 0, 2.2, 1, 2.1) },
}
/** Lower tier of the temple: a way through along Z, and a chamber on each side with its own window. */
export const TEMPLE: Plan = {
  walls: [
    ...[-5.6, 5.6].map((at): Wall => ({ along: 'x', at, from: -7, to: 7, y: 0, h: 3.5, t: 0.8, holes: [{ u: 0, w: 3, y: 0, h: 3.5 }, { u: -4.2, w: 2, y: 0.8, h: 2.1 }, { u: 4.2, w: 2, y: 0.8, h: 2.1 }] })),
    ...[-6.6, 6.6].map((at): Wall => ({ along: 'z', at, from: -5.2, to: 5.2, y: 0, h: 3.5, t: 0.8 })),
    ...[-1.8, 1.8].map((at): Wall => ({ along: 'z', at, from: -5.2, to: 5.2, y: 0, h: 3.5, t: 0.6, holes: [{ u: 0, w: 2.4, y: 0, h: 2.8 }] })),
  ],
  floors: [box(-7, 7, 3.5, 4.1, -6, 6), box(-4.8, 4.8, 4.1, 6, -4.3, 4.3), box(-3, 3, 6, 8, -2.8, 2.8)],
  // Fifteen steps, all the way up; hollow where they cross the chambers.
  stairs: range(15).flatMap(n => [-1, 1].map((s): Part => { const x = 11 - n * 0.533, y = (n + 1) * 0.533, low = x - 0.533 < 7 ? 3.6 : 0; return box(s > 0 ? x - 0.533 : -x, s > 0 ? x : 0.533 - x, Math.min(low, y - 0.5), y, -1.5, 1.5) })),
  roof: [],
  things: { jar: box(4.9, 5.7, 0, 1.2, -4.8, -4), jar2: box(-5.7, -4.9, 0, 1.2, 4, 4.8) },
}
/** Lamps on wires, crowns and canopies: nobody bumps into those. */
const lamp = (x: number, y: number, z: number): Part => box(x - 0.25, x + 0.25, y - 1.1, y, z - 0.25, z + 0.25)

export const VOLCANO_PROPS = {
  // Underground. A tube along Z, 6 m wide and 4.8 m high inside.
  tunnel: { size: [8, 6, 8], stand: true, solid: [...[-2.6, 2.6].map(z => box(-3, 3, 4.6, 4.8, z - 0.23, z + 0.23)), box(-3, -2.4, 4.4, 4.8, -4, 4), box(2.4, 3, 4.4, 4.8, -4, 4), [-3.5, 0, 0, 1, 6, 8], [3.5, 0, 0, 1, 6, 8], [0, 4.8, 0, 6, 1.2, 8]], soft: [box(-0.2, 0.2, 4.3, 4.8, -0.2, 0.2)] },
  // Rock lid: a cave ceiling below, open ground on top.
  cap: { size: [8, 6, 8], stand: true, solid: [[0, 0, 0, 8, 6, 8]] },
  // A cliff face with an angry stare. The tunnel is its mouth.
  mouth: { size: [16, 13, 4.6], stand: true, solid: [box(-8, -3, 0, 13, -2, 2.2), box(3, 8, 0, 13, -2, 2.2), box(-3, 3, 4.8, 13, -2, 2.2), box(-2.6, 2.6, 4.3, 4.8, 1.9, 2.25)] },
  // A face of rock with lava running down it, and ledges for the hook. Its front is -Z.
  lavafall: { size: [9, 34, 8], stand: true, solid: [box(-4.5, 4.5, 0, 34, -3.1, 4), ...[9.5, 21.5].map(y => box(-4.5, 4.5, y, y + 1.5, -4, -3.1))] },
  // Four steps winding up to a perch.
  basalt_a: { size: [4, 5.6, 4], stand: true, solid: [[1, 0, 1, 2, 1.4, 2], [1, 0, -1, 2, 2.8, 2], [-1, 0, -1, 2, 4.2, 2], [-1, 0, 1, 2, 5.6, 2]] },
  basalt_b: { size: [3, 1.5, 3], stand: true, solid: [[0, 0, 0, 2.8, 1.5, 2.8]] },
  ember_rock: { size: [3, 1.9, 2.8], stand: true, solid: [box(-1.35, 1.35, 0, 1.2, -1.2, 1.2), box(-1.25, 1.25, 1.2, 1.65, -1.1, 1.1), box(-0.6, 0.6, 1.65, 1.8, -0.6, 0.6)] },

  // The research platform.
  catwalk: { size: [3, 1.6, 8], stand: true, solid: [[0, 0, 0, 3, 0.3, 8]], soft: [box(-1.6, 1.6, 0.3, 1.6, -4, 4)] },
  trestle: { size: [3, 22, 3], stand: false, solid: [box(-1.3, 1.3, 21.6, 22, -1.3, 1.3), [0, 0, 0, 1, 22, 1]] },
  lab_deck: { size: [12, 1.6, 12], stand: true, solid: [[0, 0, 0, 12, 0.6, 12], [-4.4, 0.6, 5.85, 3.2, 1, 0.3], [4.4, 0.6, 5.85, 3.2, 1, 0.3], [-4.4, 0.6, -5.85, 3.2, 1, 0.3], [4.4, 0.6, -5.85, 3.2, 1, 0.3]] },
  // Doors on both long sides.
  lab: { size: [7.4, 4.2, 5.4], stand: true, solid: planParts(LAB), soft: [lamp(0, 3.3, 0)] },
  mast: { size: [2.4, 10, 2.4], stand: false, solid: [box(-0.3, 0.3, 0, 9.6, -0.3, 0.3)], soft: [box(-1.2, 1.2, 8, 10, -1.2, 1.2)] },

  // Cable car. Open front and back, side doors, a flat roof with a railing-free edge to fly off.
  station: { size: [14.6, 8.4, 9.8], stand: true, solid: [...[-2.2, 2.2].map(z => box(-6.6, 6.6, 4.72, 5, z - 0.12, z + 0.12)), [-6.8, 0, -2.75, 0.4, 5, 3.5], [-6.8, 0, 2.75, 0.4, 5, 3.5], [6.8, 0, -2.75, 0.4, 5, 3.5], [6.8, 0, 2.75, 0.4, 5, 3.5], [-6.8, 3, 0, 0.4, 2, 2], [6.8, 3, 0, 0.4, 2, 2], [0, 5, 0, 14, 0.6, 9], [0, 5.6, -2.6, 4.4, 2.8, 1.6], box(4.9, 6.3, 0, 1.1, -3.9, -3.1), box(-6.3, -5.5, 0, 0.6, 1.6, 4)], soft: [...[-4.45, 4.45].map(z => box(-7, 7, 4.5, 5.1, z - 0.1, z + 0.1)), box(-1.1, 1.1, 5.9, 8.1, -1.8, -1.5), lamp(-3, 5, 0), lamp(3, 5, 0)] },
  gondola: { size: [2.6, 3, 3.6], stand: true, solid: [box(-0.2, 0.2, 2.6, 2.95, -0.4, 0.4), [0, 0, 0, 2.4, 2.6, 3.4]] },
  // Two low steps under a cable end.
  zip_step: { size: [3, 1, 3], stand: true, solid: [[0, 0, 0, 3, 0.5, 3], [0, 0.5, 0, 2.2, 0.5, 2.2]] },

  // Jungle ruins.
  ruin_wall: { size: [6, 3, 1], stand: true, solid: [box(-0.2, 0.6, 1.3, 1.87, -0.4, 0.4), [-1.5, 0, 0, 3, 2.9, 0.9], [1.5, 0, 0, 3, 1.3, 0.9]] },
  ruin_arch: { size: [7, 5.6, 1.8], stand: true, solid: [...[-1.3, 1.3].map(x => box(x - 0.4, x + 0.4, 3.4, 4.05, -0.7, 0.7)), [-2.6, 0, 0, 1.8, 4, 1.6], [2.6, 0, 0, 1.8, 4, 1.6], [0, 4, 0, 7, 1.4, 1.6]], soft: [box(-1.7, -1.1, 2.7, 4.8, 0.8, 1), box(2.6, 3.2, 1.8, 4.1, 0.8, 1)] },
  pillar: { size: [1.6, 4.4, 1.6], stand: false, solid: [[0, 0, 0, 1.1, 4.2, 1.1]] },
  // Three tiers, a stair up each end along X, and a passage straight through along Z.
  temple: { size: [22, 8.6, 12.4], stand: true, solid: [...[-6, 6].map(z => box(-1.5, 1.5, 3.1, 3.5, z - 0.1, z + 0.1)), ...planParts(TEMPLE)] },
  idol: { size: [4, 6, 4], stand: true, solid: [box(-1.9, 1.9, 0, 0.7, -1.8, 1.8), box(-1.45, 1.45, 0.7, 4.8, -1.35, 1.45), box(-1.9, 1.9, 1.4, 3.8, -0.6, 0.6), box(-1.1, 1.1, 4.8, 5.8, -1, 1)] },

  // Beach villages.
  hut: { size: [8.4, 6.2, 7.4], stand: true, solid: [box(-4, 4, 5.7, 5.85, -0.17, 0.17), ...planParts(HUT)], soft: [...[-3.25, 3.25].map(z => box(-4.1, 4.1, 3, 3.6, z - 0.4, z + 0.4)), lamp(0, 3.4, 0)] },
  // A room on legs with doors front and back.
  stilt_hut: { size: [7.4, 8.8, 7.4], stand: true, solid: [box(-3.5, 3.5, 8.4, 8.55, -0.17, 0.17), ...[-2.9, 2.9].map(z => box(-3.2, 3.2, 2.5, 2.72, z - 0.12, z + 0.12)), ...planParts(STILTS)], soft: [...[-2.9, 2.9].map(z => box(-1.5, 1.5, 3.6, 5.9, z - 0.1, z + 0.1)), lamp(0, 6.3, 0)] },
  tiki_bar: { size: [10, 10.8, 9], stand: true, solid: planParts(BAR), soft: [lamp(-1, 3.5, 1), lamp(0, 7.2, -1)] },
  // A beam on two bamboo poles, to swing from.
  swing: { size: [11.4, 9.2, 1.2], stand: true, solid: [...[-5, 5].map(x => box(x - 0.25, x + 0.25, 0, 9, -0.25, 0.25)), box(-5.6, 5.6, 8.2, 8.6, -0.2, 0.2), box(-0.3, 0.3, 6.9, 7.6, -0.3, 0.3)], soft: [box(-0.2, 0.2, 7.5, 8.3, -0.2, 0.2)] },
  // Hot-spring hall: doors on all four sides, an opening in the roof over the pool.
  spa_house: { size: [16.6, 6.6, 12.6], stand: true, solid: [...[-6.12, 6.12].map(z => box(-8.2, 8.2, 4.42, 5.04, z - 0.15, z + 0.15)), ...[-8.08, 8.08].map(x => box(x - 0.15, x + 0.15, 4.42, 5.04, -6, 6)), 
    [-5, 0, 5.8, 6, 4.4, 0.4], [5, 0, 5.8, 6, 4.4, 0.4], [-5, 0, -5.8, 6, 4.4, 0.4], [5, 0, -5.8, 6, 4.4, 0.4],
    [-7.8, 0, -3.6, 0.4, 4.4, 4.4], [-7.8, 0, 3.6, 0.4, 4.4, 4.4], [7.8, 0, -3.6, 0.4, 4.4, 4.4], [7.8, 0, 3.6, 0.4, 4.4, 4.4],
    [-5.15, 4.4, 0, 5.7, 0.8, 12], [5.15, 4.4, 0, 5.7, 0.8, 12], [0, 4.4, -4.15, 4.6, 0.8, 3.7], [0, 4.4, 4.15, 4.6, 0.8, 3.7], [0, 5.2, 5.8, 5, 1.2, 0.3], box(-7, -4.4, 0, 1.1, 3.4, 4.2), box(4.6, 7.2, 0, 2.1, -5.4, -4.9), box(5.4, 7, 0, 0.6, 3.6, 4.4)], soft: [box(-2, 2, 3, 4.4, 5.7, 6.1), box(-2, 2, 3, 4.4, -6.1, -5.7), box(-8.1, -7.6, 3, 4.4, -1.4, 1.4), box(7.6, 8.1, 3, 4.4, -1.4, 1.4), lamp(-5, 4.4, 0), lamp(5, 4.4, 0)] },
  tub: { size: [3.4, 1.2, 3.4], stand: true, solid: [box(-1.1, 1.1, 0, 0.95, 1.2, 1.65), box(-1.1, 1.1, 0, 0.95, -1.65, -1.2), box(1.2, 1.65, 0, 0.95, -1.1, 1.1), box(-1.65, -1.2, 0, 0.95, -1.1, 1.1), ...[-1, 1].flatMap(x => [-1, 1].map(z => box(x * 1.15 - 0.25, x * 1.15 + 0.25, 0, 0.95, z * 1.15 - 0.25, z * 1.15 + 0.25)))], soft: [box(-1.3, 1.3, 0, 1.2, -1.3, 1.3)] },
  parasol: { size: [3.2, 3, 3.2], stand: false, solid: [[0, 0, 0, 0.3, 2.6, 0.3]], soft: [box(-1.6, 1.6, 2, 3, -1.6, 1.6)] },
  sunbed: { size: [1, 1, 2.2], stand: true, solid: [box(-0.45, 0.45, 0.5, 0.75, -1.05, -0.6), [0, 0, 0, 0.9, 0.5, 2.1]] },
  torch: { size: [0.6, 2.8, 0.6], stand: false, solid: [[0, 0, 0, 0.3, 2.4, 0.3]], soft: [box(-0.3, 0.3, 2, 2.8, -0.3, 0.3)] },
  warning: { size: [2.6, 2.4, 0.4], stand: false, solid: [box(-1.25, 1.25, 0.74, 2.24, -0.15, 0.15), ...[-0.9, 0.9].map(x => box(x - 0.1, x + 0.1, 0, 0.74, -0.16, -0.04))] },
  big_duck: { size: [5, 5.4, 6], stand: true, solid: [
    box(-0.6, 0.6, 3.2, 3.75, 2.2, 3), box(-0.15, 0.15, 5.1, 5.35, 0.6, 1.1), box(-0.5, 0.5, 2.6, 2.75, -2.6, -1.8),
    box(-1.6, 1.6, 0, 0.5, -2, 1.4), box(-0.9, 0.9, 0, 0.5, -2.4, 1.8), box(-1.9, 1.9, 0, 0.5, -0.9, 0.3), box(-1.8, 1.8, 0.5, 1.2, -2.5, 1.9), box(-2.3, 2.3, 0.5, 1.2, -1.4, 0.6), box(-0.7, 0.7, 0.5, 1.2, -2.8, 2.2), box(-1.8, 1.8, 1.2, 2, -2.5, 1.9), box(-2.4, 2.4, 1.2, 2, -1.6, 0.8), box(-0.8, 0.8, 1.2, 2, -2.8, 2.2), box(-1.5, 1.5, 2, 2.6, -2.1, 1.5), box(-2.2, 2.2, 2, 2.6, -1.2, 0.4), box(-0.8, 0.8, 2, 2.6, -2.9, 1.8), box(-0.7, 0.7, 2.6, 3.2, -0.9, 2.1), box(-1.1, 1.1, 2.6, 3.2, 0.4, 1.7), box(-0.9, 0.9, 2.6, 3.2, 0.2, 1.9), box(-0.4, 0.4, 2.6, 3.2, -1, 2.2), box(-1.2, 1.2, 3.2, 4.5, -0.1, 2.3), box(-1.4, 1.4, 3.2, 4.5, 0.5, 1.6), box(-0.5, 0.5, 3.2, 4.5, -0.4, 2.5), box(-0.9, 0.9, 4.5, 5.1, 0.1, 2), box(-1.1, 1.1, 4.5, 5.1, 0.5, 1.6), box(-0.4, 0.4, 4.5, 5.1, -0.1, 2.2)] },

  // Plants.
  jungle_tree: { size: [6.4, 10.2, 6.4], stand: false, solid: [[0, 0, 0, 1, 7, 1]], soft: [box(-3.3, 3.3, 5, 10.3, -3.3, 3.3)] },
  fern: { size: [2, 1.1, 2], stand: false, solid: [], soft: [box(-1, 1, 0, 1.2, -1, 1)] },
  dead_tree: { size: [3.4, 6, 3.4], stand: false, solid: [box(-0.3, 0.3, 0, 5.2, -0.3, 0.3), box(0.3, 1.3, 3.2, 3.6, -0.15, 0.15), box(-1.2, -0.3, 4.1, 4.5, -0.15, 0.15)], soft: [box(-1.8, 1.8, 3.6, 6.1, -1.7, 1.7)] },
} satisfies Record<string, PropDef>

export type VolcanoPropId = keyof typeof VOLCANO_PROPS
