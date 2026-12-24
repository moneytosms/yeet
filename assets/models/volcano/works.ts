// What people have bolted onto the mountain: the research platform and the cable car.
import { hash, Vox } from '../../voxel.ts'
import type { Part } from '../../glb.ts'
import { blend, type Block } from '../../solids.ts'
import * as p from '../../palette.ts'
import { chip, lantern, window } from '../../kit.ts'
import { B, cloth, clothFlat, D, far, floorText, grid, grit, hazard, hot, model, SIDES, twice } from './kit.ts'

const S = 0.125
const PLANKS = [p.driftA, p.driftB, p.driftC, p.driftD]
const plank = (n: number, seed: number) => PLANKS[Math.floor(hash(n, 1, 0, seed) * 4)]!

/** Rope bridge. Somebody ran out of planks and used a door. */
export function catwalk(): Part {
  const v = new Vox(24, 13, 64, 1)
  for (const x of [2, 20]) v.box(x, 0, 0, 2, 1, 64, p.beam)
  for (let z = 0, n = 0; z < 64; z += 4, n++) {
    if (n === 11) continue
    const l = Math.floor(hash(n, 2, 0, 71) * 2), r = Math.floor(hash(n, 3, 0, 71) * 2)
    v.box(l, 1, z, 24 - l - r, 1, n % 5 === 3 ? 4 : 3, plank(n, 71))
  }
  v.box(1, 1, 24, 22, 1, 10, p.teal).box(3, 1, 25, 8, 1, 8, p.tealDark).box(13, 1, 25, 8, 1, 8, p.tealDark).box(20, 2, 28, 1, 1, 2, p.steelPale)
  for (const x of [0, 23]) {
    for (const z of [2, 21, 41, 60]) v.box(x, 0, z, 1, 13, 1, p.beamPale)
    for (let z = 0; z < 64; z++) { const sag = Math.round(Math.sin((((z + 17) % 19.5) / 19.5) * Math.PI) * 2); v.set(x, 11 - sag, z, p.ropeFlat); if (z % 2) v.set(x, 6 - (sag >> 1), z, p.ropeFlat) }
  }
  return model('catwalk', { ...grid(v, S, { ground: false }), opts: { ...grid(v, S).opts, ground: false, origin: [12, -0.4, 32] } })
}

/** Lattice leg. Tall, so it is drawn in large pieces. */
export function trestle(): Part {
  const v = new Vox(12, 88, 12, 1)
  for (const x of [3, 8]) for (const z of [3, 8]) v.box(x, 0, z, 1, 88, 1, p.rust)
  for (let y = 5; y < 88; y += 12) { v.box(2, y, 2, 8, 1, 8, p.beam).box(4, y, 4, 4, 1, 4, null); for (const s of SIDES) { const f = v.side(s), up = (y / 12) & 1; for (let i = 0; i < 4 && y < 77; i++) f.box(up ? 4 + i : 7 - i, y + 1 + i * 3, -4, 1, 3, 1, p.steel) } }
  for (const s of SIDES) v.side(s).box(3, 0, 0, 6, 3, 1, p.stoneDark).box(4, 0, -2, 4, 4, 2, p.stoneDark)
  v.box(1, 87, 1, 10, 4, 10, null).box(1, 87, 1, 10, 1, 10, p.beam)
  return model('trestle', grid(v, 0.25, { tol: 0.5 }))
}

export function labDeck(): Part {
  const v = new Vox(96, 13, 96, 1)
  v.box(0, 0, 0, 96, 3, 96, p.rust).box(3, 0, 3, 90, 2, 90, null)
  for (let i = 15; i < 90; i += 21) v.box(i, 0, 3, 3, 2, 90, p.beam)
  v.box(0, 4, 0, 96, 1, 96, p.driftZ).box(0, 3, 0, 96, 1, 96, p.beam)
  for (const [x, z, w, d] of [[8, 30, 12, 9], [70, 62, 16, 5], [62, 8, 5, 13]] as const) v.box(x, 4, z, w, 1, d, p.steelPale)
  // Advice for new staff, one word a side.
  floorText(v, 34, 4, 84, 'DO NOT', p.linen); floorText(v, 40, 4, 90, 'POKE', p.linen)
  for (const s of ['front', 'back'] as const) {
    const f = v.side(s)
    for (const u of [0, 70]) { f.box(u, 5, -3, 26, 3, 3, hazard).box(u, 10, -3, 26, 3, 3, hazard); for (const k of [1, 12, 23]) f.box(u + k, 5, -2, 2, 7, 1, p.iron) }
  }
  for (const s of SIDES) v.side(s).box(0, 1, 0, 96, 2, 1, p.iron)
  return model('lab_deck', { ...grid(v, S), opts: { ...grid(v, S).opts, ground: false, origin: [48, 0.2, 48] } })
}

export function lab(): Part {
  const v = new Vox(56, 31, 40, 2)
  v.box(1, 0, 1, 54, 26, 38, p.enamel).box(3, 0, 3, 50, 26, 34, null)
  for (const s of SIDES) {
    const f = v.side(s)
    f.box(0, 0, -1, f.w, 3, 2, p.steel).box(1, 5, -1, f.w - 2, 3, 1, p.teal).box(0, 3, -1, 2, 23, 2, p.steelPale).box(f.w - 2, 3, -1, 2, 23, 2, p.steelPale)
    for (let u = 0; u < f.w; u += 8) if (u) f.box(u, 8, -1, 1, 17, 1, p.steelPale)
  }
  v.box(0, 26, 0, 56, 3, 40, p.steelPale).box(1, 28, 1, 54, 1, 38, p.enamel)
  for (let z = 6; z < 36; z += 7) v.box(3, 28, z, 50, 1, 1, p.steelPale)
  for (const s of ['front', 'back'] as const) {
    const f = v.side(s)
    f.box(18, 0, -4, 20, 26, 6, null).box(16, 0, -2, 2, 26, 3, p.tealDark).box(38, 0, -2, 2, 26, 3, p.tealDark).box(16, 24, -2, 24, 2, 3, p.tealDark)
    window(f, 5, 12, 7, 7, { frame: p.steelPale }); window(f, 44, 12, 7, 7, { frame: p.steelPale })
    f.box(20, 26, 0, 16, 5, 1, p.redPaint)
  }
  v.side('front').text(22, 26, 1, 'LAB', p.linen); v.side('back').text(22, 26, 1, 'EXIT', p.linen)
  for (const s of ['left', 'right'] as const) { const f = v.side(s); f.box(12, 11, -1, 16, 9, 1, p.linen); f.text(14, 13, 0, s === 'left' ? 'NO' : 'OUCH', p.redPaint) }
  // Shelves of samples along both ends, and the stick.
  for (const x of [3, 49]) {
    for (const y of [9, 17]) { v.box(x, y, 4, 4, 1, 32, p.steelPale); for (let z = 6; z < 34; z += 5) v.box(x + 1, y + 1, z, 2, 2 + Math.floor(hash(z, y, x) * 3), 2, [hot, p.teal, p.leafPale, p.redPaint][Math.floor(hash(z, y, x, 2) * 4)]!) }
  }
  v.box(10, 25, 19, 36, 1, 2, p.warmGlass)
  return model('lab', grid(v, S))
}

export function mast(): Part {
  const v = new Vox(20, 80, 20, 1)
  const paint = (_x: number, y: number) => (Math.floor(y / 14) & 1 ? p.linen : p.redPaint)
  for (const x of [7, 12]) for (const z of [7, 12]) v.box(x, 0, z, 1, 74, 1, paint)
  for (let y = 4; y < 74; y += 7) v.box(7, y, 7, 6, 1, 6, paint).box(8, y, 8, 4, 1, 4, null)
  v.box(5, 0, 5, 10, 2, 10, p.steel).box(8, 73, 8, 4, 2, 4, p.iron).box(9, 75, 9, 2, 5, 2, p.redGlass)
  v.cyl(0, 14, 52, 10, 5, 2, p.enamel).cyl(0, 15, 52, 10, 3, 2, p.steelPale).box(16, 51, 9, 3, 2, 2, p.iron)
  v.cyl(2, 10, 36, 14, 4, 2, p.enamel).box(9, 35, 15, 2, 2, 4, p.iron)
  // Windsock
  for (let i = 0; i < 4; i++) v.box(0 + i * 2, 66 - (i > 2 ? 0 : 3 - i), 9, 2, 4 - (i < 2 ? 1 : 0), 3, i & 1 ? p.linen : clothFlat)
  return model('mast', grid(v, S))
}

/** Bottom of the ticket: no refunds. */
export function station(): Part {
  const v = new Vox(112, 68, 72, 4)
  for (const s of ['left', 'right'] as const) {
    const f = v.side(s)
    f.box(0, 0, -3, 72, 40, 3, p.brick).box(0, 0, -1, 72, 40, 1, p.cream); chip(f, 0, 6, 72, 30, s.length * 3, 0.35, 2)
    f.box(0, 0, -1, 72, 6, 1, p.stoneSmall).box(28, 0, -4, 16, 24, 5, null).box(26, 0, -3, 2, 26, 4, p.beam).box(44, 0, -3, 2, 26, 4, p.beam).box(26, 24, -3, 20, 2, 4, p.beam)
    window(f, 8, 14, 11, 12, { frame: p.tealPale, bars: true }); window(f, 53, 14, 11, 12, { frame: p.tealPale, bars: true })
  }
  // Roof on steel, painted like a fairground ride.
  v.box(0, 40, 0, 112, 5, 72, p.tealDark).box(1, 44, 1, 110, 1, 70, p.tileFloor)
  for (const s of SIDES) { const f = v.side(s); for (let u = 0; u < f.w; u += 8) f.box(u, 40, 0, 8, 3, 1, (u >> 3) & 1 ? p.linen : clothFlat) }
  for (const z of [6, 34, 64]) v.box(3, 37, z, 106, 3, 3, p.beam)
  for (const x of [4, 106]) for (const z of [0, 70]) v.box(x, 0, z, 2, 40, 2, p.tealDark)
  // Winding house and its wheel
  v.box(39, 45, 9, 34, 21, 12, p.redPaint).box(38, 65, 8, 36, 2, 14, p.tealDark)
  const F = v.side('front')
  F.box(41, 47, -51, 30, 17, 1, p.linen)
  F.text(49, 55, -50, 'NO', p.redPaint, 1).text(42, 49, -50, 'REFUNDS', p.redPaint)

  v.side('back').box(41, 47, -8, 30, 17, 1, p.linen).text(48, 56, -7, 'GOOD', p.tealDark).text(50, 49, -7, 'BYE', p.tealDark)
  v.cyl(1, 56, 34, 40, 13, 3, p.steel, 9).cyl(1, 56, 33, 40, 3, 7, p.iron)
  for (let i = -10; i <= 10; i++) for (const w of [0, 1]) { v.set(56 + i, 35, 40 + w, p.steel); v.set(56 + w, 35, 40 + i, p.steel) }
  // Ticket machine, out of order since it opened.
  v.box(4, 0, 8, 8, 14, 8, p.teal).box(5, 8, 16, 6, 4, 1, p.lens).box(5, 4, 16, 6, 2, 1, p.paper)
  for (const u of [4, 105]) lantern(F, u, 28)
  const floor = new Vox(106, 1, 72, 1).box(0, 0, 0, 106, 1, 72, grit)
  for (let i = 8; i < 98; i += 8) floor.box(i, 0, 66, 4, 1, 3, p.orange)
  return model('station', grid(v, S), { ...grid(floor, S), opts: { ...grid(floor, S).opts, ground: false, origin: [53, 0.8, 36] } })
}

export function gondola(): Part {
  const v = new Vox(21, 24, 29, 1)
  v.box(1, 1, 1, 19, 20, 27, p.coralPaint).box(1, 9, 1, 19, 8, 27, p.linen)
  for (const s of SIDES) {
    const f = v.side(s)
    f.box(0, 0, 0, f.w, 2, 1, p.iron).box(0, 18, 0, f.w, 3, 1, p.coralPaint)
    for (let u = 3; u + 5 < f.w - 1; u += 8) f.box(u, 9, -1, 6, 8, 1, null).box(u, 9, -2, 6, 8, 1, p.glass)
  }
  // One window was last week's incident.
  v.side('right').box(3, 11, 0, 7, 2, 1, p.driftA).box(4, 14, 0, 6, 2, 1, p.driftC)
  v.side('front').text(7, 3, 0, '13', p.linen)
  v.box(3, 21, 3, 15, 1, 23, p.tealDark).box(9, 22, 7, 3, 2, 15, p.steel)
  return model('gondola', grid(v, S))
}

/** Two steps up to a cable. */
export function zipStep(): Part {
  const v = new Vox(24, 8, 24, 1)
  v.box(0, 0, 0, 24, 4, 24, p.stoneSmall).box(3, 4, 3, 18, 4, 18, p.stoneSmall)
  for (const s of SIDES) { const f = v.side(s); f.box(0, 3, -1, 24, 1, 1, p.stoneDark).box(3, 6, -3, 18, 2, 1, hazard) }
  v.box(5, 7, 5, 14, 1, 14, p.driftZ)
  return model('zip_step', grid(v, S))
}

export const WORKS: Record<string, () => Part> = { catwalk, trestle, lab_deck: labDeck, lab, mast, station, gondola, zip_step: zipStep }

const wood = blend([p.driftA, p.driftB, p.driftC, p.driftD]), stripes = blend([p.linen, cloth]), lattice = blend([p.rust, p.steel])
const deckBlocks: Block[] = [B(blend([p.driftZ]), 0, 0.3, 0, 12, 0.3, 12, 'y'), B(p.rust, 0, 0, 0, 12.2, 0.32, 12.2, 'Y'), ...twice((s) => twice((q) => [B(stripes, s * 4.4, 0.6, q * 5.85, 3.2, 1, 0.3, 'y')]))]
const labBlocks: Block[] = [
  ...twice((s) => [B(p.enamel, s * 3.38, 0, 0, 0.25, 3.2, 5, 'Y'), ...twice((q) => [B(p.enamel, s * 2.2, 0, q * 2.38, 2.1, 3.2, 0.25, 'Y'), D(p.glass, q > 0 ? 'Z' : 'z', 2.5, s * 2.4, 1.5, 0.9, 0.9), D(p.teal, q > 0 ? 'Z' : 'z', 2.5, s * 2.3, 0.6, 2.2, 0.4)]), D(p.teal, s > 0 ? 'X' : 'x', 3.5, 0, 0.6, 5, 0.4)]),
  B(p.steelPale, 0, 3.2, 0, 7, 0.4, 5), ...twice((s) => [B(p.redPaint, 0, 3.2, s * 2.55, 2, 0.6, 0.15)]),
]
const stationBlocks = (rich: boolean): Block[] => [
  ...twice((s) => [B(p.cream, s * 6.8, 0, -2.75, 0.4, 5, 3.5, 'Y'), B(p.cream, s * 6.8, 0, 2.75, 0.4, 5, 3.5, 'Y'), B(p.cream, s * 6.8, 3, 0, 0.4, 2, 2, 'YzZ'), ...(rich ? twice((q) => [D(p.glass, s > 0 ? 'X' : 'x', 7, q * 2.8, 1.75, 1.4, 1.5), D(p.stoneSmall, s > 0 ? 'X' : 'x', 7, q * 2.75, 0, 3.5, 0.75)]) : [])]),
  B(p.tealDark, 0, 5, 0, 13.9, 0.6, 9, 'Y'), B(p.tileFloor, 0, 5.55, 0, 13.9, 0.08, 9, 'yxXzZ'), B(p.redPaint, 0, 5.6, -2.6, 4.3, 2.6, 1.5, 'yY'), B(p.tealDark, 0, 8.15, -2.6, 4.6, 0.25, 1.75),
  D(p.linen, 'Z', -1.84, 0, 5.9, 3.7, 2.1), D(p.linen, 'z', 3.36, 0, 5.9, 3.7, 2.1), D(blend([p.redPaint, p.linen], [2, 1]), 'Z', -1.8, 0, 6.2, 3.3, 0.6),
  ...(rich ? twice((q) => Array.from({ length: 7 }, (_, n) => D(n & 1 ? p.linen : clothFlat, q > 0 ? 'Z' : 'z', 4.55, n * 2 - 6, 5, 2, 0.4))) : twice((q) => [D(stripes, q > 0 ? 'Z' : 'z', 4.55, 0, 5, 14, 0.4)])),
  B(grit, 0, 0, 0, 13.2, 0.03, 9, 'xXzZ'), ...(rich ? [B(p.steel, 0, 4.2, 0.5, 3.2, 0.35, 3.2), B(p.teal, -6, 0, -3, 1, 1.75, 1)] : []),
]
export const WORKS_FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = {
  catwalk: { lod2: () => far('catwalk', [B(wood, 0, 0.06, 0, 3, 0.22, 8), ...twice((s) => [B(p.ropeFlat, s * 1.45, 1.3, 0, 0.08, 0.1, 8), B(p.beamPale, s * 1.45, 0.28, 2.6, 0.12, 1.4, 0.12, 'y')])]) },
  trestle: {
    lod1: () => far('trestle', [...twice((s) => twice((q) => [B(lattice, s * 0.62, 0, q * 0.62, 0.25, 22, 0.25, 'Y')])), ...[1.25, 4.25, 7.25, 10.25, 13.25, 16.25, 19.25].map((y) => B(p.beam, 0, y, 0, 2, 0.25, 2)), B(p.stoneDark, 0, 0, 0, 2.9, 0.75, 2.9), B(p.beam, 0, 21.75, 0, 2.5, 0.25, 2.5)]),
    lod2: () => far('trestle', [B(lattice, 0, 0, 0, 0.9, 21.8, 0.9, 'Y'), B(p.stoneDark, 0, 0, 0, 2.9, 0.75, 2.9), B(p.beam, 0, 21.75, 0, 2.5, 0.25, 2.5)]),
  },
  lab_deck: { lod2: () => far('lab_deck', deckBlocks) },
  lab: { lod2: () => far('lab', labBlocks) },
  station: { lod2: () => far('station', stationBlocks(true)) },
  gondola: { lod2: () => far('gondola', [B(p.coralPaint, 0, 0, 0, 2.5, 2.7, 3.5), ...(['x', 'X', 'z', 'Z'] as const).map((s) => D(p.glass, s, s.toLowerCase() === 'x' ? 1.25 : 1.75, 0, 1.15, s.toLowerCase() === 'x' ? 2.8 : 1.9, 0.95)), B(p.steel, 0, 2.7, 0, 0.4, 0.3, 1.9, 'y')]) },
  mast: { lod2: () => far('mast', [B(p.redPaint, 0, 0, 0, 0.7, 4.6, 0.7, 'Yy'), B(blend([p.linen, p.redPaint]), 0, 4.6, 0, 0.7, 4.65, 0.7, 'Yy'), B(p.enamel, 0, 4, 0.7, 1, 1, 0.5, 'z'), B(p.redGlass, 0, 9.25, 0, 0.25, 0.75, 0.25), B(p.enamel, 0.75, 5.9, 0, 0.6, 1.2, 1.5, 'x'), B(stripes, -0.8, 7.9, 0, 0.9, 0.5, 0.4, 'X')]) },
  zip_step: { lod2: () => far('zip_step', [B(p.stoneSmall, 0, 0, 0, 3, 0.5, 3), B(p.stoneSmall, 0, 0.5, 0, 2.25, 0.5, 2.25, 'y')]) },
}
