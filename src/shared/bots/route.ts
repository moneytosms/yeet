// Finding the way: first over regions, then the next stretch node by node. Every search finishes within one call.
import type { Vec3 } from '../types.ts'
import type { Nav, Way } from './nav.ts'

/** Regions planned in detail at a time. */
const AHEAD = 4

/** What one bot likes and avoids. */
export interface Taste {
  /** Multiplies the cost of each kind of special link. */
  ways: Record<Way, number>
  /** Multiplies the cost of hooks once more, for a while after a miss. */
  hook: number
  /** Extra metres for regions it has bad memories of. */
  danger: Map<number, number>
  /** How many mates go through each region: better to come from two sides. */
  crowd?: Map<number, number>
  /** Extra metres for steps that bots got stuck at in this match, shared by all of them. */
  snags?: Map<number, number>
  /** Changes with every trip, so that nobody takes the same way each time. */
  salt: number
  /** In a buggy: wide level ground only. */
  drive: boolean
  zone: { x: number; z: number; radius: number } | null
}

/** One step of a path: a node, and the special that leads there, -1 to walk or -2 to jump. */
export interface Step { node: number; via: number }

class Heap {
  private items: number[] = []
  private keys: number[] = []
  get size() { return this.items.length }
  clear() { this.items.length = this.keys.length = 0 }
  push(c: number, key: number) {
    const { items, keys } = this
    let i = items.length
    while (i > 0) {
      const p = (i - 1) >> 1
      if (keys[p] <= key) break
      items[i] = items[p]; keys[i] = keys[p]; i = p
    }
    items[i] = c; keys[i] = key
  }
  pop(): number {
    const { items, keys } = this, top = items[0], c = items.pop()!, key = keys.pop()!
    const n = items.length
    if (!n) return top
    let i = 0
    for (;;) {
      let k = i * 2 + 1
      if (k >= n) break
      if (k + 1 < n && keys[k + 1] < keys[k]) k++
      if (keys[k] >= key) break
      items[i] = items[k]; keys[i] = keys[k]; i = k
    }
    items[i] = c; keys[i] = key
    return top
  }
}

/** Working memory for searches on one map. Nothing in it outlives a call, so all bots share it. */
class Scratch {
  readonly heap = new Heap()
  readonly g: Float32Array
  readonly from: Int32Array
  readonly via: Int32Array
  readonly seen: Int32Array
  readonly mark: Int32Array
  /** Settled nodes are never opened again: that keeps every search short. */
  readonly done: Int32Array
  run = 0
  constructor(nav: Nav) {
    const n = Math.max(nav.count, nav.mid.length)
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.via = new Int32Array(n); this.seen = new Int32Array(n); this.done = new Int32Array(n)
    this.mark = new Int32Array(nav.mid.length)
  }
}
const scratches = new WeakMap<Nav, Scratch>()
const scratchFor = (nav: Nav) => {
  let s = scratches.get(nav)
  if (!s) scratches.set(nav, s = new Scratch(nav))
  return s
}
const liking = (t: Taste, way: Way) => t.ways[way] * (way === 'hook' ? t.hook : 1)
const between = (p: Vec3, q: Vec3) => Math.hypot(p.x - q.x, (p.y - q.y) * 0.5, p.z - q.z)

/** The regions to pass through from node a to node b, both ends included. Ends at the closest one when there is no way. */
export function overview(nav: Nav, a: number, b: number, taste: Taste): number[] {
  const s = scratchFor(nav), run = ++s.run, { heap, g, from, seen, done } = s, start = nav.region[a], end = nav.region[b], aim = nav.mid[end]
  const h = (r: number) => between(nav.mid[r], aim) * 0.85
  heap.clear()
  g[start] = 0; from[start] = -1; seen[start] = run
  heap.push(start, 0)
  let best = start, least = h(start)
  while (heap.size) {
    const r = heap.pop()
    if (r === end) { best = r; break }
    if (done[r] === run) continue
    done[r] = run
    const d = h(r)
    if (d < least) { least = d; best = r }
    for (const p of nav.out[r]) {
      if (taste.drive && !p.wide) continue
      let cost = p.cost
      if (p.special >= 0) cost *= liking(taste, nav.specials[p.special].way)
      // A little noise per trip, and old wounds.
      cost *= 0.85 + ((Math.imul(p.to ^ taste.salt, 0x9e3779b1) >>> 24) / 255) * 0.45
      cost += (taste.danger.get(p.to) ?? 0) + (taste.crowd?.get(p.to) ?? 0) * 9
      if (taste.zone) { const m = nav.mid[p.to]; if (Math.hypot(m.x - taste.zone.x, m.z - taste.zone.z) > taste.zone.radius) cost += 25 }
      const sum = g[r] + cost
      if (done[p.to] === run || (seen[p.to] === run && g[p.to] <= sum)) continue
      seen[p.to] = run; g[p.to] = sum; from[p.to] = r
      heap.push(p.to, sum + h(p.to))
    }
  }
  const out: number[] = []
  for (let r = best; r >= 0; r = from[r]) out.push(r)
  return out.reverse()
}

/** Steps from node a through the next few regions of `route`, or all the way to node b when it is that close. */
export function stretch(nav: Nav, a: number, b: number, route: number[], taste: Taste, avoid: Set<number>): Step[] {
  const at = Math.max(0, route.indexOf(nav.region[a]))
  let last = Math.min(route.length - 1, at + AHEAD), aim: Vec3 | null = null
  // Plan as far as the next ride, not past it.
  for (let k = at; k < last; k++) {
    const pass = nav.out[route[k]].find(p => p.to === route[k + 1])
    if (pass && pass.special >= 0) { last = k + 1; aim = nav.point(nav.specials[pass.special].from); break }
  }
  const s = scratchFor(nav), run = ++s.run, { heap, g, from, via, seen, mark, done } = s
  for (let k = at; k <= last; k++) mark[route[k]] = run
  mark[nav.region[a]] = run
  const goal = route[last], exact = goal === nav.region[b]
  aim ??= exact ? nav.point(b) : nav.mid[goal]
  const tx = aim.x, tz = aim.z
  const h = (c: number) => Math.hypot(nav.x(c) - tx, nav.z(c) - tz)
  const visit = (c: number, p: number, sum: number, by: number) => {
    if (done[c] === run || (seen[c] === run && g[c] <= sum)) return
    seen[c] = run; g[c] = sum; from[c] = p; via[c] = by
    const d = h(c)
    if (d < near) { near = d; best = c }
    heap.push(c, sum + d * 1.15)
  }
  let best = a, near = Infinity
  heap.clear()
  visit(a, -1, 0, -1)
  while (heap.size) {
    const c = heap.pop()
    if (exact ? c === b : nav.region[c] === goal) { best = c; break }
    if (done[c] === run) continue
    done[c] = run
    for (let d = 0; d < 8; d++) {
      const e = nav.link[c * 8 + d]
      if (e < 0 || mark[nav.region[e]] !== run) continue
      const hop = nav.hops[c] >> d & 1, fall = nav.floor[c] - nav.floor[e]
      let cost = (d === 1 || d === 3 || d === 4 || d === 6 ? 1 : 1.414) * nav.weight[e] + (hop ? 1.5 : 0) + (fall > 2 ? 2 : 0)
      if (taste.drive) cost = nav.wide(e) ? nav.road(e) ? cost * 0.6 : cost : cost * 6 + (hop || fall > 1 ? 30 : 0)
      cost += taste.snags?.get(e) ?? 0
      visit(e, c, g[c] + cost, hop ? -2 : -1)
    }
    if (!taste.drive) for (let k = nav.ways(c); k >= 0; k = nav.specials[k].next) {
      const w = nav.specials[k]
      if (mark[nav.region[w.to]] === run && !avoid.has(-k - 1)) visit(w.to, c, g[c] + w.cost * liking(taste, w.way), k)
    }
  }
  const out: Step[] = []
  for (let c = best; from[c] >= 0; c = from[c]) out.push({ node: c, via: via[c] })
  return out.reverse()
}
