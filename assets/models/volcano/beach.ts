// Villages, the hot-spring hotel and everything its guests left behind.
import { hash, Vox, type Mat } from '../../voxel.ts'
import type { Part } from '../../glb.ts'
import { blend, type Block } from '../../solids.ts'
import * as p from '../../palette.ts'
import { chip, flowerBox, lantern, pot, window } from '../../kit.ts'
import { B, bamboo, bambooFlat, basaltDark, cloth, clothFlat, D, far, grid, hot, hotter, model, SIDES, spring, thatch, thatchDark, twice } from './kit.ts'

const S = 0.125
/** One thick layer of thatch with a ragged hem. */
function layer(v: Vox, x: number, y: number, z: number, w: number, h: number, d: number, seed: number) {
  v.box(x, y, z, w, h, d, thatch)
  for (let i = 0; i < w; i += 2) for (const k of [z, z + d - 1]) v.box(x + i, y, k, 2, Math.floor(hash(i, k, 0, seed) * 3), 1, null)
  for (let i = 0; i < d; i += 2) for (const k of [x, x + w - 1]) v.box(k, y, z + i, 1, Math.floor(hash(i, k, 1, seed) * 3), 2, null)
}

export function hut(): Part {
  const v = new Vox(64, 48, 56, 2)
  // Bamboo walls with corner posts; the roof overhangs by half a metre.
  v.box(4, 0, 4, 56, 24, 48, bamboo).box(6, 0, 6, 52, 24, 44, null)
  for (const x of [3, 58]) for (const z of [3, 50]) v.box(x, 0, z, 3, 24, 3, p.beam)
  v.box(4, 12, 4, 56, 1, 48, (x, y, z) => (v.has(x, y, z) ? p.ropeFlat : undefined))
  v.box(22, 0, 48, 20, 21, 6, null).box(20, 0, 50, 2, 24, 3, p.beamPale).box(42, 0, 50, 2, 24, 3, p.beamPale).box(20, 21, 50, 24, 2, 3, p.beamPale)
  layer(v, 0, 24, 0, 64, 4, 56, 101); layer(v, 2, 28, 2, 60, 5, 52, 102); layer(v, 12, 33, 12, 40, 5, 32, 103); layer(v, 14, 38, 14, 36, 5, 28, 104)
  v.box(18, 43, 26, 28, 2, 4, thatchDark).box(12, 43, 27, 40, 1, 2, p.beam).box(30, 45, 27, 4, 3, 2, clothFlat)
  for (const s of ['left', 'right', 'back'] as const) { const f = v.side(s), u = f.w / 2 - 6; f.box(u - 1, 9, -6, 14, 10, 3, null).box(u - 2, 8, -5, 16, 1, 3, p.beamPale).box(u - 2, 19, -5, 16, 1, 3, p.beamPale); for (let i = 0; i < 5; i++) f.box(u, 18 - i, -4 + i, 12, 1, 1, thatchDark) }
  const F = v.side('front')
  // Two surfboards, one of them with a bite out of it
  F.box(8, 0, -3, 4, 21, 1, p.linen).box(9, 21, -3, 2, 2, 1, p.linen).box(9, 2, -2, 2, 17, 1, p.coral).box(13, 0, -3, 4, 19, 1, p.teal).box(14, 19, -3, 2, 2, 1, p.teal).box(15, 10, -3, 2, 4, 1, null)
  lantern(F, 46, 15)
  F.box(47, 4, -3, 9, 6, 1, p.driftA).text(48, 5, -2, 'HI', p.linen)
  for (const x of [15, 47]) v.box(x, 22, 6, 2, 2, 44, p.beam)
  v.box(8, 14, 7, 14, 1, 4, p.driftB).box(10, 15, 8, 2, 3, 2, p.terracotta).box(14, 15, 8, 3, 2, 2, p.tealPale)
  v.box(44, 14, 7, 12, 6, 1, p.linen).box(45, 15, 8, 10, 4, 1, p.tealPale).box(48, 15, 8, 4, 2, 1, hot)
  const mat = new Vox(52, 1, 44, 1).box(0, 0, 0, 52, 1, 44, p.driftZ).box(16, 0, 8, 20, 1, 28, p.coral).box(18, 0, 10, 16, 1, 24, p.linen)
  return model('hut', grid(v, S), { ...grid(mat, S), opts: { ...grid(mat, S).opts, ground: false, origin: [26, 0.8, 22] }, far: () => false })
}

export function stiltHut(): Part {
  const v = new Vox(56, 59, 56, 2)
  for (const x of [3, 49]) for (const z of [3, 49]) v.box(x, 0, z, 4, 46, 4, p.beam)
  for (const s of SIDES) { const f = v.side(s); f.box(7, 14, -5, 42, 2, 2, p.beamPale) }
  v.box(0, 22, 0, 56, 2, 56, p.driftZ).box(1, 21, 1, 54, 1, 54, p.beam)
  for (const x of [3, 50]) { v.box(x, 24, 8, 3, 22, 40, bamboo); v.box(x, 32, 20, 3, 8, 16, null).box(x, 31, 19, 3, 1, 18, p.beamPale).box(x, 40, 19, 3, 1, 18, p.beamPale) }
  layer(v, 0, 46, 0, 56, 4, 56, 111); layer(v, 4, 50, 4, 48, 3, 48, 112)
  v.box(4, 52, 4, 48, 1, 48, thatch).box(12, 53, 27, 32, 2, 2, p.beam)
  v.box(26, 53, 26, 4, 6, 4, p.redPaint)
  // Curtains, a lamp and washing
  for (const s of ['front', 'back'] as const) { const f = v.side(s); f.box(7, 43, -4, 42, 3, 1, clothFlat); for (let u = 7; u < 49; u += 6) f.box(u, 41, -4, 3, 2, 1, clothFlat); lantern(f, 5, 30) }
  for (const s of ['left', 'right'] as const) flowerBox(v.side(s), 21, 28, 14)
  v.box(28, 42, 28, 1, 4, 1, p.iron).box(27, 39, 27, 3, 3, 3, p.warmGlass)
  return model('stilt_hut', grid(v, S))
}

/** The Simmering Arms: tiled hall round an open pool. */
export function spaHouse(): Part {
  const v = new Vox(128, 52, 96, 2)
  v.box(1, 0, 1, 126, 35, 94, p.cream).box(3, 0, 3, 122, 35, 90, null)
  for (const s of SIDES) {
    const f = v.side(s), door = f.w === 128 ? [48, 32] : [38, 20], [u, w] = door as [number, number]
    f.box(0, 0, -1, f.w, 9, 1, p.stoneSmall)
    f.box(2, 0, -3, f.w - 4, 12, 1, p.tealPale).box(2, 12, -3, f.w - 4, 1, 1, p.teal)
    chip(f, 2, 10, f.w - 4, 20, s.length * 5, 0.2, 2)
    for (let i = 0; i < f.w; i += 16) if (i < u - 4 || i > u + w + 1) f.box(i, 0, -1, 3, 35, 1, p.beam)
    f.box(f.w - 3, 0, -1, 3, 35, 1, p.beam)
    f.box(u, 0, -5, w, 35, 6, null).box(u - 2, 0, -3, 2, 35, 3, p.beam).box(u + w, 0, -3, 2, 35, 3, p.beam).box(u - 2, 31, -3, w + 4, 3, 3, p.beam)
    // Split curtains above head height, each with a steam mark
    for (let i = 0; i + 7 <= w; i += 8) { f.box(u + i, 24, -2, 7, 7, 1, cloth); for (const k of [1, 3, 5]) f.box(u + i + k, 26, -1, 1, 3, 1, p.linen) }
    if (f.w === 128) for (const i of [14, 98]) window(f, i, 14, 16, 12, { frame: p.linen, lintel: p.beamPale }); else for (const i of [12, 70]) window(f, i, 14, 14, 12, { frame: p.linen, lintel: p.beamPale })
    lantern(f, u - 6, 20); lantern(f, u + w + 5, 20)
  }
  // Roof: a deck with tiled eaves, open over the pool.
  v.box(0, 35, 0, 128, 7, 96, p.white).box(3, 41, 3, 122, 1, 90, p.driftZ)
  for (const s of SIDES) { const f = v.side(s); f.box(0, 36, 0, f.w, 2, 1, p.tileRun).box(0, 38, -1, f.w, 4, 2, p.tileRun) }
  v.box(46, 34, 30, 37, 9, 37, null)
  for (const [x, z, w, d] of [[46, 30, 37, 1], [46, 66, 37, 1], [46, 30, 1, 37], [82, 30, 1, 37]] as const) v.box(x, 35, z, w, 7, d, p.beam)
  for (const [x, z] of [[10, 10], [112, 10], [10, 78], [112, 78]] as const) pot(v, x + 3, 42, z + 3, 2.6, p.leaf, 0.12)
  const F = v.side('front')
  F.box(44, 41, -2, 40, 10, 2, p.tealDark).box(44, 41, 0, 40, 1, 1, p.beamPale).box(44, 50, 0, 40, 1, 1, p.beamPale).text(47, 43, 0, 'HOT', p.linen).text(63, 43, 0, 'TUBS', p.linen)
  // The pool: a step round warm water.
  const floor = new Vox(122, 2, 90, 1).box(0, 0, 0, 122, 1, 90, p.tealPale)
  floor.box(41, 0, 25, 40, 1, 40, p.stoneSmall).box(44, 0, 28, 34, 1, 34, spring)
  for (const [x, z] of [[10, 12], [98, 12], [10, 66], [98, 66]] as const) floor.box(x, 0, z, 14, 1, 10, p.linen).box(x + 2, 0, z + 2, 10, 1, 6, p.coral)
  return model('spa_house', grid(v, S), { ...grid(floor, S), opts: { ...grid(floor, S).opts, ground: false, origin: [61, 0.7, 45] } })
}

export function tub(): Part {
  const v = new Vox(27, 10, 27, 3), c = 13.5
  // Square inside a ring of staves so nobody bumps into air.
  v.box(0, 0, 0, 27, 7, 27, p.warmY).box(3, 1, 3, 21, 7, 21, null).box(3, 0, 3, 21, 5, 21, spring)
  for (const [x, z] of [[0, 0], [26, 0], [0, 26], [26, 26]] as const) v.box(x, 0, z, 1, 8, 1, null)
  v.box(0, 2, 0, 27, 1, 27, (x, y, z) => (v.has(x, y, z) && (x < 1 || z < 1 || x > 25 || z > 25) ? p.iron : undefined))
  v.box(0, 7, 0, 27, 1, 27, (x, _y, z) => (x < 3 || z < 3 || x > 23 || z > 23 ? p.driftA : undefined)).box(0, 7, 0, 1, 1, 1, null)
  // Occupied
  v.box(c + 1, 5, c - 4, 5, 2, 4, p.lemon).box(c + 3, 7, c - 4, 3, 3, 4, p.lemon).box(c + 6, 7, c - 3, 2, 1, 2, p.bill).set(c + 5, 8, c - 5, p.eye)
  v.box(20, 8, 1, 6, 1, 2, p.linen)
  return model('tub', grid(v, S))
}

const wedge = (a: Mat, b: Mat, c: number) => (x: number, _y: number, z: number) => (Math.floor(((Math.atan2(z + 0.5 - c, x + 0.5 - c) / Math.PI + 1) * 4) + 0.5) & 1 ? a : b)
export function parasol(): Part {
  const v = new Vox(26, 24, 26, 1), c = 13, skin = wedge(clothFlat, p.linen, c)
  v.box(12, 0, 12, 2, 22, 2, p.beamPale).box(10, 0, 10, 6, 1, 6, p.stoneDark)
  for (const [y, r] of [[17, 13], [18, 12], [19, 10], [20, 7.5], [21, 4.5]] as const) v.cyl(1, c, y, c, r, 1, skin)
  v.cyl(1, c, 17, c, 11, 1, null).cyl(1, c, 18, c, 9, 1, null).box(12, 17, 12, 2, 6, 2, p.beamPale).box(12, 22, 12, 2, 2, 2, clothFlat)
  return model('parasol', grid(v, S))
}

export function sunbed(): Part {
  const v = new Vox(16, 16, 35, 1)
  for (const x of [1, 13]) { v.box(x, 0, 3, 2, 6, 2, p.beamPale).box(x, 0, 30, 2, 6, 2, p.beamPale).box(x, 5, 1, 2, 2, 33, p.beamPale) }
  v.box(0, 7, 9, 16, 1, 25, p.linen)
  for (let i = 0; i < 9; i++) v.box(0, 7 + i, 9 - i, 16, 1, 1, i > 5 ? p.linen : clothFlat).box(1, 6 + i, 9 - i, 14, 1, 1, p.beamPale)
  v.box(0, 7, 13, 16, 1, 4, clothFlat).box(0, 7, 22, 16, 1, 4, clothFlat)
  return model('sunbed', grid(v, 0.0625))
}

export function torch(): Part {
  const v = new Vox(9, 45, 9, 1)
  v.box(3, 0, 3, 3, 34, 3, bambooFlat)
  for (const y of [8, 17, 26]) v.box(2, y, 2, 5, 1, 5, p.ropeFlat)
  v.box(1, 34, 1, 7, 2, 7, p.beam).box(2, 32, 2, 5, 2, 5, p.beam)
  v.box(2, 36, 2, 5, 4, 5, hot).box(3, 40, 2, 3, 3, 4, hot).box(4, 43, 3, 2, 2, 2, hotter).box(3, 36, 7, 3, 3, 1, hotter).box(3, 36, 1, 3, 2, 1, hotter)
  return model('torch', grid(v, 0.0625))
}

export function warning(): Part {
  const v = new Vox(42, 38, 6, 1), F = v.side('front')
  for (const u of [5, 34]) F.box(u, 0, -5, 3, 36, 2, p.beam)
  F.box(1, 12, -3, 40, 24, 2, p.redPaint).box(3, 14, -1, 36, 20, 1, p.linen)
  F.text(8, 27, 0, 'NO', p.redPaint).text(18, 27, 0, 'LAVA', p.redPaint).text(9, 21, 0, 'DIVING', p.redPaint)
  // The smaller print: somebody has corrected it by hand.
  F.text(5, 15, 0, 'OK', p.tealDark).text(15, 15, 0, 'ONCE', p.tealDark)
  F.box(33, 15, 0, 5, 1, 1, hot).box(35, 16, 0, 2, 3, 1, basaltDark)
  return model('warning', grid(v, 0.0625))
}

/** The Duck of Destiny. It has seen things. It wears shades. */
export function bigDuck(): Part {
  const v = new Vox(33, 36, 40, 1), c = 16.5
  v.ellipsoid(c, 9, 17, 16, 10.5, 17, p.lemon).fill(0, -2, 0, 33, 0, 40, () => true, null)
  v.box(0, 0, 0, 33, 1, 40, (x, y, z) => (v.has(x, y + 1, z) ? p.lemonDeep : undefined))
  v.ellipsoid(c, 9, 17, 14, 9, 15, p.lemon).fill(3, 14, 0, 30, 21, 6, (x, y, z) => Math.abs(x - c) < 7 - (y - 14) * 0.5 && z > 6 - (y - 13), p.lemon)
  for (const s of [-1, 1]) v.ellipsoid(c + s * 14, 11, 15, 2.6, 6, 10, p.lemonDeep)
  v.ellipsoid(c, 25.5, 25.5, 9.4, 9.6, 9.4, p.lemon)
  v.box(11, 21, 33, 11, 2, 7, p.bill).box(12, 23, 33, 9, 2, 6, p.bill).box(12, 20, 33, 9, 1, 5, p.redPaint)
  // Shades
  v.box(7, 28, 32, 19, 1, 4, p.eye)
  for (const x of [7, 18]) v.box(x, 24, 32, 8, 5, 4, p.eye).box(x + 1, 27, 36, 2, 1, 1, p.linen).box(x + 2, 26, 36, 1, 1, 1, p.linen)
  for (const x of [6, 26]) v.box(x, 27, 22, 1, 2, 12, p.eye)
  v.box(15, 34, 23, 3, 2, 3, p.lemonDeep)
  return model('big_duck', grid(v, 0.15, { tol: 0.25 }))
}

export const BEACH: Record<string, () => Part> = { hut, stilt_hut: stiltHut, spa_house: spaHouse, tub, parasol, sunbed, torch, warning, big_duck: bigDuck }

const stripes = blend([cloth, p.linen]), reed = blend([bamboo]), straw = blend([thatch])
const hutFar = (rich: boolean): Block[] => [
  ...twice((s) => [B(reed, s * 3.35, 0, 0, 0.3, 3, 6, 'Y'), B(reed, s * 2.35, 0, 2.85, 2.3, 3, 0.3, 'Y'), ...(rich ? [D(p.shadow, s > 0 ? 'X' : 'x', 3.52, 0, 1.1, 1.6, 1.2)] : [])]),
  B(reed, 0, 0, -2.85, 7, 3, 0.3, 'Y'), B(straw, 0, 3, 0, 8, 0.6, 7), B(straw, 0, 3.6, 0, 7.5, 0.55, 6.5, 'y'), B(straw, 0, 4.2, 0, 5, 1.2, 4, 'y'), B(thatchDark, 0, 5.4, 0, 3.5, 0.25, 0.5, 'y'), B(clothFlat, 0, 5.6, 0, 0.5, 0.35, 0.25, 'y'),
  ...(rich ? [D(p.linen, 'Z', 3.12, -2.75, 0, 0.5, 2.8), D(p.teal, 'Z', 3.12, -2.1, 0, 0.5, 2.6), D(p.shadow, 'z', 3.02, 0, 1.1, 1.6, 1.2)] : []),
]
const spaFar = (rich: boolean): Block[] => [
  ...twice((s) => [
    ...twice((q) => [B(p.cream, s * 5.5, 0, q * 5.8, 5, 4.4, 0.4, 'Y'), B(p.cream, s * 7.8, 0, q * 3.6, 0.4, 4.4, 4.7, 'Y'), ...(rich ? [D(p.glass, q > 0 ? 'Z' : 'z', 6, s * 5.3, 1.75, 2, 1.5), D(p.stoneSmall, q > 0 ? 'Z' : 'z', 6, s * 5.5, 0, 5, 1.1), D(p.glass, s > 0 ? 'X' : 'x', 8, q * 3.6, 1.75, 1.75, 1.5)] : [])]),
    B(p.white, s * 5.15, 4.4, 0, 5.7, 0.78, 12, 'y'), D(blend([p.tileRun]), s > 0 ? 'X' : 'x', 8, 0, 4.5, 12, 0.7), D(blend([p.tileRun]), s > 0 ? 'Z' : 'z', 6, 0, 4.5, 16, 0.7), B(p.white, 0, 4.4, s * 4.15, 4.6, 0.78, 3.7, 'yxX'),
    D(cloth, s > 0 ? 'Z' : 'z', 5.8, 0, 3, 4, 0.9), D(cloth, s > 0 ? 'X' : 'x', 7.8, 0, 3, 2.5, 0.9),
    B(blend([p.driftZ]), s * 5.15, 5.17, 0, 5.5, 0.05, 11.6, 'yxXzZ'), B(blend([p.driftZ]), 0, 5.17, s * 4.15, 4.6, 0.05, 3.4, 'yxXzZ'),
  ]),
  B(p.tealDark, 0, 5.2, 5.85, 5, 1.2, 0.25, 'y'), D(blend([p.linen, p.tealDark]), 'Z', 5.98, 0, 5.45, 3.9, 0.6), B(spring, 0, 0, 0, 4.3, 0.04, 4.3, 'xXzZ'),
]
const torchFar = () => far('torch', [B(bambooFlat, 0, 0, 0, 0.2, 2.1, 0.2), B(p.beam, 0, 2.05, 0, 0.45, 0.2, 0.45), B(hot, 0, 2.25, 0, 0.32, 0.5, 0.32)])
export const BEACH_FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = {
  hut: { lod2: () => far('hut', hutFar(true)) },
  stilt_hut: { lod2: () => far('stilt_hut', [...twice((s) => twice((q) => [B(p.beam, s * 3.1, 0, q * 3.1, 0.5, 2.7, 0.5, 'Y')])), B(p.beam, 0, 2.7, 0, 7, 0.3, 7, 'y'), ...twice((s) => [B(reed, s * 2.95, 3, 0, 0.35, 2.75, 5, 'yY'), D(p.shadow, s > 0 ? 'X' : 'x', 3.14, 0, 4, 2, 1)]), B(straw, 0, 5.75, 0, 7, 0.5, 7), B(straw, 0, 6.25, 0, 6, 0.4, 6, 'y'), B(p.redPaint, 0, 6.6, 0, 0.5, 0.75, 0.5, 'yxz'), ...twice((q) => [B(clothFlat, 0, 5.2, q * 3.1, 5.2, 0.55, 0.1)])]) },
  spa_house: { lod2: () => far('spa_house', spaFar(true)) },
  tub: { lod2: () => far('tub', [B(blend([p.warmY, p.iron], [5, 1]), 0, 0, 0, 3.4, 0.95, 3.4), B(spring, 0, 0.95, 0, 2.7, 0.03, 2.7, 'yxXzZ'), B(p.lemon, 0.45, 0.8, -0.25, 0.65, 0.45, 0.5)]) },
  parasol: { lod2: () => far('parasol', [B(p.beamPale, 0, 0, 0, 0.25, 2.1, 0.25), B(stripes, 0, 2.1, 0, 3.1, 0.3, 2.2), B(stripes, 0, 2.1, 0, 2.2, 0.3, 3.1), B(stripes, 0, 2.4, 0, 1.7, 0.3, 1.7, 'y'), B(clothFlat, 0, 2.7, 0, 0.25, 0.25, 0.25, 'y')]) },
  sunbed: { lod2: () => far('sunbed', [B(p.beamPale, 0, 0, 0.1, 0.85, 0.44, 1.9), B(stripes, 0, 0.44, 0.3, 1, 0.07, 1.6, 'y'), B(p.linen, 0, 0.44, -0.8, 1, 0.5, 0.5)]) },
  torch: { lod1: torchFar, lod2: torchFar },
  warning: { lod2: () => far('warning', [...twice((s) => [B(p.beam, s * 0.92, 0, -0.1, 0.2, 2.25, 0.12)]), B(p.redPaint, 0, 0.75, 0.05, 2.5, 1.5, 0.15), D(blend([p.linen, p.redPaint], [3, 1]), 'Z', 0.15, 0, 0.88, 2.25, 1.25)]) },
  big_duck: { lod2: () => far('big_duck', [B(p.lemon, 0, 0, -0.45, 4.3, 2.4, 4.6), B(p.lemon, 0, 2.4, -0.4, 3, 0.4, 3.6, 'y'), B(p.lemon, 0, 2.7, 0.85, 2.6, 2.4, 2.6), B(p.lemonDeep, 0, 5.1, 0.7, 0.45, 0.25, 0.45, 'y'), B(p.bill, 0, 3.05, 2.5, 1.6, 0.6, 1), B(p.eye, 0, 3.6, 1.85, 2.8, 0.75, 0.9)]) },
}
