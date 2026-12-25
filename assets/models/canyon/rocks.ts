// Sandstone: arches, boulders, spires, and the lids that turn mine roofs into streets.
import { archAt, CANYON_PROPS, type CanyonPropId } from '../../../src/shared/props/canyon.ts'
import { smooth, type Smooth } from '../../smooth.ts'
import { flags, hash, noise, plankDryX, rock, rockTop, timber } from './lib.ts'

/** Paved on top, timbered underneath, rock at the sides where one shows in a cliff. */
const lid = (id: CanyonPropId) => (b: Smooth) => {
  const S = CANYON_PROPS[id].solid, hole = S.length > 1, len = CANYON_PROPS[id].size[2]
  for (const [x, , z, w, , d] of S) b.box(rock, x, 0.1, z, w, 5.18, d, { r: 0, boards: ['y', 0.62], keep: true }).box(plankDryX, x, 0, z, w, 0.12, d, { r: 0, boards: ['z', 0.44], upto: 1 }).box(flags, x, 5.27, z, w, 0.13, d, { r: 0, keep: true })
  // Paving: big slabs with a joint between them, none quite level with its neighbour in tone.
  for (let i = 0; i < 4; i++) for (let k = 0; k < Math.floor(len / 1.6); k++) { const x = -3.5 + 7 * (i + 0.5) / 4 + (k % 2 ? 0.4 : -0.4), z = -len / 2 + (k + 0.5) * 1.6; if (!hole || Math.abs(x) > 1.95 || Math.abs(z) > 1.85) if (Math.abs(x) < 2.68) b.box(flags, x, 5.35, z, 1.66, 0.055, 1.52, { r: 0.015, upto: 0, tone: hash(i, k, 3) }) }
  for (let z = -len / 2 + 1; z < len / 2; z += 2) for (const [x, w] of hole && Math.abs(z) < 1.2 ? [[-2.2, 2.3], [2.2, 2.3]] as const : [[0, 6.9]] as const) b.box(timber, x, -0.1, z, w, 0.14, 0.34, { r: 0.03, upto: 1 })
  if (hole) for (const s of [-1, 1]) b.box(timber, s * 1.08, 5.2, 0, 0.18, 0.24, 2.3, { r: 0.03, upto: 1 }).box(timber, 0, 5.2, s * 1.08, 2.3, 0.24, 0.18, { r: 0.03, upto: 1 })
}
const arch = (b: Smooth) => {
  const n = 22
  for (let i = 0; i < n; i++) {
    const z0 = i - 11, z1 = z0 + 1, a = archAt(i / n), c = archAt((i + 1) / n), mid = archAt((i + 0.5) / n), wob = (k: number) => (noise(i / 3, k, 2, 41) - 0.5) * 0.16
    // A core that follows the curve, and a trodden path on top.
    b.prism(rock, 'x', -mid.half + 0.12 + wob(1), mid.half - 0.12 + wob(4), [[z0, a.low], [z1, c.low], [z1, c.top - 0.1], [z0, a.top - 0.1]], { keep: i % 3 === 0 })
    b.prism(rockTop, 'x', -mid.half + 0.3, mid.half - 0.3, [[z0, a.top - 0.14], [z1, c.top - 0.14], [z1, c.top], [z0, a.top]], { upto: 1 })
    // Beds of harder stone along the flanks.
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const h = mid.top - mid.low, y = mid.low + h * (0.12 + k * 0.32); if (hash(i, k, s) > 0.25) b.box(rock, s * (mid.half - 0.18), y, z0 + 0.5, 0.42, h * 0.2, 1.04, { r: 0.08, upto: 0, tone: hash(k, 7) }) }
  }
  for (let i = 0; i < 4; i++) { const a = archAt(i / 4 + 0.02), c = archAt((i + 1) / 4), z0 = i * 5.5 - 11, z1 = z0 + 5.5; b.prism(rock, 'x', -a.half, a.half, [[z0, a.low], [z1, c.low], [z1, c.top], [z0, a.top]], { far: true }) }
}
const boulder = (b: Smooth) => { b.rock(rock, 0, -0.15, 0, 3.55, 2.45, 3.1, { n: 2, seed: 7, square: 0.62, rough: 0.12, band: 0.45, cap: rockTop, keep: true }).rock(rock, 1.35, -0.1, 1.1, 0.8, 0.6, 0.8, { n: 1, seed: 3, upto: 0 }) }
/** A cap of hard stone on a worn neck. */
const hoodoo = (b: Smooth) => {
  b.rock(rock, 0, -0.4, 0, 3.1, 2.3, 3.1, { n: 2, seed: 12, square: 0.5, rough: 0.1, band: 0.4, keep: true }).rock(rock, 0, 1, 0, 2.25, 3, 2.25, { n: 2, seed: 15, square: 0.6, rough: 0.1, band: 0.35, keep: true }).rock(rock, 0.05, 3.2, 0, 2.1, 2.4, 2.1, { n: 2, seed: 18, square: 0.6, rough: 0.1, band: 0.35, keep: true })
  b.rock(rock, 0, 4.85, 0, 3.5, 2.1, 3.4, { n: 2, seed: 21, square: 0.55, rough: 0.12, band: 0.4, cap: rockTop, keep: true }).rock(rock, 0.1, 6.5, 0.1, 1.5, 0.85, 1.3, { n: 1, seed: 24, square: 0.5, cap: rockTop, upto: 1, skip: 'y' })
}
export const ROCKS = { mine_cap: smooth('mine_cap', lid('mine_cap'), { ground: false, tol: 0.2 }), mine_cap_short: smooth('mine_cap_short', lid('mine_cap_short'), { ground: false, tol: 0.2 }), mine_cap_hole: smooth('mine_cap_hole', lid('mine_cap_hole'), { ground: false, tol: 0.2 }), arch_half: smooth('arch_half', arch, { ground: false, tol: 0.2 }), boulder: smooth('boulder', boulder), hoodoo: smooth('hoodoo', hoodoo) }
