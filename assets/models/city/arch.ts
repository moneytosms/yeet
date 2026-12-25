// Upgraded city architecture built on bevel.ts without modifying rooms.ts or bevel.ts.
// Carefully budgeted: crisp bevels & curved silhouettes on level 0, zero bloat on .lod1 / .lod2.
import type { Part as Solid } from '../../../src/shared/props/def.ts'
import { pieces, THICK, topOf, type Plan, type Wall } from '../../../src/shared/props/plan.ts'
import type { P3, Skin, Smooth } from '../../bevel.ts'
import { hash, type Mat } from '../../voxel.ts'
import { FURN, glow, type Coat } from '../rooms.ts'
import { c } from './kit.ts'

/** Draws in the space of a wall: x along it, z out of its outer face, y up. */
function on(s: Smooth, w: Wall, side: 1 | -1, draw: (x: (u: number) => number) => void): void {
  const half = (w.t ?? THICK) / 2, y = w.y ?? 0
  if (w.z !== undefined) s.at(0, y, w.z + side * half, side > 0 ? 0 : 180, () => draw((u) => u * side))
  else s.at(w.x! + side * half, y, 0, side > 0 ? 90 : -90, () => draw((u) => -u * side))
}

/** Curved striped awning with solid side caps, scalloped valance and angled support brackets. */
function curvedAwning(s: Smooth, cx: number, top: number, W: number, proj: number, drop: number, a: Mat, b: Mat): void {
  const stripes = Math.max(3, Math.round(W / 0.56) | 1), sw = W / stripes
  const segs = 4
  const pt = (t: number): [number, number] => {
    const ang = (t * Math.PI) / 2
    return [proj * Math.sin(ang), top + drop * Math.cos(ang)]
  }
  for (let i = 0; i < stripes; i++) {
    const x0 = cx - W / 2 + i * sw, x1 = x0 + sw, m = i % 2 ? b : a
    for (let k = 0; k < segs; k++) {
      const [z0, y0] = pt(k / segs), [z1, y1] = pt((k + 1) / segs)
      s.sheet(m, [[x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0]])
    }
    const valH = 0.2
    s.sheet(m, [[x0, top - valH, proj], [x1, top - valH, proj], [x1, top, proj], [x0, top, proj]])
    s.sheet(m, [[x0, top - valH, proj], [(x0 + x1) / 2, top - valH - 0.08, proj], [x1, top - valH, proj]])
  }
  for (const side of [-1, 1]) {
    const sx = cx + side * (W / 2)
    for (let k = 0; k < segs; k++) {
      const [z0, y0] = pt(k / segs), [z1, y1] = pt((k + 1) / segs)
      s.sheet(a, [[sx, top, 0.01], [sx, y0, z0], [sx, y1, z1]])
    }
  }
  const off = W / 2 - 0.14
  for (const side of [-1, 1]) {
    const bx = cx + side * off
    s.tube(c.dark, [[bx, top - 0.42, 0.02], [bx, top, proj - 0.04]], 0.028, 5)
  }
  s.tube(c.steel, [[cx - W / 2, top, proj - 0.02], [cx + W / 2, top, proj - 0.02]], 0.024, 5)
}

/** A closed window with recessed glass, frame, sloped sill with corbels, mullions and slatted blind. */
export function cityBlind(s: Smooth, x: number, y: number, w: number, h: number, coat: Pick<Coat, 'frame' | 'glass'>, seed: number): void {
  const lit = coat.glass[Math.floor(hash(seed, Math.round(x * 10), Math.round(y * 10)) * coat.glass.length)]!
  s.face(lit, [[x - w / 2, y, 0.025], [x + w / 2, y, 0.025], [x + w / 2, y + h, 0.025], [x - w / 2, y + h, 0.025]])
  s.mid(() => {
    for (const e of [-1, 1]) s.box(coat.frame, x + e * (w / 2), y, 0.04, 0.11, h, 0.09, 0, { skip: 'zyY' })
    s.box(coat.frame, x, y - 0.08, 0.065, w + 0.3, 0.1, 0.14, 0, { skip: 'z' })
    s.box(coat.frame, x, y + h - 0.02, 0.045, w + 0.22, 0.12, 0.11, 0, { skip: 'z' })
  })
  s.near(() => {
    s.box(coat.frame, x, y, 0.045, 0.05, h, 0.04, 0, { skip: 'z' })
    s.box(coat.frame, x, y + h * 0.56, 0.045, w, 0.05, 0.04, 0, { skip: 'z' })
    const rows = 5, q = h / rows
    for (let n = 0; n < rows; n++) {
      s.face(lit, [[x - w / 2 + 0.05, y + n * q, 0.048], [x + w / 2 - 0.05, y + n * q, 0.048], [x + w / 2 - 0.05, y + n * q + q * 0.85, 0.032], [x - w / 2 + 0.05, y + n * q + q * 0.85, 0.032]], undefined, 0.92)
    }
    for (const e of [-1, 1]) s.box(coat.frame, x + e * (w / 2 - 0.16), y - 0.2, 0.055, 0.12, 0.13, 0.09, 0, { skip: 'z' })
  })
}

function sconce(s: Smooth, x: number, y: number, z: number): void {
  s.near(() => {
    s.box(c.dark, x, y - 0.08, z + 0.02, 0.14, 0.24, 0.04, 0, { skip: 'z' })
    s.box(c.dark, x, y + 0.14, z + 0.07, 0.18, 0.05, 0.14, 0)
    s.box(glow.warm, x, y - 0.04, z + 0.07, 0.11, 0.18, 0.1, 0)
  })
}

function shutter(s: Smooth, m: Mat, x: number, y: number, w: number, h: number): void {
  s.mid(() => s.box(m, x, y, 0.045, w, h, 0.06, 0, { skip: 'z' }))
  s.near(() => {
    for (const fy of [y, y + h - 0.1]) s.box(m, x, fy, 0.075, w + 0.01, 0.09, 0.03, 0, { skip: 'z', tone: 1.06 })
    const n = 6, q = (h - 0.2) / n
    for (let i = 0; i < n; i++) {
      const v = y + 0.1 + i * q
      s.face(m, [[x - w / 2 + 0.06, v, 0.1], [x + w / 2 - 0.06, v, 0.1], [x + w / 2 - 0.06, v + q * 0.72, 0.078], [x - w / 2 + 0.06, v + q * 0.72, 0.078]], undefined, 1.14)
    }
    for (const hy of [y + 0.24, y + h - 0.28]) s.box(c.dark, x - Math.sign(x) * (w / 2 - 0.02), hy, 0.088, 0.1, 0.04, 0.02, 0, { skip: 'z' })
  })
}

export function cityWall(s: Smooth, w: Wall, coat: Coat, awnings = false): void {
  const t = w.t ?? THICK, out = w.out, lo = w.z !== undefined ? 'z' : 'x', hi = lo.toUpperCase()
  const skin: Skin = { all: coat.trim, [lo]: out === -1 ? coat.wall : coat.inner, [hi]: out === 1 ? coat.wall : coat.inner }
  for (const p of pieces(w)) s.box(skin, ...p)
  const gaps = w.gaps ?? []
  s.mid(() => {
    for (const g of gaps) {
      const top = topOf(g), low = g.sill ?? 0, D = t + (out ? 0.1 : 0.08), y = w.y ?? 0
      const put = (m: Mat, u: number, v: number, wide: number, tall: number, deep = D, skip = '') =>
        w.z !== undefined ? s.box(m, u, y + v, w.z, wide, tall, deep, 0, { skip }) : s.box(m, w.x!, y + v, u, deep, tall, wide, 0, { skip })
      for (const e of [-1, 1]) put(coat.frame, g.at + e * (g.w / 2), low, 0.14, top - low)
      put(coat.frame, g.at, top - 0.03, g.w + 0.26, 0.15, D + 0.02)
      s.near(() => put(coat.frame, g.at, top + 0.1, g.w + 0.34, 0.07, D + 0.06))
      if (g.sill !== undefined) {
        put(coat.frame, g.at, low - 0.07, g.w + 0.3, 0.11, D + 0.1)
        s.near(() => {
          for (const e of [-1, 1]) put(coat.frame, g.at + e * (g.w / 2 - 0.14), low - 0.2, 0.12, 0.14, D + 0.04)
        })
      } else if (g.look !== 'roller') {
        s.near(() => put(c.steel, g.at, low, g.w + 0.08, 0.04, t + 0.08))
      }
      if (g.w > 2.8 && g.look !== 'roller') s.near(() => {
        put(coat.frame, g.at, top - 0.36, g.w, 0.055, 0.075)
        const count = g.w > 4.2 ? 2 : 1
        for (let k = 1; k <= count; k++) {
          put(coat.frame, g.at - g.w / 2 + (g.w * k) / (count + 1), top - 0.34, 0.065, 0.32, 0.075)
        }
      })
      if (g.look === 'roller') {
        put(c.steel, g.at, top - 0.32, g.w + 0.12, 0.34, 0.2)
        s.near(() => {
          for (let n = 0; n < 3; n++) put(c.trim, g.at, top - 0.27 + n * 0.1, g.w + 0.04, 0.025, 0.23)
          for (const e of [-1, 1]) put(c.steel, g.at + e * (g.w / 2 + 0.04), low, 0.09, top - low, 0.14)
        })
      }
    }
  })

  if (out) {
    on(s, w, out, (X) => {
      const foot = 0.75, doors = gaps.filter((g) => (g.sill ?? 0) < foot).sort((a, b) => a.at - b.at)
      let from = w.from
      const band = (a: number, b: number) => {
        if (b - a > 0.3) {
          s.box(coat.foot, X((a + b) / 2), 0, 0.02, b - a, foot, 0.045, 0, { skip: 'zy' })
          s.near(() => s.box(coat.foot, X((a + b) / 2), foot - 0.035, 0.038, b - a, 0.08, 0.07, 0, { skip: 'zy', tone: 1.12 }))
        }
      }
      for (const g of doors) { band(from, g.at - g.w / 2 - 0.07); from = g.at + g.w / 2 + 0.07 }
      band(from, w.to)
      for (const g of gaps) {
        const room = (e: number) => {
          const edge = g.at + e * (g.w / 2 + 0.75)
          return edge > w.from + 0.2 && edge < w.to - 0.2 && !gaps.some((o) => o !== g && Math.abs(edge - o.at) < o.w / 2 + 0.05)
        }
        if (coat.shutter && g.sill !== undefined && g.w < 2.6) for (const e of [-1, 1]) if (room(e)) {
          shutter(s, coat.shutter, X(g.at + e * (g.w / 2 + 0.42)), g.sill + 0.02, 0.62, topOf(g) - g.sill - 0.04)
        }
        if (awnings && coat.awning && g.sill === undefined && g.look !== 'roller') {
          s.mid(() => {
            const top = topOf(g) + 0.14, W = g.w + 0.72
            if (s.level === 0) curvedAwning(s, X(g.at), top, W, 0.8, 0.42, coat.awning![0], coat.awning![1])
            else {
              const n = Math.max(3, Math.round(g.w / 0.55) | 1), q = W / n
              for (let i = 0; i < n; i++) {
                const a = X(g.at) - W / 2 + i * q, m = coat.awning![i % 2]!
                s.sheet(m, [[a, top, 0.82], [a + q, top, 0.82], [a + q, top + 0.42, 0.03], [a, top + 0.42, 0.03]])
              }
            }
          })
          if (room(1)) sconce(s, X(g.at + g.w / 2 + 0.34), 1.9, 0.02)
        }
      }
      for (const [n, b] of (w.blind ?? []).entries()) cityBlind(s, X(b.at), b.y, b.w, b.h, coat, n + Math.round(w.from * 3))
    })
    on(s, w, -out as 1 | -1, (X) => s.near(() => {
      const strip = (a: number, b: number) => {
        const len = b - a
        if (len < 0.4) return
        const cx = X((a + b) / 2)
        s.box(coat.dado, cx, 0, 0.015, len, 0.3, 0.03, 0, { skip: 'zxXy' })
        s.box(coat.trim, cx, 1.02, 0.016, len, 0.055, 0.03, 0, { skip: 'zxXy' })
      }
      let from = w.from + 0.22
      for (const g of [...gaps].sort((a, b) => a.at - b.at)) {
        if (g.sill === undefined) { strip(from, g.at - g.w / 2 - 0.08); from = g.at + g.w / 2 + 0.08 }
      }
      strip(from, w.to - 0.22)
    }))
  }
}

function tiles(s: Smooth, [cx, y, cz, w, h, d]: Solid, [a, b]: [Mat, Mat], size = 3.5): void {
  const top = y + h, x0 = cx - w / 2, z0 = cz - d / 2
  if (s.level) { s.face(a, [[x0, top, z0 + d], [x0 + w, top, z0 + d], [x0 + w, top, z0], [x0, top, z0]]); return }
  const cuts = (from: number, to: number) => { const out = [from]; for (let v = Math.ceil(from / size + 0.02) * size; v < to - 0.02; v += size) out.push(v); return [...out, to] }
  const X = cuts(x0, x0 + w), Z = cuts(z0, z0 + d)
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
    const m = (Math.floor((X[i]! + 0.01) / size) + Math.floor((Z[j]! + 0.01) / size)) & 1 ? a : b
    s.face(m, [[X[i]!, top, Z[j + 1]!], [X[i + 1]!, top, Z[j + 1]!], [X[i + 1]!, top, Z[j]!], [X[i]!, top, Z[j]!]])
  }
}

/** Balcony railing with round balusters, bevelled handrail, bottom bar and sturdy posts. */
export function cityRail(s: Smooth, [x, y, z, w, h, d]: Solid, m: Mat): void {
  const alongX = w > d, L = alongX ? w : d, t = Math.min(w, d)
  s.box(m, x, y + h - 0.09, z, w, 0.09, d, s.level ? 0 : 0.025)
  if (s.level) {
    s.box(m, x, y, z, alongX ? w : t * 0.45, h - 0.09, alongX ? t * 0.45 : d, 0, { tone: 0.92 })
    return
  }
  s.box(m, x, y + 0.08, z, alongX ? w : 0.06, 0.055, alongX ? 0.06 : d, 0)
  const posts = Math.max(2, Math.round(L / 2.2) + 1)
  for (let i = 0; i < posts; i++) {
    const u = -L / 2 + 0.07 + (i * (L - 0.14)) / Math.max(1, posts - 1)
    s.box(m, x + (alongX ? u : 0), y, z + (alongX ? 0 : u), alongX ? 0.1 : t * 0.9, h - 0.06, alongX ? t * 0.9 : 0.1, 0)
  }
  s.near(() => {
    const count = Math.max(3, Math.round(L / 0.65))
    for (let i = 1; i < count; i++) {
      const u = -L / 2 + (i * L) / count
      const bx = x + (alongX ? u : 0), bz = z + (alongX ? 0 : u)
      s.tube(c.dark, [[bx, y + 0.12, bz], [bx, y + h - 0.09, bz]], 0.024, 5)
    }
  })
}

export function cityLamp(s: Smooth, x: number, y: number, z: number, w = 2.2, d = 0.42): void {
  s.box(FURN.white, x, y - 0.06, z, w + 0.14, 0.07, d + 0.14, 0)
  s.box(glow.warm, x, y - 0.115, z, w, 0.06, d, 0)
  s.near(() => {
    for (const u of [-w * 0.32, w * 0.32]) s.box(c.steel, x + u, y - 0.122, z, 0.03, 0.015, d + 0.02, 0)
  })
}

export function cityBuilding(s: Smooth, p: Plan, coat: Coat): void {
  const outer = p.walls.filter((w) => w.out)
  const X = Math.max(...outer.map((w) => w.x !== undefined ? Math.abs(w.x) + (w.t ?? THICK) / 2 : Math.max(Math.abs(w.from), Math.abs(w.to))))
  const Z = Math.max(...outer.map((w) => w.z !== undefined ? Math.abs(w.z) + (w.t ?? THICK) / 2 : 0))
  for (const w of p.walls) cityWall(s, w, coat, p.awnings)
  for (const q of p.floors) {
    const [x, y, z, w, h, d] = q, deep = y < 0.5
    s.box({ all: coat.trim, y: coat.ceiling }, ...q, 0, { skip: deep && y > -0.31 && h > 0.4 ? 'yY' : 'Y' })
    tiles(s, q, coat.floor)
    if (!deep) s.mid(() => {
      const t = 0.09
      const addEdge = (ex: number, ez: number, ew: number, ed: number, alongX: boolean) => {
        s.box(coat.trim, ex, y - 0.04, ez, ew, h, ed, 0)
        s.near(() => {
          s.box(coat.trim, ex, y + h - 0.13, ez, ew + (alongX ? 0.04 : 0.06), 0.11, ed + (alongX ? 0.06 : 0.04), 0, { tone: 1.08 })
          const span = alongX ? ew : ed, step = span > 20 ? 3.2 : 2.2, count = Math.max(2, Math.floor(span / step))
          for (let i = 1; i < count; i++) {
            const u = -span / 2 + (span * i) / count
            s.box(coat.trim, ex + (alongX ? u : 0), y - 0.14, ez + (alongX ? 0 : u), alongX ? 0.14 : ew + 0.02, 0.11, alongX ? ed + 0.02 : 0.14, 0, { tone: 0.92 })
          }
        })
      }
      if (z + d / 2 > Z - 0.3) addEdge(x, z + d / 2 + 0.02, w + 0.08, t, true)
      if (z - d / 2 < -Z + 0.3) addEdge(x, z - d / 2 - 0.02, w + 0.08, t, true)
      if (x + w / 2 > X - 0.3) addEdge(x + w / 2 + 0.02, z, t, d + 0.08, false)
      if (x - w / 2 < -X + 0.3) addEdge(x - w / 2 - 0.02, z, t, d + 0.08, false)
    })
  }
  if (s.level === 2) {
    for (const [x, y, z, w, h, d] of p.steps?.filter((_, n) => n % 2) ?? []) s.box(coat.step, x, y, z, w, h, d, 0, { skip: 'yxzZ' })
  } else {
    const steps = p.steps ?? []
    for (const [x, y, z, w, h, d] of steps) {
      const alongX = w < d, lip = s.level ? 0 : 0.06
      s.box(coat.step, x, s.level ? y : y + h - 0.16, z, w + (alongX ? lip : 0), s.level ? h : 0.16, d + (alongX ? 0 : lip))
      if (!s.level) s.box(coat.trim, x, y, z, w, h - 0.16, d, 0, { tone: 0.9 })
    }
    if (steps.length >= 2) s.near(() => {
      const a = steps[0]!, b = steps[steps.length - 1]!
      if (a[3] < a[5]) {
        const zSide = a[2] + a[5] / 2 - 0.08
        const y0 = Math.min(4.05, a[1] + a[4] + 0.65), y1 = Math.min(4.05, b[1] + b[4] + 0.55)
        s.tube(c.dark, [[a[0], a[1] + 0.1, zSide], [b[0], b[1] + 0.1, zSide]], 0.06, 5)
        s.tube(c.steel, [[a[0], y0, zSide], [b[0], y1, zSide]], 0.032, 5)
        for (const [st, ty] of [[a, y0], [b, y1]] as const) {
          s.tube(c.dark, [[st[0], st[1] + st[4], zSide], [st[0], ty, zSide]], 0.028, 5)
        }
      }
    })
  }
  for (const q of p.posts ?? []) {
    const [x, y, z, w, h, d] = q
    s.box(coat.post, x, y, z, w, h, d, 0.05)
    s.mid(() => {
      s.box(coat.trim, x, y, z, w + 0.12, 0.28, d + 0.12, 0)
      s.box(coat.trim, x, y + h - 0.24, z, w + 0.12, 0.24, d + 0.12, 0)
    })
  }
  for (const q of p.rails ?? []) cityRail(s, q, coat.rail)
  if (!coat.bare) {
    const h = Math.max(...outer.map((w) => (w.y ?? 0) + w.h)), low = Math.min(...outer.map((w) => w.y ?? 0))
    s.mid(() => {
      for (const i of [-1, 1]) for (const j of [-1, 1]) {
        if (outer.some((w) => w.z !== undefined && Math.sign(w.z) === j && (i < 0 ? w.from : w.to) * i > X - 0.6 && Math.abs(w.z) > Z - 0.5)) {
          const px = i * (X - 0.2), pz = j * (Z - 0.2)
          s.box(coat.trim, px, low, pz, 0.5, h - low, 0.5, s.level ? 0 : 0.03)
          s.near(() => {
            s.box(coat.foot, px, low, pz, 0.58, 0.65, 0.58, 0)
            s.box(coat.trim, px, h - 0.26, pz, 0.6, 0.26, 0.6, 0, { tone: 1.08 })
          })
        }
      }
    })
  }
  s.near(() => {
    const beamY = 3.44
    if (p.size[0] <= 16) {
      for (const bx of [-3.5, 3.5]) s.box(coat.trim, bx, beamY, 1.2, 0.16, 0.16, 10.6, 0, { tone: 0.92 })
    } else {
      for (const bx of [-8, 0, 8]) s.box(coat.trim, bx, beamY, 1.5, 0.22, 0.18, 26, 0, { tone: 0.92 })
    }
  })
}

export function wallArt(s: Smooth, bg: Mat, a: Mat, b: Mat, x: number, y: number, z: number, yaw: number, w = 1.2, h = 0.95): void {
  s.near(() => s.at(x, y, z, yaw, () => {
    s.box(c.woodPale, 0, 0, 0.03, w, h, 0.06, 0.015)
    s.box(c.paper, 0, 0.07, 0.052, w - 0.14, h - 0.14, 0.025, 0)
    s.box(bg, 0, 0.13, 0.065, w - 0.26, h - 0.26, 0.015, 0)
    s.ball(a, -w * 0.12, h * 0.56, 0.072, w * 0.16, h * 0.18, 8)
    s.box(b, w * 0.14, h * 0.24, 0.074, w * 0.26, h * 0.34, 0.01, 0)
  }))
}

export function wallShelf(s: Smooth, x: number, y: number, z: number, yaw: number, w = 1.8): void {
  s.near(() => s.at(x, y, z, yaw, () => {
    s.box(c.woodPale, 0, 0, 0.13, w, 0.06, 0.24, 0)
    for (const bx of [-w * 0.38, w * 0.38]) s.box(c.dark, bx, -0.14, 0.09, 0.05, 0.15, 0.16, 0)
    const colors = [c.coralFlat, c.mintFlat, c.amberPaint, c.paper, c.brick]
    for (let i = 0; i < 3; i++) s.box(colors[i % 5]!, -w * 0.32 + i * 0.12, 0.06, 0.13, 0.09, 0.24 + (i % 2) * 0.06, 0.18, 0)
    s.can(c.mintFlat, w * 0.18, 0.06, 0.14, 0.065, 0.19, 8, 0.05)
    s.can(c.coralFlat, w * 0.34, 0.06, 0.14, 0.055, 0.13, 8)
  }))
}

export function wovenRug(s: Smooth, m: Mat, edge: Mat, x: number, z: number, w: number, d: number, y = 0): void {
  s.mid(() => {
    s.box(edge, x, y + 0.004, z, w, 0.018, d, 0, { ghost: true, skip: 'y' })
    s.box(m, x, y + 0.012, z, w - 0.34, 0.018, d - 0.34, 0, { ghost: true, skip: 'y' })
  })
  s.near(() => {
    s.box(edge, x, y + 0.018, z, w - 0.72, 0.016, d - 0.72, 0, { ghost: true, skip: 'y' })
    s.box(m, x, y + 0.022, z, w - 0.94, 0.016, d - 0.94, 0, { ghost: true, skip: 'y' })
  })
}

export function wallAC(s: Smooth, x: number, y: number, z: number, yaw: number): void {
  s.near(() => s.at(x, y, z, yaw, () => {
    s.box(c.greyPale, 0, 0, 0.055, 0.92, 0.62, 0.11, 0.02)
    s.at(-0.18, 0.31, 0.115, 0, () => s.can(c.dark, 0, 0, 0, 0.22, 0.02, 10), 90)
    for (let i = 0; i < 4; i++) s.box(c.steel, 0.24, 0.12 + i * 0.11, 0.115, 0.3, 0.04, 0.02, 0)
  }))
}

export type { P3 }
