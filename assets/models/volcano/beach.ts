// Villages, the hot-spring hotel and everything its guests left behind.
import * as p from '../../palette.ts'
import { BAR, HUT, STILTS, VOLCANO_PROPS as V } from '../../../src/shared/props/volcano.ts'
import { block, drawFloor, drawGable, drawStairs, drawWalls, type Skin } from '../../plan.ts'
import { smooth, type Smooth, type V3 } from '../../smooth.ts'
import { hash, type Mat } from '../../voxel.ts'
import { bamboo, bambooFlat, basaltDark, cloth, clothFlat, hot, hotter, spring, thatch, thatchDark } from './kit.ts'
import { hang } from './more.ts'

import { signText } from '../canyon/type.ts'

const words = (b: Smooth, m: Mat, t: string, x: number, y: number, z: number, k: number, face: 'x' | 'X' | 'z' | 'Z' = 'Z') => signText(b, m, t, x, y, z, k * 5.1, face, { upto: 1 }, 0.19)
const REED: Skin = { wall: bamboo, boards: ['u', 0.36], trim: p.beam, corner: p.beam }
/** Pole laid along a wall top, ends showing. */
const pole = (b: Smooth, axis: 'x' | 'z', x: number, y: number, z: number, l: number) => axis === 'x' ? b.cyl(bambooFlat, 'x', x - l / 2, y, z, 0.1, l, { n: 7, upto: 0 }) : b.cyl(bambooFlat, 'z', x, y, z - l / 2, 0.1, l, { n: 7, upto: 0 })
/** Ragged hem of a thatched roof. */
const hem = (b: Smooth, x: number, y: number, z: number, l: number, along: 'x' | 'z') => { const n = Math.round(l / 0.5); for (let i = 0; i < n; i++) { const u = -l / 2 + (i + 0.5) * l / n, h = 0.22 + hash(i, l) * 0.16; b.box(i % 3 ? thatch : thatchDark, along === 'x' ? x + u : x, y - h, along === 'x' ? z : z + u, along === 'x' ? l / n : 0.08, h, along === 'x' ? 0.08 : l / n, { r: 0, upto: 0, thin: true }) } }
const board = (b: Smooth, m: Mat, x: number, z: number, lean: number) => b.box(m, x, 0.05, z, 0.56, 2.5, 0.08, { r: 0.02, turn: [lean, 0, 0], upto: 1, thin: true })

const hut = (b: Smooth) => {
  const T = HUT.things
  drawWalls(b, HUT, REED); block(b, p.driftB, HUT.roof[0]!, { r: 0.02, boards: ['z', 0.4] }); drawGable(b, thatch, thatchDark, 'x', -4, 4, 3.5, 3.7, 2, 8, 0.7, bamboo)
  for (const z of [3.02, -3.02]) { pole(b, 'x', 0, 3.2, z, 7.4); hem(b, 0, 3.45, z * 1.15, 8, 'x') }
  // Two surfboards, one of them with a bite out of it.
  board(b, p.teal, -2.6, 3.1, 0); board(b, p.linen, -1.85, 3.1, 0); b.box(clothFlat, -1.85, 0.6, 3.15, 0.12, 1.6, 0.02, { r: 0, upto: 0, thin: true })
  block(b, p.beamPale, T.bunk!, { r: 0.05, boards: ['y', 0.3], upto: 1 }); b.box(p.linen, -2.6, 0.88, -1.55, 0.92, 0.12, 2, { r: 0.05, upto: 0 }).box(cloth, -2.6, 0.94, -1.2, 0.96, 0.1, 1.2, { r: 0.04, upto: 0 })
  block(b, bamboo, T.bar!, { r: 0.04, boards: ['u', 0.2], upto: 1 }); b.box(p.warmX, -2.4, 1.06, 1.55, 1.5, 0.08, 0.8, { r: 0.03, upto: 0 }); for (const [i, x] of [-2.8, -2.4, -2].entries()) b.cyl([p.teal, p.terracotta, p.leafPale][i]!, 'y', x, 1.13, 1.5, 0.08, 0.14 , { n: 7, upto: 0 })
  b.box(cloth, 0.6, 0, -0.4, 2.2, 0.025, 2.6, { r: 0, upto: 0 }); hang(b, 0, 3.4, 0)
}
const stilts = (b: Smooth) => {
  const F = STILTS.floors
  drawWalls(b, STILTS, REED); drawFloor(b, p.driftA, F[0]!); F.slice(1).forEach((f) => { block(b, p.beam, f, { r: 0.05, keep: true }); b.box(p.ropeFlat, f[0], 2.1, f[2], 0.56, 0.24, 0.56, { r: 0.03, upto: 0 }) })
  for (const z of [-2.9, 2.9]) b.box(p.beam, 0, 2.5, z, 6.4, 0.22, 0.24, { r: 0.03, upto: 1 })
  block(b, p.driftB, STILTS.roof[0]!, { r: 0.02, boards: ['z', 0.4] }); drawGable(b, thatch, thatchDark, 'x', -3.5, 3.5, 3.4, 6.6, 1.8, 7, 0.7, bamboo); for (const z of [-3.45, 3.45]) hem(b, 0, 6.35, z, 7, 'x')
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.box(e * s > 0 ? cloth : p.linen, e * 1.32, 3.7, s * 2.9, 0.3, 2.1, 0.06, { r: 0.02, upto: 1, thin: true })
  block(b, p.warmX, STILTS.things.chest!, { r: 0.05, boards: ['y', 0.27], upto: 1 }); for (const z of [1.6, 2.3]) b.box(p.iron, -2.3, 3, z, 0.83, 0.83, 0.09, { r: 0, upto: 0 }); hang(b, 0, 6.3, 0)
}
/** The Lava Lounge. The face on the roof is the owner's idea of a small sign. */
const bar = (b: Smooth) => {
  const F = BAR.floors, T = BAR.things
  drawWalls(b, BAR, REED); drawFloor(b, p.driftA, F[0]!); drawFloor(b, p.driftB, F[1]!); drawFloor(b, p.driftA, F[11]!); for (const i of [2, 3, 7, 8, 9, 10]) block(b, p.beam, F[i]!, { r: 0.05, keep: true })
  for (const i of [4, 5, 6]) { const [x, y, z, w, h, d] = F[i]!, along = w > d, l = along ? w : d; b.box(p.beam, x, y + h - 0.1, z, along ? w : 0.2, 0.1, along ? 0.2 : d, { r: 0.03, keep: true }); for (let k = 0; k < l / 0.3; k++) { const u = (k + 0.5) * 0.3 - l / 2; b.box(bambooFlat, along ? x + u : x, y, along ? z : z + u, 0.14, h - 0.08, 0.14, { r: 0, upto: 0 }) } b.box(bambooFlat, x, y, z, w, h, d, { r: 0, far: true }) }
  drawStairs(b, p.warmX, p.beam, BAR.stairs); block(b, p.driftB, BAR.roof[0]!, { r: 0.04, boards: ['z', 0.4] }); b.box(thatch, 0, 7.44, -1.2, 9.4, 0.12, 6, { r: 0.03, boards: ['z', 0.7], keep: true })
  for (const z of [-4.36, 1.96]) hem(b, 0, 7.25, z, 9.7, 'x'); for (const x of [-4.86, 4.86]) hem(b, x, 7.25, -1.2, 6.3, 'z')
  // The mask: brows, eyes that glow at night, a grin and a crest of leaves.
  b.box(p.warmY, 0, 7.5, -1.2, 3.1, 3, 1.1, { r: 0.12, keep: true }); for (const s of [1, -1]) { const z = -1.2 + s * 0.58, t: V3 = [0, 0, 0]
    for (const e of [-1, 1]) b.box(p.linen, e * 0.75, 9.1, z, 0.85, 0.55, 0.1, { r: 0, turn: t, upto: 1 }).box(hot, e * 0.75, 9.18, z + s * 0.04, 0.34, 0.36, 0.08, { r: 0, upto: 1 }).beam(p.redPaint, [e * 1.4, 9.95, z], [e * 0.2, 9.55, z], 0.28, 0.2, { r: 0, upto: 1 })
    b.prism(p.terracotta, 'z', z - 0.1, z + 0.1, [[-0.32, 8.5], [0.32, 8.5], [0.14, 9.5], [-0.14, 9.5]], { upto: 1 }).box(basaltDark, 0, 7.72, z, 2.3, 0.68, 0.08, { r: 0, upto: 1 }); for (let i = 0; i < 5; i++) b.box(p.linen, -0.88 + i * 0.44, i % 2 ? 7.74 : 8.06, z + s * 0.04, 0.3, 0.3, 0.06, { r: 0, upto: 0 }) }
  for (let i = 0; i < 5; i++) b.box([p.teal, cloth, p.leafPale, cloth, p.teal][i]!, -1.2 + i * 0.6, 10.42, -1.2, 0.5, 0.26, 0.2, { r: 0, upto: 0, thin: true })
  // Name board over the way in.
  b.box(p.redPaint, -1, 3, 4.04, 3.9, 0.62, 0.1, { r: 0.03, upto: 1 }); words(b, p.linen, 'LAVA LOUNGE', -1, 3.31, 4.11, 0.078)
  block(b, bamboo, T.counter!, { r: 0.04, boards: ['u', 0.25], upto: 1 }); b.box(p.warmX, -0.7, 1.06, -1.25, 4, 0.08, 0.86, { r: 0.03, upto: 0 })
  { const [x, , z, w, h, d] = T.shelf!; b.box(p.beam, x, 0, z - 0.2, w, h, 0.08, { r: 0, upto: 1 }); for (const y of [0.05, 0.8, 1.5, 2.12]) b.box(p.warmX, x, y, z, w, 0.08, d, { r: 0, upto: 1 }); for (let i = 0; i < 18; i++) b.cyl([p.teal, p.terracotta, p.leafPale, hotter, p.linen][i % 5]!, 'y', x - 1.7 + Math.floor(i / 3) * 0.66, 0.13 + (i % 3) * 0.72, z, 0.12, 0.42, { n: 7, r2: 0.05, r: 0, upto: 0 }) }
  { const [x, y, z, w, h, d] = T.table!; b.cyl(p.warmX, 'y', x, y + h - 0.1, z, 0.68, 0.1, { n: 14, upto: 1 }).cyl(p.beam, 'y', x, y, z, 0.24, h - 0.1, { n: 8, upto: 1 }).box(p.warmX, x, y, z, w * 0.8, 0.1, d * 0.8, { r: 0, upto: 0 }) }
  hang(b, -1, 3.5, 1); hang(b, 0, 7.2, -1); b.box(cloth, -1, 0, 1.6, 3, 0.025, 2.6, { r: 0, upto: 0 })
}
const swing = (b: Smooth) => {
  const S = V.swing.solid
  for (const s of S.slice(0, 2)) { b.cyl(bambooFlat, 'y', s[0], 0, 0, 0.25, 9, { n: 10, keep: true }); for (const y of [1.6, 3.4, 5.2, 7]) b.cyl(p.beam, 'y', s[0], y, 0, 0.27, 0.1, { n: 10, r: 0, upto: 0 }); b.box(p.ropeFlat, s[0], 8.12, 0, 0.62, 0.56, 0.6, { r: 0.05, upto: 1 }) }
  b.cyl(bambooFlat, 'x', -5.6, 8.4, 0, 0.2, 11.2, { n: 10, keep: true }).rod(p.ropeFlat, [0, 8.2, 0], [0, 7.6, 0], 0.05, { upto: 1, thin: true }).box(p.beam, 0, 6.9, 0, 0.6, 0.7, 0.6, { r: 0.06 }); for (const s of [-1, 1]) b.box(hot, 0, 7.05, s * 0.31, 0.3, 0.3, 0.02, { r: 0, upto: 0 }).box(hot, s * 0.31, 7.05, 0, 0.02, 0.3, 0.3, { r: 0, upto: 0 })
}

/** The Simmering Arms: tiled hall round an open pool. */
const spa = (b: Smooth) => {
  const S = V.spa_house.solid.slice(4)
  S.slice(0, 8).forEach((s) => { block(b, p.cream, s, { r: 0.04, keep: true }); const [x, , z, w, , d] = s; b.box(p.tealPale, x, 0, z, w + 0.08, 1.1, d + 0.08, { r: 0.03, boards: ['u', 0.55], upto: 1 }).box(p.tealDark, x, 1.1, z, w + 0.12, 0.1, d + 0.12, { r: 0.02, upto: 0 }) })
  // Round windows that only show how nice it is in there.
  for (const s of [-1, 1]) for (const x of [-5.4, 5.4]) b.cyl(p.tealDark, 'z', x, 2.7, s * 6 - 0.06, 0.72, 0.12, { n: 16, r: 0.02, upto: 1 }).cyl(p.glass, 'z', x, 2.7, s * 6 - 0.075, 0.56, 0.15, { n: 16, r: 0, upto: 0 })
  for (const x of [-7.9, 7.9]) for (const z of [-5.8, 5.8]) b.box(p.white, x, 0, z, 0.46, 4.4, 0.46, { r: 0.05, upto: 1 })
  // Roof: a deck with tiled eaves, open over the pool.
  S.slice(8, 12).forEach((s) => block(b, p.driftZ, s, { r: 0.03, boards: ['z', 0.5], keep: true }))
  for (const s of [-1, 1]) b.box(p.terracotta, 0, 4.42, s * 6.1, 16.3, 0.62, 0.34, { r: 0.08, keep: true, tone: 0.4 }).box(p.terracotta, s * 8.04, 4.42, 0, 0.34, 0.62, 12.3, { r: 0.08, keep: true, tone: 0.6 }).box(p.beam, s * 2.4, 4.3, 0, 0.18, 0.96, 4.8, { r: 0.03, upto: 1 }).box(p.beam, 0, 4.3, s * 2.4, 4.8, 0.96, 0.18, { r: 0.03, upto: 1 })
  block(b, p.tealDark, S[12]!, { r: 0.05, keep: true }); words(b, p.linen, 'HOT TUBS', 0, 5.8, 5.97, 0.13)
  // Split curtains above head height, each with a steam mark.
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.box(cloth, e * 1, 3.1, s * 5.85, 1.8, 1.2, 0.06, { r: 0, upto: 1, thin: true }).box(p.linen, e * 1, 3.4, s * 5.9, 0.5, 0.4, 0.06, { r: 0, upto: 0, thin: true }).box(cloth, s * 7.85, 3.1, e * 0.7, 0.06, 1.2, 1.2, { r: 0, upto: 1, thin: true })
  // The pool: a step round warm water.
  for (const s of [-1, 1]) b.box(p.tealPale, 0, 0, s * 2.35, 5, 0.12, 0.4, { r: 0.03, upto: 1 }).box(p.tealPale, s * 2.35, 0, 0, 0.4, 0.12, 4.4, { r: 0.03, upto: 1 }); b.box(spring, 0, 0, 0, 4.4, 0.05, 4.4, { r: 0 })
  // Reception, towels, and a bench for those who were told to wait.
  block(b, p.warmX, S[13]!, { r: 0.05, boards: ['u', 0.3], upto: 1 }); b.box(p.white, -5.7, 1.08, 3.8, 2.7, 0.08, 0.9, { r: 0.03, upto: 0 }).ball(p.brassy, -5, 1.18, 3.8, 0.12, 0.1, 0.12, { n: 1, upto: 0 })
  { const [x, , z, w, h, d] = S[14]!; b.box(p.beam, x, 0, z - 0.21, w, h, 0.08, { r: 0, upto: 1 }); for (const y of [0.05, 0.7, 1.35, 2.02]) b.box(p.warmX, x, y, z, w, 0.08, d, { r: 0, upto: 1 }); for (let i = 0; i < 15; i++) b.cyl([p.linen, p.tealPale, p.coral][i % 3]!, 'z', x - 1 + (i % 5) * 0.5, 0.28 + Math.floor(i / 5) * 0.65, z - 0.2, 0.16, 0.42, { n: 8, r: 0.02, upto: 0 }) }
  block(b, p.warmX, S[15]!, { r: 0.05, boards: ['z', 0.2], upto: 1 }); hang(b, -5, 4.4, 0); hang(b, 5, 4.4, 0)
}
const tub = (b: Smooth) => {
  // Smooth round hollow cedar stave hot tub matching outer (r=1.63) and inner (r=1.18) solid rings
  for (let i = 0; i < 16; i++) {
    const a = (i + 0.5) * Math.PI / 8
    b.box(p.warmY, Math.cos(a) * 1.405, 0, Math.sin(a) * 1.405, 0.46, 0.94, 0.68, { r: 0.025, turn: [0, -a, 0], whole: true, keep: true, upto: 1, tone: hash(i) })
  }
  b.cyl(p.warmY, 'y', 0, 0, 0, 1.63, 0.94, { n: 24, r: 0.02, far: true, keep: true })
  b.cyl(p.warmX, 'y', 0, 0.9, 0, 1.66, 0.08, { n: 24, r: 0.025, keep: true })
  b.cyl(p.woodDark, 'y', 0, 0.91, 0, 1.48, 0.075, { n: 24, r: 0, upto: 1 })
  b.cyl(spring, 'y', 0, 0.93, 0, 1.42, 0.068, { n: 24, r: 0, keep: true })
  for (const y of [0.22, 0.72]) b.cyl(p.iron, 'y', 0, y, 0, 1.65, 0.085, { n: 24, r: 0.015, upto: 1 })
  // Occupied: cute sculpted rubber ducky (head <= 1.28m) + foam bubbles
  b.ball(p.lemon, 0.42, 1.05, -0.22, 0.25, 0.15, 0.3, { n: 2, upto: 1 })
  b.ball(p.lemon, 0.42, 1.18, -0.02, 0.12, 0.12, 0.12, { n: 2, upto: 0 })
  b.ball(p.lemonDeep, 0.42, 1.11, -0.5, 0.1, 0.09, 0.12, { n: 1, upto: 0 })
  b.box(p.bill, 0.42, 1.15, 0.12, 0.12, 0.04, 0.11, { r: 0.015, upto: 0 })
  for (const s of [-1, 1]) b.ball(p.eye, 0.42 + s * 0.072, 1.21, 0.085, 0.022, 0.024, 0.02, { n: 0, upto: 0 })
  for (const [x, z, r] of [[-0.55, 0.42, 0.13], [-0.32, -0.62, 0.11], [0.62, 0.58, 0.12], [-0.12, 0.18, 0.09]] as const) {
    b.ball(p.linen, x, 1.01, z, r, 0.05, r, { n: 1, upto: 0 })
  }
}
const parasol = (b: Smooth) => {
  b.cyl(p.beamPale, 'y', 0, 0, 0, 0.06, 2.8, { n: 7, keep: true }).cyl(p.stone, 'y', 0, 0, 0, 0.15, 0.2, { n: 10, upto: 0 }).cyl(p.beamPale, 'y', 0, 0.2, 0, 0.13, 1.8, { n: 8, upto: 1 })
  const at = (q: number, r: number, y: number): V3 => [Math.cos(q) * r, y, Math.sin(q) * r]
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = a + Math.PI / 4, m = i % 2 ? p.linen : clothFlat; b.sheet(m, [at(a, 1.55, 2.2), at(c, 1.55, 2.2), [0, 2.85, 0]], { keep: true }).sheet(m, [at(a, 1.55, 2.02), at(c, 1.55, 2.02), at(c, 1.55, 2.2), at(a, 1.55, 2.2)], { upto: 0 }) }
}
const sunbed = (b: Smooth) => {
  for (const s of [-1, 1]) { b.box(p.beamPale, s * 0.4, 0.34, 0.1, 0.09, 0.12, 2, { r: 0, upto: 1 }); for (const z of [-0.8, 0.9]) b.box(p.beamPale, s * 0.4, 0, z, 0.1, 0.36, 0.1, { r: 0, upto: 1 }) }
  for (let i = 0; i < 6; i++) b.box(i % 2 ? p.linen : cloth, 0, 0.44, -0.22 + i * 0.24, 0.92, 0.08, 0.24, { r: 0, upto: 1 }); b.box(cloth, 0, 0.36, 0.1, 0.92, 0.14, 2, { r: 0, far: true }); b.box(cloth, 0, 0.42, -0.74, 0.92, 0.09, 0.8, { turn: [0.45, 0, 0], r: 0, upto: 1 }).box(p.linen, 0, 0.62, -0.86, 0.6, 0.12, 0.28, { r: 0.04, turn: [0.45, 0, 0], upto: 0 })
}
const torch = (b: Smooth) => {
  b.cyl(bambooFlat, 'y', 0, 0, 0, 0.09, 2.15, { n: 7, keep: true }); for (const y of [0.5, 1.1, 1.7]) b.cyl(p.ropeFlat, 'y', 0, y, 0, 0.12, 0.08, { n: 7, r: 0, upto: 0 }); b.cyl(p.beam, 'y', 0, 2.05, 0, 0.12, 0.24, { n: 8, r2: 0.24, keep: true }).cyl(hot, 'y', 0, 2.28, 0, 0.18, 0.46, { n: 6, r2: 0.02, r: 0, thin: true, keep: true }).cyl(hotter, 'y', 0.06, 2.28, 0.04, 0.12, 0.3, { n: 5, r2: 0.01, r: 0, thin: true, upto: 0 })
}
const warning = (b: Smooth) => {
  for (const s of [-1, 1]) b.box(p.beam, s * 0.9, 0, -0.1, 0.18, 2.25, 0.12, { r: 0.02, keep: true })
  b.box(p.redPaint, 0, 0.74, 0.03, 2.5, 1.5, 0.14, { r: 0.03, keep: true }).box(p.linen, 0, 0.86, 0.1, 2.26, 1.26, 0.06, { r: 0, keep: true, upto: 1 })
  // The smaller print: somebody has corrected it by hand.
  words(b, p.redPaint, 'NO LAVA', 0, 1.87, 0.145, 0.066); words(b, p.redPaint, 'DIVING', 0, 1.47, 0.145, 0.066); words(b, p.tealDark, 'OK ONCE', 0, 1.08, 0.145, 0.052)
}
/** The Duck of Destiny. It has seen things. It wears shades. */
const duck = (b: Smooth) => {
  b.ball(p.lemon, 0, 1.25, -0.3, 2.25, 1.6, 2.6, { n: 3, keep: true }).ball(p.lemon, 0, 2.2, -2.2, 0.9, 0.6, 0.75, { n: 2 }).ball(p.lemon, 0, 3.85, 1.05, 1.4, 1.42, 1.4, { n: 3, keep: true })
  for (const s of [-1, 1]) b.ball(p.lemonDeep, s * 2, 1.5, -0.4, 0.42, 0.85, 1.4, { n: 2 }).box(p.eye, s * 0.62, 3.75, 2.24, 1, 0.66, 0.2, { r: 0.05, turn: [0, s * 0.3, 0], upto: 1 }).box(p.linen, s * 0.75, 4.18, 2.33, 0.26, 0.1, 0.06, { r: 0, turn: [0, s * 0.3, 0], upto: 0 }).box(p.eye, s * 1.33, 4.15, 1.4, 0.12, 0.2, 1.5, { r: 0, upto: 1 })
  b.box(p.eye, 0, 4.2, 2.36, 0.4, 0.16, 0.14, { r: 0, upto: 1 }).box(p.bill, 0, 3.4, 2.55, 1.3, 0.24, 0.85, { r: 0.1 }).box(p.bill, 0, 3.2, 2.45, 1.1, 0.2, 0.75, { r: 0.08, upto: 1 }).ball(p.lemonDeep, 0, 5.22, 0.85, 0.2, 0.18, 0.3, { n: 1, upto: 0 })
}
export const BEACH = {
  hut: smooth('hut', hut, { tol: 0.15 }), stilt_hut: smooth('stilt_hut', stilts, { tol: 0.15 }), tiki_bar: smooth('tiki_bar', bar, { tol: 0.15 }), swing: smooth('swing', swing), spa_house: smooth('spa_house', spa, { tol: 0.13 }),
  tub: smooth('tub', tub, { tol: 0.15 }), parasol: smooth('parasol', parasol), sunbed: smooth('sunbed', sunbed), torch: smooth('torch', torch), warning: smooth('warning', warning), big_duck: smooth('big_duck', duck),
}
