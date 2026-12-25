// What is solid near a point or along a ray. A grid over map.boxes keeps this fast on maps with thousands of
// boxes. Results are identical to looping over every box; tests/sim-movement.test.ts holds the plain loops.
import type { Box, MapDef, Vec3 } from './types.ts'

const CELL = 4
/** `boxesNear` finds everything within this many metres of a point. */
export const NEAR = 2
/** Room for rounding where a ray crosses from cell to cell. */
const SLACK = 0.01

/** Box indexes per cell, ascending. */
interface Grid { x: number; z: number; nx: number; nz: number; cells: number[][] }
interface Space { near: Grid; tight: Grid; boxes: Box[] }

const NONE: number[] = []
const spaces = new WeakMap<MapDef, Space>()

function grid(boxes: Box[], pad: number): Grid {
  let x = Infinity, z = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const { min, max } of boxes) {
    x = Math.min(x, min.x - pad); z = Math.min(z, min.z - pad)
    x1 = Math.max(x1, max.x + pad); z1 = Math.max(z1, max.z + pad)
  }
  if (!boxes.length) return { x: 0, z: 0, nx: 0, nz: 0, cells: [] }
  const nx = Math.floor((x1 - x) / CELL) + 1, nz = Math.floor((z1 - z) / CELL) + 1
  const cells: number[][] = Array.from({ length: nx * nz }, () => NONE)
  boxes.forEach(({ min, max }, n) => {
    const i1 = Math.floor((max.x + pad - x) / CELL), j1 = Math.floor((max.z + pad - z) / CELL)
    for (let j = Math.floor((min.z - pad - z) / CELL); j <= j1; j++)
      for (let i = Math.floor((min.x - pad - x) / CELL); i <= i1; i++) {
        const c = j * nx + i
        if (cells[c] === NONE) cells[c] = [n]
        else cells[c].push(n)
      }
  })
  return { x, z, nx, nz, cells }
}

/** Built the first time a map is used. A map's boxes must not change after that. */
function spaceOf(map: MapDef): Space {
  let s = spaces.get(map)
  if (!s) spaces.set(map, s = { near: grid(map.boxes, NEAR), tight: grid(map.boxes, SLACK), boxes: map.boxes })
  return s
}

/** A grid with boxes `from` onwards added to it. Only the cells they touch are new. */
function grown(g: Grid, boxes: Box[], from: number, pad: number): Grid {
  const cells = g.cells.slice(), fresh = new Set<number>()
  for (let n = from; n < boxes.length; n++) {
    const { min, max } = boxes[n]
    const i0 = Math.floor((min.x - pad - g.x) / CELL), i1 = Math.floor((max.x + pad - g.x) / CELL), j0 = Math.floor((min.z - pad - g.z) / CELL), j1 = Math.floor((max.z + pad - g.z) / CELL)
    // Past the edge of what the map itself has: start over.
    if (i0 < 0 || j0 < 0 || i1 >= g.nx || j1 >= g.nz) return grid(boxes, pad)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = j * g.nx + i
      if (fresh.has(c)) cells[c].push(n)
      else { cells[c] = [...cells[c], n]; fresh.add(c) }
    }
  }
  return { ...g, cells }
}

const bases = new WeakMap<MapDef, MapDef>()
/** The map as it was built, without what players put on it. */
export const baseMap = (map: MapDef): MapDef => bases.get(map) ?? map

/** The same map with more solids after its own. Everything else is shared, so it is cheap. */
export function withBoxes(map: MapDef, extra: Box[]): MapDef {
  const base = baseMap(map)
  if (!extra.length) return base
  const s = spaceOf(base), from = base.boxes.length, boxes = [...base.boxes, ...extra], out = { ...base, boxes }
  bases.set(out, base)
  spaces.set(out, { near: grown(s.near, boxes, from, NEAR), tight: grown(s.tight, boxes, from, SLACK), boxes })
  return out
}

/** Indexes into map.boxes, ascending, of every box within NEAR metres of a point seen from above, and some further off. */
export function boxesNear(map: MapDef, x: number, z: number): readonly number[] {
  const g = spaceOf(map).near, i = Math.floor((x - g.x) / CELL), j = Math.floor((z - g.z) / CELL)
  return i >= 0 && j >= 0 && i < g.nx && j < g.nz ? g.cells[j * g.nx + i] : NONE
}

/** Distance along the ray to an axis-aligned box, 0 from inside, Infinity for a miss. */
export function rayBox(o: Vec3, d: Vec3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number {
  let near = 0, far = Infinity
  for (let a = 0; a < 3; a++) {
    const p = a === 0 ? o.x : a === 1 ? o.y : o.z, v = a === 0 ? d.x : a === 1 ? d.y : d.z
    const lo = a === 0 ? x0 : a === 1 ? y0 : z0, hi = a === 0 ? x1 : a === 1 ? y1 : z1
    if (Math.abs(v) < 1e-12) { if (p < lo || p > hi) return Infinity; continue }
    const t0 = (lo - p) / v, t1 = (hi - p) / v
    near = Math.max(near, Math.min(t0, t1)); far = Math.min(far, Math.max(t0, t1))
    if (near > far) return Infinity
  }
  return near
}

/** Distance along the ray to the first box, or `max`. Walks the cells under the ray, nearest first. */
function rayBoxes(map: MapDef, o: Vec3, d: Vec3, max: number): number {
  const { tight: g, boxes } = spaceOf(map)
  if (!g.nx) return max
  let t = rayBox({ x: o.x, y: 0, z: o.z }, { x: d.x, y: 0, z: d.z }, g.x, 0, g.z, g.x + g.nx * CELL, 0, g.z + g.nz * CELL)
  const cell = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v / CELL)))
  let best = max
  // Also true for a ray without a direction, whose numbers are NaN.
  if (!(t <= max)) return best
  let i = cell(o.x + d.x * t - g.x, g.nx), j = cell(o.z + d.z * t - g.z, g.nz)
  const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1
  while (t <= best) {
    for (const n of g.cells[j * g.nx + i]) {
      const { min, max } = boxes[n]
      best = Math.min(best, rayBox(o, d, min.x, min.y, min.z, max.x, max.y, max.z))
    }
    const ti = Math.abs(d.x) < 1e-12 ? Infinity : (g.x + (si > 0 ? i + 1 : i) * CELL - o.x) / d.x
    const tj = Math.abs(d.z) < 1e-12 ? Infinity : (g.z + (sj > 0 ? j + 1 : j) * CELL - o.z) / d.z
    if (ti < tj) { t = ti; i += si } else { t = tj; j += sj }
    if (t === Infinity || i < 0 || j < 0 || i >= g.nx || j >= g.nz) break
  }
  return best
}

/** Distance along a unit ray to the first box or terrain, or `max` if clear. */
export function rayWorld(map: MapDef, o: Vec3, d: Vec3, max: number): number {
  const best = rayBoxes(map, o, d, max)
  // March over the terrain: long strides while high above it, then halve down to the surface.
  const above = (t: number) => o.y + d.y * t - map.heightAt(o.x + d.x * t, o.z + d.z * t)
  let from = 0, gap = above(0)
  if (gap < 0) return 0
  while (from < best) {
    const to = Math.min(best, from + Math.min(6, Math.max(0.4, gap * 0.4)))
    gap = above(to)
    if (gap < 0) {
      let lo = from, hi = to
      for (let n = 0; n < 12; n++) { const mid = (lo + hi) / 2; if (above(mid) < 0) hi = mid; else lo = mid }
      return lo
    }
    from = to
  }
  return best
}

/** True when nothing solid is between two points. */
export function canSee(map: MapDef, a: Vec3, b: Vec3): boolean {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, len = Math.hypot(x, y, z)
  return len < 1e-6 || rayWorld(map, a, { x: x / len, y: y / len, z: z / len }, len) >= len - 1e-3
}
