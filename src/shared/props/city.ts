// Props made for the city map. Buildings are stacks of 4 m storeys: each has walls, a slab on top and stairs along its back wall.
import type { Part, PropDef } from './def.ts'

const SLAB = 0.4
/** Seven thin treads from `from`, rising 4 m along +X (or -Z). The slab at the top is the eighth. */
const treads = (from: number, at: number, run: number, width: number, along: 'x' | 'z' = 'x'): Part[] =>
  Array.from({ length: 7 }, (_, n) => along === 'x' ? [from + run * (n + 0.5), n * 0.5, at, run, 0.5, width] : [at, n * 0.5, from - run * (n + 0.5), width, 0.5, run])

const storey = (...walls: Part[]): PropDef => ({
  size: [14, 4, 14], stand: true, solid: [[0, 0, -6.8, 14, 4, 0.4], ...walls, ...treads(-4.5, -5.6, 0.9, 2), [0, 4 - SLAB, 1.2, 14, SLAB, 11.6], [-5.45, 4 - SLAB, -5.7, 3.1, SLAB, 2.2], [4.4, 4 - SLAB, -5.7, 5.2, SLAB, 2.2]],
})
const X = 6.8, W = 0.4, H = 3.6
const mass = (h: number): PropDef => ({ size: [14, h, 14], stand: true, solid: [[0, 0, 0, 14, h, 14]] })
const board: PropDef = { size: [14, 7, 2.4], stand: true, solid: [[0, 1.4, -0.6, 14, 5.6, 0.8], [0, 1.4, 0.5, 14, 0.4, 1.4], [-5, 0, -0.6, 0.6, 1.4, 0.8], [5, 0, -0.6, 0.6, 1.4, 0.8]] }
const stall: PropDef = { size: [4, 3.4, 3], stand: true, solid: [[0, 0, 1.1, 4, 1.1, 0.6], [0, 0, -1.3, 4, 2.6, 0.4], [0, 2.6, 0, 4, 0.4, 3]] }
const neon: PropDef = { size: [0.6, 7, 2.6], stand: false, solid: [[0, 0, 0, 0.6, 7, 2.6]] }

export const CITY_PROPS = {
  // Ground floor: wide shop front, doors on both sides.
  city_shop: storey([-5.5, 0, X, 3, H, W], [5.5, 0, X, 3, H, W], [-X, 0, -3.3, W, H, 6.6], [X, 0, -3.3, W, H, 6.6]),
  // Flats: low sills, so every window is a way out.
  city_flat_a: storey([0, 0, X, 14, 0.5, W], [-6, 0.5, X, 2, H - 0.5, W], [0, 0.5, X, 2, H - 0.5, W], [6, 0.5, X, 2, H - 0.5, W], [-X, 0, -2.8, W, H, 7.6], [X, 0, 0, W, H, 13.2]),
  city_flat_b: storey([-5.5, 0, X, 3, H, W], [5.5, 0, X, 3, H, W], [X, 0, -2.8, W, H, 7.6], [-X, 0, 0, W, H, 13.2]),
  // Something large came through here: no front wall to speak of and a hole in the floor above.
  city_flat_x: {
    size: [14, 4, 14], stand: true, solid: [
      [0, 0, -6.8, 14, 4, 0.4], [-4.5, 0, X, 5, H, W], [-X, 0, -3.8, W, H, 5.6], [X, 0, -1, W, H, 11.2], ...treads(-4.5, -5.6, 0.9, 2),
      [-5.45, H, -5.7, 3.1, SLAB, 2.2], [4.4, H, -5.7, 5.2, SLAB, 2.2], [0, H, -2.8, 14, SLAB, 3.6], [-3.5, H, 1.5, 7, SLAB, 5], [6, H, 1.5, 2, SLAB, 5], [0, H, 5.5, 14, SLAB, 3],
    ],
  },
  city_base: mass(4), city_mass_a: mass(8), city_mass_b: mass(8),
  // One floor of the tower that will be finished someday: open sides, wide stairs and a lift shaft without a lift.
  city_frame: {
    size: [20, 4, 20], stand: true, solid: [
      ...[-9.5, 9.5].flatMap(x => [-9.5, 9.5].map(z => [x, 0, z, 1, H, 1] as Part)), ...treads(0, -8, 0.9, 4),
      [0, H, 2, 20, SLAB, 16], [-9.5, H, -8, 1, SLAB, 4], [-2.15, H, -8, 5.7, SLAB, 4], [8.15, H, -8, 3.7, SLAB, 4],
    ],
  },
  // A whole block under one roof, with doors on three sides.
  city_hall: {
    size: [32, 4, 32], stand: true, solid: [
      [0, 0, -15.75, 32, 4, 0.5], ...[-13, 0, 13].map(x => [x, 0, 15.75, 6, H, 0.5] as Part),
      ...[-15.75, 15.75].flatMap(x => [[x, 0, -9.75, 0.5, H, 11.5], [x, 0, 9.75, 0.5, H, 11.5]] as Part[]),
      [-6, 0, 1, 0.8, H, 0.8], [6, 0, 1, 0.8, H, 0.8], ...treads(-4, -14, 0.9, 3),
      [0, H, 1.75, 32, SLAB, 28.5], [-9.7, H, -14.25, 12.6, SLAB, 3.5], [9.15, H, -14.25, 13.7, SLAB, 3.5],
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
  city_escape: { size: [2, 5, 8], stand: true, solid: [...treads(4, 0, 0.9, 2, 'z'), [0, H, -3.15, 2, SLAB, 1.7]] },
  city_skybridge: { size: [3, 1.6, 12], stand: true, solid: [[0, 0, 0, 3, 0.5, 12], [-1.4, 0.5, 0, 0.2, 1, 12], [1.4, 0.5, 0, 0.2, 1, 12]] },
  // Across an alley, roof to roof.
  city_plank: { size: [4.4, 0.3, 1.6], stand: true, solid: [[0, 0, 0, 4.4, 0.3, 1.6]] },
  city_deck: { size: [13, 0.5, 14], stand: true, solid: [[0, 0, 0, 13, 0.5, 14]] },
  // Billboards: a catwalk in front, and a top edge wide enough to run along.
  city_board_a: board, city_board_b: board, city_board_c: board,
  city_duck: { size: [6, 7.5, 8], stand: true, solid: [[0, 0, -0.4, 6, 3.6, 7.2], [0, 3.6, 1.2, 3.6, 3.6, 3.8], [0, 4.6, 3.5, 2.2, 0.8, 1]] },
  city_pool: { size: [14, 0.5, 14], stand: true, solid: [[0, 0, 0, 14, 0.25, 14], [-6.6, 0, 0, 0.8, 0.5, 14], [6.6, 0, 0, 0.8, 0.5, 14], [0, 0, -6.6, 12.4, 0.5, 0.8], [0, 0, 6.6, 12.4, 0.5, 0.8]] },
  city_lane: { size: [5, 0.3, 20], stand: true, solid: [[0, 0, 0, 5, 0.3, 20]] },
  city_pin: { size: [1.2, 2.8, 1.2], stand: true, solid: [[0, 0, 0, 1, 2.8, 1]] },
  city_ball: { size: [2.4, 2.4, 2.4], stand: true, solid: [[0, 0, 0, 2, 2.4, 2]] },
  city_stall_a: stall, city_stall_b: stall,
  // Cloth roof you can run over.
  city_canopy: { size: [8, 4, 6], stand: true, solid: [[0, 3.5, 0, 8, 0.4, 6]] },
  // Big enough to climb into. The steam does the rest.
  city_bowl: { size: [6, 3.6, 6], stand: true, solid: [[0, 0, 0, 4.4, 0.4, 4.4], [-2.6, 0, 0, 0.8, 1.3, 5], [2.6, 0, 0, 0.8, 1.3, 5], [0, 0, -2.6, 4.4, 1.3, 0.8], [0, 0, 2.6, 4.4, 1.3, 0.8]] },
  city_neon_a: neon, city_neon_b: neon, city_neon_c: neon,
  city_lamp: { size: [2.4, 6.4, 0.6], stand: false, solid: [[-0.9, 0, 0, 0.3, 6.2, 0.3]] },
  city_ac: { size: [2.4, 1.4, 1.4], stand: true, solid: [[0, 0, 0, 2.4, 1.4, 1.4]] },
  city_tank: { size: [3.4, 6, 3.4], stand: true, solid: [[0, 0, 0, 2.2, 1.8, 2.2], [0, 1.8, 0, 3.2, 3.2, 3.2]] },
  city_skylight: { size: [4, 1, 2.6], stand: true, solid: [[0, 0, 0, 4, 1, 2.6]] },
  // Roof edges: low walls with gaps to jump through. Keeps the stairs along the back clear.
  city_edge_a: { size: [14, 1, 14], stand: true, solid: [[-4.6, 0, 6.85, 4.8, 1, 0.3], [-6.85, 0, 1.5, 0.3, 1, 4], [6.85, 0, -2.5, 0.3, 1, 5], [0, 0, -6.85, 9, 1, 0.3]] },
  city_edge_b: { size: [14, 1.5, 14], stand: true, solid: [[4, 0, 6.85, 6, 1, 0.3], [-4, 0, -6.85, 6, 1, 0.3], [3.6, 0, -1, 2.2, 1.4, 1.4], [-2.6, 0, 1.8, 1.4, 1.4, 2.2]] },
  city_laundry: { size: [8, 2.8, 0.6], stand: false, solid: [[-3.9, 0, 0, 0.2, 2.8, 0.2], [3.9, 0, 0, 0.2, 2.8, 0.2]] },
  city_taxi: { size: [2, 1.7, 4.4], stand: true, solid: [[0, 0, 0, 2, 0.95, 4.4], [0, 0.95, -0.3, 1.8, 0.75, 2.2]] },
  city_bus: { size: [2.8, 3.2, 10], stand: true, solid: [[0, 0, 0, 2.8, 3.2, 10]] },
  city_vending: { size: [1.4, 2.1, 1], stand: true, solid: [[0, 0, 0, 1.4, 2.1, 1]] },
  city_dumpster: { size: [2.6, 1.4, 1.5], stand: true, solid: [[0, 0, 0, 2.6, 1.4, 1.5]] },
  city_planter: { size: [4, 2, 1.4], stand: true, solid: [[0, 0, 0, 4, 1, 1.4]] },
  // Paper. Walk through it.
  city_poster: { size: [3.6, 3.5, 0.3], stand: false, solid: [] },
  // He has been waiting for you.
  city_idol: { size: [2.4, 3, 2.4], stand: true, solid: [[0, 0, 0, 2, 0.9, 2], [0, 0.9, 0, 1.6, 2, 1.8]] },
  city_duckling: { size: [0.8, 0.9, 1], stand: false, solid: [] },
  city_mast: { size: [2, 9, 2], stand: true, solid: [[0, 0, 0, 2, 9, 2]] },
  // Crane arm along X. The walkway is its top.
  city_jib: { size: [58, 7, 2.4], stand: true, solid: [[0, 0, 0, 58, 1, 1.8], [-26, -0, 0, 4, 2.6, 2.4], [-15, 1, 0, 2, 5, 1.8]] },
} satisfies Record<string, PropDef>

export type CityPropId = keyof typeof CITY_PROPS
