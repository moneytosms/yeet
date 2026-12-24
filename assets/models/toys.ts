// Gadgets and moving parts of the maps. Everything here was something else first.
import { Vox, type Mat, type Paint } from '../voxel.ts'
import type { Part } from '../glb.ts'
import { blend, type Block } from '../solids.ts'
import * as p from '../palette.ts'

const LOOK = { tol: 0.2, soft: 2.8, wear: 0.35, dark: 0.36, reach: 8, grad: [0.92, 1.04] as [number, number] }
const over = (v: Vox, m: Mat): Paint => (x, y, z) => (v.has(x, y, z) ? m : undefined)

/** A mirror ball with a fuse. Rolls, so it is centred on its origin. */
function partyBomb(): Part {
  const v = new Vox(20, 26, 20, 4), two = (n: number) => Math.floor(n / 2) * 2 + 1
  v.fill(0, 0, 0, 20, 20, 20, (x, y, z) => Math.hypot(two(x) - 10, two(y) - 10, two(z) - 10) <= 9.8, p.disco)
  v.box(0, 9, 0, 20, 2, 20, over(v, p.coralGun))
  // Cap, fuse, spark
  v.box(7, 19, 7, 6, 2, 6, p.iron).box(8, 21, 8, 4, 1, 4, p.steelPale)
  v.box(9, 22, 9, 2, 2, 2, p.rope).box(10, 24, 9, 2, 1, 2, p.rope).box(12, 24, 9, 1, 2, 2, p.rope).box(12, 26, 8, 3, 3, 3, p.ember)
  // Ribbon round the cap
  v.box(6, 19, 9, 1, 2, 2, p.redPaint).box(13, 19, 9, 1, 2, 2, p.redPaint).box(4, 18, 9, 2, 3, 2, p.redPaint).box(14, 18, 9, 2, 3, 2, p.redPaint)
  return { name: 'party_bomb', grids: [{ vox: v, opts: { ...LOOK, size: 0.02, origin: [10, 10, 10] } }] }
}

/** Bar stool below, toaster above. Head turns on its own origin; looks to -Z. */
function turret(): Part {
  const s = 0.04, b = new Vox(20, 24, 20, 4)
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    for (let i = 0; i < 5; i++) b.box(9 + x * (7 - i), i * 4, 9 + z * (7 - i), 2, i > 3 ? 1 : 4, 2, p.woodGrip)
    b.box(9 + x * 7, 0, 9 + z * 7, 2, 1, 2, p.rubber)
  }
  for (const k of [4, 15]) b.box(4, 6, k, 12, 1, 1, p.steel).box(k, 6, 4, 1, 1, 12, p.steel)
  b.box(7, 6, 5, 6, 1, 1, p.steel)
  b.cyl(1, 10, 17, 10, 6.4, 1, p.chrome).cyl(1, 10, 18, 10, 7, 2, p.coralGun).cyl(1, 10, 20, 10, 2.6, 3, p.chrome)
  const h = new Vox(16, 14, 22, 6)
  // Toaster: rounded chrome shell on a dark plinth, team stripe all the way round
  h.box(1, 0, 1, 14, 1, 20, p.iron).box(0, 1, 0, 16, 10, 22, p.chrome).box(1, 11, 1, 14, 1, 20, p.chrome)
  for (const x of [0, 15]) for (const z of [0, 21]) h.box(x, 1, z, 1, 11, 1, null)
  h.box(0, 4, 0, 16, 3, 22, over(h, p.team))
  // Slots, and two slices that stay up like ears
  for (const x of [3, 9]) {
    h.box(x, 10, 5, 4, 2, 13, p.shadow).box(x, 11, 5, 4, 1, 13, null)
    h.box(x + 1, 10, 6, 2, 6, 11, p.toast).box(x + 1, 16, 7, 2, 1, 9, p.crust).box(x + 1, 10, 5, 2, 5, 1, p.crust).box(x + 1, 10, 17, 2, 5, 1, p.crust)
  }
  // Twin barrels, one red eye, lever and dial
  for (const x of [3, 11]) h.box(x, 2, -5, 2, 2, 6, p.gunmetal).box(x, 2, -6, 2, 2, 1, p.iron)
  h.box(3, 4, -4, 10, 1, 2, p.iron).box(5, 7, -1, 6, 3, 1, p.iron).box(6, 7, -2, 4, 2, 1, p.redGlass)
  h.box(16, 7, 14, 1, 2, 3, p.rubber).box(-1, 2, 5, 1, 2, 2, p.redPaint).box(-1, 7, 9, 1, 2, 6, p.iron)
  // Lead with the plug still on
  h.box(8, 1, 22, 1, 1, 3, p.rubber).box(8, -3, 24, 1, 4, 1, p.rubber).box(7, -5, 24, 3, 2, 1, p.linen)
  return {
    name: 'turret', children: [
      { name: 'base', grids: [{ vox: b, opts: { ...LOOK, size: s, origin: [10, 0, 10], ground: true } }] },
      { name: 'head', at: [0, 23 * s, 0], grids: [{ vox: h, opts: { ...LOOK, size: s, origin: [8, 0, 11] } }], children: [{ name: 'muzzle', at: [0, 3 * s, -17 * s] }] },
    ],
  }
}

/** Fridge door, washing machine, oven: a kitchen that has had enough. 3.2 m wide, 2.2 m high, faces -Z. */
function shield(): Part {
  const v = new Vox(64, 44, 8, 10)
  // z 3 is the back of the plates, z 0 their front
  v.box(0, 0, 0, 20, 44, 4, p.enamel).box(21, 0, 0, 22, 44, 4, p.white).box(44, 0, 0, 20, 44, 4, p.tealPale)
  v.box(20, 1, 1, 1, 42, 3, p.iron).box(43, 1, 1, 1, 42, 3, p.iron)
  // Fridge: freezer line, handle, magnets
  v.box(0, 12, 0, 20, 1, 1, p.rubber).box(17, 15, -2, 1, 9, 1, p.chrome).box(17, 15, -1, 1, 1, 1, p.chrome).box(17, 23, -1, 1, 1, 1, p.chrome).box(17, 5, -2, 1, 5, 1, p.chrome).box(17, 5, -1, 1, 1, 1, p.chrome).box(17, 9, -1, 1, 1, 1, p.chrome)
  v.box(4, 17, -1, 6, 7, 1, p.paper).box(6, 23, -1, 2, 2, 1, p.redPaint).box(5, 18, -1, 4, 1, 1, p.steel).box(5, 20, -1, 3, 1, 1, p.steel).box(12, 19, -1, 2, 2, 1, p.orange).box(3, 4, -1, 2, 2, 1, p.teal).box(7, 6, -1, 2, 2, 1, p.redPaint)
  // Washing machine: porthole mid-cycle, drawer and dial above
  const cx = 32, cy = 13, ring = (r: number, z: number, d: number, m: Paint) => v.fill(cx - r, cy - r, z, cx + r + 1, cy + r + 1, z + d, (x, y) => { const a = Math.abs(x - cx), b = Math.abs(y - cy); return Math.max(a, b, (a + b) * 0.72) <= r }, m)
  ring(9.5, -1, 1, p.chrome); ring(7.5, -1, 1, null); ring(7.5, 0, 1, p.glass)
  v.box(27, 8, 0, 6, 4, 1, p.redPaint).box(31, 10, 0, 6, 4, 1, p.linen).box(28, 14, 0, 4, 3, 1, p.teal).box(35, 14, 0, 2, 2, 1, p.linen)
  v.box(23, 24, -1, 8, 3, 1, p.enamel).box(37, 24, -1, 3, 3, 1, p.iron).box(38, 26, -2, 1, 1, 1, p.redPaint)
  // Oven: Sunday lunch is unaffected
  v.box(46, 3, -1, 16, 16, 1, p.tealDark).box(48, 5, -1, 12, 11, 1, null).box(48, 5, 0, 12, 11, 1, p.oven).box(48, 7, -1, 12, 1, 1, p.steel)
  v.box(50, 8, -1, 8, 4, 1, p.toast).box(51, 12, -1, 5, 1, 1, p.toast).box(57, 10, -1, 3, 2, 1, p.crust).box(47, 21, -2, 14, 1, 1, p.chrome).box(47, 21, -1, 1, 1, 1, p.chrome).box(60, 21, -1, 1, 1, 1, p.chrome)
  for (const x of [47, 51, 55, 59]) v.box(x, 24, -1, 2, 2, 1, p.iron)
  // View slot with an iron lip
  v.box(3, 28, -2, 58, 1, 8, p.iron).box(3, 35, -2, 58, 1, 8, p.iron).box(4, 29, -2, 56, 6, 10, null).box(3, 29, -1, 1, 6, 5, p.iron).box(60, 29, -1, 1, 6, 5, p.iron)
  // Team stripe above it
  v.box(0, 38, -1, 64, 4, 1, p.team).box(0, 38, 4, 64, 4, 1, p.team)
  // Dents
  for (const [x, y] of [[11, 8], [24, 4], [41, 20], [45, 40], [14, 36], [36, 43]] as const) v.box(x, y, 0, 2, 1, 1, null)
  for (const x of [0, 63]) v.box(x, 43, 0, 1, 1, 4, null).box(x, 0, 0, 1, 1, 4, null)
  // Back: bed slats, struts and sandbags
  for (const y of [6, 20, 40]) v.box(2, y, 4, 60, 3, 1, y === 40 ? p.iron : p.driftB)
  for (const x of [10, 31, 52]) {
    v.box(x, 0, 4, 3, 28, 2, p.driftA)
    for (let i = 0; i < 8; i++) v.box(x + 1, 18 - i * 2, 6 + i, 1, 3, 1, p.iron)
    v.box(x - 3, 0, 9, 9, 3, 6, p.sack[0]!).box(x - 2, 3, 10, 7, 2, 4, p.sack[2]!)
  }
  v.box(3, 9, 4, 1, 10, 1, p.rubber)
  return { name: 'shield', grids: [{ vox: v, opts: { ...LOOK, size: 0.05, origin: [32, 0, 2], ground: true } }] }
}

/** Flat ring of radius 1 with four crosses. Scale x and z to the healing radius. */
function healRing(): Part {
  const v = new Vox(80, 2, 80, 3)
  v.fill(0, 0, 0, 80, 1, 80, (x, _y, z) => { const d = Math.hypot(x - 40, z - 40); return d <= 40 && d > 37 }, (x, _y, z) => (Math.floor((Math.atan2(z - 39.5, x - 39.5) / Math.PI + 1) * 16) & 1 ? p.teamFlat : p.sock))
  for (const [x, z] of [[40, 5], [40, 75], [5, 40], [75, 40]] as const) v.box(x - 5, 0, z - 5, 10, 1, 10, null).box(x - 4, 0, z - 1, 8, 2, 2, p.medGreen).box(x - 1, 0, z - 4, 2, 2, 8, p.medGreen)
  return { name: 'heal_ring', grids: [{ vox: v, opts: { ...LOOK, size: 0.025, origin: [40, 0, 40], ground: true, wear: 0, tol: 1, soft: 9 } }] }
}

/** Fishing lure on a grapple line. Flies to -Z; the line ties on at the origin. */
function hook(): Part {
  const v = new Vox(16, 16, 24, 5)
  const bar = (z: number, l: number, r: number, m: Paint) => v.cyl(2, 8, 8, z, r, l, m)
  bar(-1, 2, 1.2, p.chrome); bar(1, 2, 2.4, p.coralGun); bar(3, 7, 3.4, p.coralGun); bar(10, 4, 3.4, p.linen); bar(14, 4, 2.4, p.linen); bar(18, 4, 1.4, p.steel); bar(22, 2, 2.2, p.chrome)
  for (const x of [4, 11]) v.box(x, 8, 4, 1, 3, 3, p.linen).box(x === 4 ? 3 : 12, 8, 4, 1, 2, 2, p.eye)
  // A mouth set in a straight line, three scales, a fin
  v.box(4, 6, 1, 8, 1, 4, over(v, p.shadow)).box(7, 11, 8, 2, 3, 5, p.teal).box(7, 14, 10, 2, 1, 3, p.teal)
  // Three barbs, swept back then forward
  for (const [dx, dy] of [[-1, -0.6], [1, -0.6], [0, 1]] as const) {
    v.line([8 + dx * 1.5, 8 + dy * 1.5, 19], [8 + dx * 7, 8 + dy * 7, 17], 0.9, p.steelPale)
    v.line([8 + dx * 7, 8 + dy * 7, 17], [8 + dx * 7.6, 8 + dy * 7.6, 11], 0.9, p.steelPale)
  }
  return { name: 'hook', grids: [{ vox: v, opts: { ...LOOK, size: 0.022, origin: [8, 8, 23] } }] }
}

const disc = (v: Vox, c: number, y: number, r: number, h: number, m: Paint, inner = 0) => v.cyl(1, c, y, c, r, h, m, inner)

/** Garden trampoline, radius 1. The arrows are for those who ask. */
function pad(): Part {
  const v = new Vox(40, 6, 40, 3)
  for (const [x, z] of [[4, 12], [4, 26], [34, 12], [34, 26], [12, 4], [26, 4], [12, 34], [26, 34]] as const) v.box(x, 0, z, 2, 3, 2, p.steel)
  disc(v, 20, 2, 19.8, 2, p.iron, 16.4); disc(v, 20, 4, 20, 1, p.coralGun, 16.4)
  for (let a = 0; a < 8; a++) { const t = (a + 0.5) * Math.PI / 4; v.fill(0, 4, 0, 40, 5, 40, (x, _y, z) => { const d = Math.hypot(x - 20, z - 20); return d <= 20 && d > 16.4 && Math.abs(Math.atan2(Math.sin(Math.atan2(z - 20, x - 20) - t), Math.cos(Math.atan2(z - 20, x - 20) - t))) < 0.2 }, p.padRing) }
  disc(v, 20, 3, 15.4, 1, p.net)
  for (let i = 0; i < 28; i++) { const t = (i / 28) * Math.PI * 2; v.line([20 + Math.cos(t) * 15.4, 3, 20 + Math.sin(t) * 15.4], [20 + Math.cos(t) * 17, 3, 20 + Math.sin(t) * 17], 0.5, p.chrome) }
  // Double chevron up, on a painted ring
  disc(v, 20, 3, 12.4, 1, p.padRing, 11)
  for (const z of [12, 19]) for (let i = 0; i < 7; i++) v.box(19 - i, 3, z + i, 2, 1, 3, p.coralGun).box(19 + i, 3, z + i, 2, 1, 3, p.coralGun)
  return { name: 'pad', grids: [{ vox: v, opts: { ...LOOK, size: 0.05, origin: [20, 0, 20], ground: true } }] }
}

/** Floor fan, radius 1. "blades" turns around its own origin. Ribbons show which way is up. */
function vent(): Part {
  const v = new Vox(40, 6, 40, 14)
  disc(v, 20, 0, 20, 2, p.iron); disc(v, 20, 1, 17, 1, p.shadow)
  disc(v, 20, 2, 20, 3, p.tealGun, 17)
  // Hazard blocks round the rim
  for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; v.box(Math.round(20 + Math.cos(t) * 18.2 - 1.5), 4, Math.round(20 + Math.sin(t) * 18.2 - 1.5), 3, 2, 3, p.cream2) }
  // Guard: one cross and a hub
  v.box(3, 5, 19, 34, 1, 2, p.iron).box(19, 5, 3, 2, 1, 34, p.iron); v.box(16, 5, 16, 8, 2, 8, p.coralGun)
  // Streamers tied to the guard
  for (const [x, z, h, m] of [[8, 19, 10, p.redPaint], [31, 20, 12, p.linen], [19, 8, 13, p.linen], [20, 31, 9, p.redPaint]] as const)
    for (let i = 0; i < h; i++) v.box(x + Math.round(Math.sin(i * 0.8 + x) * 1.2), 6 + i, z, 1, 1, 1, m)
  const b = new Vox(32, 3, 32, 2)
  for (let n = 0; n < 4; n++) b.fill(0, 0, 0, 32, 2, 32, (x, y, z) => {
    const r = Math.hypot(x - 16, z - 16), t = Math.atan2(z - 16, x - 16) - (n / 4) * Math.PI * 2 - r * 0.03, a = Math.atan2(Math.sin(t), Math.cos(t))
    return r < 15.6 && a > -0.45 && a < 0.45 && (y > 1 ? a > 0 : a <= 0)
  }, p.cream2)
  return {
    name: 'vent', grids: [{ vox: v, opts: { ...LOOK, size: 0.05, origin: [20, 0, 20], ground: true } }],
    children: [{ name: 'blades', at: [0, 0.12, 0], grids: [{ vox: b, opts: { ...LOOK, size: 0.05, origin: [16, 0, 16] } }] }],
  }
}

/** 3 m mast. The cable runs along Z over the wheel at 2.9 m. */
function zipPost(): Part {
  const v = new Vox(24, 60, 24, 6)
  // Barrel full of concrete
  v.cyl(1, 12, 0, 12, 8.2, 11, p.rust).cyl(1, 12, 1, 12, 8.8, 1, p.iron).cyl(1, 12, 8, 12, 8.8, 1, p.iron).cyl(1, 12, 10, 12, 7.2, 1, p.concrete)
  v.box(10, 8, 10, 4, 48, 4, p.beamPale)
  for (const y of [14, 34, 50]) v.box(9, y, 9, 6, 2, 6, p.iron)
  // Fork and wheel
  v.box(8, 52, 10, 2, 8, 4, p.iron).box(14, 52, 10, 2, 8, 4, p.iron).box(8, 52, 10, 8, 2, 4, p.iron).cyl(0, 11, 57, 12, 3.6, 2, p.coralGun).cyl(0, 10, 57, 12, 4.4, 1, p.chrome).cyl(0, 13, 57, 12, 4.4, 1, p.chrome).box(7, 56, 11, 10, 2, 2, p.steelPale)
  // Ladder pegs
  for (let y = 18; y < 48; y += 6) v.box(6, y, 11, 4, 1, 2, p.steel).box(14, y + 3, 11, 4, 1, 2, p.steel)
  // "You must be this tall to ride", at knee height
  v.box(4, 20, 7, 16, 12, 1, p.driftD).box(4, 20, 7, 16, 1, 1, p.driftB).box(5, 21, 6, 14, 10, 1, p.linen).box(10, 25, 8, 4, 2, 2, p.iron)
  v.box(8, 22, 5, 3, 3, 1, p.teal).box(8, 25, 5, 3, 2, 1, p.skinWarm).box(8, 27, 5, 3, 1, 1, p.redPaint).box(9, 28, 5, 1, 1, 1, p.redPaint)
  v.box(13, 27, 5, 5, 1, 1, p.redPaint).box(13, 26, 5, 1, 1, 1, p.redPaint).box(13, 28, 5, 1, 1, 1, p.redPaint)
  // Pennant in cloth
  for (let i = 0; i < 10; i++) v.box(14 + i, 43 + (i >> 1), 12, 1, 8 - (i >> 1) * 2 + 1, 1, i % 4 < 2 ? p.redPaint : p.linen)
  return { name: 'zip_post', grids: [{ vox: v, opts: { ...LOOK, size: 0.05, origin: [12, 0, 12], ground: true } }] }
}

/** A coat hanger with a wheel. The origin sits on the cable, which runs along Z. */
function zipHandle(): Part {
  const v = new Vox(40, 26, 8, 4), wire = (a: number[], b: number[]) => v.line(a, b, 1, p.chrome)
  // Wheel in its cheeks
  v.cyl(0, 19, 23, 4, 3.2, 2, p.coralGun).cyl(0, 18, 23, 4, 2.2, 4, p.steelPale).box(17, 18, 3, 1, 7, 2, p.iron).box(22, 18, 3, 1, 7, 2, p.iron).box(17, 17, 3, 6, 2, 2, p.iron)
  v.box(19, 13, 3, 2, 4, 2, p.chrome)
  // Shoulders, bar, taped grips
  wire([20, 13, 4], [3, 5, 4]); wire([20, 13, 4], [37, 5, 4]); wire([3, 5, 4], [3, 2, 4]); wire([37, 5, 4], [37, 2, 4]); v.box(2, 0, 2, 36, 3, 3, p.woodGrip)
  for (const x of [6, 25]) v.box(x, 0, 2, 9, 3, 3, over(v, p.redPaint)).box(x, -1, 2, 9, 1, 3, p.redPaint).box(x, 0, 1, 9, 3, 1, p.redPaint)
  // Paper label: dry clean only
  v.box(18, 3, 2, 4, 5, 1, p.linen).box(19, 5, 1, 2, 1, 1, p.teal)
  return { name: 'zip_handle', grids: [{ vox: v, opts: { ...LOOK, size: 0.02, origin: [20, 26.5, 4] } }] }
}

export const TOYS: Record<string, () => Part> = { party_bomb: partyBomb, turret, shield, heal_ring: healRing, hook, pad, vent, zip_post: zipPost, zip_handle: zipHandle }

// ---------- far away ----------

const plain = (name: string, unit: number, origin: [number, number, number], blocks: Block[], children?: Part[]): Part => ({ name, solids: { unit, origin, blocks }, ...(children && { children }) })
export const TOYS_FAR: Record<string, { lod1?: () => Part; lod2: () => Part }> = {
  party_bomb: { lod2: () => plain('party_bomb', 0.02, [10, 10, 10], [[1, 3, 3, 18, 14, 14, blend([p.disco])], [3, 0, 3, 14, 20, 14, blend([p.disco]), 'xX'], [3, 3, 0.5, 14, 14, 19, blend([p.disco]), 'xXyY'], [7, 20, 7, 6, 2, 6, p.iron, 'y'], [11, 22, 8, 4, 7, 4, p.ember]]) },
  turret: {
    lod2: () => ({
      name: 'turret', children: [
        plain('base', 0.04, [10, 0, 10], [[1, 0, 1, 18, 1, 18, p.woodGrip, 'xXzZ'], [6, 0, 6, 8, 18, 8, p.woodGrip, 'yY'], [3.4, 17, 3.4, 13.2, 3, 13.2, p.coralGun], [8, 20, 8, 4, 3, 4, p.chrome, 'yY']]),
        { ...plain('head', 0.04, [8, 0, 11], [[0, 0, 0, 16, 12, 22, blend([p.chrome])], [-0.1, 4, -0.1, 16.2, 3, 22.2, p.team, 'yY'], [4, 11, 6, 2, 6, 11, p.toast, 'y'], [10, 11, 6, 2, 6, 11, p.toast, 'y'], [3, 2, -6, 10, 2, 6, p.gunmetal, 'Z']]), at: [0, 0.92, 0], children: [{ name: 'muzzle', at: [0, 0.12, -0.68] }] },
      ],
    }),
  },
  shield: {
    lod2: () => plain('shield', 0.05, [32, 0, 2], [
      [0, 0, 0, 20, 28, 4, p.enamel, 'yY'], [20, 0, 0, 24, 28, 4, p.white, 'yYxX'], [44, 0, 0, 20, 28, 4, p.tealPale, 'yY'], [0, 28, -1, 64, 1, 6, p.iron], [0, 35, -1, 64, 1, 6, p.iron], [0, 36, 0, 64, 8, 4, p.enamel, 'y'], [0, 38, -0.6, 64, 4, 5.2, p.team, 'yY'],
      [0, 29, 0, 4, 6, 4, p.iron, 'yY'], [60, 29, 0, 4, 6, 4, p.iron, 'yY'], [25, 6, -0.6, 14, 14, 0.6, p.glass, 'ZyYxX'], [48, 5, -0.6, 12, 11, 0.6, p.oven, 'ZyYxX'], [7, 0, 4, 50, 4, 11, blend([p.sack[0]!])],
    ]),
  },
  hook: { lod2: () => plain('hook', 0.022, [8, 8, 23], [[4.6, 4.6, 0, 6.8, 6.8, 10, p.coralGun], [4.8, 4.8, 10, 6.4, 6.4, 8, p.linen, 'z'], [7, 7, 18, 2, 2, 6, p.steel, 'z'], [0, 2.6, 11, 16, 1.6, 8, p.steelPale], [7.2, 9, 11, 1.6, 7, 8, p.steelPale]]) },
  pad: {
    lod1: () => plain('pad', 0.05, [20, 0, 20], [
      ...([[0, 13, 40, 14], [2, 8, 36, 24], [5, 5, 30, 30], [8, 2, 24, 36], [13, 0, 14, 40]] as const).flatMap(([x, z, w, d]): Block[] => [[x, 2, z, w, 1.9, d, p.iron], [x, 3.9, z, w, 1.1, d, p.coralGun, 'y']]),
      [5, 5, 12, 30, 0.08, 16, p.net, 'yxXzZ'], [12, 5, 5, 16, 0.08, 30, p.net, 'yxXzZ'], [8, 5, 8, 24, 0.08, 24, p.net, 'yxXzZ'],
      ...[11, 18].flatMap((z) => [0, 1, 2, 3].flatMap((i): Block[] => [[18 - i * 2, 5.1, z + i * 2, 2, 0.05, 4, p.coralGun, 'yxXzZ'], [20 + i * 2, 5.1, z + i * 2, 2, 0.05, 4, p.coralGun, 'yxXzZ']])),
    ]),
    lod2: () => plain('pad', 0.05, [20, 0, 20], [[0, 2, 8, 40, 3, 24, p.coralGun], [8, 2, 0, 24, 3, 40, p.coralGun], [4, 2, 4, 32, 2.8, 32, p.coralGun, 'y'], [7, 5, 7, 26, 0.1, 26, p.net, 'yxXzZ'], [14, 5.1, 14, 12, 0.1, 12, p.padRing, 'yxXzZ']]),
  },
  vent: { lod2: () => plain('vent', 0.05, [20, 0, 20], [[0, 0, 8, 40, 5, 24, p.tealGun, 'y'], [8, 0, 0, 24, 5, 40, p.tealGun, 'y'], [4, 0, 4, 32, 4.9, 32, p.tealGun, 'y'], [6, 5, 6, 28, 0.1, 28, p.shadow, 'yxXzZ'], [16, 5, 16, 8, 2, 8, p.coralGun, 'y'], [7, 5, 19, 1, 9, 1, p.redPaint, 'y'], [31, 5, 20, 1, 9, 1, p.linen, 'y']], [{ ...plain('blades', 0.05, [16, 0, 16], [[2, 2.8, 12, 28, 0.1, 8, p.cream2, 'yxXzZ'], [12, 2.8, 2, 8, 0.1, 28, p.cream2, 'yxXzZ']]), at: [0, 0.12, 0] }]) },
  zip_post: { lod2: () => plain('zip_post', 0.05, [12, 0, 12], [[4, 0, 4, 16, 11, 16, p.rust, 'y'], [10, 11, 10, 4, 42, 4, p.beamPale, 'yY'], [8, 52, 8, 8, 9.4, 8, blend([p.coralGun, p.chrome, p.iron])], [4, 20, 6, 16, 12, 1.6, p.linen], [14, 45, 12, 8, 5, 1, p.redPaint]]) },
  zip_handle: { lod2: () => plain('zip_handle', 0.02, [20, 26.5, 4], [[2, -0.6, 1.6, 36, 4, 4, blend([p.woodGrip, p.redPaint])], [10, 7, 3, 20, 2, 2, p.chrome], [2.4, 3, 3, 8, 4.4, 2, p.chrome], [29.6, 3, 3, 8, 4.4, 2, p.chrome], [17, 9, 1, 6, 17.6, 6, blend([p.coralGun, p.iron, p.chrome])]]) },
}
