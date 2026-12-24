// Props made for the canyon map.
import type { Part, PropDef } from './def.ts'

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
/** From corners: x0, x1, bottom, top, z0, z1. */
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Part => [(x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0]

/** Half a rope bridge: the +Z end is tied to the rim, the other end is the low middle of the span. */
const ROPE = range(14).map((i): Part => {
  const sag = 1.6 * ((i + 1) / 14) ** 2
  return box(-1.3, 1.3, sag, sag + 0.3, i * 1.5 - 10.5, i * 1.5 - 9)
})

/** Half a rock arch, stepped on top so it can be walked over. The +Z end sits on the rim. */
const ARCH = range(22).map((i): Part => {
  const s = (i + 0.5) / 22, top = 8 + 7 * (1 - s ** 1.5), thick = 2.4 + 5.6 * s ** 3
  return box(-3.6 + 0.8 * (1 - s), 3.6 - 0.8 * (1 - s), Math.max(0, top - thick), top, i - 11, i - 10)
})

/** Two floors and a roof, joined by stairs. Both towns have one, dressed very differently. */
const HOTEL: Part[] = [
  // Ground floor walls, with doors in the front and both sides.
  box(-6, 6, 0, 4.2, -5, -4.7), box(-6, -1.3, 0, 4.2, 4.7, 5), box(1.3, 6, 0, 4.2, 4.7, 5), box(-1.3, 1.3, 2.8, 4.2, 4.7, 5),
  ...[-6, 5.7].flatMap(x => [box(x, x + 0.3, 0, 4.2, -4.7, -1), box(x, x + 0.3, 0, 4.2, 1.4, 4.7), box(x, x + 0.3, 2.8, 4.2, -1, 1.4)]),
  // Upper floor, open above the back stairs.
  box(-6, 6, 4.2, 4.6, -2.9, 5), box(-6, -3.5, 4.2, 4.6, -5, -2.9), box(2.3, 6, 4.2, 4.6, -5, -2.9),
  // Upper walls: tall windows front and back to shoot and jump through.
  box(-6, -5.7, 4.6, 8.6, -4.7, 4.7), box(5.7, 6, 4.6, 8.6, -4.7, 4.7),
  ...[-5, 4.7].flatMap(z => [box(-6, -4.2, 4.6, 8.6, z, z + 0.3), box(-2.4, 2.4, 4.6, 8.6, z, z + 0.3), box(4.2, 6, 4.6, 8.6, z, z + 0.3), box(-4.2, -2.4, 7, 8.6, z, z + 0.3), box(2.4, 4.2, 7, 8.6, z, z + 0.3)]),
  // Roof, open above the front stairs, with a low parapet.
  box(-6, 6, 8.6, 9, -5, 2.9), box(-6, -2.3, 8.6, 9, 2.9, 5), box(3.5, 6, 8.6, 9, 2.9, 5),
  box(-6, 3.5, 9, 9.9, 4.7, 5), box(-6, 3.5, 9, 9.9, -5, -4.7),
  // Stairs: up to the left along the back wall, then up to the right along the front.
  ...range(9).map(i => box(3.5 - (i + 1) * 0.75, 3.5 - i * 0.75, 0, (i + 1) * 0.46, -4.7, -3.2)),
  ...range(9).map(i => box(-3.5 + i * 0.75, -3.5 + (i + 1) * 0.75, 4.6 + Math.max(0, i * 0.46 - 0.3), 4.6 + (i + 1) * 0.44, 3.2, 4.7)),
]

/** Walk-in house with a tall false front and stairs up the side to its flat roof. */
const SHOP: Part[] = [
  box(-5, 4, 0, 4, -4, -3.7), box(-5, -4.7, 0, 4, -3.7, 3.7), box(3.7, 4, 0, 4, -3.7, 3.7),
  box(-5, -1.8, 0, 4, 3.7, 4), box(0.8, 4, 0, 4, 3.7, 4), box(-1.8, 0.8, 2.8, 4, 3.7, 4),
  box(-5, 4, 4, 4.5, -4, 4), box(-5, 4, 4.5, 6.4, 3.7, 4),
  ...range(9).map(i => box(4, 5.2, Math.max(0, i * 0.5 - 0.6), (i + 1) * 0.5, 3 - (i + 1) * 0.7, 3 - i * 0.7)),
]

/** A tank on legs. Stairs wind round three sides to a deck at 12 m. */
const TOWER: Part[] = [
  ...[-2.4, 2.4].flatMap(x => [-2.4, 2.4].map(z => box(x - 0.25, x + 0.25, 0, 11.6, z - 0.25, z + 0.25))),
  ...range(24).map((i): Part => {
    const y = (i + 1) * 0.5, side = Math.floor(i / 8), k = i % 8, a = -2.8 + k * 0.8
    // Seven treads and a corner on each side.
    const [u0, u1] = k < 7 ? [a, a + 0.8] : [2.8, 4.2]
    return side === 0 ? box(u0, u1, y - 0.3, y, 2.8, 4.2) : side === 1 ? box(2.8, 4.2, y - 0.3, y, -u1, -u0) : box(-u1, -u0, y - 0.3, y, -4.2, -2.8)
  }),
  box(-4.2, 4.2, 11.6, 12, -2.8, 4.2),
  box(-2.2, 2.2, 12, 16.4, -1.4, 3),
  box(-4.2, 0.8, 12, 12.9, 4, 4.2), box(-4.2, -4, 12, 12.9, -2.8, 0.6), box(4, 4.2, 12, 12.9, -2.8, 0.6),
]

/** Board on two posts, thick enough to hide behind. */
const SIGN: PropDef = { size: [8, 5.6, 0.5], stand: true, solid: [box(-4, 4, 1.6, 5.4, -0.15, 0.15), box(-3.2, -2.8, 0, 1.6, -0.2, 0.2), box(2.8, 3.2, 0, 1.6, -0.2, 0.2)] }

export const CANYON_PROPS = {
  // Lids over the mines. Their tops are the streets of the town.
  mine_cap: { size: [7, 5.4, 8], stand: true, solid: [box(-3.5, 3.5, 0, 5.4, -4, 4)] },
  mine_cap_short: { size: [7, 5.4, 4], stand: true, solid: [box(-3.5, 3.5, 0, 5.4, -2, 2)] },
  mine_cap_hole: { size: [7, 5.4, 8], stand: true, solid: [box(-3.5, 3.5, 0, 5.4, -4, -1), box(-3.5, 3.5, 0, 5.4, 1, 4), box(-3.5, -1, 0, 5.4, -1, 1), box(1, 3.5, 0, 5.4, -1, 1)] },
  mine_frame: { size: [5.4, 4.6, 0.6], stand: false, solid: [box(-2.6, -2.2, 0, 4.2, -0.2, 0.2), box(2.2, 2.6, 0, 4.2, -0.2, 0.2), box(-2.7, 2.7, 4.2, 4.6, -0.25, 0.25)] },
  rail: { size: [2, 0.2, 8], stand: true, solid: [] },
  cart: { size: [1.8, 1.6, 2.6], stand: true, solid: [box(-0.8, 0.8, 0, 1.45, -1.2, 1.2)] },
  cart_spill: { size: [3, 1.5, 2.6], stand: true, solid: [box(-1.4, 0.2, 0, 1.4, -1.2, 1.2), box(0.2, 1.3, 0, 0.5, -0.9, 0.9)] },
  loco: { size: [3, 3.8, 7], stand: true, solid: [box(-1.2, 1.2, 0, 2.1, -3.2, 1.2), box(-1.3, 1.3, 0, 3.5, 1.2, 3.3)] },
  // Its solid ends on both banks are only the deck and the legs.
  rail_bridge: { size: [5, 12.4, 8], stand: true, solid: [box(-2.5, 2.5, 11, 11.6, -4, 4), box(-2, -1.5, 0, 11, -0.25, 0.25), box(1.5, 2, 0, 11, -0.25, 0.25)] },
  rope_half: { size: [3, 3.2, 21], stand: true, solid: ROPE },
  arch_half: { size: [7.2, 15, 22], stand: true, solid: ARCH },
  // Timber stand with a mast. The boom reaches out along +Z.
  crane: { size: [3.6, 14, 27.4], stand: true, solid: [
    box(-1.8, 1.8, 8.7, 9.1, -11, -7.4), box(-0.4, 0.4, 0, 13.5, -9.6, -8.8), box(-0.7, 0.7, 8.7, 9.1, -7.4, 12.6),
    ...[-1.7, 1.4].flatMap(x => [-10.9, -7.8].map(z => box(x, x + 0.3, 0, 8.7, z, z + 0.3))), box(-0.9, 0.9, 9.1, 10.3, -12.4, -11),
  ] },
  hotel_posh: { size: [12, 10.2, 10.6], stand: true, solid: HOTEL },
  hotel_rust: { size: [12, 10.2, 10.6], stand: true, solid: HOTEL },
  shop_posh: { size: [10.4, 6.6, 9.5], stand: true, solid: SHOP },
  shop_rust: { size: [10.4, 6.6, 9.5], stand: true, solid: SHOP },
  tank_posh: { size: [8.4, 17, 8.4], stand: true, solid: TOWER },
  tank_rust: { size: [8.4, 17, 8.4], stand: true, solid: TOWER },
  outhouse: { size: [2.6, 3.4, 2.6], stand: false, solid: [box(-1.2, 1.2, 0, 2.8, -1.2, -1), box(-1.2, -1, 0, 2.8, -1, 1.2), box(1, 1.2, 0, 2.8, -1, 1.2), box(-1.2, 1.2, 2.8, 3, -1.2, 1.2)] },
  well: { size: [3, 3.6, 3], stand: false, solid: [box(-1.4, 1.4, 0, 0.9, -1.4, -1.05), box(-1.4, 1.4, 0, 0.9, 1.05, 1.4), box(-1.4, -1.05, 0, 0.9, -1.05, 1.05), box(1.05, 1.4, 0, 0.9, -1.05, 1.05)] },
  goat_mayor: { size: [2.6, 2.6, 2.2], stand: true, solid: [box(-1.2, 1.2, 0, 1, 0, 0.9), box(-0.4, 0.4, 0, 2, -0.9, 0)] },
  throne: { size: [2.4, 3, 2.4], stand: true, solid: [box(-1.2, 1.2, 0, 0.5, -1.2, 1.2), box(-0.5, 0.5, 0.5, 1.4, -0.6, 0.5), box(-0.6, 0.6, 0.5, 2.8, -1.1, -0.6)] },
  cactus: { size: [1.8, 3.4, 1], stand: false, solid: [box(-0.3, 0.3, 0, 3.2, -0.3, 0.3)] },
  sagebrush: { size: [1.6, 0.9, 1.6], stand: false, solid: [] },
  boulder: { size: [3.6, 2.4, 3.2], stand: true, solid: [box(-1.6, 1.6, 0, 2.1, -1.4, 1.4)] },
  hoodoo: { size: [3.4, 7.4, 3.4], stand: false, solid: [box(-1.2, 1.2, 0, 5.2, -1.2, 1.2), box(-1.5, 1.5, 5.2, 7, -1.5, 1.5)] },
  sign_posh_a: SIGN, sign_posh_b: SIGN, sign_posh_c: SIGN, sign_rust_a: SIGN, sign_rust_b: SIGN, sign_rust_c: SIGN,
  sign_jump: SIGN,
} satisfies Record<string, PropDef>

export type CanyonPropId = keyof typeof CANYON_PROPS
