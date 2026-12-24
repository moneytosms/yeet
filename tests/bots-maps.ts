// Tall maps built only to test the bots: a town of enterable towers beside a lava mountain.
import { ISLAND } from '../src/shared/map.ts'
import type { Box, MapDef, Vec3 } from '../src/shared/types.ts'

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
const box = (x: number, y: number, z: number, w: number, h: number, d: number): Box =>
  ({ min: { x: x - w / 2, y, z: z - d / 2 }, max: { x: x + w / 2, y: y + h, z: z + d / 2 } })

export const FLOOR = 4
/** A 14 m square tower: an open stairwell on the west side, walls with gaps, a flat roof you can walk out onto. */
function tower(x: number, z: number, floors: number): Box[] {
  const out: Box[] = []
  for (let f = 0; f < floors; f++) {
    const y = f * FLOOR
    // Walls with a 2.6 m gap in the middle: doors on the ground, windows above.
    for (const s of [-1, 1]) {
      out.push(box(x + s * 4.15, y, z - 6.85, 5.7, FLOOR - 0.3, 0.3), box(x + s * 4.15, y, z + 6.85, 5.7, FLOOR - 0.3, 0.3))
      out.push(box(x + 6.85, y, z + s * 4.15, 0.3, FLOOR - 0.3, 5.7))
    }
    out.push(box(x - 6.85, y, z, 0.3, FLOOR - 0.3, 14))
    // Stairs climb towards -Z, then +Z on the next floor, each beside the last.
    const lane = f % 2 ? -3.1 : -5.4
    for (let k = 0; k < 8; k++) out.push(box(x + lane, y, z + (f % 2 ? -1 : 1) * (3.6 - k), 2.2, (k + 1) * 0.5, 1))
    // The slab above, open over this flight.
    const top = y + FLOOR - 0.3
    out.push(box(x + 2.5, top, z, 9, 0.3, 14), box(x - 4.5, top, z - 5.55, 5, 0.3, 2.9), box(x - 4.5, top, z + 5.55, 5, 0.3, 2.9))
    out.push(box(x + (f % 2 ? -5.4 : -3.1) - (f % 2 ? 0.05 : -0.05), top, z, 2.2, 0.3, 8.2))
  }
  return out
}

/**
 * Radius `r` land. West: a grid of towers 2 to 6 floors high with rope bridges and cables between roofs. East: a mountain with a
 * lava crater, a lava stream round its foot with plank bridges, pads, vents. `size` is towers per side.
 */
export function tallMap(r = 170, size = 5): MapDef {
  const boxes: Box[] = [], ziplines: MapDef['ziplines'] = [], pads: MapDef['pads'] = [], vents: MapDef['vents'] = []
  const cx = r * 0.45, peak = 34, k = r / 170
  const heightAt = (x: number, z: number) => {
    const d = Math.hypot(x, z), out = d - (r - 8)
    if (out > 0) return -out * 0.5
    const m = Math.hypot(x - cx, z) / k
    // Foot at 62 m, a moat of lava at 50, terraces up to the rim at 18, a crater inside 14.
    if (m < 14) return peak - 8 + Math.max(0, m - 8) * 1.33
    if (m < 18) return peak
    if (m < 46) { const s = (46 - m) / 28 * 4, step = Math.floor(s), f = s - step; return (step + Math.max(0, (f - 0.6) / 0.4)) * peak / 4 }
    if (m > 48 && m < 54) return -0.6
    return 0
  }
  const heights = (i: number, j: number) => 2 + (i * 2 + j * 3) % 5
  const px = (i: number) => (-0.88 * r + 20 * k) + i * 27 * k, pz = (j: number) => (j - (size - 1) / 2) * 27 * k
  const inside = (i: number, j: number) => i < size && j < size && Math.hypot(px(i), pz(j)) < r - 22
  for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) {
    if (!inside(i, j)) continue
    boxes.push(...tower(px(i), pz(j), heights(i, j)))
    if (j + 1 < size && inside(i, j + 1) && heights(i, j) === heights(i, j + 1) + 2) {
      const h = heights(i, j) * FLOOR, low = heights(i, j + 1) * FLOOR
      ziplines.push({ a: at(px(i), h + 2.2, pz(j) + 6), b: at(px(i), low + 2.2, pz(j + 1) - 6) })
    }
    if (i + 1 < size && inside(i + 1, j) && heights(i, j) === heights(i + 1, j) - 2)
      ziplines.push({ a: at(px(i + 1) - 5.5, heights(i + 1, j) * FLOOR + 2.2, pz(j)), b: at(px(i) + 5.5, heights(i, j) * FLOOR + 2.2, pz(j)) })
  }
  // From the tallest roof to the mountain, and from the rim back to town.
  ziplines.push({ a: at(cx - 16 * k, peak + 3.7, 0), b: at(cx - 66 * k, 2.4, 18) })
  for (const s of [-1, 1]) {
    boxes.push(box(cx, 0, s * 51 * k, 5, 0.5, 9 * k), box(cx + s * 51 * k, 0, 0, 9 * k, 0.5, 5))
    pads.push({ pos: at(cx + s * 20, 0, 58 * k), radius: 1.4, vel: at(-s * 3, 21, -14) })
    vents.push({ pos: at(cx - s * 58 * k, 0, -20), radius: 2, top: 20 })
    boxes.push(box(cx - s * 58 * k + s * 7, 0, -20, 8, 18, 8))
  }
  for (let n = 0; n < 60; n++) {
    const a = n * 2.4, d = 20 + n * 1.9 * k, x = Math.cos(a) * d * 0.5, z = Math.sin(a) * d
    if (Math.hypot(x - cx, z) > 60 * k && heightAt(x, z) === 0 && !boxes.some(b => x > b.min.x - 3 && x < b.max.x + 3 && z > b.min.z - 3 && z < b.max.z + 3))
      boxes.push(n % 3 ? box(x, 0, z, 3, 1.1, 1) : box(x, 0, z, 2.6, 2.6, 6))
  }
  const ground = (x: number, z: number) => at(x, heightAt(x, z), z)
  const street = (i: number, j: number) => ground(px(i) + 13.5 * k, pz(j) + 13.5 * k)
  const lava: MapDef['lava'] = [{ pos: at(cx, peak - 7.4, 0), radius: 7.5 * k }]
  // A ring of pools makes the stream.
  for (let n = 0; n < 40; n++) lava.push({ pos: at(cx + Math.cos(n * Math.PI / 20) * 51 * k, -0.3, Math.sin(n * Math.PI / 20) * 51 * k), radius: 3.4 * k })
  return {
    id: 'city', look: ISLAND.look, places: [], ziplines, pads, vents, lava, radius: r, waterY: -1, heightAt,
    roadAt: (x, z) => Math.abs(z) < 4 && x < cx - 60 * k || Math.abs(x + 8) < 4 ? 1 : 0,
    props: [], boxes,
    spawns: [
      ...[0, 1, 2, 3].map(n => ({ pos: street(0, n % size), yaw: -1.57, team: 1 as const })), { pos: street(1, 1), yaw: 0, team: 1 as const },
      ...[-60, -30, 30, 60].map(z => ({ pos: ground(cx + 66 * k, z * k), yaw: 1.57, team: 2 as const })),
      ...[-0.8, -0.5, 0.5, 0.8].map(z => ({ pos: ground(10, z * r), yaw: 0, team: 0 as const })), { pos: ground(0, 0), yaw: 0, team: 0 as const },
    ],
    vehicleSpawns: [-1, 1].flatMap(s => [{ pos: ground(-8, s * 40 * k), yaw: 0 }, { pos: ground(-8, s * 90 * k), yaw: 0 }]),
    pickups: [
      { kind: 'health', pos: ground(-8, 20) }, { kind: 'health', pos: at(px(1) + 2, FLOOR, pz(1)) }, { kind: 'health', pos: ground(cx + 30 * k, 0) },
      { kind: 'rocket', pos: at(px(2) + 2, heights(2, 2) * FLOOR, pz(2)) }, { kind: 'duck', pos: ground(cx, 24 * k) },
      { kind: 'blower', pos: ground(-8, -30) }, { kind: 'sniper', pos: at(px(1) + 2, heights(1, 2) * FLOOR, pz(2)) }, { kind: 'shotgun', pos: at(px(3) + 2, 0, pz(1)) },
    ],
    hills: [{ pos: ground(-8, 0), radius: 7 }, { pos: ground(cx + 28 * k, 0), radius: 6 }, { pos: at(px(2) + 2, heights(2, 1) * FLOOR, pz(1)), radius: 5 }],
    flags: [at(px(1) + 2, FLOOR, pz(2)), ground(cx + 64 * k, 0)],
  }
}
