// Floor plans of the island's buildings: small houses with stairs to the roof, a two storey villa and the lookout tower.
import type { Part } from './def.ts'
import { flight, type Gap, type Plan, type Wall } from './plan.ts'

const door = (at: number, w = 2, top?: number): Gap => ({ at, w, top }), win = (at: number, w = 1.6, sill = 0.95): Gap => ({ at, w, sill })
/** The four outer walls of a box `w` by `d`, `h` high. */
const shell = (w: number, d: number, h: number, front: Gap[], back: Gap[], left: Gap[], right: Gap[], y = 0, z = 0): Wall[] => [
  { z: z + d / 2 - 0.2, from: -w / 2, to: w / 2, y, h, out: 1, gaps: front }, { z: z - d / 2 + 0.2, from: -w / 2, to: w / 2, y, h, out: -1, gaps: back },
  { x: -w / 2 + 0.2, from: z - d / 2 + 0.4, to: z + d / 2 - 0.4, y, h, out: -1, gaps: left }, { x: w / 2 - 0.2, from: z - d / 2 + 0.4, to: z + d / 2 - 0.4, y, h, out: 1, gaps: right },
]
/** A floor on a foundation, so no grass grows indoors. */
const ground = (w: number, d: number): Part => [0, -0.6, 0, w - 0.1, 0.75, d - 0.1]
const house = (front: Gap[], back: Gap[], left: Gap[], right: Gap[], stuff: Plan['stuff']): Plan => ({
  size: [9, 4.6, 8], walls: shell(9, 8, 4, front, back, left, right),
  floors: [ground(9, 8), [0, 4, 1.1, 9, 0.5, 5.8], [-3, 4, -2.9, 3, 0.5, 2.2], [3.45, 4, -2.9, 2.1, 0.5, 2.2], [0.45, 4, -3.9, 3.9, 0.5, 0.2]],
  steps: flight('X', -4, -2.75, 0.8, 1.7, 8), stuff: stuff!.map(([k, x, z, r]) => [k, x, z, r, 0.15]),
})
const turn = (q: number) => ([x, y, z, w, h, d]: Part): Part => q === 0 ? [x, y, z, w, h, d] : q === 1 ? [z, y, -x, d, h, w] : q === 2 ? [-x, y, -z, w, h, d] : [-z, y, x, d, h, w]

export const ISLAND_PLANS = {
  house_a: house([win(-2.9), door(0, 2.2), win(2.9)], [win(3.3, 1.3)], [win(-0.6, 1.4), door(2, 1.8)], [win(1, 2.4)], [['couch', 3.1, 0.4, 3], ['table', -2.6, 0.2, 1], ['shelf', 1.9, 3.1, 2]]),
  house_c: house([door(-2.4, 2), win(1.8, 3.2)], [win(3.3, 1.3)], [win(1.2, 2)], [door(1.6, 1.8), win(-1, 1.2)], [['bed', 1, 2.3, 2], ['fridge', -3.7, -0.6, 1], ['counter', 2.2, -1]]),
  // Two storeys: a room upstairs and a terrace over the front door.
  villa: {
    size: [8, 8, 8], walls: [...shell(8, 8, 3.6, [win(-2.6, 1.4), door(0, 2.2), win(2.6, 1.4)], [win(3, 1)], [door(1.6, 1.8)], [win(1.6, 2)]), ...shell(8, 5, 3.6, [door(-1.8, 2), win(1.8, 2)], [win(-1.5, 2.4)], [win(-1.2, 1.4)], [door(-0.6, 1.8)], 4, -1.5)],
    floors: [ground(8, 8), [0, 3.6, 1.2, 8, 0.4, 5.6], [-2.85, 3.6, -2.8, 2.3, 0.4, 2.4], [3.4, 3.6, -2.8, 1.2, 0.4, 2.4], [0, 7.6, -1.5, 8, 0.4, 5]],
    steps: flight('X', -3.2, -2.65, 0.85, 1.7, 7), rails: [[0, 4, 3.9, 8, 1, 0.2]],
    stuff: [['sofa', -2.4, 0, 1, 0.15], ['counter', 1.6, 0.6, 1, 0.15], ['table', -2.6, -0.5, 1, 4], ['shelf', 0.6, -0.2, 0, 4]],
  },
  // Open stairs once round a stone core, and a deck at the top.
  tower: {
    size: [7, 13, 7], walls: [],
    floors: [[-0.95, 9.6, 0, 5.1, 0.4, 7], [2.55, 9.6, 2.7, 1.9, 0.4, 1.6], [0, 12.6, 0, 7, 0.4, 7]],
    steps: [0, 1, 2, 3].flatMap(q => Array.from({ length: 5 }, (_, n): Part => turn(q)(n ? [-1.3 + 0.65 * (n - 0.5), 2.5 * q + 0.5 * n, 2.4, 0.65, 0.5, 2.2] : [-2.4, 2.5 * q, 2.4, 2.2, 0.5, 2.2]))),
    posts: [[0, 0, 0, 2.6, 9.6, 2.6], ...[-1, 1].flatMap(x => [-1, 1].map(z => [3.3 * x, 0, 3.3 * z, 0.4, 12.6, 0.4] as Part))],
    // Open where the cables leave.
    rails: [[-2.5, 10, 3.4, 1.2, 1, 0.2], [1.8, 10, 3.4, 2.6, 1, 0.2], [-3.4, 10, -2.05, 0.2, 1, 2.1], [-3.4, 10, 2.05, 0.2, 1, 2.1], [-0.8, 10, -3.4, 4.6, 1, 0.2], [1.55, 10, -0.9, 0.15, 1, 5]],
  },
} satisfies Record<string, Plan>
