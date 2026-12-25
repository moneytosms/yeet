// Smooth low-poly models: bevelled boxes, cylinders, balls, prisms and rocks with baked shade, and lighter versions made from the same shapes.
import type { Part } from './glb.ts'
import type { Meshes, Mat, RGB } from './voxel.ts'
import { hash, noise } from './voxel.ts'
import { mend, most } from './mend.ts'

export type V3 = [number, number, number]
type M3 = [V3, V3, V3]
/** 0 is close by, 2 the farthest; 3 only draws a shape coarser still, and 4 as coarse as it goes. */
type Level = 0 | 1 | 2 | 3 | 4
/** Flat convex face. `lap` darkens single corners, `tones` gives each corner a tone of its own. */
interface Poly { pts: V3[]; nor: V3[]; m: Mat; tone: number; lap?: number[]; tones?: number[] }
interface Shape { polys(level: Level): Poly[]; inside(p: V3): boolean; lo: V3; hi: V3; box?: { c: V3; h: V3; m: M3 | null }; m: Mat; o: Opt; area: number }
export interface Opt {
  /** Bevel, metres. Slats thinner than a thumb is long get none. */
  r?: number
  /** Turned round its middle, radians about x, then y, then z. */
  turn?: V3
  /** Faces to leave out: x X y Y z Z, capitals on the positive side. */
  skip?: string
  /** Boards on the side faces: running level ('y') or upright ('u'), or on top along x or z. Width in metres. */
  boards?: ['y' | 'u' | 'x' | 'z', number]
  /** Which of the material's tones, 0 to 1. Picked by position when missing. */
  tone?: number
  /** Sides of a cylinder, or how fine a ball or rock is. */
  n?: number
  /** Radius at the far end of a cylinder. */
  r2?: number
  /** First kept when the distant versions are thinned out. */
  keep?: boolean
  /** Highest level it shows at: 0 only close by. */
  upto?: Level
  /** Lowest level it shows at: 1 only from some way off. */
  from?: Level
  /** Seen through gaps between other pieces, so never left out as covered. */
  whole?: boolean
  /** Only for the farthest version. */
  far?: boolean
  /** Casts no baked shade: cloth, leaves, thin wire. */
  thin?: boolean
}

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const apply = (m: M3, v: V3): V3 => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]]
const back = (m: M3, v: V3): V3 => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]]
function turning([x, y, z]: V3): M3 {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)]
  return [[c * e, b * d * e - a * f, a * d * e + b * f], [c * f, b * d * f + a * e, a * d * f - b * e], [-d, b * c, a * c]]
}
const RAYS: V3[] = Array.from({ length: 44 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 44), a = i * 2.399963229728653 + 0.3; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)] })
const REACH = 1.7, DARK = 0.42

/** Corners of a unit icosahedron, split `n` times. Shared, so rocks and balls stay closed. */
const spheres = new Map<number, Ball>()
interface Ball { pts: V3[]; tris: V3[] }
function sphere(n: number): Ball {
  let s = spheres.get(n)
  if (s) return s
  if (!n) {
    const t = (1 + Math.sqrt(5)) / 2
    s = { pts: ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(unit),
      tris: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] }
  } else {
    const from = sphere(n - 1), pts = [...from.pts], mids = new Map<string, number>(), tris: V3[] = []
    const mid = (a: number, b: number) => { const k = a < b ? `${a},${b}` : `${b},${a}`; let i = mids.get(k); if (i === undefined) { i = pts.length; pts.push(unit(mix(pts[a]!, pts[b]!, 0.5))); mids.set(k, i) } return i }
    for (const [a, b, c] of from.tris) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); tris.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]) }
    s = { pts, tris }
  }
  spheres.set(n, s)
  return s
}

export class Smooth {
  readonly shapes: Shape[] = []
  /** Triangles of the full model. */
  private size = 0
  constructor(readonly name: string, readonly ground = true) {}

  private put(m: Mat, o: Opt, local: Omit<Shape, 'm' | 'o' | 'area' | 'lo' | 'hi'> & { lo: V3; hi: V3 }, c: V3): this {
    let { polys, inside, lo, hi } = local, box = local.box
    if (o.turn) {
      const M = turning(o.turn), p0 = polys, i0 = inside, out = (p: V3) => add(apply(M, sub(p, c)), c)
      polys = (l) => p0(l).map((q) => ({ ...q, pts: q.pts.map(out), nor: q.nor.map((n) => apply(M, n)) }))
      inside = (p) => i0(add(back(M, sub(p, c)), c))
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => out([i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]))
      lo = [0, 1, 2].map((k) => Math.min(...corners.map((p) => p[k]!))) as V3; hi = [0, 1, 2].map((k) => Math.max(...corners.map((p) => p[k]!))) as V3
      box = { c, h: [0, 1, 2].map((k) => (local.hi[k]! - local.lo[k]!) / 2) as V3, m: M }
    }
    box ??= { c: mix(lo, hi, 0.5), h: [0, 1, 2].map((k) => (hi[k]! - lo[k]!) / 2) as V3, m: null }
    const d = sub(hi, lo).sort((a, b) => b - a)
    this.shapes.push({ polys, inside, lo, hi, box, m, o, area: d[0]! * d[1]! + d[1]! * d[2]! })
    return this
  }

  /** Middle of the bottom, and size, as solid parts are written. */
  box(m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, o: Opt = {}): this {
    const lo: V3 = [x - w / 2, y, z - d / 2], hi: V3 = [x + w / 2, y + h, z + d / 2], c: V3 = [x, y + h / 2, z], r = Math.min(w, h, d) < 0.095 ? 0 : Math.min(o.r ?? 0.03, w / 2.5, h / 2.5, d / 2.5)
    const pick = o.tone ?? hash(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40), 7)
    const polys = (level: Level): Poly[] => {
      const out: Poly[] = [], b = level ? 0 : r, at = (s: V3, inset: V3): V3 => [0, 1, 2].map((k) => (s[k]! > 0 ? hi[k]! - inset[k]! : lo[k]! + inset[k]!)) as V3
      const left = (ax: number, s: number) => o.skip?.includes(s > 0 ? 'XYZ'[ax]! : 'xyz'[ax]!)
      for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
        if (left(ax, s)) continue
        const u = ((ax + 1) % 3) as 0 | 1 | 2, v = ((ax + 2) % 3) as 0 | 1 | 2, n: V3 = [0, 0, 0]; n[ax] = s
        const inset: V3 = [b, b, b]; inset[ax] = 0
        const corner = (i: number, j: number): V3 => { const q: V3 = [0, 0, 0]; q[ax] = s; q[u] = i; q[v] = j; return at(q, inset) }
        const pts = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
        if (s < 0) pts.reverse()
        const kind = o.boards?.[0], across: 0 | 1 | 2 | null = kind === undefined || level ? null : ax === 1 ? (kind === 'x' ? 2 : kind === 'z' ? 0 : null) : kind === 'y' ? 1 : kind === 'u' ? (ax === 0 ? 2 : 0) : null
        if (across === null) { out.push({ pts, nor: pts.map(() => n), m, tone: pick }); continue }
        const from = lo[across]! + b, to = hi[across]! - b, count = Math.max(1, Math.round((to - from) / o.boards![1]))
        for (let i = 0; i < count; i++) {
          const a0 = from + ((to - from) * i) / count, a1 = from + ((to - from) * (i + 1)) / count, q = pts.map((p) => { const c2 = [...p] as V3; c2[across] = p[across]! <= from + 1e-6 ? a0 : a1; return c2 })
          // The lower edge of a level board lies in the shade of the one above; others have a dark seam.
          out.push({ pts: q, nor: q.map(() => n), m, tone: hash(i, Math.round(x * 8 + z * 8), ax, 11), lap: q.map((p) => (across === 1 ? (p[1] === a1 ? 0.84 : 1.03) : p[across] === a0 ? 0.88 : 1.02)) })
        }
      }
      if (!b) return out
      // Bevels carry the direction of the faces they join, so an edge catches the light like a rounded one.
      for (let ax = 0; ax < 3; ax++) for (const i of [-1, 1]) for (const j of [-1, 1]) {
        const u = (ax + 1) % 3, v = (ax + 2) % 3
        if (left(u, i) || left(v, j)) continue
        const p = (e: number, side: 0 | 1): V3 => { const s: V3 = [0, 0, 0]; s[ax] = e; s[u] = i; s[v] = j; const k: V3 = [b, b, b]; k[side ? v : u] = 0; return at(s, k) }
        const nu: V3 = [0, 0, 0], nv: V3 = [0, 0, 0]; nu[u] = i; nv[v] = j
        const pts = [p(-1, 0), p(1, 0), p(1, 1), p(-1, 1)], nor = [nu, nu, nv, nv]
        if (i * j > 0) { pts.reverse(); nor.reverse() }
        // Make sure it faces out whatever the signs.
        if (dotOut(pts, c) < 0) { pts.reverse(); nor.reverse() }
        out.push({ pts, nor, m, tone: Math.min(0.999, pick + 0.12) })
      }
      for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
        if (left(0, i) || left(1, j) || left(2, k)) continue
        const s: V3 = [i, j, k], pts = [at(s, [0, b, b]), at(s, [b, 0, b]), at(s, [b, b, 0])], nor: V3[] = [[i, 0, 0], [0, j, 0], [0, 0, k]]
        if (dotOut(pts, c) < 0) { pts.reverse(); nor.reverse() }
        out.push({ pts, nor, m, tone: pick })
      }
      return out
    }
    return this.put(m, o, { polys, lo, hi, inside: (p) => p[0] > lo[0] && p[0] < hi[0] && p[1] > lo[1] && p[1] < hi[1] && p[2] > lo[2] && p[2] < hi[2] }, c)
  }
  /** The same from corners: x0 x1 y0 y1 z0 z1. */
  span(m: Mat, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, o: Opt = {}): this { return this.box(m, (x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, o) }

  /** Round bar or cone from the middle of one end, along an axis. Its rims are bevelled. */
  cyl(m: Mat, axis: 'x' | 'y' | 'z', x: number, y: number, z: number, r: number, l: number, o: Opt = {}): this {
    const ax = 'xyz'.indexOf(axis) as 0 | 1 | 2, u = (ax + 1) % 3, v = (ax + 2) % 3, start: V3 = [x, y, z], end = [...start] as V3, r2 = o.r2 ?? r, big = Math.max(r, r2)
    end[ax]! += l
    const lo = [...start] as V3, hi = [...end] as V3
    for (const k of [u, v]) { lo[k]! -= big; hi[k]! += big }
    const pick = o.tone ?? hash(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40), 8)
    const polys = (level: Level): Poly[] => {
      const n = level === 4 ? 3 : level >= 2 ? Math.min(5, o.n ?? 12) : level ? Math.max(Math.min(6, o.n ?? 12), Math.round((o.n ?? 12) * 0.6)) : (o.n ?? 12) > 8 && big > 0.12 ? Math.round((o.n ?? 12) * 1.4) : o.n ?? 12, out: Poly[] = [], b = level ? 0 : Math.min(o.r ?? 0.03, l / 3, Math.min(r, r2 || r) / 3)
      const ring = (t: number, rad: number, i: number): V3 => { const a = ((i + 0.5) / n) * Math.PI * 2, p = [...start] as V3; p[ax]! += t; p[u]! += Math.cos(a) * rad; p[v]! += Math.sin(a) * rad; return p }
      const away = (i: number): V3 => { const a = ((i + 0.5) / n) * Math.PI * 2, p: V3 = [0, 0, 0]; p[ax] = (r - r2) / l; p[u] = Math.cos(a); p[v] = Math.sin(a); return unit(p) }
      const up: V3 = [0, 0, 0], down: V3 = [0, 0, 0]; up[ax] = 1; down[ax] = -1
      const e = (t: number) => r + (r2 - r) * (t / l), top = o.skip?.includes(axis.toUpperCase()), low = o.skip?.includes(axis)
      for (let i = 0; i < n; i++) {
        const j = i + 1, side = (t0: number, a0: number, n0: (i: number) => V3, t1: number, a1: number, n1: (i: number) => V3) => {
          if (a0 < 1e-3 && a1 < 1e-3) return
          const pts = [ring(t0, a0, i), ring(t0, a0, j), ring(t1, a1, j), ring(t1, a1, i)], nor = [n0(i), n0(j), n1(j), n1(i)]
          if (a1 < 1e-3) { pts.pop(); nor.pop() } else if (a0 < 1e-3) { pts.shift(); nor.shift() }
          out.push({ pts, nor, m, tone: pick })
        }
        side(b, e(0), away, l - b, e(l), away)
        if (b) { side(0, e(0) - b, () => down, b, e(0), away); if (r2 > b) side(l - b, e(l), away, l, e(l) - b, () => up) }
      }
      const cap = (t: number, rad: number, nn: V3, flip: boolean) => { const pts = Array.from({ length: n }, (_, i) => ring(t, rad, i)); if (flip) pts.reverse(); out.push({ pts, nor: pts.map(() => nn), m, tone: pick }) }
      if (!low) cap(0, r - b, down, true)
      if (!top && r2 > b) cap(l, r2 - b, up, false)
      return out
    }
    const inside = (p: V3) => { const t = p[ax]! - start[ax]!; return t > 0 && t < l && Math.hypot(p[u]! - start[u]!, p[v]! - start[v]!) < r + (r2 - r) * (t / l) }
    return this.put(m, o, { polys, inside, lo, hi }, mix(start, end, 0.5))
  }
  /** Straight round bar between two points. */
  rod(m: Mat, a: V3, b: V3, r: number, o: Opt = {}): this {
    const d = sub(b, a), l = len(d), c = mix(a, b, 0.5)
    return this.cyl(m, 'y', c[0], c[1] - l / 2, c[2], r, l, { n: 6, r: 0, ...o, turn: aim(d) })
  }
  /** Square beam between two points. */
  beam(m: Mat, a: V3, b: V3, w: number, t = w, o: Opt = {}): this {
    const d = sub(b, a), l = len(d), c = mix(a, b, 0.5)
    return this.box(m, c[0], c[1] - l / 2, c[2], w, l, t, { r: 0.02, ...o, turn: aim(d) })
  }

  /** Smooth ellipsoid. */
  ball(m: Mat, x: number, y: number, z: number, rx: number, ry: number, rz: number, o: Opt = {}): this {
    const c: V3 = [x, y, z], R: V3 = [rx, ry, rz], pick = o.tone ?? 0.5
    const polys = (level: Level): Poly[] => {
      const s = sphere(Math.max(0, (o.n ?? 2) - level))
      return s.tris.map((t) => ({ pts: t.map((i) => add(c, s.pts[i]!.map((v, k) => v * R[k]!) as V3)), nor: t.map((i) => unit(s.pts[i]!.map((v, k) => v / R[k]!) as V3)), m, tone: pick }))
    }
    return this.put(m, o, { polys, inside: (p) => ((p[0] - x) / rx) ** 2 + ((p[1] - y) / ry) ** 2 + ((p[2] - z) / rz) ** 2 < 1, lo: sub(c, R), hi: add(c, R) }, c)
  }

  /** Weathered stone that fills most of a box standing on y. `square` near 1 keeps the corners of the box. Tones run in level bands. */
  rock(m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, o: Opt & { seed?: number; square?: number; rough?: number; band?: number; cap?: Mat } = {}): this {
    const c: V3 = [x, y + h / 2, z], R: V3 = [w / 2, h / 2, d / 2], sq = o.square ?? 0.6, seed = o.seed ?? 1, rough = o.rough ?? 0.14
    const place = (p: V3): V3 => {
      const cube = Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])), k = 1 - sq + sq / cube
      const j = 1 - rough * noise(p[0] * 1.7 + 9, p[1] * 1.7 + 9, p[2] * 1.7 + 9, seed) - rough * 0.5 * noise(p[0] * 4 + 9, p[1] * 4 + 9, p[2] * 4 + 9, seed + 1)
      return [0, 1, 2].map((a) => c[a]! + Math.max(-1, Math.min(1, p[a]! * k * j * (1 + rough * 0.6))) * R[a]!) as V3
    }
    const polys = (level: Level): Poly[] => {
      const s = sphere(level >= 3 ? 0 : Math.max(Math.min(1, o.n ?? 2), (o.n ?? 2) - level)), pts = s.pts.map(place)
      // Worn round: every corner leans on all the faces that meet there, except over a real edge.
      const lean = pts.map((): V3 => [0, 0, 0])
      for (const t of s.tris) { const f = cross(sub(pts[t[1]]!, pts[t[0]]!), sub(pts[t[2]]!, pts[t[0]]!)); for (const i of t) for (const k of [0, 1, 2]) lean[i]![k]! += f[k]! }
      return s.tris.map((t) => {
        const q = t.map((i) => pts[i]!), n = unit(cross(sub(q[1]!, q[0]!), sub(q[2]!, q[0]!)))
        return { pts: q, nor: t.map((i) => { const v = unit(lean[i]!), d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; return d > 0.8 ? v : unit(mix(n, v, 0.45)) }), m: o.cap && n[1] > 0.75 ? o.cap : m, tone: 0.5, tones: q.map((p) => hash(Math.floor((p[1] + noise(p[0] / 2, 0, p[2] / 2, seed) * 0.4) / (o.band ?? 0.5)), 3, 0, seed)) }
      })
    }
    return this.put(m, o, { polys, inside: (p) => { const q = [0, 1, 2].map((k) => Math.abs((p[k]! - c[k]!) / R[k]!)); return Math.max(...q) < 0.92 && Math.hypot(...q) < 1 + sq * 0.55 }, lo: sub(c, R), hi: add(c, R) }, c)
  }

  /** A flat convex outline pushed along an axis. Points are [u, v]: x runs over [z, y], y over [x, z], z over [x, y]. */
  prism(m: Mat, axis: 'x' | 'y' | 'z', from: number, to: number, pts: [number, number][], o: Opt = {}): this {
    const ax = 'xyz'.indexOf(axis) as 0 | 1 | 2, at = (p: [number, number], t: number): V3 => (ax === 0 ? [t, p[1], p[0]] : ax === 1 ? [p[0], t, p[1]] : [p[0], p[1], t])
    const all = pts.flatMap((p) => [at(p, from), at(p, to)]), lo = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k]!))) as V3, hi = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k]!))) as V3, c = mix(lo, hi, 0.5)
    const pick = o.tone ?? hash(Math.round(c[0] * 40), Math.round(c[1] * 40), Math.round(c[2] * 40), 9)
    const face = (q: V3[], tone: number, lap?: number[]): Poly => { let n = unit(cross(sub(q[1]!, q[0]!), sub(q[2]!, q[0]!))); if (n[0] * (q[0]![0] - c[0]) + n[1] * (q[0]![1] - c[1]) + n[2] * (q[0]![2] - c[2]) < 0) { q = [...q].reverse(); lap = lap && [...lap].reverse(); n = [-n[0], -n[1], -n[2]] } return { pts: q, nor: q.map(() => n), m, tone, ...(lap && { lap }) } }
    const polys = (level: Level): Poly[] => {
      const out = [face(pts.map((p) => at(p, from)), pick), face(pts.map((p) => at(p, to)), pick)]
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = o.boards && !level && l > o.boards[1] * 1.6 ? Math.round(l / o.boards[1]) : 1
        for (let k = 0; k < n; k++) { const p = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], e = p(k / n), f = p((k + 1) / n); out.push(face([at(e, from), at(f, from), at(f, to), at(e, to)], n > 1 ? hash(i, k, 5, 12) : pick, n > 1 ? [e[1] < f[1] ? 1.03 : 0.86, e[1] < f[1] ? 0.86 : 1.03, e[1] < f[1] ? 0.86 : 1.03, e[1] < f[1] ? 1.03 : 0.86] : undefined)) }
      })
      return out
    }
    const inside = (p: V3) => {
      if (p[ax]! <= from || p[ax]! >= to) return false
      const [u, v] = ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]]
      let sign = 0
      for (let i = 0; i < pts.length; i++) { const a = pts[i]!, b = pts[(i + 1) % pts.length]!, k = (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]); if (Math.abs(k) < 1e-9) continue; if (sign && Math.sign(k) !== sign) return false; sign = Math.sign(k) }
      return true
    }
    return this.put(m, o, { polys, inside, lo, hi }, c)
  }

  /** Thin sheet seen from both sides: cloth, leaves. Corners in order. */
  sheet(m: Mat, pts: V3[], o: Opt & { nor?: V3[] } = {}): this {
    const n = unit(cross(sub(pts[1]!, pts[0]!), sub(pts[2]!, pts[0]!))), up: V3 = n[1] < 0 ? [-n[0], -n[1], -n[2]] : n, q = n[1] < 0 ? [...pts].reverse() : pts, soft = o.nor ? (n[1] < 0 ? [...o.nor].reverse() : o.nor).map(unit) : q.map(() => up), tone = o.tone ?? hash(Math.round(pts[0]![0] * 30), Math.round(pts[0]![1] * 30), Math.round(pts[0]![2] * 30), 13)
    const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]!))) as V3, hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]!))) as V3
    const polys = (): Poly[] => [{ pts: q, nor: soft, m, tone }, { pts: [...q].reverse(), nor: [...soft].reverse(), m, tone, lap: q.map(() => 0.8) }]
    return this.put(m, { ...o, thin: true }, { polys, inside: () => false, lo, hi }, mix(lo, hi, 0.5))
  }

  // ---------- baking ----------

  private light(p: V3, n: V3, self: Shape | null, near: Shape[]): number {
    const a: V3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = unit(cross(a, n)), v = cross(n, u), o = add(p, n, 0.012)
    let sum = 0
    for (const r of RAYS) {
      const d: V3 = [u[0] * r[0] + v[0] * r[1] + n[0] * r[2], u[1] * r[0] + v[1] * r[1] + n[1] * r[2], u[2] * r[0] + v[2] * r[1] + n[2] * r[2]]
      let l = 1
      if (this.ground && d[1] < 0) l = Math.min(1, Math.max(0.5, -o[1] / d[1] / REACH))
      for (const s of near) {
        if (s === self) continue
        const b = s.box!, q = sub(o, b.c), oo = b.m ? back(b.m, q) : q, dd = b.m ? back(b.m, d) : d
        let t0 = 0, t1 = REACH
        for (let k = 0; k < 3 && t0 <= t1; k++) {
          if (Math.abs(dd[k]!) < 1e-9) { if (Math.abs(oo[k]!) > b.h[k]!) t0 = Infinity; continue }
          const e = (-b.h[k]! - oo[k]!) / dd[k]!, f = (b.h[k]! - oo[k]!) / dd[k]!
          t0 = Math.max(t0, Math.min(e, f)); t1 = Math.min(t1, Math.max(e, f))
        }
        if (t0 <= t1) l = Math.min(l, t0 === 0 ? 0.5 : t0 / REACH)
      }
      sum += l
    }
    return DARK + (1 - DARK) * Math.min(1, (sum / RAYS.length) * 1.06) ** 1.15
  }

  paint(out: Meshes, level: Level, tol: number, limit = Infinity): number {
    let shapes = this.shapes.filter((s) => (s.o.from ?? 0) <= level && (level === 2 ? s.o.upto === undefined || s.o.upto === 2 : !s.o.far && (s.o.upto ?? 2) >= level))
    const top = Math.max(...this.shapes.map((s) => s.hi[1])), low = this.ground ? 0 : Math.min(...this.shapes.map((s) => s.lo[1]))
    const solid = shapes.filter((s) => !s.o.thin), touch = (s: Shape, lo: V3, hi: V3, by: number) => [0, 1, 2].every((k) => s.lo[k]! < hi[k]! + by && s.hi[k]! > lo[k]! - by)
    const hidden = (q: Poly, s: Shape, near: Shape[]) => {
      if (s.o.whole) return false
      if (this.ground && q.pts.every((p) => p[1] < 0.025) && q.nor[0]![1] < -0.5) return true
      const [a, b, c, d = c] = q.pts as [V3, V3, V3, V3], n = unit(add(add(q.nor[0]!, q.nor[1]!), q.nor[2]!)), cells = (l: number) => Math.min(48, Math.max(2, Math.ceil(l / 0.2))), ku = cells(len(sub(b, a))), kv = cells(len(sub(c, b)))
      if (q.pts.length > 4) return q.pts.every((p) => { const e = add(add(p, sub(mix(s.lo, s.hi, 0.5), p), 0.06), n, 0.02); return near.some((o) => o !== s && o.inside(e)) })
      for (let i = 0; i < ku; i++) for (let j = 0; j < kv; j++) {
        const p = add(mix(mix(a, b, (i + 0.5) / ku), mix(d, c, (i + 0.5) / ku), (j + 0.5) / kv), n, 0.012)
        if (this.ground && p[1] < 0) continue
        if (!near.some((o) => o !== s && o.inside(p))) return false
      }
      return true
    }
    let count = 0
    const emit = (q: Poly, light: number[]) => {
      const to = q.m.team ? out.team : out.voxel, first = to.pos.length / 3, tones = q.m.tones, even: RGB = level ? (tones.reduce<number[]>((a, t) => a.map((v, k) => v + t[k]! / tones.length), [0, 0, 0]) as RGB) : tones[Math.min(tones.length - 1, Math.floor(q.tone * tones.length))]!
      const own = q.tones?.map((t) => tones[Math.min(tones.length - 1, Math.floor(t * tones.length))]!)
      q.pts.forEach((p, i) => {
        const c = own?.[i] ?? even, g = q.m.glow ? 1 : light[i]! * (q.lap?.[i] ?? 1) * (0.9 + 0.14 * Math.min(1, Math.max(0, (p[1] - low) / Math.max(3, top - low)))), w = q.m.glow ? [1, 1, 1] : [g ** 0.88, g, g ** 1.06]
        to.pos.push(...p); to.nor.push(...q.nor[i]!); to.col.push(lin(c[0]) * w[0]!, lin(c[1]) * w[1]!, lin(c[2]) * w[2]!)
      })
      for (let i = 1; i + 1 < q.pts.length; i++) to.idx.push(first, first + i, first + i + 1)
      count += q.pts.length - 2
    }
    if (level) {
      // Biggest first, until the count is used up. What was asked to be kept comes before everything.
      const seen = (list: Poly[]) => { const out = [0, 1, 2].flatMap(() => [Infinity, -Infinity]); for (const q of list) for (const p of q.pts) for (let k = 0; k < 3; k++) { out[k * 2] = Math.min(out[k * 2]!, p[k]!); out[k * 2 + 1] = Math.max(out[k * 2 + 1]!, p[k]!) } return out }
      const real = this.shapes.filter((s) => !s.o.far), full = seen(real.flatMap((s) => s.polys(0))), slack = [0, 1, 2].map((k) => Math.max(0.17, (full[k * 2 + 1]! - full[k * 2]!) * 0.07)), first = new Set<Shape>()
      const cost = (l: Poly[]) => l.reduce((a, q) => a + q.pts.length - 2, 0)
      let kept: { s: Shape; list: Poly[] }[] = []
      for (let round = 0; round < 7; round++) {
        const want = [...first, ...shapes.map((s) => ({ s, k: s.area * (s.o.keep || s.o.far ? 1e6 : 1) })).sort((a, b) => b.k - a.k).map(({ s }) => s).filter((s) => !first.has(s))]
        kept = []
        let sum = 0
        for (const s of want) {
          const near = solid.filter((o) => touch(o, s.lo, s.hi, 0.05)), draw = (l: Level) => s.polys(l).filter((q) => !hidden(q, s, near))
          // Too fine to fit: try it coarser. The first shape always stays, so nothing vanishes far away.
          let list = draw(first.has(s) && level === 2 ? 3 : level)
          for (let l = level + 1; l <= 3 && sum + cost(list) > limit; l++) list = draw(l as Level)
          if (sum && sum + cost(list) > limit) continue
          kept.push({ s, list }); sum += cost(list)
        }
        // The outline must stay: whatever reaches furthest on a side that came out short goes first next time.
        const now = seen(kept.flatMap((k) => k.list)), short = [0, 1, 2, 3, 4, 5].filter((i) => Math.abs(now[i]! - full[i]!) > slack[i >> 1]!)
        if (!short.length) break
        for (const i of short) {
          const k = i >> 1, reach = (s: Shape) => seen(s.polys(3))[i]!, there = real.filter((s) => !first.has(s) && Math.abs(reach(s) - full[i]!) < slack[k]!)
          const best = there.sort((a, b) => b.area - a.area)[0]
          if (best) { first.add(best); if (!shapes.includes(best)) shapes = [...shapes, best] }
        }
      }
      const spare = real.filter((s) => !s.o.from && !kept.some((k) => k.s === s)).map((s) => ({ s, list: s.polys(4) })), sum = kept.reduce((a, k) => a + cost(k.list), 0)
      const back = mend(kept.map((k) => k.list), spare.map((k) => k.list), real.filter((s) => !s.o.from).flatMap((s) => s.polys(0)), most(sum, this.size ||= this.paint({ voxel: { pos: [], nor: [], col: [], idx: [] }, team: { pos: [], nor: [], col: [], idx: [] } }, 0, tol), level) - sum)
      kept.push(...spare.filter((k) => back.includes(k.list)))
      for (const { s, list } of kept) {
        const wide = solid.filter((o) => touch(o, s.lo, s.hi, REACH))
        for (const q of list) { const round = q.nor.some((n) => n !== q.nor[0]) && !q.m.glow, mid = q.pts.reduce((a, p) => add(a, p, 1 / q.pts.length), [0, 0, 0] as V3), l = q.m.glow || round ? 1 : this.light(mid, q.nor[0]!, s, wide); emit(q, q.pts.map((p, i) => (round ? this.light(p, q.nor[i]!, s, wide) : l))) }
      }
      return count
    }
    for (const s of shapes) {
      const near = solid.filter((o) => touch(o, s.lo, s.hi, 0.05)), wide = solid.filter((o) => touch(o, s.lo, s.hi, REACH)), seen = new Map<string, number>()
      const at = (p: V3, n: V3) => { const k = [...p, ...n].map((v) => Math.round(v * 500)).join(); let l = seen.get(k); if (l === undefined) seen.set(k, l = s.m.glow ? 1 : this.light(p, n, s, wide)); return l }
      const split = (q: Poly, deep: number) => {
        if (hidden(q, s, near)) return
        const [a, b, c, d] = q.pts as [V3, V3, V3, V3], L = q.pts.map((p, i) => at(p, q.nor[i]!))
        if (q.pts.length === 4 && deep < 7 && !s.m.glow) {
          const n = q.nor[0]!, w = Math.max(len(sub(b, a)), len(sub(c, d))), h = Math.max(len(sub(d, a)), len(sub(c, b))), flat = q.nor.every((m) => m === n)
          const off = (p: V3, want: number) => Math.abs(at(p, n) - want)
          if (flat && Math.max(w, h) > 0.9) {
            const mid = off(mix(mix(a, b, 0.5), mix(d, c, 0.5), 0.5), (L[0]! + L[1]! + L[2]! + L[3]!) / 4)
            const eu = Math.max(mid, off(mix(a, b, 0.5), (L[0]! + L[1]!) / 2), off(mix(d, c, 0.5), (L[2]! + L[3]!) / 2)), ev = Math.max(mid, off(mix(a, d, 0.5), (L[0]! + L[3]!) / 2), off(mix(b, c, 0.5), (L[1]! + L[2]!) / 2))
            // Boards are only split along their length.
            const byU = (eu > tol || (q.lap && w > h && mid > tol)) && w > 0.9, byV = ev > tol && h > 0.9
            const lap = (i: number, j: number) => ((q.lap?.[i] ?? 1) + (q.lap?.[j] ?? 1)) / 2, laps = (v: number[]) => (q.lap ? { lap: v } : {}), one = [0, 1, 2, 3].map((i) => q.lap?.[i] ?? 1)
            if (byU && (w >= h || !byV)) { const e = mix(a, b, 0.5), f = mix(d, c, 0.5); split({ ...q, pts: [a, e, f, d], ...laps([one[0]!, lap(0, 1), lap(2, 3), one[3]!]) }, deep + 1); split({ ...q, pts: [e, b, c, f], ...laps([lap(0, 1), one[1]!, one[2]!, lap(2, 3)]) }, deep + 1); return }
            if (byV) { const e = mix(a, d, 0.5), f = mix(b, c, 0.5); split({ ...q, pts: [a, b, f, e], ...laps([one[0]!, one[1]!, lap(1, 2), lap(0, 3)]) }, deep + 1); split({ ...q, pts: [e, f, c, d], ...laps([lap(0, 3), lap(1, 2), one[2]!, one[3]!]) }, deep + 1); return }
          }
          // Split along the diagonal that differs less.
          if (Math.abs(L[0]! - L[2]!) > Math.abs(L[1]! - L[3]!)) { emit({ ...q, pts: [b, c, d, a], nor: [q.nor[1]!, q.nor[2]!, q.nor[3]!, q.nor[0]!], ...(q.lap && { lap: [q.lap[1]!, q.lap[2]!, q.lap[3]!, q.lap[0]!] }) }, [L[1]!, L[2]!, L[3]!, L[0]!]); return }
        }
        emit(q, L)
      }
      for (const q of s.polys(0)) split(q, 0)
    }
    return count
  }
}
/** Euler turn that lays +Y along a direction. */
const aim = (d: V3): V3 => { const n = unit(d); return [Math.atan2(Math.hypot(n[0], n[2]), n[1]), Math.atan2(n[0], n[2]), 0] }
const dotOut = (pts: V3[], c: V3) => { const n = cross(sub(pts[1]!, pts[0]!), sub(pts[2]!, pts[0]!)), d = sub(pts[0]!, c); return n[0] * d[0] + n[1] * d[1] + n[2] * d[2] }

export interface Made { full: () => Part; lod1: () => Part; lod2: () => Part }
/** A model and its two distant versions from one drawing. `tol` is the shade error allowed on a face: higher is lighter. */
export function smooth(name: string, draw: (s: Smooth) => void, { ground = true, tol = 0.09 }: { ground?: boolean; tol?: number } = {}): Made {
  let s: Smooth | undefined, total = 0
  const get = () => { if (!s) draw(s = new Smooth(name, ground)); return s }
  const part = (paint: (out: Meshes) => void): Part => ({ name, solids: { unit: 1, origin: [0, 0, 0], blocks: [], paint } })
  const size = () => { if (!total) { const out: Meshes = { voxel: { pos: [], nor: [], col: [], idx: [] }, team: { pos: [], nor: [], col: [], idx: [] } }; total = get().paint(out, 0, tol) } return total }
  return {
    full: () => part((out) => { total = get().paint(out, 0, tol) }),
    lod1: () => part((out) => { get().paint(out, 1, tol, Math.max(100, size() * 0.22)) }),
    lod2: () => part((out) => { get().paint(out, 2, tol, Math.max(84, size() * 0.053)) }),
  }
}
