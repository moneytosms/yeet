// Smooth low-poly toolkit: bevelled boxes, turned and extruded shapes, tubes, and shading baked from what stands near.
// A model is one drawing function, run once per detail level, so near and far versions always line up.
import type { Part } from './glb.ts'
import { mend, most } from './mend.ts'
import { blend } from './solids.ts'
import { emptyMeshes, type Mat, type Meshes } from './voxel.ts'

export type P3 = [number, number, number]
export type Level = 0 | 1 | 2
type Box = { min: P3; max: P3; id: number }
/** `tones` lightens single corners, and asks for soft shade at every distance. */
interface Face { pts: P3[]; nor: P3[]; m: Mat; tone: number; box: number; tones?: number[] }
/** One material, or one per side of a box. Sides: x X y Y z Z, capitals on the positive side. */
export type Skin = Mat | Partial<Record<'x' | 'X' | 'y' | 'Y' | 'z' | 'Z' | 'all', Mat>>

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const mid = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const RAYS: P3[] = Array.from({ length: 28 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 28), a = i * 2.399963 + 0.3; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)] })
/** How far shade reaches from a corner, metres. */
const REACH = 1.7

const FONT: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', '-': '000000111000000', '!': '010010010000010',
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001011001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
}
export const wide = (text: string, px: number) => (text.length * 4 - 1) * px

export class Smooth {
  private faces: Face[] = []
  private solid: Box[] = []
  private turn: { at: P3; m: number[] }[] = []
  private boxes = 0
  /** What this level leaves out, in case the outline needs it. */
  private spare: Face[] = []
  constructor(public level: Level, private o: { ground: boolean; dark: number }) {}

  /** Only drawn up close. */
  near(draw: () => void): this { return this.upto(0, draw) }
  /** Left out of the farthest version. */
  mid(draw: () => void): this { return this.upto(1, draw) }
  private upto(level: Level, draw: () => void): this {
    if (this.level <= level) { draw(); return this }
    // As coarse as it goes: it only comes back where triangles are short.
    const { faces, solid, level: own } = this
    this.faces = this.spare; this.solid = []; this.level = 2
    draw()
    this.faces = faces; this.solid = solid; this.level = own
    return this
  }
  /** Draws in a space moved to (x, y, z), then turned by yaw, pitch and roll in degrees. */
  at(x: number, y: number, z: number, yaw: number, draw: () => void, pitch = 0, roll = 0): this {
    const [a, b, c] = [yaw, pitch, roll].map((d) => (d * Math.PI) / 180) as P3
    const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]
    // Y, then X, then Z.
    this.turn.push({ at: [x, y, z], m: [ca * cc + sa * sb * sc, -ca * sc + sa * sb * cc, sa * cb, cb * sc, cb * cc, -sb, -sa * cc + ca * sb * sc, sa * sc + ca * sb * cc, ca * cb] })
    draw()
    this.turn.pop()
    return this
  }
  private spin(p: P3, move: boolean): P3 {
    for (let n = this.turn.length - 1; n >= 0; n--) {
      const { at, m } = this.turn[n]!, k = move ? 1 : 0
      p = [m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + at[0] * k, m[3]! * p[0] + m[4]! * p[1] + m[5]! * p[2] + at[1] * k, m[6]! * p[0] + m[7]! * p[1] + m[8]! * p[2] + at[2] * k]
    }
    return p
  }
  /** Corners run anticlockwise seen from outside. */
  face(m: Mat, pts: P3[], nor?: P3[], tone = 1, box = -1, tones?: number[]): this {
    const p = pts.map((q) => this.spin(q, true)), flat = unit(cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!)))
    if (Number.isFinite(flat[0])) this.faces.push({ pts: p, nor: nor ? nor.map((n) => unit(this.spin(n, false))) : p.map(() => flat), m, tone, box, tones })
    return this
  }
  /** Seen from both sides, lit from above: cloth and leaves. */
  sheet(m: Mat, pts: P3[], tone = 1): this { this.face(m, pts, undefined, tone); return this.face(m, [...pts].reverse(), undefined, tone * 0.86) }

  /** Same numbers as a solid part: centre, bottom, centre, then sizes. `bevel` cuts every free edge. */
  box(skin: Skin, x: number, y: number, z: number, w: number, h: number, d: number, bevel = 0, o: { skip?: string; tone?: number; ghost?: boolean } = {}): this {
    const id = ++this.boxes, lo: P3 = [x - w / 2, y, z - d / 2], hi: P3 = [x + w / 2, y + h, z + d / 2], tone = o.tone ?? 1
    const all = 'id' in skin ? (skin as Mat) : undefined, pick = (s: string) => all ?? (skin as Record<string, Mat>)[s] ?? (skin as Record<string, Mat>).all!
    if (!o.ghost) {
      const c = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => this.spin([n & 1 ? hi[0] : lo[0], n & 2 ? hi[1] : lo[1], n & 4 ? hi[2] : lo[2]], true))
      // Turned pieces only shade as much as fits inside them.
      const square = this.turn.every((t) => t.m.every((v) => Math.abs(v) < 0.01 || Math.abs(v) > 0.99))
      if (square) this.solid.push({ min: [0, 1, 2].map((k) => Math.min(...c.map((q) => q[k]!))) as P3, max: [0, 1, 2].map((k) => Math.max(...c.map((q) => q[k]!))) as P3, id })
    }
    const b = this.level === 2 ? 0 : Math.min(bevel, w * 0.45, h * 0.45, d * 0.45), skip = (o.skip ?? '') + (this.o.ground && !this.turn.length && y < 0.01 ? 'y' : '')
    const cut = (ax: number, up: number) => (skip.includes('xXyYzZ'[ax * 2 + up]!) ? 0 : b)
    const edge = (ax: number, up: number, bx: number, bu: number) => Math.min(cut(ax, up), cut(bx, bu))
    const make = (f: (k: number) => number): P3 => [f(0), f(1), f(2)]
    for (let ax = 0; ax < 3; ax++) for (const up of [0, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, side = 'xXyYzZ'[ax * 2 + up]!
      if (skip.includes(side)) continue
      const at = (i: number, j: number) => make((k) => k === ax ? (up ? hi : lo)[ax]! : k === u ? (i ? hi[u]! - edge(ax, up, u, 1) : lo[u]! + edge(ax, up, u, 0)) : j ? hi[v]! - edge(ax, up, v, 1) : lo[v]! + edge(ax, up, v, 0))
      const pts = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]
      this.face(pick(side), up ? pts : pts.reverse(), undefined, tone, id)
      // One bevel per pair of sides, coloured like the upper or first of them.
      if (b) for (const w2 of [0, 1]) if (edge(ax, up, u, w2)) {
        const other = 'xXyYzZ'[u * 2 + w2]!, skinOf = ax === 1 ? side : u === 1 ? other : side
        const c = (on: boolean, j: number) => make((k) => k === ax ? (up ? hi[ax]! - (on ? 0 : b) : lo[ax]! + (on ? 0 : b)) : k === u ? (w2 ? hi[u]! - (on ? b : 0) : lo[u]! + (on ? b : 0)) : j ? hi[v]! - (cut(v, 1) ? b : 0) : lo[v]! + (cut(v, 0) ? b : 0))
        const q = [c(true, 0), c(false, 0), c(false, 1), c(true, 1)]
        // An edge shades from one face to the other, so it catches the light like a rounded one.
        const na = make((k) => (k === ax ? up * 2 - 1 : 0)), nu = make((k) => (k === u ? w2 * 2 - 1 : 0)), nor = [na, nu, nu, na]
        this.face(pick(skinOf), up === w2 ? q : q.reverse(), up === w2 ? nor : nor.reverse(), tone * 1.05, id)
      }
    }
    if (b) for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) if (cut(0, i) && cut(1, j) && cut(2, k)) {
      const c = (n: number) => make((a) => { const s = [i, j, k][a]!; return s ? hi[a]! - (a === n ? 0 : b) : lo[a]! + (a === n ? 0 : b) }), t = [c(0), c(1), c(2)], nor: P3[] = [[i * 2 - 1, 0, 0], [0, j * 2 - 1, 0], [0, 0, k * 2 - 1]], even = (i + j + k) % 2
      this.face(pick(j ? 'Y' : 'y'), even ? t : t.reverse(), even ? nor : nor.reverse(), tone * 1.05, id)
    }
    return this
  }

  /** Turned about the Y axis: profile of [radius, height] from bottom to top. Gentle bends shade round, sharp ones stay edges unless `soft`. */
  lathe(m: Mat | ((ring: number, n: number) => Mat), x: number, y: number, z: number, profile: [number, number][], sides = 12, soft = false, phase = 0): this {
    const n = Math.max(4, this.level === 0 ? Math.round(sides * (sides < 7 ? 1 : 1.5)) : this.level === 1 ? Math.round(sides * 0.75) : Math.round(sides * 0.45)), rings = this.level === 2 && soft && profile.length > 4 ? profile.filter((_, i) => i % 2 === 0 || i === profile.length - 1) : profile
    const slope = rings.slice(1).map(([r, h], i) => { const [q, g] = rings[i]!, dr = r - q, dh = h - g, l = Math.hypot(dr, dh) || 1; return [dh / l, -dr / l, l] as const })
    for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < n; s++) {
      const a0 = ((s + phase) / n) * Math.PI * 2, a1 = ((s + 1 + phase) / n) * Math.PI * 2, [r0, h0] = rings[i]!, [r1, h1] = rings[i + 1]!
      const at = (r: number, h: number, a: number): P3 => [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r]
      const nor = (ring: number, a: number): P3 => { const f = slope[i]!, o = slope[ring === 0 ? i - 1 : i + 1] ?? f, g = soft || o[0] * f[0] + o[1] * f[1] > 0.6 ? o : f, x = f[0] * f[2] + g[0] * g[2]; return unit([Math.sin(a) * x, f[1] * f[2] + g[1] * g[2], Math.cos(a) * x]) }
      const mat = typeof m === 'function' ? m(i, s / n) : m
      if (r0 < 1e-4) this.face(mat, [at(0, h0, a0), at(r1, h1, a1), at(r1, h1, a0)], [nor(0, (a0 + a1) / 2), nor(1, a1), nor(1, a0)])
      else if (r1 < 1e-4) this.face(mat, [at(r0, h0, a0), at(r0, h0, a1), at(0, h1, a0)], [nor(0, a0), nor(0, a1), nor(1, (a0 + a1) / 2)])
      else this.face(mat, [at(r0, h0, a0), at(r0, h0, a1), at(r1, h1, a1), at(r1, h1, a0)], [nor(0, a0), nor(0, a1), nor(1, a1), nor(1, a0)])
    }
    return this
  }
  /** Upright cylinder with closed, slightly cut ends. */
  can(m: Mat, x: number, y: number, z: number, r: number, h: number, sides = 12, top = r, cut = Math.min(0.05, r * 0.2)): this {
    const c = this.level ? 0 : Math.min(cut, h * 0.3)
    return this.lathe(m, x, y, z, c ? [[0, 0], [r - c, 0], [r, c], [top, h - c], [top - c, h], [0, h]] : [[0, 0], [r, 0], [top, h], [0, h]], sides)
  }
  ball(m: Mat, x: number, y: number, z: number, r: number, ry = r, sides = 12): this {
    const k = Math.max(4, Math.round(sides / 2))
    return this.lathe(m, x, y, z, Array.from({ length: k + 1 }, (_, i) => { const a = (i / k) * Math.PI; return [Math.sin(a) * r, -Math.cos(a) * ry] as [number, number] }), sides, true)
  }
  /** A flat outline pulled along an axis. Points are (z, y) along x, (x, z) along y, (x, y) along z, and convex. */
  prism(skin: Mat | { side: Mat | Mat[]; end: Mat }, axis: 'x' | 'y' | 'z', from: number, to: number, outline: [number, number][], o: { shade?: boolean } = {}): this {
    const at = ([a, b]: [number, number], t: number): P3 => (axis === 'x' ? [t, b, a] : axis === 'y' ? [a, t, b] : [a, b, t])
    const area = outline.reduce((s, [a, b], i) => { const [c, d] = outline[(i + 1) % outline.length]!; return s + a * d - c * b }, 0)
    // Bring every outline to anticlockwise seen from the far end of the axis.
    const ring = (axis === 'z' ? area > 0 : area < 0) ? outline : [...outline].reverse(), n = ring.length
    const end = 'id' in skin ? skin : skin.end, side = (i: number) => ('id' in skin ? skin : Array.isArray(skin.side) ? skin.side[i % skin.side.length]! : skin.side)
    for (let i = 0; i < n; i++) { const a = ring[i]!, b = ring[(i + 1) % n]!; this.face(side(i), [at(a, from), at(b, from), at(b, to), at(a, to)]) }
    for (let i = 1; i < n - 1; i++) {
      this.face(end, [at(ring[0]!, to), at(ring[i]!, to), at(ring[i + 1]!, to)])
      this.face(end, [at(ring[0]!, from), at(ring[i + 1]!, from), at(ring[i]!, from)])
    }
    if (o.shade) {
      const c = [...outline.map((p) => this.spin(at(p, from), true)), ...outline.map((p) => this.spin(at(p, to), true))]
      this.solid.push({ min: [0, 1, 2].map((k) => Math.min(...c.map((q) => q[k]!))) as P3, max: [0, 1, 2].map((k) => Math.max(...c.map((q) => q[k]!))) as P3, id: 0 })
    }
    return this
  }
  /** A round pipe or rope through some points. */
  tube(m: Mat, pts: P3[], r: number, sides = 6): this {
    const n = this.level === 0 ? sides : this.level === 1 ? 4 : 3
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!, b = pts[i + 1]!, d = unit(sub(b, a)), u = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(d, u)
      const dir = (k: number): P3 => { const q = (k / n) * Math.PI * 2; return [0, 1, 2].map((c) => u[c]! * Math.cos(q) + v[c]! * Math.sin(q)) as P3 }
      const on = (p: P3, k: number): P3 => { const q = dir(k); return [p[0] + q[0] * r, p[1] + q[1] * r, p[2] + q[2] * r] }
      for (let k = 0; k < n; k++) this.face(m, [on(a, k), on(a, k + 1), on(b, k + 1), on(b, k)], [dir(k), dir(k + 1), dir(k + 1), dir(k)])
      if (r > 0.04) for (const [p, s] of [[a, -1], [b, 1]] as const) for (let k = 1; k < n - 1; k++) this.face(m, s > 0 ? [on(p, 0), on(p, k), on(p, k + 1)] : [on(p, 0), on(p, k + 1), on(p, k)])
    }
    return this
  }
  /** Flat letters just off a wall facing +Z at depth z, centred on x. `px` is the size of one stroke. */
  text(m: Mat, str: string, x: number, y: number, z: number, px: number, deep = 0.05): this {
    const left = x - wide(str, px) / 2
    ;[...str].forEach((ch, n) => {
      const g = FONT[ch]
      if (g) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g[j * 3 + i] === '1' && (i === 0 || g[j * 3 + i - 1] !== '1')) {
        let run = 1
        while (i + run < 3 && g[j * 3 + i + run] === '1') run++
        const [bx, by] = [left + (n * 4 + i + run / 2) * px, y + (4 - j) * px]
        this.face(m, [[bx - run * px / 2, by, z + deep], [bx + run * px / 2, by, z + deep], [bx + run * px / 2, by + px, z + deep], [bx - run * px / 2, by + px, z + deep]])
      }
    })
    return this
  }
  /** A closed grid of points, `n` round and `rows` up, shaded as one soft skin. `m` may change with the row. */
  private skin(m: Mat | ((r: number, s: number) => Mat), rows: number, n: number, at: (r: number, s: number) => P3, tone: (r: number, s: number) => number = () => 1): this {
    const p = Array.from({ length: rows }, (_, r) => Array.from({ length: n }, (_, s) => at(r, s))), nor = p.map((row) => row.map((): P3 => [0, 0, 0])), quads: [number, number][][] = []
    for (let r = 0; r < rows - 1; r++) for (let s = 0; s < n; s++) quads.push([[r, s], [r, (s + 1) % n], [r + 1, (s + 1) % n], [r + 1, s]])
    const of = (list: P3[][], [r, s]: [number, number]) => list[r]![s]!
    for (const q of quads) { const [a, b, c, d] = q.map((k) => of(p, k)) as [P3, P3, P3, P3], f = cross(sub(c, a), sub(d, b)); for (const k of q) { const to = of(nor, k); for (const i of [0, 1, 2]) to[i]! += f[i]! } }
    // Rows drawn to a point share one normal.
    for (const r of [0, rows - 1]) if (Math.hypot(...sub(p[r]![0]!, p[r]![n >> 1]!)) < 1e-6) { const sum = nor[r]!.reduce<P3>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]); nor[r] = nor[r]!.map(() => sum) }
    for (const q of quads) {
      const pts = q.map((k) => of(p, k)), ns = q.map((k) => unit(of(nor, k))), mt = typeof m === 'function' ? m(...q[0]!) : m, keep = [0, 1, 2, 3].filter((i) => Math.hypot(...sub(pts[i]!, pts[(i + 3) % 4]!)) > 1e-6)
      if (keep.length > 2) this.face(mt, keep.map((i) => pts[i]!), keep.map((i) => ns[i]!), 1, -1, keep.map((i) => tone(...q[i]!)))
    }
    return this
  }
  /** A rounded, lumpy stone filling w by h by d. */
  stone(m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, seed = 1, rough = 0.09): this {
    const n = [15, 10, 6][this.level]!, rows: [number, number][] = this.level === 2 ? [[1, 0], [1, 0.6], [0.66, 1], [0, 1]] : [[0.97, 0], [1.02, 0.22], [1, 0.5], [0.94, 0.74], [0.78, 0.91], [0.45, 0.99], [0, 1]]
    const at = (r: number, s: number): P3 => {
      const [k, t] = rows[r]!, a = (s / n) * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a), wave = (f: number, o: number) => Math.sin(a * f + o + t * 2.2) * 0.5, j = 1 + rough * (wave(2, seed) + wave(3, seed * 2.3) + wave(5, seed * 3.1) * 0.5)
      // Between a circle and a square, so it fills its box.
      const q = 1 / (Math.abs(sx) ** 3.2 + Math.abs(cz) ** 3.2) ** (1 / 3.2)
      const p: P3 = [sx * q * k * j, t * (1 - (r > 2 && k ? rough * 0.9 * (0.5 + wave(1, seed * 1.7)) : 0)), cz * q * k * j]
      // Broken faces: whatever stands out past a few leaning planes is shaved off.
      for (let c = 0; c < 4; c++) { const b = c * 1.7 + seed * 1.3, up = 0.35 + 0.3 * Math.sin(seed * 2 + c * 2.1), nx = Math.sin(b), nz = Math.cos(b), over = p[0] * nx + p[2] * nz + p[1] * up - (0.98 + up * 0.52 - rough * 0.6); if (over > 0) { const l = 1 + up * up; p[0] -= nx * over / l; p[1] -= up * over / l; p[2] -= nz * over / l } }
      return [x + p[0] * w / 2, y + p[1] * h, z + p[2] * d / 2]
    }
    this.skin(m, rows.length, n, at, (r, s) => 0.88 + (r / rows.length) * 0.16 + 0.05 * Math.sin(s * 1.9 + r * 2.6 + seed))
    this.solid.push({ min: this.spin([x - w * 0.32, y, z - d * 0.32], true), max: this.spin([x + w * 0.32, y + h * 0.6, z + d * 0.32], true), id: 0 })
    return this
  }
  /** A soft clump of leaves: a lumpy ball that shades what grows beside it. */
  puff(m: Mat, x: number, y: number, z: number, r: number, ry = r * 0.86, seed = 1, sides = 12): this {
    const n = Math.max(5, Math.round(sides * [1, 0.7, 0.45][this.level]!)), rows = Math.max(4, Math.round(n * 0.55) + 1)
    this.skin(m, rows, n, (i, s) => {
      const b = (i / (rows - 1)) * Math.PI, a = ((s + (i % 2) * 0.5) / n) * Math.PI * 2, end = i === 0 || i === rows - 1
      const k = end ? 1 : 1 + 0.07 * Math.sin(a * 3 + seed * 2.1 + b * 2) + 0.05 * Math.sin(a * 5 + seed * 4.3 - b * 3)
      return [x + Math.sin(a) * Math.sin(b) * r * k, y - Math.cos(b) * ry * (end ? 1 : k), z + Math.cos(a) * Math.sin(b) * r * k]
    }, (i) => 0.78 + (0.34 * i) / (rows - 1))
    const c = this.spin([x, y, z], true)
    this.solid.push({ min: [c[0] - r * 0.6, c[1] - ry * 0.6, c[2] - r * 0.6], max: [c[0] + r * 0.6, c[1] + ry * 0.6, c[2] + r * 0.6], id: 0 })
    return this
  }
  /** One tier of a fir: a cone that swells, with a scalloped hem hanging down. */
  skirt(m: Mat, x: number, y: number, z: number, r: number, h: number, seed = 1): this {
    const n = [16, 8, 6][this.level]!, rows: [number, number][] = this.level === 2 ? [[0, 0.16], [1, 0], [0, 1]] : [[0, 0.2], [0.8, 0.09], [1, 0.02], [0.72, 0.3], [0.34, 0.64], [0, 1]]
    this.skin(m, rows.length, n, (i, s) => {
      const [k, t] = rows[i]!, a = ((s + seed * 0.37) / n) * Math.PI * 2, hem = i === 1 || i === 2, deep = this.level < 2 && s % 2 ? 1 : 0, j = 1 - (hem ? deep * 0.17 : i === 3 ? deep * 0.05 : 0) + 0.05 * Math.sin(a * 2 + seed * 3)
      return [x + Math.sin(a) * k * r * j, y + t * h + (hem ? deep * 0.07 * h : 0), z + Math.cos(a) * k * r * j]
    }, (i) => (i === 0 ? 0.62 : i === 1 && this.level < 2 ? 0.8 : 0.94 + i * 0.03))
    const c = this.spin([x, y, z], true)
    this.solid.push({ min: [c[0] - r * 0.5, c[1] + h * 0.1, c[2] - r * 0.5], max: [c[0] + r * 0.5, c[1] + h * 0.4, c[2] + r * 0.5], id: 0 })
    return this
  }

  /** Light reaching a point from the half sphere over it, 0 to 1. */
  private open(p: P3, n: P3, near: Box[]): number {
    const u = unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(n, u), o: P3 = [p[0] + n[0] * 0.015, p[1] + n[1] * 0.015, p[2] + n[2] * 0.015]
    let sum = 0
    for (const r of RAYS) {
      const d: P3 = [u[0] * r[0] + v[0] * r[1] + n[0] * r[2], u[1] * r[0] + v[1] * r[1] + n[1] * r[2], u[2] * r[0] + v[2] * r[1] + n[2] * r[2]]
      let t = this.o.ground && d[1] < -1e-3 ? Math.min(REACH, Math.max(0, -o[1] / d[1])) : REACH
      for (const { min, max } of near) {
        let a = 0, b = t
        for (let k = 0; k < 3 && a <= b; k++) {
          const q = d[k]!, c = o[k]!
          if (Math.abs(q) < 1e-9) { if (c < min[k]! || c > max[k]!) a = 9; continue }
          const s = (min[k]! - c) / q, e = (max[k]! - c) / q
          a = Math.max(a, Math.min(s, e)); b = Math.min(b, Math.max(s, e))
        }
        // From inside a piece nothing is learnt: it is pressed against the wall.
        if (a <= b && (a > 0 || b > 0.06)) t = a
      }
      sum += t / REACH
    }
    return sum / RAYS.length
  }

  /** Faces that belong together: one box, or whatever shares corners. */
  private static pieces(faces: Face[]): Face[][] {
    const by = new Map<string, Face[]>(), out = new Set<Face[]>()
    for (const f of faces) {
      const keys = f.box >= 0 ? [`b${f.box}`] : f.pts.map((p) => p.map((v) => Math.round(v * 1000)).join())
      const found = [...new Set(keys.map((k) => by.get(k)).filter((l): l is Face[] => !!l))], list = found[0] ?? []
      for (const l of found.slice(1)) { list.push(...l); out.delete(l); for (const [k, v] of by) if (v === l) by.set(k, list) }
      list.push(f); out.add(list)
      for (const k of keys) by.set(k, list)
    }
    return [...out]
  }
  /** Puts right what leaving things out did to the outline of a distant version. */
  mend(full: Smooth, room: number): this {
    const kept = Smooth.pieces(this.faces), back = mend(kept, Smooth.pieces(this.spare), full.faces, room)
    this.faces = [...kept.flat(), ...back.flat()]
    return this
  }

  done(height: number): Meshes {
    const out = emptyMeshes(), { dark } = this.o
    for (const f of this.faces) {
      const lo = [0, 1, 2].map((k) => Math.min(...f.pts.map((p) => p[k]!))), hi = [0, 1, 2].map((k) => Math.max(...f.pts.map((p) => p[k]!))), n = f.nor[0]!
      const near = this.solid.filter((b) => [0, 1, 2].every((k) => b.min[k]! < hi[k]! + REACH && b.max[k]! > lo[k]! - REACH))
      const ax = [0, 1, 2].findIndex((k) => Math.abs(n[k]!) > 0.999)
      // Pressed flat against another piece: never seen.
      if (ax >= 0 && f.box >= 0 && near.some((b) => b.id !== f.box && [0, 1, 2].every((k) => k === ax ? b.min[k]! < lo[k]! + n[k]! * 0.012 && b.max[k]! > lo[k]! + n[k]! * 0.012 : b.min[k]! <= lo[k]! + 1e-3 && b.max[k]! >= hi[k]! - 1e-3))) continue
      if (f.m.glow) { this.put(out, f, f.pts, f.nor, f.pts.map(() => 1), height); continue }
      // Thin trim does not darken a wall: a wall built of panels would show every joint.
      const wall = ax >= 0 && Math.max(...hi.map((h, k) => h - lo[k]!)) > 1.4
      const block = wall ? near.filter((b) => (n[ax]! > 0 ? b.max[ax]! - hi[ax]! : lo[ax]! - b.min[ax]!) > 0.16) : near
      const shade = (p: P3, nor: P3) => dark + (1 - dark) * Math.min(1, this.open(p, nor, block) * 1.1)
      if (f.tones) {
        const l = f.pts.map((p, i) => shade(p, f.nor[i]!) * f.tones![i]!), k = l.length === 4 && Math.abs(l[0]! - l[2]!) > Math.abs(l[1]! - l[3]!) ? [1, 2, 3, 0] : l.map((_, i) => i)
        this.put(out, f, k.map((i) => f.pts[i]!), k.map((i) => f.nor[i]!), k.map((i) => l[i]!), height)
        continue
      }
      if (f.pts.length !== 4 || this.level) {
        // One even shade from afar, taken a little in from the corners.
        const c = f.pts.reduce<P3>((a, p) => [a[0] + p[0] / f.pts.length, a[1] + p[1] / f.pts.length, a[2] + p[2] / f.pts.length], [0, 0, 0])
        if (this.level) { const l = f.pts.reduce((a, p) => a + shade(mid(p, c, 0.35), n), 0) / f.pts.length; this.put(out, f, f.pts, f.nor, f.pts.map(() => l), height) }
        else this.put(out, f, f.pts, f.nor, f.pts.map((p, i) => shade(mid(p, c, 0.04), f.nor[i]!)), height)
        continue
      }
      const [a, b, c, d] = f.pts as [P3, P3, P3, P3], U = Math.hypot(...sub(b, a)), V = Math.hypot(...sub(d, a)), E = 0.55
      const flat = f.nor.every((q) => Math.hypot(...sub(q, n)) < 1e-6)
      const cuts = (L: number) => (flat && L > 1.5 ? [0, E / L, 1 - E / L, 1] : [0, 1]), us = cuts(U), vs = cuts(V)
      const pos = (s: number, t: number) => mid(mid(a, b, s), mid(d, c, s), t), inset = (s: number) => Math.min(0.995, Math.max(0.005, s))
      const l = vs.map((t) => us.map((s) => shade(pos(inset(s), inset(t)), flat ? n : f.nor[s < 0.5 ? (t < 0.5 ? 0 : 3) : t < 0.5 ? 1 : 2]!)))
      // Straight lines between the corners are enough wherever they come close.
      const at = (s: number, t: number, g: number[][], S: number[], T: number[]) => {
        const i = Math.max(0, S.findIndex((q) => q >= s) - 1), j = Math.max(0, T.findIndex((q) => q >= t) - 1), x = (s - S[i]!) / (S[i + 1]! - S[i]!), y = (t - T[j]!) / (T[j + 1]! - T[j]!)
        return (g[j]![i]! * (1 - x) + g[j]![i + 1]! * x) * (1 - y) + (g[j + 1]![i]! * (1 - x) + g[j + 1]![i + 1]! * x) * y
      }
      let best = { S: us, T: vs }
      for (const [S, T] of [[[0, 1], [0, 1]], [us, [0, 1]], [[0, 1], vs]] as [number[], number[]][]) {
        const g = T.map((t) => S.map((s) => l[vs.indexOf(t)]![us.indexOf(s)]!))
        if (vs.every((t, j) => us.every((s, i) => Math.abs(at(s, t, g, S, T) - l[j]![i]!) < 0.16))) { best = { S, T }; break }
      }
      for (let j = 0; j < best.T.length - 1; j++) for (let i = 0; i < best.S.length - 1; i++) {
        const q = ([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const).map(([x, y]) => [best.S[x]!, best.T[y]!] as const)
        const light = q.map(([s, t]) => l[vs.indexOf(t)]![us.indexOf(s)]!), turn = Math.abs(light[0]! - light[2]!) > Math.abs(light[1]! - light[3]!), k = turn ? [1, 2, 3, 0] : [0, 1, 2, 3]
        this.put(out, f, k.map((x) => pos(...q[x]!)), flat ? k.map(() => n) : k.map((x) => f.nor[x]!), k.map((x) => light[x]!), height)
      }
    }
    return out
  }
  private put(out: Meshes, f: Face, pts: P3[], nor: P3[], light: number[], height: number) {
    const m = f.m.team ? out.team : out.voxel, first = m.pos.length / 3, [r, g, b] = blend([f.m]).tones[0]!
    pts.forEach((p, i) => {
      const l = f.m.glow ? 1 : light[i]! * f.tone * (0.95 + 0.07 * Math.min(1, Math.max(0, p[1] / height)))
      m.pos.push(...p); m.nor.push(...nor[i]!); m.col.push(lin(r) * l ** 0.9, lin(g) * l, lin(b) * l ** 1.05)
    })
    for (let i = 1; i < pts.length - 1; i++) m.idx.push(first, first + i, first + i + 1)
  }
}

export interface Drawn { full: () => Part; far: { lod1: () => Part; lod2: () => Part } }
/** A model and its two distant versions from one drawing. `height` is where the baked light is brightest. */
export function smooth(name: string, height: number, draw: (s: Smooth) => void, o: { ground?: boolean; dark?: number } = {}): Drawn {
  const drawn = (level: Level) => { const s = new Smooth(level, { ground: o.ground ?? true, dark: o.dark ?? 0.46 }); draw(s); return s }
  const count = (m: Meshes) => (m.voxel.idx.length + m.team.idx.length) / 3
  const at = (level: Level) => (): Part => {
    let mesh = drawn(level).done(height)
    // What stood against something that moved may show again, so count afterwards.
    if (level) for (let limit = most(count(mesh), count(drawn(0).done(height)), level), room = limit - count(mesh); room >= 0; room -= 4) { const m = drawn(level).mend(drawn(0), room).done(height); if (count(m) <= limit) { mesh = m; break } }
    return { name, mesh }
  }
  return { full: at(0), far: { lod1: at(1), lod2: at(2) } }
}
