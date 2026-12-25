// Materials, lettering and small helpers shared by the canyon models.
import { CANYON_PROPS, type CanyonPropId } from '../../../src/shared/props/canyon.ts'
import type { Part } from '../../glb.ts'
import { blend, type Block } from '../../solids.ts'
import { boards, hash, mat, noise, patches, Vox, type Mat, type Paint } from '../../voxel.ts'

// Bleached, wind-worn, one shared dust over everything.
const paint = (c: string, seed: number, edge = 0.5) => mat(c, { steps: [-0.1, 0, 0, 0.09], pattern: patches(9, seed, 1.5), edge })
export const tealFaded = paint('#8db3a8', 301)
export const tealDeep = paint('#4f7f78', 302)
export const bone = paint('#eadfc8', 303)
export const sageWall = paint('#a9b091', 304)
export const clay = paint('#a4604a', 305)
export const sheet = mat(['#88604f', '#916756', '#99705d', '#8d6958'], { pattern: patches(12, 306, 2), edge: 0.4 })
export const sheetPale = mat(['#b3a996', '#beb4a1', '#b5a590'], { pattern: patches(10, 307, 2), edge: 0.4 })
export const plankPale = mat(['#c9b795', '#d6c6a6', '#bba784', '#c2af8c'], { pattern: boards(0, 4, 2, 34, 308), edge: 0.4 })
export const plankDry = mat(['#a69580', '#ad9d87', '#9f8e79', '#b1a18b'], { pattern: boards(0, 4, 1, 26, 309), edge: 0.4 })
export const plankDryX = mat(['#a69580', '#ad9d87', '#9f8e79', '#b1a18b'], { pattern: boards(1, 4, 0, 30, 310), edge: 0.4 })
export const timber = mat(['#7a6a5b', '#897868', '#6b5c4f'], { pattern: patches(7, 311), edge: 0.55 })
export const timberPale = mat(['#a89783', '#b8a893'], { pattern: patches(7, 312), edge: 0.55 })
export const rust = mat(['#7f5140', '#92614c', '#a3745c'], { pattern: patches(6, 313), edge: 0.4 })
export const iron = mat('#4c4843', { steps: [-0.12, 0, 0.08], pattern: patches(5, 314), edge: 0.5 })
export const dark = mat('#3a302a', { steps: [0], pattern: () => 0 })
export const lampGlow = mat('#f6d49a', { steps: [0], pattern: () => 0, glow: true })
export const ore = mat(['#5f9d92', '#7bb5a6', '#c9b795'], { pattern: (x, y, z) => hash(x >> 1, y >> 1, z >> 1, 315) })
export const goat = mat('#a88a69', { steps: [-0.07, 0, 0.04], pattern: patches(3, 316), edge: 0.4 })
export const cactusGreen = mat(['#6f8a63', '#7d976f'], { pattern: (x, _y, z) => ((x + z) & 1) * 0.6 + 0.1, edge: 0.3 })
export const sageLeaf = mat(['#8d9c80', '#a3b094', '#788a70'], { pattern: patches(2.2, 317), edge: 0.3 })
export const enamel = mat('#f1ebdd', { steps: [-0.04, 0], pattern: patches(5, 318), edge: 0.3 })
/** Sandstone in bands, like the cliffs. */
const bands = (tones: string[], seed: number, thick: number) => mat(tones, { edge: 0.5, pattern: (x, y, z) => hash(0, Math.floor((y + noise(x / 26, 0, z / 26, seed) * thick * 1.4) / thick), 0, seed) })
export const rock = bands(['#cdae90', '#dac3a5', '#bd977b', '#e4d3b8', '#b28467'], 321, 4)
export const rockTop = mat(['#e2d0b2', '#dac6a6', '#e9dac0'], { pattern: patches(9, 322), edge: 0.4 })
export const flags = mat(['#d3c1a5', '#c9b596', '#dccdb4', '#c1ab8b'], { pattern: (x, _y, z) => { const r = Math.floor(z / 9); return hash(Math.floor((x + (r & 1) * 6) / 12), r, 0, 323) }, edge: 0.3 })
/** What the rusty town paints with. */
export const soot = mat('#5e3a2f', { steps: [0], pattern: () => 0 })

export const S = 0.125
/** Three wide unless it needs more; the shared lettering lacks a few of these. */
const GLYPHS: Record<string, string> = {
  A: '010 101 111 101 101', B: '110 101 110 101 110', C: '011 100 100 100 011', D: '110 101 101 101 110', E: '111 100 110 100 111', F: '111 100 110 100 100', G: '011 100 101 101 011',
  H: '101 101 111 101 101', I: '1 1 1 1 1', K: '101 101 110 101 101', L: '100 100 100 100 111', M: '10001 11011 10101 10001 10001', N: '1001 1101 1011 1001 1001', O: '111 101 101 101 111', P: '110 101 110 100 100',
  R: '110 101 110 101 101', S: '011 100 010 001 110', T: '111 010 010 010 010', U: '101 101 101 101 111', V: '101 101 101 101 010', X: '101 101 010 101 101', W: '10001 10001 10101 11011 10001', Y: '101 101 010 010 010', '-': '000 000 111 000 000', ' ': '00 00 00 00 00',
}
const rows = (c: string) => (GLYPHS[c] ?? GLYPHS[' ']!).split(' ')
export const textWidth = (t: string) => [...t].reduce((n, c) => n + rows(c)[0]!.length + 1, -1)
/** Strokes that make up a line of text, in letter pixels from its lower left. They may cross, which saves triangles. */
export function letters(t: string): [x: number, y: number, w: number, h: number][] {
  const out: [number, number, number, number][] = []
  let at = 0
  for (const c of t) {
    if (c === ' ') { at += 3; continue }
    const g = rows(c), w = g[0]!.length, on = (i: number, j: number) => g[j]?.[i] === '1', done = new Set<number>(), runs: number[][][] = []
    for (let j = 0; j < 5; j++) for (let i = 0; i < w; i++) {
      if (on(i, j) && !on(i - 1, j)) { const r: number[][] = []; for (let k = i; on(k, j); k++) r.push([k, j]); runs.push(r) }
      if (on(i, j) && !on(i, j - 1)) { const r: number[][] = []; for (let k = j; on(i, k); k++) r.push([i, k]); runs.push(r) }
    }
    const left = (r: number[][]) => r.filter(([i, j]) => !done.has(j! * 9 + i!)).length
    for (;;) {
      const r = runs.reduce((a, b) => (left(b) > left(a) ? b : a))
      if (!left(r)) break
      for (const [i, j] of r) done.add(j! * 9 + i!)
      const [a, b] = r[0] as [number, number], [c2, d] = r[r.length - 1] as [number, number]
      out.push([at + a, 4 - d, c2 - a + 1, d - b + 1])
    }
    at += w + 1
  }
  return out
}
/** Block in metres from its centre on the ground plane. */
export const B = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, skip = ''): Block => [x - w / 2, y, z - d / 2, w, h, d, m, y <= 0.02 ? skip + 'y' : skip]
/** The solid parts of a prop as plain blocks. */
export const solids = (id: CanyonPropId, skin: (part: number) => Mat | null, skip: (part: number) => string = () => ''): Block[] =>
  CANYON_PROPS[id].solid.flatMap(([x, y, z, w, h, d], n) => { const m = skin(n); return m ? [B(m, x, y, z, w, h, d, skip(n))] : [] })
import { Smooth, type Made } from '../../smooth.ts'
import type { Meshes } from '../../voxel.ts'

/** Baseline .lod1 / .lod2 triangle caps so upgraded canyon models never exceed today's distant budgets. */
const LOD_CAP: Record<string, [number, number]> = {
  arch_half: [272, 110], barn_posh: [854, 186], barn_rust: [706, 186], boulder: [20, 20], cactus: [72, 59],
  cart: [226, 58], cart_spill: [221, 54], cottage_posh: [567, 126], cottage_rust: [435, 126], crane: [210, 88],
  gantry: [170, 52], goat_mayor: [397, 97], hoodoo: [161, 48], hotel_posh: [1040, 224], hotel_rust: [846, 224],
  house_posh: [916, 216], house_rust: [676, 188], loco: [479, 140], lost_pile: [407, 98], mine_cap: [58, 20],
  mine_cap_hole: [156, 58], mine_cap_short: [48, 20], mine_frame: [80, 44], outhouse: [87, 51], rail: [64, 54],
  rail_bridge: [300, 78], rope_half: [676, 60], sagebrush: [240, 20], shop_posh: [626, 156], shop_rust: [588, 156],
  sign_jump: [158, 32], sign_posh_a: [160, 32], sign_posh_b: [156, 32], sign_posh_c: [154, 32],
  sign_rust_a: [140, 32], sign_rust_b: [152, 32], sign_rust_c: [154, 32], tank_posh: [829, 200], tank_rust: [853, 201],
  throne: [184, 63], well: [89, 60],
}

export function cappedSmooth(name: string, draw: (s: Smooth) => void, { ground = true, tol = 0.09 }: { ground?: boolean; tol?: number } = {}): Made {
  let s: Smooth | undefined
  const get = () => { if (!s) draw(s = new Smooth(name, ground)); return s }
  const part = (paint: (out: Meshes) => void): Part => ({ name, solids: { unit: 1, origin: [0, 0, 0], blocks: [], paint } })
  const [l1, l2] = LOD_CAP[name] ?? [400, 120]
  return {
    full: () => part((out) => { get().paint(out, 0, tol) }),
    lod1: () => part((out) => { get().paint(out, 1, tol, l1) }),
    lod2: () => part((out) => { get().paint(out, 2, tol, l2) }),
  }
}

export { blend }
export { hash, noise, Vox }
export type { Block, Mat, Paint, Part }