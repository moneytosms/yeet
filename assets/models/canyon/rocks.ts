// Sandstone: arches, boulders, spires, and the lids that turn mine roofs into streets.
import { B, far, bandDark, bandPale, flags, hash, model, noise, plankDryX, rock, rockTop, solids, solidVox, timber, Vox, type Block, type Part } from './lib.ts'
import type { CanyonPropId } from '../../../src/shared/props/canyon.ts'

/** Paved on top, timbered underneath. The sides are mostly buried. */
function lid(id: CanyonPropId): Part {
  const v = solidVox(id, () => rock, 0.25), top = v.h, hole = id === 'mine_cap_hole'
  v.box(0, top - 1, 0, v.w, 1, v.d, (x, y, z) => (v.has(x, y, z) ? flags : undefined))
  if (hole) for (let k = 0; k < 10; k++) for (const [x, z] of [[9 + k, 11], [9 + k, 20], [9, 11 + k], [18, 11 + k]] as const) v.set(x, top - 1, z, timber)
  // Beams and lagging hold the ceiling up.
  v.box(0, 0, 0, v.w, 1, v.d, (x, y, z) => (v.has(x, y, z) ? plankDryX : undefined))
  for (let z = 3; z < v.d; z += 8) v.box(1, 0, z, v.w - 2, 1, 2, (x, y, k) => (v.has(x, y, k) ? timber : undefined))
  return model(id, v, { size: 0.25, ground: false, tol: 0.5, dark: 0.55 })
}
export const cap = () => lid('mine_cap'), capShort = () => lid('mine_cap_short'), capHole = () => lid('mine_cap_hole')
/** Where a lid shows in a cliff it carries on the bands of the rock. */
export const capFar = (id: CanyonPropId) => far(id, id === 'mine_cap_hole' ? solids(id, () => flags) : solids(id, () => flags).flatMap(([x, , z, w, , d]): Block[] => [[x, 0, z, w, 1.7, d, bandPale, 'Y'], [x, 1.7, z, w, 1.6, d, bandDark, 'yY'], [x, 3.3, z, w, 2.1, d, flags, 'y'],
  // Beams on the ceiling, or it goes blank just overhead.
  ...Array.from({ length: d / 2 }, (_, i): Block => [x + 0.2, -0.06, z + 0.75 + i * 2, w - 0.4, 0.06, 0.5, timber, 'xXY'])]))

export function archHalf(): Part {
  const v = solidVox('arch_half', () => rock, 0.25)
  for (let z = 0; z < v.d; z++) for (let x = 0; x < v.w; x++) {
    let low = 0, high = v.h
    while (low < v.h && !v.has(x, low, z)) low++
    if (low === v.h) continue
    while (!v.has(x, high, z)) high--
    // Pale, trodden top over bitten flanks. The walkway itself stays whole.
    v.set(x, high, z, rockTop)
    const side = Math.min(x, v.w - 1 - x)
    for (let y = low; y < high - 2; y++) if (side < 3 && noise(z / 7, y / 2.5, x > 14 ? 3 : 9, 41) > 0.55 + side * 0.1) v.set(x, y, z, null)
    // Shaggy underside.
    const drip = Math.floor(noise(Math.floor(x / 3) / 1.6, 1, Math.floor(z / 2) / 2.4, 43) * 6) - 2
    if (side > 2) for (let y = Math.max(0, low - drip); y < low; y++) v.set(x, y, z, rock)
  }
  return model('arch_half', v, { size: 0.25, ground: false, tol: 0.34, dark: 0.45, soft: 3 })
}
const ARCH = [[0, 5.5, 12.8, 15], [5.5, 10, 11.2, 14.2], [10, 14, 9.3, 12.9], [14, 18, 6.2, 11.3], [18, 22, 0, 9.4]] as const
export const archFar1 = () => far('arch_half', solids('arch_half', (n) => (n % 2 ? rock : null)).flatMap(([x, y, z, w, h, d]): Block[] => [[x, y, z - 1, w, h, d + 1, rock], [x, y + h - 0.02, z - 1, w, 0.03, d + 1, rockTop, 'xXyzZ']]))
export const archFar2 = () => far('arch_half', ARCH.map(([a, b, lo, hi]) => B(rock, 0, lo, (a + b) / 2 - 11, 6.8, hi - lo, b - a)))

/** Stacked ledges with chunky outlines. */
function stack(name: string, w: number, h: number, d: number, size: number, seed: number, girth: (t: number) => number): Part {
  const v = new Vox(w, h, d)
  for (let y = 0, n = 0; y < h; n++) {
    const high = Math.min(h - y, 2 + Math.floor(hash(n, 1, seed) * 3)), g = girth((y + high / 2) / h) + (hash(n, 2, seed) - 0.5) * 0.1
    v.fill(0, y, 0, w, y + high, d, (x, _y, z) => {
      const X = Math.floor(x / 2) * 2 + 1, Z = Math.floor(z / 2) * 2 + 1
      return (Math.abs((X - w / 2) / (w / 2)) ** 3 + Math.abs((Z - d / 2) / (d / 2)) ** 3) ** (1 / 3) < g * (0.86 + noise(X / 6, n * 0.4, Z / 6, seed) * 0.24)
    }, rock)
    y += high
  }
  v.fill(0, 1, 0, w, h, d, (x, y, z) => v.has(x | 0, y | 0, z | 0) && !v.has(x | 0, (y | 0) + 1, z | 0) && y > h * 0.4, rockTop)
  return model(name, v, { size, tol: 0.34, soft: 2 })
}
export const boulder = () => stack('boulder', 28, 18, 25, 0.128, 7, (t) => 1.02 - t ** 3 * 0.25)
/** A cap of hard stone on a worn neck. */
export const hoodoo = () => stack('hoodoo', 20, 43, 20, 0.17, 12, (t) => (t > 0.72 ? 1.02 - (t - 0.72) * 0.7 : 0.94 - t * 0.38))
