// Clean rounded vector stroke font shared by city signs, boards and neon tubes.
// Optimized for crisp rounded curves with low triangle cost and zero bloat on .lod1 / .lod2.
import type { P3, Smooth } from '../../bevel.ts'
import type { Mat } from '../../voxel.ts'

export type Pt2 = [number, number]
type Glyph = { w: number; s: Pt2[][] }

const PI = Math.PI
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 4): Pt2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as Pt2
  })

const G: Record<string, Glyph> = {
  A: { w: 0.72, s: [[[0.04, 0], [0.36, 1], [0.68, 0]], [[0.18, 0.34], [0.54, 0.34]]] },
  B: { w: 0.66, s: [[[0.08, 0], [0.08, 1], [0.4, 1], ...arc(0.4, 0.76, 0.22, 0.24, PI / 2, -PI / 2, 3), [0.08, 0.52]], [[0.4, 0.52], ...arc(0.42, 0.26, 0.24, 0.26, PI / 2, -PI / 2, 3), [0.08, 0]]] },
  C: { w: 0.68, s: [arc(0.38, 0.5, 0.32, 0.48, 0.6, PI * 2 - 0.6, 8)] },
  D: { w: 0.7, s: [[[0.08, 0], [0.08, 1], [0.28, 1], ...arc(0.28, 0.5, 0.36, 0.5, PI / 2, -PI / 2, 4), [0.08, 0]]] },
  E: { w: 0.58, s: [[[0.54, 1], [0.08, 1], [0.08, 0], [0.54, 0]], [[0.08, 0.52], [0.44, 0.52]]] },
  F: { w: 0.56, s: [[[0.52, 1], [0.08, 1], [0.08, 0]], [[0.08, 0.52], [0.42, 0.52]]] },
  G: { w: 0.72, s: [[...arc(0.38, 0.5, 0.32, 0.48, 0.6, PI * 2 - 0.15, 8), [0.7, 0.48], [0.4, 0.48]]] },
  H: { w: 0.66, s: [[[0.08, 0], [0.08, 1]], [[0.58, 0], [0.58, 1]], [[0.08, 0.5], [0.58, 0.5]]] },
  I: { w: 0.26, s: [[[0.13, 0], [0.13, 1]]] },
  J: { w: 0.54, s: [[[0.42, 1], [0.42, 0.26], ...arc(0.25, 0.26, 0.17, 0.26, 0, -PI, 3)]] },
  K: { w: 0.66, s: [[[0.08, 0], [0.08, 1]], [[0.6, 1], [0.08, 0.46]], [[0.24, 0.62], [0.62, 0]]] },
  L: { w: 0.54, s: [[[0.08, 1], [0.08, 0], [0.52, 0]]] },
  M: { w: 0.82, s: [[[0.08, 0], [0.08, 1], [0.41, 0.36], [0.74, 1], [0.74, 0]]] },
  N: { w: 0.68, s: [[[0.08, 0], [0.08, 1], [0.6, 0], [0.6, 1]]] },
  O: { w: 0.74, s: [arc(0.37, 0.5, 0.31, 0.48, 0, PI * 2, 10)] },
  P: { w: 0.66, s: [[[0.08, 0], [0.08, 1], [0.36, 1], ...arc(0.36, 0.74, 0.24, 0.26, PI / 2, -PI / 2, 3), [0.08, 0.48]]] },
  Q: { w: 0.76, s: [arc(0.37, 0.5, 0.31, 0.48, 0, PI * 2, 6), [[0.46, 0.24], [0.7, -0.02]]] },
  R: { w: 0.66, s: [[[0.08, 0], [0.08, 1], [0.36, 1], ...arc(0.36, 0.74, 0.24, 0.26, PI / 2, -PI / 2, 3), [0.08, 0.48]], [[0.34, 0.48], [0.62, 0]]] },
  S: { w: 0.64, s: [[...arc(0.33, 0.75, 0.24, 0.24, 0.4, PI * 1.5, 6), ...arc(0.33, 0.26, 0.26, 0.26, PI * 0.5, -PI * 0.85, 6)]] },
  T: { w: 0.64, s: [[[0.02, 1], [0.62, 1]], [[0.32, 1], [0.32, 0]]] },
  U: { w: 0.68, s: [[[0.08, 1], [0.08, 0.32], ...arc(0.34, 0.32, 0.26, 0.32, PI, PI * 2, 4), [0.6, 1]]] },
  V: { w: 0.7, s: [[[0.04, 1], [0.35, 0], [0.66, 1]]] },
  W: { w: 0.9, s: [[[0.04, 1], [0.24, 0], [0.45, 0.62], [0.66, 0], [0.86, 1]]] },
  X: { w: 0.66, s: [[[0.06, 1], [0.6, 0]], [[0.6, 1], [0.06, 0]]] },
  Y: { w: 0.66, s: [[[0.04, 1], [0.33, 0.48], [0.62, 1]], [[0.33, 0.48], [0.33, 0]]] },
  Z: { w: 0.64, s: [[[0.06, 1], [0.58, 1], [0.06, 0], [0.58, 0]]] },
  0: { w: 0.66, s: [arc(0.33, 0.5, 0.27, 0.48, 0, PI * 2, 6)] },
  1: { w: 0.44, s: [[[0.08, 0.78], [0.26, 1], [0.26, 0]], [[0.08, 0], [0.4, 0]]] },
  2: { w: 0.62, s: [[...arc(0.31, 0.75, 0.23, 0.24, PI * 0.9, -0.35, 4), [0.08, 0], [0.56, 0]]] },
  3: { w: 0.62, s: [[...arc(0.29, 0.75, 0.23, 0.24, PI * 0.8, -PI / 2, 3), ...arc(0.31, 0.26, 0.25, 0.26, PI / 2, -PI * 0.85, 3)]] },
  4: { w: 0.66, s: [[[0.46, 0], [0.46, 1], [0.06, 0.3], [0.6, 0.3]]] },
  5: { w: 0.62, s: [[[0.54, 1], [0.12, 1], [0.1, 0.54], [0.33, 0.56], ...arc(0.33, 0.28, 0.25, 0.28, PI / 2, -PI * 0.85, 4)]] },
  6: { w: 0.64, s: [[...arc(0.34, 0.5, 0.26, 0.48, 0.5, PI * 1.15, 3), ...arc(0.33, 0.3, 0.25, 0.3, PI, PI * 3, 5)]] },
  7: { w: 0.6, s: [[[0.04, 1], [0.56, 1], [0.18, 0]]] },
  8: { w: 0.64, s: [arc(0.32, 0.76, 0.21, 0.23, 0, PI * 2, 5), arc(0.32, 0.26, 0.25, 0.25, 0, PI * 2, 5)] },
  9: { w: 0.64, s: [arc(0.31, 0.7, 0.25, 0.28, 0, PI * 2, 5), [[0.56, 0.7], ...arc(0.31, 0.48, 0.25, 0.48, 0, -PI * 0.85, 4)]] },
  '-': { w: 0.44, s: [[[0.08, 0.48], [0.36, 0.48]]] },
  '!': { w: 0.24, s: [[[0.12, 1], [0.12, 0.32]], [[0.12, 0.08], [0.12, 0.01]]] },
  '.': { w: 0.22, s: [[[0.11, 0.06], [0.11, 0.01]]] },
  "'": { w: 0.22, s: [[[0.12, 1], [0.09, 0.74]]] },
  ' ': { w: 0.34, s: [] },
}

const GAP = 0.2
export const textW = (str: string, h: number): number => {
  const list = [...str.toUpperCase()]
  if (!list.length) return 0
  return list.reduce((sum, ch) => sum + (G[ch]?.w ?? 0.5) + GAP, -GAP) * h
}

/** Smooth mitred polyline ribbon facing +Z with rounded endpoint bevels (very lean triangle count!). */
function stroke(s: Smooth, m: Mat, pts: Pt2[], x0: number, y0: number, z: number, h: number, r: number, depth: number): void {
  if (pts.length < 2) return
  const closed = Math.hypot(pts[0]![0] - pts[pts.length - 1]![0], pts[0]![1] - pts[pts.length - 1]![1]) < 0.02
  const scaled = (closed ? pts.slice(0, -1) : pts).map(([px, py]) => [x0 + px * h, y0 + py * h] as Pt2)
  const n = scaled.length
  const zf = z + depth
  const out: Pt2[] = []
  const inn: Pt2[] = []
  for (let i = 0; i < n; i++) {
    const prev = scaled[(i - 1 + n) % n]!, curr = scaled[i]!, next = scaled[(i + 1) % n]!
    const hasPrev = closed || i > 0, hasNext = closed || i < n - 1
    let nx = 0, ny = 0
    if (hasPrev) {
      const dx = curr[0] - prev[0], dy = curr[1] - prev[1], l = Math.hypot(dx, dy) || 1
      nx += -dy / l; ny += dx / l
    }
    if (hasNext) {
      const dx = next[0] - curr[0], dy = next[1] - curr[1], l = Math.hypot(dx, dy) || 1
      nx += -dy / l; ny += dx / l
    }
    const ml = Math.hypot(nx, ny) || 1
    nx /= ml; ny /= ml
    // Clamp miter so sharp V/A corners never spike
    let k = 1
    if (hasPrev && hasNext) {
      const dx = next[0] - curr[0], dy = next[1] - curr[1], l = Math.hypot(dx, dy) || 1
      const dot = Math.abs((-dy / l) * nx + (dx / l) * ny)
      k = Math.min(1.45, 1 / Math.max(0.5, dot))
    }
    out.push([curr[0] + nx * r * k, curr[1] + ny * r * k])
    inn.push([curr[0] - nx * r * k, curr[1] - ny * r * k])
  }
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n
    s.face(m, [
      [inn[i]![0], inn[i]![1], zf],
      [inn[j]![0], inn[j]![1], zf],
      [out[j]![0], out[j]![1], zf],
      [out[i]![0], out[i]![1], zf],
    ])
  }
  // Subtle rounded chamfer tip only on open ends at level 0
  if (!closed && s.level === 0) {
    const tip = (i: number, toward: Pt2) => {
      const cx = scaled[i]![0], cy = scaled[i]![1]
      const dx = cx - toward[0], dy = cy - toward[1], l = Math.hypot(dx, dy) || 1
      const ux = (dx / l) * r * 0.72, uy = (dy / l) * r * 0.72
      const a = inn[i]!, b = out[i]!
      const p1: P3 = [cx + ux + (a[0] - cx) * 0.52, cy + uy + (a[1] - cy) * 0.52, zf]
      const p2: P3 = [cx + ux + (b[0] - cx) * 0.52, cy + uy + (b[1] - cy) * 0.52, zf]
      const q: P3[] = i === 0 ? [[b[0], b[1], zf], [a[0], a[1], zf], p1, p2] : [[a[0], a[1], zf], [b[0], b[1], zf], p2, p1]
      s.face(m, q)
    }
    tip(0, scaled[1]!)
    tip(n - 1, scaled[n - 2]!)
  }
}

/**
 * Draw crisp rounded vector letters facing +Z, centred horizontally on `x`, bottom at `y`, front offset by `depth`.
 * `h` is letter height in metres.
 */
export function roundedText(s: Smooth, m: Mat, str: string, x: number, y: number, z: number, h: number, depth = 0.045, weight = 0.17): void {
  const up = str.toUpperCase()
  const total = textW(up, h)
  const r = h * weight * 0.5
  let cx = x - total / 2
  for (const ch of up) {
    const g = G[ch]
    if (g) {
      for (const poly of g.s) stroke(s, m, poly, cx, y, z, h, r, depth)
      cx += (g.w + GAP) * h
    } else cx += 0.5 * h
  }
}

/** Draw rounded vector letters stacked vertically from top downward, centred on `x`. */
export function roundedDown(s: Smooth, m: Mat, str: string, x: number, top: number, z: number, h: number, step = h * 1.28, depth = 0.055, weight = 0.19): void {
  const r = h * weight * 0.5
  ;[...str.toUpperCase()].forEach((ch, i) => {
    const g = G[ch]
    if (!g) return
    const cx = x - (g.w * h) / 2, y = top - h - i * step
    for (const poly of g.s) stroke(s, m, poly, cx, y, z, h, r, depth)
  })
}
