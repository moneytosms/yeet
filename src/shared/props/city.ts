// Props made for the city map. Buildings are stacks of 4 m storeys: each has walls, a slab on top and stairs along its back wall.
import { CITY_PLANS } from './city-plans.ts'
import type { Part, PropDef } from './def.ts'
import { planDef, round } from './plan.ts'

const SLAB = 0.4
/** Seven thin treads from `from`, rising 4 m along +X (or -Z). The slab at the top is the eighth. */
const treads = (from: number, at: number, run: number, width: number, along: 'x' | 'z' = 'x'): Part[] =>
  Array.from({ length: 7 }, (_, n) => along === 'x' ? [from + run * (n + 0.5), n * 0.5, at, run, 0.5, width] : [at, n * 0.5, from - run * (n + 0.5), width, 0.5, run])

const H = 3.6
const mass = (h: number): PropDef => ({ size: [14, h, 14], stand: true, solid: [[0, 0, 0, 14, h, 14]] })
const board: PropDef = { size: [14, 7, 2.4], stand: true, solid: [[0, 1.4, -0.6, 14, 5.6, 0.8], [0, 1.4, 0.5, 14, 0.4, 1.4], [-5, 0, -0.6, 0.6, 1.4, 0.8], [5, 0, -0.6, 0.6, 1.4, 0.8]] }
const stall: PropDef = { size: [4, 3.4, 3], stand: true, solid: [[0, 0, 1.1, 4, 1.1, 0.6], [0, 0, -1.3, 4, 2.6, 0.4], [0, 2.6, 0, 4, 0.4, 3]] }
const neon: PropDef = { size: [0.6, 7, 2.6], stand: false, solid: [[0, 0, 0, 0.6, 7, 2.6]] }

export const CITY_PROPS = {
  ...Object.fromEntries(Object.entries(CITY_PLANS).map(([id, plan]) => [id, planDef(plan)])) as Record<keyof typeof CITY_PLANS, PropDef>,
  // The few that stay shut: shutters and boards from top to bottom.
  city_base: mass(4), city_mass_a: mass(8),
  // One floor of the tower that will be finished someday: open sides, wide stairs and a lift shaft without a lift.
  city_frame: {
    size: [20, 5, 20], stand: true, solid: [
      ...[-9.5, 9.5].flatMap(x => [-9.5, 9.5].map(z => [x, 0, z, 1, H, 1] as Part)), ...treads(0, -8, 0.9, 4),
      [0, H, 2, 20, SLAB, 16], [-9.5, H, -8, 1, SLAB, 4], [-2.15, H, -8, 5.7, SLAB, 4], [8.15, H, -8, 3.7, SLAB, 4],
      // Along the stairs, so nobody hops off half way and meets the flight above.
      [3.05, 4, -5.9, 4.7, 1, 0.2],
    ],
  },
  // Car park floor. The ramp climbs along the front, wide enough for a buggy.
  city_park: {
    size: [32, 5.2, 32], stand: true, solid: [
      ...[-9, 9].flatMap(x => [-10, 5].map(z => [x, 0, z, 0.8, H, 0.8] as Part)), ...[-15.6, 15.6].map(x => [x, 0, 15.6, 0.8, H, 0.8] as Part), ...[-15.6, 15.6].map(x => [x, 0, -15.6, 0.8, H, 0.8] as Part),
      ...Array.from({ length: 7 }, (_, n) => [-8 + 1.7 * (n + 0.5), n * 0.5, 12.8, 1.7, 0.5, 6.4] as Part),
      [0, H, -3.2, 32, SLAB, 25.6], [-10.5, H, 12.8, 11, SLAB, 6.4], [9.95, H, 12.8, 12.1, SLAB, 6.4],
      [-9, 4, -15.8, 10, 1.2, 0.4], [1.5, 4, -15.8, 8, 1.2, 0.4], [-15.8, 4, -1, 0.4, 1.2, 12], [15.8, 4, -11.5, 0.4, 1.2, 8],
    ],
  },
  // Outside stairs, 4 m up towards -Z.
  city_escape: { size: [2, 4, 8], stand: true, solid: [...treads(4, 0, 0.9, 2, 'z'), [0, H, -3.15, 2, SLAB, 1.7]] },
  city_skybridge: { size: [3, 1.6, 12], stand: true, solid: [[0, 0, 0, 3, 0.5, 12], [-1.4, 0.5, 0, 0.2, 1, 12], [1.4, 0.5, 0, 0.2, 1, 12]] },
  // Across an alley, roof to roof.
  city_plank: { size: [4.4, 0.3, 1.6], stand: true, solid: [[0, 0, 0, 4.4, 0.3, 1.6]] },
  city_deck: { size: [13, 0.5, 14], stand: true, solid: [[0, 0, 0, 13, 0.5, 14]] },
  // Billboards: a catwalk in front, and a top edge wide enough to run along.
  city_board_a: board, city_board_b: board, city_board_c: board,
  city_duck: {
    size: [6, 7.5, 8], stand: true, solid: [
      // Body and head, slice by slice, along the outline the model is turned from.
      ...Array.from({ length: 10 }, (_, n) => round(0, n * 0.35, -0.4, [2.5, 2.72, 2.92, 2.97, 3, 2.95, 2.8, 2.6, 2.3, 1.95][n], 0.35)).flat(), ...round(0, 3.5, -0.4, 1.2, 0.2),
      ...Array.from({ length: 10 }, (_, n) => round(0, 3.4 + n * 0.4, 1.2, 1.95 * Math.sqrt(1 - ((n - 4.5) / 5.2) ** 2), 0.4)).flat(),
      [0, 2.5, -2.7, 1.8, 0.8, 0.8], [0, 3, -3.3, 1.8, 0.5, 0.9], [0, 4.7, 3.3, 2, 0.7, 1.4],
    ],
  },
  city_pool: { size: [14, 0.5, 14], stand: true, solid: [[0, 0, 0, 14, 0.25, 14], [-6.6, 0, 0, 0.8, 0.5, 14], [6.6, 0, 0, 0.8, 0.5, 14], [0, 0, -6.6, 12.4, 0.5, 0.8], [0, 0, 6.6, 12.4, 0.5, 0.8]] },
  city_lane: { size: [5, 0.3, 20], stand: true, solid: [[0, 0, 0, 5, 0.3, 20]] },
  city_pin: { size: [1.2, 2.8, 1.2], stand: true, solid: [[0, 0, 0, 1, 2.8, 1]] },
  city_ball: { size: [2.4, 2.4, 2.4], stand: true, solid: [[0, 0.3, 0, 2.2, 1.8, 1.3], [0, 0.3, 0, 1.3, 1.8, 2.2], [0, 0, 0, 1.3, 2.4, 1.3]] },
  city_stall_a: stall, city_stall_b: stall,
  // Cloth roof you can run over.
  city_canopy: { size: [8, 4, 6], stand: true, solid: [[0, 3.5, 0, 8, 0.4, 6], ...[-3.8, 3.8].flatMap(x => [-2.8, 2.8].map(z => [x, 0, z, 0.16, 3.5, 0.16] as Part))] },
  // Big enough to climb into. The steam does the rest.
  city_bowl: { size: [6, 3.6, 6], stand: true, solid: [[0, 0, 0, 4.4, 0.4, 4.4], ...Array.from({ length: 24 }, (_, n) => [Math.sin(n * Math.PI / 12) * 2.66, 0, Math.cos(n * Math.PI / 12) * 2.66, 0.62, 1.3, 0.62] as Part)], soft: [[0.8, 0.4, 2.3, 1.4, 3.3, 2]] },
  city_neon_a: neon, city_neon_b: neon, city_neon_c: neon,
  city_lamp: { size: [2.4, 6.4, 0.6], stand: false, solid: [[-0.9, 0, 0, 0.3, 6.2, 0.3]], soft: [[0.15, 6.05, 0, 2.1, 0.3, 0.4]] },
  city_ac: { size: [2.4, 1.4, 1.4], stand: true, solid: [[0, 0, 0, 2.4, 1.4, 1.4]] },
  city_tank: { size: [3.4, 6, 3.4], stand: true, solid: [[0, 1.8, 0, 3.1, 3.5, 1.5], [0, 1.8, 0, 1.5, 3.5, 3.1], [0, 1.8, 0, 2.4, 3.7, 2.4], [0, 5.4, 0, 1, 0.5, 1], ...[-1, 1].flatMap(x => [-1, 1].map(z => [x, 0, z, 0.24, 1.8, 0.24] as Part)), [0, 0.8, 0, 2.2, 0.2, 0.2], [0, 0.8, 0, 0.2, 0.2, 2.2]] },
  city_skylight: { size: [4, 1, 2.6], stand: true, solid: [[0, 0, 0, 4, 1, 2.6]] },
  // Roof edges: low walls with gaps to jump through. Keeps the stairs along the back clear.
  city_edge_a: { size: [14, 1, 14], stand: true, solid: [[-4.6, 0, 6.85, 4.8, 1, 0.3], [-6.85, 0, 1.5, 0.3, 1, 4], [6.85, 0, -2.5, 0.3, 1, 5], [0, 0, -6.85, 9, 1, 0.3]] },
  city_edge_b: { size: [14, 1.5, 14], stand: true, solid: [[4, 0, 6.85, 6, 1, 0.3], [-4, 0, -6.85, 6, 1, 0.3], [3.6, 0, -1, 2.2, 1.4, 1.4], [-2.6, 0, 1.8, 1.4, 1.4, 2.2]] },
  city_laundry: { size: [8, 2.8, 0.6], stand: false, solid: [[-3.9, 0, 0, 0.2, 2.8, 0.2], [3.9, 0, 0, 0.2, 2.8, 0.2]], soft: [[0, 0, 0, 8, 2.8, 0.8]] },
  city_taxi: { size: [2, 1.7, 4.4], stand: true, solid: [[0, 0, 0, 2, 0.95, 4.4], [0, 0.95, -0.3, 1.8, 0.75, 2.2]] },
  city_bus: { size: [2.8, 3.2, 10], stand: true, solid: [[0, 0, 0, 2.8, 3.2, 10]] },
  city_vending: { size: [1.4, 2.1, 1], stand: true, solid: [[0, 0, 0, 1.4, 2.1, 1]] },
  city_dumpster: { size: [2.6, 1.4, 1.5], stand: true, solid: [[0, 0, 0, 2.6, 1.4, 1.5]] },
  city_planter: { size: [4, 2, 1.4], stand: true, solid: [[0, 0, 0, 4, 1, 1.4]], soft: [[0, 1, 0, 4, 1, 1.5]] },
  // Paper. Walk through it.
  city_poster: { size: [3.6, 3.5, 0.3], stand: false, solid: [], soft: [[0, 0, 0, 3.6, 3.5, 0.3]] },
  // He has been waiting for you.
  city_idol: { size: [2.4, 3, 2.4], stand: true, solid: [[0, 0, 0, 2.2, 0.9, 2.2], [0, 0.9, -0.1, 1.4, 1, 1.4], [0, 1.9, 0.35, 0.95, 1, 1.3]] },
  city_duckling: { size: [0.8, 0.9, 1], stand: false, solid: [[0, 0, 0, 0.6, 0.85, 0.75]] },
  city_mast: { size: [2, 9, 2], stand: true, solid: [[0, 0, 0, 2, 9, 2]] },
  // Crane arm along X. The walkway is its top.
  city_jib: { size: [58, 7, 2.4], stand: true, solid: [[0, 0, 0, 58, 1, 1.8], [-26, -0, 0, 4, 2.6, 2.4], [-15, 1, 0, 2, 5, 1.8], [-15, 6, 0, 0.5, 1, 0.5]], soft: [[3, 1, 0, 34, 6, 1.2], [-21, 1, 0, 12, 6, 1.2]] },
} satisfies Record<string, PropDef>

export type CityPropId = keyof typeof CITY_PROPS
