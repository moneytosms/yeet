// Every prop in the city. Five by five blocks: the outer columns mirror each other, the middle one is all landmarks.
import { propBoxes, PROPS } from '../../props.ts'
import { CITY_PLANS } from '../../props/city-plans.ts'
import { furnish } from '../../props/plan.ts'
import type { Box, Prop, PropId } from '../../types.ts'
import { PADS, VENTS, ZIPLINES } from './moves.ts'
import { BUGGIES, FREE, HILLS, HOME, PICKUPS } from './spots.ts'
import { G, heightAt, STREETS, TUNNEL } from './terrain.ts'

type Rot = Prop['rot']
export const props: Prop[] = []
export const boxes: Box[] = []
function put(model: PropId, x: number, y: number, z: number, rot: number = 0) {
  const p: Prop = { model, pos: { x, y, z }, rot: (rot & 3) as Rot }
  props.push(p)
  boxes.push(...propBoxes(p))
}
/** Distance from a point to a box seen from above. */
const gap = (b: Box, x: number, z: number) => Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z))
/** Many of one height: model, x, z, quarter turns, and metres above the rest. */
type Item = [PropId, number, number, number?, number?]
const all = (y: number, items: Item[]) => { for (const [m, x, z, rot, up = 0] of items) put(m, x, y + up, z, rot) }

const STOREY = {
  s: 'city_shop', e: 'city_diner', w: 'city_wash', g: 'city_garage',
  a: 'city_flat_a', b: 'city_flat_b', c: 'city_flat_c', d: 'city_flat_d', l: 'city_loft_a', k: 'city_loft_b', o: 'city_office_a', p: 'city_office_b', x: 'city_flat_x',
  // Shut for good
  G: 'city_base', M: 'city_mass_a',
} as const
/** A storey or a whole floor with its furniture. */
function floor(model: PropId, x: number, y: number, z: number, rot = 0) {
  put(model, x, y, z, rot)
  if (model in CITY_PLANS) for (const [m, i, j, k, r] of furnish(CITY_PLANS[model as keyof typeof CITY_PLANS], x, y, z, rot)) put(m, i, j, k, r)
}
/** A building on a 14 m plot, ground floor first. `edge` dresses its roof. Returns the roof height. */
function build(x: number, z: number, rot: number, storeys: string, edge: '' | 'a' | 'b' = 'a'): number {
  let y = G
  for (const c of storeys as Iterable<keyof typeof STOREY>) { floor(STOREY[c], x, y, z, rot); y += PROPS[STOREY[c]].size[1] }
  ROOFS.push([x, y, z])
  if (edge) put(edge === 'a' ? 'city_edge_a' : 'city_edge_b', x, y, z, rot)
  return y
}
/** Every roof you can stand on: middle and height. */
const ROOFS: [number, number, number][] = []
/** Outside stairs up the alley of a block: four flights along the west (-1) or east (1) side, then back along the other. `dir` -1 climbs north. */
function climb(x: number, z: number, flights: number, side = -1, dir = -1) {
  for (let n = 0; n < flights; n++) {
    const back = n >= 4, on = back ? 24 - (n - 4) * 8 : n * 8
    put('city_escape', x + (back ? -side : side), G + n * 4, z + dir * (on - 12), (back ? -dir : dir) < 0 ? 0 : 2)
  }
}
/** Across the alley at (x, z), level with roofs `y` metres up. */
const plank = (x: number, z: number, y: number, rot = 0) => put('city_plank', x, G + y - 0.25, z, rot)

// The outer columns, west as written and east mirrored.
for (const m of [1, -1]) {
  const b = (x: number, z: number, rot: number, s: string, edge?: '' | 'a' | 'b') => build(x * m, z, m < 0 && rot % 2 ? rot + 2 : rot, s, edge)
  // Sock Row
  b(-97, -97, 3, 'sac'); b(-79, -97, 2, 'wbd', 'b'); b(-97, -79, 3, 'GM', 'b'); b(-79, -79, 0, 'eca')
  climb(-88 * m, -88, 3, -m); plank(-88 * m, -79, 12); plank(-88 * m, -100, 12)
  b(-53, -97, 2, 'eacbd'); b(-35, -97, 2, 'gkld', 'b'); b(-53, -79, 0, 'GM', 'b'); b(-35, -79, 0, 'wcb')
  climb(-44 * m, -88, 4, -m); plank(-44 * m, -79, 12); plank(-44 * m, -103, 16)
  // Offices
  b(-97, -53, 3, 'sop'); b(-79, -53, 1, 'epolk', 'b'); b(-97, -35, 3, 'gpo', 'b'); b(-79, -35, 0, 'wkl')
  climb(-88 * m, -44, 5, -m); plank(-88 * m, -35, 12)
  for (let n = 0; n < 3; n++) floor(m > 0 ? 'city_hall' : 'city_hotel', -44 * m, G + n * 4, -44)
  // Team corners
  b(-97, -9, 2, 'ebd'); b(-97, 9, 3, 'wac', 'b'); b(-79, 9, 1, 'gl', 'b')
  climb(-88 * m, 0, 2, m); plank(-86 * m, 1.6, 8, 1)
  b(-53, -9, 2, 'gk', 'b'); b(-35, -9, 1, 'sax'); b(-53, 9, 0, 'ec'); b(-35, 9, 0, 'wdb', '')
  climb(-44 * m, 0, 3, -m); plank(-44 * m, -7, 12)
  b(-97, 35, 3, 'gkl', 'b'); b(-79, 35, 1, 'wda'); b(-97, 53, 3, 'scbd', 'b'); b(-79, 53, 0, 'GM', 'b')
  climb(-88 * m, 44, 4, -m, 1); plank(-79 * m, 44, 12, 1); plank(-88 * m, 35, 12)
  // Bridges between roofs 12 m up: a full round trip without touching the street.
  all(15.5, ([[-97, -66, 0], [-97, -22, 0], [-97, 22, 0], [-35, -66, 0], [-35, -22, 0], [-35, 22, 0], [-66, -79, 1], [-66, -35, 1], [-66, 35, 1]] as const).map(([x, z, r]) => ['city_skybridge', x * m, z, r]))
}

// Someday Tower, its crane, and the site around it
export const TOWER = { x: 0, z: -85.6, floors: 9 }
for (let n = 0; n < TOWER.floors; n++) put('city_frame', TOWER.x, G + n * 4, TOWER.z)
for (let n = 0; n < 4; n++) put('city_mast', 13, G + n * 9, -74.5)
put('city_jib', 21, G + 35, -74.5)
all(G, [['container', -14.4, -96, 0], ['container', -14.4, -96, 0, 2.6], ['container', 14.4, -98, 0], ['crate', 14.4, -92], ['crate', 14.4, -92, 0, 1.4], ['sandbags', -13, -80, 1], ['barrel', 13, -86], ['barrel', 14, -86.6], ['crate', -4, -82], ['sandbags', 5, -80], ['crate', 6, -88]])
for (let n = 1; n < 9; n++) all(G + n * 4, n % 2 ? [['sandbags', -4, -79, 0], ['crate', 6, -82], ['barrel', -8, -86]] : [['crate', -6, -80], ['sandbags', 4, -85, 1], ['barrel', 8, -78]])
all(40, [['crate', -8, -88], ['sandbags', 5, -86, 0], ['crate', 8, -78]])

// Slurp Tower and its smaller neighbours
build(-9, -53, 2, 'ecbdakc'); build(9, -53, 2, 'GM', 'b'); build(-9, -35, 3, 'gpolk', 'b'); build(9, -35, 0, 'wacbd')
plank(0, -33, 20); all(15.5, [['city_skybridge', 22, -53, 1]])

// Gutterball Lanes on the west hall, the Duck Hotel pool on the east one
const HALL = G + 12
all(HALL, [['city_lane', -52, -44], ['city_lane', -46, -44], ['city_ball', -52, -36, 0, 0.3], ['city_ball', -45.5, -40, 0, 0.3], ['city_ac', -38, -52], ['city_ac', -34, -40, 1], ['city_skylight', -39, -44, 1]])
for (const x of [-52, -46]) for (const [i, j] of [[0, 0], [-0.9, -1.5], [0.9, -1.5], [-1.8, -3], [0, -3], [1.8, -3]]) if (!(x > -50 && i > 0 && j === -1.5)) put('city_pin', x + i, HALL + 0.3, -50 + j)
all(HALL, [['city_pool', 44, -51], ['city_duck', 46, -51, 0, 0.25], ['city_ac', 33, -36, 1], ['city_skylight', 44, -36], ['city_planter', 34, -50, 1], ['city_planter', 54, -46, 1], ['city_ac', 55, -34]])

// Noodle market, half of it on the lid of the tunnel
build(-9, -9, 2, 'ec'); build(9, -9, 2, 'sx')
for (const x of [-21.5, -8.5, 8.5, 21.5]) put('city_deck', x, 3.55, TUNNEL.z)
all(G, [
  ['city_stall_a', -12, 3, 2], ['city_stall_b', -6, 3, 2], ['city_stall_a', 12, 3, 2], ['city_canopy', -10, 12], ['city_canopy', 10, 12], ['city_stall_b', -13, 12, 1], ['city_stall_a', 15.6, 11, 3],
  ['city_stall_b', 7, 12, 3], ['city_vending', -4.5, 12, 1], ['city_bowl', 0, 7], ['city_planter', 0, 14.4], ['crate', 4.4, 2.4], ['barrel', -8.5, 7],
])
all(4.05, [['city_canopy', -10, 21, 0], ['city_canopy', 11, 23, 0], ['city_stall_a', -11, 26, 2], ['city_stall_b', 9, 18, 0], ['city_planter', 4.2, 20, 1], ['city_planter', -4.2, 24, 1]])
// Below: the tunnel, its stairs, and what is behind the posters
for (const m of [1, -1]) all(0, [['city_escape', 42 * m, 20, 0, 0.05], ['city_taxi', 33 * m, 18, 1], ['city_dumpster', 14 * m, 17.4], ['city_vending', 24 * m, 27.2, 2], ['barrel', 5.5 * m, 18], ['city_planter', 27 * m, 17.4]])
all(0, [['city_taxi', -13, 25.4, 1], ['city_poster', 9.5, 27.8, 2], ['city_poster', -3.5, 27.8, 2], ['city_poster', 17, 27.8, 2], ['city_poster', -20, 16.2, 0]])
for (const x of [-0.5, 12.5]) put('city_deck', x, 3.55, 36)
put('city_idol', 3, 0, 40, 2)
for (let n = 0; n < 11; n++) put('city_duckling', -1.5 + (n % 6) * 1.6 + (n > 5 ? 0.8 : 0), 0, 34.6 - (n > 5 ? 0 : -1.3), 0)

// The car park, and Karaoke Hall to land on
for (let n = 0; n < 3; n++) put('city_park', -44, G + n * 4, 44)
all(16, [['ramp', -31.1, 40, 3], ['city_taxi', -54, 32], ['city_taxi', -50.5, 32], ['city_taxi', -44, 32, 2], ['city_ac', -34, 50, 1]])
all(G, [['city_taxi', -55, 33], ['city_taxi', -47, 33], ['city_dumpster', -32.6, 36], ['city_taxi', -34, 42, 1]])
all(G + 4, [['city_taxi', -50, 33], ['city_taxi', -38, 33, 2], ['barrel', -32, 38], ['city_taxi', -55, 44, 1]])
all(G + 8, [['city_taxi', -55, 33], ['city_taxi', -41, 33], ['city_dumpster', -33, 44, 1]])
for (let n = 0; n < 2; n++) floor('city_hall', 0, G + n * 4, 44)
all(12, [['city_ac', -12, 55], ['city_skylight', 3, 54], ['city_ac', 12, 33, 1], ['city_skylight', -8, 32]])
build(35, 35, 3, 'sop'); build(53, 35, 2, 'elk'); build(35, 53, 3, 'gpolo', 'b'); build(53, 53, 0, 'wcbx')
climb(44, 44, 5, -1, 1); plank(44, 35, 12); plank(44, 53, 20)

// Harbour
build(-53, 79, 2, 'ec'); build(-35, 79, 2, 'gkl', 'b'); build(35, 79, 2, 'GM', 'b'); build(53, 79, 2, 'wd')
climb(-44, 88, 3, 1); climb(44, 88, 3, -1)
all(G, [
  ['warehouse', -88, 80, 1], ['city_escape', -97.1, 82], ['crate', -97.1, 78.8, 0, 4], ['container', -98, 96, 1], ['container', -98, 96, 1, 2.6], ['container', -90, 98, 0], ['container', -80, 95, 1], ['container', -80, 98, 1], ['container', -80, 95, 1, 2.6], ['crate', -86, 92], ['crate', -92.5, 91], ['crate', -92.5, 91, 0, 1.4], ['ramp', -73, 95, 3 - 2],
  ['tower', 96, 96], ['ramp', 90.4, 100.5], ['city_escape', 90.4, 93.5, 0, 2.5], ['city_escape', 92.4, 93.5, 2, 6.5], ['container', 80, 78, 1], ['container', 80, 81, 1], ['container', 80, 78, 1, 2.6], ['container', 80, 78, 1, 5.2], ['container', 91.2, 82, 0], ['container', 91.2, 82, 0, 2.6], ['ramp', 86.8, 77.6, 1], ['crate', 84, 93], ['container', 78, 96, 1], ['barrel', 87.4, 95],
  ['container', -52, 95, 1], ['container', -52, 95, 1, 2.6], ['crate', -46, 96], ['container', -36, 96, 0], ['ramp', -58, 95, 3], ['crate', -30, 93],
  ['container', 52, 95, 1], ['container', 44, 97, 0], ['container', 44, 97, 0, 2.6], ['ramp', 58, 95, 1], ['crate', 36, 94], ['crate', 36, 95.4], ['crate', 36, 94, 0, 1.4],
  ['city_stall_a', -8, 78, 0], ['city_stall_b', 8, 78, 0], ['city_planter', -13, 83, 1], ['city_planter', 13, 83, 1],
])
for (const x of [-7, 7]) for (const z of [109, 119]) put('bridge', x, 0.45, z, 1)
all(-0.9, [['dock', -11, 93], ['dock', 11, 93], ['boat', -6.8, 97, 0, -0.6], ['boat', 6.8, 99, 2, -0.6], ['city_escape', -11, 90, 0, 0.95], ['city_escape', 11, 90, 0, 0.95]])
for (const [x, z, r] of [[-60, 129, 0], [50, 129, 0], [-129, 40, 1], [129, -40, 1], [30, -129, 0]] as const) put('dock', x, -0.7, z, r)
for (const [x, z, r] of [[-55.8, 131, 0], [54.2, 132, 2], [-131, 44.2, 1], [131, -35.8, 3], [34.2, -131, 2]] as const) put('boat', x, -1.5, z, r)

// Billboards, neon, water tanks and washing
const BOARDS: Item[] = [
  ['city_board_a', -29.4, 9, 1, 16], ['city_board_b', 29.4, 9, 3, 16], ['city_board_c', -53, -73.6, 0, 16], ['city_board_a', 53, -73.6, 0, 16],
  ['city_board_b', 9, -59, 2, 16], ['city_board_c', -9, -29.4, 0, 24], ['city_board_b', -102, 53, 3, 20], ['city_board_a', 102, 53, 1, 20],
]
for (const [m, x, z, r, y = 0] of BOARDS) put(m, x, y, z, r)

/** Room for something `w` by `d` at a height, with `slack` metres around it. */
const room = (x: number, y: number, z: number, w: number, h: number, d: number, slack: number) =>
  !boxes.some(b => b.min.x < x + w / 2 + slack && b.max.x > x - w / 2 - slack && b.min.z < z + d / 2 + slack && b.max.z > z - d / 2 - slack && b.min.y < y + h && b.max.y > y + 0.05)
/** Is there a floor under a point? */
const under = (x: number, y: number, z: number) => boxes.some(b => Math.abs(b.max.y - y) < 0.05 && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z)
const BUSY = [...[...HOME, ...HOME.map(([x, y, z]) => [-x, y, z]), ...FREE, ...HILLS].map(([x, y, z]) => [x, y, z]), ...PICKUPS.map(([, x, y, z]) => [x, y, z]), ...ZIPLINES.flatMap(l => [l.a, l.b]).map(p => [p.x, p.y - 2.15, p.z])]
const quiet = (x: number, y: number, z: number, r: number) => !BUSY.some(([a, b, c]) => Math.abs(b - y) < 4 && Math.hypot(a - x, c - z) < r)
ROOFS.forEach(([x, y, z], n) => {
  if (n % 3 === 2) return
  const tank = !(n % 3), [w, d] = tank ? [3.4, 3.4] : [8, 0.6]
  for (const [i, j] of tank ? [[4.4, 4.2], [-4.4, 4.2], [4.4, -4.2], [-4.4, -4.2]] : [[-1, 4.8], [1, -3], [0, 3.4]]) {
    const a = x + i, b = z + j
    if (!room(a, y, b, w, tank ? 6 : 2.8, d, 0.9) || !quiet(a, y, b, 4.5) || ![-1, 1].every(s => [-1, 1].every(t => under(a + s * w * 0.48, y, b + t * d * 0.48)))) continue
    put(tank ? 'city_tank' : 'city_laundry', a, y, b)
    break
  }
})
// Signs over the pavement, wherever a tall enough wall has space for one.
const SIGNS: PropId[] = ['city_neon_a', 'city_neon_b', 'city_neon_c']
let hung = 0
for (const s of STREETS) for (const side of [-1, 1]) for (let n = 0; n < 8; n++) for (const east of [false, true]) {
  const line = -92 + n * 26 + (east ? 5 : 0) + (side > 0 ? 9 : 0), off = s + side * 4.65, [x, z] = east ? [line, off] : [off, line], y = G + 4.6
  const wall = (h: number) => boxes.some(b => gap(b, x, z) < 1.45 && gap(b, x, z) > 1.2 && b.min.y <= h && b.max.y >= h)
  if (hung >= 24 || (n + hung) % 2 || !wall(y + 1) || !wall(y + 6) || !room(x, y, z, east ? 0.6 : 2.6, 7, east ? 2.6 : 0.6, 0.03)) continue
  put(SIGNS[hung++ % 3], x, y, z, east ? 0 : 1)
}

// Street furniture: something to hide behind every ten metres or so, on alternate sides, with room for a buggy between.
const near = (x: number, z: number, points: { pos: { x: number; z: number } }[], r: number) => points.some(p => Math.hypot(p.pos.x - x, p.pos.z - z) < r)
const KERB: PropId[] = ['city_taxi', 'city_dumpster', 'city_taxi', 'city_planter', 'city_bus', 'city_taxi', 'city_vending', 'city_dumpster', 'city_taxi', 'city_planter']
let turn = 0
/** Along x when `east`, along z otherwise. */
function kerb(line: number, from: number, to: number, east: boolean, side: number, every: number) {
  for (let at = from, n = 0; at <= to; at += every, n++) {
    const off = line + (n % 2 ? side : -side), [x, z] = east ? [at, off] : [off, at]
    const model = KERB[turn++ % KERB.length], y = heightAt(x, z), long = model === 'city_bus' ? 5.5 : 2.5
    const flat = [-long, long].every(d => Math.abs(heightAt(east ? x + d : x, east ? z : z + d) - y) < 0.05 && Math.abs(heightAt(east ? x + d : x + 1.6, east ? z + 1.6 : z + d) - y) < 0.05)
    // Crossings stay open, so a buggy can take the corner.
    const crossing = STREETS.some(s => s !== line && Math.abs(s - at) < 6.5)
    const free = !crossing && !BUGGIES.some(([bx, , bz]) => Math.hypot(bx - x, bz - z) < 6) && !boxes.some(b => b.min.y < y + 4 && b.max.y > y - 1 && gap(b, x, z) < long + 0.8) && !near(x, z, PADS, 5) && !near(x, z, VENTS, 5)
    // Lengthwise things run along the street, the rest face it.
    if (flat && free) put(model, x, y, z, model === 'city_taxi' || model === 'city_bus' ? (east ? 1 : 0) + (n % 2 ? 2 : 0) : east ? (n % 2 ? 2 : 0) : n % 2 ? 3 : 1)
  }
}
for (const s of STREETS) { kerb(s, -86, 86, true, 4.4, 10); kerb(s, -86, 86, false, 4.4, 10) }
for (const s of [-1, 1]) { kerb(113.5 * s, -88, 88, true, 5.4, 11); kerb(113.5 * s, -88, 88, false, 5.4, 11) }
// Sodium lamps, one every other crossing side. The ground glows under them, see look.ts.
export const LAMPS: { x: number; z: number }[] = []
for (const s of STREETS) for (let n = 0; n < 8; n++) for (const east of [true, false]) {
  const at = -88 + n * 25 + (east ? 0 : 6), side = n % 2 ? 4.9 : -4.9, [x, z] = east ? [at, s + side] : [s + side, at], y = heightAt(x, z)
  if (y !== G || near(x, z, VENTS, 4) || near(x, z, PADS, 4) || boxes.some(b => b.min.y < y + 6.4 && b.max.y > y && gap(b, x, z) < 0.6)) continue
  // The arm reaches over the street.
  put('city_lamp', x, y, z, east ? (side > 0 ? 1 : 3) : side > 0 ? 2 : 0)
  LAMPS.push({ x: east ? x : x - Math.sign(side) * 1.4, z: east ? z - Math.sign(side) * 1.4 : z })
}
for (const s of [-1, 1]) for (let at = -80; at <= 80; at += 32) for (const east of [true, false]) {
  const [x, z] = east ? [at, 120.5 * s] : [120.5 * s, at], y = heightAt(x, z)
  if (boxes.some(b => b.min.y < y + 6.4 && b.max.y > y && gap(b, x, z) < 0.6)) continue
  put('city_lamp', x, y, z, east ? (s > 0 ? 1 : 3) : s > 0 ? 2 : 0)
  LAMPS.push({ x: east ? x : x - s * 1.4, z: east ? z - s * 1.4 : z })
}
