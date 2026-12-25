// Every prop on the volcano. What decides a fight is placed twice, half a turn apart; planting follows rules.
import { propBoxes, PROPS } from '../../props.ts'
import { random } from '../../rng.ts'
import type { Box, Prop, PropId } from '../../types.ts'
import { angleOf, bake, CHUTE, coastAt, GROTTO, heightAt, hollow, ledgeAt, MID, polar, POOLS, RAMPS, RIM, TUNNEL, tunnelFloor, UPPER, WATER_Y } from './terrain.ts'
import { BUGGIES, FLAGS, HILLS, PADS, PICKUPS, SPAWNS, VENTS, ZIPS, type Spot } from './spots.ts'

type Rot = Prop['rot']

export function layOut(): { props: Prop[]; boxes: Box[] } {
  bake()
  const props: Prop[] = [], boxes: Box[] = []
  /** Solids by 8 m square, so planting does not compare everything with everything. */
  const near = new Map<number, Box[]>()
  const square = (x: number, z: number) => Math.floor((x + 200) / 8) * 64 + Math.floor((z + 200) / 8)
  const around = (x: number, z: number, reach: number) => {
    const out = new Set<Box>()
    for (let i = x - reach; i < x + reach + 8; i += 8) for (let j = z - reach; j < z + reach + 8; j += 8) for (const b of near.get(square(i, j)) ?? []) out.add(b)
    return out
  }

  const outline = (model: PropId, x: number, z: number, rot: Rot): Box => {
    const [w, , d] = PROPS[model].size, parts = propBoxes({ model, pos: { x, y: 0, z }, rot })
    const all = parts.length ? parts : [{ min: { x: x - w / 2, y: 0, z: z - d / 2 }, max: { x: x + w / 2, y: 1, z: z + d / 2 } }]
    return {
      min: { x: Math.min(...all.map(b => b.min.x)), y: 0, z: Math.min(...all.map(b => b.min.z)) },
      max: { x: Math.max(...all.map(b => b.max.x)), y: 0, z: Math.max(...all.map(b => b.max.z)) },
    }
  }
  const samples = (o: Box) => [0, 0.5, 1].flatMap(i => [0, 0.5, 1].map(j => [o.min.x + (o.max.x - o.min.x) * i, o.min.z + (o.max.z - o.min.z) * j] as const))
  const gapTo = (b: Box, x: number, z: number) => Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z))

  /** Exactly here. */
  function add(model: PropId, x: number, y: number, z: number, rot: Rot = 0) {
    const p: Prop = { model, pos: { x, y, z }, rot }
    props.push(p)
    for (const b of propBoxes(p)) {
      boxes.push(b)
      for (let i = Math.floor((b.min.x + 200) / 8); i <= Math.floor((b.max.x + 200) / 8); i++) for (let j = Math.floor((b.min.z + 200) / 8); j <= Math.floor((b.max.z + 200) / 8); j++) {
        const k = i * 64 + j, list = near.get(k)
        if (list) list.push(b); else near.set(k, [b])
      }
    }
  }
  const lowest = (model: PropId, x: number, z: number, rot: Rot) => Math.min(...samples(outline(model, x, z, rot)).map(([a, b]) => heightAt(a, b)))
  /** On the lowest ground under it, or on the solid whose top is nearest to `lift` metres above that. */
  function put(model: PropId, x: number, z: number, rot: Rot = 0, lift = 0) {
    let y = lowest(model, x, z, rot)
    if (lift) {
      const tops = [...around(x, z, 1)].filter(b => gapTo(b, x, z) === 0).map(b => b.max.y), want = y + lift
      y = tops.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a)
    }
    add(model, x, y, z, rot)
  }
  const turn = (rot: Rot) => (rot + 2) % 4 as Rot
  /** The same thing for both teams, half a turn apart. */
  const both = (model: PropId, x: number, z: number, rot: Rot = 0, lift = 0) => { put(model, x, z, rot, lift); put(model, -x, -z, turn(rot), lift) }
  const bothAt = (model: PropId, x: number, y: number, z: number, rot: Rot = 0) => { add(model, x, y, z, rot); add(model, -x, y, -z, turn(rot)) }
  type Item = [PropId, number, number, Rot?, number?]
  const group = (to: typeof put, x: number, z: number, items: Item[]) => { for (const [m, i, j, rot, lift] of items) to(m, x + i, z + j, rot, lift) }
  const ring = (to: typeof put, items: [PropId, number, number, Rot?, number?][]) => { for (const [m, deg, r, rot, lift] of items) { const [x, z] = polar(deg, r); to(m, x, z, rot, lift) } }

  // ---- Under the mountain -------------------------------------------------------------------------------------
  const tube = (x: number, z: number) => bothAt('tunnel', x, Math.min(tunnelFloor(x - 4), tunnelFloor(x + 4)), z, 1)
  const lid = (x: number, top: number, z: number) => bothAt('cap', x, top - 6, z, 1)
  const S = TUNNEL.side
  bothAt('mouth', 111, 4, 0, 1)
  tube(106, 0)
  for (const x of [82, 74, 58, 50, 42]) tube(x, S)
  // Lids at the height of the land they replace. The cavern keeps one open: a way out for whoever takes the vent.
  lid(106, MID - 2.6, 0)
  for (const x of [98, 90]) for (const z of [8, 0, -8]) if (x !== 90 || z !== -8) lid(x, MID, z)
  lid(82, 23, S); lid(82, 28, S)
  for (const x of [74, 66]) lid(x, UPPER, S)
  lid(74, UPPER - 6, S)
  lid(58, 38, S); lid(50, RIM, S); lid(50, RIM - 6, S)
  bothAt('lavafall', 42, RIM - 34, S, 1)
  // The junction, the crack and the hidden room.
  lid(66, 17.2, S)
  for (const top of [17.6, UPPER]) { for (const x of [64, 72]) for (const z of [-4, -12]) lid(x, top, z); lid(68, top + 0.02, 1.4) }
  group(both, 94, 0, [['basalt_a', -4, 4.5], ['ember_rock', 3.5, -4.5], ['crate', 5.6, 6], ['crate', 5.6, 7.4], ['barrel', -6.6, -1.5], ['basalt_b', 0.8, 2.2], ['torch', 7, -7.6], ['torch', -7, 7.8]])
  both('barrel', 71.2, S + 2.3); both('crate', 54, S - 2)
  both('torch', 70.2, S - 2.6); both('torch', 63, S + 2.6)

  // Duck of Destiny on one side, the staff sauna on the other.
  add('big_duck', GROTTO.x + 1.5, tunnelFloor(GROTTO.x) - 0.25, GROTTO.z - 1.5, 3)
  group(put, GROTTO.x, GROTTO.z, [['torch', -4.8, 4.6], ['torch', 5, -5], ['parasol', -3.8, -4], ['sunbed', -4.6, -0.6]])
  group(put, -GROTTO.x, -GROTTO.z, [['tub', 2.6, 2.6], ['tub', -3, 3], ['idol', -3.6, -3.4, 0], ['torch', 5, -3], ['sunbed', 4.6, -0.2, 1]])

  // ---- Lava lake ----------------------------------------------------------------------------------------------
  // Stones from shore to shore, a few steps off the straight line so nobody can sprint it blind.
  for (const [x, z, top] of [[22.2, 2.6, 7.3], [18.4, 4.6, 7.1], [14.4, 3.2, 7.5], [10.6, 0.6, 7.2], [6.4, 1.6, 7.6]] as const) bothAt('basalt_b', x, top - 1.5, z)
  for (const [x, z, top] of [[1.4, 1.4, 7.6], [-1.4, 1.4, 7.6]] as const) bothAt('basalt_b', x, top - 1.5, z)
  // A second line under the catwalk, further apart.
  for (const [x, z, top] of [[2, 5.6, 7.2], [4.4, 9.8, 7.4], [2.2, 14, 7.1], [4.2, 18.2, 7.5], [2.4, 22, 7.3]] as const) bothAt('basalt_b', x, top - 1.5, z)

  // The Institute of Poking It, standing on legs nobody has inspected.
  const deck = 26.4
  add('lab_deck', 0, deck, 0)
  add('lab', 0, deck + 0.6, 0)
  add('mast', -4.7, deck + 0.6, 4.2)
  for (const x of [-4.6, 4.6]) for (const z of [-4.6, 4.6]) add('trestle', x, deck - 22, z)
  for (const [x, z, down] of [[0.4, 10, 0.02], [-0.7, 18, 0.12], [0.5, 25.6, 0.03], [0, 31.4, 0]] as const) bothAt('catwalk', x, 26.76 - down, z)
  for (const [x, z] of [[-0.2, 14], [0, 22.4]] as const) bothAt('trestle', x, 26.6 - 22, z)
  add('crate', 4.6, deck + 0.6, -4.4); add('barrel', 3.4, deck + 0.6, -4.8); add('crate', -4.6, deck + 0.6, -4.4)

  // Lava shore.
  ring(both, [['ember_rock', 40, 28.4], ['basalt_a', 60, 28.2], ['ember_rock', 80, 27.8, 1], ['basalt_a', 104, 28.4, 1], ['ember_rock', 126, 29, 1], ['basalt_b', 146, 29.5], ['basalt_a', 160, 31, 2], ['ember_rock', 178, 29.5], ['warning', 24, 27.2, 0]])
  // Low stones along the outer edge of the winding ledge.
  for (const u of [34, 47, 60, 73, 108, 120, 132, 144, 156]) { const [x, z] = polar(u, ledgeAt(u).r - 1.0); bothAt(u % 2 ? 'barrel' : 'crate', x, heightAt(x, z) - 0.15, z) }

  // And along the ramps, on the side of the wall.
  for (const p of RAMPS) for (let n = 0, t = 0.12; t < 1; t += 9 / (Math.abs(p.to - p.from) * p.r * Math.PI / 180), n++) {
    const u = p.from + (p.to - p.from) * t, [x, z] = polar(u, p.r - p.wide + 0.7)
    both((['crate', 'barrel', 'crate'] as const)[n % 3], x, z)
  }

  // ---- Rim ----------------------------------------------------------------------------------------------------
  ring(both, [
    ['basalt_a', 24, 49.4], ['ember_rock', 34, 46], ['basalt_b', 44, 49.5], ['ember_rock', 66, 46.2, 1], ['basalt_a', 76, 49, 1], ['basalt_b', 104, 50.4],
    ['basalt_a', 112, 46.6, 2], ['ember_rock', 124, 50, 1], ['basalt_b', 134, 46], ['ember_rock', 146, 50], ['basalt_a', 154, 47, 3], ['ember_rock', 172, 49.4], ['warning', 60, 43.6, 0], ['warning', 118, 43.8, 0],
    ['dead_tree', 28, 51], ['dead_tree', 70, 50.6], ['dead_tree', 104, 51], ['dead_tree', 140, 51.4],
  ])

  // ---- Upper terrace ------------------------------------------------------------------------------------------
  // South: the cable car. North: the temple's view point, with a fallen arch.
  put('station', 0, 67, 0)
  group(put, 0, 67, [['gondola', -4, -1.5], ['basalt_a', 10, 0.4], ['crate', 4.6, 2.6], ['crate', 4.6, 2.6, 0, 1.4], ['barrel', 3.2, 3], ['torch', -8, 5], ['torch', 8, 5.2], ['sandbags', -9.5, 1, 1]])
  group(put, 0, -67.5, [['ruin_arch', -7, 0, 1], ['ruin_arch', 7, 0, 1], ['idol', 0, 2.6, 2], ['ruin_wall', -2.5, -4.4], ['ruin_wall', 4, -4.6, 2], ['basalt_a', 11.5, 1], ['pillar', -11, -3], ['pillar', -11, 3], ['torch', 3, 1], ['torch', -3, 1]])
  ring(both, [
    ['ember_rock', 22, 64], ['basalt_a', 27, 70], ['ember_rock', 32, 63.5, 1], ['basalt_b', 42, 69], ['basalt_a', 63, 69, 1],
    ['ember_rock', 109, 65], ['basalt_b', 119, 70], ['basalt_a', 136, 68.5, 2], ['ember_rock', 146, 71, 1], ['ember_rock', 157, 66], ['basalt_b', 163, 71],
  ])

  // ---- Middle terrace -----------------------------------------------------------------------------------------
  add('temple', 0, 16.6, -88.7)
  group(put, 0, -89, [['idol', -14, 3, 0], ['idol', 14, 3, 0], ['ruin_wall', -16.6, 1.6, 1], ['ruin_wall', 17, 1.6, 3], ['pillar', -11.6, -4.6], ['pillar', 11.6, -4.6], ['crate', 9.6, -4.4]])
  // Upstairs pools with a view, for guests who paid extra.
  group(put, 0, 91, [['tub', -9, -3], ['tub', -4.6, 0.6], ['tub', 0.6, -3.4], ['tub', 7.4, -0.4], ['parasol', -6.6, -4.4], ['parasol', 4, -2], ['sunbed', -2.2, -5], ['sunbed', 7.6, -4.6], ['sunbed', 3, 1.4], ['hut', 15, -2.4, 3], ['basalt_a', -14, -2.6], ['torch', -12, 1.4], ['torch', 10.6, 2.6]])
  ring(both, [
    ['ruin_arch', 24, 91, 2], ['ruin_wall', 32, 90, 1], ['ruin_wall', 37, 89], ['pillar', 41, 88], ['pillar', 43, 92], ['idol', 48, 87.5, 1],
    ['ruin_wall', 63, 90, 1], ['basalt_a', 68, 90], ['ruin_arch', 111, 89, 1], ['ruin_wall', 117, 89], ['pillar', 122, 90], ['ruin_wall', 129, 90, 1],
    ['ruin_wall', 152, 91], ['idol', 156, 88, 3], ['ruin_arch', 164, 90, 0], ['ember_rock', 170, 90],
  ])

  bothAt('ember_rock', 101.3, MID, 0.4, 1); bothAt('ruin_wall', 91.4, MID, 9.6, 1)
  ring(both, [['ruin_wall', 134.6, 124.6, 1]])
  ring(put, [['basalt_a', 61, 126, 0], ['basalt_b', 256, 124.4]])

  // ---- Villages -----------------------------------------------------------------------------------------------
  // East, and the same again in the west.
  group(both, 134, 0, [
    ['stilt_hut', 0, -1, 1], ['ramp', -6.4, -1, 3], ['hut', -1, -15, 3], ['tiki_bar', 1, 14.5, 3], ['hut', -4, 27.5, 2], ['hut', -5, -29, 0],
    ['crate', -8, -9], ['crate', -8, -7.6], ['crate', -8, -9, 0, 1.4], ['barrel', -6.8, -9.6], ['sandbags', -8.6, 6, 1], ['sandbags', -9, 17, 1],
    ['basalt_a', -7, 11.6], ['torch', -10.8, -4], ['torch', -10.8, 4], ['barrel', 5, 7.4], ['barrel', 6, 7.8], ['crate', 5, -7.6], ['parasol', 8, -12], ['sunbed', 9, -14.4], ['sunbed', 9.2, -10.2],
    ['boat', 8, 25.5, 0], ['crate', -9, -20.6], ['ember_rock', -9.6, 24.6], ['idol', -21.4, -11, 1], ['idol', -21.4, 11, 1], ['parasol', 8, 5], ['sunbed', 8.6, 2.6],
  ])

  // ---- South beach: the Simmering Arms --------------------------------------------------------------------------
  put('spa_house', 0, 131, 0)
  group(put, 0, 131, [
    ['basalt_a', 11, 3.4, 1], ['tub', -13, 2], ['tub', -12, -5], ['tub', 14, -3.6], ['parasol', -15.4, -2], ['sunbed', -15.6, 4.6], ['sunbed', -10.4, 5.4, 1], ['parasol', 17, 0], ['sunbed', 17, -2.6], ['sunbed', 17.4, 2.6],
    ['torch', -4, 7.6], ['torch', 4, 7.6], ['torch', -4, -7.6], ['torch', 4, -7.6], ['hut', 24, 2, 3], ['hut', -25, 1, 1], ['crate', 20, 7], ['barrel', -19, 6.6], ['ember_rock', -8, -8.4], ['ember_rock', 8.6, -8.6], ['crate', 6.4, 9.2], ['parasol', 7, 10.8], ['sunbed', -5, 10.4],
  ])
  // ---- North beach: Plan B ------------------------------------------------------------------------------------
  group(put, 0, -131, [
    ['boat', 5, -4, 1], ['boat', -13, 1, 1], ['hut', 16, 1, 1], ['container', -3.4, 4.6, 1], ['container', 8, 5, 0], ['crate', 3, 5], ['crate', 3, 3.6], ['barrel', 10.4, 0.6], ['barrel', 10.4, 1.7],
    ['basalt_a', -10, 7.4], ['sandbags', -4, -2.4, 1], ['idol', -21, -1, 3], ['hut', -27, 1, 3], ['crate', 24, -4], ['torch', -8, -6], ['torch', 11.6, -7], ['warning', 0, -9.6, 2],
  ])
  // Beams over the ring roads, to swing along from terrace to terrace.
  ring(both, [['swing', 31, 119, 0], ['swing', 149, 119, 0], ['swing', 76, 119, 1], ['swing', 105, 119, 1]])
  const dock = (deg: number, rot: Rot) => { const [x, z] = polar(deg, coastAt(deg) + 4); add('dock', x, WATER_Y + 0.3, z, rot) }
  dock(90, 0); dock(270, 0); dock(8, 1); dock(188, 1)
  for (const [deg, r, rot] of [[12.4, 156, 0], [192.4, 156, 2], [93.4, 158, 0], [266, 158, 2]] as const) { const [x, z] = polar(deg, r); add('boat', x, WATER_Y - 0.4, z, rot) }

  // Either side of the chute's landing, and a hoop of palms to aim for.
  ring(both, [['ember_rock', CHUTE - 7, 126], ['ember_rock', CHUTE + 5, 126.4], ['torch', CHUTE - 3.2, 136], ['torch', CHUTE + 3.2, 136], ['warning', CHUTE - 5, 112, 1], ['palm', CHUTE - 1.6, 158], ['palm', CHUTE + 1.8, 157]])

  // ---- Cable ends ---------------------------------------------------------------------------------------------
  for (const z of ZIPS) for (const e of [z.a, z.b]) if (!e.top) add('zip_step', e.x, heightAt(e.x, e.z) - 0.1, e.z)

  // ---- Rules from here on: road cover, then planting ------------------------------------------------------------
  const KEEP: [number, number, number][] = [
    ...SPAWNS.map(([x, z]) => [x, z, 1.4] as [number, number, number]), ...PICKUPS.map(([, p]) => [p.x, p.z, 1.6] as [number, number, number]),
    ...BUGGIES.map(([x, z]) => [x, z, 3.4] as [number, number, number]), ...FLAGS.map(f => [f.x, f.z, 3] as [number, number, number]),
    ...HILLS.map(([p]) => [p.x, p.z, 2.2] as [number, number, number]), ...VENTS.map(([p, r]) => [p.x, p.z, r + 2] as [number, number, number]),
    ...PADS.flatMap(({ from, to }) => [[from.x, from.z, 3], [to.x, to.z, 4]] as [number, number, number][]),
  ]
  /** Under a cable, where a tree would sweep riders off. */
  const wire = (x: number, z: number) => ZIPS.some(({ a, b }) => {
    const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2)))
    return Math.hypot(x - a.x - (b.x - a.x) * t, z - a.z - (b.z - a.z) * t) < 4
  })
  /** First bit of a pad's flight. */
  const launch = (x: number, z: number) => PADS.some(({ from: a, to: b }) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z), u = ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / len, v = Math.abs((x - a.x) * (b.z - a.z) - (z - a.z) * (b.x - a.x)) / len
    return u > -2 && u < len + 3 && v < 3.6
  })
  const taken: Box[] = []
  const hits = (list: Iterable<Box>, o: Box, gap: number) => { for (const b of list) if (b.min.x < o.max.x + gap && b.max.x > o.min.x - gap && b.min.z < o.max.z + gap && b.max.z > o.min.z - gap) return true; return false }
  const onRamp = (u: number, r: number) => RAMPS.some(p => (u - p.from - 4 * Math.sign(p.from - p.to)) * (u - p.to + 4 * Math.sign(p.from - p.to)) <= 0 && Math.abs(r - p.r) < p.wide + 2.6)
  const TALL = new Set<PropId>(['jungle_tree', 'palm', 'dead_tree'])
  function tryPut(model: PropId, x: number, z: number, rot: Rot, gap: number, road: number, rough = 0.9): boolean {
    const r = Math.hypot(x, z), u = angleOf(x, z) % 180, s = x < 0 ? -1 : 1
    if (Math.abs(r - 119) < road || Math.abs(r - 97) < road - 0.5 || onRamp(u, r) || Math.abs(r * Math.sin((u - CHUTE) * Math.PI / 180)) < 7 && r > 40) return false
    if (Math.abs(z) < 20 && hollow(x * s, z * s)) return false
    if (POOLS.some(p => Math.abs(u - p.u) < 12 && Math.hypot(r - p.r, (u - p.u) * p.r * Math.PI / 180) < p.radius + 3)) return false
    if (KEEP.some(([a, b, k]) => Math.hypot(a - x, b - z) < k + PROPS[model].size[0] / 2) || launch(x, z) || TALL.has(model) && wire(x, z)) return false
    const o = outline(model, x, z, rot), heights = samples(o).map(([a, b]) => heightAt(a, b))
    if (Math.min(...heights) < WATER_Y + 0.6 || Math.max(...heights) - Math.min(...heights) > rough || (model === 'fern' || model === 'bush') && heights[4] - Math.min(...heights) > 0.4) return false
    if (hits(around(x, z, 8), o, gap) || hits(taken, o, gap)) return false
    put(model, x, z, rot)
    if (!PROPS[model].solid.length || TALL.has(model)) taken.push({ min: { x: x - 0.8, y: 0, z: z - 0.8 }, max: { x: x + 0.8, y: 0, z: z + 0.8 } })
    return true
  }
  // Something to hide behind every few steps along the two ring roads, on alternating sides, the same for both teams.
  const LOW: PropId[] = ['basalt_b', 'sandbags', 'ember_rock', 'crate'], HIGH: PropId[] = ['ruin_wall', 'basalt_b', 'ember_rock', 'ruin_wall']
  for (const half of [0, 180]) for (const [r, set, step, road] of [[119, LOW, 4.4, 3.6], [97, HIGH, 5.4, 3.2]] as const) for (let u = 2, n = 0; u < 180; u += step, n++) {
    const rot = (+(u > 45 && u < 135) + half / 90) as Rot
    done: for (const model of [set[n % set.length], 'crate', 'barrel'] as PropId[]) for (const side of n % 2 ? [1, -1] : [-1, 1]) for (let off = r === 97 ? 5.4 : 4.4; off < 7.8; off += 0.4) {
      const [x, z] = polar(u + half, r + side * off)
      if (tryPut(model, x, z, rot, 1.2, road, r === 97 ? 0.6 : 0.9)) break done
    }
  }
  const rng = { rng: 4646 }
  /** Throws `tries` darts into a ring and keeps those that fit. Always the same number of random draws. */
  function scatter(models: PropId[], tries: number, from: number, to: number, gap: number, ok: (deg: number, r: number) => boolean = () => true, rough = 0.9) {
    for (let n = 0; n < tries; n++) {
      const deg = random(rng) * 360, r = Math.sqrt(from * from + random(rng) * (to * to - from * from)), rot = Math.floor(random(rng) * 4) as Rot, model = models[Math.floor(random(rng) * models.length)]
      const [x, z] = polar(deg, r)
      if (ok(deg, r)) tryPut(model, Math.round(x * 10) / 10, Math.round(z * 10) / 10, rot, gap, 4.6, rough)
    }
  }
  const north = (deg: number) => deg > 196 && deg < 344, south = (deg: number) => deg > 20 && deg < 160
  scatter(['jungle_tree'], 1500, 84, 142, 1.7, north, 2)
  scatter(['jungle_tree'], 90, 84, 102, 4, south, 2)
  scatter(['palm'], 420, 124, 143, 3, deg => !north(deg) || deg % 40 < 20, 1.2)
  scatter(['dead_tree'], 160, 58, 78, 4, undefined, 2)
  scatter(['ember_rock', 'basalt_b', 'basalt_a'], 110, 62, 145, 5, undefined, 1.2)
  scatter(['fern'], 1100, 85, 142, 0.8, (deg, r) => north(deg) || r < 104, 0.8)
  scatter(['bush'], 420, 84, 140, 1.2, undefined, 1.2)
  return { props, boxes }
}

export type { Spot }
