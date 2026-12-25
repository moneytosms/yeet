// Draws a building from the plan its solid parts come from: boarded walls, frames round every opening, floors and roofs.
import { wallParts, type Hole, type Plan, type Wall } from '../src/shared/props/build.ts'
import type { Part as Solid } from '../src/shared/props/def.ts'
import type { Opt, Smooth, V3 } from './smooth.ts'
import { hash, mat, type Mat } from './voxel.ts'

/** What an opening looks like from far away. */
export const hole = mat('#3a302a', { steps: [0], pattern: () => 0 })
export interface Skin {
  wall: Mat
  boards?: Opt['boards']
  trim: Mat
  /** Folded back beside the windows. */
  shutter?: Mat
  /** Foot of the outside walls. */
  plinth?: Mat
  corner?: Mat
}
const flat: Opt = { r: 0 }
/** A place on a wall: u along it, y up, d out from its middle. */
const on = (w: Wall, u: number, y: number, d: number): V3 => (w.along === 'x' ? [u, y, w.at + d] : [w.at + d, y, u])
/** Box on a wall, given along, up and through it. */
export const pin = (b: Smooth, m: Mat, w: Wall, u: number, y: number, d: number, wide: number, high: number, deep: number, o: Opt = {}) => { const [x, h, z] = on(w, u, y, d); b.box(m, x, h, z, w.along === 'x' ? wide : deep, high, w.along === 'x' ? deep : wide, o) }

export function drawWall(b: Smooth, w: Wall, s: Skin): void {
  const out = Math.sign(w.at) || 1
  for (const [x, y, z, a, h, c] of wallParts(w)) b.box(s.wall, x, y, z, a, h, c, { ...flat, keep: true, upto: 1, ...(s.boards && { boards: s.boards }) })
  // From far away: one plain wall with dark patches.
  pin(b, s.wall, w, (w.from + w.to) / 2, w.y, 0, w.to - w.from, w.h, w.t, { ...flat, far: true })
  for (const o of w.holes ?? []) {
    pin(b, hole, w, o.u, w.y + o.y, out * (w.t / 2 + 0.02), o.w, o.h, 0.03, { ...flat, far: true, skip: only(w, out) })
    frame(b, w, o, s)
  }
  if (s.plinth && w.y < 0.1) {
    let from = w.from
    for (const o of [...(w.holes ?? []).filter((h) => h.y < 0.1).sort((p, q) => p.u - q.u), null]) {
      const to = o ? o.u - o.w / 2 - 0.14 : w.to
      pin(b, s.plinth, w, (from + to) / 2, 0, out * (w.t / 2 + 0.03), to - from, 0.45, 0.1, { r: 0.03, upto: 0 })
      if (o) from = o.u + o.w / 2 + 0.14
    }
  }
}
const only = (w: Wall, out: number) => 'xXyYzZ'.replace(w.along === 'x' ? (out > 0 ? 'Z' : 'z') : out > 0 ? 'X' : 'x', '')

/** Jambs, a lintel that sticks out and, for windows, a sill. */
export function frame(b: Smooth, w: Wall, o: Hole, s: Skin): void {
  const out = Math.sign(w.at) || 1, y = w.y + o.y, deep = w.t + 0.12
  for (const q of [-1, 1]) pin(b, s.trim, w, o.u + q * (o.w / 2 + 0.06), y, 0, 0.16, o.h, deep, { r: 0.025, upto: 0 })
  pin(b, s.trim, w, o.u, y + o.h - 0.02, 0, o.w + 0.42, 0.18, deep + 0.06, { r: 0.03, upto: 1 })
  if (o.y > 0.1) {
    pin(b, s.trim, w, o.u, y - 0.09, 0, o.w + 0.36, 0.11, deep + 0.12, { r: 0.03, upto: 1 })
    if (s.shutter && w.to - w.from > o.w * 2.2) for (const q of [-1, 1]) {
      const u = o.u + q * (o.w / 2 + 0.16 + o.w / 4)
      if (Math.abs(u) + o.w / 4 < Math.max(-w.from, w.to) - 0.1 && !(w.holes ?? []).some((h) => h !== o && Math.abs(h.u - u) < h.w / 2 + o.w / 4 + 0.1)) {
        pin(b, s.shutter, w, u, y, out * (w.t / 2 + 0.035), o.w / 2, o.h, 0.07, { r: 0.02, upto: 1, boards: ['y', 0.22] })
        pin(b, s.shutter, w, u, y + 0.02, out * (w.t / 2 + 0.05), o.w / 2 - 0.02, 0.1, 0.07, { r: 0.015, upto: 0 })
        pin(b, s.shutter, w, u, y + o.h - 0.12, out * (w.t / 2 + 0.05), o.w / 2 - 0.02, 0.1, 0.07, { r: 0.015, upto: 0 })
      }
    }
  }
}

/** Every wall, and posts where outside walls meet. */
export function drawWalls(b: Smooth, plan: Plan, s: Skin): void {
  for (const w of plan.walls) drawWall(b, w, s)
  const c = s.corner ?? s.trim, rows = new Map<number, Wall[]>()
  for (const w of plan.walls) rows.set(w.y, [...(rows.get(w.y) ?? []), w])
  for (const [y, list] of rows) {
    const xs = list.filter((w) => w.along === 'z').map((w) => w.at), zs = list.filter((w) => w.along === 'x').map((w) => w.at)
    for (const x of [Math.min(...xs), Math.max(...xs)]) for (const z of [Math.min(...zs), Math.max(...zs)]) b.box(c, x, y, z, 0.38, list[0]!.h, 0.38, { r: 0.04, upto: 1 })
  }
}
/** A solid part as a plain bevelled block. */
export const block = (b: Smooth, m: Mat, [x, y, z, w, h, d]: Solid, o: Opt = {}) => { b.box(m, x, y, z, w, h, d, o) }

/** Planked floor: boards on top, joists' colour below. */
export const drawFloor = (b: Smooth, m: Mat, p: Solid, along: 'x' | 'z' = 'x', o: Opt = {}) => block(b, m, p, { r: 0.015, boards: [along, 0.4], ...o })

/** Pitched roof over the stepped solids of `gable`: a smooth slope through the middle of the steps, courses of tiles or sheets, and a ridge. */
export function drawGable(b: Smooth, m: Mat, trim: Mat, ridge: 'x' | 'z', from: number, to: number, half: number, y: number, rise: number, n: number, course = 0.5, end: Mat = trim): void {
  const d = rise / n / 2, l = Math.hypot(half, rise), a = Math.atan2(rise, half)
  // The gable ends fill the triangle; two slabs lie on it.
  b.prism(end, ridge, from + 0.12, to - 0.12, [[-half + 0.05, y], [half - 0.05, y], [half - 0.05, y + d * 0.4], [0, y + rise], [-half + 0.05, y + d * 0.4]], { keep: true, boards: ['y', 0.4] })
  for (const s of [-1, 1]) {
    const u = (s * half) / 2 + s * 0.05, v = y + rise / 2 + d - 0.13, slab = 0.14, rows = Math.max(2, Math.round(l / course))
    for (let i = 0; i < rows; i++) {
      // Each course laps a little over the one below it.
      const t = (i + 0.5) / rows, w = (l / rows) * 1.12, p = s * (half + 0.06) * (1 - t), h = y + d + rise * t - 0.06, turn: V3 = ridge === 'x' ? [s * (a - 0.05), 0, 0] : [0, 0, -s * (a - 0.05)]
      if (ridge === 'x') b.box(m, (from + to) / 2, h - 0.045, p, to - from, 0.09, w, { r: 0.02, turn, upto: 1, tone: hash(i, s, 3) })
      else b.box(m, p, h - 0.045, (from + to) / 2, w, 0.09, to - from, { r: 0.02, turn, upto: 1, tone: hash(i, s, 3) })
    }
    if (ridge === 'x') b.box(m, (from + to) / 2, v, u, to - from, slab, l, { r: 0, turn: [s * a, 0, 0], far: true })
    else b.box(m, u, v, (from + to) / 2, l, slab, to - from, { r: 0, turn: [0, 0, -s * a], far: true })
  }
  if (ridge === 'x') b.box(trim, (from + to) / 2, y + rise + d - 0.06, 0, to - from + 0.04, 0.16, 0.34, { r: 0.05, upto: 1 }); else b.box(trim, 0, y + rise + d - 0.06, (from + to) / 2, 0.34, 0.16, to - from + 0.04, { r: 0.05, upto: 1 })
}
/** Treads with a nosing, over dark risers. */
export function drawStairs(b: Smooth, tread: Mat, riser: Mat, steps: Solid[]): void {
  for (const [x, y, z, w, h, d] of steps) { b.box(riser, x, y, z, w - 0.04, h - 0.08, d, { r: 0, upto: 1 }); b.box(tread, x, y + h - 0.09, z, w + (w > d ? 0.04 : 0.05), 0.09, d + (w > d ? 0.05 : 0.04), { r: 0.02, upto: 0 }) }
}
/** Lettering cut from thin blocks. `face` is the way it looks, and x, y, z the middle of the line. `k` is the size of a letter's square. */
export function sign(b: Smooth, m: Mat, strokes: [number, number, number, number][], wide: number, x: number, y: number, z: number, k: number, face: 'x' | 'X' | 'z' | 'Z' = 'Z', o: Opt = {}): void {
  for (const [i, j, w, h] of strokes) {
    const u = (i + w / 2 - wide / 2) * k, v = y + (j + h / 2 - 2.5) * k, s = face < 'a' ? 1 : -1
    const skip = 'xXyYzZ'.replace(face, '')
    if (face.toLowerCase() === 'z') b.box(m, x + s * u, v - (h * k) / 2, z, w * k, h * k, 0.05, { r: 0, skip, upto: 1, thin: true, ...o }); else b.box(m, x, v - (h * k) / 2, z - s * u, 0.05, h * k, w * k, { r: 0, skip, upto: 1, thin: true, ...o })
  }
}
