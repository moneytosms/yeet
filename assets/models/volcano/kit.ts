// Materials and helpers shared by the volcano's models.
import type { Part } from '../../glb.ts'
import type { Block, Quad } from '../../solids.ts'
import { blocks, boards, flat, hash, mat, noise, patches, speckle, Vox, type Mat, type Paint, type Side } from '../../voxel.ts'

export const SIDES: Side[] = ['front', 'back', 'left', 'right']

/** Uneven beds of rock, one tone a layer. */
export const basalt = mat(['#5b5450', '#665e59', '#4d4744', '#716862'], { pattern: (_x, y) => hash(0, Math.floor(y / 3), 0, 301), edge: 0.3 })
export const basaltDark = mat('#373331', { pattern: flat, steps: [0] })
export const basaltPale = mat('#7d736c', { pattern: flat, steps: [0] })
/** Tones for standing columns, picked one column at a time. */
export const COLUMN = ['#5f5955', '#6b645f', '#524d4a', '#767069'].map((c) => mat(c, { pattern: flat, steps: [0] }))
/** What paths and burnt ground look like, for roofs that carry on the land above. */
export const ash = mat(['#93806f', '#8b7868', '#998674'], { pattern: patches(9, 302) })
export const hot = mat('#ff7433', { pattern: flat, steps: [0], glow: true })
export const hotter = mat('#ffb060', { pattern: flat, steps: [0], glow: true })

/** Temple stone, warm and lichen grey. */
export const ruin = mat(['#8f8672', '#9b917b', '#837a67', '#a69c86'], { pattern: blocks(8, 4, 303), edge: 0.35 })
export const ruinBig = mat(['#8f8672', '#9b917b', '#857c69'], { pattern: blocks(8, 3, 304) })
export const ruinDark = mat('#5e5648', { pattern: flat, steps: [0] })
export const ruinPale = mat('#b3a992', { steps: [-0.05, 0], pattern: patches(5, 305), edge: 0.3 })
export const mossy = mat(['#5f7443', '#6c824c', '#53683c'], { pattern: patches(5, 306) })

export const thatch = mat(['#a98d6e', '#9b8063', '#b69b7c', '#8e745a'], { pattern: patches(12, 307, 0.4) })
export const thatchDark = mat('#7a634c', { pattern: flat, steps: [0] })
export const bamboo = mat(['#bba88b', '#c8b699', '#ad9a7e', '#d1c1a6'], { pattern: boards(0, 2, 1, 14, 308) })
export const bambooFlat = mat('#bba88b', { pattern: flat, steps: [0] })
export const char = mat('#3a302c', { steps: [0, 0.07], pattern: patches(3, 309) })
export const spring = mat('#79c6b8', { steps: [0, 0.12], pattern: patches(4, 310) })
export const cloth = mat('#c9553b', { steps: [-0.08, 0], pattern: patches(5, 311) })
export const clothFlat = mat('#c9553b', { pattern: flat, steps: [0] })
export const hazard = mat(['#e0713c', '#efe5d2'], { pattern: (x, y, z) => ((((x + y + z) >> 2) & 1) ? 0.75 : 0.25) })
export const grit = mat(['#9c8d7c', '#8f8070'], { pattern: speckle(6, 312) })

type Grid = NonNullable<Part['grids']>[number]
/** Voxel model standing on the middle of its grid. */
export const grid = (vox: Vox, size: Grid['opts']['size'], more: Partial<Grid['opts']> = {}, far?: Grid['far']): Grid =>
  ({ vox, opts: { size, origin: [vox.w / 2, 0, vox.d / 2], ground: true, tol: 0.3, soft: 4, wear: 0, dark: 0.36, ...more }, ...(far && { far }) })
export const model = (name: string, ...grids: Grid[]): Part => ({ name, grids })

/** Rough height from 0 to 1 that only changes every `step` voxels, so faces stay large. */
export const rough = (a: number, b: number, step: number, seed: number) => noise(Math.floor(a / step) * 0.9, Math.floor(b / step) * 0.9, 0, seed)

/** Writes on a floor, to be read by someone facing -Z. */
export function floorText(v: Vox, x: number, y: number, z: number, text: string, m: Mat, scale = 1): void {
  const t = new Vox(text.length * 4 * scale, 5 * scale, 1, 0)
  t.side('front').text(0, 0, 0, text, m, scale)
  for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) if (t.has(i, j, 0)) v.set(x + i, y, z + t.h - 1 - j, m)
}

/** Every material but air turns into another where the test passes. */
export const tint = (v: Vox, x: number, y: number, z: number, w: number, h: number, d: number, m: Mat, test: (x: number, y: number, z: number) => boolean) =>
  v.box(x, y, z, w, h, d, ((i, j, k) => (v.has(i, j, k) && test(i, j, k) ? m : undefined)) as Paint)

// ---------- distant versions ----------
export const far = (name: string, blocks: Block[], quads?: Quad[]): Part => ({ name, solids: { unit: 1, origin: [0, 0, 0], blocks, ...(quads && { quads }) } })
/** Block in metres from its centre on the ground plane, as in props. Undersides on the ground are left out. */
export const B = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, skip = ''): Block => [x - w / 2, y, z - d / 2, w, h, d, m, y <= 0.02 ? skip + 'y' : skip]
/** One outward face just off a wall that lies `at` from the centre. u runs along it. */
export const D = (m: Mat, side: 'x' | 'X' | 'z' | 'Z', at: number, u: number, y: number, w: number, h: number): Block => {
  const s = side < 'a' ? 1 : -1, t = 0.03, only = 'xXyYzZ'.replace(side, '')
  return side.toLowerCase() === 'x' ? [s > 0 ? at : -at - t, y, u - w / 2, t, h, w, m, only] : [u - w / 2, y, s > 0 ? at : -at - t, w, h, t, m, only]
}
export const twice = (f: (s: 1 | -1) => Block[]): Block[] => [...f(1), ...f(-1)]
