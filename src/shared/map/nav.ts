// Finds walking routes over the island with the real movement limits. Used by the map tests and the preview tool.
import { PLAYER } from '../constants.ts'
import type { Box, MapDef, Vec3 } from '../types.ts'

const HALF = 192, SIZE = HALF * 2 + 1, EPS = 1e-3
/** A little under the real jump height, so every route has slack. */
const JUMP = 1.42
const DROP = 5

export interface Nav { map: MapDef; near: Box[][]; known: (number[] | undefined)[] }
interface Node { pos: Vec3; cost: number; from: Node | null; done: boolean }

export function createNav(map: MapDef): Nav {
  const near: Box[][] = Array.from({ length: SIZE * SIZE }, () => [])
  for (const b of map.boxes)
    for (let z = Math.floor(b.min.z - 1); z <= Math.ceil(b.max.z + 1); z++) for (let x = Math.floor(b.min.x - 1); x <= Math.ceil(b.max.x + 1); x++)
      near[cell(x, z)]?.push(b)
  return { map, near, known: [] }
}
const cell = (x: number, z: number) => Math.abs(x) > HALF || Math.abs(z) > HALF ? -1 : (Math.round(z) + HALF) * SIZE + Math.round(x) + HALF
const over = (b: Box, x: number, z: number) => x + PLAYER.radius > b.min.x + EPS && x - PLAYER.radius < b.max.x - EPS && z + PLAYER.radius > b.min.z + EPS && z - PLAYER.radius < b.max.z - EPS
const inside = (nav: Nav, x: number, y: number, z: number) =>
  (nav.near[cell(x, z)] ?? []).some(b => over(b, x, z) && y + PLAYER.height > b.min.y + EPS && y < b.max.y - EPS)

/** Heights a player can stand at in the middle of a cell. */
const floors = (nav: Nav, x: number, z: number) => nav.known[cell(x, z)] ??= findFloors(nav, x, z)
function findFloors(nav: Nav, x: number, z: number): number[] {
  const { map } = nav, land = map.heightAt(x, z), out: number[] = []
  const slope = Math.hypot(map.heightAt(x + 0.5, z) - map.heightAt(x - 0.5, z), map.heightAt(x, z + 0.5) - map.heightAt(x, z - 0.5))
  if (slope <= 1.2 && map.waterY - land < 1 && !inside(nav, x, land, z)) out.push(land)
  for (const b of nav.near[cell(x, z)] ?? []) if (b.max.y > land && over(b, x, z) && !inside(nav, x, b.max.y, z)) out.push(b.max.y)
  return out
}

const key = (x: number, y: number, z: number) => cell(x, z) * 1024 + Math.round((y + 10) * 4)

/** Cheapest routes from one point to everywhere: standing spots by cell. */
export function explore(nav: Nav, start: Vec3): { reach(to: Vec3): Vec3[] | null; size: number } {
  const best = new Map<number, Node>(), buckets: Node[][] = []
  const add = (n: Node) => {
    const k = key(n.pos.x, n.pos.y, n.pos.z), old = best.get(k)
    if (old && old.cost <= n.cost) return
    best.set(k, n);
    (buckets[Math.floor(n.cost * 2)] ??= []).push(n)
  }
  const nearest = (p: Vec3) => {
    const x = Math.round(p.x), z = Math.round(p.z)
    return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
      .flatMap(([i, j]) => floors(nav, x + i, z + j).map(y => ({ x: x + i, y, z: z + j })))
      .filter(q => Math.abs(q.y - p.y) < 0.9)
  }
  for (const pos of nearest(start).slice(0, 1)) add({ pos, cost: 0, from: null, done: false })
  for (let b = 0; b < buckets.length; b++) for (const n of buckets[b] ?? []) {
    if (n.done || best.get(key(n.pos.x, n.pos.y, n.pos.z)) !== n) continue
    n.done = true
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (!i && !j) continue
      const { x, y, z } = n.pos
      for (const to of floors(nav, x + i, z + j)) {
        const rise = to - y, jump = rise > PLAYER.step
        if (rise > JUMP || rise < -DROP) continue
        const high = Math.max(y, to) + (jump ? 0.1 : 0)
        const clear = !inside(nav, x, high, z) && [0.33, 0.67].every(t => !inside(nav, x + i * t, high, z + j * t)) && !inside(nav, x + i, high, z + j)
        if (clear) add({ pos: { x: x + i, y: to, z: z + j }, cost: n.cost + Math.hypot(i, j) + (jump ? 2 : 0), from: n, done: false })
      }
    }
  }
  return {
    size: best.size,
    reach(to) {
      const ends = nearest(to).map(p => best.get(key(p.x, p.y, p.z))).filter(n => n !== undefined).sort((a, b) => a.cost - b.cost)
      if (!ends.length) return null
      const path: Vec3[] = []
      for (let n: Node | null = ends[0]; n; n = n.from) path.unshift(n.pos)
      return path
    },
  }
}
