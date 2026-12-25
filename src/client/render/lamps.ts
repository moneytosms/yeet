// Everything on a map that shines by itself, found in the models: lit windows, bulbs, signs, torches, and the lava.
import * as THREE from 'three'
import type { MapDef } from '../../shared/types.ts'
import type { Lamp } from './bake.ts'
import { flat, type Models } from './models.ts'

/** Glowing faces of one model, gathered into patches about a cell wide. */
function patches(geo: THREE.BufferGeometry): Lamp[] {
  const P = geo.attributes.position, C = geo.attributes.color, M = geo.attributes.mask, I = geo.index!, found = new Map<string, Lamp & { area: number }>()
  const [a, b, c, n, mid] = Array.from({ length: 5 }, () => new THREE.Vector3())
  for (let t = 0; t < I.count; t += 3) {
    const i = I.getX(t), j = I.getX(t + 1), k = I.getX(t + 2)
    if (!M.getY(i)) continue
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, j); c.fromBufferAttribute(P, k)
    mid.copy(a).add(b).add(c).divideScalar(3)
    n.copy(b).sub(a).cross(c.sub(a))
    const area = n.length() / 2
    if (area < 1e-5) continue
    n.normalize()
    const side = [n.x, n.y, n.z].map((v) => Math.round(v)).join(), key = `${side},${[mid.x, mid.y, mid.z].map((v) => Math.round(v / 1.6)).join()}`
    let l = found.get(key)
    if (!l) found.set(key, (l = { pos: { x: 0, y: 0, z: 0 }, nor: { x: n.x, y: n.y, z: n.z }, r: 0, g: 0, b: 0, area: 0 }))
    l.pos.x += mid.x * area; l.pos.y += mid.y * area; l.pos.z += mid.z * area
    l.r += C.getX(i) * area; l.g += C.getY(i) * area; l.b += C.getZ(i) * area
    l.area += area
  }
  return [...found.values()].filter((l) => l.area > 0.004).map((l) => {
    // A small bulb is as bright as a large pane is broad.
    const most = 1.6 / Math.max(1.6, l.area), more = Math.min(6, 0.35 / Math.sqrt(l.area) + 0.65) * 6
    return { pos: { x: l.pos.x / l.area, y: l.pos.y / l.area, z: l.pos.z / l.area }, nor: l.nor, r: l.r * most * more, g: l.g * most * more, b: l.b * most * more }
  })
}

export function lampsOf(map: MapDef, models: Models): Lamp[] {
  const known = new Map<string, Lamp[]>(), out: Lamp[] = []
  for (const p of map.props) {
    let own = known.get(p.model)
    if (!own) { const geo = flat(models[p.model][1]); known.set(p.model, (own = geo ? patches(geo) : [])) }
    const sin = [0, 1, 0, -1][p.rot], cos = [1, 0, -1, 0][p.rot]
    for (const l of own) out.push({ ...l, pos: { x: p.pos.x + l.pos.x * cos + l.pos.z * sin, y: p.pos.y + l.pos.y, z: p.pos.z - l.pos.x * sin + l.pos.z * cos }, nor: { x: l.nor.x * cos + l.nor.z * sin, y: l.nor.y, z: -l.nor.x * sin + l.nor.z * cos } })
  }
  for (const { pos, radius } of map.lava) for (let z = -radius; z <= radius; z += 3) for (let x = -radius; x <= radius; x += 3) {
    if (Math.hypot(x, z) <= radius) out.push({ pos: { x: pos.x + x, y: pos.y + 0.3, z: pos.z + z }, nor: { x: 0, y: 1, z: 0 }, r: 9, g: 2.4, b: 0.05 })
  }
  return out
}
