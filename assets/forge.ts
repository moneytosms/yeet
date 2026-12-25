// Smooth, bevelled meshes for things seen up close: guns and hands. Everything else is voxels.
// Drawn in centimetres as x (right), y (up) and f (forward); written in metres with forward along -Z.
import { Document, Logger, type Material, type Node } from '@gltf-transform/core'
import { writePacked } from './pack.ts'
import { slim } from './slim.ts'
import { quantize, weld } from '@gltf-transform/functions'
import { ShapeUtils, Vector2 } from 'three'
import { hex, type Mat, type RGB } from './voxel.ts'

/** Metres per centimetre drawn. Slightly larger than life, as the soldiers' hands are. */
export const SCALE = 0.0112

export type V3 = [x: number, y: number, f: number]
/** A point of a side view: forward, up. */
export type P2 = [f: number, y: number]
export interface Skin {
  /** The material's name in the file: 'team' and 'glow…' mean something to the game, 'wood' gets a grain, 'glove' the class's colour. */
  name: string
  rgb: RGB
  rough: number
  metal: number
  /** How much lighter worn edges are. */
  edge: number
}
export function skin(name: string, colour: string | Mat, rough: number, metal = 0, edge = 1.35, dim = 1): Skin {
  const rgb = typeof colour === 'string' ? hex(colour) : ([0, 1, 2].map((k) => colour.tones.reduce((a, t) => a + t[k]!, 0) / colour.tones.length) as RGB)
  return { name, rgb: rgb.map((c) => c * dim) as RGB, rough, metal, edge }
}

/** 3 fills the screen in first person, 2 is the full model in the world, 1 and 0 are for the distance. */
export type Detail = 0 | 1 | 2 | 3

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => add(a, b, -1)
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

const area = (p: P2[]) => p.reduce((s, [f, y], i) => { const [g, z] = p[(i + 1) % p.length]!; return s + f * z - g * y }, 0) / 2

/** Cuts every corner of an outline by up to `c`, in `n` steps: 1 is a chamfer, more a rounding. */
export function soften(p: P2[], c: number, n = 1): P2[] {
  return p.flatMap((b, i) => {
    const a = p[(i + p.length - 1) % p.length]!, d = p[(i + 1) % p.length]!
    const go = (to: P2): P2 => { const l = Math.hypot(to[0] - b[0], to[1] - b[1]), k = Math.min(c, l * 0.45) / l; return [b[0] + (to[0] - b[0]) * k, b[1] + (to[1] - b[1]) * k] }
    const s = go(a), e = go(d)
    return Array.from({ length: n + 1 }, (_, j): P2 => { const t = j / n, u = 1 - t; return [u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]] })
  })
}
/** Leaves out the corners that matter least, down to four, while they are within `most` of the line past them. */
function thin(p: P2[], most: number): P2[] {
  const out = [...p]
  while (out.length > 4) {
    const off = out.map((b, i) => { const a = out[(i + out.length - 1) % out.length]!, c = out[(i + 1) % out.length]!; return Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1) })
    const least = Math.min(...off)
    if (least > most) break
    out.splice(off.indexOf(least), 1)
  }
  return out
}
/** Points along a smooth curve through the given ones. */
function curve(p: V3[], steps: number): V3[] {
  if (steps < 2) return p
  const out: V3[] = []
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      out.push([0, 1, 2].map((k) => 0.5 * (2 * b[k]! + (c[k]! - a[k]!) * t + (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]!) * t * t + (3 * b[k]! - a[k]! - 3 * c[k]! + d[k]!) * t ** 3)) as V3)
    }
  }
  out.push(p[p.length - 1]!)
  return out
}
/** The value `t` steps along a list, on a curve that never overshoots. */
function flow(v: number[], t: number): number {
  const i = Math.max(0, Math.min(v.length - 2, Math.floor(t))), u = t - i, step = (k: number) => v[k + 1]! - v[k]!
  const tan = (k: number) => { if (k <= 0) return step(0); if (k >= v.length - 1) return step(v.length - 2); const a = step(k - 1), b = step(k); return a * b <= 0 ? 0 : (2 * a * b) / (a + b) }
  const m = tan(i), n = tan(i + 1), u2 = u * u, u3 = u2 * u
  return v[i]! * (2 * u3 - 3 * u2 + 1) + m * (u3 - 2 * u2 + u) + v[i + 1]! * (3 * u2 - 2 * u3) + n * (u3 - u2)
}

interface Faces { skin: Skin; pos: number[]; nor: number[]; col: number[] }
interface Piece { at: V3; parent: string; faces: Map<string, Faces> }

/** Corners that turn less than this are drawn round. */
const ROUND = Math.cos(0.75)

export class Forge {
  readonly pieces = new Map<string, Piece>()
  private now!: Piece
  constructor(readonly name: string, readonly d: Detail) { this.part(name, [0, 0, 0], '') }

  /** What follows belongs to this named piece, which turns and slides about `at`. Coordinates stay those of the whole. */
  part(name: string, at: V3 = [0, 0, 0], parent = this.name): this {
    this.now = this.pieces.get(name) ?? { at, parent, faces: new Map() }
    this.pieces.set(name, this.now)
    return this
  }
  /** An empty named point. */
  mark(name: string, at: V3): this { this.pieces.set(name, { at, parent: this.name, faces: new Map() }); return this }
  /** The most sides anything gets at full detail. */
  most = 40
  /** Sides for something round of this radius. */
  sides(r: number): number { return this.d === 3 ? Math.min(this.most, Math.max(10, Math.round(9 + r * 6))) : this.d === 2 ? (r > 5 ? 18 : r > 2 ? 14 : r > 0.8 ? 9 : 6) : this.d === 1 ? (r > 2 ? 9 : 6) : 5 }

  /** A flat face. Give the way it looks; the winding follows. */
  face(p: V3[], n: V3[], s: Skin, light = 1) {
    let to = this.now.faces.get(s.name + s.rgb.join())
    if (!to) this.now.faces.set(s.name + s.rgb.join(), (to = { skin: s, pos: [], nor: [], col: [] }))
    for (let i = 1; i < p.length - 1; i++) {
      const turn = cross(sub(p[i]!, p[0]!), sub(p[i + 1]!, p[0]!))
      if (Math.hypot(...turn) < 1e-7) continue
      // Forward turns round on the way out, and with it the winding.
      const order = dot(turn, add(add(n[0]!, n[i]!), n[i + 1]!)) > 0 ? [0, i + 1, i] : [0, i, i + 1]
      for (const j of order) {
        const q = sub(p[j]!, this.now.at), m = unit(n[j]!)
        to.pos.push(q[0] * SCALE, q[1] * SCALE, -q[2] * SCALE)
        to.nor.push(m[0], m[1], -m[2])
        to.col.push(...s.rgb.map((c) => Math.min(1, c * light)))
      }
    }
  }

  /** Too small to see at this distance. Takes the two longest sides of the thing. */
  private lost(a: number, b: number): boolean { return a * b < [15, 5, 0.6, 0][this.d]! }

  /**
   * A side view cut out of a board `w` thick, its rims rounded off: normals run on from one face to the next, so an edge catches the light.
   * `flat` lays it down instead: the outline is seen from above, x to the side, and the board lies round that height.
   */
  plate(outline: P2[], w: number, s: Skin, o: { x?: number; bevel?: number; flat?: number } = {}): this {
    if (this.d < 3) {
      const span = (k: 0 | 1) => Math.max(...outline.map((q) => q[k])) - Math.min(...outline.map((q) => q[k]))
      const [, b, c] = [w, span(0), span(1)].sort((p, q) => p - q) as [number, number, number]
      if (this.lost(b, c)) return this
      if (this.d < 2) outline = thin(outline, this.d ? 0.5 : 1.4)
    }
    const p = area(outline) < 0 ? [...outline].reverse() : outline, n = p.length, x = o.x ?? 0
    const b = this.d >= 2 || (this.d === 1 && (o.bevel ?? 0) > 2) ? Math.min(o.bevel ?? 0.25, w * 0.4) : 0, rounds = b > 2.4 && this.d >= 2 ? 3 : b > 1.2 && this.d === 3 ? 3 : b > 0.4 && this.d === 3 ? 2 : 1
    const lay = ([a, y, f]: V3): V3 => (o.flat === undefined ? [x + a, y, f] : [x + y, o.flat + a, f]), way = ([a, y, f]: V3): V3 => (o.flat === undefined ? [a, y, f] : [y, a, f])
    const put = (q: V3[], m: V3[], light = 1) => this.face(q.map(lay), m.map(way), s, light)
    const out = p.map((a, i): P2 => { const c = p[(i + 1) % n]!, l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l] })
    const inset = (by: number) => p.map((a, i): P2 => {
      const e = out[(i + n - 1) % n]!, g = out[i]!, k = Math.min(2, 1 / Math.max(0.35, 1 + e[0] * g[0] + e[1] * g[1])) * by
      return [a[0] - (e[0] + g[0]) * k, a[1] - (e[1] + g[1]) * k]
    })
    // Round where the outline curves, sharp where it turns.
    const soft = (i: number, at: number): P2 => { const other = at === i ? out[(i + n - 1) % n]! : out[(i + 1) % n]!, me = out[i]!; return other[0] * me[0] + other[1] * me[1] > ROUND ? [other[0] + me[0], other[1] + me[1]] : me }
    const hw = w / 2, rims = Array.from({ length: b ? rounds + 1 : 1 }, (_, r) => { const a = b ? (r / rounds) * (Math.PI / 2) : 0; return { ring: r ? inset(b * (1 - Math.cos(a))) : p, at: hw - b + (b ? b * Math.sin(a) : 0), a } })
    const inner = rims[rims.length - 1]!.ring, cap = ShapeUtils.triangulateShape(inner.map((q) => new Vector2(q[0], q[1])), [])
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = p[i]!, c = p[j]!, na = unit([0, soft(i, i)[1], soft(i, i)[0]]), nc = unit([0, soft(i, j)[1], soft(i, j)[0]])
      put([[-hw + b, a[1], a[0]], [hw - b, a[1], a[0]], [hw - b, c[1], c[0]], [-hw + b, c[1], c[0]]], [na, na, nc, nc])
      for (let r = 0; r < rims.length - 1; r++) for (const e of [-1, 1]) {
        const u = rims[r]!, v = rims[r + 1]!, N = (m: V3, t: number): V3 => [e * Math.sin(t), m[1] * Math.cos(t), m[2] * Math.cos(t)], P = (q: typeof u, k: number): V3 => [e * q.at, q.ring[k]![1], q.ring[k]![0]]
        put([P(u, i), P(v, i), P(v, j), P(u, j)], [N(na, u.a), N(na, v.a), N(nc, v.a), N(nc, u.a)], rounds > 1 ? 1 + (s.edge - 1) * 0.5 : s.edge)
      }
    }
    for (const e of [-1, 1]) for (const t of cap) put(t.map((i): V3 => [e * hw, inner[i]![1], inner[i]![0]]), t.map((): V3 => [e, 0, 0]))
    return this
  }
  /** A block from f0 to f1 and y0 to y1. */
  box(f0: number, f1: number, y0: number, y1: number, w: number, s: Skin, o: { x?: number; bevel?: number } = {}): this {
    const b = o.bevel ?? 0.2, r: P2[] = [[f0, y0], [f1, y0], [f1, y1], [f0, y1]]
    return this.plate(this.d === 3 && b ? soften(r, b) : r, w, s, { ...o, bevel: b })
  }
  /** Turned on a lathe along the barrel: forward and radius, from one end to the other. */
  turn(profile: P2[], y: number, s: Skin, o: { x?: number; n?: number; phase?: number; /** Stands upright instead: the profile's first number is a height over y, and this is where it stands forward. */ up?: number } = {}): this {
    const wide = Math.max(...profile.map((q) => q[1])), f0 = Math.min(...profile.map((q) => q[0])), f1 = Math.max(...profile.map((q) => q[0]))
    if (this.lost(wide * 2, Math.max(wide * 2, f1 - f0))) return this
    // Far off a barrel is a bar, as thick as it is over most of its length.
    if (this.d < 2 && f1 > f0) {
      const parts = profile.slice(1).map((c, i) => ({ long: Math.abs(c[0] - profile[i]![0]), r: (c[1] + profile[i]![1]) / 2 })), r = parts.reduce((a, q) => a + q.r * q.long, 0) / parts.reduce((a, q) => a + q.long, 0)
      if (!this.d && o.up === undefined) return this.box(f0, f1, y - r * 0.9, y + r * 0.9, r * 1.8, s, { x: o.x ?? 0, bevel: 0 })
      if (o.up === undefined && wide - r < 0.8) profile = [[f0, 0], [f0, r], [f1, r], [f1, 0]]
    }
    const x = o.x ?? 0, n = o.n && this.d >= 2 ? o.n : this.sides(Math.max(...profile.map((q) => q[1]))), step = (Math.PI * 2) / n, faceted = o.n !== undefined && o.n <= 8
    const stand = o.up, at = (i: number, [f, r]: P2): V3 => { const c = Math.cos(i * step + (o.phase ?? 0)) * r, h = Math.sin(i * step + (o.phase ?? 0)) * r; return stand === undefined ? [x + c, y + h, f] : [x + c, y + f, stand + h] }
    const turned = profile.slice(1).map((c, i): P2 => { const a = profile[i]!, l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l] })
    // Which side is out follows from the middle of the longest outer stretch.
    const sign = profile.slice(1).reduce((sum, c, i) => sum + (c[0] - profile[i]![0]) * (c[1] + profile[i]![1]), 0) > 0 ? -1 : 1
    for (let k = 0; k < turned.length; k++) {
      const a = profile[k]!, c = profile[k + 1]!, me = turned[k]!, blend = (q: P2 | undefined): P2 => q && q[0] * me[0] + q[1] * me[1] > ROUND ? [q[0] + me[0], q[1] + me[1]] : me
      const na = blend(turned[k - 1]), nc = blend(turned[k + 1])
      const worn = this.d >= 2 && a[0] !== c[0] && a[1] !== c[1] && Math.hypot(a[0] - c[0], a[1] - c[1]) < 0.5 ? s.edge : 1
      for (let i = 0; i < n; i++) {
        const N = (j: number, q: P2): V3 => { const t = (faceted ? i + 0.5 : j) * step + (o.phase ?? 0); const c = Math.cos(t) * q[1] * sign, h = Math.sin(t) * q[1] * sign, l = q[0] * sign; return unit(stand === undefined ? [c, h, l] : [c, l, h]) }
        this.face([at(i, a), at(i + 1, a), at(i + 1, c), at(i, c)], [N(i, na), N(i + 1, na), N(i + 1, nc), N(i, nc)], s, worn)
      }
    }
    return this
  }
  /** A round bar between two points. */
  rod(a: V3, b: V3, r: number, s: Skin): this { return this.sweep([a, b], [r, r], s, { steps: 1, blunt: true }) }
  /**
   * A soft tube through points, with a radius at each. `wide` stretches it sideways, `up` says which way is not sideways.
   * Ends are rounded unless blunt.
   */
  sweep(points: V3[], radii: number[], s: Skin, o: { steps?: number; wide?: number[]; up?: V3; blunt?: boolean; n?: number } = {}): this {
    const long = points.slice(1).reduce((a, q, i) => a + Math.hypot(...sub(q, points[i]!)), 0), fat = Math.max(...radii.map((r, i) => r * 2 * (o.wide?.[i] ?? 1)))
    if (this.lost(fat, long)) return this
    if (!this.d) { points = [points[0]!, points[points.length - 1]!]; radii = [radii[0]!, radii[radii.length - 1]!]; o = { ...o, wide: o.wide && [o.wide[0]!, o.wide[o.wide.length - 1]!], blunt: true } }
    const steps = this.d === 3 ? o.steps ?? 4 : this.d === 2 ? Math.min(3, o.steps ?? 2) : 1
    const mid = curve(points, steps), n = o.n ?? this.sides(Math.max(...radii))
    const along = (list: number[], i: number) => (list.length < 2 ? list[0]! : flow(list, (i / (mid.length - 1)) * (list.length - 1)))
    const rings: { c: V3; r: number; w: number; t: V3 }[] = mid.map((c, i) => ({ c, r: along(radii, i), w: o.wide ? along(o.wide, i) : 1, t: unit(sub(mid[Math.min(mid.length - 1, i + 1)]!, mid[Math.max(0, i - 1)]!)) }))
    // Rounded ends are domes a little flatter than half a ball.
    const cap = (end: typeof rings[0], dir: number) => { const m = this.d === 3 ? 4 : this.d === 2 ? (end.r > 7 ? 3 : end.r > 3.2 ? 2 : 1) : this.d ? 2 : 1; return Array.from({ length: m }, (_, i) => { const a = ((i + 1) / m) * (Math.PI / 2) * (this.d ? 1 : 0.7); return { ...end, c: add(end.c, end.t, dir * end.r * 0.82 * Math.sin(a)), r: Math.max(end.r * 0.02, end.r * Math.cos(a)) } }) }
    if (!o.blunt) rings.splice(0, rings.length, ...cap(rings[0]!, -1).reverse(), ...rings, ...cap(rings[rings.length - 1]!, 1))
    let up: V3 = o.up ?? (Math.abs(rings[0]!.t[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])
    const last = rings.length - 1
    const placed = rings.map((q, k) => {
      const side = unit(cross(q.t, up))
      up = unit(cross(side, q.t))
      const u = up, a = rings[Math.max(0, k - 1)]!, b = rings[Math.min(last, k + 1)]!, tip = !o.blunt && (k === 0 || k === last)
      // The skin leans back where it narrows, and at the very tip looks straight ahead.
      const go = Math.abs(dot(sub(b.c, a.c), q.t)), slope = tip ? 0 : (a.r - b.r) / (go || 1e-3)
      return Array.from({ length: n + 1 }, (_, i) => {
        const e = (i / n) * Math.PI * 2, c = Math.cos(e), h = Math.sin(e), round = unit(add([side[0] * c / q.w, side[1] * c / q.w, side[2] * c / q.w], u, h))
        return { p: add(add(q.c, side, c * q.r * q.w), u, h * q.r), n: tip && this.d ? (k ? q.t : [-q.t[0], -q.t[1], -q.t[2]] as V3) : unit(add(round, q.t, slope)) }
      })
    })
    for (let k = 0; k < last; k++) for (let i = 0; i < n; i++) {
      const q = [placed[k]![i]!, placed[k]![i + 1]!, placed[k + 1]![i + 1]!, placed[k + 1]![i]!]
      this.face(q.map((e) => e.p), q.map((e) => e.n), s)
    }
    for (const [ring, dir] of [[0, -1], [last, 1]] as const) { if (!o.blunt && this.d) continue; const t = rings[ring]!.t, e: V3 = [t[0] * dir, t[1] * dir, t[2] * dir]; this.face(placed[ring]!.slice(0, n).map((q) => q.p), placed[ring]!.slice(0, n).map(() => e), s) }
    return this
  }
  /** An egg, by its middle and its three half sizes. */
  ball([x, y, f]: V3, rx: number, ry: number, rf: number, s: Skin, sides?: number): this {
    if (this.lost(rx * 2, rf * 2)) return this
    const n = sides ?? Math.min(28, this.sides(Math.max(rx, ry, rf))), m = Math.max(this.d ? 3 : 2, n >> 1)
    const at = (i: number, k: number): { p: V3; n: V3 } => { const a = (i / n) * Math.PI * 2, b = (k / m) * Math.PI, q: V3 = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]; return { p: [x + q[0] * rx, y + q[1] * ry, f + q[2] * rf], n: [q[0] / rx, q[1] / ry, q[2] / rf] } }
    for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) { const q = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)]; this.face(q.map((e) => e.p), q.map((e) => e.n), s) }
    return this
  }
  /** Takes out triangles nobody would miss, moving nothing by more than `most` metres. */
  slim(most: number, keep: Skin[] = []): this {
    for (const p of this.pieces.values()) slim([...p.faces.values()].filter((f) => !keep.includes(f.skin)), most)
    return this
  }
  triangles(): number { return [...this.pieces.values()].reduce((n, p) => n + [...p.faces.values()].reduce((m, f) => m + f.pos.length / 9, 0), 0) }

  async write(path: string): Promise<number> {
    const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(this.name)
    const mats = new Map<string, Material>(), nodes = new Map<string, Node>(), lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    // Only first person looks at metal and gloss, so the rest shares one material per meaning.
    const kind = (s: Skin) => (this.d === 3 || s.name === 'team' || s.name.startsWith('glow') ? s.name : 'plain')
    for (const [name, piece] of this.pieces) {
      const up = this.pieces.get(piece.parent)?.at ?? [0, 0, 0], at = sub(piece.at, up)
      const node = doc.createNode(name).setTranslation([at[0] * SCALE, at[1] * SCALE, -at[2] * SCALE])
      nodes.set(name, node)
      if (piece.parent) nodes.get(piece.parent)!.addChild(node); else scene.addChild(node)
      if (!piece.faces.size) continue
      const mesh = doc.createMesh(name), groups = new Map<string, Faces[]>()
      for (const f of piece.faces.values()) groups.set(kind(f.skin), [...(groups.get(kind(f.skin)) ?? []), f])
      for (const [k, list] of groups) {
        const s = list[0]!.skin, all = (key: 'pos' | 'nor' | 'col') => list.flatMap((f) => f[key]), pos = all('pos')
        if (!mats.has(k)) mats.set(k, doc.createMaterial(k).setRoughnessFactor(s.rough).setMetallicFactor(s.metal))
        mesh.addPrimitive(doc.createPrimitive().setMaterial(mats.get(k)!)
          .setIndices(doc.createAccessor().setArray(Uint16Array.from({ length: pos.length / 3 }, (_, i) => i)).setBuffer(buffer))
          .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(Float32Array.from(pos, (v) => Math.round(v * 16384) / 16384)).setBuffer(buffer))
          .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(all('nor'))).setBuffer(buffer))
          .setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setNormalized(true).setArray(Uint16Array.from(all('col'), (c) => Math.round(lin(c) * 1023) * 64)).setBuffer(buffer)))
      }
      node.setMesh(mesh)
    }
    doc.setLogger(new Logger(Logger.Verbosity.SILENT))
    await doc.transform(weld(), quantize({ pattern: /^NORMAL$/, quantizeNormal: 8 }))
    await writePacked(path, doc)
    return this.triangles()
  }
}
