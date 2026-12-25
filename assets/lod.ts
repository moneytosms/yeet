// Distant versions: the same grids resampled to coarser cells that still span the exact original bounds.
import { append, type Grid, type Part, type Tint } from './glb.ts'
import { blend, solidMesh } from './solids.ts'
import { emptyMeshes, matById, mesh, openAir, Vox, type Mat, type Mesh, type Meshes } from './voxel.ts'

/** The average look of a material as one plain colour. */
const flatOf = (id: number): Mat => blend([matById(id)])

/** Cells of about `cell` metres. A cell is solid when at least `cover` of it was, and takes the most visible material. */
function resample(g: Grid, cell: number, cover: number, dark: number): Grid {
  const v = g.vox, { pad } = v, N = [v.nx, v.ny, v.nz], lo = [...N], hi = [0, 0, 0]
  const size = typeof g.opts.size === 'number' ? [g.opts.size, g.opts.size, g.opts.size] : g.opts.size
  const at = (x: number, y: number, z: number) => x + v.nx * (y + v.ny * z)
  for (let z = 0; z < v.nz; z++) for (let y = 0; y < v.ny; y++) for (let x = 0; x < v.nx; x++) if (v.data[at(x, y, z)])
    [x, y, z].forEach((c, k) => { lo[k] = Math.min(lo[k]!, c); hi[k] = Math.max(hi[k]!, c + 1) })
  const ext = hi.map((h, k) => h - lo[k]!), n = ext.map((e, k) => Math.max(1, Math.min(e, Math.round((e * size[k]!) / cell))))
  const open = openAir(v), out = new Vox(n[0]!, n[1]!, n[2]!, 3)
  const total = new Float64Array(n[0]! * n[1]! * n[2]!), full = new Float64Array(total.length), votes = total.reduce<Map<number, number>[]>((a) => (a.push(new Map()), a), [])
  for (let z = lo[2]!; z < hi[2]!; z++) for (let y = lo[1]!; y < hi[1]!; y++) for (let x = lo[0]!; x < hi[0]!; x++) {
    const [a, b, c] = [x, y, z].map((p, k) => Math.floor(((p - lo[k]! + 0.5) * n[k]!) / ext[k]!)) as [number, number, number]
    const i = a + n[0]! * (b + n[1]! * c), j = at(x, y, z), id = v.data[j]!
    total[i]!++
    if (!id) continue
    full[i]!++
    const seen = [1, -1, v.nx, -v.nx, v.nx * v.ny, -v.nx * v.ny].filter((s) => open[j + s]).length
    votes[i]!.set(id, (votes[i]!.get(id) ?? 0) + seen + 0.001)
  }
  for (let c = 0; c < n[2]!; c++) for (let b = 0; b < n[1]!; b++) for (let a = 0; a < n[0]!; a++) {
    const i = a + n[0]! * (b + n[1]! * c)
    if (!full[i] || full[i]! / total[i]! < cover) continue
    const [id] = [...votes[i]!].reduce((p, q) => (q[1] > p[1] ? q : p))
    out.set(a, b, c, flatOf(id))
  }
  return {
    vox: out,
    opts: {
      ...g.opts, wear: 0, dark, tol: 0.3, reach: Math.max(3, ((g.opts.reach ?? 11) * size[0]!) / cell),
      size: ext.map((e, k) => (e * size[k]!) / n[k]!) as [number, number, number],
      origin: g.opts.origin.map((o, k) => ((o + pad - lo[k]!) * n[k]!) / ext[k]!) as [number, number, number],
    },
  }
}

const each = (p: Part, f: (g: Grid[]) => Grid[]): Part => ({ ...p, ...(p.grids && { grids: f(p.grids) }), ...(p.children && { children: p.children.map((c) => each(c, f)) }) })

export function measure(p: Part, into: Meshes = emptyMeshes()): Meshes {
  for (const g of p.grids ?? []) mesh(g.vox, g.opts, into)
  if (p.solids) solidMesh(p.solids, into)
  if (p.mesh) append(p.mesh, into)
  p.children?.forEach((c) => measure(c, into))
  return into
}
export const triangles = (m: Meshes) => (m.voxel.idx.length + m.team.idx.length) / 3

/** Area-weighted mean brightness. */
function light(m: Mesh): number {
  let sum = 0, area = 0
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [m.idx[i]! * 3, m.idx[i + 1]! * 3, m.idx[i + 2]! * 3] as const
    const e = [0, 1, 2].map((k) => m.pos[b + k]! - m.pos[a + k]!), f = [0, 1, 2].map((k) => m.pos[c + k]! - m.pos[a + k]!)
    const s = Math.hypot(e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!)
    for (const j of [a, b, c]) sum += s * (m.col[j]! * 0.3 + m.col[j + 1]! * 0.6 + m.col[j + 2]! * 0.1) / 3
    area += s
  }
  return area ? sum / area : 0
}

/** Tint that brings a distant version to the brightness of the full one. */
export function match(m: Meshes, full: Meshes): Tint {
  const ratio = (k: 'voxel' | 'team') => { const l = light(m[k]); return l ? Math.min(1.12, Math.max(0.75, light(full[k]) / l)) : 1 }
  return { voxel: ratio('voxel'), team: ratio('team') }
}

/** Coarsens until the model fits the target, then matches its overall brightness to the full version. */
export function distant(root: Part, full: Meshes, target: number, cover: number): { root: Part; tint: Tint } {
  const base = each(root, (gs) => gs.filter((g) => g.far?.(g.vox) !== false))
  const sizes: number[] = []
  each(base, (gs) => { for (const g of gs) sizes.push(typeof g.opts.size === 'number' ? g.opts.size : g.opts.size[0]!); return gs })
  const at = (cell: number) => {
    const part = each(base, (gs) => gs.map((g) => resample(g, cell, cover, Math.min(0.6, (g.opts.dark ?? 0.3) + 0.1))))
    return { part, m: measure(part) }
  }
  // Big steps to get under the target, then small ones back down from the last miss.
  let cell = Math.min(...sizes) * 2
  while (triangles(at(cell).m) > target) cell *= 1.3
  for (cell /= 1.3; ; cell *= 1.06) {
    const { part, m } = at(cell)
    if (triangles(m) > target) continue
    return { root: part, tint: match(m, full) }
  }
}
