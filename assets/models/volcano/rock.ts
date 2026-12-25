// The mountain's own pieces: tunnels, lids, the angry face and loose rock.
import * as p from '../../palette.ts'
import { VOLCANO_PROPS as V } from '../../../src/shared/props/volcano.ts'
import { smooth, type Smooth, type V3 } from '../../smooth.ts'
import { ash, basalt, basaltDark, basaltPale, COLUMN, hot, hotter } from './kit.ts'
import { hash } from '../../voxel.ts'

/** A glowing crack that zigzags over a face. */
const crack = (b: Smooth, pts: V3[], w = 0.12) => { for (let i = 1; i < pts.length; i++) b.beam(i % 2 ? hot : hotter, pts[i - 1]!, pts[i]!, w, w, { r: 0, upto: 1, thin: true }) }
/** Rough rock with a timber frame, a rail of lamps and one warm crack. */
const tunnel = (b: Smooth) => {
  for (const s of [-1, 1]) {
    b.box(basalt, s * 3.5, 0, 0, 1, 6, 8, { r: 0, boards: ['y', 0.8], keep: true })
    // Shoulders, out of reach of anybody's head.
    b.prism(basaltDark, 'z', -4, 4, [[s * 3.02, 3.9], [s * 3.02, 4.82], [s * 2.1, 4.82]], { upto: 1 })
    for (const z of [-2.6, 2.6]) b.box(p.beam, s * 2.93, 0, z, 0.16, 4.8, 0.42, { r: 0.03, upto: 1 })
  }
  b.box(basalt, 0, 4.8, 0, 6, 1.2, 8, { r: 0, boards: ['z', 1], keep: true, skip: 'xX' })
  for (const z of [-2.6, 2.6]) b.box(p.beamPale, 0, 4.62, z, 5.8, 0.2, 0.46, { r: 0.03, upto: 1 })
  b.box(p.iron, 0, 4.5, 0, 0.4, 0.3, 0.4, { r: 0.03, upto: 0 }).box(p.warmGlass, 0, 4.42, 0, 0.3, 0.1, 0.3, { r: 0, upto: 1 })
  crack(b, [[-2.98, 0.5, -3], [-2.98, 1.1, -1.4], [-2.98, 0.8, 0.2], [-2.98, 1.5, 1.6]])
}
/** Lid over a hollow: rock below, the mountain's path on top. */
const cap = (b: Smooth) => { b.box(basalt, 0, 0, 0, 8, 5.9, 8, { r: 0, boards: ['y', 0.8], keep: true }).box(ash, 0, 5.88, 0, 8, 0.12, 8, { r: 0, keep: true, boards: ['x', 2] }) }
/** The mountain does not want visitors. */
const mouth = (b: Smooth) => {
  V.mouth.solid.forEach(([x, y, z, w, h, d], i) => b.box(basalt, x, y, z, w, h, d, { r: 0.12, boards: ['y', 0.9], keep: true, tone: hash(i) }))
  // Lips, nose and brows, then two hot eyes under them.
  for (const s of [-1, 1]) {
    b.box(basaltDark, s * 3.2, 0, 2, 0.6, 4.7, 0.5, { r: 0.1, upto: 1 }).beam(basaltDark, [s * 6.6, 11, 1.95], [s * 1.2, 9.4, 1.95], 0.7, 0.5, { r: 0.08, keep: true })
    b.box(hot, s * 4, 8.6, 1.98, 2.3, 0.9, 0.14, { r: 0, turn: [0, 0, s * 0.18], keep: true }).box(basaltDark, s * 3.6, 8.55, 2.06, 0.5, 0.95, 0.1, { r: 0, upto: 0 })
    for (const u of [0.9, 2.2]) b.prism(basaltPale, 'z', 1.95, 2.25, [[s * u - 0.4, 4.82], [s * u + 0.4, 4.82], [s * u, 4.1]], { upto: 1 })
  }
  b.box(basaltDark, 0, 4.82, 2, 6.6, 0.55, 0.5, { r: 0.1, upto: 1 }).prism(basaltPale, 'z', 1.9, 2.28, [[-1, 6], [1, 6], [0.4, 8.8], [-0.4, 8.8]], { upto: 1 })
  crack(b, [[-1.6, 12.8, 2.02], [-0.8, 11.6, 2.02], [-1.2, 10.9, 2.02], [0.2, 10.4, 2.02]], 0.2)
  for (let i = 0; i < 6; i++) b.box(basalt, -6.8 + i * 2.7, 12.5 - hash(i, 2) * 0.3, 0.4, 2.2, 0.5, 2.8, { r: 0.12, upto: 0, tone: hash(i, 5) })
}
/** Lava running down the inside of the crater, caught by ledges on its way. */
const lavafall = (b: Smooth) => {
  b.box(basalt, 0, 0, 0.5, 9, 34, 7, { r: 0, boards: ['y', 1.7], keep: true }); for (const y of [10, 22]) b.box(basaltDark, 0, y - 0.5, -3.5, 9, 1.5, 1, { r: 0.12, keep: true })
  for (const [y0, y1] of [[0, 10], [11, 22], [23, 34]] as const) { b.box(hot, 0, y0, -3.04, 2.6, y1 - y0, 0.14, { r: 0, keep: true }).box(hotter, -0.3, y0, -3.1, 1, y1 - y0, 0.14, { r: 0, upto: 1 }).box(hotter, 0.9, y0, -3.09, 0.3, (y1 - y0) * 0.7, 0.1, { r: 0, upto: 0 }) }
  for (const y of [10, 22]) b.box(hot, 0, y + 0.98, -3.5, 2.6, 0.06, 1.04, { r: 0, upto: 1 }).box(hot, 0, y - 0.5, -4.02, 2.2, 1.5, 0.07, { r: 0, upto: 1 })
}
/** Standing columns that fill a block, one a little shorter than the next. */
const columns = (b: Smooth, x: number, z: number, w: number, h: number, n: number, seed: number) => {
  const k = w / n, r = (k / 2) * 1.1
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) b.cyl(COLUMN[Math.floor(hash(i, j, seed) * 4)]!, 'y', x - w / 2 + (i + 0.5) * k, 0, z - w / 2 + (j + 0.5) * k, r, h - hash(i, j, seed + 1) * 0.12, { n: 6, r: 0.05, upto: 1, skip: 'y' })
  b.box(basalt, x, 0, z, w * 0.84, h - 0.16, w * 0.84, { r: 0, tone: hash(seed) }).box(basalt, x, 0, z, w * 0.98, h - 0.05, w * 0.98, { r: 0, far: true, tone: hash(seed) })
}
const steps = (b: Smooth) => V.basalt_a.solid.forEach(([x, , z, w, h], i) => columns(b, x, z, w, h, 2, i + 3))
const clump = (b: Smooth) => columns(b, 0, 0, 2.85, 1.5, 3, 11)
/** Spat out recently and still cross about it. */
const ember = (b: Smooth) => {
  b.rock(basalt, 0, -0.1, 0, 2.95, 1.95, 2.65, { n: 2, seed: 31, square: 0.6, rough: 0.12, band: 0.4, keep: true })
  crack(b, [[-1.1, 0.5, 1.12], [-0.3, 0.9, 1.24], [0.3, 0.6, 1.24], [1, 1, 1.02]], 0.14); crack(b, [[-0.9, 0.9, -1.08], [0, 0.6, -1.24], [0.9, 1.1, -1.02]], 0.14)
}
export const ROCK = {
  tunnel: smooth('tunnel', tunnel, { ground: false, tol: 0.2 }), cap: smooth('cap', cap, { ground: false, tol: 0.2 }), mouth: smooth('mouth', mouth), lavafall: smooth('lavafall', lavafall, { tol: 0.2 }),
  basalt_a: smooth('basalt_a', steps, { tol: 0.15 }), basalt_b: smooth('basalt_b', clump, { tol: 0.15 }), ember_rock: smooth('ember_rock', ember),
}
