import { Vox, hash, mat, type Mat } from '../voxel.ts'
import type { Part } from '../glb.ts'
import * as p from '../palette.ts'

const S = 0.0625
const wrap = (v: Vox, x: number, y: number, z: number, r: number, h: number) => v.cyl(1, x, y, z, r + 1, h, p.rope)

/** Deck planks across x with a groove between them, slightly uneven at the ends. */
function deck(v: Vox, x: number, y: number, w: number, d: number): void {
  const tones = [p.driftA, p.driftB, p.driftC, p.driftD]
  v.box(x + 1, y - 2, 0, w - 2, 1, d, p.beam)
  for (let z = 0, n = 0; z < d; z += 9, n++) {
    const l = Math.floor(hash(n, 1) * 2), r = Math.floor(hash(n, 2) * 2), m = tones[Math.floor(hash(n, 3) * 4)]!
    v.box(x + l, y - 2, z, w - l - r, 2, Math.min(8, d - z), m)
  }
}

export function dock(): Part {
  const v = new Vox(64, 16, 224, 28)
  deck(v, 0, 8, 64, 224)
  for (const x of [3, 30, 57]) v.box(x, 2, 0, 4, 4, 224, p.beam)
  for (const z of [6, 76, 146, 214]) {
    v.box(1, 0, z - 2, 62, 3, 4, p.beamPale)
    for (const x of [3, 61]) {
      v.cyl(1, x, -26, z, 3.1, 41, p.beamPale).cyl(1, x, 15, z, 2.2, 1, p.driftA)
      v.cyl(1, x, -26, z, 3.1, 22, p.moss)
      if (hash(x, z) > 0.35) wrap(v, x, 10, z, 3, 3)
    }
  }
  // Sagging ropes between posts
  for (const x of [3, 60]) for (const [a, b] of [[6, 76], [146, 214]] as const)
    for (let z = a + 3; z < b - 2; z++) v.set(x, 13 - Math.round(Math.sin(((z - a) / (b - a)) * Math.PI) * 3), z, p.rope)
  // Life ring, cleats, ladder
  v.fill(57, 6, 140, 58, 16, 152, (_x, y, z) => { const r = Math.hypot(y - 11, z - 146); return r < 4.6 && r > 2 }, (_x, y, z) => ((y > 11) === (z > 146) ? p.redPaint : p.linen))
  for (const z of [40, 110, 180]) for (const x of [2, 58]) v.box(x, 8, z, 4, 1, 2, p.iron).box(x + 1, 9, z - 2, 2, 1, 6, p.iron)
  for (const x of [26, 37]) v.box(x, -20, 224, 1, 34, 1, p.rust)
  for (let y = -18; y < 8; y += 4) v.box(27, y, 224, 10, 1, 1, p.rust)
  return { name: 'dock', grids: [{ vox: v, opts: { size: S, origin: [32, 0, 112], tol: 0.32, soft: 14, wear: 0 } }] }
}

export function bridge(): Part {
  const v = new Vox(80, 26, 224)
  deck(v, 0, 10, 80, 224)
  for (const x of [4, 36, 70]) v.box(x, 0, 0, 6, 8, 224, p.beam)
  for (let z = 10; z < 224; z += 51) v.box(1, 1, z, 78, 4, 5, p.beamPale)
  for (const x of [0, 77]) {
    const inner = x ? 78 : 1
    for (let i = 0; i < 5; i++) {
      const z = i * 55
      v.box(x, 4, z, 3, 21, 4, p.beamPale).box(x, 25, z, 3, 1, 4, p.driftB).box(x, 5, z + 1, 3, 1, 2, p.iron)
      wrap(v, x + 1.5, 20, z + 2, 2, 2)
      if (i < 4) v.box(inner, 15, z + 4, 1, 3, 51, i % 2 ? p.driftA : p.driftC)
    }
    v.box(x, 22, 0, 3, 2, 224, p.driftB)
  }
  return { name: 'bridge', grids: [{ vox: v, opts: { size: S, origin: [40, 0, 112], ground: true, tol: 0.32, soft: 14, wear: 0 } }] }
}

const hullPaint: Mat = mat('#e8dcc6', { steps: [-0.1, -0.03, 0, 0.04], edge: 0.2 })
export function boat(): Part {
  const v = new Vox(32, 40, 80)
  // Half width along the hull: full in the middle, tight at the transom, sharp at the bow. Bow points to +Z.
  const half = (y: number, z: number) => {
    z = Math.floor(z / 2) * 2 + 1; y = Math.floor(y / 3) * 3 + 1.5
    const t = z / 80, plan = t < 0.55 ? 0.86 + 0.14 * Math.sin((t / 0.55) * Math.PI * 0.5) : Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2.4))
    return 14.6 * plan * (0.62 + 0.38 * Math.min(1, y / 9) ** 0.7)
  }
  const sheer = (z: number) => 12 + Math.round(3 * Math.max(0, (z - 40) / 40) ** 1.6 * 1.2) + (z < 8 ? 1 : 0)
  v.fill(0, 0, 1, 32, 18, 80, (x, y, z) => y < sheer(z) && Math.abs(x - 16) < half(y, z), (_x, y, z) => {
    const top = sheer(z)
    return y >= top - 1 ? p.beam : y >= top - 3 ? p.teal : y < 4 ? p.redPaint : y === 4 ? p.linen : hullPaint
  })
  // Hollow above the deck, planked
  v.fill(0, 10, 3, 32, 18, 78, (x, y, z) => y > 11 && Math.abs(x - 16) < half(y, z) - 1.2 && z < 75, null)
  v.fill(0, 10, 3, 32, 11, 78, (x, y, z) => Math.abs(x - 16) < half(y, z) - 1, p.driftZ)
  v.box(15, 0, 2, 2, 1, 66, p.beam).box(15, 1, 0, 2, 9, 2, p.beam).box(14, 0, 0, 4, 4, 1, p.rust)
  // Low cabin
  v.box(9, 11, 40, 14, 5, 17, p.linen).box(8, 16, 39, 16, 1, 19, p.teal).box(10, 17, 41, 12, 1, 15, p.tealPale)
  for (const x of [8, 23]) for (const z of [43, 50]) v.box(x, 13, z, 1, 2, 3, p.glass)
  v.box(13, 11, 39, 6, 5, 1, p.warmY).box(12, 18, 44, 5, 1, 5, p.glass)
  // Mast, boom and furled sail, rigging
  v.box(15, 11, 37, 2, 28, 2, p.beamPale)
  v.box(15, 19, 6, 2, 1, 32, p.beamPale)
  v.fill(12, 18, 7, 20, 25, 36, (x, y, z) => Math.hypot(x - 16, (y - 21.4) * 1.1) < 1.6 + 0.8 * Math.sin((z / 36) * Math.PI), p.linen)
  for (let z = 10; z < 36; z += 6) v.fill(12, 18, z, 20, 25, z + 1, (x, y) => Math.hypot(x - 16, y - 21.4) < 2.7, p.rope)
  // Stays use a finer grid so they read as rope
  const stays = new Vox(4, 80, 160, 2)
  stays.line([2, 76, 78], [2, 31, 158], 0.4, p.ropeFlat).line([2, 76, 73], [2, 45, 14], 0.4, p.ropeFlat)
  for (let i = 0; i < 7; i++) v.box(16, 34 - i, 39, 1, 1, 7 - i, i % 2 ? p.linen : p.redPaint)
  // Deck gear: net heap, floats, crate, tyre fenders
  v.ellipsoid(11, 11, 16, 5, 3.4, 6, p.leafDark)
  for (const [x, z] of [[8, 13], [12, 19], [14, 12]] as const) v.ellipsoid(x, 14, z, 1.5, 1.5, 1.5, p.bloom)
  v.box(20, 11, 12, 6, 4, 7, p.warmX).box(21, 14, 13, 4, 1, 5, p.steelPale)
  for (const z of [14, 34, 52]) for (const s of [-1, 1]) { const x = 16 + s * (half(8, z) + 0.6); v.fill(x - 1, 5, z - 3, x + 1, 11, z + 4, (_x, y, k) => { const r = Math.hypot(y - 8, k - z - 0.5); return r < 3 && r > 1 }, p.rubber) }
  v.box(15, 14, 78, 2, 2, 3, p.beam)
  return { name: 'boat', grids: [{ vox: v, opts: { size: 0.125, origin: [16, 0, 40], tol: 0.22, soft: 5, wear: 0, grad: [0.82, 1.05] } }, { vox: stays, opts: { size: 0.0625, origin: [2, 0, 80], tol: 1, wear: 0 }, far: () => false }] }
}
