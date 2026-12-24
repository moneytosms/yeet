// Finds walking routes over the volcano with the real movement limits. Used by the tests and the preview only.
// Like map/nav.ts, which only reaches 104 m from the middle.
import { PLAYER } from '../../constants.ts'
import type { Box, MapDef, Vec3 } from '../../types.ts'

const HALF = 176, SIZE = HALF * 2 + 1, EPS = 1e-3
/** A little under the real jump height, so every route has slack. */
const JUMP = 1.42
/** Falling never hurts. */
const DROP = 60

const cell = (x: number, z: number) => Math.abs(x) > HALF || Math.abs(z) > HALF ? -1 : (Math.round(z) + HALF) * SIZE + Math.round(x) + HALF
const over = (b: Box, x: number, z: number) => x + PLAYER.radius > b.min.x + EPS && x - PLAYER.radius < b.max.x - EPS && z + PLAYER.radius > b.min.z + EPS && z - PLAYER.radius < b.max.z - EPS

export interface Spot { pos: Vec3; cost: number; from: Spot | null }

export class Walk {
  private near: Box[][] = Array.from({ length: SIZE * SIZE }, () => [])
  private known: (number[] | undefined)[] = []
  constructor(readonly map: MapDef) {
    for (const b of map.boxes)
      for (let z = Math.floor(b.min.z - 1); z <= Math.ceil(b.max.z + 1); z++) for (let x = Math.floor(b.min.x - 1); x <= Math.ceil(b.max.x + 1); x++)
        this.near[cell(x, z)]?.push(b)
  }
  boxesAt(x: number, z: number) { return this.near[cell(x, z)] ?? [] }
  /** Would a player with feet here be inside something? */
  inside(x: number, y: number, z: number) {
    return this.boxesAt(x, z).some(b => over(b, x, z) && y + PLAYER.height > b.min.y + EPS && y < b.max.y - EPS)
  }
  /** Heights a player can stand at in the middle of a cell. */
  floors(x: number, z: number): number[] { return this.known[cell(x, z)] ??= this.find(x, z) }
  private find(x: number, z: number): number[] {
    const { map } = this, land = map.heightAt(x, z), out: number[] = []
    const slope = Math.hypot(map.heightAt(x + 0.5, z) - map.heightAt(x - 0.5, z), map.heightAt(x, z + 0.5) - map.heightAt(x, z - 0.5))
    const hot = map.lava.some(l => Math.hypot(x - l.pos.x, z - l.pos.z) < l.radius && land <= l.pos.y)
    if (slope <= 1.2 && !hot && map.waterY - land < 1 && !this.inside(x, land, z)) out.push(land)
    for (const b of this.boxesAt(x, z)) if (b.max.y > land && over(b, x, z) && !this.inside(x, b.max.y, z) && !out.includes(b.max.y)) out.push(b.max.y)
    return out
  }
  nearest(p: Vec3): Vec3[] {
    const x = Math.round(p.x), z = Math.round(p.z)
    return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
      .flatMap(([i, j]) => this.floors(x + i, z + j).map(y => ({ x: x + i, y, z: z + j })))
      .filter(q => Math.abs(q.y - p.y) < 0.9)
  }
  /** Cheapest routes from one point to everywhere. `back` follows every step the other way: from where can this point be reached? */
  explore(start: Vec3, back = false, limit = Infinity) {
    const best = new Map<number, Spot>(), buckets: Spot[][] = [], done = new Set<Spot>()
    const key = (p: Vec3) => cell(p.x, p.z) * 512 + Math.round((p.y + 10) * 4)
    const add = (n: Spot) => {
      const k = key(n.pos), old = best.get(k)
      if (old && old.cost <= n.cost) return
      best.set(k, n);
      (buckets[Math.floor(n.cost * 2)] ??= []).push(n)
    }
    for (const pos of this.nearest(start).slice(0, 1)) add({ pos, cost: 0, from: null })
    for (let b = 0; b < buckets.length; b++) for (const n of buckets[b] ?? []) {
      if (n.cost > limit || done.has(n) || best.get(key(n.pos)) !== n) continue
      done.add(n)
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        if (!i && !j) continue
        const { x, y, z } = n.pos
        // A running jump over a gap: up to 4 m, landing no more than a step higher or lower.
        if (!this.floors(x + i, z + j).some(h => Math.abs(h - y) < 1)) for (let k = 2; k * Math.hypot(i, j) <= 4.3; k++) {
          const to = this.floors(x + i * k, z + j * k).find(h => Math.abs(h - y) <= PLAYER.step)
          if (to === undefined) continue
          const over = Math.max(y, to)
          if (Array.from({ length: k * 2 + 1 }, (_, n) => n / 2).every(t => !this.inside(x + i * t, over + (t && t < k ? 0.9 : 0.05), z + j * t)))
            add({ pos: { x: x + i * k, y: to, z: z + j * k }, cost: n.cost + k * Math.hypot(i, j) + 3, from: n })
          break
        }
        for (const to of this.floors(x + i, z + j)) {
          const rise = back ? y - to : to - y, jump = rise > PLAYER.step
          if (rise > JUMP || rise < -DROP) continue
          const high = Math.max(y, to) + (jump ? 0.1 : 0)
          if (this.inside(x, high, z) || this.inside(x + i, high, z + j) || [0.33, 0.67].some(t => this.inside(x + i * t, high, z + j * t))) continue
          add({ pos: { x: x + i, y: to, z: z + j }, cost: n.cost + Math.hypot(i, j) + (jump ? 2 : 0), from: n })
        }
      }
    }
    return {
      all: best,
      reach: (to: Vec3): Vec3[] | null => {
        const end = this.nearest(to).map(p => best.get(key(p))).filter(n => n !== undefined).sort((a, b) => a.cost - b.cost)[0]
        if (!end) return null
        const path: Vec3[] = []
        for (let n: Spot | null = end; n; n = n.from) path.unshift(n.pos)
        return path
      },
    }
  }
}
