// Jungle and what the last eruption left of it.
import * as p from '../../palette.ts'
import { smooth, type Smooth, type V3 } from '../../smooth.ts'
import { hash } from '../../voxel.ts'
import { char } from './kit.ts'

/** Broad flat crowns on a buttressed trunk, with creepers. */
const tree = (b: Smooth) => {
  b.cyl(p.bark, 'y', 0, 0, 0, 0.5, 7.6, { n: 9, r2: 0.3, keep: true, skip: 'yY' }); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; b.beam(p.barkDark, [Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [Math.cos(a) * 0.3, 1.7, Math.sin(a) * 0.3], 0.2, 0.2, { r: 0, upto: 0 }) }
  const crown = (x: number, y: number, z: number, r: number, h: number, i: number, keep = false) => b.rock([p.leaf, p.leafDark, p.leafPale][i % 3]!, x, y, z, r * 2, h, r * 2, { n: 1, seed: i + 40, square: 0.2, rough: 0.25, band: 0.5, keep, upto: 1, thin: true })
  crown(0, 7.4, 0, 2.5, 2.6, 0, true); crown(1.5, 6.4, 0.9, 1.65, 1.6, 1, true); crown(-1.5, 6.8, -0.8, 1.6, 1.6, 0, true); crown(-0.7, 5.7, 1.6, 1.4, 1.2, 1); crown(0.8, 5.9, -1.7, 1.4, 1.2, 2)
  b.ball(p.leaf, 0, 7.1, 0.1, 3.6, 1.5, 3.4, { n: 2, far: true, thin: true }).ball(p.leafPale, 0, 8.7, 0, 2.2, 1.4, 2.2, { n: 2, far: true, thin: true })
  for (const [x, z] of [[1.3, 0.8], [-1.4, -0.7]] as const) b.rod(p.bark, [0, 5.4, 0], [x, 6.9, z], 0.13, { upto: 0, n: 5 }); for (const [x, z] of [[1.9, 1.3], [-0.9, 2]] as const) b.rod(p.frondDark, [x, 6.4, z], [x, 5.1, z], 0.03, { upto: 0, n: 3, thin: true })
}
const fern = (b: Smooth) => {
  for (let i = 0; i < 9; i++) { const a = i * 0.698 + hash(i) * 0.3, h = 0.6 + hash(i, 2) * 0.35, r = 0.95, c = Math.cos(a), s = Math.sin(a), m = [p.frond, p.frondPale, p.frondDark][i % 3]!, w = 0.17, at = (q: number, y: number, e: number): V3 => [c * q - s * e, y, s * q + c * e]
    b.sheet(m, [at(0.05, 0.05, 0), at(r * 0.5, h, -w), at(r * 0.62, h, 0), at(r * 0.5, h, w)], { keep: i < 5 }).sheet(m, [at(r * 0.5, h, -w), at(r, h * 0.55, 0), at(r * 0.5, h, w)], { upto: 1 }) }
}
const deadTree = (b: Smooth) => {
  b.cyl(char, 'y', 0, 0, 0, 0.32, 5.3, { n: 7, skip: 'yY', r2: 0.14, keep: true }); const arm = (a: V3, c: V3, r: number, upto?: 0 | 1) => b.rod(char, a, c, r, { n: 4, keep: true, ...(upto !== undefined && { upto }) })
  arm([0, 3, 0], [1.3, 3.75, 0], 0.13); arm([1.25, 3.7, 0], [1.55, 5, 0.2], 0.08, 1); arm([0, 3.9, 0], [-1.2, 4.5, 0], 0.12); arm([-1.15, 4.45, 0], [-1.4, 5.5, -0.3], 0.07, 1); arm([0, 4.9, 0], [0.4, 5.95, 0.6], 0.08, 1); arm([0, 4.6, 0], [-0.3, 5.5, -0.9], 0.07, 0)
  for (let i = 0; i < 4; i++) b.box(p.ember, Math.cos(i * 1.6) * 0.27, 0.5 + i * 0.7, Math.sin(i * 1.6) * 0.27, 0.09, 0.32, 0.09, { r: 0, upto: 0 }); for (let i = 0; i < 4; i++) { const a = i * 1.57; b.rod(char, [0, 0.3, 0], [Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7], 0.1, { upto: 0, n: 5 }) }
}
export const PLANTS = { jungle_tree: smooth('jungle_tree', tree), fern: smooth('fern', fern), dead_tree: smooth('dead_tree', deadTree) }
