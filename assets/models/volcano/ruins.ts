// What the last people here built, to calm the mountain down. It did not work.
import * as p from '../../palette.ts'
import { TEMPLE, VOLCANO_PROPS as V } from '../../../src/shared/props/volcano.ts'
import type { Part as Solid } from '../../../src/shared/props/def.ts'
import { block, drawWalls } from '../../plan.ts'
import { smooth, type Smooth } from '../../smooth.ts'
import { hash } from '../../voxel.ts'
import { basaltDark, hot, mossy, ruin, ruinBig, ruinPale } from './kit.ts'

/** A solid part laid in big courses with staggered blocks proud of it here and there. */
const masonry = (b: Smooth, s: Solid, seed: number, course = 0.7) => {
  const [x, y, z, w, h, d] = s, along = w >= d, l = along ? w : d
  block(b, ruin, s, { r: 0.06, boards: ['y', course], keep: true })
  for (let i = 0; i < Math.floor(l * h / 3); i++) { const u = (hash(i, 1, seed) - 0.5) * (l - 1), v = Math.floor(hash(i, 2, seed) * (h / course)) * course, q = hash(i, 3, seed) > 0.5 ? 1 : -1; if (v + course < h) b.box(i % 3 ? ruinPale : ruinBig, along ? x + u : x + q * w / 2, y + v + 0.03, along ? z + q * d / 2 : z + u, along ? 0.9 : 0.1, course - 0.06, along ? 0.1 : 0.9, { r: 0.03, upto: 0 }) }
}
/** Clumps of moss on a level top. */
const moss = (b: Smooth, [x, y, z, w, h, d]: Solid, n: number, seed: number) => { for (let i = 0; i < n; i++) b.ball(i % 3 ? mossy : p.leafPale, x + (hash(i, 1, seed) - 0.5) * (w - 0.3), y + h, z + (hash(i, 2, seed) - 0.5) * (d - 0.2), 0.3 + hash(i, 3, seed) * 0.2, 0.08, 0.2 + hash(i, 4, seed) * 0.14, { n: 1, upto: 0, thin: true }) }
/** Creeper hanging down a face at z. */
const vine = (b: Smooth, x: number, top: number, z: number, l: number, seed: number) => { for (let i = 0; i < l / 0.22; i++) { const u = x + Math.sin(i * 1.3 + seed) * 0.12, y = top - i * 0.22; b.sheet(i % 2 ? p.frond : p.frondPale, [[u, y, z], [u + 0.16, y - 0.08, z + 0.05], [u, y - 0.26, z + 0.02], [u - 0.16, y - 0.08, z + 0.05]], { upto: 0 }) } }

const ruinWall = (b: Smooth) => {
  const S = V.ruin_wall.solid.slice(1); S.forEach((s, i) => { masonry(b, s, i + 3, 0.65); moss(b, s, 5, i) })
  b.box(ruin, 0.2, 1.25, 0, 0.8, 0.62, 0.8, { r: 0.06, upto: 1 }).box(ruinPale, -1.5, 2.72, 0, 3.05, 0.2, 1, { r: 0.05, upto: 1 }); vine(b, -2.3, 2.8, 0.46, 1.8, 2); vine(b, 1.6, 1.3, 0.46, 0.9, 5)
}
const ruinArch = (b: Smooth) => {
  const S = V.ruin_arch.solid.slice(2); S.forEach((s, i) => masonry(b, s, i + 9, 0.8)); moss(b, S[2]!, 7, 4)
  for (const s of [-1, 1]) b.box(ruinPale, s * 2.6, 3.72, 0, 2, 0.32, 1.76, { r: 0.06, upto: 1 }).prism(ruinBig, 'z', -0.7, 0.7, [[s * 1.72, 3.2], [s * 1.72, 4.05], [s * 0.9, 4.05]], { upto: 1 })
  // A small cross face over the way through.
  for (const s of [-1, 1]) { b.box(ruinPale, 0, 4.1, s * 0.82, 1.5, 1.1, 0.1, { r: 0.04, upto: 1 }); for (const e of [-1, 1]) b.box(basaltDark, e * 0.35, 4.72, s * 0.87, 0.3, 0.14, 0.06, { r: 0, turn: [0, 0, e * s * 0.4], upto: 0 }); b.box(hot, 0, 4.3, s * 0.87, 0.7, 0.16, 0.05, { r: 0, upto: 0 }) }
  vine(b, -1.4, 4.6, 0.82, 1.6, 7); vine(b, 2.9, 4, 0.82, 2, 1)
}
const pillar = (b: Smooth) => {
  b.box(ruin, 0, 0, 0, 1.4, 0.4, 1.4, { r: 0.05 }).cyl(ruinPale, 'y', 0, 0.35, 0, 0.56, 3.55, { n: 14, r2: 0.5, keep: true }).box(ruin, 0, 3.86, 0, 1.36, 0.4, 1.36, { r: 0.06, keep: true })
  for (const y of [1.3, 2.4, 3.3]) b.cyl(ruinBig, 'y', 0, y, 0, 0.58, 0.1, { n: 14, r: 0.02, upto: 0 }); moss(b, [0, 0, 0, 1.3, 4.24, 1.3], 3, 5); vine(b, 0, 3.8, 0.6, 1.6, 3)
}
/** Temple of the Loud God. The way through is its mouth. */
const temple = (b: Smooth) => {
  const F = TEMPLE.floors
  drawWalls(b, TEMPLE, { wall: ruin, boards: ['y', 0.7], trim: ruinPale, corner: ruinBig })
  F.forEach((f, i) => { block(b, ruin, f, { r: 0.05, boards: ['y', 0.65], keep: true }); b.box(ruinPale, f[0], f[1] + f[4] - 0.24, f[2], f[3] + 0.18, 0.26, f[5] + 0.18, { r: 0.06, upto: 1 }); moss(b, [f[0], f[1], f[2], f[3], f[4] + 0.02, f[5]], 10 - i * 2, i + 20) })
  TEMPLE.stairs.forEach(([x, y, z, w, h, d]) => b.box(ruinPale, x, y, z, w, h, d, { r: 0.03, skip: x > 0 ? 'x' : 'X', upto: 1 })); for (const s of [-1, 1]) b.prism(ruinPale, 'z', -1.5, 1.5, [[s * 11, 0], [s * 3, 8], [s * 3, 6], [s * 7, 0]], { far: true })
  for (const s of [-1, 1]) {
    const z = s * 6
    // Teeth of a very wide shout, eyes squeezed by the effort, and flames for company.
    for (let i = 0; i < 4; i++) b.prism(p.linen, 'z', z - 0.1, z + 0.1, [[-1.5 + i * 0.75, 3.5], [-0.75 + i * 0.75, 3.5], [-1.125 + i * 0.75, 3]], { upto: 1 })
    for (const e of [-1, 1]) { b.beam(basaltDark, [e * 0.5, 4.75, s * 4.3], [e * 2.2, 5.3, s * 4.3], 0.3, 0.12, { r: 0, upto: 1 }).beam(hot, [e * 0.7, 4.6, s * 4.3], [e * 2, 5.02, s * 4.3], 0.16, 0.1, { r: 0, upto: 1 }); b.box(ruinPale, e * 2.2, 6.2, s * 2.85, 0.9, 1.3, 0.14, { r: 0.04, upto: 0 }) }
    b.box(ruinPale, 0, 4.2, s * 4.3, 0.7, 1.1, 0.16, { r: 0.05, upto: 1 }); vine(b, -5.6, 4, z + s * 0.06, 2, 3); vine(b, 3, 4, z + s * 0.06, 1.4, 8)
  }
  // Chambers: a jar in each, and a bowl of embers so nobody hides in the dark.
  for (const k of ['jar', 'jar2']) { const [x, , z] = TEMPLE.things[k]!; b.cyl(p.terracotta, 'y', x, 0, z, 0.3, 0.6, { n: 12, r2: 0.42 }).cyl(p.terracotta, 'y', x, 0.6, z, 0.42, 0.4, { n: 12, r2: 0.24, upto: 1 }).cyl(ruinPale, 'y', x, 0.98, z, 0.3, 0.2, { n: 12, upto: 0 }) }
  for (const s of [-1, 1]) for (const z of [-2.6, 2.6]) b.box(ruinPale, s * 6.16, 2.3, z, 0.24, 0.12, 0.5, { r: 0.02, upto: 0 }).ball(hot, s * 6.17, 2.52, z, 0.1, 0.16, 0.14, { n: 1, upto: 0, thin: true })
}
/** The Loud God, who cannot stand the noise either. */
const idol = (b: Smooth) => {
  b.box(ruin, 0, 0, 0, 3.8, 0.7, 3.6, { r: 0.08, keep: true }).box(ruinBig, 0, 0.7, 0, 2.9, 4.1, 2.7, { r: 0.16, keep: true }).box(ruinPale, 0, 4.6, 0, 3.04, 0.32, 2.84, { r: 0.08, upto: 1 }).box(ruin, 0, 4.85, 0, 2.2, 0.95, 2, { r: 0.12 })
  // Hands clapped over both ears, brows down, shouting.
  for (const s of [-1, 1]) { b.box(ruinPale, s * 1.64, 2.3, 0, 0.5, 1.5, 1.2, { r: 0.1 }).box(ruin, s * 1.66, 1.4, 0, 0.44, 1, 0.8, { r: 0.08, upto: 1 }); for (let i = 0; i < 3; i++) b.box(ruin, s * 1.9, 2.5, -0.36 + i * 0.36, 0.04, 1.1, 0.06, { r: 0, upto: 0 })
    b.box(basaltDark, s * 0.68, 3.3, 1.36, 0.8, 0.62, 0.05, { r: 0, upto: 1 }).box(hot, s * 0.6, 3.4, 1.4, 0.34, 0.32, 0.04, { r: 0, upto: 1 }).beam(ruinPale, [s * 1.3, 4.35, 1.4], [s * 0.2, 3.9, 1.44], 0.34, 0.2, { r: 0.05, upto: 1 }) }
  b.box(ruinPale, 0, 2.9, 1.42, 0.6, 1, 0.24, { r: 0.08, upto: 0 }).box(ruinPale, 0, 1, 1.36, 2.2, 1.75, 0.1, { r: 0.04, upto: 1 }).box(hot, 0, 1.2, 1.42, 1.7, 1.35, 0.04, { r: 0, upto: 1 }).box(p.coral, 0, 1.2, 1.46, 1, 0.35, 0.06, { r: 0, upto: 0 }); for (let i = 0; i < 4; i++) b.box(p.linen, -0.6 + i * 0.4, 2.28, 1.46, 0.26, 0.28, 0.06, { r: 0, upto: 0 })
  moss(b, [0, 0, 0, 2, 5.82, 1.9], 4, 6); moss(b, [0, 0, 0, 3.6, 0.72, 3.4], 5, 9)
}
export const RUINS = { ruin_wall: smooth('ruin_wall', ruinWall, { tol: 0.15 }), ruin_arch: smooth('ruin_arch', ruinArch, { tol: 0.15 }), pillar: smooth('pillar', pillar), temple: smooth('temple', temple, { tol: 0.13 }), idol: smooth('idol', idol, { tol: 0.13 }) }
