// Where a bot can stand on a map and how to get from one spot to the next. Built once per map.
// Standing spots ("nodes") sit on a 1 m grid with any number of floors per column. Neighbours are joined by walking and
// hopping; everything else (gap jumps, long drops, ziplines, pads, vents, grapple shots) is a "special" link. Nodes are
// grouped into small regions, so a long trip is planned over a few hundred regions and only the next stretch in detail.
import { HOOK, PLAYER, ZIP } from '../constants.ts'
import { baseMap, canSee, rayWorld } from '../space.ts'
import type { Box, MapDef, Vec3 } from '../types.ts'

/** Highest ledge a jump gets onto. */
export const JUMP = 1.42
const R = PLAYER.radius - 0.02
/** A bit of headroom, for floors that rise under low eaves. */
const TALL = PLAYER.height + 0.12
const DEEP = 0.95
/** Land steeper than this cannot be stood on. */
const STEEP = 1.12
/** Side of a region tile, in cells. */
const TILE = 12
/** Neighbour directions. The opposite of d is 7 - d. */
const DI = [-1, 0, 1, -1, 1, -1, 0, 1], DJ = [-1, -1, -1, 0, 0, 1, 1, 1]
const SHIFT: [number, number][] = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, 3], [3, -3], [-3, -3]]

const EDGE = 1, WIDE = 2, ROAD = 4, OPEN = 8

export type Way = 'hop' | 'leap' | 'drop' | 'zip' | 'pad' | 'vent' | 'hook'
export interface Special {
  from: number; to: number; way: Way
  /** In metres of walking that take as long. */
  cost: number
  /** Where the hook goes, or the spot to stand on for a pad, vent or cable. */
  at: Vec3
  /** Next special from the same node. */
  next: number
  /** Tried with the real movement: undefined until someone wants to use it. */
  works?: boolean
}
interface Pass { to: number; cost: number; special: number; wide: boolean }

/** Boxes near each grid cell, as one flat list. */
class Buckets {
  readonly first: Int32Array
  readonly list: Int32Array
  constructor(boxes: Box[], n: number, half: number, grow: number) {
    const each = (fn: (c: number, b: number) => void) => boxes.forEach((b, k) => {
      const i0 = Math.max(0, Math.floor((b.min.x - grow + half))), i1 = Math.min(n - 1, Math.floor((b.max.x + grow + half)))
      const j0 = Math.max(0, Math.floor((b.min.z - grow + half))), j1 = Math.min(n - 1, Math.floor((b.max.z + grow + half)))
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * n + i, k)
    })
    const first = (this.first = new Int32Array(n * n + 1))
    each(c => { first[c + 1]++ })
    for (let c = 0; c < n * n; c++) first[c + 1] += first[c]
    const at = first.slice()
    this.list = new Int32Array(first[n * n])
    each((c, k) => { this.list[at[c]++] = k })
  }
}

export class Nav {
  /** Cells along one side. */
  readonly n: number
  private readonly half: number
  /** Land height in the middle of each cell. */
  private readonly land: Float32Array
  private readonly near: Buckets
  /** Box corners, six numbers each. */
  private readonly box: Float32Array
  /** Nodes of column c are first[c] up to first[c + 1], lowest first. */
  private readonly first: Int32Array
  floor!: Float32Array
  private col!: Int32Array
  private ox!: Int8Array
  private oz!: Int8Array
  /** Eight neighbours per node, -1 for none, and which of them need a jump. */
  link!: Int32Array
  hops!: Uint8Array
  private flags!: Uint8Array
  weight!: Float32Array
  region!: Int32Array
  readonly specials: Special[] = []
  private head!: Int32Array
  /** Middle of each region, its size, and the ways out of it. */
  readonly mid: Vec3[] = []
  readonly out: Pass[][] = []
  /** Every node that can be reached from the spawns and left again. */
  cells: number[] = []
  /** Those at the edge of something high. */
  perches: number[] = []
  count = 0

  constructor(readonly map: MapDef) {
    const half = (this.half = Math.ceil(map.radius + 4)), n = (this.n = half * 2)
    this.near = new Buckets(map.boxes, n, half, 0.75)
    this.box = new Float32Array(map.boxes.length * 6)
    map.boxes.forEach((b, k) => this.box.set([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], k * 6))
    this.land = new Float32Array(n * n)
    for (let j = 0, c = 0; j < n; j++) for (let i = 0; i < n; i++, c++) this.land[c] = map.heightAt(i - half + 0.5, j - half + 0.5)
    this.first = new Int32Array(n * n + 1)
    this.stand()
    this.join()
    this.jumps()
    this.rides()
    this.hooks()
    this.group()
    this.judge()
  }

  // ---- shape of the world ----

  /** Land height, read off the grid. */
  ground(x: number, z: number): number {
    const n = this.n, u = Math.max(0, Math.min(n - 1.001, x + this.half - 0.5)), v = Math.max(0, Math.min(n - 1.001, z + this.half - 0.5))
    const i = Math.floor(u), j = Math.floor(v), c = j * n + i, fx = u - i, fz = v - j, l = this.land
    return (l[c] * (1 - fx) + l[c + 1] * fx) * (1 - fz) + (l[c + n] * (1 - fx) + l[c + n + 1] * fx) * fz
  }
  private column(x: number, z: number) {
    const top = this.n - 1
    return Math.max(0, Math.min(top, Math.floor(z + this.half))) * this.n + Math.max(0, Math.min(top, Math.floor(x + this.half)))
  }
  /** Top of the highest box a player at (x, z) would run into between y and y + tall, or -Infinity. */
  private hits(x: number, z: number, y: number, r = R, tall = TALL): number {
    const c = this.column(x, z), b = this.box, { first, list } = this.near
    let top = -Infinity
    for (let k = first[c]; k < first[c + 1]; k++) {
      const o = list[k] * 6
      if (x + r > b[o] && x - r < b[o + 3] && z + r > b[o + 2] && z - r < b[o + 5] && b[o + 4] > y + 0.01 && b[o + 1] < y + tall - 0.01 && b[o + 4] > top) top = b[o + 4]
    }
    return top
  }
  /** Is a player at this spot over lava they would touch? */
  burns(x: number, z: number, y: number, grow = 0.9): boolean {
    for (const l of this.map.lava) if (y < l.pos.y + 0.35 && Math.hypot(x - l.pos.x, z - l.pos.z) < l.radius + grow) return true
    return false
  }
  /** Deadly or deep. */
  bad(x: number, z: number, y: number, grow = 0.9) { return this.map.waterY - y > DEEP || this.burns(x, z, y, grow) }

  // ---- building ----

  /** Finds every floor of every column. */
  private stand() {
    const { n, half, land, first, near, box: b, map } = this
    let cap = Math.ceil(n * n * 1.1), count = 0
    let floor = new Float32Array(cap), col = new Int32Array(cap), ox = new Int8Array(cap), oz = new Int8Array(cap)
    const reach = (map.radius + 2) ** 2
    const slope = (c: number) => Math.hypot(land[c + 1] - land[c - 1], land[c + n] - land[c - n]) / 2
    const tops: number[] = []
    for (let j = 0, c = 0; j < n; j++) for (let i = 0; i < n; i++, c++) {
      first[c] = count
      const x = i - half + 0.5, z = j - half + 0.5
      if (x * x + z * z > reach || i < 1 || j < 1 || i > n - 2 || j > n - 2) continue
      if (count + 24 > cap) {
        cap = Math.ceil(cap * 1.4)
        const grow = <T extends Float32Array | Int32Array | Int8Array>(a: T, to: T): T => { to.set(a); return to }
        floor = grow(floor, new Float32Array(cap)); col = grow(col, new Int32Array(cap)); ox = grow(ox, new Int8Array(cap)); oz = grow(oz, new Int8Array(cap))
      }
      const flat = slope(c) <= STEEP, k0 = near.first[c], k1 = near.first[c + 1]
      const add = (f: number, sx: number, sz: number) => {
        if (map.waterY - f > DEEP || this.burns(x + sx / 10, z + sz / 10, f)) return
        for (let k = first[c]; k < count; k++) if (Math.abs(floor[k] - f) < 0.9) return
        // Lowest first.
        let at = count++
        while (at > first[c] && floor[at - 1] > f) { floor[at] = floor[at - 1]; ox[at] = ox[at - 1]; oz[at] = oz[at - 1]; at-- }
        floor[at] = f; ox[at] = sx; oz[at] = sz; col[count - 1] = c
      }
      if (k0 === k1) { if (flat) add(land[c], 0, 0); continue }
      for (const [sx, sz] of SHIFT) {
        const px = x + sx / 10, pz = z + sz / 10, soil = sx || sz ? this.ground(px, pz) : land[c]
        tops.length = 0
        let shut = false
        if (flat) tops.push(soil)
        for (let k = k0; k < k1; k++) {
          const o = near.list[k] * 6
          if (px + R > b[o] && px - R < b[o + 3] && pz + R > b[o + 2] && pz - R < b[o + 5] && b[o + 4] > soil) tops.push(b[o + 4])
        }
        for (const f of tops) if (this.hits(px, pz, f) === -Infinity) add(f, sx, sz); else shut = true
        // Squeezed spots only matter where the middle of the cell is partly taken.
        if (!shut) break
      }
    }
    first[n * n] = count
    this.count = count
    this.floor = floor.slice(0, count); this.col = col.slice(0, count); this.ox = ox.slice(0, count); this.oz = oz.slice(0, count)
    this.flags = new Uint8Array(count)
    this.weight = new Float32Array(count).fill(1)
    this.head = new Int32Array(count).fill(-1)
    this.region = new Int32Array(count).fill(-1)
  }

  x(a: number) { return this.col[a] % this.n - this.half + 0.5 + this.ox[a] / 10 }
  z(a: number) { return Math.floor(this.col[a] / this.n) - this.half + 0.5 + this.oz[a] / 10 }
  point(a: number): Vec3 { return { x: this.x(a), y: this.floor[a], z: this.z(a) } }

  /** Links each node to its eight neighbours. */
  private join() {
    const { n, count, floor, col, first, near } = this
    const link = (this.link = new Int32Array(count * 8).fill(-1)), hops = (this.hops = new Uint8Array(count))
    for (let a = 0; a < count; a++) {
      const c = col[a], fa = floor[a], busy = near.first[c] !== near.first[c + 1]
      for (let d = 0; d < 8; d++) {
        const e = c + DJ[d] * n + DI[d], b0 = first[e], b1 = first[e + 1]
        if (b0 === b1) continue
        // Level ground first, then a ledge to hop onto, then the first floor below.
        let level = -1, up = -1, down = -1
        for (let b = b0; b < b1; b++) {
          const rise = floor[b] - fa
          if (rise > JUMP) break
          if (rise > PLAYER.step + 0.01) up = b
          else if (rise >= -PLAYER.step - 0.01) level = b
          else down = b
        }
        for (const b of [level, up, down]) {
          if (b < 0 || (b === down && this.perilous(b, fa))) continue
          const kind = this.passes(a, b, d, busy || near.first[e] !== near.first[e + 1])
          if (!kind) continue
          link[a * 8 + d] = b
          if (kind === 2) hops[a] |= 1 << d
          break
        }
      }
      // Two spots in one column, such as beside a crate and on it.
      if (a + 1 < first[c + 1] && floor[a + 1] - fa <= JUMP) this.special('hop', a, a + 1, 1.5, this.point(a + 1))
    }
  }
  /** 0 blocked, 1 walk, 2 jump. */
  private passes(a: number, b: number, d: number, busy: boolean): 0 | 1 | 2 {
    const fa = this.floor[a], fb = this.floor[b], rise = fb - fa
    const long = d === 1 || d === 3 || d === 4 || d === 6 ? 1 : Math.SQRT2
    if (!busy) return rise > STEEP * long ? 0 : 1
    const ax = this.x(a), az = this.z(a), bx = this.x(b), bz = this.z(b), mx = (ax + bx) / 2, mz = (az + bz) / 2
    const top = Math.max(fa, fb)
    // A long way down needs a clear shaft: the edge of a stair in it would catch the feet.
    if (rise < -1.2 && this.hits(bx, bz, fb + 1.1, R, fa - fb - 1.1) > -Infinity) return 0
    let jump = false
    // Something between the two spots: step or hop over it, if low enough.
    const over = this.hits(mx, mz, top)
    if (over > -Infinity) {
      if (over - fa > JUMP || this.hits(mx, mz, over) > -Infinity) return 0
      jump = over - fa > PLAYER.step
    }
    if (rise > PLAYER.step) {
      const boxed = fb > this.ground(bx, bz) + 0.05
      if (!boxed) return rise > STEEP * long ? 0 : 1
      // A stair between the two makes it a walk.
      const half = this.stairAt(mx, mz, fa)
      if (half - fa <= PLAYER.step && fb - half <= PLAYER.step + 0.01) return jump ? 2 : 1
      if (this.hits(ax, az, fb) > -Infinity && this.hits(ax, az, fb) > fb + 0.01) return 0
      jump = true
    }
    return jump ? 2 : 1
  }
  /** A long way down onto a spot beside lava, with no room for error, or through rising air that carries you back up. */
  private perilous(to: number, from: number): boolean {
    const low = this.floor[to]
    if (from - low > 2.5 && this.map.vents.some(v => low < v.top && from > v.pos.y + 1 && Math.hypot(this.x(to) - v.pos.x, this.z(to) - v.pos.z) < v.radius + 0.8)) return true
    return this.map.lava.length > 0 && from - this.floor[to] > 2.5 && this.burns(this.x(to), this.z(to), this.ground(this.x(to), this.z(to)), 3.5)
  }
  /** Highest thing to stand on at (x, z) that one step reaches from y. */
  private stairAt(x: number, z: number, y: number): number {
    const c = this.column(x, z), b = this.box, { first, list } = this.near
    let top = this.ground(x, z)
    for (let k = first[c]; k < first[c + 1]; k++) {
      const o = list[k] * 6
      if (x + R > b[o] && x - R < b[o + 3] && z + R > b[o + 2] && z - R < b[o + 5] && b[o + 4] <= y + PLAYER.step + 0.01 && b[o + 4] > top) top = b[o + 4]
    }
    return top
  }
  private special(way: Way, from: number, to: number, cost: number, at: Vec3) {
    if (from < 0 || to < 0 || from === to) return
    this.specials.push({ from, to, way, cost, at, next: this.head[from] })
    this.head[from] = this.specials.length - 1
  }

  /** A jump through here would grab a zipline. */
  private cabled(x: number, y: number, z: number): boolean {
    return this.map.ziplines.some(({ a, b }) => {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, h = y + ZIP.hang
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (h - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz)))
      return Math.hypot(a.x + dx * t - x, a.y + dy * t - h, a.z + dz * t - z) < ZIP.reach + 1
    })
  }

  /** Jumps over gaps, and long ways down cliffs. */
  private jumps() {
    const { n, count, floor, col, first, link, flags, land } = this
    for (let a = 0; a < count; a++) for (let d = 0; d < 8; d++) {
      const to = link[a * 8 + d], fa = floor[a]
      if (to >= 0 && floor[to] > fa - 1.5) continue
      const c = col[a], turn = DJ[d] * n + DI[d], long = DI[d] && DJ[d] ? Math.SQRT2 : 1
      if (to >= 0 ? floor[to] < fa - 3 : land[c + turn] < fa - 2.5) flags[a] |= EDGE
      // Across: a running jump, a little slower than anyone really runs.
      const x = this.x(a), z = this.z(a)
      for (let k = 1; k * long <= 5; k++) {
        const t = k * long / 7.4, y = fa + PLAYER.jump * t - PLAYER.gravity / 2 * t * t, e = c + turn * k
        const px = x + DI[d] * k, pz = z + DJ[d] * k
        if (land[e] > y || this.hits(px, pz, y + 0.3) > -Infinity || this.hits(px - DI[d] / 2, pz - DJ[d] / 2, y + 0.3) > -Infinity) break
        if (k < 2) continue
        let hit = -1
        for (let b = first[e]; b < first[e + 1]; b++) if (floor[b] <= y + 0.1 && floor[b] > y - 1.6 && floor[b] > fa - 1.4) hit = b
        if (hit >= 0 && (to < 0 || floor[hit] > floor[to] + 1.4)) {
          if (this.cabled((x + px) / 2, fa + 1.2, (z + pz) / 2)) break
          // Over lava only when there is a good reason to.
          const mid = [0.35, 0.65].some(t => this.fatal(x + (px - x) * t, z + (pz - z) * t, fa))
          this.special('leap', a, hit, k * long + (mid ? 25 : 3), this.point(hit)); break }
      }
      if (to >= 0) continue
      // Down: walk off and fall, sliding along whatever is too steep to stand on.
      let y = fa, fall = 0
      for (let k = 1; k <= 26; k++) {
        const e = c + turn * k, px = x + DI[d] * k, pz = z + DJ[d] * k
        if (e < 0 || e >= n * n) break
        const before = y
        fall += long / 6.5
        y -= PLAYER.gravity * fall * long / 6.5
        if (land[e] >= y) { if (land[e] > before + 0.3) break; y = land[e]; fall = 0.15 }
        if (this.hits(px, pz, before) > -Infinity || this.hits(px - DI[d] / 2, pz - DJ[d] / 2, before) > -Infinity || this.bad(px, pz, land[e]) && y <= land[e] + 0.5) break
        let hit = -1
        for (let b = first[e]; b < first[e + 1]; b++) if (floor[b] <= before + 0.3 && floor[b] >= y - 0.3) hit = b
        // Nobody falls down an air vent.
        if (hit >= 0) { if (k > 1 && !this.perilous(hit, fa) && !this.map.vents.some(v => Math.hypot(this.x(hit) - v.pos.x, this.z(hit) - v.pos.z) < v.radius + 0.8)) this.special('drop', a, hit, k * long + 2, this.point(hit)); break }
      }
    }
  }

  /** The best node for someone at a point, any height off by `up` at most. */
  private close(x: number, y: number, z: number, wide: number, down: number, up: number): number {
    let best = -1, far = Infinity
    const c = this.column(x, z), n = this.n, r = Math.ceil(wide)
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const e = c + j * n + i
      if (e < 0 || e >= n * n) continue
      for (let b = this.first[e]; b < this.first[e + 1]; b++) {
        const rise = this.floor[b] - y, flat = Math.hypot(this.x(b) - x, this.z(b) - z)
        if (rise > up || rise < -down || flat > wide) continue
        const d = flat + Math.abs(rise) * 0.5
        if (d < far) { far = d; best = b }
      }
    }
    return best
  }

  /** Ziplines, jump pads and air vents. */
  private rides() {
    const { map, floor } = this
    for (const { a, b } of map.ziplines) for (const [p, q] of [[a, b], [b, a]]) {
      const from = this.close(p.x, p.y, p.z, 4, 5, 1), to = this.close(q.x, q.y, q.z, 5, 7, 1)
      // Let go over a slope down to lava, and it is the last ride.
      if (to >= 0 && Math.hypot(this.x(to) - q.x, this.z(to) - q.z) > 1.8 && map.lava.some(l => l.pos.y < q.y && Math.hypot(l.pos.x - q.x, l.pos.z - q.z) < l.radius + 10)) continue
      this.special('zip', from, to, Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) / ZIP.speed * 7 + 3, p)
    }
    for (const pad of map.pads) {
      // Fly the arc.
      let { x, y, z } = pad.pos, vy = pad.vel.y, to = -1
      const dt = 1 / 30
      y += 0.1
      for (let k = 0; k < 240 && to < 0; k++) {
        vy -= PLAYER.gravity * dt
        const before = y
        x += pad.vel.x * dt; z += pad.vel.z * dt; y += vy * dt
        if (vy > 0) continue
        const c = this.column(x, z)
        for (let b = this.first[c]; b < this.first[c + 1]; b++) if (floor[b] <= before + 0.05 && floor[b] >= y - 0.05) to = b
        // Onto a slope: it slides to somewhere close.
        if (to < 0 && y < this.ground(x, z) - 0.05) { to = this.close(x, y, z, 6, 7, 3); break }
      }
      const from = this.close(pad.pos.x, pad.pos.y, pad.pos.z, 1.5, 1, 1)
      this.special('pad', from, to, 9, pad.pos)
      // Nobody strolls across a pad or a vent by accident.
      this.each(pad.pos, pad.radius + 0.6, pad.pos.y, b => { this.weight[b] += 6 })
    }
    for (const v of map.vents) {
      this.each(v.pos, v.radius + 0.6, v.pos.y, b => { this.weight[b] += 6 })
      const from = this.close(v.pos.x, v.pos.y, v.pos.z, v.radius + 1.5, 2, 2), seen: number[] = []
      for (let turn = 0; turn < 12; turn++) for (let r = v.radius + 0.5; r < v.radius + 7; r += 0.7) {
        const x = v.pos.x + Math.cos(turn * 0.524) * r, z = v.pos.z + Math.sin(turn * 0.524) * r, c = this.column(x, z)
        let to = -1
        for (let b = this.first[c]; b < this.first[c + 1]; b++) if (floor[b] <= v.top - 0.4 && floor[b] > v.pos.y + 2 && floor[b] > v.top - 7) to = b
        if (to < 0) continue
        if (!seen.includes(to) && seen.length < 8) { seen.push(to); this.special('vent', from, to, (v.top - v.pos.y) * 0.6 + r + 2, v.pos) }
        break
      }
    }
  }
  private each(at: Vec3, r: number, y: number, fn: (a: number) => void) {
    const n = this.n, c = this.column(at.x, at.z), k = Math.ceil(r)
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) {
      const e = c + j * n + i
      if (e < 0 || e >= n * n) continue
      for (let b = this.first[e]; b < this.first[e + 1]; b++) if (Math.abs(this.floor[b] - y) < 1.5 && Math.hypot(this.x(b) - at.x, this.z(b) - at.z) < r) fn(b)
    }
  }

  /** Grapple shots from below up to the lip of something high. */
  private hooks() {
    const { count, flags, col, n, floor, first, land } = this
    /** Shots per pair of 12 m blocks, so that a long wall does not get hundreds. */
    const pairs = new Map<number, number>(), wide = Math.ceil(n / TILE)
    const block = (c: number) => Math.floor(Math.floor(c / n) / TILE) * wide + Math.floor(c % n / TILE)
    let tries = 0
    for (let a = 0; a < count && tries < 9000; a++) {
      if (!(flags[a] & EDGE)) continue
      const c = col[a], i = c % n, j = (c - i) / n, fa = floor[a]
      if ((i + j * 2) % 4) continue
      for (let d = 0; d < 8; d++) {
        const to = this.link[a * 8 + d]
        if (to >= 0 && floor[to] > fa - 3 || land[c + DJ[d] * n + DI[d]] > fa - 2.5) continue
        const long = DI[d] && DJ[d] ? Math.SQRT2 : 1, ux = DI[d] / long, uz = DJ[d] / long
        let lip: Vec3 | null = null
        for (const r of [8, 14, 21, 29]) {
          const e = this.column(this.x(a) + ux * r, this.z(a) + uz * r)
          for (let b = first[e]; b < first[e + 1]; b++) {
            const rise = fa - floor[b]
            if (rise < 2.5 || Math.hypot(rise, r) > HOOK.range - 4) continue
            const key = block(c) * 65536 + block(e), had = pairs.get(key) ?? 0
            if (had > 1) continue
            lip ??= this.lip(a, ux, uz)
            if (!lip) break
            tries++
            const x = this.x(b), y = floor[b] + PLAYER.eye, z = this.z(b)
            const dx = lip.x - x, dy = lip.y - y, dz = lip.z - z, len = Math.hypot(dx, dy, dz)
            if (Math.abs(rayWorld(this.map, { x, y, z }, { x: dx / len, y: dy / len, z: dz / len }, len + 2) - len) > 0.5) continue
            // The body follows the rope: feet and head need to clear everything too.
            const clear = [0.4, TALL].every(up => canSee(this.map, { x, y: floor[b] + up, z }, { x: lip!.x + ux * 0.6, y: lip!.y - 1 + up, z: lip!.z + uz * 0.6 }))
            if (!clear) continue
            pairs.set(key, had + 1)
            this.special('hook', b, a, len / HOOK.speed * 8 + 5, lip)
          }
        }
      }
    }
  }
  /** The top of the face below a high edge. */
  private lip(a: number, ux: number, uz: number): Vec3 | null {
    const y = this.floor[a] - 0.25
    for (let t = 1; t > -0.6; t -= 0.1) {
      const x = this.x(a) + ux * t, z = this.z(a) + uz * t
      if (this.ground(x, z) < y && this.hits(x, z, y - 0.05, 0.01, 0.1) === -Infinity) continue
      // Room to be pulled up past the edge, and in over it.
      const qx = x + ux * 0.5, qz = z + uz * 0.5
      // A door right below the edge would let us fly in under it.
      if (this.ground(x, z) < y - 1.5 && this.hits(x - ux * 0.05, z - uz * 0.05, y - 1.6, 0.01, 0.1) === -Infinity) return null
      return this.hits(qx, qz, y - 2, R, TALL + 2.3) > -Infinity || this.hits(x - ux * 0.3, z - uz * 0.3, y + 0.27) > -Infinity ? null
        // A little lower forgives a shaky hand.
        : { x, y: this.hits(x - ux * 0.02, z - uz * 0.02, y - 0.6, 0.01, 0.1) > -Infinity && this.ground(x, z) < y - 1 ? y - 0.45 : y, z }
    }
    return null
  }

  /** Splits the nodes into regions and links those. */
  private group() {
    const { n, count, link, region, col, specials, head, map, flags } = this
    const tile = (a: number) => { const c = col[a]; return Math.floor(Math.floor(c / n) / TILE) * n + Math.floor(c % n / TILE) }
    // Room for a buggy: level all round, twice over.
    const level = new Uint8Array(count)
    for (let a = 0; a < count; a++) {
      let ok = this.hops[a] === 0
      for (let d = 0; ok && d < 8; d++) { const b = link[a * 8 + d]; ok = b >= 0 && Math.abs(this.floor[b] - this.floor[a]) < 0.9 }
      level[a] = ok ? 1 : 0
    }
    const stack: number[] = []
    let regions = 0
    for (let s = 0; s < count; s++) {
      if (region[s] >= 0) continue
      const here = tile(s), id = regions++, mid = { x: 0, y: 0, z: 0 }
      let size = 0
      region[s] = id; stack.push(s)
      while (stack.length) {
        const a = stack.pop()!
        size++
        mid.x += this.x(a); mid.y += this.floor[a]; mid.z += this.z(a)
        for (let d = 0; d < 8; d++) {
          const b = link[a * 8 + d]
          if (b < 0 || region[b] >= 0 || link[b * 8 + 7 - d] !== a || tile(b) !== here) continue
          region[b] = id; stack.push(b)
        }
      }
      this.mid.push({ x: mid.x / size, y: mid.y / size, z: mid.z / size })
      this.out.push([])
    }
    const roads = new Map<number, boolean>(), road = (a: number) => {
      if (!map.roadAt) return false
      const x = Math.round(this.x(a) / 3), z = Math.round(this.z(a) / 3), key = x * 4096 + z
      let on = roads.get(key)
      if (on === undefined) roads.set(key, on = map.roadAt(x * 3, z * 3) > 0.3)
      return on
    }
    for (let a = 0; a < count; a++) {
      let wide = level[a] === 1
      for (let d = 0; wide && d < 8; d++) wide = level[link[a * 8 + d]] === 1
      if (wide) flags[a] |= WIDE
      if (wide && road(a)) flags[a] |= ROAD
      if (map.waterY - this.floor[a] > 0.5) this.weight[a] += 2
      if (map.lava.length && this.burns(this.x(a), this.z(a), this.floor[a], 3)) {
        // A brave path at best, and no road.
        this.weight[a] += this.burns(this.x(a), this.z(a), this.floor[a], 1.8) ? 14 : 4
        flags[a] &= ~(WIDE | ROAD)
      }
      let brink = false
      for (let d = 0; d < 8; d++) if (link[a * 8 + d] < 0) {
        this.weight[a] += 0.12
        const x = this.x(a) + DI[d], z = this.z(a) + DJ[d]
        brink ||= map.lava.length > 0 && this.burns(x, z, this.ground(x, z), 0.3)
      }
      // Keep to the middle of a bridge over lava.
      if (brink) this.weight[a] += 3
    }
    const pass = (ra: number, rb: number, cost: number, special: number, wide: boolean) => {
      const list = this.out[ra], old = list.find(p => p.to === rb)
      if (!old) list.push({ to: rb, cost, special, wide })
      else { if (cost < old.cost) { old.cost = cost; old.special = special } old.wide ||= wide }
    }
    const gap = (ra: number, rb: number) => { const p = this.mid[ra], q = this.mid[rb]; return Math.hypot(p.x - q.x, (p.y - q.y) * 0.5, p.z - q.z) }
    for (let a = 0; a < count; a++) {
      const ra = region[a]
      for (let d = 0; d < 8; d++) {
        const b = link[a * 8 + d]
        if (b >= 0 && region[b] !== ra) pass(ra, region[b], gap(ra, region[b]) + (this.hops[a] >> d & 1 ? 2 : 0), -1, (flags[a] & flags[b] & WIDE) > 0)
      }
      for (let s = head[a]; s >= 0; s = specials[s].next) {
        const { to, way } = specials[s], rb = region[to]
        if (rb === ra) continue
        pass(ra, rb, way === 'hop' || way === 'leap' || way === 'drop' ? gap(ra, rb) + 3 : this.trip(s), s, false)
      }
    }
  }

  /** The walk to the start of a special and from its end, plus the ride. */
  private trip(s: number): number {
    const { from, to, cost } = this.specials[s], p = this.mid[this.region[from]], q = this.mid[this.region[to]]
    return cost + (Math.hypot(this.x(from) - p.x, this.z(from) - p.z) + Math.hypot(this.x(to) - q.x, this.z(to) - q.z)) * 0.7
  }
  /** Extra metres for steps that bots got stuck at, shared by all of them. */
  readonly snags = new Map<number, number>()
  snag(a: number) { this.snags.set(a, Math.min(60, (this.snags.get(a) ?? 0) + 12)) }
  /** A special that does not work after all: only for those with no other way. */
  spoil(s: number) {
    const { specials, region } = this, bad = specials[s], ra = region[bad.from], rb = region[bad.to]
    bad.works = false
    bad.cost = 2000
    const pass = this.out[ra].find(p => p.to === rb)
    if (pass?.special !== s) return
    pass.cost = 2000
    for (let a = 0; a < specials.length; a++) {
      const o = specials[a]
      if (region[o.from] !== ra || region[o.to] !== rb || o.works === false || this.trip(a) >= pass.cost) continue
      pass.cost = this.trip(a); pass.special = a
    }
  }

  /** Keeps what can be reached from the spawns and left again. */
  private judge() {
    const { out, region, flags, count } = this
    const back: number[][] = out.map(() => [])
    out.forEach((list, a) => { for (const p of list) back[p.to].push(a) })
    const flood = (next: (r: number) => number[]) => {
      const seen = new Uint8Array(out.length), queue: number[] = []
      const visit = (r: number) => { if (!seen[r]) { seen[r] = 1; queue.push(r) } }
      for (const s of this.map.spawns) { const a = this.close(s.pos.x, s.pos.y, s.pos.z, 1.5, 2, 2); if (a >= 0) visit(region[a]) }
      for (let k = 0; k < queue.length; k++) next(queue[k]).forEach(visit)
      return seen
    }
    const to = flood(r => out[r].map(p => p.to)), from = flood(r => back[r])
    const good = to.map((v, r) => v & from[r])
    out.forEach((list, r) => { this.out[r] = good[r] ? list.filter(p => good[p.to]) : list })
    for (let a = 0; a < count; a++) if (good[region[a]]) { flags[a] |= OPEN
      // Nobody picks a spot beside lava, or on a pad, to go and stand on.
      if (this.weight[a] > 3.9) continue
      this.cells.push(a)
      if (flags[a] & EDGE) this.perches.push(a)
    }
  }

  // ---- questions ----

  open(a: number) { return a >= 0 && (this.flags[a] & OPEN) !== 0 }
  wide(a: number) { return (this.flags[a] & WIDE) !== 0 }
  road(a: number) { return (this.flags[a] & ROAD) !== 0 }
  /** First special from a node; follow `next` for more. */
  ways(a: number) { return this.head[a] }

  /** The floor under someone at this height, or -1. */
  nodeAt(x: number, z: number, y: number): number {
    const c = this.column(x, z)
    let best = -1
    for (let b = this.first[c]; b < this.first[c + 1]; b++) if (best < 0 || this.floor[b] <= y + 0.7) best = b
    return best
  }

  /** The usable node someone at a point can simply step to, or -1. */
  here(p: Vec3): number {
    const c = this.column(p.x, p.z), n = this.n
    // In the middle of a jump, what counts is the floor below.
    const py = this.stairAt(p.x, p.z, p.y)
    let best = -1, near = 2.2
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (let e = c + j * n + i, k = this.first[e] ?? 0; k < (this.first[e + 1] ?? 0); k++) {
      const x = this.x(k), z = this.z(k), d = Math.hypot(x - p.x, z - p.z) + Math.abs(this.floor[k] - py) * 0.8
      if (!(this.flags[k] & OPEN) || d >= near || this.floor[k] - py > JUMP) continue
      const y = Math.max(py, this.floor[k]) + PLAYER.step
      if (this.hits((x + p.x) / 2, (z + p.z) / 2, y, 0.3, 1.2) > -Infinity) continue
      // Under a low eave, the first bit counts most.
      const u = p.x + (x - p.x) * 0.2, v = p.z + (z - p.z) * 0.2
      if (this.hits(u, v, Math.max(py, this.stairAt(u, v, py)) + PLAYER.step, R, PLAYER.height - PLAYER.step) > -Infinity) continue
      near = d; best = k
    }
    return best
  }

  /** The closest usable node to a point. */
  nearest(x: number, z: number, y: number): number {
    const c = this.column(x, z), n = this.n, i0 = c % n, j0 = (c - i0) / n
    let best = -1, far = Infinity, last = 60
    for (let r = 0; r <= last; r++) {
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : r * 2) {
        if (i0 + i < 0 || j0 + j < 0 || i0 + i >= n || j0 + j >= n) continue
        const e = c + j * n + i
        for (let k = this.first[e]; k < this.first[e + 1]; k++) {
          if (!(this.flags[k] & OPEN)) continue
          const rise = this.floor[k] - y, d = Math.hypot(this.x(k) - x, this.z(k) - z) + (rise > 0 ? rise * 2.5 : -rise)
          if (d < far) { far = d; best = k }
        }
      }
      if (best >= 0) last = Math.min(last, r + 3, Math.ceil(far))
    }
    return best >= 0 ? best : (this.cells[0] ?? 0)
  }

  /** True when a straight walk from a point to a node hits nothing and never leaves the floor. */
  straight(from: Vec3, to: number): boolean {
    const dx = this.x(to) - from.x, dz = this.z(to) - from.z, len = Math.hypot(dx, dz)
    let y = from.y
    for (let t = 0.5; t < len; t += 0.5) {
      const x = from.x + dx * t / len, z = from.z + dz * t / len, a = this.nodeAt(x, z, y)
      if (a < 0 || this.weight[a] > 2.5 || Math.abs(this.floor[a] - y) > PLAYER.step) return false
      y = this.floor[a]
      // The real footing here may be higher than the middle of the cell, and the headroom less.
      if (this.hits(x, z, Math.max(y, this.stairAt(x, z, y)) + PLAYER.step, 0.42, TALL - PLAYER.step) > -Infinity) return false
    }
    return Math.abs(this.floor[to] - y) <= PLAYER.step
  }

  /** May someone at height y step to (x, z) without hitting a wall, lava, the sea or a drop deeper than `drop`?
   *  Edges of lava are out, unless they stand on one as bad already (`edgy`). */
  safe(x: number, z: number, y: number, drop = 2.5, edgy = 0): boolean {
    const a = this.nodeAt(x, z, y)
    return a >= 0 && !this.fatal(x, z, y + 0.6) && this.floor[a] - y < 1 && y - this.floor[a] < drop && (this.weight[a] < 4 || this.weight[a] <= edgy) && this.hits(x, z, Math.max(y, this.stairAt(x, z, y)) + PLAYER.step, R, TALL - PLAYER.step) === -Infinity
  }
  /** Would someone at height y who goes to (x, z) end in lava or the sea? */
  fatal(x: number, z: number, y: number): boolean { return this.bad(x, z, this.stairAt(x, z, y), 0.3) }
  /** The first thing below a point: a floor height, or null for lava, deep water or land too steep to stand on. */
  below(x: number, z: number, y: number): number | null {
    if (this.fatal(x, z, y)) return null
    const c = this.column(x, z)
    let best: number | null = null
    for (let b = this.first[c]; b < this.first[c + 1]; b++) if (this.floor[b] <= y + 0.3) best = this.floor[b]
    return best
  }

  /** Bytes held, roughly. */
  get bytes(): number {
    const own = Object.values(this).reduce((n: number, v) => n + (ArrayBuffer.isView(v) ? v.byteLength : 0), 0)
    const lists = this.near.first.byteLength + this.near.list.byteLength
    return own + lists + this.specials.length * 100 + this.mid.length * 90 + this.out.reduce((n, l) => n + 24 + l.length * 48, 0) + (this.cells.length + this.perches.length) * 8
  }
}

const built = new WeakMap<MapDef, Nav>()
export function navFor(world: MapDef): Nav {
  const map = baseMap(world)
  let nav = built.get(map)
  if (!nav) built.set(map, (nav = new Nav(map)))
  return nav
}
