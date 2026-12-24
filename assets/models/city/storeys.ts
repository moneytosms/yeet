// The stackable storeys, and the big floors of the hall, the tower and the car park.
import { blend, type Block } from '../../solids.ts'
import { hash, type Face, type Mat, type Side, type Vox } from '../../voxel.ts'
import type { Part } from '../../glb.ts'
import type { Part as Solid } from '../../../src/shared/props/def.ts'
import type { CityPropId } from '../../../src/shared/props/city.ts'
import { awake, B, c, D, Draft, down, far, pane, side, slabs, solidBlocks, width, type City } from './kit.ts'

const SIDES: Side[] = ['front', 'right', 'back', 'left']
const AT: Record<Side, 'Z' | 'X' | 'z' | 'x'> = { front: 'Z', right: 'X', back: 'z', left: 'x' }
/** Metres along a wall, left to right from outside, as the axis used by far faces. */
const along = (s: Side, u: number, half: number) => (s === 'front' || s === 'left' ? u - half : half - u)
/** A tread is thin, low and part of a run of seven. */
const tread = (p: Solid) => p[4] === 0.5 && p[1] < 3.1 && (p[3] < 1.8 || p[5] < 1) && !(p[3] === 14)
const floorPart = (p: Solid) => p[1] === 3.6
const deck = slabs(c.roof, c.roofB, 16), deckTone = blend([c.roof, c.roofB])

/** Slab: worn deck on top, pale ceiling, a coloured band round the edge. */
function finish(m: Draft, band: Mat, ceiling: Mat = c.creamFlat) {
  const { v } = m
  for (let z = 0; z < v.d; z++) for (let x = 0; x < v.w; x++) {
    const y = v.h - 1
    if (v.w === 112 && !v.has(x, y, z)) continue
    const edge = x < 1 || z < 1 || x >= v.w - 1 || z >= v.d - 1
    for (let j = 28; j < 32; j++) if (v.has(x, j, z) && z > 3) v.set(x, j, z, edge ? band : j === 31 ? (deck as (x: number, y: number, z: number) => Mat)(x, j, z) : ceiling)
  }
}
/** Ceiling lights, so rooms read from outside and nobody hides in the dark. */
const tubes = (m: Draft, spots: [number, number][]) => { for (const [x, z] of spots) m.box(c.warm, x, 3.48, z, 2.2, 0.12, 0.4) }
const stairs = (step: Mat): ((p: Solid) => Mat | null) => (p) => (tread(p) ? step : null)
/** Outside faces of the back wall and any full-length side wall get windows. */
function facade(m: Draft, wall: Mat, inner: Mat, seed: number) {
  const { v } = m
  m.solids((p) => stairs(c.woodPale)(p) ?? (floorPart(p) ? c.creamFlat : wall))
  // Paper on the inside of the walls, darker below.
  v.box(3, 0, 3, 106, 28, 1, (x, y, z) => (v.has(x, y, z - 1) && !v.has(x, y, z) ? (y < 8 ? c.trim : inner) : undefined))
  for (let y = 0; y < 28; y++) for (let z = 4; z < 109; z++) for (const x of [3, 108]) if (v.has(x === 3 ? 2 : 109, y, z) && !v.has(x, y, z)) v.set(x, y, z, y < 8 ? c.trim : inner)
  const B = side(v, 'back')
  for (const [n, u] of [10, 34, 66, 90].entries()) pane(B, u, 9, 12, 13, awake(n, seed, 0.5), c.trim, c.creamFlat)
  B.box(56, 0, 0, 2, 32, 1, c.rust)
}
/** Patched plaster outside, and somebody's things on the walls inside. */
function lived(m: Draft, patch: Mat, seed: number) {
  const { v } = m
  SIDES.forEach((s, k) => {
    const f = side(v, s)
    for (let n = 0; n < 18; n++) {
      const u = Math.floor(hash(n, seed, k) * 104), y = 1 + Math.floor(hash(n, seed, k + 9) * 25), w = 3 + Math.floor(hash(n, k, seed) * 4), plaster = v.id(...at3(f, u, y))
      // Bricks come in twos, half a brick apart, and only where the wall is bare.
      const bare = [0, w + 2].every((i) => [0, 3].every((j) => v.id(...at3(f, u + i, y + j)) === plaster && !f.has(u + i, y + j, 0)))
      if (plaster && bare) f.box(u, y, -1, w, 1, 1, patch).box(u + 2, y + 2, -1, w, 1, 1, patch)
    }
    if (f.has(1, 26, -1)) f.box(1, 27, 0, f.w - 2, 1, 1, (x, y, z) => (near(v, x, y, z) ? c.trim : undefined))
  })
  // Pictures, a door that has never opened, a radiator.
  const B = 4
  for (const [u, y, w, h, col] of [[72, 12, 9, 7, c.mintFlat], [84, 14, 5, 6, c.coralFlat]] as const) v.box(u, y, B, w, h, 1, c.trim).box(u + 1, y + 1, B, w - 2, h - 2, 1, col)
  v.box(94, 0, B, 10, 18, 1, c.wood).box(95, 1, B, 8, 16, 1, c.woodPale).box(96, 8, B + 1, 1, 1, 1, c.trim)
  for (const x of [4, 107]) for (let z = 26; z < 46; z += 3) if (v.has(x === 4 ? 3 : 108, 4, z)) v.box(x, 1, z, 1, 6, 2, c.paper)
}
const at3 = (f: Face, u: number, y: number): [number, number, number] => { const [x, z] = f.at(u, -1); return [x, y, z] }
const near = (v: Vox, x: number, y: number, z: number) => v.has(x - 1, y, z) || v.has(x + 1, y, z) || v.has(x, y, z - 1) || v.has(x, y, z + 1)
/** Windows of a side wall between two marks. */
const row = (m: Draft, s: Side, at: number[], seed: number, w = 12) => at.forEach((u, n) => pane(side(m.v, s), u, 9, w, 13, awake(n + 5, seed), c.trim, c.creamFlat))
const farRow = (s: Side, at: number[], seed: number, from = 5, share = 0.4): Block[] => at.map((u, n) => D(awake(n + from, seed, share), AT[s], 7, along(s, (u + 6) / 8, 7), 1.1, 1.6, 1.7))
const farBack = (seed: number): Block[] => [10, 34, 66, 90].map((u, n) => D(awake(n, seed, 0.5), 'z', 7, along('back', (u + 6) / 8, 7), 1.1, 1.6, 1.7))
/** Distant storey: the same boxes, so a player in a window is still a player in a window. */
const farStorey = (name: CityPropId, full: () => Part, wall: Mat, band: Mat, extra: Block[]) => {
  const walls = solidBlocks(name, (p) => (tread(p) || floorPart(p) ? null : wall)).map((b): Block => [b[0], b[1], b[2], b[3], b[4], b[5], b[6], (b[7] ?? '') + 'Y'])
  const steps = solidBlocks(name, (p) => (tread(p) ? c.woodPale : floorPart(p) ? deckTone : null))
  const rim: Block[] = [D(band, 'Z', 7, 0, 3.6, 14, 0.4), D(band, 'X', 7, 1.2, 3.6, 11.6, 0.4), D(band, 'x', 7, 1.2, 3.6, 11.6, 0.4)]
  return { lod1: far(name, full, [...walls, ...steps, ...rim, B(c.warm, 0, 3.5, 0, 6, 0.1, 0.5, 'Y'), ...extra]), lod2: far(name, full, [...walls, B(deckTone, 0, 3.6, 0, 14, 0.4, 14), ...extra.slice(0, 5)]) }
}

const shop = () => {
  const m = new Draft('city_shop'), { v } = m
  facade(m, c.cream, c.mintFlat, 3)
  finish(m, c.trim)
  const F = side(v, 'front')
  // Tiled piers, the sign over the opening, and a rolled-up shutter behind it.
  for (const u of [0, 88]) F.box(u, 0, -1, 24, 9, 1, c.mintFlat).box(u, 9, -1, 24, 1, 1, c.trim)
  for (const [u, g] of [[5, c.warm], [93, c.glass]] as const) pane(F, u, 12, 14, 12, g)
  F.box(23, 24, -3, 66, 8, 3, c.trim).text((112 - width('OPEN 25H')) >> 1, 26, 0, 'OPEN 25H', c.red)
  F.box(24, 25, 0, 14, 1, 1, c.amber).box(74, 25, 0, 14, 1, 1, c.amber).box(24, 30, 0, 14, 1, 1, c.amber).box(74, 30, 0, 14, 1, 1, c.amber)
  for (const s of ['left', 'right'] as const) {
    const f = side(v, s), u = s === 'left' ? 8 : 64
    row(m, s, [u, u + 22], s.length)
    f.box(s === 'left' ? 53 : 3, 25, -2, 56, 6, 2, c.coralFlat).box(s === 'left' ? 53 : 3, 25, 0, 56, 1, 1, c.creamFlat)
  }
  tubes(m, [[-3, 2], [3, 2], [0, -2.5]])
  lived(m, c.brick, 5)
  // Shelves painted on the back wall.
  for (const y of [9, 16]) for (let i = 0; i < 7; i++) v.box(72 + i * 4, y, 4, 3, 4 + (i & 1), 1, [c.coralFlat, c.paper, c.leafB, c.amber][i % 4]!)
  return m.done()
}
const flatA = () => {
  const m = new Draft('city_flat_a'), { v } = m
  facade(m, c.coral, c.creamFlat, 11)
  finish(m, c.creamFlat)
  const F = side(v, 'front')
  // Curtains and sills around the two big windows.
  for (const u of [16, 64]) {
    F.box(u - 1, 3, 0, 34, 1, 1, c.creamFlat).box(u, 25, -2, 32, 3, 1, c.trim)
    F.box(u, 5, -3, 3, 23, 1, c.mintFlat).box(u + 29, 5, -3, 3, 23, 1, c.mintFlat)
  }
  row(m, 'left', [10, 36], 2); row(m, 'right', [8, 32, 58, 84], 6)
  side(v, 'right').box(50, 2, 0, 9, 6, 1, c.greyPale).box(51, 3, 1, 5, 4, 0, c.dark)
  tubes(m, [[-3, 2], [3, 2]])
  lived(m, c.brick, 6)
  return m.done()
}
const flatB = () => {
  const m = new Draft('city_flat_b'), { v } = m
  facade(m, c.mint, c.coralFlat, 21)
  finish(m, c.trim)
  const F = side(v, 'front')
  for (const u of [5, 93]) pane(F, u, 8, 14, 15, u < 9 ? c.glass : c.warm, c.trim, c.creamFlat)
  // Balcony rail you can hop.
  F.box(24, 0, -1, 64, 1, 1, c.trim)
  row(m, 'left', [8, 32, 58, 84], 9); row(m, 'right', [58, 84], 5)
  for (const s of ['left', 'right'] as const) side(v, s).box(0, 26, -1, 112, 2, 1, (x, y, z) => (v.has(x, y, z) ? c.creamFlat : undefined))
  tubes(m, [[-3, 1], [3, 1]])
  lived(m, c.greyPale, 7)
  return m.done()
}
const flatX = () => {
  const m = new Draft('city_flat_x'), { v } = m
  facade(m, c.clay, c.creamFlat, 31)
  finish(m, c.grey, c.greyPale)
  row(m, 'right', [36, 62, 88], 7)
  pane(side(v, 'front'), 12, 9, 14, 13, c.glassB, c.trim, c.creamFlat)
  // Broken edges: brick showing, and rods out of the slab round the hole.
  for (let y = 0; y < 28; y += 4) { const u = 40 - (y * 7) % 11; side(v, 'front').box(u, y, -3, 40 - u, 4, 3, c.brick) }
  for (let i = 0; i < 6; i++) v.box(58 + i * 6, 29, 47, 1, 1, 3 + (i * 5) % 4, c.rust).box(58 + i * 6, 29, 85 - (i * 3) % 4, 1, 1, 3, c.rust)
  tubes(m, [[-3, -2]])
  lived(m, c.brick, 8)
  return m.done()
}

const BASE = [4, 40, 76]
const base = () => {
  const m = new Draft('city_base'), { v } = m
  m.solids(() => c.slate)
  SIDES.forEach((s, k) => {
    const f = side(v, s)
    f.box(0, 0, -1, 112, 3, 1, c.trim).box(0, 28, -1, 112, 4, 2, c.trim)
    // Roller doors, some with a light left on over them.
    BASE.forEach((u, n) => {
      const m2 = [c.coralFlat, c.greyPale, c.mintFlat, c.creamFlat][(n + k) % 4]!
      f.box(u, 0, -3, 32, 24, 3, null).box(u, 0, -4, 32, 24, 1, m2)
      for (let y = 3; y < 24; y += 4) f.box(u, y, -3, 32, 1, 1, c.trim)
      if ((n + k) % 3 === 0) f.box(u + 10, 25, 0, 12, 2, 1, c.amber)
    })
    if (s === 'front') f.box(42, 8, -3, 28, 12, 1, c.trim).text(49, 9, -3, 'NO', c.paper, 2)
  })
  m.box(deck, 0, 3.88, 0, 14, 0.12, 14)
  return m.done()
}
const MASS = [6, 27, 48, 69, 90]
const massA = () => {
  const m = new Draft('city_mass_a'), { v } = m
  m.solids(() => c.clay)
  SIDES.forEach((s, k) => {
    const f = side(v, s)
    for (const [r, y] of [6, 38].entries()) {
      f.box(0, y - 6, -1, 112, 3, 2, c.creamFlat)
      MASS.forEach((u, n) => pane(f, u, y + 3, 14, 16, awake(n + r * 5, k + 40), c.trim, c.creamFlat))
      // Washing machines, plants, a cooler: something on every other sill.
      f.box(MASS[(k + r * 2) % 5]!, y + 2, -1, 14, 4, 2, c.greyPale).box(MASS[(k + r + 3) % 5]! + 1, y + 2, -1, 12, 3, 2, c.leaf)
    }
    f.box(23 + k * 21, 0, 0, 2, 64, 1, c.rust)
  })
  m.box(deck, 0, 7.88, 0, 14, 0.12, 14)
  return m.done()
}
const massB = () => {
  const m = new Draft('city_mass_b'), { v } = m
  m.solids(() => c.mint)
  SIDES.forEach((s, k) => {
    const f = side(v, s)
    for (const [r, y] of [0, 32].entries()) {
      // Office floors: one long window, a few desks still lit.
      f.box(4, y + 8, -1, 104, 16, 1, null).box(4, y + 8, -2, 104, 16, 1, c.glassB)
      for (let n = 0; n < 8; n++) { f.box(4 + n * 13, y + 8, -2, 13, 16, 1, awake(n + r * 8, k + 60, 0.34)); f.box(4 + n * 13, y + 8, -1, 1, 16, 1, c.trim) }
      f.box(107, y + 8, -1, 1, 16, 1, c.trim).box(0, y + 24, 0, 112, 1, 1, c.creamFlat).box(0, y + 7, 0, 112, 1, 1, c.trim)
    }
    if (k % 2) { f.box(82, 6, -1, 18, 54, 2, c.trim); down(f, 85, 58, 0, 'SOAP', c.red, 2) }
  })
  m.box(deck, 0, 7.88, 0, 14, 0.12, 14)
  return m.done()
}
const farMass = (wall: Mat, h: number, windows: Block[]): Block[] => [B(wall, 0, 0, 0, 14, h, 14, 'Y'), B(deckTone, 0, h - 0.02, 0, 14, 0.02, 14, 'xXyzZ'), ...windows]
const farA = (n5: number) => SIDES.flatMap((s, k) => [6, 38].flatMap((y, r) => MASS.flatMap((u, n) => {
  const g = awake(n + r * 5, k + 40)
  return n5 || g.glow ? [D(g, AT[s], 7, along(s, (u + 7) / 8, 7), (y + 3) / 8, 1.75, 2)] : []
})))
const farB = (all: number) => SIDES.flatMap((s, k) => [0, 32].flatMap((y, r) => [
  D(c.glassB, AT[s], 7, 0, (y + 8) / 8, 13, 2),
  ...Array.from({ length: 8 }, (_, n) => n).flatMap((n) => { const g = awake(n + r * 8, k + 60, 0.34); return g.glow && (all || n % 2) ? [D(g, AT[s], 7.04, along(s, (10.5 + n * 13) / 8, 7), (y + 8) / 8, 1.6, 2)] : [] }),
]))

// ---------- big floors ----------

const topped = (m: Draft, thick: number, size: number, a: Mat, b: Mat, under: Mat, band: Mat) => {
  const { v } = m, y = Math.round(4 / m.s) - 1, t = slabs(a, b, size) as (x: number, y: number, z: number) => Mat
  for (let z = 0; z < v.d; z++) for (let x = 0; x < v.w; x++) for (let j = 0; j <= thick; j++) if (v.has(x, y - j, z)) v.set(x, y - j, z, x < 1 || z < 1 || x >= v.w - 1 || z >= v.d - 1 ? band : j ? under : t(x, y, z))
}
const hall = () => {
  const m = new Draft('city_hall', 0.25), { v } = m
  m.solids((p) => (tread(p) ? c.woodPale : floorPart(p) ? c.creamFlat : p[3] === 0.8 ? c.creamFlat : c.coral))
  topped(m, 1, 8, c.roof, c.roofB, c.creamFlat, c.trim)
  for (const s of SIDES) {
    const f = side(v, s)
    // Lights on every wall, and a mint band under the slab.
    for (let u = 6; u < 122; u += 12) if (f.has(u, 3, -1) && f.has(u + 6, 3, -1)) f.box(u, 4, -1, 7, 7, 1, c.trim).box(u + 1, 5, -1, 5, 5, 1, awake(u, s.length, 0.6))
    for (let u = 0; u < 128; u++) if (f.has(u, 0, -1)) f.box(u, 0, -1, 1, 2, 1, c.trim)
    f.box(0, 13, -1, 128, 1, 1, c.mintFlat)
  }
  for (const x of [-10, 0, 10]) for (const z of [-6, 3, 11]) m.box(c.warm, x, 3.3, z, 3, 0.2, 0.5)
  return m.done()
}
const frame = () => {
  const m = new Draft('city_frame', 0.25), { v } = m
  m.solids((p) => (tread(p) ? c.greyPale : c.concrete))
  topped(m, 1, 10, c.grey, c.greyPale, c.grey, c.hazard)
  // Scaffold poles, safety net in coral, site lamps.
  for (const s of SIDES) { const f = side(v, s); f.box(26, 0, -1, 1, 14, 1, c.rust).box(53, 0, -1, 1, 14, 1, c.rust).box(4, 5, -1, 72, 1, 1, (x, y, z) => (v.has(x, y, z) ? undefined : c.rust)) }
  for (const [x, z] of [[-5, 4], [5, 4], [5, -3]] as const) m.box(c.amber, x, 3.3, z, 1, 0.2, 1)
  for (const x of [-9, -5]) m.box(c.hazard, x, 0, -8, 0.25, 1, 4)
  return m.done()
}
const park = () => {
  const m = new Draft('city_park', 0.25), { v } = m
  m.solids((p, i) => (tread(p) || p[1] === 3.6 ? c.concrete : i >= m.solid.length - 4 ? c.hazard : c.creamFlat))
  topped(m, 1, 128, c.grey, c.grey, c.greyPale, c.coralFlat)
  // Bays on the deck, arrows on the ramp, a coral band on each column.
  for (let x = -13; x <= 13; x += 3.4) m.box(c.paper, x, 3.75, -12, 0.25, 0.25, 5)
  m.box(c.paper, -2, 3.75, 4, 9, 0.25, 0.25).box(c.paper, 2, 3.75, 4, 0.25, 0.25, 1.5)
  for (const x of [-9, 9]) for (const z of [-10, 5]) m.box(c.coralFlat, x, 0, z, 0.8, 1.2, 0.8)
  for (const x of [-11, 0, 11]) for (const z of [-12, 0]) m.box(c.warm, x, 3.3, z, 4, 0.2, 0.5)
  side(v, 'back').text(20, 15, -1, 'PARK', c.red)
  return m.done()
}

const storey = (n: CityPropId, full: () => Part, wall: Mat, band: Mat, extra: Block[]) => ({ [n]: farStorey(n, full, wall, band, extra) })
const big = (p: Solid) => (tread(p) ? null : p[1] === 3.6 ? deckTone : c.coral)
/** Walls and columns under one whole slab: nobody can tell where the stairwell is from there. */
const plainFloor = (n: CityPropId, w: number, slab: Mat, wall: Mat, few = 99): Block[] => [B(slab, 0, 3.6, 0, w, 0.4, w), ...solidBlocks(n, (p) => (tread(p) || p[1] === 3.6 ? null : wall)).slice(0, few).map((b): Block => [b[0], b[1], b[2], b[3], b[4], b[5], b[6], (b[7] ?? '') + 'Y'])]
export const STOREYS: City = {
  MODELS: { city_shop: shop, city_flat_a: flatA, city_flat_b: flatB, city_flat_x: flatX, city_base: base, city_mass_a: massA, city_mass_b: massB, city_hall: hall, city_frame: frame, city_park: park },
  FAR: {
    ...storey('city_shop', shop, c.cream, c.trim, [D(c.red, 'Z', 7.02, 0, 3.25, 3.9, 0.6), D(c.warm, 'Z', 7, -5.5, 1.5, 1.75, 1.5), ...farBack(3), ...farRow('left', [8, 30], 4), ...farRow('right', [64, 86], 5)]),
    ...storey('city_flat_a', flatA, c.coral, c.creamFlat, [...farRow('right', [8, 32, 58, 84], 6), ...farBack(11), ...farRow('left', [10, 36], 2)]),
    ...storey('city_flat_b', flatB, c.mint, c.trim, [...farRow('left', [8, 32, 58, 84], 9), D(c.warm, 'Z', 7, 5.5, 1, 1.75, 1.9), ...farBack(21), ...farRow('right', [58, 84], 5)]),
    ...storey('city_flat_x', flatX, c.clay, c.grey, [...farRow('right', [36, 62, 88], 7), ...farBack(31)]),
    city_base: { lod1: far('city_base', base, farMass(c.slate, 4, SIDES.flatMap((s, k) => BASE.map((u, n) => D([c.coralFlat, c.greyPale, c.mintFlat, c.creamFlat][(n + k) % 4]!, AT[s], 7, along(s, (u + 16) / 8, 7), 0, 4, 3))))), lod2: far('city_base', base, farMass(c.slate, 4, SIDES.flatMap((s, k) => [D([c.coralFlat, c.greyPale, c.mintFlat, c.creamFlat][k]!, AT[s], 7, 0, 0, 13, 3)]))) },
    city_mass_a: { lod1: far('city_mass_a', massA, farMass(c.clay, 8, [...farA(1), ...SIDES.flatMap((s) => [0, 4].map((y) => D(c.creamFlat, AT[s], 7.02, 0, y, 14, 0.4)))])), lod2: far('city_mass_a', massA, farMass(c.clay, 8, farA(0))) },
    city_mass_b: { lod1: far('city_mass_b', massB, farMass(c.mint, 8, farB(1))), lod2: far('city_mass_b', massB, farMass(c.mint, 8, farB(0))) },
    city_hall: {
      lod1: far('city_hall', hall, [...solidBlocks('city_hall', (p) => (tread(p) ? c.woodPale : big(p))), ...[-10, 0, 10].map((x) => B(c.warm, x, 3.4, 3, 3, 0.2, 8, 'Y')), ...[-13, -9, -4, 0, 4, 9, 13].map((x) => D(c.warm, 'z', 16, x, 1.2, 1.6, 1.4))]),
      lod2: far('city_hall', hall, [...plainFloor('city_hall', 32, deckTone, c.coral, 7), B(c.warm, 0, 3.4, 4, 20, 0.2, 4, 'Y'), ...[-9, 0, 9].map((x) => D(c.warm, 'z', 16, x, 1.2, 2.4, 1.4))]),
    },
    city_frame: {
      lod1: far('city_frame', frame, [...solidBlocks('city_frame', (p) => (p[1] === 3.6 ? c.grey : c.concrete)), B(c.amber, 5, 3.4, 4, 1, 0.2, 1, 'Y'), B(c.amber, -5, 3.4, 4, 1, 0.2, 1, 'Y')]),
      lod2: far('city_frame', frame, plainFloor('city_frame', 20, c.grey, c.concrete)),
    },
    city_park: {
      lod1: far('city_park', park, [...solidBlocks('city_park', (p) => (p[1] === 3.6 || tread(p) ? c.grey : c.creamFlat)), ...[-11, 0, 11].map((x) => B(c.warm, x, 3.4, -6, 4, 0.2, 1, 'Y'))]),
      lod2: far('city_park', park, [...plainFloor('city_park', 32, c.grey, c.creamFlat, 8), ...solidBlocks('city_park', (p) => (p[1] === 4 ? c.coralFlat : null)).slice(0, 1)]),
    },
  },
}
