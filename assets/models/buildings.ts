import { Vox, hash, noise, type Mat, type Side } from '../voxel.ts'
import type { Part } from '../glb.ts'
import * as p from '../palette.ts'
import { awning, chip, door, flowerBox, lantern, pot, vine, window } from '../kit.ts'

const S = 0.125
const SIDES: Side[] = ['front', 'back', 'left', 'right']
/** Shared by all buildings: broad colour patches keep the triangle count down. */
const LOOK = { size: S, ground: true, tol: 0.16, dark: 0.36, soft: 4, wear: 0 }
const prop = (name: string, ...grids: NonNullable<Part['grids']>): Part => ({ name, grids })
/** A floor lying just above the terrain, so feet stay on it. */
const floor = (w: number, d: number, m: Mat): NonNullable<Part['grids']>[number] => ({
  vox: new Vox(w, 1, d, 2).box(0, 0, 0, w, 1, d, m), opts: { ...LOOK, ground: false, origin: [w / 2, 0.8, d / 2] },
})
const quoins = (v: Vox, y0: number, y1: number, m: Mat) => {
  for (const s of SIDES) { const f = v.side(s); for (let y = y0, n = 0; y + 5 <= y1; y += 5, n++) { const w = n & 1 ? 6 : 4; f.box(0, y, -1, w, 4, 2, m).box(f.w - w, y, -1, w, 4, 2, m) } }
}

export function houseA(): Part {
  const v = new Vox(72, 40, 64)
  v.box(1, 0, 1, 70, 32, 62, p.brick).box(3, 0, 3, 66, 32, 58, null)
  for (const s of SIDES) {
    const f = v.side(s)
    f.box(1, 0, -1, f.w - 2, 32, 1, p.cream)
    f.box(3, 0, -3, f.w - 6, 32, 1, p.inner).box(3, 0, -3, f.w - 6, 7, 1, p.sage)
    f.box(3, 7, -4, f.w - 6, 1, 1, p.beamPale)
    f.box(0, 0, -2, f.w, 5, 2, p.stoneSmall)
    chip(f, 1, 5, f.w - 2, 26, s.length * 7 + 2, 0.36)
  }
  quoins(v, 5, 32, p.stone)
  // Roof: terracotta deck, tiled eave, low parapet that opens above the door.
  v.box(0, 32, 0, 72, 4, 64, p.white).box(1, 35, 1, 70, 1, 62, p.tileFloor)
  for (const s of SIDES) {
    const f = v.side(s)
    for (let i = -1; i < f.w + 1; i++) {
      f.box(i, 32, 1, 1, 1, i % 8 ? 2 : 1, p.tileRun).box(i, 33, 0, 1, 1, 2, p.tileRun)
    }
    f.box(0, 36, -2, f.w, 2, 2, p.cream).box(0, 38, -2, f.w, 1, 2, p.terracotta)
    for (let i = 7; i < f.w - 4; i += 14) if (s !== 'front' || i < 18 || i > 53) f.box(i, 29, 0, 2, 2, 2, p.beam)
  }
  const F = v.side('front')
  F.box(27, 36, -2, 18, 3, 2, null)
  for (const x of [25, 45]) F.box(x, 36, -2, 2, 4, 2, p.stone)
  // Doorway
  F.box(26, 0, -4, 20, 22, 6, null)
  F.box(23, 0, -3, 3, 22, 4, p.beam).box(46, 0, -3, 3, 22, 4, p.beam)
  F.box(21, 22, -3, 30, 3, 4, p.beam)
  F.box(22, 0, 1, 28, 1, 4, p.stoneSmall)
  // Sign
  F.box(20, 26, 0, 32, 7, 1, p.tealDark).box(20, 25, 0, 32, 1, 2, p.beamPale).box(20, 33, 0, 32, 1, 2, p.beamPale).box(19, 25, 0, 1, 9, 2, p.beamPale).box(52, 25, 0, 1, 9, 2, p.beamPale)
  F.text(22, 27, 1, 'CANTINA', p.linen)
  window(F, 7, 10, 11, 10, { frame: p.tealPale, box: true })
  awning(F, 3, 27, 18, 7, p.teal)
  window(F, 55, 10, 11, 10, { frame: p.tealPale, box: true })
  awning(F, 52, 27, 18, 7, p.teal)
  lantern(F, 22, 16); lantern(F, 49, 16)
  pot(v, 21, 1, 67, 2.6); pot(v, 52, 0, 67, 3, p.leafPale, 0)
  for (const s of ['left', 'right'] as const) {
    const f = v.side(s)
    window(f, 12, 11, 8, 11, { shutter: p.teal, slat: p.tealSlat, box: s === 'left' })
    window(f, 42, 11, 8, 11, { shutter: p.teal, slat: p.tealSlat, box: s === 'right' })
  }
  vine(v.side('left'), 26, 2, 15, 33, 5)
  vine(v.side('right'), 0, 0, 12, 30, 9, 0.1)
  const B = v.side('back')
  door(B, 14, 8, 17, { leaf: p.greenPaint })
  window(B, 44, 12, 8, 9, { shutter: p.teal, slat: p.tealSlat })
  awning(B, 10, 24, 16, 5, p.coral)
  // Air unit and pipes
  B.box(59, 18, 0, 8, 6, 3, p.steelPale).box(60, 19, 2, 4, 4, 1, p.iron).box(66, 0, 0, 1, 18, 1, p.rust)
  B.box(32, 0, 0, 1, 32, 1, p.rust).box(31, 10, 0, 3, 1, 1, p.iron).box(31, 24, 0, 3, 1, 1, p.iron)
  B.box(34, 0, 1, 5, 4, 3, p.warmX)
  // Inside
  for (let z = 10; z < 60; z += 14) v.box(3, 29, z, 66, 3, 2, p.beam)
  const shelf = (x: number, w: number, y: number) => {
    v.box(x, y, 3, w, 1, 4, p.warmX)
    for (let i = 1; i < w - 2; i += 4) {
      const h = 2 + Math.floor(hash(i, y, x, 4) * 3), m = [p.tealPale, p.terracotta, p.greenPaint, p.linen, p.redPaint][Math.floor(hash(i, y, x, 5) * 5)]!
      v.box(x + i, y + 1, 4, 2, h, 2, m)
    }
  }
  for (const y of [10, 18]) { shelf(8, 20, y); shelf(44, 20, y) }
  for (const x of [8, 27, 44, 63]) v.box(x, 0, 3, 1, 26, 4, p.beam)
  v.box(30, 10, 3, 12, 9, 1, p.beamPale).box(31, 11, 3, 10, 7, 1, (x, y) => (y < 14 + Math.sin(x) ? p.teal : x > 37 && y > 15 ? p.bloom : p.sand))
  for (const x of [20, 51]) { v.box(x, 25, 32, 1, 5, 1, p.iron).cyl(1, x + 0.5, 23, 32.5, 3, 2, p.tealDark).cyl(1, x + 0.5, 22, 32.5, 2, 1, p.warmGlass) }
  for (const x of [3, 66]) { v.box(x, 3, 22, 3, 1, 20, p.warmZ).box(x, 0, 23, 3, 3, 2, p.beam).box(x, 0, 39, 3, 3, 2, p.beam) }
  pot(v, 6, 0, 56, 2.4); pot(v, 66, 0, 56, 2.4, p.leafPale)
  const ground = floor(66, 60, p.checker)
  ground.vox.box(18, 0, 16, 30, 1, 26, p.coral).box(20, 0, 18, 26, 1, 22, p.linen).box(22, 0, 20, 22, 1, 18, p.tealPale)
  return prop('house_a', {
    vox: v, opts: { ...LOOK, origin: [36, 0, 32], tol: 0.21 },
    // From afar the room is just shade behind the door.
    far: (g) => { g.box(4, 0, 4, 64, 32, 56, (x, y, z) => (g.has(x, y, z) ? undefined : p.shadow)) },
  }, { ...ground, far: () => false })
}

export function houseB(): Part {
  const v = new Vox(56, 60, 56)
  v.box(1, 0, 1, 54, 52, 54, p.brick)
  for (const s of SIDES) {
    const f = v.side(s)
    f.box(1, 24, -1, 54, 28, 1, p.coral)
    chip(f, 1, 26, 54, 22, s.length * 3 + 5, 0.34)
    f.box(0, 0, -2, 56, 23, 2, p.stoneSmall)
    f.box(0, 23, -1, 56, 2, 2, p.white)
    // Tiled eave
    for (let c = 0; c < 3; c++) for (let i = -4 + c * 2; i < 60 - c * 2; i++) f.box(i, 48 + c, 0, 1, 1, 5 - c * 2 - +(!c && i % 8 === 0), p.tileRun)
    f.box(0, 45, 0, 56, 3, 1, p.white)
    for (let i = 3; i < 54; i += 8) f.box(i, 45, 1, 2, 2, 2, p.beam)
  }
  quoins(v, 25, 45, p.white)
  v.box(0, 51, 0, 56, 1, 56, p.tile).box(3, 51, 3, 50, 1, 50, p.paving)
  const F = v.side('front')
  // Entry with stoop
  door(F, 10, 12, 19, { leaf: p.teal, frame: p.white, depth: 5, arch: true })
  F.box(6, 0, 1, 20, 1, 5, p.stone).box(8, 1, 1, 16, 1, 3, p.stone).box(10, 0, -4, 12, 2, 5, p.stone)
  lantern(F, 6, 14); lantern(F, 25, 14)
  pot(v, 28, 0, 59, 3, p.leaf, 0.2)
  window(F, 35, 8, 12, 10, { frame: p.tealPale, bars: true, lintel: p.white })
  awning(F, 32, 23, 18, 6, p.teal)
  F.box(33, 1, 1, 16, 1, 4, p.warmX).box(34, 0, 2, 2, 1, 2, p.beam).box(46, 0, 2, 2, 1, 2, p.beam)
  // Balcony
  F.box(5, 25, 0, 26, 2, 7, p.driftZ).box(5, 25, 6, 26, 2, 1, p.beam)
  for (const x of [7, 17, 27]) { F.box(x, 22, 0, 2, 3, 2, p.beam).box(x, 23, 2, 2, 2, 2, p.beam) }
  for (const side of [5, 30]) F.box(side, 27, 0, 1, 6, 6, (x, y, z) => (y === 32 || (z & 1) ? p.iron : undefined))
  F.box(5, 27, 6, 26, 6, 1, (x, y) => (y === 32 || y === 27 || x % 2 === 1 ? p.iron : undefined))
  window(F, 13, 27, 10, 14, { frame: p.linen, shutter: p.teal, slat: p.tealSlat })
  flowerBox(F, 6, 28, 9); flowerBox(F, 22, 28, 8)
  window(F, 39, 30, 8, 11, { shutter: p.teal, slat: p.tealSlat, box: true })
  for (const s of ['left', 'right'] as const) {
    const f = v.side(s)
    window(f, 10, 30, 8, 11, { shutter: p.teal, slat: p.tealSlat, box: s === 'right' })
    window(f, 36, 30, 8, 11, { shutter: p.teal, slat: p.tealSlat, box: s === 'left' })
    window(f, 24, 9, 8, 9, { bars: true, lintel: p.white })
  }
  window(v.side('left'), 8, 9, 8, 9, { bars: true, lintel: p.white })
  vine(v.side('right'), 34, 0, 21, 45, 3, 0.05)
  vine(v.side('front'), 50, 0, 6, 34, 8, 0.05)
  const B = v.side('back')
  door(B, 34, 9, 17, { leaf: p.greenPaint })
  window(B, 10, 9, 10, 9, { bars: true, lintel: p.white })
  window(B, 9, 30, 8, 11, { shutter: p.teal, slat: p.tealSlat })
  window(B, 35, 30, 8, 11, { shutter: p.teal, slat: p.tealSlat })
  B.box(27, 0, 0, 1, 47, 1, p.rust).box(26, 14, 0, 3, 1, 1, p.iron).box(26, 34, 0, 3, 1, 1, p.iron)
  B.box(26, 0, 1, 4, 3, 3, p.terracotta)
  // Roof life: chimney, water tank, washing line, planters
  v.box(6, 52, 6, 7, 5, 7, p.cream).box(5, 57, 5, 9, 1, 9, p.terracotta).box(7, 58, 7, 2, 2, 5, p.terracotta).box(10, 58, 7, 2, 2, 5, p.terracotta)
  for (const x of [22, 50]) v.box(x, 52, 14, 1, 8, 1, p.beamPale)
  v.box(22, 59, 14, 29, 1, 1, p.rope)
  ;([[24, 7, 6, p.linen], [32, 6, 5, p.tealPale], [39, 9, 6, p.coral]] as const).forEach(([x, w, h, m]) => v.box(x, 59 - h, 14, w, h, 1, m))
  pot(v, 48, 52, 48, 1.7); pot(v, 8, 52, 48, 1.7, p.leafPale)
  return prop('house_b', { vox: v, opts: { ...LOOK, origin: [28, 0, 28] } })
}

export function tower(): Part {
  const v = new Vox(40, 96, 40)
  // Stone foot with a batter, plaster shaft, corbelled lookout.
  v.box(0, 0, 0, 40, 8, 40, p.stoneSmall).box(1, 8, 1, 38, 8, 38, p.stoneSmall)
  v.box(3, 16, 3, 34, 52, 34, p.brick).box(2, 16, 2, 36, 52, 36, (x, y, z) => {
    const s = x === 2 || x === 37 ? z : x, edge = Math.min(s - 2, 37 - s)
    return x === 2 || x === 37 || z === 2 || z === 37 ? (noise(s / 6, y / 6, x === 2 || z === 2 ? 1 : 9, 41) * (edge < 5 ? 0.6 : 1) > 0.74 ? null : p.white) : undefined
  })
  for (const s of SIDES) {
    const f = v.side(s)
    for (let y = 17; y < 66; y += 5) { const w = y % 2 ? 6 : 4; f.box(2, y, -2, w, 4, 1, p.stone).box(38 - w, y, -2, w, 4, 1, p.stone) }
    f.box(1, 40, -2, 38, 2, 1, p.terracotta)
    // Corbels
    f.box(1, 68, -2, 38, 12, 2, p.white)
    for (let i = 2; i < 38; i += 6) f.box(i, 63, -2, 3, 5, 1, p.stone).box(i, 66, -1, 3, 2, 1, p.stone)
    f.box(0, 68, -1, 40, 2, 1, p.stone).box(0, 78, -1, 40, 2, 1, p.terracotta)
    f.box(0, 70, -1, 40, 8, 1, p.tealPale)
    // Battlements
    for (let i = 0; i < 40; i += 9) f.box(i, 80, -2, 4, 4, 2, p.white).box(i, 84, -2, 4, 1, 2, p.terracotta)
    f.box(0, 80, -2, 40, 2, 2, p.white)
    // Slit windows
    window(f, 17, 46, 6, 12, { frame: p.stone, arch: true, lintel: p.stone })
    f.box(18, 73, -2, 4, 3, 2, p.glass)
    f.box(8, 73, -2, 4, 3, 2, p.glass).box(28, 73, -2, 4, 3, 2, p.glass)
  }
  v.box(2, 79, 2, 36, 1, 36, p.paving)
  const F = v.side('front')
  door(F, 14, 12, 19, { leaf: p.teal, frame: p.stone, depth: 3, arch: true })
  F.box(10, 0, 1, 20, 1, 4, p.stone).box(12, 1, 1, 16, 1, 2, p.stone)
  // Clock
  F.v.fill(12, 24, 38, 29, 41, 40, (x, y) => Math.hypot(x - 20, y - 32) < 7.2, p.beam)
  F.v.fill(12, 24, 39, 29, 41, 40, (x, y) => Math.hypot(x - 20, y - 32) < 6, p.linen)
  F.box(19, 32, 0, 2, 5, 1, p.iron).box(20, 31, 0, 4, 2, 1, p.iron)
  for (const [x, y] of [[19, 27], [15, 31], [24, 31], [19, 37]] as const) F.box(x, y, 0, 1, 1, 1, p.redPaint)
  lantern(F, 10, 15); lantern(F, 29, 15)
  vine(v.side('left'), 0, 0, 24, 58, 12, 0.03, -2)
  vine(v.side('back'), 20, 0, 20, 42, 14, 0.03, -2)
  // Outside ladder
  const R = v.side('right')
  R.box(9, 2, -1, 1, 78, 1, p.rust).box(14, 2, -1, 1, 78, 1, p.rust)
  for (let y = 4; y < 80; y += 3) R.box(10, y, -1, 4, 1, 1, p.rust)
  // Mast with pennant and beacon
  v.box(5, 80, 5, 1, 15, 1, p.steelPale).box(4, 80, 4, 3, 2, 3, p.stone)
  v.box(5, 95, 5, 1, 1, 1, p.redGlass)
  for (let i = 0; i < 12; i++) { const h = 6 - Math.floor(i / 2.4); v.box(6 + i, 90 - Math.floor(h / 2) + Math.round(Math.sin(i / 2)), 5, 1, h, 1, i % 4 < 2 ? p.redPaint : p.linen) }
  v.box(30, 80, 5, 5, 4, 4, p.warmX)
  return prop('tower', {
    vox: v, opts: { ...LOOK, origin: [20, 0, 20], soft: 2.5, tol: 0.12, wear: 0.3 },
    // Backs the lookout so it stays closed, and thickens the mast.
    far: (g) => { g.box(2, 66, 2, 36, 14, 36, (x, y, z) => (g.has(x, y, z) ? undefined : p.white)).box(4, 80, 4, 3, 15, 3, p.steelPale)
      g.box(12, 24, 39, 16, 16, 2, p.beam).box(15, 27, 39, 10, 10, 2, p.linen).box(19, 31, 39, 3, 5, 2, p.iron) },
  })
}

export function warehouse(): Part {
  const v = new Vox(96, 52, 128)
  const skin = (y: number, z: number, x: number) => (noise(Math.floor(z / 5) / 2, Math.floor(y / 4) / 3, x > 48 ? 3 : 1, 5) + (1 - Math.min(1, y / 30)) * 0.12 > 0.66 ? p.rust : p.tealPale)
  for (const s of ['left', 'right'] as const) {
    const f = v.side(s)
    f.box(0, 0, -4, 128, 48, 4, null).box(0, 8, -2, 128, 38, 1, (x, y, z) => skin(y, z, x))
    // Corrugation
    for (let u = 4; u < 122; u += 7) f.box(u, 8, -1, 3, 36, 1, (x, y, z) => skin(y, z, x))
    f.box(0, 0, -4, 128, 8, 4, p.concrete).box(0, 8, -3, 128, 1, 3, p.steel)
    f.box(0, 8, -3, 128, 38, 1, p.driftY)
    for (let u = 0; u <= 128; u += 25) { const q = Math.min(125, u); f.box(q, 0, -5, 3, 44, 5, p.tealDark).box(q, 0, 0, 3, 2, 1, p.iron) }
    f.box(0, 24, -1, 128, 2, 1, p.tealDark)
    // High windows between posts
    for (let u = 8; u < 122; u += 25) {
      f.box(u, 29, -4, 12, 9, 4, null).box(u, 29, -3, 12, 9, 1, p.glass)
      f.box(u - 1, 28, -1, 14, 1, 2, p.steel).box(u - 1, 38, -1, 14, 1, 2, p.steel)
      for (const i of [3, 8]) f.box(u + i, 29, -2, 1, 9, 1, p.tealDark)
      f.box(u, 33, -2, 12, 1, 1, p.tealDark)
    }
    f.box(8, 40, 0, 1, 4, 1, p.rust)
  }
  // Roof: ribbed sheets, ridge vents, skylights. Top sits at the walkable height.
  v.box(0, 45, 0, 96, 3, 128, p.steel)
  v.box(0, 48, 0, 96, 1, 128, (x, _y, z) => (x % 8 < 3 || z < 2 || z > 125 ? (noise(Math.floor(x / 5), 0, Math.floor(z / 8) / 3, 8) > 0.68 ? p.rust : p.steelPale) : undefined))
  for (const x of [18, 66]) for (const z of [18, 52, 86]) v.box(x, 45, z, 12, 4, 22, null).box(x, 47, z, 12, 1, 22, p.glass).box(x, 48, z, 12, 1, 22, (i, _y, k) => ((i - x) % 11 === 0 || (k - z) % 7 === 0 ? p.tealDark : undefined))
  for (const z of [24, 58, 92]) v.box(44, 49, z, 8, 2, 10, p.steel).box(43, 51, z - 1, 10, 1, 12, p.rust)
  // Trusses
  for (let z = 0; z < 128; z += 25) {
    const k = Math.min(125, z)
    v.box(4, 43, k, 88, 2, 2, p.tealDark).box(4, 38, k, 88, 1, 2, p.tealDark)
    for (let x = 14; x < 90; x += 11) v.box(x, 39, k, 2, 4, 2, p.steel)
  }
  for (const z of [32, 74]) for (const x of [24, 71]) { v.box(x, 34, z, 1, 11, 1, p.iron).cyl(1, x + 0.5, 32, z + 0.5, 4, 2, p.tealDark).cyl(1, x + 0.5, 31, z + 0.5, 3, 1, p.warmGlass) }
  // Gables with sign boards
  for (const s of ['front', 'back'] as const) {
    const f = v.side(s)
    f.box(0, 36, -3, 96, 9, 2, p.tealDark).box(0, 44, -2, 96, 5, 3, p.steel)
    f.box(0, 0, -5, 5, 45, 6, p.tealDark).box(91, 0, -5, 5, 45, 6, p.tealDark)
    // Hazard bands at buggy height
    for (const u of [0, 91]) f.box(u, 1, 0, 5, 12, 1, (x, y, z) => ((x + y + (z > 64 ? 0 : 3)) % 6 < 3 ? p.linen : p.redPaint))
    f.box(17, 35, -1, 62, 13, 2, p.linen).box(18, 36, 1, 60, 11, 1, p.redPaint)
    f.text(21, 37, 2, 'PORT 07', p.linen, 2)
    for (const u of [30, 65]) f.box(u, 49, 0, 1, 1, 2, p.iron).box(u - 1, 48, 2, 3, 1, 2, p.iron)
  }
  // Wall racks, kept shallow
  for (const [x, z0] of [[5, 26], [5, 68], [86, 47], [86, 89]] as const) {
    for (const y of [9, 18]) {
      v.box(x, y, z0, 5, 1, 16, p.warmZ)
      for (let i = 1; i < 14; i += 5) v.box(x + 1, y + 1, z0 + i, 3, 3 + Math.floor(hash(i, y, z0) * 3), 4, [p.burlap, p.driftY, p.greenPaint, p.redPaint][Math.floor(hash(i, y, z0, 2) * 4)]!)
    }
    for (const z of [z0, z0 + 15]) for (const i of [0, 4]) v.box(x + i, 0, z, 1, 26, 1, p.iron)
  }
  const ground = floor(88, 128, p.concrete)
  ground.vox.box(20, 0, 0, 1, 1, 128, p.linen).box(67, 0, 0, 1, 1, 128, p.linen)
  for (let z = 4; z < 124; z += 16) ground.vox.box(43, 0, z, 2, 1, 8, p.linen)
  ground.vox.fill(0, 0, 0, 88, 1, 128, (x, _y, z) => noise(x / 9, 0, z / 11, 4) > 0.8, p.stoneDark)
  return prop('warehouse', {
    vox: v, opts: { ...LOOK, origin: [48, 0, 64], tol: 0.24 },
    far: (g) => {
      g.box(5, 0, 0, 86, 43, 128, null).box(5, 43, 3, 86, 2, 122, p.steel)
      for (const s of ['front', 'back'] as const) g.side(s).box(17, 35, -4, 62, 13, 6, p.redPaint).box(23, 39, 0, 50, 5, 2, p.linen)
    },
  }, { ...ground, far: (g) => { g.box(0, 0, 0, 88, 1, 128, p.concrete) } })
}
