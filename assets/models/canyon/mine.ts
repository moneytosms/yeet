// The mine, its runaway train, the bridges and everything with a rope on it.
import * as p from '../../palette.ts'
import type { Smooth } from '../../smooth.ts'
import { CANYON_PROPS } from '../../../src/shared/props/canyon.ts'
import { block } from '../../plan.ts'
import { bone, cappedSmooth, clay, dark, enamel, hash, iron, lampGlow, ore, plankDry, plankPale, rust, sheetPale, soot, tealDeep, tealFaded, timber, timberPale, type Mat } from './lib.ts'
import { signText } from './type.ts'

const PLANKS = [plankDry, plankPale, timberPale]
const lantern = (b: Smooth, x: number, y: number, z: number, s = 1) => { b.box(iron, x, y, z, 0.24 * s, 0.05 * s, 0.24 * s, { r: 0.01, upto: 1 }).box(lampGlow, x, y + 0.05 * s, z, 0.17 * s, 0.26 * s, 0.17 * s, { r: 0.02, upto: 1 }).cyl(iron, 'y', x, y + 0.31 * s, z, 0.17 * s, 0.12 * s, { n: 6, r2: 0.03, upto: 0 }) }

const frame = (b: Smooth) => {
  CANYON_PROPS.mine_frame.solid.forEach((s) => block(b, timber, s, { r: 0.04, keep: true }))
  for (const s of [-1, 1]) { b.beam(timberPale, [s * 2.25, 3.4, 0], [s * 1.6, 4.22, 0], 0.16, 0.2, { upto: 1 }).box(iron, s * 2.4, 0, 0, 0.5, 0.22, 0.5, { r: 0.03, upto: 0 }).box(iron, s * 2.4, 4.1, 0, 0.46, 0.12, 0.46, { r: 0.02, upto: 0 }) }
  b.rod(iron, [0.4, 4.2, 0], [0.4, 3.95, 0], 0.02, { upto: 0 }); lantern(b, 0.4, 3.56, 0)
}
const rail = (b: Smooth) => {
  for (let i = 0; i < 10; i++) b.box(i % 3 ? timber : timberPale, (hash(i) - 0.5) * 0.08, -0.04, -3.6 + i * 0.8, 1.86, 0.12, 0.3, { r: 0.02, upto: i % 2 ? 1 : 2, turn: [0, (hash(i, 2) - 0.5) * 0.06, 0] })
  for (const x of [-0.6, 0.6]) b.box(rust, x, 0.08, 0, 0.08, 0.12, 8, { r: 0.015, keep: true })
}
const wheel = (b: Smooth, x: number, y: number, z: number, r: number) => { const s = Math.sign(x) * 0.1; b.cyl(iron, 'x', x - 0.06, y, z, r, 0.12, { n: 20, r: 0.02 }).cyl(rust, 'x', x + s - 0.05, y, z, r * 0.32, 0.1, { n: 12, upto: 0 }) }
/** An iron tub that widens upwards, with rims. */
const tub = (b: Smooth, m: Mat) => {
  for (const s of [-1, 1]) { b.box(m, s * 0.7, 0.4, 0, 0.08, 1, 2.3, { r: 0.02, boards: ['x', 0.4] }).box(m, 0, 0.4, s * 1.11, 1.4, 1, 0.08, { r: 0.02 }).box(iron, s * 0.74, 1.36, 0, 0.12, 0.1, 2.42, { r: 0.03, upto: 1 }).box(iron, 0, 1.36, s * 1.15, 1.6, 0.1, 0.12, { r: 0.03, upto: 1 }); for (const z of [-1.06, 0, 1.06]) b.box(iron, s * 0.76, 0.4, z, 0.07, 1, 0.12, { r: 0.02, upto: 0 }) }
  b.box(m, 0, 0.34, 0, 1.4, 0.1, 2.24, { r: 0.02 })
}
const heap = (b: Smooth, x: number, y: number, z: number, w: number, h: number, d: number, n: number, seed: number) => {
  for (let i = 0; i < n; i++) { const s = 0.3 + hash(i, 1, seed) * 0.24, a = hash(i, 2, seed), c = hash(i, 3, seed); b.rock(ore, x + (a - 0.5) * (w - s), y + (1 - Math.max(Math.abs(a - 0.5), Math.abs(c - 0.5)) * 2) * (h - s * 0.8), z + (c - 0.5) * (d - s), s, s * 0.8, s, { n: 0, seed: i + seed, square: 0.3, upto: 0 }) }
}
const cart = (b: Smooth) => {
  tub(b, rust); b.rock(ore, 0, 0.7, 0, 1.36, 0.75, 2.2, { n: 1, square: 0.7, seed: 4, band: 0.1 }); heap(b, 0, 1.05, 0, 1.3, 0.55, 2, 12, 5)
  b.box(timber, 0, 0.24, 0, 1.1, 0.14, 2.2, { r: 0.03 }); for (const x of [-0.72, 0.72]) for (const z of [-0.7, 0.7]) wheel(b, x, 0.24, z, 0.24)
}
const spill = (b: Smooth) => {
  // On its side, open end to +X.
  for (const s of [-1, 1]) b.box(rust, -0.65, s > 0 ? 1.3 : 0, 0, 1.4, 0.08, 2.3, { r: 0.02 }).box(rust, -0.65, 0.05, s * 1.12, 1.4, 1.3, 0.08, { r: 0.02 }).box(iron, 0.06, 0, s * 1.13, 0.1, 1.4, 0.12, { r: 0.03, upto: 1 }).box(iron, 0.06, s > 0 ? 1.3 : 0, 0, 0.12, 0.1, 2.36, { r: 0.03, upto: 1 })
  b.box(rust, -1.32, 0, 0, 0.08, 1.38, 2.3, { r: 0.02 }); for (const y of [0.3, 1.1]) for (const z of [-0.7, 0.7]) wheel(b, -1.44, y, z, 0.22)
  b.rock(ore, -0.1, 0, 0, 1.6, 0.9, 1.9, { n: 1, square: 0.5, seed: 3, band: 0.1 }).rock(ore, 0.75, 0, 0.05, 1.3, 0.46, 1.5, { n: 1, square: 0.3, seed: 8, band: 0.1 }); heap(b, 0.5, 0.1, 0, 1.6, 0.75, 1.7, 12, 9)
}
const loco = (b: Smooth) => {
  // Faces -Z: smokestack at the front, cab at the back.
  b.box(timber, 0, 0.62, 0, 2.3, 0.34, 6.7, { r: 0.05, keep: true }).box(rust, 0, 0.62, -3.38, 2.5, 0.36, 0.2, { r: 0.05 })
  b.cyl(tealDeep, 'z', 0, 1.66, -2.7, 0.78, 3.95, { n: 18, keep: true }).cyl(iron, 'z', 0, 1.66, -2.98, 0.84, 0.36, { n: 18 }).cyl(rust, 'z', 0, 1.66, -3.04, 0.6, 0.1, { n: 16, upto: 0 })
  for (const z of [-1.7, -0.6, 0.6]) b.cyl(p.brassy, 'z', 0, 1.66, z, 0.81, 0.09, { n: 18, r: 0.01, upto: 1 })
  b.cyl(iron, 'y', 0, 2.3, -2.2, 0.22, 0.75, { n: 12 }).cyl(iron, 'y', 0, 3.0, -2.2, 0.24, 0.5, { n: 12, r2: 0.44 }).cyl(dark, 'y', 0, 3.49, -2.2, 0.36, 0.03, { n: 12, upto: 0 }).cyl(p.brassy, 'y', 0, 2.35, -0.6, 0.27, 0.46, { n: 12, r2: 0.12 })
  b.box(iron, 0, 2.42, -2.86, 0.4, 0.42, 0.34, { r: 0.05, upto: 1 }).cyl(lampGlow, 'z', 0, 2.62, -3.06, 0.15, 0.04, { n: 10, upto: 1, r: 0 })
  // Cab: glazed, locked, and the driver has the key.
  b.box(tealFaded, 0, 0.95, 2.25, 2.5, 1.05, 2.06, { r: 0.05, boards: ['y', 0.36] }); for (const x of [-1.15, 1.15]) for (const z of [1.3, 3.2]) b.box(tealFaded, x, 1.95, z, 0.2, 1.3, 0.2, { r: 0.03 }); b.box(p.glass, 0, 1.95, 2.25, 2.3, 1.3, 1.9, { r: 0.02 }); for (const x of [-1.17, 1.17]) b.box(tealFaded, x, 1.95, 2.25, 0.12, 1.3, 0.1, { upto: 0 })
  b.box(p.brassy, 0, 1.95, 2.25, 2.56, 0.08, 2.12, { r: 0.02, upto: 0 }).box(rust, 0, 3.2, 2.25, 2.86, 0.14, 2.46, { r: 0.05, keep: true }).box(rust, 0, 3.33, 2.25, 2.2, 0.14, 2.2, { r: 0.06, upto: 1 })
  for (const s of [-1, 1]) { wheel(b, s * 1.12, 0.42, -2.3, 0.42); wheel(b, s * 1.12, 0.42, -1.2, 0.42); wheel(b, s * 1.12, 0.55, 0.3, 0.55); wheel(b, s * 1.12, 0.55, 2.2, 0.55); b.box(p.steelPale, s * 1.3, 0.5, 1.2, 0.08, 0.12, 2.4, { r: 0.02, upto: 0 }).rod(p.brassy, [s * 0.86, 2, -2.6], [s * 0.86, 2, 1.1], 0.03, { upto: 0 }) }
  b.box(timber, 0, 0.12, 3.22, 2.4, 0.55, 0.24, { r: 0.04, upto: 1 })
  for (let i = -4; i <= 4; i++) b.beam(rust, [i * 0.12, 0.7, -3.36], [i * 0.27, 0.08, -3.5], 0.07, 0.07, { upto: 0 }); b.box(rust, 0, 0.02, -3.44, 2.3, 0.1, 0.12, { upto: 1 })
}
const trestle = (b: Smooth) => {
  const S = CANYON_PROPS.rail_bridge.solid
  for (const x of [-1.7, 0, 1.7]) b.box(timber, x, 10.98, 0, 0.36, 0.34, 8, { r: 0.03, skip: 'zZ' })
  for (let i = 0; i < 16; i++) b.box(PLANKS[Math.floor(hash(i, 7) * 3)]!, (hash(i, 3) - 0.5) * 0.06, 11.3, -3.75 + i * 0.5, 4.7, 0.3, 0.47, { r: 0.03, upto: 1 })
  b.box(plankPale, 0, 11.1, 0, 4.9, 0.5, 8, { r: 0, far: true })
  for (const i of [1, 2]) { block(b, timber, S[i]!, { r: 0.05, keep: true }); b.box(p.stoneDark, S[i]![0], 0, 0, 0.8, 0.4, 0.8, { r: 0.06, upto: 1 }) }
  for (const i of [3, 4]) block(b, timber, S[i]!, { r: 0.04, keep: true })
  for (const s of [-1, 1]) { b.beam(timberPale, [s * 1.75, 10.3, 0], [s * 1.75, 11.02, 0.6], 0.2, 0.2, { upto: 0 }).beam(timberPale, [s * 1.75, 10.3, 0], [s * 1.75, 11.02, -0.6], 0.2, 0.2, { upto: 0 }).beam(timberPale, [s * 1.5, 8.9, 0], [s * 0.9, 9.46, 0], 0.16, 0.16, { upto: 0 }).beam(timberPale, [s * 1.5, 4.9, 0], [s * 0.9, 5.46, 0], 0.16, 0.16, { upto: 0 })
    b.box(timber, s * 2.42, 12.16, 0, 0.16, 0.14, 8, { r: 0.03, skip: 'zZ', keep: true }).box(timber, s * 2.42, 11.8, 0, 0.1, 0.14, 8, { r: 0.02, skip: 'zZ', upto: 1 }); for (const z of [-3, -1, 1, 3]) b.box(timber, s * 2.42, 11.5, z, 0.15, 0.7, 0.15, { r: 0.02, upto: 0 }) }
}
export const sag = (z: number) => 1.6 * (z / 21) ** 2
const rope = (b: Smooth) => {
  for (let i = 0; i < 42; i++) { const z = (i + 0.5) / 2; b.box(PLANKS[Math.floor(hash(i, 3) * 3)]!, (hash(i, 1) - 0.5) * 0.12, sag(z) + 0.16, z - 10.5, 2.5 + hash(i, 2) * 0.16, 0.1, 0.42, { r: 0.02, upto: i % 2 ? 0 : 1, turn: [-Math.atan(3.2 * z / 441), (hash(i, 4) - 0.5) * 0.05, 0] }) }
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
    const a = i * 3, c = a + 3, m = a + 1.5, h = (z: number, d: number) => sag(z) + 1.25 - d
    b.rod(bone, [s * 1.4, h(a, 0), a - 10.5], [s * 1.4, h(m, 0.13), m - 10.5], 0.035, { upto: 1, thin: true }).rod(bone, [s * 1.4, h(m, 0.13), m - 10.5], [s * 1.4, h(c, 0), c - 10.5], 0.035, { upto: 1, thin: true })
    b.rod(bone, [s * 1.4, h(a, 0) + 0.02, a - 10.48], [s * 1.25, sag(a) + 0.2, a - 10.48], 0.025, { upto: 0, thin: true }).rod(timber, [s * 1.05, sag(a) + 0.1, a - 10.5], [s * 1.05, sag(c) + 0.1, c - 10.5], 0.05, { upto: 0 })
  }
  for (let i = 0; i < 4; i++) { const a = i * 5.25, c = a + 5.25; b.beam(plankPale, [0, (sag(a) + sag(c)) / 2 * 0 + sag(a) + 0.2, a - 10.5], [0, sag(c) + 0.2, c - 10.5], 2.5, 0.12, { r: 0, far: true }) }
  for (const s of [-1, 1]) b.box(timber, s * 1.4, 1.2, 10.2, 0.24, 1.95, 0.32, { r: 0.04, keep: true }).box(rust, s * 1.4, 2.72, 10.2, 0.28, 0.16, 0.36, { r: 0.02, upto: 0 })
}
const crane = (b: Smooth) => {
  const S = CANYON_PROPS.crane.solid
  block(b, plankPale, S[0]!, { r: 0.03, boards: ['z', 0.36] }); block(b, timber, S[1]!, { r: 0.06, keep: true }); block(b, plankPale, S[2]!, { r: 0.03, boards: ['z', 0.36], keep: true })
  for (const i of [3, 4, 5, 6]) { block(b, timber, S[i]!, { r: 0.04, keep: true }); b.box(p.stoneDark, S[i]![0], 0, S[i]![2], 0.56, 0.3, 0.56, { r: 0.05, upto: 0 }) }
  block(b, rust, S[7]!, { r: 0.08, boards: ['u', 0.45], keep: true }); for (const i of [8, 9, 10, 11]) block(b, timber, S[i]!, { r: 0.03, upto: 1 })
  // Side beams, stays from the masthead, and wheels for the rope.
  for (const s of [-1, 1]) { b.box(timber, s * 0.66, 8.58, 2.6, 0.14, 0.56, 20, { r: 0.03, upto: 1 }).rod(iron, [s * 0.1, 13.2, -9.2], [s * 0.6, 9.1, 11.8], 0.035, { upto: 1, thin: true }).rod(iron, [s * 0.1, 13.2, -9.2], [s * 0.6, 9.1, 3], 0.035, { upto: 0, thin: true }) }
  b.rod(iron, [0, 13.2, -9.2], [0, 10.2, -11.7], 0.035, { upto: 0, thin: true }).cyl(rust, 'x', -0.3, 13.3, -9.2, 0.42, 0.6, { n: 14 }).cyl(rust, 'x', -0.14, 8.9, 12.3, 0.4, 0.28, { n: 14 })
  for (const y of [8.1]) for (const s of [-1, 1]) for (const z of [-10.75, -7.65]) b.beam(timberPale, [s * 1.55, y - 0.3, z], [s * 0.95, 8.72, z], 0.18, 0.18, { upto: 0 })
  // Nobody remembers what the hook was meant to lift.
  b.rod(iron, [0, 8.6, 12], [0, 4.5, 12], 0.05, { upto: 1, thin: true }).box(rust, 0, 3.75, 12, 0.86, 0.85, 0.5, { r: 0.1, keep: true }).cyl(p.brassy, 'x', -0.46, 4.18, 12, 0.24, 0.92, { n: 12, upto: 0 }).rod(iron, [0, 3.8, 12], [0, 3.5, 12], 0.09, { upto: 0 }).rod(iron, [0, 3.5, 12], [0.22, 3.36, 12], 0.08, { upto: 0 }).rod(iron, [0.22, 3.36, 12], [0.28, 3.56, 12], 0.07, { upto: 0 })
}
const gantry = (b: Smooth) => {
  const S = CANYON_PROPS.gantry.solid
  for (const i of [0, 1]) { block(b, timber, S[i]!, { r: 0.06, keep: true }); block(b, p.stoneSmall, S[i + 5]!, { r: 0.08 }) }
  block(b, timber, S[2]!, { r: 0.06, keep: true }); for (const s of [-1, 1]) { b.beam(timberPale, [s * 5.75, 8.5, 0], [s * 5.1, 9.24, 0], 0.22, 0.26, { upto: 1 }); for (const y of [2.2, 8.9]) b.box(iron, s * 6, y, 0, 0.66, 0.14, 0.66, { r: 0.02, upto: 0 }); b.cyl(timber, 'x', s * 6.3 - 0.2, 9.95, 0, 0.12, 0.4, { n: 8, upto: 0 }) }
  for (const x of [-3, 0, 3]) { b.rod(iron, [x, 9.2, 0], [x, 8.4, 0], 0.035, { upto: 0, thin: true }); b.box(iron, x, 7.6, 0, 0.62, 0.1, 0.62, { r: 0.03, upto: 1 }).box(lampGlow, x, 7.7, 0, 0.44, 0.56, 0.44, { r: 0.03 }).cyl(iron, 'y', x, 8.24, 0, 0.44, 0.24, { n: 8, r2: 0.06, upto: 1 }); for (const i of [-1, 1]) for (const k of [-1, 1]) b.box(iron, x + i * 0.24, 7.68, k * 0.24, 0.05, 0.6, 0.05, { r: 0, upto: 0 }) }
}
/** Suitcases, a clock that stopped caring and an umbrella for eight. */
const pile = (b: Smooth) => {
  const bag = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, a = 0) => { b.box(m, x, y, z, w, h, d, { r: 0.08, turn: [0, a, 0] }); for (const s of [-1, 1]) b.box(p.leather, x + Math.cos(a) * s * w * 0.28, y, z - Math.sin(a) * s * w * 0.28, 0.12, h + 0.02, d + 0.03, { r: 0.02, turn: [0, a, 0], upto: 0 }); b.box(p.brassy, x + Math.sin(a) * d / 2, y + h * 0.62, z + Math.cos(a) * d / 2, 0.24, 0.14, 0.06, { r: 0.02, turn: [0, a, 0], upto: 0 }) }
  bag(clay, -1.8, 0, 1.2, 2.3, 1.15, 2.2); bag(tealDeep, 0.7, 0, 1.3, 2.4, 1.2, 2); bag(p.canvas, 2.3, 0, 0.1, 1.3, 1.1, 2.4); bag(sheetPale, -1.9, 0, -1.2, 2.1, 1.2, 2.2); bag(p.leather, 0.5, 0, -1.2, 2.5, 1.15, 2.2); bag(rust, 2.2, 0, -1.7, 1.4, 1.05, 1.3); bag(enamel, 2.45, 0, 1.85, 1, 1.1, 1); bag(tealDeep, 1.2, 1.2, -1.35, 0.8, 1.1, 0.8)
  bag(p.redPaint, -1.2, 1.2, 0.5, 1.9, 1.2, 1.6); bag(tealFaded, 0.6, 1.2, 0.2, 1.8, 1.1, 1.9); bag(timberPale, -0.7, 1.2, -1.2, 2.6, 1.1, 1.1); bag(bone, -0.3, 2.4, -0.2, 1.8, 1.15, 1.7)
  b.cyl(p.brassy, 'z', 1, 2.95, 1.05, 0.62, 0.24, { n: 18 }).cyl(enamel, 'z', 1, 2.95, 1.28, 0.54, 0.03, { n: 18, upto: 1 }).box(dark, 1, 2.94, 1.33, 0.05, 0.4, 0.02, { r: 0, upto: 0 }).box(dark, 1.12, 2.94, 1.33, 0.26, 0.05, 0.02, { r: 0, upto: 0 }).box(p.redPaint, 1, 2.2, 1.1, 0.6, 0.3, 0.4, { r: 0.05, upto: 0 })
  b.cyl(timber, 'y', -0.2, 3.5, -0.2, 0.1, 4.6, { n: 8, keep: true })
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, c = ((i + 1) / 16) * Math.PI * 2, m = i % 2 ? enamel : p.redPaint, at = (q: number, r: number, y: number): [number, number, number] => [-0.2 + Math.cos(q) * r, y, -0.2 + Math.sin(q) * r]; b.sheet(m, [at(a, 1.6, 7.9), at(c, 1.6, 7.9), [-0.2, 8.5, -0.2]], { keep: true }).sheet(m, [at(a, 2.8, 6.6), at(c, 2.8, 6.6), at(c, 1.6, 7.9), at(a, 1.6, 7.9)], { keep: true }) }
  b.cyl(p.brassy, 'y', -0.2, 8.4, -0.2, 0.08, 0.5, { n: 6, r2: 0.02, upto: 1 })
  b.box(enamel, 0, 1.3, 2.5, 3.6, 0.8, 0.08, { r: 0.03, upto: 1 }); signText(b, soot, 'FINDERS', 0, 1.88, 2.56, 0.34, 'Z', { upto: 1 }); signText(b, soot, 'KEEPERS', 0, 1.48, 2.56, 0.34, 'Z', { upto: 1 })
}
export const MINE = {
  mine_frame: cappedSmooth('mine_frame', frame),
  rail: cappedSmooth('rail', rail),
  cart: cappedSmooth('cart', cart),
  cart_spill: cappedSmooth('cart_spill', spill),
  loco: cappedSmooth('loco', loco),
  rail_bridge: cappedSmooth('rail_bridge', trestle),
  rope_half: cappedSmooth('rope_half', rope, { ground: false, tol: 0.2 }),
  crane: cappedSmooth('crane', crane),
  gantry: cappedSmooth('gantry', gantry),
  lost_pile: cappedSmooth('lost_pile', pile),
}
