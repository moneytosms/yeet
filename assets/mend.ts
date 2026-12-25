// What the distant versions leave out may not show: no slice missing from the middle, and no side or end short of the full model.
// A kept neighbour is stretched over the hole where that will do; otherwise the cheapest left-out piece that closes it comes back.
type P3 = [number, number, number]
type Poly = { pts: P3[] }
/** How far the outline may be off, metres. */
const NEAR = 0.05
/** Ends are compared this far in, past bevels and trim. */
const IN = 0.08
const AX = [0, 1, 2] as const

/** Triangles a distant version may end up with: a tenth more than it had, and no more than the share of the full model it kept to. The shares are those of tests/models.test.ts. */
export function most(had: number, full: number, level: number): number {
  const shares = level === 1 ? [Math.max(100, full * 0.23), Math.max(450, full * 0.66)] : [Math.max(100, full * 0.055), Math.max(250, full * 0.25)]
  return Math.floor(Math.min(had * 1.1, shares.find((s) => had <= s) ?? Infinity))
}

interface Piece<F> { faces: F[]; lo: P3; hi: P3; tris: number; cuts: number[][] }

/** Reach along the two other axes where a plane cuts the faces. */
function cut(faces: Poly[], k: number, at: number): number[] {
  const r = [Infinity, -Infinity, Infinity, -Infinity], o = AX.filter((i) => i !== k)
  for (const { pts } of faces) pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length]!
    if (a[k] === b[k] || (a[k]! - at) * (b[k]! - at) > 0) return
    const t = (at - a[k]!) / (b[k]! - a[k]!)
    o.forEach((c, j) => { const v = a[c]! + (b[c]! - a[c]!) * t; r[j * 2] = Math.min(r[j * 2]!, v); r[j * 2 + 1] = Math.max(r[j * 2 + 1]!, v) })
  })
  return r
}
const join = (a: number[], b: number[]) => a.map((v, i) => (i % 2 ? Math.max(v, b[i]!) : Math.min(v, b[i]!)))

/** `full` is everything the near version shows, `spare` what this one leaves out. Moves corners of `kept`, and returns what to add in at most `room` triangles. */
export function mend<F extends Poly>(kept: F[][], spare: F[][], full: Poly[], room: number): F[][] {
  const lo = AX.map((k) => Math.min(...full.flatMap((f) => f.pts.map((p) => p[k])))), hi = AX.map((k) => Math.max(...full.flatMap((f) => f.pts.map((p) => p[k]))))
  // The six ends, each cut a little way in.
  const ends = [0, 1, 2, 3, 4, 5].map((i) => { const k = i >> 1; return [k, i % 2 ? hi[k]! - IN : lo[k]! + IN] as const }), want = ends.map(([k, at]) => cut(full, k, at))
  const piece = (faces: F[]): Piece<F> => {
    const p = faces.flatMap((f) => f.pts)
    return { faces, lo: AX.map((k) => Math.min(...p.map((q) => q[k]))) as P3, hi: AX.map((k) => Math.max(...p.map((q) => q[k]))) as P3, tris: faces.reduce((a, f) => a + f.pts.length - 2, 0), cuts: ends.map(([k, at]) => cut(faces, k, at)) }
  }
  const have = kept.filter((f) => f.length).map(piece), left = spare.filter((f) => f.length).map(piece), out: F[][] = []
  const holes = (list: { lo: P3; hi: P3 }[], k: number) => {
    const spans = list.map((p) => [p.lo[k]!, p.hi[k]!] as const).sort((a, b) => a[0] - b[0]), gaps: [number, number][] = []
    let end = spans[0]?.[0] ?? 0
    for (const [a, b] of spans) { if (a - end > NEAR) gaps.push([end, a]); end = Math.max(end, b) }
    return gaps
  }
  const real = full.map((f) => ({ lo: AX.map((k) => Math.min(...f.pts.map((p) => p[k]))) as P3, hi: AX.map((k) => Math.max(...f.pts.map((p) => p[k]))) as P3 })), open = AX.map((k) => holes(real, k))
  /** Slices the full model has and these pieces do not. */
  const gaps = (list: Piece<F>[], k: number) => holes(list, k).filter(([a, b]) => !open[k]!.some(([c, d]) => c < a + NEAR && d > b - NEAR))
  const wrong = (list: Piece<F>[]) => {
    let sum = 0
    for (const k of AX) {
      for (const [a, b] of gaps(list, k)) sum += b - a
      for (const d of [Math.min(...list.map((p) => p.lo[k])) - lo[k]!, hi[k]! - Math.max(...list.map((p) => p.hi[k]))]) if (d > NEAR) sum += d
    }
    want.forEach((w, i) => { const c = list.reduce((a, p) => join(a, p.cuts[i]!), [Infinity, -Infinity, Infinity, -Infinity]); w.forEach((v, j) => { const d = Math.min(1, j % 2 ? v - c[j]! : c[j]! - v); if (Number.isFinite(v) && d > NEAR) sum += d / 2 }) })
    return sum
  }
  /** Moves one side of a piece, and everything between in proportion. */
  const stretch = (i: number, k: number, up: boolean, to: number) => {
    const { faces, lo: l, hi: h } = have[i]!, from = up ? l[k]! : h[k]!, by = (to - from) / ((up ? h[k]! : l[k]!) - from)
    for (const f of faces) f.pts = f.pts.map((p) => { const q = [...p] as P3; q[k] = from + (p[k]! - from) * by; return q })
    have[i] = piece(faces)
  }

  // Planks, slices and boards: the next one in the row covers for the one left out.
  for (const s of left) for (const k of AX) {
    const o = AX.filter((i) => i !== k), alike = (p: Piece<F>) => o.every((i) => Math.abs(p.lo[i]! - s.lo[i]!) < 0.13 && Math.abs(p.hi[i]! - s.hi[i]!) < 0.13) && p.hi[k]! - p.lo[k]! > 0.1
    if (o.some((i) => s.hi[i]! - s.lo[i]! < 0.08) || s.hi[k]! - s.lo[k]! > 1.5 || have.some((p) => AX.every((i) => p.lo[i]! < (s.lo[i]! + s.hi[i]!) / 2 && p.hi[i]! > (s.lo[i]! + s.hi[i]!) / 2))) continue
    const i = have.findIndex((p) => alike(p) && (Math.abs(p.hi[k]! - s.lo[k]!) < 0.1 || Math.abs(p.lo[k]! - s.hi[k]!) < 0.1))
    if (i >= 0) { const up = Math.abs(have[i]!.hi[k]! - s.lo[k]!) < 0.1; stretch(i, k, up, up ? s.hi[k]! : s.lo[k]!) }
  }
  // Beams gone from under a floor: the floor itself comes down to where they ended.
  const wide = (hi[0]! - lo[0]!) * (hi[2]! - lo[2]!)
  for (const up of [false, true]) {
    const now = up ? Math.max(...have.map((p) => p.hi[1])) : Math.min(...have.map((p) => p.lo[1])), to = up ? hi[1]! : lo[1]!, short = Math.abs(to - now)
const area = (p: Piece<F>) => (p.hi[0] - p.lo[0]) * (p.hi[2] - p.lo[2])
    // Slabs, or one block as wide as the whole model. Not a trunk or a wall.
    const flat = have.flatMap((p, n) => (Math.abs((up ? p.hi[1] : p.lo[1]) - now) < 0.02 && (p.hi[1] - p.lo[1] < 0.5 || area(p) > wide * 0.8) ? [n] : []))
    if (short > NEAR && short <= 0.21 && flat.reduce((a, n) => a + area(have[n]!), 0) > wide / 2) for (const n of flat) stretch(n, 1, up, to)
  }
  // Then pieces come back, most use for the fewest triangles first, along with their mirror images.
  for (let bad = wrong(have); bad > 0;) {
    let best = -1, most = 0
    left.forEach((s, i) => { if (s.tris > room) return; const gain = (bad - wrong([...have, s])) / s.tris; if (gain > most + 1e-9) { most = gain; best = i } })
    if (best < 0) break
    const s = left.splice(best, 1)[0]!
    const twin = (p: Piece<F>) => AX.every((k) => k === 1 ? Math.abs(p.lo[1] - s.lo[1]) + Math.abs(p.hi[1] - s.hi[1]) < 0.04 : Math.abs(p.lo[k]! - s.lo[k]!) + Math.abs(p.hi[k]! - s.hi[k]!) < 0.04 || Math.abs(p.lo[k]! + s.hi[k]!) + Math.abs(p.hi[k]! + s.lo[k]!) < 0.04)
    for (const p of [s, ...left.filter(twin)]) if (p.tris <= room) { room -= p.tris; have.push(p); out.push(p.faces); if (p !== s) left.splice(left.indexOf(p), 1) }
    bad = wrong(have)
  }
  // A narrow gap: whichever side changes least for its length reaches across.
  for (const k of AX) for (const [a, b] of gaps(have, k)) if (b - a < 0.13) {
    const next = have.map((p, i) => ({ i, up: Math.abs(p.hi[k]! - a) < 0.01, long: p.hi[k]! - p.lo[k]!, by: Math.min(Math.abs(p.hi[k]! - a), Math.abs(p.lo[k]! - b)) })).filter((p) => p.by < 0.01 && p.long > 0.05).sort((p, q) => q.long - p.long)[0]
    if (next) stretch(next.i, k, next.up, next.up ? b : a)
  }
  return out
}
