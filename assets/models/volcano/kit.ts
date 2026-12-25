// Materials and helpers shared by the volcano's models.
import type { Part as Solid } from '../../../src/shared/props/def.ts'
import type { Smooth } from '../../smooth.ts'
import { blocks, boards, flat, hash, mat, patches, type Mat } from '../../voxel.ts'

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
/** Single stones of a wall, and the shade between them. */
export const STONES = ['#8f8672', '#9b917b', '#857c69', '#968c77', '#a2987f'].map((c) => mat(c, { pattern: flat, steps: [0] }))
export const ruinJoint = mat('#5d5546', { pattern: flat, steps: [0] })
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

/** Broken beds of rock, and the dark between them. */
export const BEDS = { stones: ['#5b5450', '#665e59', '#534d49', '#6c635d'].map((c) => mat(c, { pattern: flat, steps: [0] })), joint: mat('#453f3b', { pattern: flat, steps: [0] }), plain: basalt }
/** A solid part laid from big worn stones about `long` metres, with staggered joints. From afar its courses are painted on. */
export const laid = (b: Smooth, s: Solid, seed: number, course: number, long: number, m: { stones: Mat[]; joint: Mat; plain: Mat }, r = 0.07) => {
  const [x, y, z, w, h, d] = s, along = w >= d, l = along ? w : d, t = along ? d : w, rows = Math.round(h / course), beds = Array.from({ length: rows + 1 }, (_, j) => (j / rows) * h + (j && j < rows ? (hash(j, seed, 21) - 0.5) * r * 4 : 0)), n = Math.max(1, Math.round(l / long))
  b.box(m.plain, x, y, z, w, h, d, { r: 0, boards: ['y', course], keep: true, from: 2 })
  b.box(m.joint, x, y, z, w - 0.14, h - 0.06, d - 0.14, { r: 0, upto: 1, keep: true, whole: true })
  for (let j = 0; j < rows; j++) {
    // Every other course starts with half a stone.
    const cuts = [0, ...Array.from({ length: n }, (_, i) => i + (j % 2 ? 0.5 : 1)).filter((u) => u < n), n].map((u, i, a) => ((i && i < a.length - 1 ? u + (hash(i, j, seed) - 0.5) * r * 4 : u) / n - 0.5) * l)
    for (let i = 0; i + 1 < cuts.length; i++) {
      const u = (cuts[i]! + cuts[i + 1]!) / 2, wide = cuts[i + 1]! - cuts[i]! - 0.02, thick = t - hash(i, j, seed + 5) * r, tall = beds[j + 1]! - beds[j]! - 0.015
      b.box(m.stones[Math.floor(hash(i, j, seed + 9) * m.stones.length)]!, along ? x + u : x, y + beds[j]!, along ? z : z + u, along ? wide : thick, tall, along ? thick : wide, { r, upto: 1, keep: true })
    }
  }
}
