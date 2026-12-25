// Every prop in Twin Gulch. The west is written out; the east is the same plan turned half way round, in worse condition.
import { propBoxes, PROPS } from '../../props.ts'
import { random } from '../../rng.ts'
import type { Box, Prop, PropId } from '../../types.ts'
import { CUTS, HIGH, LAP, MID, riverAt, roadAt, STREET, TUNNELS, WATER_Y } from './terrain.ts'

type Rot = Prop['rot']
/** Model, x, z, turn, and the floor to stand on. Without one it stands on the ground. */
type Item = [model: PropId, x: number, z: number, rot?: Rot, y?: number]

/** Tops of the lids sit a hair above the ground, so the two never flicker. */
export const STREET_Y = HIGH + 0.06
const CAP = STREET_Y - 5.4

const RUSTY: Partial<Record<PropId, PropId>> = {
  hotel_posh: 'hotel_rust', shop_posh: 'shop_rust', tank_posh: 'tank_rust', sign_posh_a: 'sign_rust_a', sign_posh_b: 'sign_rust_b', sign_posh_c: 'sign_rust_c',
  goat_mayor: 'throne', house_posh: 'house_rust', cottage_posh: 'cottage_rust', barn_posh: 'barn_rust',
}

const cap = (x: number, z: number, rot: Rot = 0, model: PropId = 'mine_cap', y = CAP): Item => [model, x, z, rot, y]
const MINES: Item[] = [
  // Galleries, then the chamber with a hole in the middle of its roof.
  ...[-40, -32, -24, -16, 16, 24, 32].map(z => cap(-42.5, z)),
  ...[-8, 0, 8].flatMap(z => [-49.5, -42.5, -35.5].filter(x => x !== -42.5 || z).map(x => cap(x, z))),
  // Side tunnels to the ledge.
  ...[-32, 32].flatMap(z => [-35, -27].map(x => cap(x, z, 1))),
  // Down to the river, passing under the ledge.
  cap(-28, 8, 1), cap(-22, 8, 1, 'mine_cap_short'), cap(-17, 8, 1, 'mine_cap', MID + 0.06 - 5.4),
  // Out of the back, with a shaft of daylight.
  cap(-57, 0, 1), cap(-65, 0, 1), cap(-81, 0, 1), cap(-89, 0, 1),
  cap(-50, -40, 1),
  // Down to the secret and its two ways in and out.
  cap(-50, 32, 1), cap(-58, 32, 1), cap(-64, 32, 1, 'mine_cap_short'), cap(-69.5, 32, 0, 'mine_cap_hole'), cap(-76.5, 32, 0, 'mine_cap_hole'),
  // Timber frames, clear of the crossings.
  ...[-37, -28, -20, 18, 27].map((z): Item => ['mine_frame', -42.5, z, 0, MID]),
  ...[-32, 32].flatMap(z => [-37, -30, -23].map((x): Item => ['mine_frame', x, z, 1, MID])),
  ...[-59, -67, -79, -87].map((x): Item => ['mine_frame', x, 0, 1, MID]),
  ['mine_frame', -31.5, 8, 1, MID], ['mine_frame', -48, 32, 1, MID], ['mine_frame', -50, -40, 1, 11.4],
  // Tracks.
  ...[-32, -24, -16, 16, 24].map((z): Item => ['rail', -42.5, z, 0, MID]), ...[-58, -66, -82, -90].map((x): Item => ['rail', x, 0, 1, MID]),
]
const CHAMBER: Item[] = [
  ['cart', -46.5, -4.5, 0, MID], ['cart', -46.5, 4, 1, MID], ['cart_spill', -37, 5.5, 0, MID], ['crate', -38, -4.5, 0, MID], ['crate', -38, -4.5, 0, MID + 1.4], ['crate', -39.4, -4.5, 0, MID],
  ['barrel', -51.4, 10, 0, MID], ['barrel', -50.3, 10.4, 0, MID], ['crate', -34, -10, 1, MID], ['sandbags', -42.5, 8.5, 0, MID], ['sandbags', -42.5, -8.5, 0, MID], ['crate', -51, -10, 0, MID],
  ['cart', -44, 27, 0, MID], ['crate', -44.6, -25, 0, MID], ['barrel', -40.4, -33, 0, MID], ['barrel', -27, -30.3, 0, MID], ['crate', -28, 33.6, 0, MID],
  ['crate', -62, 1.7, 0, MID], ['cart', -73, -1.4, 1, MID], ['crate', -84, -1.7, 0, MID], ['barrel', -93, 1.8, 0, MID],
]
const TOWN: Item[] = [
  ['hotel_posh', -29, -14, 1], ['crane', -15.5, -6.2, 1, HIGH],
  ['shop_posh', -29, 17.5, 3], ['house_posh', -29, 45, 2], ['shop_posh', -53, -20, 1], ['house_posh', -58, 21, 2], ['cottage_posh', -56, 46, 2], ['shop_posh', -58, -52], ['house_posh', -33, -50],
  ['house_posh', -77, 23, 2], ['cottage_posh', -42, 52, 2],
  ['barn_posh', -82, -18, 0], ['tank_posh', -70, -20],
  ['shop_posh', -79, 49, 1], ['house_posh', -56, -70, 0], ['cottage_posh', -34, 70, 2],
  ['outhouse', -69.5, 32, 2], ['well', -76.5, 32], ['goat_mayor', -78, 30, 1, 4],
  ['sign_posh_a', -21.6, 15.5, 1], ['sign_posh_b', -22, -46, 1], ['sign_posh_c', -62, 60, 2],
  // Street furniture and cover.
  ['cart', -46, -13], ['crate', -38, -8], ['crate', -38, -6.6], ['barrel', -47, 6], ['sandbags', -42.5, 6.6], ['sandbags', -42.5, -6.6], ['lamp', -47, -6], ['lamp', -38, 13],
  ['cart', -37, 28.5, 1], ['crate', -45.5, 27], ['barrel', -45.5, 28.3], ['wall', -41, 40, 1], ['sandbags', -35.6, 20.6, 1], ['lamp', -47, 38],
  ['barrel', -23.4, 27], ['barrel', -24.4, 27.4], ['crate', -22.8, 21], ['sandbags', -24.5, -27, 1], ['crate', -36, -26], ['barrel', -36, -24.6], ['cart', -30, -38, 1],
  ['wall', -45, -46, 1], ['crate', -48, -51], ['sandbags', -43, -57], ['lamp', -40, -44], ['crate', -26, -58], ['wall', -34, -62],
  ['sandbags', -56, 5, 1], ['crate', -66, 12], ['crate', -66, 13.4], ['barrel', -67.2, 12.4], ['wall', -60, -9], ['cart', -66, 4, 0], ['wall', -68, 4, 1],
  ['crate', -64, -31], ['wall', -76, -30, 1], ['sandbags', -70, -9], ['barrel', -76, 5], ['cart', -78, 15], ['lamp', -73, 12], ['crate', -85, 2],
  ['wall', -66, 39], ['crate', -74, 39], ['barrel', -80, 38.5], ['sandbags', -65, 54], ['wall', -48, 60, 1], ['crate', -36, 61.5], ['wall', -74, -44], ['barrel', -64, -58],
]
/** Beams to swing from: across the streets, the back road and the canyon floor. */
const SWING: Item[] = [
  ['gantry', -42, 33], ['gantry', -42.5, -36], ['gantry', -68, -36, 1], ['gantry', -66, 47, 1], ['gantry', -100, -20], ['gantry', -101, -42], ['gantry', -7, -48], ['gantry', -60, 92, 1], ['gantry', -110, 5],
  ['lost_pile', -106, 52],
]
/** Ledges, shelves and the canyon floor. */
const OUTSIDE: Item[] = [
  ['crate', -18.6, -21, 0, MID], ['barrel', -18.8, -19.8, 0, MID], ['sandbags', -17.6, -11.5, 1, MID], ['crate', -18.4, 18, 0, MID], ['cart', -18, 26, 0, MID], ['barrel', -18.4, 38, 0, MID], ['sandbags', -17, 42, 0, MID],
  ['cart_spill', -8.5, 4.5], ['cart_spill', -7, -4.8, 2], ['boulder', -9.5, 17], ['boulder', -7, 28, 1], ['boulder', -11, 33], ['crate', -11.4, -25], ['boulder', -8, -31], ['boulder', -10.4, -42, 1], ['sandbags', -8, 42],
  ['boulder', -8, 53], ['boulder', -10, -53], ['boulder', -7.5, -64, 1], ['boulder', -8, 66], ['boulder', -12, 76, 1], ['boulder', -4, -78], ['boulder', -16, -108], ['boulder', -16, 104, 1],
  ['boulder', -17, -66, 1, MID], ['crate', -18, 77, 0, MID],
  ['sign_jump', -34, -97, 0], ['boat', -112, 47], ['crate', -109, 43], ['cottage_posh', -120, -8], ['cart', -115.5, 0], ['boulder', -94.6, 27.8], ['boulder', -91.5, 10.5, 1], ['boulder', -109, 86.4], ['boulder', -37, 125], ['hoodoo', -112, -88], ['hoodoo', -123, -70], ['hoodoo', -122, 72], ['boulder', -104, -68, 1], ['wall', -124, 6], ['wall', -112, -20, 1],
]
const BOTH: Item[] = [
  ...[-12, -4, 4, 12].map((x): Item => ['rail_bridge', x, 0, 1, MID + 0.05 - 11.6]),
  ...[-12, -4, 4, 12].map((x): Item => ['rail', x, 0.9, 1, MID + 0.05]),
  ['loco', 2, -1.5, 1, MID + 0.05], ['cart', -6.6, -1.4, 1, MID + 0.05], ['cart_spill', -11, -1.2, 2, MID + 0.05],
]

const turn = (r: number) => (r % 4) as Rot

export function layOut(heightAt: (x: number, z: number) => number, keep: [x: number, z: number, y: number, r: number][]): { props: Prop[]; boxes: Box[] } {
  const props: Prop[] = [], boxes: Box[] = []
  const outline = (model: PropId, x: number, z: number, rot: Rot): Box => {
    const [w, , d] = PROPS[model].size, parts = propBoxes({ model, pos: { x, y: 0, z }, rot })
    const all = parts.length ? parts : [{ min: { x: x - w / 2, y: 0, z: z - d / 2 }, max: { x: x + w / 2, y: 1, z: z + d / 2 } }]
    return {
      min: { x: Math.min(...all.map(b => b.min.x)), y: 0, z: Math.min(...all.map(b => b.min.z)) },
      max: { x: Math.max(...all.map(b => b.max.x)), y: 0, z: Math.max(...all.map(b => b.max.z)) },
    }
  }
  const samples = (o: Box) => [0, 0.5, 1].flatMap(i => [0, 0.5, 1].map(j => heightAt(o.min.x + (o.max.x - o.min.x) * i, o.min.z + (o.max.z - o.min.z) * j)))
  const gapTo = (b: Box, x: number, z: number) => Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z))
  const add = (model: PropId, x: number, y: number, z: number, rot: Rot) => {
    const p: Prop = { model, pos: { x, y, z }, rot }
    props.push(p); boxes.push(...propBoxes(p))
  }
  /** Without a floor given: the street where there is a lid, else the lowest ground under it. */
  const put = ([model, x, z, rot = 0, y]: Item) => {
    const o = outline(model, x, z, rot), lid = boxes.some(b => Math.abs(b.max.y - STREET_Y) < 0.01 && b.max.x > o.min.x && b.min.x < o.max.x && b.max.z > o.min.z && b.min.z < o.max.z)
    add(model, x, y ?? (lid ? HIGH : Math.min(...samples(o))), z, rot)
  }
  const both = (items: Item[]) => {
    for (const i of items) put(i)
    for (const [m, x, z, rot = 0, y] of items) put([RUSTY[m] ?? m, -x, -z, turn(rot + 2), y])
  }
  both(MINES); both(CHAMBER)
  for (const i of BOTH) put(i)
  for (const z of [-24, 24]) { put(['rope_half', -10.5, z, 3, STREET_Y - 1.9]); put(['rope_half', 10.5, z, 1, STREET_Y - 1.9]) }
  for (const z of [-62, 62]) { put(['arch_half', -11, z, 3, STREET_Y - 8]); put(['arch_half', 11, z, 1, STREET_Y - 8]) }
  both(TOWN); both(OUTSIDE); both(SWING)

  // Cover along the open ways and planting everywhere else. Darts, always the same ones.
  const taken: Box[] = [], rng = { rng: 1887 }
  const inTunnel = (o: Box) => [1, -1].some(s => TUNNELS.some(t => {
    const [x0, x1] = s > 0 ? t.x : [-t.x[1], -t.x[0]], [z0, z1] = s > 0 ? t.z : [-t.z[1], -t.z[0]]
    return o.max.x > x0 - 1 && o.min.x < x1 + 1 && o.max.z > z0 - 1 && o.min.z < z1 + 1
  }))
  const tryPut = (model: PropId, x: number, z: number, rot: Rot, gap: number, road: number): boolean => {
    const o = outline(model, x, z, rot), h = samples(o), solid = PROPS[model].solid.length > 0
    if (Math.min(...h) < WATER_Y + 0.6 || Math.max(...h) - Math.min(...h) > (model === 'boulder' || model === 'hoodoo' ? 1.2 : 0.7)) return false
    if (inTunnel(o) || roadAt(x, z) > road) return false
    const y = h[4]
    if (keep.some(([a, b, c, r]) => Math.abs(c - y) < 4 && gapTo(o, a, b) < r)) return false
    const near = (b: Box) => b.min.x < o.max.x + gap && b.max.x > o.min.x - gap && b.min.z < o.max.z + gap && b.max.z > o.min.z - gap
    if (taken.some(near) || boxes.some(b => near(b) && b.min.y < y + 8 && b.max.y > y - 1)) return false
    // Nothing on the run-up or the landing of the jumps.
    if (Math.abs(Math.abs(z) - 90) < 5 && Math.abs(x) < 80) return false
    // Both sides get the same cover, so neither town can complain about that.
    for (const [a, b, r] of [[x, z, rot], [-x, -z, turn(rot + 2)]] as [number, number, Rot][]) {
      if (solid) put([model, a, b, r])
      else { add(model, a, y - 0.12, b, r); taken.push(outline(model, a, b, r)) }
    }
    return true
  }
  const lines = [LAP, STREET, ...CUTS.filter(c => c.road).map(c => c.points.map(p => [p[0], p[1]] as [number, number]))]
  for (const line of lines) {
    let left = 4, n = 0
    for (let k = 0; k < line.length - 1; k++) {
      const [ax, az] = line[k], len = Math.hypot(line[k + 1][0] - ax, line[k + 1][1] - az), dx = (line[k + 1][0] - ax) / len, dz = (line[k + 1][1] - az) / len
      for (; left < len; left += 9, n++) {
        const x = ax + dx * left, z = az + dz * left, side = n % 2 ? 1 : -1, set: PropId[] = ['boulder', 'hoodoo', 'boulder', 'cart', 'boulder', 'sandbags']
        find: for (const e of [side, -side]) for (let off = 5; off < 9.2; off += 0.6) if (tryPut(set[n % set.length], x - dz * off * e, z + dx * off * e, turn(n), 1, 0.05)) break find
      }
      left -= len
    }
  }
  const scatter = (model: PropId, tries: number, gap: number, ok: (h: number, x: number, z: number) => boolean) => {
    for (let n = 0; n < tries; n++) {
      const a = random(rng) * Math.PI * 2, d = Math.sqrt(random(rng)) * 146, rot = turn(Math.floor(random(rng) * 4))
      const x = Math.round(Math.cos(a) * d * 10) / 10, z = Math.round(Math.sin(a) * d * 10) / 10
      if (Math.abs(x - riverAt(z)) > 5 && ok(heightAt(x, z), x, z)) tryPut(model, x, z, rot, gap, 0.05)
    }
  }
  const low = (h: number) => h < 9, shelf = (h: number) => Math.abs(h - MID) < 0.3, town = (h: number) => h > 19.8
  scatter('hoodoo', 130, 9, h => low(h) || shelf(h))
  scatter('boulder', 350, 6, h => low(h) || shelf(h))
  scatter('cactus', 350, 4, h => !town(h))
  scatter('cactus', 60, 5, town)
  scatter('barrel', 30, 4, town)
  scatter('sagebrush', 450, 2.2, () => true)
  return { props, boxes }
}
