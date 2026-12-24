// Voxel toolkit: sparse editing helpers, materials with colour variation and wear, and a greedy mesher with baked occlusion.

/** Deterministic hash, 0..1. */
export function hash(x: number, y = 0, z = 0, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(seed | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Smooth value noise, 0..1. */
export function noise(x: number, y: number, z: number, seed = 0): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z)
  const fx = smooth(x - X), fy = smooth(y - Y), fz = smooth(z - Z)
  const c = (i: number, j: number, k: number) => hash(X + i, Y + j, Z + k, seed)
  return mix(
    mix(mix(c(0, 0, 0), c(1, 0, 0), fx), mix(c(0, 1, 0), c(1, 1, 0), fx), fy),
    mix(mix(c(0, 0, 1), c(1, 0, 1), fx), mix(c(0, 1, 1), c(1, 1, 1), fx), fy), fz)
}

// ---------- materials ----------

export type RGB = [number, number, number]
export type Pattern = ((x: number, y: number, z: number) => number) & { soft?: boolean }
export interface Mat {
  id: number
  tones: RGB[]
  pattern: Pattern
  /** Chance that a stretch of convex edge is worn lighter. */
  edge: number
  /** Goes into the "team" material. */
  team: boolean
  /** Ignores occlusion, for lamps. */
  glow: boolean
}

const MATS: Mat[] = []
export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB
/** Positive goes towards warm white, negative towards warm black. */
export const shade = (c: RGB, t: number): RGB => {
  const to: RGB = t > 0 ? [1, 0.96, 0.88] : [0.13, 0.08, 0.07]
  return c.map((v, i) => mix(v, to[i]!, Math.abs(t))) as RGB
}

export interface MatOpts { steps?: number[]; pattern?: Pattern; edge?: number; team?: boolean; glow?: boolean }
/** A base colour (or a list of colours) with tones picked by a pattern. */
export function mat(base: string | string[], o: MatOpts = {}): Mat {
  const steps = o.steps ?? [-0.05, 0, 0, 0.05]
  const tones = Array.isArray(base) ? base.map(hex) : steps.map((s) => shade(hex(base), s))
  const m: Mat = { id: MATS.length + 1, tones, pattern: o.pattern ?? patches(7, MATS.length), edge: o.edge ?? 0, team: !!o.team, glow: !!o.glow }
  MATS.push(m)
  return m
}

/** One plain colour, for resampled models. */
export function plain(tone: RGB, team = false, glow = false): Mat {
  const m: Mat = { id: MATS.length + 1, tones: [tone], pattern: () => 0, edge: 0, team, glow }
  MATS.push(m)
  return m
}
export const matById = (id: number): Mat => MATS[id - 1]!

/** Large soft patches, with outlines snapped to a few voxels so faces still merge. */
export const patches = (scale: number, seed = 1, stretchY = 1): Pattern => {
  const g = Math.max(1, Math.round(scale / 4)), q = (n: number) => Math.floor(n / g) * g / scale
  return Object.assign((x: number, y: number, z: number) => Math.min(0.999, Math.max(0, (noise(q(x), q(y) / stretchY, q(z), seed) - 0.5) * 1.7 + 0.5)), { soft: true })
}
/** Boards: one tone per plank. axis is across the planks, along is their length. */
export const boards = (axis: 0 | 1 | 2, width: number, along: 0 | 1 | 2, length = 999, seed = 1): Pattern => (x, y, z) => {
  const p = [x, y, z], i = Math.floor(p[axis]! / width)
  return hash(i, Math.floor((p[along]! + 1000 + Math.floor(hash(i, 5, 0, seed) * length)) / length), 0, seed)
}
/** Running-bond blocks of size w along the wall and h up. */
export const blocks = (w: number, h: number, seed = 1): Pattern => (x, y, z) => {
  const r = Math.floor(y / h), s = (r & 1) * (w >> 1)
  return hash(Math.floor((x + s) / w), r, Math.floor((z + s) / w), seed)
}
export const speckle = (size: number, seed = 1): Pattern => (x, y, z) => hash(Math.floor(x / size), Math.floor(y / size), Math.floor(z / size), seed)
export const stripes = (axis: 0 | 1 | 2, width: number): Pattern => (x, y, z) => (Math.floor([x, y, z][axis]! / width) & 1) * 0.5 + 0.25
export const flat: Pattern = () => 0.5

// ---------- grid ----------

export type Paint = Mat | null | ((x: number, y: number, z: number) => Mat | null | undefined)
export type Side = 'front' | 'back' | 'left' | 'right'

const FONT: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', K: '101101110101101', L: '100100100100111', M: '101111111101101',
  N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', Y: '101101010010010', X: '101101010101101', '-': '000000111000000', ' ': '000000000000000',
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001011001111', 4: '101101111001001', 5: '111100111001111',
  6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
}

/** Voxels 0..w, 0..h, 0..d with padding on every side for overhangs. */
export class Vox {
  readonly nx: number; readonly ny: number; readonly nz: number
  readonly data: Uint16Array
  constructor(readonly w: number, readonly h: number, readonly d: number, readonly pad = 12) {
    this.nx = w + pad * 2; this.ny = h + pad * 2; this.nz = d + pad * 2
    this.data = new Uint16Array(this.nx * this.ny * this.nz)
  }
  index(x: number, y: number, z: number): number {
    x += this.pad; y += this.pad; z += this.pad
    if (x < 0 || y < 0 || z < 0 || x >= this.nx || y >= this.ny || z >= this.nz) return -1
    return x + this.nx * (y + this.ny * z)
  }
  id(x: number, y: number, z: number): number { const i = this.index(x, y, z); return i < 0 ? 0 : this.data[i]! }
  has(x: number, y: number, z: number): boolean { return this.id(x, y, z) > 0 }
  set(x: number, y: number, z: number, p: Paint): void {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z)
    const i = this.index(x, y, z)
    if (i < 0) return
    const m = typeof p === 'function' ? p(x, y, z) : p
    if (m === undefined) return
    this.data[i] = m ? m.id : 0
  }
  /** Corner and size. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, p: Paint): this {
    for (let k = 0; k < d; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, z + k, p)
    return this
  }
  /** Fills where the test on cell centres passes. */
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, test: (x: number, y: number, z: number) => boolean, p: Paint): this {
    for (let z = Math.floor(z0); z < z1; z++) for (let y = Math.floor(y0); y < y1; y++) for (let x = Math.floor(x0); x < x1; x++)
      if (test(x + 0.5, y + 0.5, z + 0.5)) this.set(x, y, z, p)
    return this
  }
  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, p: Paint): this {
    return this.fill(cx - rx, cy - ry, cz - rz, cx + rx + 1, cy + ry + 1, cz + rz + 1,
      (x, y, z) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1, p)
  }
  /** Cylinder along an axis, given its centre line start. */
  cyl(axis: 0 | 1 | 2, cx: number, cy: number, cz: number, r: number, len: number, p: Paint, inner = 0): this {
    const lo = [cx, cy, cz], hi = [cx, cy, cz]
    for (const a of [0, 1, 2]) if (a !== axis) { lo[a]! -= r; hi[a]! += r + 1 }
    hi[axis]! += len
    return this.fill(lo[0]!, lo[1]!, lo[2]!, hi[0]!, hi[1]!, hi[2]!, (x, y, z) => {
      const q = [x - cx, y - cy, z - cz]; q[axis] = 0
      const r2 = q[0]! ** 2 + q[1]! ** 2 + q[2]! ** 2
      return r2 <= r * r && r2 >= inner * inner
    }, p)
  }
  /** Thick line between two points. */
  line(a: number[], b: number[], r: number, p: Paint): this {
    const n = Math.ceil(Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!) * 1.5) + 1
    for (let i = 0; i <= n; i++) {
      const c = [0, 1, 2].map((k) => mix(a[k]!, b[k]!, i / n))
      if (r <= 0.5) this.set(c[0]!, c[1]!, c[2]!, p)
      else this.ellipsoid(c[0]!, c[1]!, c[2]!, r, r, r, p)
    }
    return this
  }
  side(s: Side): Face { return new Face(this, s) }
}

/** Draws on one wall of a grid. u runs left to right seen from outside, y up, d outwards; d 0 is the outermost layer inside the grid. */
export class Face {
  readonly w: number
  constructor(readonly v: Vox, readonly s: Side) { this.w = s === 'front' || s === 'back' ? v.w : v.d }
  at(u: number, d: number): [number, number] {
    const { w, d: D } = this.v
    return this.s === 'front' ? [u, D - 1 + d] : this.s === 'back' ? [w - 1 - u, -d] : this.s === 'right' ? [w - 1 + d, D - 1 - u] : [-d, u]
  }
  set(u: number, y: number, d: number, p: Paint): void { const [x, z] = this.at(Math.floor(u), Math.floor(d)); this.v.set(x, y, z, p) }
  has(u: number, y: number, d: number): boolean { const [x, z] = this.at(u, d); return this.v.has(x, y, z) }
  box(u: number, y: number, d: number, w: number, h: number, dd: number, p: Paint): this {
    for (let k = 0; k < dd; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(u + i, y + j, d + k, p)
    return this
  }
  text(u: number, y: number, d: number, str: string, p: Paint, scale = 1): this {
    ;[...str].forEach((ch, n) => {
      const g = FONT[ch] ?? FONT[' ']!
      for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++)
        if (g[j * 3 + i] === '1') this.box(u + (n * 4 + i) * scale, y + (4 - j) * scale, d, scale, scale, 1, p)
    })
    return this
  }
}

// ---------- mesher ----------

export interface MeshOpts {
  /** Edge length of a voxel in metres, or one length per axis. */
  size: number | [number, number, number]
  /** Voxel coordinates that land on the node origin. */
  origin: [number, number, number]
  /** Treat y < 0 as solid ground: darkens the base and drops hidden faces. */
  ground?: boolean
  /** Occlusion reach in voxels, and how dark it gets. */
  reach?: number
  dark?: number
  /** Largest error allowed when merging faces across an occlusion gradient. */
  tol?: number
  /** Scale of soft patches, and strength of edge wear. Large models use broad patches and little wear. */
  soft?: number
  wear?: number
  /** Brightness at the bottom and top of the grid. */
  grad?: [number, number]
}
export interface Mesh { pos: number[]; nor: number[]; col: number[]; idx: number[] }
export interface Meshes { voxel: Mesh; team: Mesh }
export const emptyMeshes = (): Meshes => ({ voxel: { pos: [], nor: [], col: [], idx: [] }, team: { pos: [], nor: [], col: [], idx: [] } })

const ANY = -1
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

/** Cosine-weighted directions around +Z. */
const RAYS: RGB[] = Array.from({ length: 56 }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / 56), a = i * 2.399963229728653 + 0.3
  return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]
})

/** Air cells reachable from outside, so sealed cavities cost nothing. */
export function openAir(v: Vox): Uint8Array {
  const { nx, ny, nz, data } = v, open = new Uint8Array(data.length), stack: number[] = []
  const visit = (i: number) => { if (!open[i] && !data[i]) { open[i] = 1; stack.push(i) } }
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++)
    if (!x || !y || !z || x === nx - 1 || y === ny - 1 || z === nz - 1) visit(x + nx * (y + ny * z))
  while (stack.length) {
    const i = stack.pop()!, x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / nx / ny)
    if (x > 0) visit(i - 1)
    if (x < nx - 1) visit(i + 1)
    if (y > 0) visit(i - nx)
    if (y < ny - 1) visit(i + nx)
    if (z > 0) visit(i - nx * ny)
    if (z < nz - 1) visit(i + nx * ny)
  }
  return open
}

/** Colour of a voxel after pattern and edge wear. Same key means same colour. */
function tone(v: Vox, x: number, y: number, z: number, soft: number, wear: number): number {
  const m = MATS[v.id(x, y, z) - 1]!
  const t = Math.min(m.tones.length - 1, Math.floor((m.pattern.soft ? m.pattern(x / soft, y / soft, z / soft) : m.pattern(x, y, z)) * m.tones.length))
  let worn = 0
  if (m.edge * wear > 0) {
    const ex = !v.has(x - 1, y, z) || !v.has(x + 1, y, z), ey = !v.has(x, y + 1, z), ez = !v.has(x, y, z - 1) || !v.has(x, y, z + 1)
    if (+ex + +ey + +ez >= 2 && noise(x / 5, y / 5, z / 5, 77) < m.edge * wear) worn = 1
  }
  return m.id * 64 + t * 2 + worn
}

export function mesh(v: Vox, o: MeshOpts, out: Meshes = emptyMeshes()): Meshes {
  const { data, nx, ny, nz, pad } = v
  const size = typeof o.size === 'number' ? [o.size, o.size, o.size] : o.size
  const N = [nx, ny, nz], step = [1, nx, nx * ny]
  const reach = o.reach ?? 11, dark = o.dark ?? 0.3, tol = o.tol ?? 0.05, [g0, g1] = o.grad ?? [0.88, 1.04]
  const open = openAir(v), groundY = o.ground ? pad : -1

  const solid = (x: number, y: number, z: number) =>
    y < groundY || (x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz && data[x + nx * (y + ny * z)]! > 0)

  // Seen from a face corner, half a voxel above the surface.
  const occlusion = (p: number[], ax: number, s: number): number => {
    const u = (ax + 1) % 3, w = (ax + 2) % 3, start = [...p]
    start[ax]! += s * 0.5
    let light = 0
    const q = [0, 0, 0]
    for (const r of RAYS) {
      let l = 1
      for (let t = 0.3; t < reach; t += 0.55 + t * 0.08) {
        q[ax] = start[ax]! + s * r[2] * t; q[u] = start[u]! + r[0] * t; q[w] = start[w]! + r[1] * t
        if (solid(Math.floor(q[0]!), Math.floor(q[1]!), Math.floor(q[2]!))) { l = t / reach; break }
      }
      light += l
    }
    return dark + (1 - dark) * Math.min(1, (light / RAYS.length) * 1.04) ** 1.25
  }

  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3, U = N[u]!, W = N[w]!
    for (let k = 1; k < N[ax]! - 1; k++) {
      // Colour key per cell. ANY marks cells something else covers: a quad may run under them unseen.
      const mask = new Int32Array(U * W)
      let any = false
      for (let j = 0; j < W; j++) for (let i = 0; i < U; i++) {
        const c = k * step[ax]! + i * step[u]! + j * step[w]!
        if (!open[c + s * step[ax]!] || (ax === 1 && s < 0 && k <= groundY)) { mask[i + U * j] = ANY; continue }
        if (!data[c]) continue
        const p = [0, 0, 0]; p[ax] = k; p[u] = i; p[w] = j
        mask[i + U * j] = tone(v, p[0]! - pad, p[1]! - pad, p[2]! - pad, o.soft ?? 1, o.wear ?? 1)
        any = true
      }
      if (!any) continue
      const cache = new Float32Array((U + 1) * (W + 1)).fill(-1)
      const plane = s > 0 ? k + 1 : k
      const ao = (i: number, j: number): number => {
        const c = i + (U + 1) * j
        if (cache[c]! < 0) { const p = [0, 0, 0]; p[ax] = plane; p[u] = i; p[w] = j; cache[c] = occlusion(p, ax, s) }
        return cache[c]!
      }
      // A corner nobody can see: every cell around it is covered.
      const cell = (i: number, j: number) => (i < 0 || j < 0 || i >= U || j >= W ? ANY : mask[i + U * j]!)
      const hidden = (i: number, j: number) => cell(i, j) === ANY && cell(i - 1, j) === ANY && cell(i, j - 1) === ANY && cell(i - 1, j - 1) === ANY
      /** Occlusion at the four corners; hidden ones borrow the average of the rest. */
      const corners = (i: number, j: number, a: number, b: number): number[] => {
        const c = [[i, j], [i + a, j], [i + a, j + b], [i, j + b]].map(([x, y]) => (hidden(x!, y!) ? -1 : ao(x!, y!)))
        const seen = c.filter((x) => x >= 0), avg = seen.length ? seen.reduce((x, y) => x + y) / seen.length : 1
        return c.map((x) => (x < 0 ? avg : x))
      }
      // Split along the diagonal with the smaller occlusion difference.
      const diag = (c: number[]) => Math.abs(c[0]! - c[2]!) <= Math.abs(c[1]! - c[3]!)
      const fits = (i: number, j: number, a: number, b: number): boolean => {
        const c = corners(i, j, a, b), [c00, c10, c11, c01] = c as [number, number, number, number], d = diag(c)
        // Thin strips can hide more error than broad walls.
        const slack = a === 1 || b === 1 ? tol * 2 : tol
        for (let y = 0; y <= b; y++) for (let x = 0; x <= a; x++) {
          if (hidden(i + x, j + y)) continue
          const fx = x / a, fy = y / b
          const e = d
            ? (fx >= fy ? c00 + (c10 - c00) * fx + (c11 - c10) * fy : c00 + (c01 - c00) * fy + (c11 - c01) * fx)
            : (fx + fy <= 1 ? c00 + (c10 - c00) * fx + (c01 - c00) * fy : c11 + (c01 - c11) * (1 - fx) + (c10 - c11) * (1 - fy))
          if (Math.abs(e - ao(i + x, j + y)) > slack) return false
        }
        return true
      }
      // Greedy cover, tried with several scan orders and growth rules; the smallest result wins.
      type Quad = [i: number, j: number, a: number, b: number, key: number]
      const cover = (byRow: boolean, grow: 0 | 1 | 2): Quad[] => {
        const left = mask.slice(), quads: Quad[] = []
        for (let n = 0; n < U * W; n++) {
          const i = byRow ? n % U : Math.floor(n / W), j = byRow ? Math.floor(n / U) : n % W, key = left[i + U * j]!
          if (key <= 0) continue
          const glow = MATS[(key >> 6) - 1]!.glow
          const same = (i0: number, j0: number, a: number, b: number) => {
            for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { const c = left[i0 + x + U * (j0 + y)]!; if (c !== key && c !== ANY) return false }
            return true
          }
          const canU = (a: number, b: number) => i + a < U && same(i + a, j, 1, b) && (glow || fits(i, j, a + 1, b))
          const canW = (a: number, b: number) => j + b < W && same(i, j + b, a, 1) && (glow || fits(i, j, a, b + 1))
          let a = 1, b = 1, a2 = 1, b2 = 1
          if (grow !== 1) { while (canU(a, b)) a++; while (canW(a, b)) b++ }
          if (grow !== 0) { while (canW(a2, b2)) b2++; while (canU(a2, b2)) a2++ }
          if (grow === 1 || a2 * b2 > a * b) { a = a2; b = b2 }
          for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) if (left[i + x + U * (j + y)] !== ANY) left[i + x + U * (j + y)] = 0
          quads.push([i, j, a, b, key])
        }
        return quads
      }
      const tries = ([[true, 0], [true, 1], [true, 2], [false, 0], [false, 1], [false, 2]] as const).map(([r, g]) => cover(r, g))
      for (const [i, j, a, b, key] of tries.reduce((x, y) => (y.length < x.length ? y : x))) {
        const m = MATS[(key >> 6) - 1]!
        let base = m.tones[(key & 63) >> 1]!
        if (key & 1) base = shade(base, 0.2)
        const mx = m.team ? out.team : out.voxel, first = mx.pos.length / 3
        const lights = corners(i, j, a, b)
        ;([[0, 0], [a, 0], [a, b], [0, b]] as const).forEach(([x, y], n) => {
          const p = [0, 0, 0]; p[ax] = plane; p[u] = i + x; p[w] = j + y
          const l = m.glow ? 1 : lights[n]!
          const g = m.glow ? 1 : mix(g0, g1, Math.min(1, Math.max(0, (p[1]! - pad) / v.h)))
          mx.pos.push(...p.map((c, n) => (c - pad - o.origin[n]!) * size[n]!))
          mx.nor.push(...[0, 1, 2].map((n) => (n === ax ? s : 0)))
          // Shadow keeps a little warmth, as if light bounced off the plaster.
          mx.col.push(lin(base[0]) * l ** 0.88 * g, lin(base[1]) * l * g, lin(base[2]) * l ** 1.06 * g)
        })
        const tri = diag(lights) ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3]
        for (let n = 0; n < 6; n += 3) mx.idx.push(...(s > 0 ? [tri[n]!, tri[n + 1]!, tri[n + 2]!] : [tri[n]!, tri[n + 2]!, tri[n + 1]!]).map((q) => q + first))
      }
    }
  }
  return out
}
