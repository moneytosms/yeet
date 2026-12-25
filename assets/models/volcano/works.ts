// What people have bolted onto the mountain: the research platform and the cable car.
import * as p from '../../palette.ts'
import { LAB, VOLCANO_PROPS as V } from '../../../src/shared/props/volcano.ts'
import { block, drawFloor, drawWalls } from '../../plan.ts'
import { smooth, type Smooth } from '../../smooth.ts'
import { basaltDark, char, cloth, hazard, hot, hotter } from './kit.ts'
import { hash } from '../../voxel.ts'
import { hang } from './more.ts'

import { signText } from '../canyon/type.ts'

const words = (b: Smooth, m: typeof char, t: string, x: number, y: number, z: number, k: number, face: 'x' | 'X' | 'z' | 'Z' = 'Z') => signText(b, m, t, x, y, z, k * 5.0, face, { upto: 1 }, 0.19)
/** Rope bridge. Somebody ran out of planks and used a door. */
const catwalk = (b: Smooth) => {
  for (let i = 0; i < 16; i++) b.box([p.driftA, p.driftB, p.driftC, p.driftD][Math.floor(hash(i, 4) * 4)]!, (hash(i, 1) - 0.5) * 0.08, 0.1, -3.75 + i * 0.5, 2.9, 0.18, 0.46, { r: 0.02, upto: i > 6 && i < 9 ? 1 : 0 })
  b.box(p.driftB, 0, 0.08, 0, 2.9, 0.2, 7.96, { r: 0, keep: true }).box(p.redPaint, 0.2, 0.26, 0.25, 1.2, 0.05, 2.3, { r: 0, upto: 0 }).ball(p.brassy, 0.65, 0.33, -0.3, 0.06, 0.05, 0.06, { n: 0, upto: 0 })
  for (const s of [-1, 1]) { b.box(p.beam, s * 1.25, 0, 0, 0.16, 0.2, 8, { r: 0.02, upto: 0, skip: 'zZ' }); for (const z of [-4, 0]) b.rod(p.ropeFlat, [s * 1.42, 1.5, z], [s * 1.42, 1.3, z + 2], 0.035, { upto: 1, thin: true }).rod(p.ropeFlat, [s * 1.42, 1.3, z + 2], [s * 1.42, 1.5, z + 4], 0.035, { upto: 1, thin: true }); for (const z of [-3, -1, 1, 3]) b.rod(p.ropeFlat, [s * 1.42, 1.4, z], [s * 1.42, 0.2, z], 0.025, { upto: 0, thin: true }) }
}
/** One fat leg with collars. */
const trestle = (b: Smooth) => {
  b.box(p.steel, 0, 0, 0, 0.72, 22, 0.72, { r: 0.05, keep: true }); for (const s of [-1, 1]) b.box(p.rust, s * 0.42, 0, 0, 0.12, 22, 0.96, { r: 0.02, upto: 1 })
  for (let y = 1; y < 22; y += 3.4) b.box(p.rust, 0, y, 0, 1.08, 0.26, 1.08, { r: 0.04, upto: y > 9 && y < 13 ? 1 : 0 }); b.box(p.steelPale, 0, 21.6, 0, 2.6, 0.38, 2.6, { r: 0.05, upto: 1 })
}
const deck = (b: Smooth) => {
  const S = V.lab_deck.solid
  b.box(p.driftA, 0, 0.36, 0, 12, 0.24, 12, { r: 0.02, boards: ['x', 0.5], keep: true }).box(p.steel, 0, 0, 0, 11.7, 0.36, 11.7, { r: 0.04 })
  S.slice(1).forEach((s) => { block(b, hazard, s, { r: 0.04, boards: ['u', 0.4], keep: true }); b.box(p.steelPale, s[0], 1.52, s[2], 3.3, 0.1, 0.4, { r: 0.03, upto: 1 }) })
  // Advice for new staff.
  for (const s of [1, -1]) words(b, char, 'DO NOT', s * -4.4, 1.12, s * 6.02, 0.1, s > 0 ? 'Z' : 'z'), words(b, char, 'POKE IT', s * 4.4, 1.12, s * 6.02, 0.1, s > 0 ? 'Z' : 'z')
}
const lab = (b: Smooth) => {
  const T = LAB.things
  drawWalls(b, LAB, { wall: p.enamel, trim: p.tealDark, plinth: p.steel }); drawFloor(b, p.steelPale, LAB.roof[0]!)
  b.box(p.tealDark, 0, 3.36, 0, 7.2, 0.14, 5.2, { r: 0.04, upto: 1 })
  block(b, p.steelPale, T.desk!, { r: 0.04, upto: 1 }); b.box(p.tealDark, -2.7, 1, -1.4, 0.2, 0.14, 0.9, { r: 0.02, upto: 0 }).cyl(p.glass, 'y', -2.6, 1, -0.95, 0.09, 0.14, { n: 8, upto: 0 })
  // Samples, and the stick.
  { const [x, , z, w, h, d] = T.shelf!; for (const y of [0.05, 0.75, 1.45, 2.12]) b.box(p.steel, x, y, z, w, 0.08, d, { r: 0, upto: 1 }); b.box(p.steel, x + w / 2 - 0.03, 0, z, 0.06, h, d, { r: 0, upto: 1 }); for (let i = 0; i < 9; i++) b.cyl(i % 4 === 1 ? hot : i % 3 ? p.lens : basaltDark, 'y', x - 0.02, 0.15 + Math.floor(i / 3) * 0.7, z - 0.36 + (i % 3) * 0.36, 0.11, 0.34, { n: 8, upto: 0 }) }
  for (const s of [1, -1]) words(b, char, 'LAB', 0, 3.16, s * 2.54, 0.068, s > 0 ? 'Z' : 'z')
  hang(b, 0, 3.3, 0)
}
const mast = (b: Smooth) => {
  // Bolted steel base flange + tapered painted beacon mast
  b.cyl(p.steel, 'y', 0, 0, 0, 0.42, 0.16, { n: 12, r: 0.03, keep: true })
  b.cyl(p.iron, 'y', 0, 0.14, 0, 0.32, 0.24, { n: 12, r: 0.02, upto: 1 })
  b.cyl(p.steelPale, 'y', 0, 0.3, 0, 0.24, 9.25, { n: 14, r2: 0.13, keep: true })
  for (const y of [2.4, 4.9, 7.4]) b.cyl(p.redPaint, 'y', 0, y, 0, 0.24 - y * 0.009, 0.85, { n: 14, r2: 0.23 - y * 0.009, r: 0.015, upto: 1 })
  // Climbing rungs + guy-wire collar ring
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1
    b.rod(p.iron, [side * 0.18, 1.3 + i * 0.8, 0], [side * 0.42, 1.3 + i * 0.8, 0], 0.022, { n: 5, upto: 0 })
  }
  b.cyl(p.iron, 'y', 0, 6.2, 0, 0.26, 0.12, { n: 12, r: 0.015, upto: 0 })
  // Hoop-mounted sagging curved striped windsock (fits inside prop footprint)
  b.rod(p.iron, [0.12, 8.92, 0], [0.34, 8.92, 0], 0.026, { n: 5, upto: 1 })
  const sock: [number, number, number, number, number][] = [
    [0.32, 8.92, 0.25, 0.21, 0.22],
    [0.54, 8.85, 0.21, 0.17, 0.22],
    [0.76, 8.75, 0.17, 0.13, 0.22],
    [0.98, 8.63, 0.13, 0.09, 0.2],
  ]
  sock.forEach(([x, y, r0, r1, len], i) => {
    b.cyl(i % 2 ? p.linen : cloth, 'x', x, y, 0, r0, len, { n: 12, r2: r1, r: 0, thin: true, upto: 1 })
  })
  // Top warning beacon cap & glowing red dome
  b.cyl(p.iron, 'y', 0, 9.48, 0, 0.18, 0.16, { n: 12, r: 0.02, upto: 1 })
  b.ball(p.redGlass, 0, 9.74, 0, 0.16, 0.18, 0.16, { n: 2, thin: true })
}
/** Bottom of the ticket: no refunds. */
const station = (b: Smooth) => {
  const S = V.station.solid.slice(2)
  for (const [i, s] of S.slice(0, 6).entries()) { block(b, i < 4 ? p.tealPale : p.enamel, s, { r: 0.03, boards: ['y', 0.5], keep: true }); if (i < 4) b.box(p.tealDark, s[0], 0, s[2], 0.52, 0.4, 3.6, { r: 0.04, upto: 1 }) }
  for (const s of [-1, 1]) for (const z of [-4.3, 4.3]) b.box(p.steelPale, s * 6.8, 0, z, 0.55, 5, 0.42, { r: 0.05, upto: 1 })
  block(b, p.redPaint, S[6]!, { r: 0.06, boards: ['x', 0.9], keep: true }); for (const z of [-4.45, 4.45]) for (let i = 0; i < 14; i++) b.box(i % 2 ? p.linen : p.redPaint, -6.5 + i, 4.62, z, 1, 0.42, 0.08, { r: 0, upto: 0, thin: true }); for (const z of [-2.2, 2.2]) b.box(p.steel, 0, 4.72, z, 13.2, 0.28, 0.24, { r: 0.03, upto: 1 })
  // Winding house and its wheel.
  block(b, p.tealPale, S[7]!, { r: 0.06, boards: ['y', 0.45], keep: true }); b.cyl(p.rust, 'z', 0, 7, -1.8, 1.05, 0.14, { n: 20, upto: 1 }).cyl(p.steelPale, 'z', 0, 7, -1.68, 0.3, 0.1, { n: 10, upto: 0 })
  // Ticket desk, a bench, and the terms.
  block(b, p.tealDark, S[8]!, { r: 0.05, boards: ['u', 0.35], upto: 1 }); b.box(p.steelPale, 5.6, 1.08, -3.5, 1.5, 0.08, 0.9, { r: 0.03, upto: 0 }); block(b, p.warmX, S[9]!, { r: 0.05, boards: ['x', 0.27], upto: 1 })
  for (const s of [-1, 1]) { b.box(p.enamel, s * 6.56, 3.4, s * 2.7, 0.1, 1, 3.1, { r: 0.02, upto: 1 }); words(b, char, s > 0 ? 'NO REFUNDS' : 'GOOD LUCK', s * 6.5, 3.9, s * 2.7, 0.08, s > 0 ? 'x' : 'X') }
  hang(b, -3, 5, 0); hang(b, 3, 5, 0)
}
/** Locked. One window was last week's incident. */
const gondola = (b: Smooth) => {
  b.box(p.redPaint, 0, 0.1, 0, 2.4, 0.95, 3.4, { r: 0.12, keep: true }).box(p.glass, 0, 1, 0, 2.22, 1.1, 3.2, { r: 0.05 }).box(p.linen, 0, 2.05, 0, 2.44, 0.4, 3.44, { r: 0.12, keep: true }).box(p.steel, 0, 2.4, 0, 0.4, 0.55, 0.8, { r: 0.06, upto: 1 })
  for (const x of [-1.1, 1.1]) for (const z of [-1.6, -0.5, 0.5, 1.6]) b.box(p.linen, x, 1, z, 0.16, 1.1, 0.16, { r: 0.03, upto: 0 }); for (const s of [-1, 1]) { b.box(p.linen, 0, 1, s * 1.62, 0.14, 1.1, 0.14, { r: 0.03, upto: 0 }).box(p.linen, 0, 0.5, s * 1.7, 2.3, 0.14, 0.06, { r: 0, upto: 0 }).box(p.linen, s * 1.2, 0.5, 0, 0.06, 0.14, 3.3, { r: 0, upto: 0 }) }
  for (const a of [0.7, -0.7]) b.box(p.driftA, 1.16, 1.42, 1.05, 0.06, 0.16, 1.1, { r: 0, turn: [a, 0, 0], upto: 0 }); words(b, char, 'EXIT', 0, 1.2, 1.72, 0.06)
}
/** Two steps up to a cable. */
const zipStep = (b: Smooth) => { b.box(p.driftA, 0, 0, 0, 3, 0.5, 3, { r: 0.05, boards: ['x', 0.4], keep: true }).box(p.driftC, 0, 0.5, 0, 2.2, 0.5, 2.2, { r: 0.05, boards: ['z', 0.4], keep: true }); for (const s of [-1, 1]) b.box(hazard, 0, 0.12, s * 1.5, 2.8, 0.26, 0.06, { r: 0, boards: ['u', 0.35], upto: 0 }).box(hotter, s * 1.51, 0.2, 0, 0.04, 0.08, 1.6, { r: 0, upto: 0 }) }
export const WORKS = { catwalk: smooth('catwalk', catwalk, { ground: false, tol: 0.2 }), trestle: smooth('trestle', trestle, { ground: false, tol: 0.2 }), lab_deck: smooth('lab_deck', deck, { ground: false }), lab: smooth('lab', lab), mast: smooth('mast', mast), station: smooth('station', station), gondola: smooth('gondola', gondola), zip_step: smooth('zip_step', zipStep) }
