// The solids round a point, so per-frame questions do not go through every box of a big map.
import { PROPS, propBoxes } from '../../shared/props.ts'
import type { Box, MapDef, PropId, Vec3 } from '../../shared/types.ts'

/** Things too small to push the camera about: trees, posts, crates, sofas, single rocks. They turn to glass while they are in the way. */
export const FADES = new Set((Object.keys(PROPS) as PropId[]).filter((id) => {
  const { solid } = PROPS[id], reach = (k: 0 | 2) => Math.max(0, ...solid.map((p) => Math.abs(p[k]) + p[k + 3 as 3 | 5] / 2)) * 2
  const wide = Math.max(reach(0), reach(2)), tall = Math.max(0, ...solid.map((p) => p[1] + p[4]))
  return wide <= 2.2 || (tall <= 2.6 && wide <= 3.6) || (tall <= 1.7 && wide <= 4.5)
}))
const keyOf = ({ min, max }: Box) => `${min.x},${min.y},${min.z},${max.x},${max.y},${max.z}`
/** The boxes of a map that the camera goes through: whatever fades, and posts and rails that hide next to nothing. */
export function lightBoxes(map: MapDef): Set<Box> {
  const fading = new Set(map.props.filter((p) => FADES.has(p.model)).flatMap((p) => propBoxes(p).map(keyOf)))
  return new Set(map.boxes.filter((b) => {
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z, h = b.max.y - b.min.y
    return Math.max(w, d) < 0.6 || (Math.min(w, d) <= 0.3 && h <= 1.2 && h > 0.5) || fading.has(keyOf(b))
  }))
}

/**
 * How much of the way from `a` to `b`, 0 to 1, a ball of this radius can go. Where it starts out closer to something than that
 * it is as flat as it has to be, so it slides along walls and under ceilings it already touches.
 */
export function sweep(map: MapDef, a: Vec3, b: Vec3, radius: number): number {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz)
  if (len < 1e-4) return 1
  const lo = (p: number, q: number) => Math.min(p, q) - radius, hi = (p: number, q: number) => Math.max(p, q) + radius
  const x0 = lo(a.x, b.x), x1 = hi(a.x, b.x), y0 = lo(a.y, b.y), y1 = hi(a.y, b.y), z0 = lo(a.z, b.z), z1 = hi(a.z, b.z), near: Box[] = []
  let flat = radius, tall = radius
  for (const box of map.boxes) {
    const { min, max } = box
    if (min.x > x1 || max.x < x0 || min.z > z1 || max.z < z0 || min.y > y1 || max.y < y0) continue
    const side = Math.max(min.x - a.x, a.x - max.x, min.z - a.z, a.z - max.z), over = Math.max(min.y - a.y, a.y - max.y)
    // Inside it already: nothing sensible to say.
    if (Math.max(side, over) < 0) continue
    near.push(box)
    if (side >= over) flat = Math.min(flat, Math.max(0, side - 0.01))
    else tall = Math.min(tall, Math.max(0, over - 0.01))
  }
  let best = 1
  for (const { min, max } of near) {
    let from = 0, to = best
    for (const [p, d, lo, hi, r] of [[a.x, dx, min.x, max.x, flat], [a.y, dy, min.y, max.y, tall], [a.z, dz, min.z, max.z, flat]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo - r || p > hi + r) { from = 2; break } continue }
      const t = (lo - r - p) / d, u = (hi + r - p) / d
      from = Math.max(from, Math.min(t, u))
      to = Math.min(to, Math.max(t, u))
    }
    if (from <= to) best = from
  }
  // Slopes rise beside the ball, not only under it. Water does not matter to whoever is in it already.
  const sea = a.y > map.waterY ? map.waterY : -Infinity
  const ground = (t: number) => a.y + dy * t - Math.max(landAround(map, a.x + dx * t, a.z + dz * t, radius), sea), start = Math.min(radius, ground(0) - 0.01)
  for (let t = 0, step = 0.25 / len; t < best; t += step) {
    if (ground(Math.min(best, t + step)) >= start) continue
    let lo = t, hi = Math.min(best, t + step)
    for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (ground(m) < start) hi = m; else lo = m }
    return lo
  }
  return best
}

/** The highest land within reach of a point. */
export function landAround(map: MapDef, x: number, z: number, r: number): number {
  const d = r * 0.7
  return Math.max(map.heightAt(x, z), map.heightAt(x + r, z), map.heightAt(x - r, z), map.heightAt(x, z + r), map.heightAt(x, z - r),
    map.heightAt(x + d, z + d), map.heightAt(x - d, z + d), map.heightAt(x + d, z - d), map.heightAt(x - d, z - d))
}

export const boxesNear = (boxes: Box[], x: number, z: number, r: number) =>
  boxes.filter((b) => b.max.x > x - r && b.min.x < x + r && b.max.z > z - r && b.min.z < z + r)

/** The same map with only the solids near a moving point, refreshed as it moves. */
export class Near {
  private at = { x: Infinity, z: Infinity }
  map: MapDef
  constructor(private whole: MapDef, private reach: number) { this.map = whole }
  /** Another version of the same place, as when something is built on it. */
  set(whole: MapDef) { this.whole = whole; this.at = { x: Infinity, z: Infinity } }
  follow(x: number, z: number): MapDef {
    if (Math.hypot(x - this.at.x, z - this.at.z) > this.reach / 4) {
      this.at = { x, z }
      this.map = { ...this.whole, boxes: boxesNear(this.whole.boxes, x, z, this.reach * 1.25) }
    }
    return this.map
  }
}

/** Height of the first ground, roof or water surface at or below y. */
export function floorBelow(map: MapDef, x: number, y: number, z: number): number {
  let floor = Math.max(map.heightAt(x, z), map.waterY)
  for (const b of map.boxes) if (b.max.y <= y && b.max.y > floor && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z) floor = b.max.y
  return floor
}
