// npx tsx tools/art/scout.ts <map> [x z reach] : open, level places with something to see behind them, for shots.ts.
import { getMap } from '../../src/shared/maps.ts'
import { floorBelow } from '../../src/client/render/near.ts'
import type { MapId } from '../../src/shared/types.ts'
const [id = 'island', cx = '0', cz = '0', reach = '60', clear = '5'] = process.argv.slice(2)
const map = getMap(id as MapId), R = +clear, out: { s: number; t: string; x: number; z: number }[] = []
for (let x = +cx - +reach; x <= +cx + +reach; x += 3) for (let z = +cz - +reach; z <= +cz + +reach; z += 3) {
  const y = floorBelow(map, x, 500, z)
  if (y < map.waterY + 0.3) continue
  const ring = [...Array(16)].map((_, i) => { const a = (i / 16) * 6.283, r = i % 2 ? R : R * 0.55; return Math.abs(floorBelow(map, x + Math.cos(a) * r, y + 1.5, z + Math.sin(a) * r) - y) })
  if (Math.max(...ring) > 0.7) continue
  const blocks = (px: number, pz: number, r: number) => map.boxes.some((b) => b.max.y > y + 0.7 && b.min.y < y + 3.5 && px > b.min.x - r && px < b.max.x + r && pz > b.min.z - r && pz < b.max.z + r)
  if (blocks(x, z, R * 0.8)) continue
  for (let k = 0; k < 16; k++) {
    const yaw = (k / 16) * 6.283, f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }
    if ([3, 5, 7].some((d) => blocks(x - f.x * d, z - f.z * d, 1))) continue
    // The sun should come from behind the camera, to one side.
    const s = map.look.sun, lit = -(f.x * s.x + f.z * s.z) / Math.hypot(s.x, s.z)
    let see = 0
    for (const b of map.boxes) { const dx = (b.min.x + b.max.x) / 2 - x, dz = (b.min.z + b.max.z) / 2 - z, d = Math.hypot(dx, dz), a = (dx * f.x + dz * f.z) / d; if (d > R + 4 && d < 60 && a > 0.85) see += Math.min(6, Math.max(0, b.max.y - y - 1)) / 6 * (b.max.x - b.min.x > 1.5 ? 1 : 0.2) }
    out.push({ s: Math.min(see, 25) / 25 + (lit > 0.1 && lit < 0.95 ? 0.6 : lit > 0 ? 0.3 : 0), t: `x: ${x}, z: ${z}, yaw: ${yaw.toFixed(2)}  y ${y.toFixed(1)} lit ${lit.toFixed(2)} see ${see.toFixed(0)}`, x, z })
  }
}
const kept: typeof out = []
for (const o of out.sort((a, b) => b.s - a.s)) if (kept.length < 9 && kept.every((k) => Math.hypot(k.x - o.x, k.z - o.z) > 14)) kept.push(o)
console.log(id, kept.map((k) => `\n  ${k.s.toFixed(2)} ${k.t}`).join(''))
