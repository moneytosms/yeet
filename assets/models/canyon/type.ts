// Clean rounded vector stroke font for canyon signs, boards and building names.
// Built on smooth.ts shapes with thin=true and upto:1 so distant versions stay light and clean.
import type { Opt, Smooth, V3 } from '../../smooth.ts'
import type { Mat } from './lib.ts'

type Pt2 = [number, number]
type Glyph = { w: number; s: Pt2[][] }

const PI = Math.PI
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 5): Pt2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as Pt2
  })

const G: Record<string, Glyph> = {
  A: { w: 0.74, s: [[[0.04, 0], [0.37, 1], [0.7, 0]], [[0.18, 0.34], [0.56, 0.34]]] },
  B: { w: 0.68, s: [[[0.08, 0], [0.08, 1], [0.42, 1], ...arc(0.42, 0.76, 0.22, 0.24, PI / 2, -PI / 2, 4), [0.08, 0.52]], [[0.42, 0.52], ...arc(0.44, 0.26, 0.24, 0.26, PI / 2, -PI / 2, 4), [0.08, 0]]] },
  C: { w: 0.7, s: [arc(0.4, 0.5, 0.34, 0.5, 0.55, PI * 2 - 0.55, 7)] },
  D: { w: 0.72, s: [[[0.08, 0], [0.08, 1], [0.3, 1], ...arc(0.3, 0.5, 0.36, 0.5, PI / 2, -PI / 2, 6), [0.08, 0]]] },
  E: { w: 0.6, s: [[[0.56, 1], [0.08, 1], [0.08, 0], [0.56, 0]], [[0.08, 0.52], [0.46, 0.52]]] },
  F: { w: 0.58, s: [[[0.54, 1], [0.08, 1], [0.08, 0]], [[0.08, 0.52], [0.44, 0.52]]] },
  G: { w: 0.74, s: [[...arc(0.4, 0.5, 0.34, 0.5, 0.55, PI * 2 - 0.15, 7), [0.74, 0.48], [0.42, 0.48]]] },
  H: { w: 0.68, s: [[[0.08, 0], [0.08, 1]], [[0.6, 0], [0.6, 1]], [[0.08, 0.5], [0.6, 0.5]]] },
  I: { w: 0.28, s: [[[0.14, 0], [0.14, 1]]] },
  J: { w: 0.56, s: [[[0.44, 1], [0.44, 0.26], ...arc(0.26, 0.26, 0.18, 0.26, 0, -PI, 4)]] },
  K: { w: 0.68, s: [[[0.08, 0], [0.08, 1]], [[0.62, 1], [0.08, 0.46]], [[0.24, 0.62], [0.64, 0]]] },
  L: { w: 0.56, s: [[[0.08, 1], [0.08, 0], [0.54, 0]]] },
  M: { w: 0.84, s: [[[0.08, 0], [0.08, 1], [0.42, 0.36], [0.76, 1], [0.76, 0]]] },
  N: { w: 0.7, s: [[[0.08, 0], [0.08, 1], [0.62, 0], [0.62, 1]]] },
  O: { w: 0.76, s: [arc(0.38, 0.5, 0.32, 0.5, 0, PI * 2, 8)] },
  P: { w: 0.68, s: [[[0.08, 0], [0.08, 1], [0.38, 1], ...arc(0.38, 0.74, 0.24, 0.26, PI / 2, -PI / 2, 5), [0.08, 0.48]]] },
  R: { w: 0.68, s: [[[0.08, 0], [0.08, 1], [0.38, 1], ...arc(0.38, 0.74, 0.24, 0.26, PI / 2, -PI / 2, 5), [0.08, 0.48]], [[0.36, 0.48], [0.64, 0]]] },
  S: { w: 0.66, s: [[...arc(0.34, 0.76, 0.26, 0.24, 0.35, PI * 1.5, 5), ...arc(0.34, 0.26, 0.28, 0.26, PI * 0.5, -PI * 0.9, 5)]] },
  T: { w: 0.66, s: [[[0.02, 1], [0.64, 1]], [[0.33, 1], [0.33, 0]]] },
  U: { w: 0.7, s: [[[0.08, 1], [0.08, 0.32], ...arc(0.35, 0.32, 0.27, 0.32, PI, PI * 2, 5), [0.62, 1]]] },
  V: { w: 0.72, s: [[[0.04, 1], [0.36, 0], [0.68, 1]]] },
  W: { w: 0.92, s: [[[0.04, 1], [0.24, 0], [0.46, 0.64], [0.68, 0], [0.88, 1]]] },
  X: { w: 0.68, s: [[[0.06, 1], [0.62, 0]], [[0.62, 1], [0.06, 0]]] },
  Y: { w: 0.68, s: [[[0.04, 1], [0.34, 0.48], [0.64, 1]], [[0.34, 0.48], [0.34, 0]]] },
  '-': { w: 0.46, s: [[[0.08, 0.48], [0.38, 0.48]]] },
  '!': { w: 0.26, s: [[[0.13, 1], [0.13, 0.3]], [[0.13, 0.08], [0.13, 0.01]]] },
  '.': { w: 0.24, s: [[[0.12, 0.06], [0.12, 0.01]]] },
  ' ': { w: 0.36, s: [] },
}

const GAP = 0.2
export const smoothTextW = (str: string, h: number): number => {
  const list = [...str.toUpperCase()]
  if (!list.length) return 0
  return list.reduce((sum, ch) => sum + (G[ch]?.w ?? 0.5) + GAP, -GAP) * h
}

/**
 * Draw rounded raised signage letters centred at (x, y, z) facing `face` ('Z' | 'z' | 'X' | 'x').
 * `h` is letter height in metres. Uses flat front ribbon quads + end caps so vertex count stays crisp and clean.
 */
export function signText(
  b: Smooth,
  m: Mat,
  str: string,
  x: number,
  y: number,
  z: number,
  h: number,
  face: 'x' | 'X' | 'z' | 'Z' = 'Z',
  o: Opt = {},
  weight = 0.16,
): void {
  const up = str.toUpperCase(), total = smoothTextW(up, h), r = h * weight * 0.5
  const sign = face < 'a' ? 1 : -1, isZ = face.toLowerCase() === 'z'
  const toWorld = (u: number, v: number, d = 0): V3 =>
    isZ ? [x + sign * u, y + v, z + sign * d] : [x + sign * d, y + v, z - sign * u]
  let cur = -total / 2
  const opt: Opt = { thin: true, upto: 1, ...o }
  const lod1Polys: { pts: V3[]; nor: V3[]; m: Mat; tone: number }[] = []
  let lo1: V3 = [Infinity, Infinity, Infinity], hi1: V3 = [-Infinity, -Infinity, -Infinity]
  const wantLod1 = (opt.upto ?? 2) >= 1 && !opt.far
  // Keep exact corners for angular letters (E, N, M, W, K); only thin dense circular arcs (> 6 pts) for lod1.
  const simplify = (pts2: Pt2[]): Pt2[] => {
    if (pts2.length <= 6) return pts2
    const step = 2, out: Pt2[] = [pts2[0]!]
    for (let k = step; k < pts2.length - 1; k += step) out.push(pts2[k]!)
    out.push(pts2[pts2.length - 1]!)
    return out
  }
  const nor: V3 = isZ ? [0, 0, sign] : [sign, 0, 0]
  const fixWinding = (pts: V3[]): V3[] => {
    const e1 = [pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1], pts[1]![2] - pts[0]![2]]
    const e2 = [pts[2]![0] - pts[0]![0], pts[2]![1] - pts[0]![1], pts[2]![2] - pts[0]![2]]
    const cx = e1[1]! * e2[2]! - e1[2]! * e2[1]!, cy = e1[2]! * e2[0]! - e1[0]! * e2[2]!, cz = e1[0]! * e2[1]! - e1[1]! * e2[0]!
    return cx * nor[0] + cy * nor[1] + cz * nor[2] < 0 ? [...pts].reverse() : pts
  }
  for (const ch of up) {
    const g = G[ch]
    if (!g) { cur += 0.5 * h; continue }
    for (const poly of g.s) {
      const emit = (pts2: Pt2[], o2: Opt, discs: boolean, batch?: typeof lod1Polys) => {
        for (let i = 0; i < pts2.length - 1; i++) {
          const a = pts2[i]!, c = pts2[i + 1]!
          const u0 = cur + a[0] * h, v0 = (a[1] - 0.5) * h
          const u1 = cur + c[0] * h, v1 = (c[1] - 0.5) * h
          const du = u1 - u0, dv = v1 - v0, l = Math.hypot(du, dv)
          if (l < 1e-4) continue
          const nu = (-dv / l) * r, nv = (du / l) * r
          const q: V3[] = [
            toWorld(u0 - nu, v0 - nv, 0.042),
            toWorld(u1 - nu, v1 - nv, 0.042),
            toWorld(u1 + nu, v1 + nv, 0.042),
            toWorld(u0 + nu, v0 + nv, 0.042),
          ]
          if (batch) {
            const fixed = fixWinding(q)
            batch.push({ pts: fixed, nor: fixed.map(() => nor), m, tone: 0.5 })
            for (const pt of fixed) for (let k = 0; k < 3; k++) { lo1[k] = Math.min(lo1[k]!, pt[k]!); hi1[k] = Math.max(hi1[k]!, pt[k]!) }
          } else {
            pushFace(b, m, q, nor, o2)
            if (discs) {
              if (i === 0) pushDisc(b, m, u0, v0, r, toWorld, nor, o2)
              pushDisc(b, m, u1, v1, r, toWorld, nor, o2)
            }
          }
        }
      }
      if (wantLod1) {
        emit(poly, { ...opt, upto: 0 }, true)
        emit(simplify(poly), opt, false, lod1Polys)
      } else {
        emit(poly, opt, !opt.far && (opt.upto ?? 2) === 0)
      }
    }
    cur += (g.w + GAP) * h
  }
  // Emit the whole lod1 line as ONE atomic shape: either the complete readable word appears, or none of it does.
  if (lod1Polys.length) {
    const d = [hi1[0] - lo1[0], hi1[1] - lo1[1], hi1[2] - lo1[2]].sort((a, z) => z - a)
    b.shapes.push({
      polys: () => lod1Polys,
      inside: () => false,
      lo: lo1, hi: hi1, m, o: { ...opt, thin: true, from: 1, upto: 1 }, area: d[0]! * d[1]! + 0.01,
    })
  }
}

function pushFace(b: Smooth, m: Mat, pts: V3[], nor: V3, o: Opt): void {
  const lo: V3 = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.min(...pts.map((p) => p[2]))]
  const hi: V3 = [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[2]))]
  // Ensure winding matches outward normal
  const e1 = [pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1], pts[1]![2] - pts[0]![2]]
  const e2 = [pts[2]![0] - pts[0]![0], pts[2]![1] - pts[0]![1], pts[2]![2] - pts[0]![2]]
  const cx = e1[1]! * e2[2]! - e1[2]! * e2[1]!, cy = e1[2]! * e2[0]! - e1[0]! * e2[2]!, cz = e1[0]! * e2[1]! - e1[1]! * e2[0]!
  const fixed = cx * nor[0] + cy * nor[1] + cz * nor[2] < 0 ? [...pts].reverse() : pts
  const d = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]].sort((a, z) => z - a)
  b.shapes.push({
    polys: () => [{ pts: fixed, nor: fixed.map(() => nor), m, tone: 0.5 }],
    inside: () => false,
    lo, hi, m, o: { thin: true, ...o }, area: d[0]! * d[1]! + 0.01,
  })
}

function pushDisc(b: Smooth, m: Mat, u: number, v: number, r: number, toWorld: (u: number, v: number, d?: number) => V3, nor: V3, o: Opt): void {
  const n = 6
  const pts: V3[] = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * PI * 2
    return toWorld(u + Math.cos(a) * r, v + Math.sin(a) * r, 0.042)
  })
  pushFace(b, m, pts, nor, o)
}
