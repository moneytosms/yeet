// Loose things: the duck and everybody who works for it, food, traffic and rubbish.
import { blend, type Block } from '../../solids.ts'
import { hash, type Mat } from '../../voxel.ts'
import type { CityPropId } from '../../../src/shared/props/city.ts'
import type { Part } from '../../glb.ts'
import { B, c, D, Draft, far, side, solidBlocks, width, type City } from './kit.ts'

/** One duck, any size: body, tail, wings, head and bill, in the metres of its own box. */
function duckling(m: Draft, k: number, y0: number, z0: number) {
  m.ball(c.duck, 0, y0 + 1.9 * k, z0 - 0.5 * k, 3 * k, 1.95 * k, 3.4 * k).ball(c.duck, 0, y0 + 2.9 * k, z0 - 3.4 * k, 1.2 * k, 0.9 * k, 0.7 * k)
  for (const s of [-1, 1]) m.ball(c.duckShade, s * 2.55 * k, y0 + 2.2 * k, z0 - 0.7 * k, 0.5 * k, 1 * k, 1.9 * k)
  m.ball(c.duck, 0, y0 + 5.4 * k, z0 + 1.2 * k, 2 * k, 2.05 * k, 2 * k)
  m.ball(c.bill, 0, y0 + 5 * k, z0 + 3.2 * k, 1.1 * k, 0.4 * k, 0.8 * k)
  for (const s of [-1, 1]) m.ball(c.dark, s * 1.2 * k, y0 + 5.9 * k, z0 + 2.6 * k, 0.4 * k, 0.45 * k, 0.4 * k)
}
const duck = () => { const m = new Draft('city_duck', 0.25); duckling(m, 1, 0, 0); return m.done({ dark: 0.6, grad: [0.95, 1.05] }) }
const small = () => { const m = new Draft('city_duckling', 0.05); duckling(m, 0.12, 0, -0.02); return m.done({ dark: 0.6 }) }
/** The first duck. It has seen every match and approves of none. */
const idol = () => {
  const m = new Draft('city_idol', 0.1)
  m.box(c.slate, 0, 0, 0, 2.2, 0.3, 2.2).box(c.concrete, 0, 0.3, 0, 2, 0.5, 2).box(c.slate, 0, 0.8, 0, 2.1, 0.1, 2.1)
  duckling(m, 0.28, 0.85, 0)
  for (const s of [-1, 1]) m.box(c.woodPale, s * 0.95, 0.3, 1.05, 0.2, 0.4, 0.2).box(c.amber, s * 0.95, 0.7, 1.05, 0.1, 0.2, 0.1)
  m.box(c.red, 0, 2.95, 0.3, 0.7, 0.1, 0.7)
  side(m.v, 'front').text(6, 4, -2, 'DUCK', c.red)
  return m.done({ dark: 0.55 })
}
const pin = () => {
  const m = new Draft('city_pin', 0.1), cx = m.v.w / 2
  m.v.fill(0, 0, 0, 12, 28, 12, (x, y, z) => Math.hypot(x - cx, z - cx) < (y < 14 ? 3.4 + 2 * Math.sin((y / 14) * 2.6) : y < 20 ? 2.5 : 3.1 - Math.max(0, y - 25) * 0.7), (_x, y) => (y === 17 || y === 19 ? c.coralFlat : c.paper))
  m.v.cyl(1, cx, 5, cx, 5.6, 3, c.paper)
  return m.done({ dark: 0.6 })
}
const ball = () => {
  const m = new Draft('city_ball', 0.15)
  m.ball((x, y, z) => (hash(x >> 1, y >> 1, z >> 1, 9) > 0.86 ? c.mintFlat : c.trim), 0, 1.2, 0, 1.2, 1.2, 1.2)
  for (const [x, z] of [[-0.3, 0.2], [0.3, 0.2], [0, -0.35]] as const) m.box(null, x, 1.95, z, 0.3, 0.6, 0.3)
  return m.done({ dark: 0.5 })
}

const stall = (name: CityPropId, cloth: Mat, sign: string, wares: (m: Draft) => void) => () => {
  const m = new Draft(name, 0.1), { v } = m
  m.solids((p, i) => (i === 2 ? cloth : i ? c.mintFlat : c.wood))
  m.box((x) => (Math.floor(x / 5) & 1 ? c.creamFlat : cloth), 0, 2.6, 0, 4, 0.4, 3).box(null, 0, 2.6, 0, 3.8, 0.3, 2.8)
  m.box(c.woodPale, 0, 1, 1.1, 4, 0.1, 0.6)
  for (const s of [-1, 1]) m.box(c.trim, s * 1.9, 0, 1.4, 0.1, 2.6, 0.1)
  // Sign on the roof, a row of lanterns under its edge.
  m.box(c.trim, 0, 3, 1.3, 3.2, 0.4, 0.1)
  side(v, 'front').box(4, 30, -2, 32, 4, 1, c.trim)
  for (const x of [-1.6, -0.6, 0.6, 1.6]) m.box(c.warm, x, 2.3, 1.4, 0.3, 0.3, 0.2)
  side(v, 'front').text((40 - width(sign)) >> 1, 3, 0, sign, c.creamFlat)
  m.box(c.warm, 0, 2.5, -0.4, 2.6, 0.1, 0.2)
  side(v, 'back').box(4, 8, 0, 32, 11, 1, c.trim).text((40 - width('PSST')) >> 1, 11, 0, 'PSST', c.mintGlow)
  wares(m)
  return m.done()
}
const stallA = stall('city_stall_a', c.coralFlat, 'NOODLES', (m) => {
  for (const x of [-1.4, -0.7, 0.1]) m.box(c.paper, x, 1.1, 1.1, 0.4, 0.2, 0.4).box(c.amber, x, 1.3, 1.1, 0.3, 0.1, 0.3)
  m.box(c.steel, 1.2, 1.1, 1, 0.8, 0.5, 0.5)
  for (let i = 0; i < 6; i++) m.box([c.coralFlat, c.paper][i & 1]!, -1.5 + i * 0.6, 1.5, -1.05, 0.4, 0.4, 0.1)
  m.box(c.red, 0, 3.05, 1.4, 2.8, 0.2, 0.1)
})
const stallB = stall('city_stall_b', c.mintFlat, 'SOCKS', (m) => {
  // One sock each. The other one is on Sock Row.
  for (let i = 0; i < 8; i++) { const col = [c.coralFlat, c.paper, c.amber, c.leafB][i % 4]!; m.box(col, -1.6 + i * 0.45, 1.3, -1.05, 0.2, 0.6, 0.1).box(col, -1.5 + i * 0.45, 1.3, -1.05, 0.3, 0.2, 0.1) }
  for (let i = 0; i < 5; i++) m.box([c.coralFlat, c.leaf, c.bill][i % 3]!, -1.5 + i * 0.7, 1.1, 1.1, 0.5, 0.2, 0.4)
  m.box(c.amber, 0, 3.05, 1.4, 2.8, 0.2, 0.1)
})
const stallFar = (cloth: Mat, sign: Mat, n: number): Block[] => [B(c.wood, 0, 0, 1.1, 4, 1.1, 0.6), B(c.mintFlat, 0, 0, -1.3, 4, 2.6, 0.4, 'Y'), B(blend([cloth, c.creamFlat]), 0, 2.6, 0, 4, 0.4, 3), B(sign, 0, 3, 1.35, 3, 0.35, 0.1, n ? '' : 'xXz'), ...(n ? [B(c.warm, 0, 2.35, 1.4, 3.4, 0.25, 0.15)] : [])]

const bowl = () => {
  const m = new Draft('city_bowl', 0.2), { v } = m, cx = v.w / 2
  v.fill(0, 0, 0, 30, 7, 30, (x, y, z) => { const r = Math.hypot(x - cx, z - cx); return r < 11 + y * 0.6 && (y < 2 || r > 9 + y * 0.6) }, (_x, y) => (y === 4 ? c.paper : y === 6 ? c.coralFlat : c.mintFlat))
  // Soup, noodles, an egg, and chopsticks leaning on the rim.
  v.cyl(1, cx, 1, cx, 10.5, 1, c.woodPale)
  for (let i = 0; i < 5; i++) v.box(8 + i * 3, 2, 9 + ((i * 5) % 6), 2, 1, 8, c.creamFlat)
  v.cyl(1, 11, 2, 20, 2.6, 1, c.paper); v.cyl(1, 11, 3, 20, 1.3, 1, c.amber); v.cyl(1, 20, 2, 10, 2.6, 1, c.bill)
  for (const x of [20, 24]) for (let t = 0; t < 16; t++) v.box(x - (t >> 2), 2 + t, 25 - t, 1, 1, 2, c.coralFlat)
  return m.done()
}
const ac = () => {
  const m = new Draft('city_ac', 0.1), { v } = m
  m.solids(() => c.greyPale)
  const F = side(v, 'front'), T = 13
  for (const u of [2, 13]) { F.box(u, 2, 0, 9, 9, 1, c.dark); for (let y = 3; y < 11; y += 2) F.box(u, y, 0, 9, 1, 1, c.steel) }
  v.cyl(1, 6, T, 7, 4.5, 1, c.dark); v.cyl(1, 17, T, 7, 4.5, 1, c.dark)
  v.box(0, 0, 0, 24, 1, 14, c.trim); side(v, 'back').box(9, 3, 0, 6, 5, 1, c.trim)
  return m.done()
}
const skylight = () => {
  const m = new Draft('city_skylight')
  m.solids(() => c.trim)
  m.box((x, _y, z) => (x % 8 === 0 || z === 10 ? c.trim : c.warm), 0, 0.88, 0, 3.6, 0.13, 2.2)
  for (const s of ['front', 'back'] as const) side(m.v, s).box(1, 0, -1, 30, 3, 1, c.cream)
  return m.done()
}
const taxi = () => {
  const m = new Draft('city_taxi', 0.1), { v } = m
  m.box(c.mintFlat, 0, 0.3, 0, 2, 0.6, 4.4).box(c.trim, 0, 0.2, 0, 1.9, 0.2, 4.2)
  // Cab with glass all round, chequers along the doors, four wheels.
  m.box(c.mintFlat, 0, 0.9, -0.3, 1.8, 0.6, 2.2).box(c.creamFlat, 0, 1.4, -0.3, 1.7, 0.1, 2)
  for (const s of ['front', 'back'] as const) { const d = s === 'front' ? -14 : -8; side(v, s).box(3, 10, d, 14, 4, 1, c.glassB) }
  for (const s of ['left', 'right'] as const) {
    const f = side(v, s), a = s === 'left' ? 9 : 15
    f.box(a, 10, -2, 9, 4, 1, c.glassB).box(a + 10, 10, -2, 9, 4, 1, c.glassB)
    for (let u = 6; u < 38; u++) f.box(u, 6, -1, 1, 2, 1, (_x, y) => ((u + y) & 1 ? c.paper : c.trim))
    for (const u of [5, 32]) { f.box(u - 1, 0, -2, 8, 5, 2, null).box(u, 0, -2, 6, 6, 2, c.dark).box(u + 2, 2, 0, 2, 2, 1, c.greyPale) }
  }
  const F = side(v, 'front'), R = side(v, 'back')
  for (const u of [1, 15]) { F.box(u, 5, 0, 4, 2, 1, c.warm); R.box(u, 5, 0, 4, 2, 1, c.red) }
  F.box(6, 4, 0, 8, 2, 1, c.trim).box(1, 2, 0, 18, 1, 1, c.greyPale); R.box(1, 2, 0, 18, 1, 1, c.greyPale)
  m.box(c.amber, 0, 1.5, -0.3, 0.8, 0.2, 0.4)
  return m.done()
}
const taxiFar = (n: number): Block[] => [B(c.mintFlat, 0, n ? 0.25 : 0, 0, 2, n ? 0.65 : 0.9, 4.4), B(n ? c.glassB : blend([c.glassB, c.mintFlat]), 0, 0.9, -0.3, 1.7, 0.55, 2.1, 'y'), B(c.creamFlat, 0, 1.4, -0.3, 1.7, 0.1, 2, 'y'), B(c.amber, 0, 1.5, -0.3, 0.8, 0.2, 0.4, 'y'), ...(n ? [B(c.dark, 0, 0, -1.3, 1.9, 0.6, 0.6, 'Y'), B(c.dark, 0, 0, 1.4, 1.9, 0.6, 0.6, 'Y'), D(c.warm, 'Z', 2.2, -0.75, 0.5, 0.4, 0.2), D(c.warm, 'Z', 2.2, 0.75, 0.5, 0.4, 0.2), D(c.red, 'z', 2.2, 0, 0.5, 1.8, 0.2)] : [])]
const bus = () => {
  const m = new Draft('city_bus'), { v } = m
  m.box(c.coralFlat, 0, 0.25, 0, 2.75, 2.7, 10).box(c.creamFlat, 0, 2.9, 0, 2.5, 0.25, 9.6).box(c.greyPale, 0, 3.1, -2, 1.2, 0.12, 2).box(c.trim, 0, 0.12, 0, 2.6, 0.13, 9.8)
  for (const s of ['left', 'right'] as const) {
    const f = side(v, s)
    f.box(0, 9, 0, 80, 1, 1, c.creamFlat)
    for (let n = 0; n < 6; n++) f.box(3 + n * 13, 12, 0, 11, 9, 1, n % 3 === 1 ? c.glassB : c.warm)
    for (const u of [10, 58]) f.box(u - 1, 0, 0, 10, 8, 1, null).box(u - 1, 0, -2, 10, 7, 2, c.trim).box(u, 0, -1, 8, 7, 1, c.dark).box(u + 3, 3, 0, 2, 2, 1, c.greyPale)
  }
  const F = side(v, 'front'), R = side(v, 'back')
  F.box(2, 10, -1, 18, 9, 1, c.glassB).box(2, 20, -1, 18, 3, 1, c.amber).box(1, 5, -1, 4, 2, 1, c.warm).box(17, 5, -1, 4, 2, 1, c.warm)
  R.box(3, 12, -1, 16, 8, 1, c.glassB).box(1, 5, -1, 4, 2, 1, c.red).box(17, 5, -1, 4, 2, 1, c.red)
  return m.done()
}
const busFar = (n: number): Block[] => [B(c.coralFlat, 0, 0, 0, 2.7, 2.95, 10), B(c.creamFlat, 0, 2.95, 0, 2.5, 0.2, 9.6, 'y'), D(c.warm, 'x', 1.36, 0, 1.5, 9, 1.1), D(c.warm, 'X', 1.36, 0, 1.5, 9, 1.1), D(c.glassB, 'Z', 5, 0, 1.2, 2.2, 1.2), ...(n ? [D(c.amber, 'Z', 5, 0, 2.5, 2.2, 0.35), D(c.red, 'z', 5, 0, 0.6, 2.4, 0.25), ...(['x', 'X'] as const).flatMap((s) => [-3, 3].map((z) => D(c.dark, s, 1.36, z, 0, 1, 0.8)))] : [])]
const vending = () => {
  const m = new Draft('city_vending', 0.1), { v } = m, F = side(v, 'front')
  m.solids(() => c.coralFlat)
  F.box(1, 6, -1, 9, 13, 1, null).box(1, 6, -2, 9, 13, 1, c.warm)
  for (const y of [6, 10, 14]) { F.box(1, y, -1, 9, 1, 1, c.trim); for (let u = 2; u < 10; u += 2) F.box(u, y + 1, -1, 1, 2, 1, [c.mintFlat, c.coralFlat, c.leaf][(u + y) % 3]!) }
  F.box(11, 6, 0, 2, 10, 1, c.creamFlat).box(11, 12, 0, 2, 2, 1, c.red).box(2, 2, -1, 8, 3, 1, c.dark)
  side(v, 'left').box(1, 2, 0, 8, 17, 1, c.creamFlat); side(v, 'right').box(1, 2, 0, 8, 17, 1, c.creamFlat)
  return m.done()
}
const vendingFar = [B(c.coralFlat, 0, 0, 0, 1.4, 2.1, 1), D(c.warm, 'Z', 0.51, -0.15, 0.6, 0.9, 1.3)]
const dumpster = () => {
  const m = new Draft('city_dumpster', 0.1), { v } = m
  m.box(c.leaf, 0, 0.1, 0, 2.5, 1, 1.4).box(c.trim, 0, 1.1, 0, 2.6, 0.1, 1.5).box(c.steel, -0.65, 1.2, 0, 1.2, 0.1, 1.4).box(c.paper, 0.7, 1.1, 0.1, 0.8, 0.3, 0.8).box(c.coralFlat, 0.3, 1.1, -0.3, 0.4, 0.2, 0.4).box(c.dark, 0, 0, 0, 2.2, 0.1, 1.1)
  for (const s of ['front', 'back'] as const) { for (const u of [3, 12, 21]) side(v, s).box(u, 1, 0, 1, 10, 1, c.trim); side(v, s).text(7, 4, -1, 'NO', c.paper) }
  return m.done()
}
const planter = () => {
  const m = new Draft('city_planter', 0.125), { v } = m
  m.solids(() => c.concrete)
  m.box(c.creamFlat, 0, 0.88, 0, 4, 0.13, 1.4).box(c.wood, 0, 0.88, 0, 3.6, 0.13, 1)
  for (const [x, r, k] of [[5, 3, 0], [12, 4, 1], [19, 3.4, 2], [26, 4, 3]] as const) v.ellipsoid(x + 0.5, 10, 5.5, r, k & 1 ? 5.5 : 4, 3.4, k & 1 ? c.leafB : c.leaf)
  for (const [x, z] of [[6, 7], [13, 8], [20, 3], [25, 7], [28, 5]] as const) v.box(x, 13 + (x % 2), z, 1, 1, 1, c.coralFlat)
  return m.done({ tol: 0.3 })
}
const poster = () => {
  const m = new Draft('city_poster', 0.1), f = side(m.v, 'front')
  m.box(c.creamFlat, 0, 0, -0.05, 3.6, 3.5, 0.1).box(c.coralFlat, 0, 0.2, 0, 3.2, 3.1, 0.1)
  f.text((36 - width('LOST')) >> 1, 27, 0, 'LOST', c.paper)
  // Has anyone seen this duck?
  f.box(10, 11, 0, 14, 7, 1, c.duck).box(18, 17, 0, 8, 7, 1, c.duck).box(26, 19, 0, 3, 2, 1, c.bill).box(23, 20, 0, 1, 2, 1, c.dark)
  f.text((36 - width('1 DUCK')) >> 1, 4, 0, '1 DUCK', c.paper)
  return m.done({ ground: false })
}

/** Eight blocks that still say duck. */
const duckFar = (k: number, y: number, z: number): Block[] => ([
  [c.duck, 0, 0.4, -0.5, 5, 3.1, 6.2], [c.duck, 0, 3.4, 1.2, 3.4, 4, 3.4], [c.bill, 0, 4.7, 3.3, 1.9, 0.7, 1.4], [c.duck, 0, 2.6, -3.4, 1.8, 1.2, 1.2], [c.duckShade, 0, 1.4, -0.7, 6, 1.7, 3.2], [c.dark, 0, 5.6, 2.8, 2.6, 0.8, 0.3],
] as [Mat, ...number[]][]).map(([m, x, a, b, w, h, d]) => B(m, x! * k, y + (a! < 1 ? 0 : a! * k), z + b! * k, w! * k, h! * k + (a! < 1 ? a! * k : 0), d! * k))
const bowlFar = (n: number): Block[] => [B(c.mintFlat, 0, 0, 0, 4.4, 0.4, 4.4), ...[-1, 1].flatMap((s) => [B(c.mintFlat, s * 2.6, 0, 0, 0.8, 1.35, 4.4), B(c.mintFlat, 0, 0, s * 2.6, 4.4, 1.35, 0.8)]), B(c.coralFlat, 1.2, 1, 1, 0.8, 2.5, 0.3), ...(n ? [B(c.coralFlat, -1.6, 0.4, 1, 0.8, 0.1, 0.8)] : [])]

const simple = (n: CityPropId, full: () => Part, one: Block[], two: Block[] = one) => ({ [n]: { lod1: far(n, full, one), lod2: far(n, full, two) } })
export const THINGS: City = {
  MODELS: {
    city_duck: duck, city_duckling: small, city_idol: idol, city_pin: pin, city_ball: ball, city_stall_a: stallA, city_stall_b: stallB, city_bowl: bowl, city_ac: ac, city_skylight: skylight,
    city_taxi: taxi, city_bus: bus, city_vending: vending, city_dumpster: dumpster, city_planter: planter, city_poster: poster,
  },
  FAR: {
    ...simple('city_stall_a', stallA, stallFar(c.coralFlat, c.red, 1), stallFar(c.coralFlat, c.red, 0)), ...simple('city_stall_b', stallB, stallFar(c.mintFlat, c.amber, 1), stallFar(c.mintFlat, c.amber, 0)),
    ...simple('city_bowl', bowl, bowlFar(1), bowlFar(0)), ...simple('city_pin', pin, [B(c.paper, 0, 0, 0, 0.8, 0.5, 0.8), B(c.paper, 0, 0.5, 0, 1.1, 0.7, 0.8), B(c.paper, 0, 0.5, 0, 0.8, 0.7, 1.1), B(c.paper, 0, 1.2, 0, 0.7, 0.4, 0.7, 'y'), B(c.coralFlat, 0, 1.6, 0, 0.5, 0.4, 0.5, 'yY'), B(c.paper, 0, 2, 0, 0.6, 0.8, 0.6)], [B(c.paper, 0, 0, 0, 1, 1.3, 1), B(c.coralFlat, 0, 1.3, 0, 0.5, 0.7, 0.5, 'yY'), B(c.paper, 0, 2, 0, 0.6, 0.8, 0.6)]),
    city_duck: { lod2: far('city_duck', duck, duckFar(1, 0, 0)) }, city_duckling: { lod2: far('city_duckling', small, duckFar(0.12, 0, -0.02).slice(0, 5)) },
    ...simple('city_taxi', taxi, taxiFar(1), taxiFar(0)), ...simple('city_bus', bus, busFar(1), busFar(0)), ...simple('city_vending', vending, vendingFar),
    ...simple('city_skylight', skylight, [B(c.trim, 0, 0, 0, 4, 0.98, 2.6), B(c.warm, 0, 0.96, 0, 3.4, 0.04, 2, 'xXyzZ')]),
    ...simple('city_ac', ac, solidBlocks('city_ac', () => c.greyPale)), ...simple('city_dumpster', dumpster, [B(c.leaf, 0, 0, 0, 2.6, 1.15, 1.5), B(c.steel, 0, 1.15, 0, 2.4, 0.2, 1.3, 'y')]),
    ...simple('city_poster', poster, [B(c.creamFlat, 0, 0, 0, 3.6, 3.5, 0.2), D(c.coralFlat, 'Z', 0.1, 0, 0.2, 3.2, 3.1), D(c.duck, 'Z', 0.12, 0, 1, 1.4, 1.2)]),
    ...simple('city_planter', planter, [B(c.concrete, 0, 0, 0, 4, 1, 1.4), ...[[-1.4, 0.7], [-0.4, 1], [0.5, 0.7], [1.4, 1]].map(([x, h]) => B(h! < 1 ? c.leaf : c.leafB, x!, 1, 0, 0.8, h!, 0.8, 'y'))], [B(c.concrete, 0, 0, 0, 4, 1, 1.4), B(c.leaf, 0, 1, 0, 3.4, 0.9, 0.7, 'y')]),
  },
}
