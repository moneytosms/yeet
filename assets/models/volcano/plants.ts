// Jungle and what the last eruption left of it: soft layered crowns, gnarled charred trees and lush arched ferns.
import * as p from '../../palette.ts'
import { smooth, type Smooth, type V3 } from '../../smooth.ts'
import { hash } from '../../voxel.ts'
import { char } from './kit.ts'

/** Soft, layered rounded jungle crowns on a gently flared, branched buttress trunk with hanging vines. */
const tree = (b: Smooth) => {
  // Gently curved tapered trunk with smooth joint sphere
  b.rod(p.bark, [0, 0, 0], [0.1, 3.6, 0.05], 0.38, { n: 10, keep: true })
  b.ball(p.bark, 0.1, 3.55, 0.05, 0.37, 0.37, 0.37, { n: 1, upto: 1 })
  b.rod(p.bark, [0.1, 3.5, 0.05], [-0.04, 6.9, -0.05], 0.34, { n: 10, keep: true })
  // Flared organic buttress roots hugging the ground
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.3
    b.rod(p.barkDark, [Math.cos(a) * 0.78, 0.02, Math.sin(a) * 0.78], [Math.cos(a) * 0.22, 1.85, Math.sin(a) * 0.22], 0.16, { n: 6, upto: 0 })
  }
  // Curved branch forks connecting trunk to sub-crowns
  const forks: [V3, V3, number][] = [
    [[0.02, 5.2, 0.0], [1.65, 6.55, 0.85], 0.14],
    [[0.02, 5.4, 0.0], [-1.55, 6.75, -0.75], 0.14],
    [[0.0, 5.6, 0.0], [-0.85, 6.2, 1.45], 0.11],
    [[0.0, 5.5, 0.0], [0.95, 6.1, -1.55], 0.11],
  ]
  for (const [a, c, r] of forks) b.rod(p.bark, a, c, r, { n: 6, upto: 0 })

  // Soft layered leaf clusters: dark underside pillows, lush mid crowns, sunlit pale domes on top.
  const puff = (x: number, y: number, z: number, rx: number, ry: number, rz: number, m: typeof p.leaf, n = 2, keep = false, upto?: 0 | 1) =>
    b.ball(m, x, y, z, rx, ry, rz, { n, keep, thin: true, ...(upto !== undefined && { upto }) })
  // Central lush domed canopy (offset sunlit domes avoid sharp sphere-slice lines)
  puff(0, 7.35, 0, 2.38, 1.38, 2.28, p.leafDark, 2, true, 1)
  puff(0.45, 8.0, -0.35, 1.92, 1.22, 1.85, p.leaf, 2, true, 1)
  puff(-0.75, 8.15, 0.55, 1.52, 1.02, 1.48, p.leafPale, 2, false, 1)
  // Secondary spreading crowns
  puff(1.75, 6.9, 0.95, 1.58, 0.96, 1.5, p.leafDark, 2, true, 1)
  puff(1.88, 7.38, 0.85, 1.15, 0.72, 1.1, p.leafPale, 1, false, 0)
  puff(-1.68, 7.1, -0.82, 1.55, 0.94, 1.48, p.leaf, 2, true, 1)
  puff(-1.55, 7.62, -0.78, 1.02, 0.65, 1.0, p.leafPale, 1, false, 0)
  puff(-0.88, 6.45, 1.62, 1.28, 0.78, 1.22, p.leaf, 1, false, 1)
  puff(1.02, 6.48, -1.68, 1.25, 0.76, 1.22, p.leafDark, 1, false, 1)
  // Far simplified smooth canopy
  b.ball(p.leaf, 0, 7.6, 0, 3.25, 1.65, 3.15, { n: 1, far: true, thin: true })
  b.ball(p.leafPale, 0, 8.55, 0, 1.95, 1.05, 1.9, { n: 1, far: true, thin: true })
  // Subtle hanging lianas
  for (const [x, y, z, l] of [[1.95, 6.5, 1.25, 1.5], [-1.35, 6.7, 1.35, 1.25], [0.8, 6.1, -1.9, 1.1]] as const) {
    b.rod(p.frondDark, [x, y, z], [x + 0.06, y - l, z - 0.04], 0.025, { n: 4, upto: 0, thin: true })
  }
}

/** Lush multi-tiered arched fern rosette with outer drooping fronds and inner upright shoots. */
const fern = (b: Smooth) => {
  const drawFrond = (a: number, len: number, rise: number, width: number, m: typeof p.frond, segs: number, upto?: 0 | 1) => {
    const c = Math.cos(a), s = Math.sin(a)
    const at = (t: number, e: number): V3 => {
      const r = 0.03 + t * len
      const w = e * Math.sin(Math.min(1, 0.08 + t * 0.92) * Math.PI) ** 0.72 * width
      const droop = t * t * rise * 0.85
      return [c * r - s * w, 0.03 + rise * Math.sin(t * 2.1) - droop * 0.48 - Math.abs(w) * 0.38, s * r + c * w]
    }
    const look = (t: number, e: number): V3 => {
      const slope = rise * 2.1 * Math.cos(t * 2.1)
      return [-c * slope * 0.55 - s * e * 0.4, 1, -s * slope * 0.55 + c * e * 0.4]
    }
    for (let k = 0; k < segs; k++) {
      const t = k / segs, u = (k + 1) / segs
      for (const e of [-1, 1]) {
        b.sheet(m, [at(t, 0), at(u, 0), at(u, e), at(t, e)], {
          nor: [look(t, 0), look(u, 0), look(u, e), look(t, e)],
          tone: hash(Math.round(a * 10), k, 9),
          ...(upto !== undefined && { upto }),
        })
      }
    }
    return at
  }
  // Outer sweeping mature fronds
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + hash(i, 1) * 0.25
    const m = i % 2 ? p.frond : p.frondDark
    const at = drawFrond(a, 1.05 + hash(i, 2) * 0.22, 0.62 + hash(i, 3) * 0.2, 0.22, m, 3, 1)
    b.sheet(m, [at(0, 0), at(0.5, -1), at(1, 0), at(0.5, 1)], { far: true, keep: i < 5 })
  }
  // Inner younger upright pale shoots
  for (let i = 0; i < 5; i++) {
    const a = ((i + 0.5) / 5) * Math.PI * 2 + 0.2
    drawFrond(a, 0.68 + hash(i, 5) * 0.14, 0.78 + hash(i, 6) * 0.16, 0.15, p.frondPale, 2, 0)
  }
}

/** Gnarled, leaning charred tree with twisted tapering limbs, broken snags, root spurs and recessed glowing embers. */
const deadTree = (b: Smooth) => {
  const seg = (a: V3, c: V3, r: number, n = 6, upto?: 0 | 1) =>
    b.rod(char, a, c, r, { n, keep: true, ...(upto !== undefined && { upto }) })
  // Leaning twisted trunk with smooth rounded knee joints (no radius steps!)
  seg([0, 0, 0], [0.16, 1.9, -0.08], 0.26, 8)
  b.ball(char, 0.16, 1.86, -0.08, 0.255, 0.255, 0.255, { n: 1, upto: 1 })
  seg([0.16, 1.82, -0.08], [-0.08, 3.65, 0.12], 0.22, 7)
  b.ball(char, -0.08, 3.6, 0.12, 0.215, 0.215, 0.215, { n: 1, upto: 1 })
  seg([-0.08, 3.55, 0.12], [0.18, 5.15, 0.22], 0.16, 6)
  // Sweeping gnarled dead roots
  for (let i = 0; i < 5; i++) {
    const a = i * 1.25 + 0.2
    b.rod(char, [Math.cos(a) * 0.85, 0.0, Math.sin(a) * 0.85], [Math.cos(a) * 0.2, 0.65, Math.sin(a) * 0.2], 0.12 - (i % 2) * 0.02, { n: 5, upto: 0 })
  }
  // Characterful bent reaching limbs + broken secondary twigs
  seg([0.05, 2.75, 0.02], [1.05, 3.35, -0.25], 0.13, 6)
  seg([1.0, 3.32, -0.24], [1.58, 4.45, 0.12], 0.085, 5, 1)
  seg([1.02, 3.35, -0.24], [1.65, 3.65, -0.68], 0.055, 4, 0)

  seg([-0.04, 3.6, 0.1], [-1.05, 4.25, -0.18], 0.12, 6)
  seg([-1.0, 4.22, -0.17], [-1.42, 5.28, -0.52], 0.075, 5, 1)
  seg([-1.0, 4.22, -0.17], [-1.52, 4.55, 0.35], 0.055, 4, 0)

  seg([0.1, 4.5, 0.18], [0.62, 5.75, 0.72], 0.08, 5, 1)
  seg([0.12, 4.95, 0.2], [-0.28, 5.85, -0.65], 0.068, 5, 0)
  // Subtle recessed ember flecks nestled flush inside the charred bark
  b.ball(p.ember, 0.26, 0.95, 0.15, 0.045, 0.14, 0.045, { n: 1, upto: 0 })
  b.ball(p.ember, -0.16, 1.9, 0.08, 0.04, 0.11, 0.04, { n: 1, upto: 0 })
  b.ball(p.ember, 0.14, 2.55, -0.14, 0.035, 0.09, 0.035, { n: 1, upto: 0 })
}

export const PLANTS = {
  jungle_tree: smooth('jungle_tree', tree),
  fern: smooth('fern', fern),
  dead_tree: smooth('dead_tree', deadTree),
}
