import { Vox, type Mat } from '../voxel.ts'
import type { Part } from '../glb.ts'
import * as p from '../palette.ts'

const S = 0.0625
const LOOK = { size: S, tol: 0.11, soft: 1.6, wear: 0.45, dark: 0.3, reach: 9 }

function wheel(name: string, x: number, z: number): Part {
  const v = new Vox(6, 14, 14, 3), side = x > 0 ? 1 : -1, face = side > 0 ? 5 : 0
  v.cyl(0, 0, 7, 7, 6.6, 6, p.rubber).cyl(0, 1, 7, 7, 7.1, 4, p.rubber)
  // Tread blocks
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; for (const k of [0, 5]) v.set(k, 7 + Math.cos(a) * 6.3, 7 + Math.sin(a) * 6.3, null) }
  // Dished rim with five bolts
  v.cyl(0, face, 7, 7, 4.4, 1, p.steelPale).cyl(0, face, 7, 7, 3.4, 1, null).cyl(0, face - side, 7, 7, 3.4, 1, p.rim)
  v.box(face, 6, 6, 1, 2, 2, p.steel)
  for (const [y, k] of [[4, 6], [9, 6], [6, 4], [7, 9]] as const) v.set(face - side, y, k, p.iron)
  return { name, at: [x * S, 7 * S, z * S], grids: [{ vox: v, opts: { ...LOOK, origin: [3, 7, 7] } }] }
}

/** Rally buggy, 2 m wide and 3.8 m long. Nose points to -Z. */
export function buggy(): Part {
  const v = new Vox(32, 24, 61)
  const paint = (x: number, y: number, z: number): Mat => (x > 12 && x < 19 && z < 24 ? p.coralPaint : y < 9 && (x * 7 + z * 3 + y) % 23 < 2 ? p.dust : p.bodyPaint)
  // Floor pan, sills, skid plate
  v.box(8, 5, 4, 16, 2, 50, p.iron).box(5, 5, 20, 22, 2, 22, p.iron).box(5, 7, 20, 3, 5, 21, paint).box(24, 7, 20, 3, 5, 21, paint)
  v.box(4, 6, 20, 1, 1, 21, p.steel).box(27, 6, 20, 1, 1, 21, p.steel)
  // Nose: hood rising in three clean steps, filled sides, scoop
  for (const [z, d, h] of [[3, 4, 5], [7, 6, 7], [13, 8, 8]] as const) v.box(9, 6, z, 14, h, d, paint).box(10, 6 + h, z + 1, 12, 1, d - 1, paint)
  v.box(12, 15, 14, 8, 2, 6, p.coralPaint).box(13, 15, 13, 6, 1, 1, p.rubber)
  for (const x of [8, 23]) v.box(x, 8, 9, 1, 4, 10, p.iron)
  v.box(10, 8, 2, 12, 2, 1, p.rubber)
  // Lamps and bull bar
  for (const x of [7, 21]) v.box(x, 8, 4, 4, 4, 3, p.iron).box(x, 9, 3, 4, 2, 1, p.warmGlass).box(x + 1, 8, 3, 2, 4, 1, p.warmGlass)
  v.box(6, 5, 0, 20, 2, 2, p.steel).box(10, 5, 0, 1, 8, 1, p.steel).box(21, 5, 0, 1, 8, 1, p.steel).box(10, 12, 0, 12, 1, 1, p.steel).box(12, 6, 2, 8, 1, 2, p.iron)
  // Front arches and suspension
  for (const x of [1, 24]) v.box(x, 14, 5, 7, 1, 14, paint).box(x, 12, 4, 7, 2, 1, paint).box(x, 11, 19, 7, 3, 1, paint).box(x, 15, 8, 7, 1, 8, paint)
  for (const z of [12, 48]) v.box(6, 6, z - 1, 20, 2, 2, p.iron)
  for (const x of [7, 23]) for (const z of [9, 45]) for (let y = 7; y < 13; y++) v.box(x, y, z, 2, 1, 2, y % 2 ? p.redPaint : p.steelPale)
  // Dash, wheel, windscreen frame
  v.box(6, 9, 20, 20, 6, 2, paint).box(8, 13, 22, 16, 2, 1, p.rubber).box(9, 14, 22, 2, 1, 1, p.warmGlass)
  v.box(7, 14, 24, 6, 1, 1, p.iron).box(7, 11, 24, 6, 1, 1, p.iron).box(7, 11, 24, 1, 4, 1, p.iron).box(12, 11, 24, 1, 4, 1, p.iron).box(9, 12, 23, 2, 2, 2, p.iron)
  v.box(5, 15, 20, 1, 6, 1, p.steel).box(26, 15, 20, 1, 6, 1, p.steel).box(5, 20, 20, 22, 1, 1, p.steel).box(6, 15, 20, 20, 1, 1, p.steel)
  // Two bucket seats with harness
  for (const x of [7, 18]) {
    v.box(x, 7, 28, 7, 2, 8, p.leather).box(x, 9, 28, 1, 1, 7, p.leather).box(x + 6, 9, 28, 1, 1, 7, p.leather)
    v.box(x, 8, 35, 7, 10, 2, p.leather).box(x + 1, 18, 35, 5, 2, 2, p.leather).box(x + 1, 9, 34, 1, 8, 1, p.redPaint).box(x + 5, 9, 34, 1, 8, 1, p.redPaint)
  }
  v.box(15, 7, 24, 2, 3, 12, p.iron).box(15, 10, 26, 1, 3, 1, p.steelPale).box(15, 13, 26, 1, 1, 1, p.redPaint)
  // Roll hoop, braces, light bar
  v.box(5, 7, 38, 2, 16, 2, p.steel).box(25, 7, 38, 2, 16, 2, p.steel).box(6, 22, 38, 20, 2, 2, p.steel)
  for (const x of [5, 25]) for (let i = 0; i < 12; i++) v.box(x, 21 - i, 40 + i, 2, 2, 1, p.steel)
  for (const x of [8, 13, 18]) v.box(x + 1, 24, 38, 4, 3, 2, p.iron).box(x + 2, 24, 37, 2, 3, 1, p.warmGlass)
  // Engine out in the open, with stacks
  v.box(10, 7, 41, 12, 6, 12, p.iron).box(11, 13, 42, 10, 2, 9, p.steel).box(13, 15, 44, 6, 2, 5, p.redPaint)
  for (const x of [8, 22]) { for (let z = 42; z < 52; z += 3) v.box(x, 9, z, 2, 3, 2, p.steelPale); v.box(x, 8, 52, 2, 2, 7, p.rust).box(x, 9, 58, 2, 4, 2, p.rust) }
  // Rear arches, spare wheel, jerry can, crate strap
  for (const x of [1, 24]) v.box(x, 15, 41, 7, 1, 14, paint).box(x, 12, 40, 7, 3, 1, paint).box(x, 12, 55, 7, 3, 1, paint).box(x + 2, 12, 56, 3, 1, 1, p.redGlass)
  v.box(7, 5, 55, 18, 2, 3, p.steel).cyl(2, 16, 12, 55, 6, 4, p.rubber).cyl(2, 16, 12, 58, 3.6, 1, p.rim).box(15, 11, 58, 2, 2, 1, p.steel)
  v.box(28, 7, 30, 3, 7, 5, p.greenPaint).box(29, 14, 31, 1, 1, 3, p.greenPaint).box(28, 9, 32, 3, 1, 1, p.strap).box(27, 6, 29, 4, 1, 7, p.iron)
  // Rolled canvas on the other side, race number, whip aerial
  v.cyl(2, 2.5, 9, 24, 2, 13, p.canvas).box(1, 7, 27, 4, 4, 1, p.strap).box(1, 7, 33, 4, 4, 1, p.strap)
  v.box(26, 24, 39, 1, 10, 1, p.iron)
  for (let i = 0; i < 6; i++) v.box(26, 31 - (i >> 2), 40 + i, 1, 3 - (i >> 1), 1, p.coralPaint)
  v.side('left').text(26, 7, -5, '07', p.iron); v.side('right').text(41 - 27, 7, -5, '07', p.iron)
  return {
    name: 'buggy',
    children: [
      { name: 'chassis', grids: [{ vox: v, opts: { ...LOOK, origin: [16, 0, 30.5] }, far: (g) => { g.box(26, 24, 39, 1, 11, 9, null) } }] },
      wheel('wheel_fl', -13, -18.5), wheel('wheel_fr', 13, -18.5), wheel('wheel_rl', -13, 17.5), wheel('wheel_rr', 13, 17.5),
      { name: 'seat_0', at: [-5.5 * S, 9 * S, 1.5 * S] }, { name: 'seat_1', at: [5.5 * S, 9 * S, 1.5 * S] },
    ],
  }
}

export function health(): Part {
  const v = new Vox(20, 17, 12, 4)
  v.box(0, 0, 0, 20, 13, 12, p.medGreen)
  for (const x of [0, 19]) for (const z of [0, 11]) v.box(x, 0, z, 1, 13, 1, null)
  v.box(0, 7, 0, 20, 1, 12, (x, y, z) => (v.has(x, y, z) ? p.iron : undefined))
  for (const s of ['front', 'back'] as const) {
    const f = v.side(s)
    f.box(8, 1, 1, 4, 10, 1, p.linen).box(5, 4, 1, 10, 4, 1, p.linen)
    for (const u of [2, 16]) f.box(u, 6, 0, 2, 3, 1, p.steelPale)
  }
  for (const x of [0, 17]) for (const z of [0, 9]) v.box(x, 0, z, 3, 2, 3, p.steelPale).box(x, 11, z, 3, 2, 3, p.steelPale)
  v.box(6, 13, 5, 2, 2, 2, p.iron).box(12, 13, 5, 2, 2, 2, p.iron).box(6, 15, 5, 8, 2, 2, p.leather)
  v.box(9, 13, 0, 2, 1, 4, p.linen).box(8, 13, 1, 4, 1, 2, p.linen)
  return { name: 'health', grids: [{ vox: v, opts: { ...LOOK, size: 0.032, origin: [10, 0, 6] } }] }
}

export function flag(): Part {
  const v = new Vox(12, 56, 12, 4)
  v.box(1, 0, 1, 10, 2, 10, p.stone).box(2, 2, 2, 8, 2, 8, p.stoneDark).cyl(1, 6, 4, 6, 2.2, 3, p.iron)
  v.box(5, 4, 5, 2, 50, 2, p.beamPale)
  for (const y of [12, 34, 51]) v.cyl(1, 6, y, 6, 1.6, 1, p.rope)
  v.cyl(1, 6, 54, 6, 1.9, 1, p.steelPale).box(5, 55, 5, 2, 2, 2, p.steelPale)
  // Cloth flies towards +X, rippling, with a bleached band and a torn end
  const c = new Vox(30, 20, 9, 3)
  for (let x = 0; x < 30; x++) {
    const z = 4 + Math.round(Math.sin(x / 4.2) * (x / 30) * 2.6), drop = Math.round((x / 30) * 2), torn = x > 26 ? [3, 0, 5][x % 3]! : 0
    c.box(x, 1 - drop + torn, z, 1, 18 - torn * 1.5, 1, p.team)
    c.box(x, 1 - drop + torn, z, 1, 18 - torn * 1.5, 1, (_x, y) => (y + drop === 4 || y + drop === 15 ? p.teamShade : undefined))
    if (Math.abs(x - 13) < 4) c.box(x, 10 - drop - (4 - Math.abs(x - 13)), z, 1, 2 * (4 - Math.abs(x - 13)), 1, p.teamShade)
  }
  return {
    name: 'flag', grids: [{ vox: v, opts: { ...LOOK, size: 0.05, origin: [6, 0, 6], ground: true } }],
    children: [{ name: 'cloth', at: [0.05, 1.68, 0], grids: [{ vox: c, opts: { ...LOOK, size: 0.05, origin: [0, 0, 4], tol: 0.2, dark: 0.45 } }] }],
  }
}
