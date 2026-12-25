// The solids round a point, so per-frame questions do not go through every box of a big map.
import { PROPS, propBoxes } from '../../shared/props.ts'
import type { Box, MapDef, PropId, Vec3 } from '../../shared/types.ts'

/** Things too small to push the camera about: trees, posts, crates, sofas. They turn to glass while they are in the way. */
export const FADES = new Set((Object.keys(PROPS) as PropId[]).filter((id) => {
  const { solid } = PROPS[id], reach = (k: 0 | 2) => Math.max(0, ...solid.map((p) => Math.abs(p[k]) + p[k + 3 as 3 | 5] / 2)) * 2
  const wide = Math.max(reach(0), reach(2)), tall = Math.max(0, ...solid.map((p) => p[1] + p[4]))
  return wide <= 2.2 || (tall <= 1.7 && wide <= 4.5)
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
 * How much of the way from `a` to `b`, 0 to 1, a ball of this radius can go. A ball that starts out closer to something than
 * that is as small as it has to be there, so it can slide along a wall or under a ceiling it already touches.
 */
export function sweep(map: MapDef, a: Vec3, b: Vec3, radius: number): number {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz)
  if (len < 1e-4) return 1
  let best = 1
  for (const { min, max } of map.boxes) {
    if (min.x - radius > Math.max(a.x, b.x) || max.x + radius < Math.min(a.x, b.x) || min.z - radius > Math.max(a.z, b.z) || max.z + radius < Math.min(a.z, b.z) || min.y - radius > Math.max(a.y, b.y) || max.y + radius < Math.min(a.y, b.y)) continue
    const apart = Math.max(min.x - a.x, a.x - max.x, min.y - a.y, a.y - max.y, min.z - a.z, a.z - max.z)
    // Inside it already: nothing sensible to say.
    if (apart < 0) continue
    const r = Math.min(radius, Math.max(0, apart - 0.01))
    let from = 0, to = best
    for (const [p, d, lo, hi] of [[a.x, dx, min.x, max.x], [a.y, dy, min.y, max.y], [a.z, dz, min.z, max.z]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo - r || p > hi + r) { from = 2; break } continue }
      const t = (lo - r - p) / d, u = (hi + r - p) / d
      from = Math.max(from, Math.min(t, u))
      to = Math.min(to, Math.max(t, u))
    }
    if (from <= to) best = Math.min(best, from)
  }
  const ground = (t: number) => a.y + dy * t - Math.max(map.heightAt(a.x + dx * t, a.z + dz * t), map.waterY), start = Math.min(radius, Math.max(0.05, ground(0) - 0.01))
  for (let t = 0, step = 0.25 / len; t < best; t += step) {
    if (ground(Math.min(best, t + step)) >= start) continue
    let lo = t, hi = Math.min(best, t + step)
    for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (ground(m) < start) hi = m; else lo = m }
    return lo
  }
  return best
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
