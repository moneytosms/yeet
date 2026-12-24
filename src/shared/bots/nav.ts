// Coarse walkable grid, one floor per cell, built once per map. A* runs a few hundred cells at a time.
import { PLAYER } from '../constants.ts'
import type { MapDef } from '../types.ts'

const CELL = 1
/** Highest ledge a jump gets onto. */
const JUMP = 1.45
/** Longest drop a path takes. */
const DROP = 6
const WADE = 0.5
const DEEP = 0.95
/** Gives up after this many cells and walks towards the closest one found. */
const MAX_OPEN = 14000

export interface Point { x: number; y: number; z: number }

export class Nav {
  readonly size: number
  private readonly min: number
  readonly floor: Float32Array
  private readonly solid: Uint8Array
  /** Standing on a box, not on the land. */
  private readonly boxed: Uint8Array
  /** A low obstacle crosses this cell: jump through it. */
  readonly hop: Uint8Array
  private readonly cost: Float32Array
  /** Reachable from a spawn. */
  private readonly open: Uint8Array
  /** Every reachable cell, for picking places to go. */
  readonly cells: number[] = []

  constructor(map: MapDef) {
    const half = Math.ceil(map.radius + 4)
    const n = (this.size = Math.ceil((half * 2) / CELL))
    this.min = -half
    const all = n * n
    this.floor = new Float32Array(all)
    this.solid = new Uint8Array(all)
    this.boxed = new Uint8Array(all)
    this.hop = new Uint8Array(all)
    this.cost = new Float32Array(all).fill(1)
    this.open = new Uint8Array(all)
    for (let c = 0; c < all; c++) this.floor[c] = map.heightAt(this.x(c), this.z(c))

    const boxes = [...map.boxes].sort((a, b) => a.max.y - b.max.y)
    /** Cells whose centre lies in the rectangle. */
    const over = (x0: number, z0: number, x1: number, z1: number, fn: (c: number) => void) => {
      const i0 = Math.max(0, Math.ceil((x0 - this.min) / CELL - 0.5)), i1 = Math.min(n - 1, Math.floor((x1 - this.min) / CELL - 0.5))
      const j0 = Math.max(0, Math.ceil((z0 - this.min) / CELL - 0.5)), j1 = Math.min(n - 1, Math.floor((z1 - this.min) / CELL - 0.5))
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * n + i)
    }
    // Raise floors onto things that rest on them. Overhead things stay overhead, unless there is only sea below.
    for (const b of boxes) over(b.min.x, b.min.z, b.max.x, b.max.z, c => {
      if (b.max.y > this.floor[c] && (b.min.y <= this.floor[c] + 0.6 || map.waterY - this.floor[c] > WADE)) {
        this.floor[c] = b.max.y
        this.boxed[c] = 1
      }
    })
    const r = PLAYER.radius - 0.02
    for (const b of boxes) over(b.min.x - r, b.min.z - r, b.max.x + r, b.max.z + r, c => {
      const f = this.floor[c], rise = b.max.y - f
      if (rise <= PLAYER.step || b.min.y >= f + PLAYER.height) return
      if (rise > JUMP) this.solid[c] = 1
      else this.hop[c] = 1
    })
    for (let c = 0; c < all; c++) {
      const depth = map.waterY - this.floor[c]
      if (depth > DEEP || Math.hypot(this.x(c), this.z(c)) > map.radius + 2) this.solid[c] = 1
      if (depth > WADE) this.cost[c] += 2
      if (this.hop[c]) this.cost[c] += 1.5
    }
    // Paths keep a little off walls.
    for (let c = 0; c < all; c++) {
      if (!this.solid[c]) continue
      for (const d of [-1, 1, -n, n]) if (this.cost[c + d] !== undefined) this.cost[c + d] += 0.3
    }
    const queue: number[] = []
    const visit = (c: number) => { if (!this.open[c]) { this.open[c] = 1; queue.push(c) } }
    for (const s of map.spawns) { const c = this.cell(s.pos.x, s.pos.z); if (!this.solid[c]) visit(c) }
    for (let head = 0; head < queue.length; head++) this.neighbours(queue[head], visit)
    this.cells = queue
  }

  x(c: number) { return this.min + (c % this.size + 0.5) * CELL }
  z(c: number) { return this.min + (Math.floor(c / this.size) + 0.5) * CELL }
  cell(x: number, z: number) {
    const clamp = (v: number) => Math.max(0, Math.min(this.size - 1, Math.floor((v - this.min) / CELL)))
    return clamp(z) * this.size + clamp(x)
  }
  point(c: number): Point { return { x: this.x(c), y: this.floor[c], z: this.z(c) } }
  reachable(c: number) { return this.open[c] === 1 }

  /** The closest reachable cell to a point. */
  nearest(x: number, z: number): number {
    const c = this.cell(x, z), n = this.size
    if (this.open[c]) return c
    for (let r = 1; r < 40; r++) {
      let best = -1, far = Infinity
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : r * 2) {
        const k = c + j * n + i
        if (!this.open[k]) continue
        const d = Math.hypot(this.x(k) - x, this.z(k) - z)
        if (d < far) { far = d; best = k }
      }
      if (best >= 0) return best
    }
    return this.cells[0] ?? c
  }

  /** Can someone go from cell a to the adjacent cell b? */
  private step(a: number, b: number, dist: number): boolean {
    if (this.solid[b]) return false
    const rise = this.floor[b] - this.floor[a]
    if (rise > JUMP || rise < -DROP) return false
    // Land this steep cannot be climbed. Box edges can be jumped.
    return !(rise > 1.2 * dist && !this.boxed[b])
  }

  neighbours(a: number, fn: (b: number, dist: number) => void) {
    const n = this.size, i = a % n, j = (a - i) / n
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if ((!di && !dj) || i + di < 0 || i + di >= n || j + dj < 0 || j + dj >= n) continue
      const b = a + dj * n + di, dist = di && dj ? Math.SQRT2 : 1
      // No cutting corners.
      if (di && dj && !(this.step(a, a + di, 1) && this.step(a, a + dj * n, 1))) continue
      if (this.step(a, b, dist)) fn(b, dist)
    }
  }

  weight(c: number) { return this.cost[c] }

  /** True when a straight flat walk from a point to a cell hits nothing. */
  straight(x: number, z: number, to: number): boolean {
    const dx = this.x(to) - x, dz = this.z(to) - z, len = Math.hypot(dx, dz)
    let last = this.cell(x, z)
    const sx = len ? (-dz / len) * 0.35 : 0, sz = len ? (dx / len) * 0.35 : 0
    for (let t = 0.5; t < len; t += 0.5) {
      for (const side of [-1, 0, 1]) {
        const c = this.cell(x + (dx * t) / len + sx * side, z + (dz * t) / len + sz * side)
        if (this.solid[c] || this.hop[c]) return false
      }
      const c = this.cell(x + (dx * t) / len, z + (dz * t) / len)
      if (Math.abs(this.floor[c] - this.floor[last]) > PLAYER.step) return false
      last = c
    }
    return true
  }

  /** May someone at height y step towards (x, z) without hitting a wall, the sea or a big drop? */
  safe(x: number, z: number, y: number): boolean {
    const c = this.cell(x, z)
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
    const all = nav.size * nav.size
    this.g = new Float32Array(all)
    this.from = new Int32Array(all)
    this.seen = new Int32Array(all)
  }

  private h(c: number) {
    const n = this.nav.size
    const dx = Math.abs(c % n - this.goal % n), dz = Math.abs(Math.floor(c / n) - Math.floor(this.goal / n))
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
