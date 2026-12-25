// Plain blocks and quads for models seen from far away, shaded like the full versions.
import { plain, type Mat, type Meshes, type RGB } from './voxel.ts'

const blends = new Map<string, Mat>()
/** One plain colour from several materials, weighted by their share. */
export function blend(mats: Mat[], share: number[] = mats.map(() => 1)): Mat {
  const key = mats.map((m, i) => `${m.id}:${share[i]}`).join()
  let b = blends.get(key)
  if (!b) {
    const all = share.reduce((a, c) => a + c, 0), first = mats[0]!
    const rgb = [0, 1, 2].map((k) => mats.reduce((a, m, i) => a + (m.tones.reduce((s, t) => s + t[k]!, 0) / m.tones.length) * share[i]!, 0) / all) as RGB
    blends.set(key, (b = plain(rgb, first.team, first.glow)))
  }
  return b
}

/** Smallest corner, size, material, and faces to leave out: x X y Y z Z, capitals on the positive side. */
export type Block = [x: number, y: number, z: number, w: number, h: number, d: number, m: Mat, skip?: string]
/** Double sided and lit from above, for fronds. */
export type Quad = { pts: [number, number, number][]; m: Mat }
export interface Solids { unit: number; origin: [number, number, number]; blocks: Block[]; quads?: Quad[]
  /** Draws anything else straight into the mesh, in metres. */
  paint?: (out: Meshes) => void }

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

export function solidMesh(s: Solids, out: Meshes): void {
  s.paint?.(out)
  const top = Math.max(...s.blocks.map((b) => b[1] + b[4])), low = Math.min(...s.blocks.map((b) => b[1]))
  const quad = (pts: number[][], n: number[], m: Mat, light: (y: number) => number) => {
    const tone = blend([m]).tones[0]!, to = m.team ? out.team : out.voxel, first = to.pos.length / 3
    for (const p of pts) {
      const l = m.glow ? 1 : light(p[1]!)
      to.pos.push(...p.map((c, k) => (c - s.origin[k]!) * s.unit)); to.nor.push(...n); to.col.push(lin(tone[0]) * l ** 0.88, lin(tone[1]) * l, lin(tone[2]) * l ** 1.06)
    }
    to.idx.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  for (const [x, y, z, w, h, d, m, skip = ''] of s.blocks) {
    const lo = [x, y, z], hi = [x + w, y + h, z + d]
    for (let ax = 0; ax < 3; ax++) for (const up of [false, true]) {
      if (skip.includes(up ? 'XYZ'[ax]! : 'xyz'[ax]!)) continue
      const u = (ax + 1) % 3, v = (ax + 2) % 3
      const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => { const p = [0, 0, 0]; p[ax] = up ? hi[ax]! : lo[ax]!; p[u] = i ? hi[u]! : lo[u]!; p[v] = j ? hi[v]! : lo[v]!; return p })
      // Darker towards the ground and underneath, as the baked shading is.
      const under = ax === 1 && !up ? 0.55 : 1
      quad(up ? pts : pts.reverse(), [0, 1, 2].map((k) => (k === ax ? (up ? 1 : -1) : 0)), m, (q) => under * (0.78 + 0.24 * Math.min(1, ((q - low) / (top - low || 1)) * 2.5)))
    }
  }
  for (const { pts, m } of s.quads ?? []) { quad(pts, [0, 1, 0], m, () => 1); quad([...pts].reverse(), [0, 1, 0], m, () => 0.7) }
}
