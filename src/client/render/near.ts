// The solids round a point, so per-frame questions do not go through every box of a big map.
import type { Box, MapDef } from '../../shared/types.ts'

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
