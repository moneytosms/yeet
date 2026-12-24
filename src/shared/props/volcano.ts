// Props made for the volcano map.
import type { PropDef } from './def.ts'

export const VOLCANO_PROPS = {
  // Underground. A tube along Z, 6 m wide and 4.8 m high inside.
  tunnel: { size: [8, 6, 8], stand: true, solid: [[-3.5, 0, 0, 1, 6, 8], [3.5, 0, 0, 1, 6, 8], [0, 4.8, 0, 6, 1.2, 8]] },
  // Rock lid: a cave ceiling below, open ground on top.
  cap: { size: [8, 6, 8], stand: true, solid: [[0, 0, 0, 8, 6, 8]] },
  // A cliff face with an angry stare. The tunnel is its mouth.
  mouth: { size: [16, 13, 4.6], stand: true, solid: [[-5.5, 0, 0, 5, 13, 4], [5.5, 0, 0, 5, 13, 4], [0, 4.8, 0, 6, 8.2, 4]] },
  // A face of rock with lava running down it, and ledges for the hook. Its front is -Z.
  lavafall: { size: [9, 34, 8], stand: true, solid: [[0, 0, 0.5, 9, 34, 7], [0, 10, -3.5, 9, 1, 1], [0, 22, -3.5, 9, 1, 1]] },
  // Four steps winding up to a perch.
  basalt_a: { size: [4, 5.6, 4], stand: true, solid: [[1, 0, 1, 2, 1.4, 2], [1, 0, -1, 2, 2.8, 2], [-1, 0, -1, 2, 4.2, 2], [-1, 0, 1, 2, 5.6, 2]] },
  basalt_b: { size: [3, 1.5, 3], stand: true, solid: [[0, 0, 0, 2.8, 1.5, 2.8]] },
  ember_rock: { size: [3, 1.9, 2.8], stand: true, solid: [[0, 0, 0, 2.8, 1.8, 2.4]] },

  // The research platform.
  catwalk: { size: [3, 1.6, 8], stand: true, solid: [[0, 0, 0, 3, 0.3, 8]] },
  trestle: { size: [3, 22, 3], stand: false, solid: [[0, 0, 0, 1, 22, 1]] },
  lab_deck: { size: [12, 1.6, 12], stand: true, solid: [[0, 0, 0, 12, 0.6, 12], [-4.4, 0.6, 5.85, 3.2, 1, 0.3], [4.4, 0.6, 5.85, 3.2, 1, 0.3], [-4.4, 0.6, -5.85, 3.2, 1, 0.3], [4.4, 0.6, -5.85, 3.2, 1, 0.3]] },
  // Doors on both long sides.
  lab: { size: [7, 3.8, 5], stand: true, solid: [[-3.35, 0, 0, 0.3, 3.2, 5], [3.35, 0, 0, 0.3, 3.2, 5], [-2.2, 0, 2.35, 2, 3.2, 0.3], [2.2, 0, 2.35, 2, 3.2, 0.3], [-2.2, 0, -2.35, 2, 3.2, 0.3], [2.2, 0, -2.35, 2, 3.2, 0.3], [0, 3.2, 0, 7, 0.4, 5]] },
  mast: { size: [2.4, 10, 2.4], stand: false, solid: [[0, 0, 0, 0.8, 10, 0.8]] },

  // Cable car. Open front and back, side doors, a flat roof with a railing-free edge to fly off.
  station: { size: [14.6, 8.4, 9.8], stand: true, solid: [[-6.8, 0, -2.75, 0.4, 5, 3.5], [-6.8, 0, 2.75, 0.4, 5, 3.5], [6.8, 0, -2.75, 0.4, 5, 3.5], [6.8, 0, 2.75, 0.4, 5, 3.5], [-6.8, 3, 0, 0.4, 2, 2], [6.8, 3, 0, 0.4, 2, 2], [0, 5, 0, 14, 0.6, 9], [0, 5.6, -2.6, 4.4, 2.8, 1.6]] },
  gondola: { size: [2.6, 3, 3.6], stand: true, solid: [[0, 0, 0, 2.4, 2.6, 3.4]] },
  // Two low steps under a cable end.
  zip_step: { size: [3, 1, 3], stand: true, solid: [[0, 0, 0, 3, 0.5, 3], [0, 0.5, 0, 2.2, 0.5, 2.2]] },

  // Jungle ruins.
  ruin_wall: { size: [6, 3, 1], stand: true, solid: [[-1.5, 0, 0, 3, 2.9, 0.9], [1.5, 0, 0, 3, 1.3, 0.9]] },
  ruin_arch: { size: [7, 5.6, 1.8], stand: true, solid: [[-2.6, 0, 0, 1.8, 4, 1.6], [2.6, 0, 0, 1.8, 4, 1.6], [0, 4, 0, 7, 1.4, 1.6]] },
  pillar: { size: [1.6, 4.4, 1.6], stand: false, solid: [[0, 0, 0, 1.1, 4.2, 1.1]] },
  // Three tiers, a stair up each end along X, and a passage straight through along Z.
  temple: { size: [22, 8.3, 12], stand: true, solid: [
    [-4.25, 0, 0, 5.5, 3.6, 12], [4.25, 0, 0, 5.5, 3.6, 12], [0, 2.9, 0, 3, 0.7, 12], [0, 3.6, 0, 9.6, 2, 8.6], [0, 5.6, 0, 6, 2, 5.6],
    ...Array.from({ length: 14 }, (_, n) => [-1, 1].map((s): [number, number, number, number, number, number] => [s * (10.72 - n * 0.56), 0, 0, 0.56, (n + 1) * 0.52, 3])).flat(),
  ] },
  idol: { size: [4, 6, 4], stand: true, solid: [[0, 0, 0, 3.8, 5.9, 3.6]] },

  // Beach villages.
  hut: { size: [8.4, 6, 7.4], stand: true, solid: [[-3.35, 0, 0, 0.3, 3, 6], [3.35, 0, 0, 0.3, 3, 6], [0, 0, -2.85, 7, 3, 0.3], [-2.4, 0, 2.85, 2.2, 3, 0.3], [2.4, 0, 2.85, 2.2, 3, 0.3], [0, 3, 0, 8, 1.2, 7], [0, 4.2, 0, 5, 1.2, 4]] },
  // A room on legs with doors front and back.
  stilt_hut: { size: [7.4, 7.4, 7.4], stand: true, solid: [[-2.9, 0, -2.9, 0.5, 3, 0.5], [2.9, 0, -2.9, 0.5, 3, 0.5], [-2.9, 0, 2.9, 0.5, 3, 0.5], [2.9, 0, 2.9, 0.5, 3, 0.5], [0, 2.7, 0, 7, 0.3, 7], [-2.9, 3, 0, 0.3, 2.8, 5], [2.9, 3, 0, 0.3, 2.8, 5], [0, 5.8, 0, 7, 0.8, 7]] },
  // Hot-spring hall: doors on all four sides, an opening in the roof over the pool.
  spa_house: { size: [16.6, 6.6, 12.6], stand: true, solid: [
    [-5, 0, 5.8, 6, 4.4, 0.4], [5, 0, 5.8, 6, 4.4, 0.4], [-5, 0, -5.8, 6, 4.4, 0.4], [5, 0, -5.8, 6, 4.4, 0.4],
    [-7.8, 0, -3.6, 0.4, 4.4, 4.4], [-7.8, 0, 3.6, 0.4, 4.4, 4.4], [7.8, 0, -3.6, 0.4, 4.4, 4.4], [7.8, 0, 3.6, 0.4, 4.4, 4.4],
    [-5.15, 4.4, 0, 5.7, 0.8, 12], [5.15, 4.4, 0, 5.7, 0.8, 12], [0, 4.4, -4.15, 4.6, 0.8, 3.7], [0, 4.4, 4.15, 4.6, 0.8, 3.7], [0, 5.2, 5.8, 5, 1.2, 0.3]] },
  tub: { size: [3.4, 1.2, 3.4], stand: true, solid: [[0, 0, 1.5, 3.4, 0.95, 0.4], [0, 0, -1.5, 3.4, 0.95, 0.4], [1.5, 0, 0, 0.4, 0.95, 2.6], [-1.5, 0, 0, 0.4, 0.95, 2.6]] },
  parasol: { size: [3.2, 3, 3.2], stand: false, solid: [[0, 0, 0, 0.3, 2.6, 0.3]] },
  sunbed: { size: [1, 1, 2.2], stand: true, solid: [[0, 0, 0, 0.9, 0.5, 2.1]] },
  torch: { size: [0.6, 2.8, 0.6], stand: false, solid: [[0, 0, 0, 0.3, 2.4, 0.3]] },
  warning: { size: [2.6, 2.4, 0.4], stand: false, solid: [[0, 0, 0, 2.4, 2.2, 0.3]] },
  big_duck: { size: [5, 5.4, 6], stand: true, solid: [[0, 0, -0.4, 4.4, 2.8, 5], [0, 2.8, 1, 2.6, 2.4, 2.6]] },

  // Plants.
  jungle_tree: { size: [6.4, 10.2, 6.4], stand: false, solid: [[0, 0, 0, 1, 7, 1]] },
  fern: { size: [2, 1.1, 2], stand: false, solid: [] },
  dead_tree: { size: [3.4, 6, 3.4], stand: false, solid: [[0, 0, 0, 0.6, 5, 0.6]] },
} satisfies Record<string, PropDef>

export type VolcanoPropId = keyof typeof VOLCANO_PROPS
