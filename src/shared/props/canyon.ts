// Props made for the canyon map.
import type { Part, PropDef } from './def.ts'
import { box, gable, planParts, range, stairs, type Plan } from './build.ts'

/** Half a rope bridge: the +Z end is tied to the rim, the other end is the low middle of the span. */
const ROPE = range(14).map((i): Part => {
  const sag = 1.6 * ((i + 1) / 14) ** 2
  return box(-1.3, 1.3, sag, sag + 0.3, i * 1.5 - 10.5, i * 1.5 - 9)
})

/** Half a rock arch, stepped on top so it can be walked over. The +Z end sits on the rim. */
export const archAt = (s: number) => { const top = 8 + 7 * (1 - s ** 1.5); return { top, low: Math.max(0, top - 2.4 - 5.6 * s ** 3), half: 3.6 - 0.8 * (1 - s) } }
const ARCH = range(33).map((i): Part => { const { top, low, half } = archAt((i + 0.5) / 33); return box(-half, half, i > 31 ? 0.25 : low, top, i * 2 / 3 - 11, i * 2 / 3 - 31 / 3) })

/** Two floors and a roof, joined by stairs. Doors on three sides, tall windows to jump out of upstairs. */
export const HOTEL: Plan = {
  walls: [
    { along: 'x', at: 4.85, from: -6, to: 6, y: 0, h: 4.2, t: 0.3, holes: [{ u: 0, w: 2.6, y: 0, h: 2.9 }, { u: -4, w: 1.8, y: 0.9, h: 2 }, { u: 4, w: 1.8, y: 0.9, h: 2 }] },
    { along: 'x', at: -4.85, from: -6, to: 6, y: 0, h: 4.2, t: 0.3 },
    ...[-5.85, 5.85].map((at): Plan['walls'][number] => ({ along: 'z', at, from: -4.7, to: 4.7, y: 0, h: 4.2, t: 0.3, holes: [{ u: 0.2, w: 2.4, y: 0, h: 2.9 }] })),
    ...[-4.85, 4.85].map((at): Plan['walls'][number] => ({ along: 'x', at, from: -6, to: 6, y: 4.6, h: 4, t: 0.3, holes: [{ u: -3.3, w: 1.8, y: 0, h: 2.6 }, { u: 3.3, w: 1.8, y: 0, h: 2.6 }] })),
    ...[-5.85, 5.85].map((at): Plan['walls'][number] => ({ along: 'z', at, from: -4.7, to: 4.7, y: 4.6, h: 4, t: 0.3, holes: [{ u: 0.6, w: 1.6, y: 0.9, h: 2 }] })),
  ],
  // Open above the back stairs, then above the front ones. A low parapet, and a balcony over the front door.
  floors: [
    box(-6, 6, 4.2, 4.6, -2.9, 5), box(-6, -3.5, 4.2, 4.6, -5, -2.9), box(2.3, 6, 4.2, 4.6, -5, -2.9),
    box(-6, 6, 8.6, 9, -5, 2.9), box(-6, -2.3, 8.6, 9, 2.9, 5), box(3.5, 6, 8.6, 9, 2.9, 5),
    box(-6, 3.5, 9, 9.9, 4.7, 5), box(-6, 3.5, 9, 9.9, -5, -4.7),
    box(-4.6, 4.6, 4.3, 4.6, 5, 6.4), box(-4.6, 4.6, 4.6, 5.5, 6.25, 6.4), ...[-4.4, 4.4].map(x => box(x - 0.12, x + 0.12, 0, 4.3, 6.1, 6.34)),
    // The walls carry on past the stairwells.
    box(-3.5, 2.3, 4.2, 4.6, -5, -4.7), box(-2.3, 3.5, 8.6, 9, 4.7, 5),
  ],
  stairs: [...stairs('x', 3.5, -3.25, -4.7, -3.2, 0, 4.14, 9), ...stairs('x', -3.5, 3.25, 3.2, 4.7, 4.6, 3.96, 9, 0.75)],
  roof: [],
  things: {
    bar: box(-4.6, -3.7, 0, 1.15, -1.6, 2.6), shelf: box(-5.7, -5.2, 0, 2.2, -2.8, -1.2), table: box(2, 3.4, 0, 0.85, 1.2, 2.6),
    bed: box(3.4, 5.6, 4.6, 5.2, -2.4, -0.6), wardrobe: box(-5.6, -4.7, 4.6, 6.8, -2, -0.4), sofa: box(-1.2, 1.2, 4.6, 5.3, -1.6, -0.7), back: box(-1.2, 1.2, 5.3, 5.6, -1.6, -1.4), head: box(5.4, 5.65, 5.2, 5.9, -2.4, -0.6),
    ...Object.fromEntries([-1, 0.4, 1.8].map((z, i) => ['stool' + i, box(-3.45, -3.05, 0, 0.7, z - 0.2, z + 0.2)])),
  },
}

/** Shop with a tall false front, a back door, a hatch in its flat roof and stairs up the side. */
export const SHOP: Plan = {
  walls: [
    { along: 'x', at: 3.85, from: -5, to: 4, y: 0, h: 4, t: 0.3, holes: [{ u: -0.5, w: 2.4, y: 0, h: 2.8 }, { u: -3.5, w: 1.7, y: 0.9, h: 1.9 }, { u: 2.5, w: 1.7, y: 0.9, h: 1.9 }] },
    { along: 'x', at: -3.85, from: -5, to: 4, y: 0, h: 4, t: 0.3, holes: [{ u: -3, w: 1.8, y: 0, h: 2.8 }] },
    { along: 'z', at: -4.85, from: -3.7, to: 3.7, y: 0, h: 4, t: 0.3, holes: [{ u: 0.6, w: 1.8, y: 0.9, h: 2 }] },
    { along: 'z', at: 3.85, from: -3.7, to: 3.7, y: 0, h: 4, t: 0.3 },
  ],
  floors: [
    box(-5, 4, 4, 4.4, 0, 4), box(-5, 0.4, 4, 4.4, -4, 0), box(2.6, 4, 4, 4.4, -4, 0), box(0.4, 2.6, 4, 4.4, -4, -2.4),
    box(-5, 4, 4.4, 6.4, 3.7, 4), box(-5, -4.7, 4.4, 5.2, -4, 3.7), box(-4.7, 4, 4.4, 5.2, -4, -3.7),
  ],
  stairs: stairs('z', 3, -3.3, 4, 5.2, 0, 4.4, 9, 1.1),
  roof: [],
  things: { counter: box(-2.6, 1.6, 0, 1.1, -1.7, -0.9), shelf: box(-0.6, 3.6, 0, 2.4, -3.7, -3.2), chest: box(2.6, 3.6, 0, 0.9, 1.4, 2.6) },
}

/** Family house: two rooms one above the other, a balcony over the door and a roof with a ridge. */
export const HOUSE: Plan = {
  walls: [
    { along: 'x', at: 3.35, from: -4, to: 4, y: 0, h: 3.6, t: 0.3, holes: [{ u: 1.2, w: 2, y: 0, h: 2.7 }, { u: -2, w: 1.7, y: 0.9, h: 1.9 }] },
    { along: 'x', at: -3.35, from: -4, to: 4, y: 0, h: 3.6, t: 0.3, holes: [{ u: -2.4, w: 1.8, y: 0, h: 2.7 }] },
    ...[-3.85, 3.85].map((at): Plan['walls'][number] => ({ along: 'z', at, from: -3.2, to: 3.2, y: 0, h: at < 0 ? 3.6 : 3.9, t: 0.3, ...(at < 0 && { holes: [{ u: 0.4, w: 1.6, y: 0.9, h: 1.9 }] }) })),
    { along: 'x', at: 3.35, from: -4, to: 4, y: 3.9, h: 3.4, t: 0.3, holes: [{ u: -1, w: 2, y: 0, h: 2.7 }] },
    { along: 'x', at: -3.35, from: -4, to: 4, y: 3.9, h: 3.4, t: 0.3, holes: [{ u: 0, w: 1.7, y: 0.8, h: 2 }] },
    ...[-3.85, 3.85].map((at): Plan['walls'][number] => ({ along: 'z', at, from: -3.2, to: 3.2, y: 3.9, h: 3.4, t: 0.3, holes: [{ u: 0, w: 1.7, y: 0.8, h: 2 }] })),
  ],
  // Open above the stairs along the right wall, which reaches up to the next storey.
  floors: [
    box(-4, 2, 3.6, 3.9, -3.5, 3.5), box(2, 3.7, 3.6, 3.9, 1.9, 3.5), box(2, 3.7, 3.6, 3.9, -3.5, -2.9),
    box(-3.6, 1.6, 3.65, 3.9, 3.5, 5), box(-3.6, 1.6, 3.9, 4.8, 4.86, 5), box(-3.6, -3.46, 3.9, 4.8, 3.5, 4.86), box(1.46, 1.6, 3.9, 4.8, 3.5, 4.86), ...[-3.4, 1.4].map(x => box(x - 0.11, x + 0.11, 0, 3.65, 4.7, 4.92)),
  ],
  stairs: stairs('z', -2.8, 1.8, 2.3, 3.7, 0, 3.6, 8, 0.8).map(([x, y, z, w, h, d]): Part => [x, y, -z - 0.6, w, h, d]),
  roof: [...gable('x', -4.3, 4.3, 3.9, 7.3, 2, 8), box(2.25, 2.95, 8, 10.3, -1.55, -0.85)],
  things: { table: box(-2.6, -1, 0, 0.85, -0.6, 0.6), dresser: box(-0.6, 1, 0, 1.9, -3.2, -2.7), bed: box(-3.7, -1.7, 3.9, 4.5, -3.1, -1.9) },
}

/** One room under a pitched roof, with a porch in front. */
export const COTTAGE: Plan = {
  walls: [
    { along: 'x', at: 2.65, from: -4, to: 4, y: 0, h: 3.4, t: 0.3, holes: [{ u: 0, w: 2, y: 0, h: 2.7 }, { u: -2.6, w: 1.4, y: 0.9, h: 1.7 }, { u: 2.6, w: 1.4, y: 0.9, h: 1.7 }] },
    { along: 'x', at: -2.65, from: -4, to: 4, y: 0, h: 3.4, t: 0.3, holes: [{ u: 2, w: 1.8, y: 0, h: 2.7 }] },
    ...[-3.85, 3.85].map((at): Plan['walls'][number] => ({ along: 'z', at, from: -2.5, to: 2.5, y: 0, h: 3.4, t: 0.3, holes: [{ u: 0, w: 1.8, y: 0.9, h: 2 }] })),
  ],
  floors: [box(-4.4, 4.4, 3.4, 3.7, 2.8, 4.9), ...[-4.1, -1.4, 1.4, 4.1].map(x => box(x - 0.12, x + 0.12, 0, 3.4, 4.5, 4.74))],
  stairs: [],
  roof: [box(-4.3, 4.3, 3.4, 3.7, -3.2, 2.8), ...gable('x', -4.3, 4.3, 3.1, 3.7, 1.7, 7)],
  things: { pipe: box(-3.26, -3.04, 1.1, 3.4, -2.16, -1.94), stove: box(-3.6, -2.7, 0, 1.1, -2.4, -1.5), crate: box(-1.3, -0.1, 0, 1.2, -2.4, -1.3), bench: box(2.6, 3.6, 0, 0.6, 0.6, 2.4) },
}

/** Livery barn: doors a buggy fits through at both ends, a hay loft with a hatch, and a hole somebody made in the roof. */
export const BARN: Plan = {
  walls: [
    { along: 'x', at: 5.85, from: -5, to: 5, y: 0, h: 5.6, t: 0.3, holes: [{ u: 0, w: 4.2, y: 0, h: 3.7 }] },
    { along: 'x', at: -5.85, from: -5, to: 5, y: 0, h: 5.6, t: 0.3, holes: [{ u: 0, w: 4.2, y: 0, h: 3.7 }] },
    { along: 'z', at: -4.85, from: -5.7, to: 5.7, y: 0, h: 5.6, t: 0.3, holes: [{ u: 0, w: 2, y: 3.1, h: 2.1 }] },
    { along: 'z', at: 4.85, from: -5.7, to: 5.7, y: 0, h: 5.6, t: 0.3, holes: [{ u: 2, w: 1.8, y: 0, h: 2.7 }] },
  ],
  // The hay loft on its posts, two trusses, and the doors folded back outside.
  floors: [box(-4.7, -2.3, 2.7, 3, -1.5, 5.7), box(-2.45, -2.25, 0, 2.7, -1.5, -1.3), box(-2.45, -2.25, 0, 2.7, 5.4, 5.6),
    ...[-4, 4].map(z => box(-4.7, 4.7, 5.3, 5.6, z - 0.12, z + 0.12)), ...[-3.2, 3.2].flatMap(x => [-6.06, 6.06].map(z => box(x - 1, x + 1, 0.1, 3.7, z - 0.08, z + 0.08)))],
  stairs: stairs('z', -4.5, -1.5, -4.7, -3.2, 0, 3, 6),
  roof: [box(-5.3, 5.3, 5.6, 5.9, -6.3, -1), box(-5.3, 5.3, 5.6, 5.9, 1.2, 6.3), box(-5.3, 0.6, 5.6, 5.9, -1, 1.2), box(2.8, 5.3, 5.6, 5.9, -1, 1.2),
    ...gable('z', -6.3, -1, 5.3, 5.9, 2, 8), ...gable('z', 1.2, 6.3, 5.3, 5.9, 2, 8)],
  things: { hay: box(2.6, 4.5, 0, 1.3, -3.6, -1.8), hay2: box(2.9, 4.5, 1.3, 2.3, -3.4, -2), stall: box(1.6, 4.7, 0, 1.4, 4.4, 4.6), hay3: box(-4.5, -3, 3, 4, 3.6, 5.4) },
}

/** A tank on legs. Stairs wind round three sides to a deck at 12 m, which has a rail with gaps to jump from. */
const TOWER: Part[] = [
  ...[-2.4, 2.4].flatMap(x => [-2.4, 2.4].map(z => box(x - 0.25, x + 0.25, 0, 11.6, z - 0.25, z + 0.25))),
  ...range(24).map((i): Part => {
    const y = (i + 1) * 0.5, side = Math.floor(i / 8), k = i % 8, a = -2.8 + k * 0.8
    // Seven treads and a corner on each side.
    const [u0, u1] = k < 7 ? [a, a + 0.8] : [2.8, 4.2]
    return side === 0 ? box(u0, u1, y - 0.3, y, 2.8, 4.2) : side === 1 ? box(2.8, 4.2, y - 0.3, y, -u1, -u0) : box(-u1, -u0, y - 0.3, y, -4.2, -2.8)
  }),
  box(-4.2, 4.2, 11.6, 12, -2.8, 4.2),
  // The round tank: two boxes make an eight-sided one.
  box(-2.4, 2.4, 12, 16.3, -0.5, 2.1), box(-1.4, 1.4, 12, 16.3, -1.6, 3.2), box(-1.9, 1.9, 12, 16.4, -1.05, 2.65), box(-0.9, 0.9, 16.4, 16.9, -0.1, 1.7),
  // Boards with the town's name.
  box(-1.6, 1.6, 13.5, 15.6, -1.7, 3.3), box(-2.5, 2.5, 13.5, 15.6, -0.8, 2.4),
  box(-4.2, 0.8, 12, 12.9, 4, 4.2), box(-4.2, -4, 12, 12.9, -2.8, 0.6), box(4, 4.2, 12, 12.9, -2.8, 0.6),
  // Girts between the legs, for the hook and for whoever overshoots.
  ...[5.6, 8.8].flatMap(y => [...[-2.4, 2.4].map(z => box(-2.15, 2.15, y, y + 0.25, z - 0.12, z + 0.12)), ...[-2.4, 2.4].map(x => box(x - 0.12, x + 0.12, y, y + 0.25, -2.15, 2.15))]),
  box(-0.25, 0.25, 8, 11.6, 0.55, 1.05),
]

/** Things nobody bumps into: a lamp on its wire, a striped awning. */
const lamp = (x: number, y: number, z: number): Part => box(x - 0.25, x + 0.25, y - 1.1, y, z - 0.25, z + 0.25)
const awning = (x: number, w: number, z: number): Part => box(x - w / 2, x + w / 2, 3, 3.5, z, z + 0.9)
const SOFT = {
  hotel: [lamp(0.5, 4.2, 0.8), lamp(-4, 4.2, 0.6), lamp(0.5, 8.6, 0.4), lamp(0, 4.3, 5.8)],
  shop: [lamp(-2.2, 4, 0.6), lamp(2.4, 4, 1.2), lamp(-0.5, 3.8, 4.3)],
  house: [lamp(0, 3.6, 0), lamp(0, 7.3, 0.4), box(-2.95, -1.05, 0.5, 1.2, 3.5, 3.9)],
  cottage: [lamp(0.4, 3.4, 0.2), lamp(0, 3.4, 3.8)],
  barn: [lamp(0, 5.6, 3), lamp(0, 5.6, -3)],
}

/** Board on two posts, thick enough to hide behind. */
const SIGN: PropDef = { size: [8, 5.6, 0.5], stand: true, solid: [box(-4, 4, 1.6, 5.4, -0.15, 0.15), box(-3.2, -2.8, 0, 1.6, -0.2, 0.2), box(2.8, 3.2, 0, 1.6, -0.2, 0.2)] }

export const CANYON_PROPS = {
  // Lids over the mines. Their tops are the streets of the town.
  // Down to the timbers under them.
  mine_cap: { size: [7, 5.4, 8], stand: true, solid: [box(-3.5, 3.5, -0.1, 5.4, -4, 4)] },
  mine_cap_short: { size: [7, 5.4, 4], stand: true, solid: [box(-3.5, 3.5, -0.1, 5.4, -2, 2)] },
  mine_cap_hole: { size: [7, 5.4, 8], stand: true, solid: [box(-3.5, 3.5, -0.1, 5.4, -4, -1), box(-3.5, 3.5, -0.1, 5.4, 1, 4), box(-3.5, -1, -0.1, 5.4, -1, 1), box(1, 3.5, -0.1, 5.4, -1, 1)] },
  // Braces in its corners.
  mine_frame: { size: [5.4, 4.6, 0.6], stand: false, solid: [box(-2.6, -2.2, 0, 4.2, -0.2, 0.2), box(2.2, 2.6, 0, 4.2, -0.2, 0.2), box(-2.7, 2.7, 4.2, 4.6, -0.25, 0.25), box(-2.2, -1.8, 3.8, 4.2, -0.1, 0.1), box(1.8, 2.2, 3.8, 4.2, -0.1, 0.1)], soft: [lamp(0.4, 4.4, 0)] },
  rail: { size: [2, 0.2, 8], stand: true, solid: [], soft: [box(-1, 1, 0, 0.2, -4, 4)] },
  cart: { size: [1.8, 1.6, 2.6], stand: true, solid: [box(-0.8, 0.8, 0, 1.45, -1.2, 1.2)] },
  cart_spill: { size: [3, 1.5, 2.6], stand: true, solid: [box(-1.4, 0.2, 0, 1.4, -1.2, 1.2), box(0.2, 0.8, 0, 0.8, -1, 1), box(0.8, 1.4, 0, 0.4, -0.8, 0.8)] },
  loco: { size: [3, 3.8, 7], stand: true, solid: [box(-1.25, 1.25, 0, 0.95, -3.4, 3.4), box(-0.85, 0.85, 0.95, 2.4, -3, 1.2), box(-0.35, 0.35, 2.4, 3.6, -2.55, -1.85), box(-0.3, 0.3, 2.4, 2.85, -0.9, -0.3), box(-0.2, 0.2, 2.4, 2.85, -3.05, -2.7), box(-1.3, 1.3, 0.95, 3.2, 1.2, 3.3), box(-1.45, 1.45, 3.2, 3.5, 1, 3.5)] },
  // Its solid ends on both banks are only the deck and the legs.
  rail_bridge: { size: [5, 12.4, 8], stand: true, solid: [box(-2.5, 2.5, 11, 11.6, -4, 4), box(-2, -1.5, 0, 11, -0.25, 0.25), box(1.5, 2, 0, 11, -0.25, 0.25), ...[5.4, 9.4].map(y => box(-1.5, 1.5, y, y + 0.35, -0.18, 0.18)), box(-2.5, -2.35, 11.6, 12.3, -4, 4), box(2.35, 2.5, 11.6, 12.3, -4, 4)] },
  rope_half: { size: [3, 3.2, 21], stand: true, solid: [...ROPE, ...[-1.4, 1.4].map(x => box(x - 0.1, x + 0.1, 1.6, 3.1, 10.05, 10.35))],
    // Its side ropes hold nobody.
    soft: [-1.4, 1.4].map(x => box(x - 0.15, x + 0.15, 0, 3.2, -10.6, 10.6)) },
  arch_half: { size: [7.2, 15, 22], stand: true, solid: ARCH },
  // Timber stand with a mast. The boom reaches out along +Z, and a hook block hangs from its tip.
  crane: { size: [3.6, 14, 27.4], stand: true, solid: [
    box(-1.8, 1.8, 8.7, 9.1, -11, -7.4), box(-0.4, 0.4, 0, 13.7, -9.6, -8.8), box(-0.7, 0.7, 8.7, 9.1, -7.4, 12.6),
    ...[-1.7, 1.4].flatMap(x => [-10.9, -7.8].map(z => box(x, x + 0.3, 0, 8.7, z, z + 0.3))), box(-0.9, 0.9, 9.1, 10.3, -12.4, -11),
    ...[4].flatMap(y => [...[-10.9, -7.8].map(z => box(-1.4, 1.4, y, y + 0.3, z, z + 0.3)), ...[-1.7, 1.4].map(x => box(x, x + 0.3, y, y + 0.3, -10.6, -7.8))]),
    box(-0.45, 0.45, 3.6, 4.6, 11.65, 12.35),
  ], soft: [box(-0.8, 0.8, 9, 13.7, -12, 12), box(-0.2, 0.2, 3.2, 9, 11.9, 12.5)] },
  // Two tall posts and a beam to swing from. Lanterns hang from it.
  gantry: { size: [13.4, 10.4, 1.6], stand: true, solid: [...[-6, 6].map(x => box(x - 0.3, x + 0.3, 0, 10, -0.3, 0.3)), box(-6.6, 6.6, 9.2, 9.7, -0.25, 0.25), ...[-5.4, 5.4].map(x => box(x - 0.3, x + 0.3, 8.7, 9.2, -0.13, 0.13)), ...[-6, 6].map(x => box(x - 0.6, x + 0.6, 0, 0.7, -0.6, 0.6)), ...[-3, 0, 3].map(x => box(x - 0.3, x + 0.3, 7.6, 8.4, -0.3, 0.3))] },
  // Everything anybody ever left on a train.
  lost_pile: { size: [6.4, 9, 6.4], stand: true, solid: [box(-3, 3, 0, 1.2, -2.4, 2.4), box(-2.2, 1.6, 1.2, 2.4, -1.8, 1.4), box(-1.2, 0.8, 2.4, 3.6, -1.2, 0.8), box(-0.35, -0.05, 3.6, 7.4, -0.35, -0.05), box(0.4, 1.6, 2.4, 3.6, 0.9, 1.3), box(-1.8, 1.8, 1.3, 2.1, 2.4, 2.55)], soft: [box(-3.2, 3.2, 6.2, 9, -3.2, 3.2)] },
  hotel_posh: { size: [12.4, 10.2, 13.2], stand: true, solid: planParts(HOTEL), soft: [...SOFT.hotel, awning(-4, 2.2, 5), awning(4, 2.2, 5)] },
  hotel_rust: { size: [12.4, 10.2, 13.2], stand: true, solid: planParts(HOTEL), soft: [...SOFT.hotel] },
  shop_posh: { size: [10.6, 6.8, 9.6], stand: true, solid: planParts(SHOP), soft: [...SOFT.shop, awning(-3.5, 2.3, 4), awning(2.5, 2.3, 4)] },
  shop_rust: { size: [10.6, 6.8, 9.6], stand: true, solid: planParts(SHOP), soft: [...SOFT.shop, awning(-0.5, 3, 4)] },
  house_posh: { size: [8.8, 10.6, 10.2], stand: true, solid: planParts(HOUSE), soft: [...SOFT.house] },
  house_rust: { size: [8.8, 10.6, 10.2], stand: true, solid: planParts(HOUSE), soft: [...SOFT.house] },
  cottage_posh: { size: [9, 6, 10], stand: true, solid: planParts(COTTAGE), soft: [...SOFT.cottage] },
  cottage_rust: { size: [9, 6, 10], stand: true, solid: planParts(COTTAGE), soft: [...SOFT.cottage] },
  barn_posh: { size: [10.8, 8.4, 12.8], stand: true, solid: planParts(BARN), soft: [...SOFT.barn] },
  barn_rust: { size: [10.8, 8.4, 12.8], stand: true, solid: planParts(BARN), soft: [...SOFT.barn] },
  tank_posh: { size: [8.4, 17, 8.4], stand: true, solid: TOWER },
  tank_rust: { size: [8.4, 17, 8.4], stand: true, solid: TOWER },
  // The seat is a way down.
  outhouse: { size: [2.9, 4.2, 2.9], stand: false, solid: [box(-1.3, 1.3, 0, 3.3, -1.3, -1.1), box(-1.3, -1.1, 0, 3.3, -1.1, 1.3), box(1.1, 1.3, 0, 3.3, -1.1, 1.3), box(-1.1, 1.1, 2.8, 3.3, 1.15, 1.3), box(-1.4, 1.4, 3.3, 3.7, -1.4, 1.4)] },
  // Open above: the draught from below carries people up and out.
  well: { size: [3.2, 3.4, 3.2], stand: false, solid: [box(-1.5, 1.5, 0, 0.9, -1.5, -1.1), box(-1.5, 1.5, 0, 0.9, 1.1, 1.5), box(-1.5, -1.1, 0, 0.9, -1.1, 1.1), box(1.1, 1.5, 0, 0.9, -1.1, 1.1), box(-1.5, -1.2, 0.9, 3.2, -1.5, -1.2), box(1.2, 1.5, 0.9, 3.2, -1.5, -1.2), box(-1.2, 1.2, 2.7, 3, -1.5, -1.25), box(-1.2, 1.2, 1.8, 2, -1.45, -1.25)] },
  goat_mayor: { size: [2.6, 2.7, 2.4], stand: true, solid: [box(-1.2, 1.2, 0, 1.1, 0.1, 1.1), box(-0.4, 0.4, 0, 1.5, -0.85, 0.1), box(-0.35, 0.35, 1.5, 2, -0.7, 0.25), box(-0.35, 0.35, 2, 2.6, -0.67, 0.03)] },
  throne: { size: [2.6, 3.4, 2.6], stand: true, solid: [box(-1.2, 1.2, 0, 0.5, -1.2, 1.2), box(-0.5, 0.5, 0.5, 1.4, -0.6, 0.6), box(-0.65, 0.65, 0.5, 3, -1.05, -0.6), ...[-1, 1].map(x => box(x - 0.14, x + 0.14, 0.5, 2.5, -1, -0.7))] },
  cactus: { size: [1.9, 3.5, 1], stand: false, solid: [box(-0.28, 0.28, 0, 3.3, -0.28, 0.28), box(-0.85, -0.28, 1.1, 1.5, -0.2, 0.2), box(-0.85, -0.45, 1.5, 2.3, -0.2, 0.2), box(0.28, 0.85, 1.5, 1.9, -0.2, 0.2), box(0.45, 0.85, 1.9, 2.8, -0.2, 0.2)] },
  sagebrush: { size: [1.6, 0.9, 1.6], stand: false, solid: [], soft: [box(-0.8, 0.8, 0, 0.9, -0.8, 0.8)] },
  boulder: { size: [3.6, 2.4, 3.2], stand: true, solid: [box(-1.65, 1.65, 0, 1.5, -1.45, 1.45), box(-1.5, 1.5, 1.5, 2.15, -1.3, 1.3)] },
  hoodoo: { size: [3.6, 7.6, 3.6], stand: false, solid: [box(-1.4, 1.4, 0, 1.7, -1.4, 1.4), box(-1.05, 1.05, 1.5, 4.9, -1.05, 1.05), box(-1.55, 1.55, 4.9, 6.7, -1.5, 1.5), box(-0.7, 0.8, 6.7, 7.2, -0.9, 0.9)] },
  sign_posh_a: SIGN, sign_posh_b: SIGN, sign_posh_c: SIGN, sign_rust_a: SIGN, sign_rust_b: SIGN, sign_rust_c: SIGN,
  sign_jump: SIGN,
} satisfies Record<string, PropDef>

export type CanyonPropId = keyof typeof CANYON_PROPS
