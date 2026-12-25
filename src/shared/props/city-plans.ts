// Floor plans of the city's buildings. Storeys are 14 m square and 4 m high, with stairs along the back wall, so any stacks on any.
import type { Part } from './def.ts'
import { flight, type Gap, type Plan, type Stuff, type Wall } from './plan.ts'

const E = 6.8, H = 3.6, SLAB = 0.4
const door = (at: number, w = 2, top?: number): Gap => ({ at, w, top }), win = (at: number, w = 2, sill = 0.9): Gap => ({ at, w, sill })
const front = (...gaps: Gap[]): Wall => ({ z: E, from: -7, to: 7, h: H, out: 1, gaps })
const left = (...gaps: Gap[]): Wall => ({ x: -E, from: -6.6, to: 6.6, h: H, out: -1, gaps })
const right = (...gaps: Gap[]): Wall => ({ x: E, from: -6.6, to: 6.6, h: H, out: 1, gaps })
/** Lit but closed windows over the stairs, and a way out beside them. */
const back = (...gaps: Gap[]): Wall => ({ z: -E, from: -7, to: 7, h: 4, out: -1, gaps, blind: [{ at: -4.6, w: 1.6, y: 1, h: 1.7 }] })
const between = (w: { x?: number; z?: number }, from: number, to: number, ...gaps: Gap[]): Wall => ({ ...w, from, to, h: H, t: 0.25, gaps })
/** Slab with a hole over the stairs. */
const SLABS: Part[] = [[0, H, 1.2, 14, SLAB, 11.6], [-5.45, H, -5.7, 3.1, SLAB, 2.2], [4.4, H, -5.7, 5.2, SLAB, 2.2]]
const STEPS = flight('X', -4.5, -5.6, 0.9, 2)
/** Ground floors have a floor of their own, a small step above the street. */
const GROUND: Part = [0, -0.3, 0, 13.8, 0.45, 13.8]
const storey = (walls: Wall[], stuff: Stuff[], more: Partial<Plan> = {}): Plan => ({ size: [14, 4, 14], walls, floors: SLABS, steps: STEPS, stuff, ...more })
const ground = (walls: Wall[], stuff: Stuff[]) => storey(walls, stuff.map(([k, x, z, r = 0]) => [k, x, z, r, 0.15]), { floors: [...SLABS, GROUND], awnings: true })
const BALCONY: Partial<Plan> = {
  size: [14, 4, 16.8], floors: [...SLABS, [0, -0.3, 7.65, 5.4, 0.3, 1.3]],
  rails: [[0, 0, 8.25, 5.4, 1, 0.15], [-2.6, 0, 7.6, 0.15, 1, 1.15], [2.6, 0, 7.6, 0.15, 1, 1.15]],
}

export const CITY_PLANS = {
  // Ground floors
  city_shop: ground([front(win(-4.3, 3.2), door(0, 2.6), win(4.3, 3.2)), left(door(3, 2.2), win(-1.4)), right(win(3.4, 2.4), door(-1.6)), back(door(4.6, 1.8))],
    [['counter', -3.6, 1.2, 1], ['shelf', 1, 1, 1], ['shelf', 3.8, 1.6, 1], ['fridge', 6.1, 5.6, 3], ['fridge', -6.1, 5.6, 1]]),
  city_diner: ground([front(win(-3.6, 5), door(1.4, 2.4), win(4.9, 2.2)), left(door(1.6, 2.2)), right(win(3.6, 3), door(-1.4)), back(door(4.6, 1.8))],
    [['counter', -2.4, -1.5], ['counter', 0.6, -1.5], ['booth', -5.2, 4.8, 1], ['booth', -2, 4.6, 1], ['booth', 4.8, 4.6, 1], ['arcade', -6.1, -1.4, 1]]),
  city_wash: ground([front(win(-3.8, 4.2), door(1, 2.4), win(4.8, 2.4)), left(door(3.4, 2), win(-1)), right(door(-1.5, 2.2), win(3.6)), back(door(4.6, 1.8))],
    [['washers', -2.6, 0.5], ['washers', -2.6, 1.4, 2], ['washers', 3, 1.4, 1], ['lockers', 6.2, 1.4, 3], ['sofa', -1.8, 5.2, 2]]),
  city_garage: ground([front({ at: -2, w: 6, top: 3.1, look: 'roller' }, win(4.6, 2.2)), left(door(3, 2), win(-1.4)), right(win(2.6, 2.6), door(-1.6)), back(door(4.6, 1.8))],
    [['car', -2.2, 1.6], ['pallet', 3.4, 3.6], ['counter', 3.2, -0.6], ['lockers', -6.2, 5.2, 1]]),
  // Flats
  city_flat_a: storey([front(win(-3.6, 3.2, 0.6), win(3.6, 3.2, 0.6)), left(win(1.4, 2.4)), right(win(1.4, 2.4)), back(win(4.6)), between({ x: 0 }, -2.4, 6.6, door(0.4, 2))],
    [['couch', -3.4, 1], ['table', -3.4, 3.4], ['fridge', -6.1, -1.6, 1], ['bed', 5.4, 4.2, 3], ['shelf', 1.8, 6.2, 2], ['table', 3.8, -1.4]]),
  city_flat_b: storey([front(win(-4.4, 2.4, 0.6), win(0, 2.4, 0.6), win(4.4, 2.4, 0.6)), left(win(0.6, 3.6)), right(win(3.4, 2.4)), back(win(4.6)), between({ z: 1.4 }, -2.6, 6.6, door(1, 2))],
    [['sofa', -4.8, -1.4, 2], ['table', -4.4, 1.6, 1], ['bunk', 5.4, 4.6, 3], ['lockers', -1.2, 1.9], ['counter', 5, -1.6]]),
  city_flat_c: storey([front(win(-4.8, 1.8), door(0, 2.4), win(4.8, 1.8)), left(win(-0.4, 2.4)), right(win(-0.4, 2.4), win(4.4, 2)), back(win(4.6)), between({ z: 2 }, -6.6, 6.6, door(-2.6, 2.2), door(4, 2))],
    [['couch', -5, 5.2, 1], ['table', 3.2, 4.4, 1], ['bed', -5.4, -2.6, 1], ['shelf', 0.6, 1.5, 2], ['bunk', 5.4, -2.6, 3]], BALCONY),
  city_flat_d: {
    // A long open gallery across the front.
    ...storey([{ z: 4.2, from: -6.6, to: 6.6, h: H, out: 1, gaps: [win(-4.6, 2.2), door(0, 2.4), win(4.6, 2.2)] }, left(win(0, 2.4), { at: 5.4, w: 1.8, sill: 1 }), right(win(0, 2.4), { at: 5.4, w: 1.8, sill: 1 }), back(win(4.6))],
      [['sofa', -4, 0.6, 1], ['table', -1.4, 0.8, 1], ['counter', 3.6, 1, 1], ['bed', 5.4, -2.5, 3], ['fridge', -6.1, -2, 1]]),
    posts: [[-6.8, 0, 6.8, 0.4, H, 0.4], [-2.3, 0, 6.8, 0.4, H, 0.4], [2.3, 0, 6.8, 0.4, H, 0.4], [6.8, 0, 6.8, 0.4, H, 0.4]], rails: [[0, 0, 6.85, 13.2, 1, 0.2]],
  },
  // Lofts and offices: open floors, cover in the middle
  city_loft_a: {
    ...storey([front(win(-3.4, 5.6), win(3.4, 5.6)), left(win(0.6, 6)), right(win(0.6, 6)), back(win(4.6))], [['pallet', -1.2, -0.6], ['pallet', 3, 3, 1], ['shelf', -4.6, 2.4, 1], ['pallet', -1.6, 4.6], ['sofa', 5, -1, 3]]),
    posts: [[-3, 0, 0.6, 0.5, H, 0.5], [3, 0, 0.6, 0.5, H, 0.5]],
  },
  city_loft_b: storey([front(win(-4.6, 2.4), door(0, 3), win(4.6, 2.4)), left(win(-1, 2.4), win(3.6, 2.4)), right(win(-1, 2.4), win(3.6, 2.4)), back(win(4.6)), between({ x: -2 }, 1.6, 6.6)],
    [['arcade', -2.7, 2.2, 3], ['arcade', -2.7, 3.4, 3], ['bar', 2, 0.6], ['couch', 2.2, 4], ['table', 4.8, 5.2], ['pallet', -4.6, 0.2]], BALCONY),
  city_office_a: storey([front(win(-3.6, 5.6), win(3.6, 5.6)), left(win(0.6, 7)), right(win(0.6, 7)), back(win(4.6))],
    [['desk', -3.8, 0.4], ['desk', -1.8, 0.4], ['desk', -3.8, 3.6], ['desk', -1.8, 3.6], ['desk', 3, 1.8, 1], ['desk', 3, 3.8, 1], ['lockers', 5, -1.8, 2], ['fridge', -6.1, -2, 1]]),
  city_office_b: storey([front(win(-5, 2.6), win(0, 5), win(5, 2.6)), left(win(2.4, 5)), right(win(2.4, 5)), back(win(4.6)), between({ x: 2.6 }, -0.2, 6.6, door(1.6, 2))],
    [['table', -3.2, 2.2, 1], ['table', -3.2, 4, 1], ['shelf', -0.2, -1.2], ['desk', 5, 4.6, 2], ['lockers', 2.1, 5.2, 3], ['sofa', 4.8, -1.4]]),
  // Something large came through here: no front wall to speak of and a hole in the floor above.
  city_flat_x: {
    size: [14, 4, 14], steps: STEPS, stuff: [['sofa', 4.6, 0.6, 3], ['pallet', -4.4, 3.4]],
    walls: [{ z: E, from: -7, to: -2, h: H, out: 1, gaps: [win(-4.6, 2.2)] }, { x: -E, from: -6.6, to: -1, h: H, out: -1 }, { x: E, from: -6.6, to: 4.6, h: H, out: 1, gaps: [win(1.6, 2.4)] }, back(win(4.6))],
    floors: [SLABS[1], SLABS[2], [0, H, -2.8, 14, SLAB, 3.6], [-3.5, H, 1.5, 7, SLAB, 5], [6, H, 1.5, 2, SLAB, 5], [0, H, 5.5, 14, SLAB, 3]],
  },
  // A whole block under one roof: bowling below, singing above.
  city_hall: {
    size: [32, 4, 32],
    walls: [
      { z: 15.75, from: -16, to: 16, h: H, out: 1, t: 0.5, gaps: [win(-12.4, 4), door(-6.6, 4.4, 2.9), win(0, 5), door(6.6, 4.4, 2.9), win(12.4, 4)] },
      { z: -15.75, from: -16, to: 16, h: 4, out: -1, t: 0.5, gaps: [win(-12, 4), door(8, 2.6, 2.9), win(12.6, 3)], blind: [{ at: -3, w: 2.4, y: 1, h: 1.7 }, { at: 1, w: 2.4, y: 1, h: 1.7 }] },
      ...([-1, 1] as const).map((s): Wall => ({ x: 15.75 * s, from: -15.5, to: 15.5, h: H, out: s, t: 0.5, gaps: [win(-10.4, 4), door(0, 4.4, 2.9), win(5.4, 3), win(11, 4)] })),
      { x: -7, from: 2, to: 15.5, h: H, t: 0.3, gaps: [door(5, 2.4), door(12.4, 2.4)] }, { z: 2, from: -15.5, to: -7, h: H, t: 0.3, gaps: [door(-11, 3)] },
      { x: 7, from: -11.8, to: -2, h: H, t: 0.3, gaps: [door(-7, 3)] }, { z: -2, from: 7, to: 15.5, h: H, t: 0.3, gaps: [door(12, 3)] },
    ],
    floors: [[0, H, 1.75, 32, SLAB, 28.5], [-9.7, H, -14.25, 12.6, SLAB, 3.5], [9.15, H, -14.25, 13.7, SLAB, 3.5]],
    steps: flight('X', -4, -14, 0.9, 3), posts: [[-6, 0, -4, 0.8, H, 0.8], [6, 0, 6, 0.8, H, 0.8]],
    stuff: [
      ['bar', 0.4, 0.4], ['booth', -3.2, 8.6, 1], ['booth', 0.4, 8.6, 1], ['couch', 3.4, 12, 1], ['bar', 11.4, 6.2, 1], ['booth', 11.6, 11.8], ['table', 8, 2], ['stage', -11.4, 13.2], ['sofa', -11.4, 8.6, 2], ['sofa', -13.6, 6, 1],
      ['arcade', -10.8, -1], ['arcade', -9.6, -1], ['arcade', -10.8, -2, 2], ['arcade', -9.6, -2, 2], ['pallet', -12.6, -8], ['shelf', -8, -7.6, 1], ['pallet', 11, -6], ['shelf', 12.8, -10.6], ['lockers', 9.4, -2.6, 2], ['washers', 1.2, -7],
    ],
  },
  // Hotel floors: a lobby down the middle, rooms on both sides, every one with two doors.
  city_hotel: {
    size: [32, 4, 32],
    walls: [
      { z: 15.75, from: -16, to: 16, h: H, out: 1, t: 0.5, gaps: [win(-11, 5), win(-5.4, 2.2), door(0, 5, 2.9), win(5.4, 2.2), win(11, 5)] },
      { z: -15.75, from: -16, to: 16, h: 4, out: -1, t: 0.5, gaps: [win(-12, 4), door(8, 2.6, 2.9), win(12.6, 3)], blind: [{ at: -3, w: 2.4, y: 1, h: 1.7 }, { at: 1, w: 2.4, y: 1, h: 1.7 }] },
      ...([-1, 1] as const).map((s): Wall => ({ x: 15.75 * s, from: -15.5, to: 15.5, h: H, out: s, t: 0.5, gaps: [win(-10.4, 4), door(-4, 3, 2.9), win(3, 4), win(11, 4)] })),
      ...([-1, 1] as const).flatMap((s): Wall[] => [
        { x: 6.4 * s, from: -8, to: 15.5, h: H, t: 0.3, gaps: [door(-4.4, 2.4), door(3.4, 2.2), door(11, 2.2)] },
        { z: 7, from: Math.min(6.4 * s, 15.5 * s), to: Math.max(6.4 * s, 15.5 * s), h: H, t: 0.3, gaps: [door(12.8 * s, 2.2)] }, { z: -1, from: Math.min(6.4 * s, 15.5 * s), to: Math.max(6.4 * s, 15.5 * s), h: H, t: 0.3, gaps: [door(9 * s, 2.2)] },
      ]),
    ],
    floors: [[0, H, 1.75, 32, SLAB, 28.5], [-9.7, H, -14.25, 12.6, SLAB, 3.5], [9.15, H, -14.25, 13.7, SLAB, 3.5]],
    steps: flight('X', -4, -14, 0.9, 3), posts: [[-3.4, 0, 6, 0.7, H, 0.7], [3.4, 0, 6, 0.7, H, 0.7]],
    stuff: [
      ['bar', 0, -2.4], ['sofa', -2.6, 10.4, 1], ['sofa', 2.6, 10.4, 3], ['table', 0, 3.4], ...([-1, 1] as const).flatMap((s): Stuff[] => [
        ['bed', 14.2 * s, 0.1, s > 0 ? 3 : 1], ['shelf', 9.4 * s, 6.4, 2], ['couch', 9.6 * s, 0.4], ['bed', 9.4 * s, 8.5], ['lockers', 14.8 * s, 14.2, s > 0 ? 3 : 1], ['table', 13 * s, 10.4], ['shelf', 12.6 * s, -8, 1], ['pallet', 9 * s, -5.4]]),
    ],
  },
} satisfies Record<string, Plan>
