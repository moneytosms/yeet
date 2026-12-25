// Sandstone: smoother arches, smooth-shaded organic boulders and spires, and bevelled mine roof lids.
import { archAt, CANYON_PROPS, type CanyonPropId } from '../../../src/shared/props/canyon.ts'
import type { Smooth, V3 } from '../../smooth.ts'
import { cappedSmooth, flags, hash, noise, plankDryX, rock, rockTop, timber, type Mat } from './lib.ts'

/** Unit icosphere cache for smooth-normal sandstone boulders (zero polygonal facets from 3 m!). */
interface Ico { pts: V3[]; tris: [number, number, number][] }
const icoCache = new Map<number, Ico>()
const unit3 = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
function ico(n: number): Ico {
  let g = icoCache.get(n)
  if (g) return g
  if (!n) {
    const t = (1 + Math.sqrt(5)) / 2
    g = {
      pts: ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(unit3),
      tris: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]],
    }
  } else {
    const prev = ico(n - 1), pts = [...prev.pts], map = new Map<string, number>(), tris: [number, number, number][] = []
    const mid = (a: number, b: number) => {
      const k = a < b ? `${a},${b}` : `${b},${a}`
      let i = map.get(k)
      if (i === undefined) {
        i = pts.length
        pts.push(unit3([(pts[a]![0] + pts[b]![0]) / 2, (pts[a]![1] + pts[b]![1]) / 2, (pts[a]![2] + pts[b]![2]) / 2]))
        map.set(k, i)
      }
      return i
    }
    for (const [a, b, c] of prev.tris) {
      const x = mid(a, b), y = mid(b, c), z = mid(c, a)
      tris.push([a, x, z], [b, y, x], [c, z, y], [x, y, z])
    }
    g = { pts, tris }
  }
  icoCache.set(n, g)
  return g
}

/** Organic sandstone rock with AVERAGED smooth vertex normals so light wraps smoothly with zero harsh polygon outline. */
function smoothRock(
  b: Smooth,
  m: Mat,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  o: { seed?: number; square?: number; rough?: number; band?: number; cap?: Mat; n?: number; keep?: boolean; upto?: 0 | 1 | 2 } = {},
): void {
  const c: V3 = [x, y + h / 2, z], R: V3 = [w / 2, h / 2, d / 2]
  const sq = o.square ?? 0.58, seed = o.seed ?? 1, rough = o.rough ?? 0.13, band = o.band ?? 0.45
  const place = (p: V3): V3 => {
    const cube = Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]))
    const k = 1 - sq + sq / cube
    const j = 1 - rough * noise(p[0] * 1.7 + 9, p[1] * 1.7 + 9, p[2] * 1.7 + 9, seed) - rough * 0.45 * noise(p[0] * 3.8 + 9, p[1] * 3.8 + 9, p[2] * 3.8 + 9, seed + 1)
    return [0, 1, 2].map((a) => c[a]! + Math.max(-1, Math.min(1, p[a]! * k * j * (1 + rough * 0.55))) * R[a]!) as V3
  }
  const lo: V3 = [c[0] - R[0], c[1] - R[1], c[2] - R[2]]
  const hi: V3 = [c[0] + R[0], c[1] + R[1], c[2] + R[2]]
  const build = (level: number) => {
    const sub = Math.max(0, (o.n ?? 2) - level)
    const g = ico(sub), pts = g.pts.map(place)
    const nrm: V3[] = pts.map(() => [0, 0, 0])
    const faceN: V3[] = []
    for (const [a, e, f] of g.tris) {
      const p0 = pts[a]!, p1 = pts[e]!, p2 = pts[f]!
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2]
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2]
      const fn: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      faceN.push(unit3(fn))
      for (const i of [a, e, f]) { nrm[i]![0] += fn[0]; nrm[i]![1] += fn[1]; nrm[i]![2] += fn[2] }
    }
    const smoothN = nrm.map(unit3)
    return g.tris.map(([a, e, f], idx) => {
      const q: V3[] = [pts[a]!, pts[e]!, pts[f]!]
      const fn = faceN[idx]!
      const my = (q[0]![1] + q[1]![1] + q[2]![1]) / 3
      return {
        pts: q,
        nor: [smoothN[a]!, smoothN[e]!, smoothN[f]!],
        m: o.cap && fn[1] > 0.72 ? o.cap : m,
        tone: hash(Math.floor((my + noise(q[0]![0] / 2, 0, q[0]![2] / 2, seed) * 0.35) / band), 3, 0, seed),
      }
    })
  }
  const sz = [w, h, d].sort((a, z) => z - a)
  b.shapes.push({
    polys: (l) => build(l),
    inside: (p) => { const q = [0, 1, 2].map((k) => Math.abs((p[k]! - c[k]!) / R[k]!)); return Math.max(...q) < 0.92 && Math.hypot(...q) < 1 + sq * 0.55 },
    lo, hi, box: { c, h: R, m: null }, m, o: { keep: o.keep, upto: o.upto }, area: sz[0]! * sz[1]! + sz[1]! * sz[2]!,
  })
}

const lid = (id: CanyonPropId) => (b: Smooth) => {
  const S = CANYON_PROPS[id].solid, hole = S.length > 1, len = CANYON_PROPS[id].size[2]
  for (const [x, , z, w, , d] of S) {
    b.box(rock, x, 0.1, z, w, 5.18, d, { r: 0, boards: ['y', 0.62], keep: true })
      .box(plankDryX, x, 0, z, w, 0.12, d, { r: 0, boards: ['z', 0.44], upto: 1 })
      .box(flags, x, 5.27, z, w, 0.13, d, { r: 0, keep: true })
  }
  for (let i = 0; i < 4; i++) for (let k = 0; k < Math.floor(len / 1.6); k++) {
    const x = -3.5 + 7 * (i + 0.5) / 4 + (k % 2 ? 0.4 : -0.4), z = -len / 2 + (k + 0.5) * 1.6
    if (!hole || Math.abs(x) > 1.95 || Math.abs(z) > 1.85) if (Math.abs(x) < 2.68) b.box(flags, x, 5.35, z, 1.66, 0.055, 1.52, { r: 0.02, upto: 0, tone: hash(i, k, 3) })
  }
  for (let z = -len / 2 + 1; z < len / 2; z += 2) for (const [x, w] of hole && Math.abs(z) < 1.2 ? [[-2.2, 2.3], [2.2, 2.3]] as const : [[0, 6.9]] as const) b.box(timber, x, -0.1, z, w, 0.14, 0.34, { r: 0.03, upto: 1 })
  if (hole) for (const s of [-1, 1]) b.box(timber, s * 1.08, 5.2, 0, 0.18, 0.24, 2.3, { r: 0.03, upto: 1 }).box(timber, 0, 5.2, s * 1.08, 2.3, 0.24, 0.18, { r: 0.03, upto: 1 })
}

const arch = (b: Smooth) => {
  // Smoother 36-segment arch span with dressed sandstone flank beds
  const n = 36
  for (let i = 0; i < n; i++) {
    const z0 = (i / n) * 22 - 11, z1 = ((i + 1) / n) * 22 - 11
    const a = archAt(i / n), c = archAt((i + 1) / n), mid = archAt((i + 0.5) / n)
    const wob = (k: number) => (noise(i / 4.5, k, 2, 41) - 0.5) * 0.14
    b.prism(rock, 'x', -mid.half + 0.12 + wob(1), mid.half - 0.12 + wob(4), [[z0, a.low], [z1, c.low], [z1, c.top - 0.1], [z0, a.top - 0.1]], { upto: 0 })
    b.prism(rockTop, 'x', -mid.half + 0.28, mid.half - 0.28, [[z0, a.top - 0.14], [z1, c.top - 0.14], [z1, c.top], [z0, a.top]], { upto: 0 })
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const h = mid.top - mid.low, y = mid.low + h * (0.16 + k * 0.44)
      if (hash(i, k, s) > 0.35) b.box(rock, s * (mid.half - 0.16), y, (z0 + z1) / 2, 0.4, h * 0.22, 0.72, { r: 0.07, upto: 0, tone: hash(k, 7) })
    }
  }
  // From afar fewer, longer slices: as many as the triangle count allows, so that none is left out and the two halves still meet.
  for (const [n, lid, o] of [[18, 0.1, { from: 1, upto: 1, keep: true }], [12, 0, { far: true }]] as const) for (let i = 0; i < n; i++) {
    const z0 = (i / n) * 22 - 11, z1 = ((i + 1) / n) * 22 - 11, a = archAt(i / n), c = archAt((i + 1) / n), half = archAt((i + 0.5) / n).half
    b.prism(rock, 'x', -half, half, [[z0, a.low], [z1, c.low], [z1, c.top - lid], [z0, a.top - lid]], o)
    if (lid) b.prism(rockTop, 'x', -half + 0.16, half - 0.16, [[z0, a.top - 0.14], [z1, c.top - 0.14], [z1, c.top], [z0, a.top]], o)
  }
}

const boulder = (b: Smooth) => {
  smoothRock(b, rock, 0, -0.15, 0, 3.55, 2.45, 3.1, { n: 2, seed: 7, square: 0.6, rough: 0.12, band: 0.45, cap: rockTop, keep: true })
  smoothRock(b, rock, 1.35, -0.1, 1.1, 0.85, 0.62, 0.85, { n: 1, seed: 3, upto: 0 })
}

const hoodoo = (b: Smooth) => {
  smoothRock(b, rock, 0, -0.18, 0, 3.1, 2.1, 3.1, { n: 2, seed: 12, square: 0.5, rough: 0.1, band: 0.4, keep: true })
  smoothRock(b, rock, 0, 1, 0, 2.2, 4.6, 2.2, { n: 2, seed: 15, square: 0.62, rough: 0.1, band: 0.35, keep: true, upto: 1 })
  b.box(rock, 0, 1.2, 0, 1.9, 4, 1.9, { r: 0, far: true })
  smoothRock(b, rock, 0, 4.85, 0, 3.52, 2.08, 3.36, { n: 2, seed: 21, square: 0.63, rough: 0.08, band: 0.4, cap: rockTop, keep: true })
  smoothRock(b, rock, 0.1, 6.5, 0.1, 1.5, 0.85, 1.3, { n: 1, seed: 24, square: 0.5, cap: rockTop, upto: 1 })
}

export const ROCKS = {
  mine_cap: cappedSmooth('mine_cap', lid('mine_cap'), { ground: false, tol: 0.2 }),
  mine_cap_short: cappedSmooth('mine_cap_short', lid('mine_cap_short'), { ground: false, tol: 0.2 }),
  mine_cap_hole: cappedSmooth('mine_cap_hole', lid('mine_cap_hole'), { ground: false, tol: 0.2 }),
  arch_half: cappedSmooth('arch_half', arch, { ground: false, tol: 0.2 }),
  boulder: cappedSmooth('boulder', boulder),
  hoodoo: cappedSmooth('hoodoo', hoodoo),
}
