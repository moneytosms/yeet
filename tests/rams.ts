// How deep the buggy's drawn body gets into solids when driven at stairs and corners:  npx tsx tests/rams.ts [map...]
import { BUGGY } from '../src/shared/constants.ts'
import { boxesNear } from '../src/shared/space.ts'
import { driveBuggy, stance } from '../src/shared/vehicles.ts'
import { getMap, READY } from '../src/shared/maps.ts'
import type { Box, MapDef, MapId, Vehicle } from '../src/shared/types.ts'
import { random } from '../src/shared/rng.ts'
import { input } from './helpers.ts'

/** Is there something solid 25 cm or more inside the drawn body, above the underside? */
function clips(v: Vehicle, map: MapDef, slope: number) {
  const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), w = BUGGY.width / 2 - 0.25, l = BUGGY.length / 2 - 0.25
  for (let a = -l; a <= l + 1e-6; a += l / 4) for (let s = -w; s <= w + 1e-6; s += w / 2) {
    const x = v.pos.x + fx * a - fz * s, z = v.pos.z + fz * a + fx * s, low = v.pos.y + slope * a + 0.6, high = v.pos.y + slope * a + 1.3
    for (const n of boxesNear(map, x, z)) {
      const b = map.boxes[n]
      if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y > low && b.min.y < high) return `box top+${(b.max.y - v.pos.y).toFixed(2)} bot+${(b.min.y - v.pos.y).toFixed(2)} ${(b.max.x - b.min.x).toFixed(1)}x${(b.max.z - b.min.z).toFixed(1)} at a ${a.toFixed(1)} s ${s.toFixed(1)} slope ${slope.toFixed(2)}`
    }
  }
  return ''
}

/** Steps: a box with a neighbour a small rise above it. */
function steps(map: MapDef): Box[] {
  return map.boxes.filter(b => b.max.y - map.heightAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) < 1.2 && boxesNear(map, (b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2).some(n => {
    const o = map.boxes[n], up = o.max.y - b.max.y
    return up > 0.2 && up < 0.6 && o.min.x <= b.max.x + 0.05 && o.max.x >= b.min.x - 0.05 && o.min.z <= b.max.z + 0.05 && o.max.z >= b.min.z - 0.05
  }))
}
/** Walls and posts that reach the ground. */
const walls = (map: MapDef) => map.boxes.filter(b => {
  const h = map.heightAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2)
  return b.min.y < h + 0.6 && b.max.y > h + 1.5
})

let all = 0, bad = 0, said = 0
for (const id of (process.argv.slice(2).length ? process.argv.slice(2) : READY) as MapId[]) {
  const map = getMap(id), seed = { rng: 7 }, rng = () => random(seed)
  const run = (kind: string, targets: Box[], count: number) => {
    let rams = 0, clipped = 0, stuck = 0, long = 0
    for (let n = 0; rams < count && n < count * 20; n++) {
      const b = targets[Math.floor(rng() * targets.length)]
      const tx = b.min.x + rng() * (b.max.x - b.min.x), tz = b.min.z + rng() * (b.max.z - b.min.z)
      const from = rng() * Math.PI * 2, far = 7 + rng() * 6, x = tx + Math.sin(from) * far, z = tz + Math.cos(from) * far, y = map.heightAt(x, z)
      const v: Vehicle = { id: 1, pos: { x, y, z }, yaw: from, vel: { x: 0, y: 0, z: 0 }, hp: 1, alive: true, seats: [1, null] }
      if (y <= map.waterY || Math.abs(y - map.heightAt(tx, tz)) > 2 || clips(v, map, 0)) continue
      const sp = rng() * 16
      v.vel = { x: -Math.sin(from) * sp, y: 0, z: -Math.cos(from) * sp }
      let hit = false, met = false, start = false, ticks = 0
      for (let t = 0; t < 75; t++) {
                driveBuggy(v, input({ moveZ: 1 }), map)
        // The lean it is drawn with, as actors.ts does it.
        const s = stance(v, map), slope = v.pos.y - s.height < 0.6 ? Math.max(-0.55, Math.min(0.55, s.slope)) : Math.max(-0.3, Math.min(0.3, v.vel.y * 0.03))
        if (Math.hypot(v.pos.x - tx, v.pos.z - tz) < 3) met = true
        // The body is drawn level or along its slope: inside either way is inside.
        const why = clips(v, map, slope)
        if (why) ticks++
        if (why && t < 3) start = true
        else if (why) { if (!hit && process.env.WHY && said++ < 40) console.log(why, 't', t, 'vy', v.vel.y.toFixed(1)); hit = true }
      }
      if (!met || start) continue
      rams++
      if (hit) clipped++
      if (ticks >= 4) long++
      // Backing off, or failing that driving on with the wheel turned, must get it away.
      let free = false
      for (const [moveZ, moveX] of [[-1, 0], [-1, 1], [-1, -1], [1, 1], [1, -1]]) {
        const u = { ...v, pos: { ...v.pos }, vel: { ...v.vel } }
        for (let t = 0; t < 45 && !free; t++) { driveBuggy(u, input({ moveZ, moveX }), map); free = Math.hypot(u.pos.x - v.pos.x, u.pos.z - v.pos.z) > 2 }
        if (free) break
      }
      if (!free) stuck++
    }
    all += rams; bad += clipped
    console.log(`${id} ${kind}: ${rams} rams, clipped ${(clipped / rams * 100).toFixed(1)}% (for 0.1 s or more ${(long / rams * 100).toFixed(1)}%), stuck for good ${(stuck / rams * 100).toFixed(1)}%`)
  }
  run('stairs', steps(map), 600)
  run('walls', walls(map), 600)
}
console.log(`all: ${(bad / all * 100).toFixed(1)}% of ${all}`)
