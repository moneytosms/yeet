// Walls with openings, stairs and roofs, turned into solid parts. Models are drawn from the same plans, so what you see is what stops you.
import type { Part } from './def.ts'

/** From corners: x0, x1, bottom, top, z0, z1. */
export const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Part => [(x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0]
export const range = (n: number) => Array.from({ length: n }, (_, i) => i)

/** Opening in a wall: its middle along the wall, width, height above the wall's foot, and own height. Windows to climb through are 1.9 m high or more. */
export interface Hole { u: number; w: number; y: number; h: number }
/** Straight wall. `along` is the way it runs, `at` its middle on the other axis. */
export interface Wall { along: 'x' | 'z'; at: number; from: number; to: number; y: number; h: number; t: number; holes?: Hole[] }
export interface Plan {
  walls: Wall[]
  floors: Part[]
  stairs: Part[]
  /** Gables and other roofs, in steps low enough to walk. */
  roof: Part[]
  /** Things to hide behind, by name. */
  things: Record<string, Part>
}

/** A wall in pieces: full height beside its openings, then what is left under and over each. */
export function wallParts({ along, at, from, to, y, h, t, holes = [] }: Wall): Part[] {
  const out: Part[] = [], put = (a: number, b: number, lo: number, hi: number) => { if (b - a > 1e-6 && hi - lo > 1e-6) out.push(along === 'x' ? box(a, b, lo, hi, at - t / 2, at + t / 2) : box(at - t / 2, at + t / 2, lo, hi, a, b)) }
  let u = from
  for (const o of [...holes].sort((a, b) => a.u - b.u)) {
    put(u, o.u - o.w / 2, y, y + h)
    put(o.u - o.w / 2, o.u + o.w / 2, y, y + o.y)
    put(o.u - o.w / 2, o.u + o.w / 2, y + o.y + o.h, y + h)
    u = o.u + o.w / 2
  }
  put(u, to, y, y + h)
  return out
}
export const planParts = (p: Plan): Part[] => [...p.walls.flatMap(wallParts), ...p.floors, ...p.stairs, ...p.roof, ...Object.values(p.things)]

/** Straight stairs along x or z from `from` to `to`, `n` steps up to y + rise. Each step reaches `deep` below its top, or to y. */
export const stairs = (along: 'x' | 'z', from: number, to: number, side0: number, side1: number, y: number, rise: number, n: number, deep = 99): Part[] =>
  range(n).map((i) => {
    const a = from + (to - from) * i / n, b = from + (to - from) * (i + 1) / n, top = y + rise * (i + 1) / n, low = Math.max(y, top - deep)
    return along === 'x' ? box(Math.min(a, b), Math.max(a, b), low, top, side0, side1) : box(side0, side1, low, top, Math.min(a, b), Math.max(a, b))
  })

/** Roof with its ridge along an axis: `half` from ridge to eave, rising `rise`. The slope runs through the middle of every step. */
export const gable = (ridge: 'x' | 'z', from: number, to: number, half: number, y: number, rise: number, n: number): Part[] =>
  range(n + 1).map((i) => {
    // The last one is the ridge cap.
    const w = i < n ? half * (1 - i / n) : 0.17, lo = y + rise * i / n, hi = lo + (i < n ? rise / n : 0.15)
    return ridge === 'x' ? box(from, to, lo, hi, -w, w) : box(-w, w, lo, hi, from, to)
  })
