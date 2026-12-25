// Takes out the triangles nobody would miss: corners slide along an edge into their neighbour while
// the surface stays within a hair of where it was. Normals and hard edges are kept as they were drawn.

/** Three corners per triangle, three numbers per corner. Below, a corner's look is its normal and then its colour. */
export interface Soup { pos: number[]; nor: number[]; col: number[] }

/** Thins several soups that share one surface. `most` is how far anything may move, in the soups' own units. */
export function slim<T extends Soup>(soups: T[], most: number) {
  // Corners at one place are one point, whatever they are painted.
  const ids = new Map<string, number>(), P: number[][] = [], T: { c: number[]; n: number[][]; s: number }[] = []
  soups.forEach((soup, s) => {
    for (let i = 0; i < soup.pos.length; i += 9) {
      const c = [0, 3, 6].map((k) => {
        const p = soup.pos.slice(i + k, i + k + 3), key = p.map((v) => Math.round(v * 2e4)).join()
        let id = ids.get(key)
        if (id === undefined) { ids.set(key, (id = P.length)); P.push(p) }
        return id
      })
      if (c[0] !== c[1] && c[1] !== c[2] && c[2] !== c[0]) T.push({ c, n: [0, 3, 6].map((k) => [...soup.nor.slice(i + k, i + k + 3), ...soup.col.slice(i + k, i + k + 3)]), s })
    }
  })
  const plane = (a: number[], b: number[], c: number[]) => {
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!]
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(...n) || 1e-20
    return [n[0]! / l, n[1]! / l, n[2]! / l, -(n[0]! * a[0]! + n[1]! * a[1]! + n[2]! * a[2]!) / l]
  }
  /** The planes each point must stay near. */
  const planes: number[][][] = P.map(() => [])
  const add = (at: number, q: number[]) => { if (!planes[at]!.some((o) => o[0]! * q[0]! + o[1]! * q[1]! + o[2]! * q[2]! > 0.9999 && Math.abs(o[3]! - q[3]!) < 1e-5)) planes[at]!.push(q) }
  const owners = new Map<string, number[]>()
  T.forEach((t, i) => {
    const q = plane(P[t.c[0]!]!, P[t.c[1]!]!, P[t.c[2]!]!)
    for (const k of [0, 1, 2]) {
      add(t.c[k]!, q)
      const a = t.c[k]!, b = t.c[(k + 1) % 3]!, key = a < b ? `${a},${b}` : `${b},${a}`
      owners.set(key, [...(owners.get(key) ?? []), i])
    }
  })
  // Open rims and the lines between two colours hold still sideways.
  for (const [key, own] of owners) if (own.length !== 2 || T[own[0]!]!.s !== T[own[1]!]!.s) {
    const [a, b] = key.split(',').map(Number) as [number, number], q = plane(P[T[own[0]!]!.c[0]!]!, P[T[own[0]!]!.c[1]!]!, P[T[own[0]!]!.c[2]!]!)
    const wall = plane(P[a]!, P[b]!, [P[a]![0]! + q[0]!, P[a]![1]! + q[1]!, P[a]![2]! + q[2]!])
    add(a, wall); add(b, wall)
  }
  let live = T
  for (let pass = 0; pass < 40; pass++) {
    const at = new Map<number, typeof T>()
    for (const t of live) for (const c of t.c) { const l = at.get(c); if (l) l.push(t); else at.set(c, [t]) }
    const moves: { a: number; b: number; cost: number }[] = []
    for (const [a, ts] of at) {
      let best: { a: number; b: number; cost: number } | undefined
      for (const b of new Set(ts.flatMap((t) => t.c))) {
        if (a === b) continue
        const p = P[b]!, q = P[a]!, long = Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!)
        let cost = 0
        for (const o of planes[a]!) { const d = Math.abs(o[0]! * p[0]! + o[1]! * p[1]! + o[2]! * p[2]! + o[3]!); if (d > cost) cost = d; if (cost > most) break }
        cost += long * 1e-3
        if (cost > most || (best && best.cost <= cost)) continue
        // Nothing may fold over or turn into a sliver, and shading may not jump.
        const ring = at.get(b)!, fits = ts.every((t) => {
          if (t.c.includes(b)) return true
          const was = plane(P[t.c[0]!]!, P[t.c[1]!]!, P[t.c[2]!]!), c = t.c.map((k) => P[k === a ? b : k]!), now = plane(c[0]!, c[1]!, c[2]!), k = t.c.indexOf(a)
          if (was[0]! * now[0]! + was[1]! * now[1]! + was[2]! * now[2]! < 0.4) return false
          const e = [0, 1, 2].map((i) => Math.hypot(c[i]![0]! - c[(i + 1) % 3]![0]!, c[i]![1]! - c[(i + 1) % 3]![1]!, c[i]![2]! - c[(i + 1) % 3]![2]!)), h = (e[0]! + e[1]! + e[2]!) / 2, area = Math.sqrt(Math.max(0, h * (h - e[0]!) * (h - e[1]!) * (h - e[2]!)))
          return area > Math.max(...e) ** 2 * 0.012 && nearest(ring, b, t, k) !== undefined
        })
        if (fits) best = { a, b, cost }
      }
      if (best) moves.push(best)
    }
    moves.sort((x, y) => x.cost - y.cost)
    const busy = new Set<number>()
    let done = 0
    for (const { a, b } of moves) {
      const ts = at.get(a)!, round = new Set([a, ...ts.flatMap((t) => t.c)])
      if ([...round].some((c) => busy.has(c))) continue
      // More than two triangles on the edge, or neighbours shared elsewhere, would pinch the surface.
      const near = new Set(at.get(b)!.flatMap((t) => t.c)), shared = [...round].filter((c) => c !== a && c !== b && near.has(c)).length
      if (shared !== ts.filter((t) => t.c.includes(b)).length) continue
      for (const c of round) busy.add(c)
      const ring = at.get(b)!
      for (const t of ts) if (!t.c.includes(b)) { const k = t.c.indexOf(a); t.n[k] = nearest(ring, b, t, k)!; }
      for (const t of ts) t.c = t.c.map((c) => (c === a ? b : c))
      for (const q of planes[a]!) add(b, q)
      done++
    }
    live = live.filter((t) => t.c[0] !== t.c[1] && t.c[1] !== t.c[2] && t.c[2] !== t.c[0])
    if (done < live.length * 0.004) break
  }
  soups.forEach((soup, s) => {
    const mine = live.filter((t) => t.s === s)
    soup.pos = mine.flatMap((t) => t.c.flatMap((c) => P[c]!))
    soup.nor = mine.flatMap((t) => t.n.flatMap((n) => n.slice(0, 3)))
    soup.col = mine.flatMap((t) => t.n.flatMap((n) => n.slice(3)))
  })
}
/** The look at point b that belongs with corner k of t: same paint, facing much the same way. */
function nearest(ring: { c: number[]; n: number[][]; s: number }[], b: number, t: { n: number[][]; s: number }, k: number): number[] | undefined {
  const n = t.n[k]!
  let best: number[] | undefined, most = 0.35
  for (const o of ring) if (o.s === t.s) { const m = o.n[o.c.indexOf(b)]!, d = m[0]! * n[0]! + m[1]! * n[1]! + m[2]! * n[2]!; if (d > most) { most = d; best = m } }
  return best
}
