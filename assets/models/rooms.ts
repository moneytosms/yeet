// Draws a floor plan (src/shared/props/plan.ts) as a smooth building: walls with real frames, floors, stairs and furniture.
import type { Part as Solid } from '../../src/shared/props/def.ts'
import { FURNITURE, pieces, THICK, topOf, type FurnitureId, type Plan, type Wall } from '../../src/shared/props/plan.ts'
import { smooth, type Drawn, type Skin, type Smooth } from '../bevel.ts'
import { flat, hash, mat, type Mat } from '../voxel.ts'

const one = (c: string) => mat(c, { pattern: flat, steps: [0] })
/** What furniture is made of, the same everywhere. */
const f = {
  wood: one('#a9764f'), woodPale: one('#c69a6b'), woodDark: one('#6f4b35'), cream: one('#efe3c9'), white: one('#f3eadb'), steel: one('#8b938d'), dark: one('#2f3a36'), teal: one('#4f8f88'), coral: one('#cf7658'), red: one('#b9503a'),
  mint: one('#93c0a8'), sage: one('#7f9a72'), glass: one('#4a7370'), leaf: one('#5f8551'), brown: one('#8a6146'), rubber: one('#33322f'), sheet: one('#e9dcc4'), card: one('#c9a477'),
}
export const glow = { warm: mat('#f4cf96', { pattern: flat, steps: [0], glow: true }), red: mat('#e2583c', { pattern: flat, steps: [0], glow: true }), mint: mat('#a4f0cf', { pattern: flat, steps: [0], glow: true }), amber: mat('#ff9a5c', { pattern: flat, steps: [0], glow: true }) }

/** Furniture stands in its solid parts; drawn from the ground centre, front to +Z. */
const DRAW: Record<FurnitureId, (s: Smooth, cloth: Mat) => void> = {
  sofa(s, cloth) {
    s.box(cloth, 0, 0.1, 0.1, 2.2, 0.32, 0.9, 0.05).box(cloth, 0, 0.1, -0.35, 2.2, 0.95, 0.3, 0.08)
    s.near(() => { for (const x of [-0.45, 0.45]) s.box(cloth, x, 0.42, 0.16, 0.88, 0.15, 0.76, 0.06, { tone: 1.08 }) }).mid(() => { for (const x of [-1, 1]) s.box(cloth, x, 0.1, 0.1, 0.22, 0.55, 0.9, 0.06, { tone: 0.94 }); s.box(f.woodDark, 0, 0, 0, 2, 0.1, 0.8) })
    s.near(() => s.box(f.cream, -0.7, 0.55, -0.1, 0.42, 0.36, 0.16, 0.06))
  },
  table(s) {
    s.box(f.woodPale, 0, 0.75, 0, 1.8, 0.1, 1.1, 0.03).box(f.wood, 0, 0, 0, 1.56, 0.75, 0.86, 0.02)
    s.near(() => { s.can(f.coral, 0.4, 0.85, 0.1, 0.06, 0.13, 8).can(f.white, -0.3, 0.85, -0.2, 0.16, 0.03, 10); for (const x of [-0.4, 0.4]) s.box(f.woodPale, x, 0.12, 0.43, 0.68, 0.52, 0.04, 0.015) })
  },
  counter(s, cloth) {
    s.box(cloth, 0, 0.08, 0, 2.9, 0.97, 0.6, 0.02).box(f.woodPale, 0, 1.05, 0, 3, 0.1, 0.7, 0.03)
    s.near(() => { s.box(f.dark, 0, 0, 0, 2.8, 0.08, 0.5); for (let n = -2; n <= 2; n++) s.box(cloth, n * 0.57, 0.18, 0.31, 0.48, 0.76, 0.03, 0.012, { tone: 1.08 }); s.box(f.steel, -0.9, 1.15, 0, 0.5, 0.15, 0.4, 0.04) })
  },
  shelf(s) {
    s.box(f.woodDark, 0, 0, -0.27, 2.4, 2.2, 0.06, 0.01)
    for (const x of [-1.17, 1.17]) s.box(f.wood, x, 0, 0, 0.07, 2.2, 0.6, 0.015)
    for (const y of [0.05, 0.72, 1.4, 2.12]) s.box(f.woodPale, 0, y, 0, 2.3, 0.07, 0.58, 0.012)
    s.box(f.wood, 0, 0.1, 0.02, 0.05, 2, 0.5)
    const tones = [f.coral, f.cream, f.teal, f.sage, f.red, f.card]
    s.near(() => { for (const [r, y] of [0.12, 0.79, 1.47].entries()) for (let n = 0; n < 7; n++) { const h = 0.3 + hash(n, r, 4) * 0.25; if (n !== 3) s.box(tones[Math.floor(hash(n, r, 7) * 6)]!, -0.96 + n * 0.32, y, 0.02, 0.24, h, 0.4, 0.03) } })
  },
  couch: (s, cloth) => DRAW.sofa(s, cloth),
  bunk: (s, cloth) => DRAW.bed(s, cloth),
  bed(s, cloth) {
    s.box(f.wood, 0, 0.08, 0.1, 1.7, 0.22, 2.2, 0.03).box(f.wood, 0, 0, -1.1, 1.7, 1.15, 0.2, 0.05).box(f.white, 0, 0.3, 0.1, 1.6, 0.24, 2.1, 0.08).box(cloth, 0, 0.36, 0.45, 1.68, 0.24, 1.5, 0.07)
    s.mid(() => { for (const x of [-0.4, 0.4]) s.box(f.white, x, 0.5, -0.72, 0.62, 0.16, 0.42, 0.07) })
  },
  fridge(s, cloth) {
    s.box(cloth, 0, 0.04, -0.03, 0.95, 1.96, 0.7, 0.05)
    s.near(() => s.box(cloth, 0, 0.1, 0.34, 0.91, 1.15, 0.08, 0.03, { tone: 1.07 }).box(cloth, 0, 1.3, 0.34, 0.91, 0.66, 0.08, 0.03, { tone: 1.07 }).box(f.steel, 0.36, 0.75, 0.4, 0.05, 0.42, 0.04, 0.015).box(f.steel, 0.36, 1.36, 0.4, 0.05, 0.3, 0.04, 0.015).box(f.coral, -0.2, 1.55, 0.385, 0.18, 0.14, 0.01))
  },
  washers(s) {
    for (const x of [-1, 0, 1]) {
      s.box(f.white, x, 0.04, 0, 0.98, 1.11, 0.86, 0.04)
      s.near(() => s.at(x, 0.5, 0.43, 0, () => s.lathe((i) => (i > 1 ? f.glass : f.steel), 0, 0, 0, [[0.36, 0], [0.36, 0.03], [0.27, 0.05], [0, 0.04]], 14), 90).box(f.mint, x, 0.95, 0.43, 0.9, 0.13, 0.03).box(glow.amber, x + 0.3, 0.98, 0.45, 0.08, 0.06, 0.01))
    }
    s.mid(() => s.box(f.dark, 0, 0, 0, 2.8, 0.05, 0.7))
  },
  desk(s, cloth) {
    s.box(f.wood, -0.3, 0, 0.12, 0.9, 0.42, 0.62, 0.03)
    s.box(f.woodPale, 0, 0.7, 0, 2, 0.08, 0.9, 0.02).box(cloth, 0, 0, -0.5, 2, 1.4, 0.12, 0.03).box(f.cream, -0.92, 0, 0, 0.1, 0.7, 0.8).box(f.cream, 0.72, 0, 0, 0.5, 0.7, 0.8, 0.02)
    s.mid(() => { s.box(f.dark, -0.2, 0.86, -0.22, 0.72, 0.44, 0.05, 0.015).box(glow.mint, -0.2, 0.9, -0.19, 0.64, 0.36, 0.01).box(f.dark, -0.2, 0.78, -0.22, 0.12, 0.1, 0.12) })
    s.near(() => { s.box(f.cream, -0.2, 0.78, 0.18, 0.6, 0.03, 0.2, 0.01).can(f.coral, 0.6, 0.78, 0.1, 0.05, 0.11, 8); for (const y of [0.08, 0.38]) s.box(f.white, 0.72, y, 0.41, 0.42, 0.26, 0.03, 0.01) })
  },
  arcade(s, cloth) {
    s.prism({ side: f.dark, end: cloth }, 'x', -0.45, 0.45, [[-0.47, 0], [0.4, 0], [0.4, 0.85], [0.47, 0.95], [0.12, 1.12], [-0.02, 1.62], [0.3, 1.72], [0.3, 2], [-0.47, 2]], { shade: true })
    s.face(glow.mint, [[-0.36, 1.14, 0.13], [0.36, 1.14, 0.13], [0.36, 1.6, -0.0], [-0.36, 1.6, -0.0]]).box(glow.red, 0, 1.76, 0.31, 0.8, 0.18, 0.02)
    s.near(() => { for (const x of [-0.2, 0, 0.2]) s.ball(f.coral, x + 0.08, 1.05, 0.32, 0.035, 0.03, 6); s.ball(f.red, -0.26, 1.18, 0.3, 0.05, 0.05, 8) })
  },
  lockers(s, cloth) {
    s.box(cloth, 0, 0.06, -0.03, 2.2, 2.04, 0.5, 0.03).box(f.dark, 0, 0, 0, 2.1, 0.06, 0.44)
    s.near(() => { for (let n = 0; n < 4; n++) { const x = -0.81 + n * 0.54; s.box(cloth, x, 0.12, 0.23, 0.5, 1.9, 0.05, 0.02, { tone: 1.07 }); for (const y of [1.6, 1.68, 1.76]) s.box(f.dark, x, y, 0.258, 0.28, 0.03, 0.01); s.box(f.steel, x + 0.17, 1, 0.27, 0.04, 0.14, 0.04) } })
  },
  booth(s, cloth) {
    for (const z of [-0.85, 0.85]) s.box(cloth, 0, 0, z, 2.2, 1.15, 0.35, 0.07)
    s.box(f.cream, 0, 0.75, 0, 1.6, 0.1, 0.7, 0.03).box(f.steel, 0, 0, 0, 1.2, 0.75, 0.3, 0.04)
    s.near(() => { s.can(f.red, 0.55, 0.85, 0.12, 0.05, 0.2, 8).can(f.white, -0.2, 0.85, 0.05, 0.17, 0.04, 10); for (const z of [-0.85, 0.85]) s.box(f.cream, 0, 1.0, z, 2.22, 0.05, 0.37, 0.01) })
  },
  pallet(s) {
    s.box(f.woodPale, 0, 0, 0, 1.6, 0.14, 1.2, 0.02).box(f.card, -0.4, 0.14, 0, 0.78, 0.72, 1.1, 0.03).box(f.card, 0.42, 0.14, 0, 0.74, 0.62, 1.1, 0.03, { tone: 0.93 }).box(f.card, 0.05, 0.84, 0, 1.3, 0.6, 1, 0.03, { tone: 1.05 })
    s.near(() => { for (const [x, y, w] of [[-0.4, 0.5, 0.79], [0.42, 0.42, 0.75], [0.05, 1.12, 1.31]] as const) s.box(f.coral, x, y, 0, w, 0.07, 1.12).box(f.white, x + 0.1, y - 0.24, 0.56 - (y > 1 ? 0.05 : 0), 0.24, 0.16, 0.01) })
  },
  car(s, cloth) {
    s.box(cloth, 0, 0.32, 0, 1.9, 0.6, 4.2, 0.12)
    s.prism({ side: f.glass, end: f.glass }, 'x', -0.8, 0.8, [[-1.25, 0.9], [0.85, 0.9], [0.45, 1.5], [-0.95, 1.5]], { shade: true }).box(cloth, 0, 1.47, -0.25, 1.62, 0.07, 1.45, 0.03)
    for (const x of [-0.82, 0.82]) for (const z of [-1.35, 1.35]) s.at(x, 0.34, z, 0, () => s.can(f.rubber, 0, -0.11, 0, 0.34, 0.22, 14).near(() => s.can(f.steel, 0, x > 0 ? -0.12 : 0.08, 0, 0.19, 0.05, 10)), 0, 90)
    s.near(() => { for (const x of [-0.65, 0.65]) s.box(f.white, x, 0.62, 2.09, 0.35, 0.16, 0.04, 0.015).box(f.red, x, 0.62, -2.09, 0.35, 0.14, 0.04, 0.015); s.box(f.steel, 0, 0.36, 2.09, 1.7, 0.14, 0.06, 0.02).box(f.steel, 0, 0.36, -2.09, 1.7, 0.14, 0.06, 0.02) })
  },
  bar(s, cloth) {
    s.box(cloth, 0, 0.08, 0, 4.8, 0.97, 0.64, 0.03).box(f.woodDark, 0, 1.03, 0, 5, 0.12, 0.8, 0.04).box(f.dark, 0, 0, 0, 4.7, 0.08, 0.5)
    s.near(() => { for (let n = -4; n <= 4; n++) s.box(f.woodPale, n * 0.52, 0.16, 0.33, 0.05, 0.8, 0.04); for (let n = 0; n < 6; n++) s.can([f.teal, f.coral, f.sage][n % 3]!, -1.9 + n * 0.62 + hash(n) * 0.2, 1.15, -0.1, 0.05, 0.22 + hash(n, 2) * 0.08, 7, 0.035); s.box(glow.red, 0, 0.98, 0.34, 4.6, 0.03, 0.02) })
  },
  stage(s) {
    s.box(f.woodDark, 0, 0, 0, 7, 0.42, 4, 0.03).box(f.woodPale, 0, 0.4, 0, 7, 0.1, 4, 0.03)
    s.mid(() => { for (let n = -3; n <= 3; n++) s.box(n % 2 ? glow.warm : glow.red, n * 0.95, 0.18, 2.01, 0.5, 0.1, 0.02) })
    s.near(() => { for (let n = 1; n < 10; n++) s.box(f.wood, -3.5 + n * 0.7, 0.5, 0, 0.02, 0.004, 3.9) })
  },
}
const CLOTH: Partial<Record<FurnitureId, Mat>> = { sofa: one('#6f9aa0'), couch: one('#c27b66'), bed: one('#7f9a72'), bunk: one('#c98a72'), counter: f.teal, fridge: one('#93c0a8'), desk: one('#a9b8a4'), arcade: one('#b9503a'), lockers: one('#6b8f8a'), booth: one('#b9503a'), car: one('#93c0a8'), bar: one('#8a4f40') }
export const FURNITURE_MODELS = Object.fromEntries((Object.keys(FURNITURE) as FurnitureId[]).map((kind) => [`room_${kind}`, smooth(`room_${kind}`, Math.max(...FURNITURE[kind].map((p) => p[1] + p[4])), (s) => {
  const cloth = CLOTH[kind] ?? f.wood
  if (s.level === 2) for (const p of FURNITURE[kind] as Solid[]) s.box(kind === 'shelf' || kind === 'table' ? f.wood : kind === 'washers' ? f.white : kind === 'pallet' ? f.card : cloth, ...p, 0, { skip: 'y' })
  else DRAW[kind](s, cloth)
})])) as Record<string, Drawn>

export interface Coat {
  /** Outside plaster and the band along its foot. */
  wall: Mat; foot: Mat
  /** Inside paint, and the darker lower part. */
  inner: Mat; dado: Mat
  /** Frames, cornices and corner posts. */
  trim: Mat; frame: Mat
  /** Floor in two tones, and the ceiling. */
  floor: [Mat, Mat]; ceiling: Mat
  step: Mat; post: Mat; rail: Mat
  /** Glass of closed windows. */
  glass: Mat[]
  shutter?: Mat
  /** Awnings over the doors. */
  awning?: [Mat, Mat]
  /** No posts at the corners. */
  bare?: boolean
}

/** Draws in the space of a wall: x along it, z out of its outer face, y up. */
function on(s: Smooth, w: Wall, side: 1 | -1, draw: (x: (u: number) => number) => void): void {
  const half = (w.t ?? THICK) / 2, y = w.y ?? 0
  // Along x, seen from +Z: u is x. Seen from the other sides, u is mirrored to keep left and right.
  if (w.z !== undefined) s.at(0, y, w.z + side * half, side > 0 ? 0 : 180, () => draw((u) => u * side))
  else s.at(w.x! + side * half, y, 0, side > 0 ? 90 : -90, () => draw((u) => -u * side))
}

export function wall(s: Smooth, w: Wall, c: Coat, awnings = false): void {
  const t = w.t ?? THICK, out = w.out, lo = w.z !== undefined ? 'z' : 'x', hi = lo.toUpperCase()
  const skin: Skin = { all: c.trim, [lo]: out === -1 ? c.wall : c.inner, [hi]: out === 1 ? c.wall : c.inner }
  for (const p of pieces(w)) s.box(skin, ...p)
  const gaps = w.gaps ?? []
  // Frames stand proud on both sides and line the opening.
  s.mid(() => {
    for (const g of gaps) {
      const top = topOf(g), low = g.sill ?? 0, D = t + (out ? 0.12 : 0.08), y = w.y ?? 0
      const put = (m: Mat, u: number, v: number, wide: number, tall: number, deep = D, b = 0) => w.z !== undefined ? s.box(m, u, y + v, w.z, wide, tall, deep, b) : s.box(m, w.x!, y + v, u, deep, tall, wide, b)
      for (const e of [-1, 1]) put(c.frame, g.at + e * (g.w / 2), low, 0.14, top - low)
      put(c.frame, g.at, top - 0.03, g.w + 0.3, 0.17, D + 0.06, 0.03)
      if (g.sill !== undefined) put(c.frame, g.at, low - 0.06, g.w + 0.34, 0.12, D + 0.16, 0.035)
      if (g.w > 4 && g.look !== 'roller') s.near(() => { for (const e of [-1, 1]) put(c.frame, g.at + e * g.w / 6, top - 0.34, 0.07, 0.32, 0.08); put(c.frame, g.at, top - 0.36, g.w, 0.06, 0.08) })
      if (g.look === 'roller') { put(c.glass[0]!, g.at, top - 0.3, g.w, 0.3, 0.1); s.near(() => { for (let n = 0; n < 3; n++) put(c.trim, g.at, top - 0.27 + n * 0.1, g.w, 0.03, 0.14) }) }
    }
  })
  if (out) {
    on(s, w, out, (X) => {
      const foot = 0.75, doors = gaps.filter((g) => (g.sill ?? 0) < foot).sort((a, b) => a.at - b.at)
      let from = w.from
      const band = (a: number, b: number) => { if (b - a > 0.3) s.box(c.foot, X((a + b) / 2), 0, 0.02, b - a, foot, 0.09, 0.035, { skip: 'zyxX' }) }
      for (const g of doors) { band(from, g.at - g.w / 2 - 0.07); from = g.at + g.w / 2 + 0.07 }
      band(from, w.to)
      for (const g of gaps) {
        // Shutters folded back against the wall, or a small awning.
        const room = (e: number) => { const edge = g.at + e * (g.w / 2 + 0.75); return edge > w.from + 0.2 && edge < w.to - 0.2 && !gaps.some((o) => o !== g && Math.abs(edge - o.at) < o.w / 2 + 0.05) }
        if (c.shutter && g.sill !== undefined && g.w < 2.6) for (const e of [-1, 1]) if (room(e)) s.mid(() => {
          const x = X(g.at + e * (g.w / 2 + 0.42)), y = g.sill! + 0.02, h = topOf(g) - g.sill! - 0.04
          s.box(c.shutter!, x, y, 0.05, 0.62, h, 0.07, 0.02, { skip: 'z' })
          s.near(() => { for (let n = 0; n < 7; n++) { const q = (h - 0.2) / 7, v = y + 0.1 + n * q; s.face(c.shutter!, [[x - 0.24, v, 0.12], [x + 0.24, v, 0.12], [x + 0.24, v + q - 0.04, 0.09], [x - 0.24, v + q - 0.04, 0.09]], undefined, 1.14) } })
        })
        if (awnings && c.awning && g.sill === undefined && g.look !== 'roller') s.mid(() => {
          const top = topOf(g) + 0.16, n = Math.round(g.w / 0.45) | 1, W = g.w + 0.7, q = W / n
          for (let i = 0; i < n; i++) { const a = X(g.at) - W / 2 + i * q, m = c.awning![i % 2]!; s.sheet(m, [[a, top, 0.95], [a + q, top, 0.95], [a + q, top + 0.42, 0.03], [a, top + 0.42, 0.03]]).sheet(m, [[a, top - 0.18, 0.95], [a + q, top - 0.18, 0.95], [a + q, top, 0.95], [a, top, 0.95]]) }
        })
      }
      for (const [n, b] of (w.blind ?? []).entries()) blind(s, X(b.at), b.y, b.w, b.h, c, n + Math.round(w.from * 3))
    })
    // Skirting and a dado line inside.
    on(s, w, -out as 1 | -1, (X) => s.near(() => {
      const skirt = (x: number, l: number) => s.box(c.dado, x, 0, 0.015, l, 0.32, 0.03, 0, { skip: 'zxXy' })
      let from = w.from + 0.2
      for (const g of [...gaps].sort((a, b) => a.at - b.at)) if (g.sill === undefined) { if (g.at - g.w / 2 - from > 0.4) skirt(X((from + g.at - g.w / 2 - 0.08) / 2), g.at - g.w / 2 - 0.08 - from); from = g.at + g.w / 2 + 0.08 }
      if (w.to - 0.2 - from > 0.4) skirt(X((from + w.to - 0.2) / 2), w.to - 0.2 - from)
    }))
  }
}
/** A closed window with its blinds down, lit from inside or not. */
export function blind(s: Smooth, x: number, y: number, w: number, h: number, c: Pick<Coat, 'frame' | 'glass'>, seed: number): void {
  const lit = c.glass[Math.floor(hash(seed, Math.round(x * 10), Math.round(y * 10)) * c.glass.length)]!
  s.face(lit, [[x - w / 2, y, 0.02], [x + w / 2, y, 0.02], [x + w / 2, y + h, 0.02], [x - w / 2, y + h, 0.02]])
  s.mid(() => {
    for (const e of [-1, 1]) s.box(c.frame, x + e * w / 2, y, 0.03, 0.1, h, 0.09, 0, { skip: 'zyY' })
    s.box(c.frame, x, y - 0.08, 0.06, w + 0.3, 0.1, 0.16, 0, { skip: 'z' }).box(c.frame, x, y + h - 0.02, 0.04, w + 0.2, 0.12, 0.12, 0, { skip: 'z' })
  })
  s.near(() => { for (let n = 0; n < 6; n++) { const q = h / 6; s.face(lit, [[x - w / 2 + 0.05, y + n * q, 0.05], [x + w / 2 - 0.05, y + n * q, 0.05], [x + w / 2 - 0.05, y + n * q + q * 0.9, 0.03], [x - w / 2 + 0.05, y + n * q + q * 0.9, 0.03]], undefined, 0.92) } })
}

/** Large square tiles laid on a slab. */
function tiles(s: Smooth, [cx, y, cz, w, h, d]: Solid, [a, b]: [Mat, Mat], size = 3.5): void {
  const top = y + h, x0 = cx - w / 2, z0 = cz - d / 2
  if (s.level) { s.face(a, [[x0, top, z0 + d], [x0 + w, top, z0 + d], [x0 + w, top, z0], [x0, top, z0]]); return }
  // Cut along one grid for the whole building, so neighbouring slabs line up.
  const cuts = (from: number, to: number) => { const out = [from]; for (let v = Math.ceil(from / size + 0.02) * size; v < to - 0.02; v += size) out.push(v); return [...out, to] }
  const X = cuts(x0, x0 + w), Z = cuts(z0, z0 + d)
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
    const m = (Math.floor((X[i]! + 0.01) / size) + Math.floor((Z[j]! + 0.01) / size)) & 1 ? a : b
    s.face(m, [[X[i]!, top, Z[j + 1]!], [X[i + 1]!, top, Z[j + 1]!], [X[i + 1]!, top, Z[j]!], [X[i]!, top, Z[j]!]])
  }
}

export function building(s: Smooth, p: Plan, c: Coat): void {
  const outer = p.walls.filter((w) => w.out)
  const X = Math.max(...outer.map((w) => w.x !== undefined ? Math.abs(w.x) + (w.t ?? THICK) / 2 : Math.max(Math.abs(w.from), Math.abs(w.to)))), Z = Math.max(...outer.map((w) => w.z !== undefined ? Math.abs(w.z) + (w.t ?? THICK) / 2 : 0))
  for (const w of p.walls) wall(s, w, c, p.awnings)
  for (const q of p.floors) {
    const [x, y, z, w, h, d] = q, deep = y < 0.5
    s.box({ all: c.trim, y: c.ceiling }, ...q, 0, { skip: deep && y > -0.31 && h > 0.4 ? 'yY' : 'Y' })
    tiles(s, q, c.floor)
    // A cornice round the outside edge of every storey.
    if (!deep) s.mid(() => {
      const b = 0.035, t = 0.14
      if (z + d / 2 > Z - 0.3) s.box(c.trim, x, y - 0.04, z + d / 2 + 0.02, w + 0.1, h, t, b)
      if (z - d / 2 < -Z + 0.3) s.box(c.trim, x, y - 0.04, z - d / 2 - 0.02, w + 0.1, h, t, b)
      if (x + w / 2 > X - 0.3) s.box(c.trim, x + w / 2 + 0.02, y - 0.04, z, t, h, d + 0.1, b)
      if (x - w / 2 < -X + 0.3) s.box(c.trim, x - w / 2 - 0.02, y - 0.04, z, t, h, d + 0.1, b)
    })
  }
  if (s.level === 2) for (const [x, y, z, w, h, d] of p.steps?.filter((_, n) => n % 2) ?? []) s.box(c.step, x, y, z, w, h, d, 0, { skip: 'yxzZ' })
  else for (const [x, y, z, w, h, d] of p.steps ?? []) {
    const alongX = w < d, lip = s.level ? 0 : 0.06
    s.box(c.step, x, s.level ? y : y + h - 0.16, z, w + (alongX ? lip : 0), s.level ? h : 0.16, d + (alongX ? 0 : lip))
    if (!s.level) s.box(c.trim, x, y, z, w, h - 0.16, d, 0, { tone: 0.9 })
  }
  for (const q of p.posts ?? []) { const [x, y, z, w, h, d] = q; s.box(c.post, x, y, z, w, h, d, 0.06); s.mid(() => s.box(c.trim, x, y, z, w + 0.12, 0.25, d + 0.12, 0.03).box(c.trim, x, y + h - 0.22, z, w + 0.12, 0.22, d + 0.12, 0.03)) }
  for (const q of p.rails ?? []) rail(s, q, c.rail)
  if (!c.bare) s.mid(() => {
    const h = Math.max(...outer.map((w) => (w.y ?? 0) + w.h)), low = Math.min(...outer.map((w) => w.y ?? 0))
    for (const i of [-1, 1]) for (const j of [-1, 1]) if (outer.some((w) => w.z !== undefined && Math.sign(w.z) === j && (i < 0 ? w.from : w.to) * i > X - 0.6 && Math.abs(w.z) > Z - 0.5)) s.box(c.trim, i * (X - 0.2), low, j * (Z - 0.2), 0.5, h - low, 0.5, 0.05, { skip: 'yY' })
  })
}
/** A railing filling a solid: top bar, posts and a panel. */
export function rail(s: Smooth, [x, y, z, w, h, d]: Solid, m: Mat): void {
  const alongX = w > d, L = alongX ? w : d, t = Math.min(w, d)
  s.box(m, x, y + h - 0.1, z, w, 0.1, d, s.level ? 0 : 0.025).box(m, x, y, z, alongX ? w : t * 0.45, h - 0.1, alongX ? t * 0.45 : d, 0, { tone: 0.92 })
  s.near(() => { const n = Math.max(1, Math.round(L / 1.3)); for (let i = 0; i <= n; i++) { const u = -L / 2 + 0.06 + i * (L - 0.12) / n; s.box(m, x + (alongX ? u : 0), y, z + (alongX ? 0 : u), alongX ? 0.12 : t, h - 0.08, alongX ? t : 0.12, 0.02) } })
}
/** A ceiling lamp that glows, `w` by `d`. */
export const lamp = (s: Smooth, x: number, y: number, z: number, w = 2.2, d = 0.4) => s.box(f.white, x, y - 0.06, z, w + 0.1, 0.07, d + 0.1).box(glow.warm, x, y - 0.11, z, w, 0.06, d)
export { f as FURN }
