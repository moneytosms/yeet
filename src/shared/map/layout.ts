// Every prop on the island. Named places are laid out by hand; road cover and planting follow rules around them.
import { propBoxes, PROPS } from '../props.ts'
import { ISLAND_PLANS } from '../props/island-plans.ts'
import { furnish } from '../props/plan.ts'
import { random } from '../rng.ts'
import type { Box, Prop, PropId } from '../types.ts'
import { along, lineDistance, roadDistance, ROADS } from './roads.ts'
import { BUGGIES, FLAGS, HILLS, PICKUPS, SPAWNS } from './spots.ts'
import { coastAt, CREEK, heightAt, JUMPS, WATER_Y } from './terrain.ts'

type Rot = Prop['rot']
export const props: Prop[] = []
export const boxes: Box[] = []

/** Solid outline seen from above; bushes use their full size. */
function outline(model: PropId, x: number, z: number, rot: Rot): Box {
  const [w, , d] = PROPS[model].size
  const parts = propBoxes({ model, pos: { x, y: 0, z }, rot })
  const all = parts.length ? parts : [{ min: { x: x - w / 2, y: 0, z: z - d / 2 }, max: { x: x + w / 2, y: 1, z: z + d / 2 } }]
  return {
    min: { x: Math.min(...all.map(b => b.min.x)), y: 0, z: Math.min(...all.map(b => b.min.z)) },
    max: { x: Math.max(...all.map(b => b.max.x)), y: 0, z: Math.max(...all.map(b => b.max.z)) },
  }
}
/** Corners, edge middles and centre of an outline. */
const samples = (o: Box) => [0, 0.5, 1].flatMap(i => [0, 0.5, 1].map(j =>
  [o.min.x + (o.max.x - o.min.x) * i, o.min.z + (o.max.z - o.min.z) * j] as const))

/** Distance from a point to an outline seen from above. */
const gapTo = (b: Box, x: number, z: number) => Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z))

function add(model: PropId, x: number, y: number, z: number, rot: Rot) {
  const p: Prop = { model, pos: { x, y, z }, rot }
  props.push(p)
  boxes.push(...propBoxes(p))
  if (model in ISLAND_PLANS) for (const [m, i, j, k, r] of furnish(ISLAND_PLANS[model as keyof typeof ISLAND_PLANS], x, y, z, rot)) add(m, i, j, k, r as Rot)
}
/** Puts a prop on the lowest ground under it, or on the solid part whose top is nearest to `lift` metres up. */
function put(model: PropId, x: number, z: number, rot: Rot = 0, lift = 0) {
  let y = Math.min(...samples(outline(model, x, z, rot)).map(([a, b]) => heightAt(a, b)))
  if (lift) {
    const tops = boxes.filter(b => gapTo(b, x, z) === 0).map(b => b.max.y), want = y + lift
    y = tops.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a)
  }
  add(model, x, y, z, rot)
}
type Item = [PropId, number, number, Rot?, number?]
/** A hand-made group, in metres from (x, z). */
const group = (x: number, z: number, items: Item[]) => { for (const [m, i, j, rot, lift] of items) put(m, x + i, z + j, rot, lift) }

/** A dock from the waterline out to sea, one step above the water. `side` points out: 1 east, 2 south, 3 west. */
function dock(at: number, side: 1 | 2 | 3) {
  let d = 104
  const spot = (r: number) => side === 2 ? [at, r] : [side === 1 ? r : -r, at]
  while (heightAt(spot(d)[0], spot(d)[1]) < WATER_Y + 0.6) d -= 0.25
  const [x, z] = spot(d + 7)
  add('dock', x, WATER_Y + 0.3, z, side === 2 ? 0 : 1)
}
const afloat = (x: number, z: number, rot: Rot) => add('boat', x, WATER_Y - 0.4, z, rot)

// Harbour Town: tight streets round a square, a gate for buggies on the east side, and a roof route on each side of the square.
group(-63, 8, [
  ['house_a', -10, -15], ['villa', 0, -15], ['house_c', 10, -15],
  ['house_c', -10.4, -2, 1], ['house_a', 11, -1, 3],
  ['house_c', -10, 14, 2], ['villa', 0, 15, 2], ['house_a', 10, 14, 2],
  ['ramp', -16.6, -9], ['container', -15.9, -15], ['crate', -15.9, -17, 0, 2.6],
  ['ramp', 12, 20.2, 1], ['container', 6, 20.2, 1], ['crate', 8, 19.4, 0, 2.6],
  ['barrel', 11, -13, 0, 4.5],
  ['fountain', 2.8, 0], ['crate', -7, 5], ['crate', -7, 6.5], ['barrel', 5.5, -4], ['lamp', -7, -7], ['lamp', 5.8, 6.5],
  ['container', -18.2, 4], ['barrel', -18.7, -3], ['crate', -15.5, 9],
  ['wall', -12.5, 24], ['wall', 1, 24, 1], ['wall', -8, 24, 1], ['crate', -13, 22], ['wall', -5, -23, 1], ['wall', 5, -24, 1], ['barrel', -13, -22],
])
dock(4, 3); dock(20, 3)
afloat(-96, 9, 1); afloat(-96, 25, 1)

// Container Yard: the island loop runs straight through the warehouse; stacks west of it lead to the roof.
group(60, 8, [
  ['warehouse', 0, 0],
  ['crate', -4.6, -4], ['crate', -4.6, -2.6], ['crate', -4.6, -4, 0, 1.4], ['container', 4, -4.6], ['crate', 4.6, 6], ['barrel', -4.8, 5], ['barrel', -4.8, 6],
  ['ramp', -8.1, 7.2], ['container', -7.5, 1.2], ['crate', -7.5, -1, 0, 2.6], ['container', -7.5, -5], ['container', -7.5, -5, 0, 2.6],
  ['sandbags', 0, -3, 0, 6.1], ['sandbags', 1, 4, 0, 6.1], ['crate', 4, 0, 0, 6.1],
  ['container', 13.5, -8, 1], ['container', 13.5, -8, 1, 2.6], ['container', 18.5, -4], ['container', 13.5, 8, 1], ['container', 18.5, 6, 0],
  ['sandbags', 9, -4, 1], ['crate', 13, 4.8], ['crate', 14.5, 4.8], ['barrel', 14, -5.5], ['sandbags', 9.5, 4, 1],
  ['container', 6.5, -15], ['container', 6.5, -15, 0, 2.6], ['container', 13, -17, 1], ['container', 19, -14], ['container', 19, -14, 0, 2.6], ['container', 19, -14, 0, 5.2],
  ['container', 7, 15], ['container', 7, 15, 0, 2.6], ['container', 13, 16, 1], ['container', 13, 21, 1], ['container', 19, 14],
  ['container', -13.5, 12], ['container', -13, -1], ['container', -13, 5, 0], ['container', -13, 5, 0, 2.6],
  ['wall', 9, 24, 0], ['crate', 6, 21], ['wall', 13, -23, 0], ['container', 4.2, -27], ['barrel', 9, -20], ['lamp', -4.5, -10], ['lamp', 4.5, 10],
])
dock(0, 1); dock(16, 1)
afloat(99, 5, 1); afloat(97, 21, 1)

// Lookout Hill: the tower blocks the view across the summit, so nobody can hold every side at once.
group(0, -10, [
  ['tower', 0, -4], ['wall', -8.5, -2, 1], ['wall', 8.5, -2, 1], ['sandbags', -4, 4], ['sandbags', 4.5, 3], ['crate', 4, -5], ['crate', 4, -5, 0, 1.4],
  ['barrel', -4, -3], ['rock_a', -5, -10], ['rock_a', 5, -11, 1], ['rock_b', 0, 7],
  ['rock_a', -9, -25, 1], ['rock_a', 3, -19], ['rock_a', 12, -15], ['rock_a', -3, -26], ['rock_b', 9, -24],
  ['rock_a', -18.8, -1], ['rock_a', 19, 2, 1], ['rock_a', 11, 19], ['rock_a', -10, 18, 1], ['rock_b', 7, 26], ['sandbags', -13, 15.5, 1], ['sandbags', 6, 24],
])

// North Pass: old walls round the road, with a house at the back.
group(0, -64, [
  ['house_a', 0, -8], ['wall', -7, -2, 1], ['wall', 7, -2, 1], ['sandbags', -2.5, -1], ['crate', 3, -2], ['rock_a', -11, -4], ['rock_a', 12, -5, 1],
  ['wall', -4, 10], ['wall', 15.5, 11, 1], ['rock_a', 4, 14],
])

// Crossroads: a small farm where the hill, low and beach roads meet.
group(0, 36, [
  ['house_c', -9, -7.5], ['ramp', -15.6, -14.4, 2], ['container', -14.9, -8.4], ['crate', -14.9, -7, 0, 2.6],
  ['villa', 8.5, 8, 2], ['windmill', 10, -10], ['crate', -4.5, 5], ['crate', -4.5, 6.5],
  ['wall', -10, 6], ['wall', -16, 9, 1], ['fence', -9, 14], ['fence', -13, 14], ['barrel', -3.8, -5], ['lamp', 3.4, 3.4],
])

// Boat Beach: hulls, a shed and two docks. The boat behind the west dune is there to be jumped.
group(0, 70, [
  ['boat', -18.5, -1], ['boat', -3, 6, 1], ['boat', 42, -3], ['boat', 11, 9, 0], ['house_a', 16, -3, 3],
  ['sandbags', 4.7, -4], ['sandbags', -4.5, -3, 1], ['crate', 8, -1], ['crate', 8, -1, 0, 1.4], ['crate', 8, 0.6], ['barrel', 9.6, -1],
  ['rock_a', -31, 7], ['rock_a', -11, 11, 1], ['rock_b', 4, 9], ['rock_a', 23, 8], 
])
dock(-6, 2); dock(20, 2)
afloat(-10, 96, 0); afloat(24, 96, 0)

// Pine Woods: a cabin in the hollow; trees come later.
group(-32, -39, [['house_a', 0, 0, 3], ['wall', -8, 5, 1], ['crate', -5.2, -2.5], ['barrel', -5.5, 3], ['rock_a', -14, -10], ['rock_a', -17, -13, 1], ['rock_a', 7, -10]])

// Jump Ridge: boulders give the crest its teeth and break up the view along it.
group(40, -49, [['rock_a', 3, -5.5], ['rock_a', -2, -6.5, 1], ['rock_a', -10, -11.5], ['rock_a', 11, 3], ['rock_a', 17, 12, 1], ['rock_a', -4, 4.5], ['rock_a', 4.5, 14], ['rock_b', 0, 8], ['rock_a', -17, -16]])

// Old field walls in the open meadows, so leaving the road is never a long bare run.
group(-29, 43, [['wall', 0, 0], ['rock_a', 7, 7], ['crate', 4, 0]])
group(-28, 19, [['wall', 0, 0, 1], ['wall', 4, -6], ['rock_a', -7, 7], ['crate', 7, 4]])
group(28, 18, [['wall', 0, 0], ['wall', -9, 5, 1], ['rock_a', 7, -3], ['sandbags', 5, 3.5], ['rock_a', -10, -4]])
group(39, 42, [['wall', 0, -7], ['rock_a', 0, 0, 1], ['sandbags', -5, -3, 1], ['crate', -19.5, 7.8]])
group(-58, 47, [['wall', 0, -3], ['rock_a', -7, -6], ['boat', 5, 3], ['crate', -3, 5]])
group(56, 56, [['rock_a', -2, 2], ['boat', 1, -10], ['barrel', -7, 4]])
group(-60, -30, [['rock_a', 0, 0], ['wall', -9, 3, 1], ['rock_a', 4, -9]])
group(72, -30, [['rock_a', 0, 0], ['rock_a', 2, 9, 1]])
group(0, -42, [['wall', 0, 0], ['rock_b', -7, 4]])

// The loop crosses the creek here. Set into the banks so its deck is a low step.
add('bridge', 29, 0.95, 54, 1)

// Planting and road cover keep clear of spots where something has to stand.
const KEEP: [number, number, number][] = [
  ...SPAWNS.map(({ at }) => [at[0], at[1], 1.4] as [number, number, number]), ...PICKUPS.map(p => [p[1], p[2], 1.5] as [number, number, number]),
  ...BUGGIES.map(b => [b[0], b[1], 3.2] as [number, number, number]), ...FLAGS.map(f => [f[0], f[1], 3] as [number, number, number]),
  ...HILLS.map(h => [h[0], h[1], 2] as [number, number, number]),
]
const taken: Box[] = []
/** Buggy landing strips behind each jump. */
const inJump = (x: number, z: number) => JUMPS.some(j => {
  const u = (x - j.x) * j.dx + (z - j.z) * j.dz, v = Math.abs((x - j.x) * j.dz - (z - j.z) * j.dx)
  return u > -10 && u < 18 && v < 3.6
})

/** Adds a prop only where it leaves room: `gap` to other props, `road` to road centre lines. */
function tryPut(model: PropId, x: number, z: number, rot: Rot, gap: number, road: number): boolean {
  const o = outline(model, x, z, rot), pts = samples(o), heights = pts.map(([a, b]) => heightAt(a, b))
  // Rocks may sit deep in a slope; anything built may not.
  if (Math.min(...heights) < WATER_Y + 0.5 || Math.max(...heights) - Math.min(...heights) > (model === 'rock_a' ? 1.2 : 0.7)) return false
  if (KEEP.some(([a, b, r]) => gapTo(o, a, b) < r)) return false
  const near = (b: Box) => b.min.x < o.max.x + gap && b.max.x > o.min.x - gap && b.min.z < o.max.z + gap && b.max.z > o.min.z - gap
  if (boxes.some(near) || taken.some(near)) return false
  if (pts.some(([a, b]) => inJump(a, b) || lineDistance(CREEK, a, b) < 2 || roadDistance(a, b) < road)) return false
  put(model, x, z, rot)
  if (!PROPS[model].solid.length) taken.push(o)
  return true
}

const rng = { rng: 2512 }
const within = (x: number, z: number, cx: number, cz: number, r: number) => Math.hypot(x - cx, z - cz) < r
function coverFor(x: number, z: number): PropId[] {
  if (within(x, z, -63, 8, 30)) return ['crate', 'wall', 'barrel', 'sandbags']
  if (within(x, z, 63, 8, 32)) return ['crate', 'container', 'barrel', 'sandbags']
  if (within(x, z, -38, -46, 32)) return ['rock_a', 'wall', 'rock_a', 'rock_b']
  if (z < -20) return ['rock_a', 'rock_a', 'rock_b']
  if (z > 50) return ['rock_a', 'sandbags', 'crate', 'rock_b']
  return ['wall', 'rock_a', 'sandbags', 'crate']
}
// Something to hide behind at least every 9 m, swapping sides so a buggy can always weave through.
for (const road of ROADS) along(road.points, 9).forEach((s, n) => {
  const set = coverFor(s.x, s.z), first = n % 2 ? 1 : -1
  if (boxes.some(b => b.max.y - heightAt(s.x, s.z) > 1.1 && gapTo(b, s.x, s.z) < 4)) return
  // Across the direction of travel, so it hides whoever walks along the road.
  const rot = Math.abs(s.dx) > Math.abs(s.dz) ? 1 : 0
  for (const side of [first, -first]) for (let off = 3.4; off < 7; off += 0.4)
    if (tryPut(set[n % set.length], s.x - s.dz * off * side, s.z + s.dx * off * side, rot, 1, 2.7)) return
})

/** Spreads `tries` darts over a circle and keeps those that fit. Always uses the same number of random draws. */
function scatter(model: PropId, tries: number, cx: number, cz: number, r: number, gap: number, ok: (x: number, z: number) => boolean = () => true) {
  for (let n = 0; n < tries; n++) {
    const a = random(rng) * Math.PI * 2, d = Math.sqrt(random(rng)) * r, rot = Math.floor(random(rng) * 4) as Rot
    const x = Math.round((cx + Math.cos(a) * d) * 10) / 10, z = Math.round((cz + Math.sin(a) * d) * 10) / 10
    if (ok(x, z)) tryPut(model, x, z, rot, gap, 3.6)
  }
}
const inland = (x: number, z: number) => coastAt(x, z) - Math.hypot(x, z)
scatter('pine', 260, -42, -46, 30, 1.8, (x, z) => inland(x, z) > 7)
scatter('pine', 40, 14, -40, 16, 2.5)
scatter('pine', 60, 4, -79, 26, 2.5, (x, z) => inland(x, z) > 6)
scatter('pine', 24, -27, 20, 13, 3)
scatter('palm', 160, 0, 74, 50, 2.2, (x, z) => inland(x, z) > 5 && z > 56)
scatter('palm', 340, 0, 0, 90, 3, (x, z) => inland(x, z) > 5 && inland(x, z) < 15 && z > -40)
const meadow = (x: number, z: number) => z > -30 && inland(x, z) > 10 && !within(x, z, 0, -10, 24) && !within(x, z, -63, 8, 26) && !within(x, z, 63, 8, 26)
scatter('rock_a', 120, 0, 10, 80, 5, meadow)
scatter('rock_a', 90, 0, -45, 60, 5, (x, z) => inland(x, z) > 6)
scatter('bush', 300, 0, 0, 86, 1.6)
