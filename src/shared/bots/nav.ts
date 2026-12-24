// Coarse walkable grid, up to two floors per cell, built once per map. A* runs a few hundred cells at a time.
import { PLAYER } from '../constants.ts'
import type { Box, MapDef } from '../types.ts'

const CELL = 1
/** Highest ledge a jump gets onto. */
const JUMP = 1.45
/** Longest drop a path takes. */
const DROP = 6
const WADE = 0.5
const DEEP = 0.95
/** Gives up after this many cells and walks towards the closest one found. */
const MAX_OPEN = 18000

export interface Point { x: number; y: number; z: number }

export class Nav {
  readonly size: number
  private readonly min: number
  /** Cells on one level. A node is a cell, plus this much for the upper floor. */
  private readonly all: number
  readonly floor: Float32Array
  /** No floor to stand on. */
  private readonly solid: Uint8Array
  /** Standing on a box, not on the land. */
  private readonly boxed: Uint8Array
  /** A low obstacle crosses here: jump through it. */
  readonly hop: Uint8Array
  private readonly cost: Float32Array
  /** Reachable from a spawn. */
  private readonly open: Uint8Array
  /** Every reachable node, for picking places to go. */
  readonly cells: number[] = []
  /** Reachable nodes well above the land: roofs, decks, ramp tops. */
  readonly perches: number[] = []

  constructor(map: MapDef) {
    const half = Math.ceil(map.radius + 4)
    const n = (this.size = Math.ceil((half * 2) / CELL))
    this.min = -half
    const all = (this.all = n * n)
    this.floor = new Float32Array(all * 2)
    this.solid = new Uint8Array(all * 2).fill(1)
    this.boxed = new Uint8Array(all * 2)
    this.hop = new Uint8Array(all * 2)
    this.cost = new Float32Array(all * 2).fill(1)
    this.open = new Uint8Array(all * 2)

    /** Boxes per cell: those over its centre, and those a player standing there would touch. */
    const under: Box[][] = [], touching: Box[][] = []
    const sort = (list: Box[][], b: Box, grow: number) => {
      const i0 = Math.max(0, Math.ceil((b.min.x - grow - this.min) / CELL - 0.5)), i1 = Math.min(n - 1, Math.floor((b.max.x + grow - this.min) / CELL - 0.5))
      const j0 = Math.max(0, Math.ceil((b.min.z - grow - this.min) / CELL - 0.5)), j1 = Math.min(n - 1, Math.floor((b.max.z + grow - this.min) / CELL - 0.5))
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (list[j * n + i] ??= []).push(b)
    }
    for (const b of map.boxes) {
      sort(under, b, 0)
      sort(touching, b, PLAYER.radius - 0.02)
    }

    const none: Box[] = []
    for (let c = 0; c < all; c++) {
      if (Math.hypot(this.x(c), this.z(c)) > map.radius + 2) continue
      const land = map.heightAt(this.x(c), this.z(c))
      const inside = under[c] ?? none, near = touching[c] ?? none
      /** 0 no room to stand, 1 clear, 2 a jump is needed. */
      const fit = (f: number) => {
        if (map.waterY - f > DEEP || map.lava.some(l => f <= l.pos.y + 0.3 && Math.hypot(this.x(c) - l.pos.x, this.z(c) - l.pos.z) < l.radius + 1)) return 0
        for (const b of inside) if (b.max.y > f + 0.01 && b.min.y < f + PLAYER.height) return 0
        let out = 1
        for (const b of near) {
          const rise = b.max.y - f
          if (rise <= PLAYER.step || b.min.y >= f + PLAYER.height) continue
          if (rise > JUMP) return 0
          out = 2
        }
        return out
      }
      const set = (node: number, f: number, kind: number) => {
        this.floor[node] = f
        this.solid[node] = 0
        this.boxed[node] = f > land + 0.01 ? 1 : 0
        this.hop[node] = kind === 2 ? 1 : 0
        const depth = map.waterY - f
        this.cost[node] = 1 + (depth > WADE ? 2 : 0) + (kind === 2 ? 1.5 : 0)
      }
      // The lowest and the highest place to stand.
      let low = Infinity, lowKind = 0, high = -Infinity, highKind = 0
      for (let k = -1; k < inside.length; k++) {
        const f = k < 0 ? land : inside[k].max.y
        const kind = fit(f)
        if (!kind) continue
        if (f < low) { low = f; lowKind = kind }
        if (f > high) { high = f; highKind = kind }
      }
      if (!lowKind) continue
      set(c, low, lowKind)
      if (high - low > 1) set(c + all, high, highKind)
    }

    // Paths keep a little off walls.
    for (let c = 0; c < all; c++) {
      if (!this.solid[c] || !this.solid[c + all]) continue
      for (const d of [-1, 1, -n, n]) if (c + d >= 0 && c + d < all) this.cost[c + d] += 0.3
    }
    const queue: number[] = []
    const visit = (c: number) => { if (!this.open[c]) { this.open[c] = 1; queue.push(c) } }
    for (const s of map.spawns) { const c = this.nodeAt(s.pos.x, s.pos.z, s.pos.y); if (!this.solid[c]) visit(c) }
    for (let head = 0; head < queue.length; head++) this.neighbours(queue[head], visit)
    this.cells = queue
    this.perches = queue.filter(c => this.floor[c] - map.heightAt(this.x(c), this.z(c)) > 1.8 && !this.hop[c])
  }

  x(c: number) { return this.min + (c % this.size + 0.5) * CELL }
  z(c: number) { return this.min + (Math.floor((c % this.all) / this.size) + 0.5) * CELL }
  private column(x: number, z: number) {
    const clamp = (v: number) => Math.max(0, Math.min(this.size - 1, Math.floor((v - this.min) / CELL)))
    return clamp(z) * this.size + clamp(x)
  }
  /** The floor under someone at this height. */
  nodeAt(x: number, z: number, y: number): number {
    const c = this.column(x, z), up = c + this.all
    return !this.solid[up] && (this.solid[c] || this.floor[up] <= y + 0.7) ? up : c
  }
  point(c: number): Point { return { x: this.x(c), y: this.floor[c], z: this.z(c) } }
  reachable(c: number) { return this.open[c] === 1 }

  /** The closest reachable node to a point. */
  nearest(x: number, z: number, y: number): number {
    const c = this.column(x, z), n = this.size
    let best = -1, far = Infinity, last = 40
    for (let r = 0; r <= last; r++) {
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : r * 2) {
        for (let k = c + j * n + i, level = 0; level < 2; level++, k += this.all) {
          if (!this.open[k]) continue
          const d = Math.hypot(this.x(k) - x, this.z(k) - z) + Math.abs(this.floor[k] - y) * 1.5
          if (d < far) { far = d; best = k }
        }
      }
      if (best >= 0) last = Math.min(last, r + 2)
    }
    return best >= 0 ? best : (this.cells[0] ?? c)
  }

  /** Can someone go from node a to node b in the next cell? */
  private step(a: number, b: number, dist: number): boolean {
    if (this.solid[b]) return false
    const rise = this.floor[b] - this.floor[a]
    if (rise > JUMP || rise < -DROP) return false
    // Nobody falls through the upper floor to the one below.
    const up = b + this.all
    if (b < this.all && !this.solid[up] && this.floor[up] <= this.floor[a] + PLAYER.step) return false
    // Land this steep cannot be climbed. Box edges can be jumped.
    return !(rise > 1.2 * dist && !this.boxed[b])
  }

  neighbours(a: number, fn: (b: number, dist: number) => void) {
    const n = this.size, at = a % this.all, i = at % n, j = (at - i) / n
    const either = (c: number) => this.step(a, c, 1) || this.step(a, c + this.all, 1)
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if ((!di && !dj) || i + di < 0 || i + di >= n || j + dj < 0 || j + dj >= n) continue
      const b = at + dj * n + di, dist = di && dj ? Math.SQRT2 : 1
      // No cutting corners.
      if (di && dj && !(either(at + di) && either(at + dj * n))) continue
      if (this.step(a, b, dist)) fn(b, dist)
      if (this.step(a, b + this.all, dist)) fn(b + this.all, dist)
    }
  }

  weight(c: number) { return this.cost[c] }

  /** True when a straight flat walk from a point to a node hits nothing. */
  straight(from: Point, to: number): boolean {
    const { x, z } = from
    const dx = this.x(to) - x, dz = this.z(to) - z, len = Math.hypot(dx, dz)
    let y = this.floor[this.nodeAt(x, z, from.y)]
    const sx = len ? (-dz / len) * 0.35 : 0, sz = len ? (dx / len) * 0.35 : 0
    for (let t = 0.5; t < len; t += 0.5) {
      const px = x + (dx * t) / len, pz = z + (dz * t) / len
      for (const side of [-1, 1, 0]) {
        const c = this.nodeAt(px + sx * side, pz + sz * side, y)
        if (this.solid[c] || this.hop[c]) return false
      }
      const next = this.floor[this.nodeAt(px, pz, y)]
      if (Math.abs(next - y) > PLAYER.step) return false
      y = next
    }
    return Math.abs(this.floor[to] - y) <= PLAYER.step
  }

  /** May someone at height y step towards (x, z) without hitting a wall, the sea or a big drop? */
  safe(x: number, z: number, y: number): boolean {
    const c = this.nodeAt(x, z, y)
    return !this.solid[c] && this.floor[c] - y < 1 && y - this.floor[c] < 2.5
  }
}

const grids = new WeakMap<MapDef, Nav>()
export function navFor(map: MapDef): Nav {
  let nav = grids.get(map)
  if (!nav) grids.set(map, (nav = new Nav(map)))
  return nav
}

/** One bot's A* search, resumable. */
export class Search {
  private readonly g: Float32Array
  private readonly from: Int32Array
  private readonly seen: Int32Array
  private run = 0
  private heap: number[] = []
  private keys: number[] = []
  private goal = 0
  private best = 0
  private bestH = 0
  private opened = 0
  busy = false

  constructor(private readonly nav: Nav) {
    const all = nav.size * nav.size * 2
    this.g = new Float32Array(all)
    this.from = new Int32Array(all)
    this.seen = new Int32Array(all)
  }

  private h(c: number) {
    const nav = this.nav
    const dx = Math.abs(nav.x(c) - nav.x(this.goal)), dz = Math.abs(nav.z(c) - nav.z(this.goal))
    return Math.max(dx, dz) + 0.414 * Math.min(dx, dz)
  }

  start(a: number, goal: number) {
    this.run++
    this.goal = goal
    this.heap = []
    this.keys = []
    this.best = a
    this.bestH = this.h(a)
    this.opened = 0
    this.busy = true
    this.g[a] = 0
    this.from[a] = -1
    this.seen[a] = this.run
    this.push(a, this.bestH)
  }

  /** Expands up to `budget` cells. Returns the path once done, start excluded. `avoid` cells cost much more. */
  work(budget: number, avoid: Set<number>): number[] | null {
    while (budget-- > 0) {
      if (!this.heap.length || this.opened > MAX_OPEN) return this.path(this.best)
      const a = this.pop()
      if (a === this.goal) return this.path(a)
      this.opened++
      this.nav.neighbours(a, (b, dist) => {
        const g = this.g[a] + dist * this.nav.weight(b) + (avoid.has(b) ? 12 : 0)
        if (this.seen[b] === this.run && this.g[b] <= g) return
        this.seen[b] = this.run
        this.g[b] = g
        this.from[b] = a
        const h = this.h(b)
        if (h < this.bestH) { this.bestH = h; this.best = b }
        // Leaning on the guess finds paths sooner, and they look less exact.
        this.push(b, g + h * 1.3)
      })
    }
    return null
  }

  private path(end: number): number[] {
    this.busy = false
    const out: number[] = []
    for (let c = end; this.from[c] >= 0; c = this.from[c]) out.push(c)
    return out.reverse()
  }

  private push(c: number, key: number) {
    const { heap, keys } = this
    let i = heap.length
    while (i > 0) {
      const p = (i - 1) >> 1
      if (keys[p] <= key) break
      heap[i] = heap[p]; keys[i] = keys[p]; i = p
    }
    heap[i] = c; keys[i] = key
  }

  private pop(): number {
    const { heap, keys } = this
    const top = heap[0], c = heap.pop()!, key = keys.pop()!
    let i = 0
    while (heap.length) {
      let k = i * 2 + 1
      if (k >= heap.length) break
      if (k + 1 < heap.length && keys[k + 1] < keys[k]) k++
      if (keys[k] >= key) break
      heap[i] = heap[k]; keys[i] = keys[k]; i = k
    }
    if (heap.length) { heap[i] = c; keys[i] = key }
    return top
  }
}
