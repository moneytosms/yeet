// What hangs between and stands on the roofs: stairs, bridges, billboards, signs and the crane.
import { blend, type Block } from '../../solids.ts'
import type { Face, Mat } from '../../voxel.ts'
import type { Part } from '../../glb.ts'
import type { CityPropId } from '../../../src/shared/props/city.ts'
import { B, c, D, Draft, down, far, side, solidBlocks, width, type City } from './kit.ts'

const AIR = { ground: false }

const escape = () => {
  const m = new Draft('city_escape')
  m.solids((p) => (p[1] === 3.6 ? c.steel : c.greyPale))
  // Open steps: only the tread and its nosing stay, on two stringers.
  for (let n = 0; n < 7; n++) {
    const z = 4 - 0.9 * (n + 0.5)
    m.box(null, 0, n * 0.5, z, 1.5, 0.3, 0.9).box(c.hazard, 0, n * 0.5 + 0.38, z + 0.4, 2, 0.12, 0.12)
    for (const s of [-1, 1]) m.box(c.trim, s * 0.94, n * 0.5, z, 0.12, 0.5, 0.9)
  }
  // Rails.
  for (const s of [-1, 1]) {
    for (let n = 0; n < 8; n++) { const z = Math.max(-3.9, 4 - 0.9 * (n + 0.5)); m.box(c.trim, s * 0.94, n * 0.5 + 0.5, z, 0.12, 0.9, 0.12).box(c.coralFlat, s * 0.94, Math.min(4.8, n * 0.5 + 1.3), z, 0.12, 0.13, 1) }
    m.box(c.trim, s * 0.94, 0, -3.85, 0.12, 5, 0.12)
  }
  return m.done()
}
const rail = (s: number, y: number, z: number): Block => [s * 0.94 - 0.06, y, z, 0.12, 0.6, 1.8, c.trim, 'yY']
const escapeFar = (steps: number): Block[] => [
  ...Array.from({ length: steps }, (_, n) => { const run = 6.3 / steps, up = 3.5 / steps; return B(c.greyPale, 0, (n + 1) * up - 0.25, 4 - run * (n + 0.5), 2, 0.25, run) }),
  B(c.steel, 0, 3.6, -3.15, 2, 0.4, 1.7),
  ...(steps > 6 ? [-1, 1].flatMap((s) => [...[1, 3, 5].map((n) => rail(s, n * 0.5 + 1.5, 4 - 0.9 * (n + 0.5))), B(c.coralFlat, s * 0.94, 4.85, -3.1, 0.12, 0.13, 1.8)]) : [B(c.trim, 0.94, 0, -3.85, 0.12, 5, 0.12)]),
]

const skybridge = () => {
  const m = new Draft('city_skybridge')
  m.solids((p) => (p[1] ? c.mintFlat : c.greyPale))
  for (let z = -5.5; z < 6; z += 1) m.box(c.steel, 0, 0.38, z, 2.4, 0.12, 0.12)
  // Glass sides with a rail, and a string of little lights.
  for (const s of [-1, 1]) {
    for (let z = -5; z <= 5; z += 2) m.box(null, s * 1.4, 0.7, z, 0.4, 0.6, 1.7)
    for (let z = -5; z <= 5; z += 2) m.box(c.warm, s * 1.49, 0.2, z, 0.12, 0.13, 0.4)
  }
  return m.done(AIR)
}
const plank = () => { const m = new Draft('city_plank'); m.solids(() => c.woodPale); for (const x of [-1.4, 0.1, 1.5]) m.box(c.wood, x, 0, 0, 0.13, 0.3, 1.6); for (const x of [-2, 2]) m.box(c.hazard, x, 0.12, 0, 0.25, 0.2, 1.6); return m.done(AIR) }
const deck = () => {
  const m = new Draft('city_deck', 0.25)
  m.solids(() => c.concrete)
  m.box((x, _y, z) => (((x >> 3) + (z >> 3)) & 1 ? c.roof : c.roofB), 0, 0.25, 0, 13, 0.25, 14)
  for (const z of [-4, 0, 4]) m.box(c.warm, 0, 0, z, 3, 0.2, 0.5)
  return m.done(AIR)
}

const board = (name: CityPropId, paper: Mat, art: (m: Draft, front: Face) => void) => () => {
  const m = new Draft(name), { v } = m
  m.solids((p) => (p[3] === 14 && p[4] === 5.6 ? c.trim : c.steel))
  // The poster, one voxel proud of its frame, seen by the face helper at depth -8.
  m.box(paper, 0, 2.05, -0.2, 13.5, 4.7, 0.12)
  for (let x = -6; x <= 6; x += 3) m.box(c.amber, x, 1.8, 0.95, 0.5, 0.13, 0.25)
  for (let x = -6.8; x <= 6.9; x += 1.7) m.box(c.trim, x, 1.8, 1.13, 0.12, 0.5, 0.12)
  m.box(c.trim, 0, 2.2, 1.13, 14, 0.12, 0.12)
  const back = side(v, 'back')
  for (let u = 4; u < 112; u += 13) back.box(u, 11, -2, 2, 45, 1, c.steel)
  back.text((112 - width('BACK', 2)) >> 1, 28, -2, 'BACK', c.greyPale, 2)
  art(m, side(v, 'front'))
  return m.done({ ...AIR, tol: 0.3 })
}
const Z = -11, line = (f: Face, u: number, y: number, s: string, ink: Mat, scale: number) => f.text(u, y, Z, s, ink, scale)
const boardA = board('city_board_a', c.creamFlat, (m, f) => {
  // A bowl of noodles, one of them on its way out.
  line(f, 44, 33, 'SLURP', c.red, 3); line(f, 45, 22, 'TWICE A DAY', c.trim, 1)
  m.v.fill(6, 17, 8, 40, 34, 9, (x, y) => y < 32 && Math.hypot((x - 23) / 16, (y - 32) / 14) < 1, (_x, y) => (y > 28 && y < 31 ? c.paper : c.coralFlat))
  for (let i = 0; i < 5; i++) f.box(12 + i * 4, 32, Z, 2, 3 + ((i * 3) % 5), 1, c.amber)
  for (let j = 0; j < 12; j++) f.box(32 + (j >> 1), 32 + j, Z, 2, 1, 1, c.wood).box(28 + (j >> 1), 32 + j, Z, 2, 1, 1, c.wood)
})
const boardB = board('city_board_b', c.mintFlat, (_m, f) => {
  line(f, 8, 36, 'DUCK SOAP', c.paper, 2); line(f, 8, 22, 'SMELLS LIKE DUCK', c.trim, 1)
  f.box(80, 20, Z, 22, 13, 1, c.duck).box(78, 26, Z, 4, 6, 1, c.duck).box(90, 32, Z, 13, 13, 1, c.duck).box(103, 36, Z, 5, 4, 1, c.bill).box(98, 39, Z, 2, 3, 1, c.dark).box(84, 25, Z, 11, 5, 1, c.duckShade)
  for (const [u, y] of [[76, 46], [84, 49], [106, 47], [74, 38]] as const) f.box(u, y, Z, 3, 3, 1, c.paper)
})
const boardC = board('city_board_c', c.coralFlat, (_m, f) => {
  // Nobody is running for mayor. Nobody keeps his promises.
  line(f, 40, 37, 'VOTE', c.paper, 2); line(f, 40, 22, 'NOBODY', c.warm, 2)
  f.box(10, 19, Z, 22, 5, 1, c.trim).box(13, 24, Z, 16, 3, 1, c.paper).box(12, 27, Z, 18, 17, 1, c.coralFlat).box(9, 44, Z, 24, 2, 1, c.trim).box(13, 46, Z, 16, 7, 1, c.trim).box(13, 33, Z, 6, 4, 1, c.trim).box(22, 33, Z, 6, 4, 1, c.trim).box(19, 35, Z, 3, 1, 1, c.trim)
})
const boardFar = (paper: Mat, art: Block[]) => (n: number): Block[] => [B(paper, 0, 1.4, -0.6, 14, 5.6, 0.8), B(c.steel, 0, 1.4, 0.5, 14, 0.4, 1.4, 'z'), B(c.steel, -5, 0, -0.6, 0.6, 1.4, 0.8, 'Y'), B(c.steel, 5, 0, -0.6, 0.6, 1.4, 0.8, 'Y'), ...art.slice(0, n)]
const P = (m: Mat, u: number, y: number, w: number, h: number) => D(m, 'Z', -0.18, u, y, w, h)
const farBoardA = boardFar(c.creamFlat, [P(c.red, 1.9, 4.1, 7, 1.8), P(c.coralFlat, -4.1, 2.2, 3.6, 1.8), P(c.amber, -4.1, 4, 2.6, 0.5), P(c.trim, 1.6, 2.7, 5, 0.6)])
const farBoardB = boardFar(c.mintFlat, [P(c.duck, 4.4, 2.5, 2.8, 1.7), P(c.duck, 5, 4, 1.7, 1.6), P(c.paper, -1.6, 4.5, 8.6, 1.2), P(c.bill, 6.2, 4.5, 0.6, 0.5), P(c.trim, -2, 2.7, 7.6, 0.6)])
const farBoardC = boardFar(c.coralFlat, [P(c.warm, 0.9, 2.8, 5.7, 1.2), P(c.paper, -0.1, 4.6, 3.7, 1.2), P(c.trim, -4.4, 5.5, 2.5, 1), P(c.trim, -4.4, 2.4, 2.7, 0.6)])

const pool = () => {
  const m = new Draft('city_pool')
  m.solids((p) => (p[4] === 0.25 ? c.water : c.paper))
  m.box((x, _y, z) => ((x >> 4) + (z >> 4)) % 3 === 0 ? c.waterPale : c.water, 0, 0.12, 0, 12.4, 0.13, 12.4)
  for (let i = -6; i <= 6; i += 2) for (const s of [-1, 1]) m.box(c.mintFlat, i, 0.38, s * 6.6, 1, 0.12, 0.8).box(c.mintFlat, s * 6.6, 0.38, i, 0.8, 0.12, 1)
  return m.done()
}
const lane = () => {
  const m = new Draft('city_lane')
  m.solids(() => c.wood)
  m.box((x) => ((x >> 2) & 1 ? c.woodPale : c.skin), 0, 0.12, 0, 3.8, 0.18, 20)
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) m.box(c.coralFlat, s * (0.4 + i * 0.4), 0.18, 3 + i * 0.5, 0.25, 0.12, 0.6)
  for (const s of [-1, 1]) m.box(c.trim, s * 2.2, 0.18, 0, 0.5, 0.12, 20)
  m.box(c.trim, 0, 0.18, 7.5, 3.8, 0.12, 0.13)
  return m.done()
}
const canopy = () => {
  const m = new Draft('city_canopy')
  m.solids(() => c.coralFlat)
  m.box((x) => ((x >> 3) & 1 ? c.creamFlat : c.coralFlat), 0, 3.5, 0, 8, 0.4, 6).box(null, 0, 3.5, 0, 7.6, 0.2, 5.6)
  // Scalloped hem, poles, and bulbs under the cloth.
  for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) { m.box(i & 1 ? c.creamFlat : c.coralFlat, i - 3.5, 3.25, s * 2.94, 1, 0.25, 0.12) } for (const z of [-1, 1]) m.box(c.trim, s * 3.8, 0, z * 2.8, 0.13, 3.5, 0.13) }
  m.box(c.trim, 0, 3.62, 0, 7.6, 0.12, 0.13)
  for (const x of [-3, -1, 1, 3]) m.box(c.warm, x, 3.2, 0, 0.3, 0.3, 0.3)
  m.box(c.creamFlat, 0, 3.88, 0, 7, 0.12, 0.13)
  return m.done(AIR)
}
const canopyFar = (n: number): Block[] => [...Array.from({ length: n }, (_, i) => B(i & 1 ? c.creamFlat : c.coralFlat, -4 + (8 / n) * (i + 0.5), 3.4, 0, 8 / n, 0.5, 6, i ? (i < n - 1 ? 'xX' : 'x') : 'X')), ...(n > 4 ? [-1, 1].flatMap((s) => [-1, 1].map((z) => B(c.trim, s * 3.8, 0, z * 2.8, 0.13, 3.4, 0.13, 'Y'))) : [-1, 1].map((s) => B(c.trim, s * 3.8, 0, s * 2.8, 0.13, 3.4, 0.13, 'YxX'))), ...(n > 4 ? [B(c.warm, 0, 3.2, 0, 6.3, 0.15, 0.3, 'YxX')] : [])]

const neon = (name: CityPropId, word: string, ink: Mat, tube: Mat) => () => {
  const m = new Draft(name, 0.12), { v } = m
  m.solids(() => c.dark)
  for (const s of ['left', 'right'] as const) {
    const f = side(v, s)
    down(f, 8, 53, 0, word, ink, 2)
    f.box(1, 1, 0, 1, 55, 1, tube).box(f.w - 2, 1, 0, 1, 55, 1, tube).box(1, 1, 0, f.w - 2, 1, 1, tube).box(1, 55, 0, f.w - 2, 1, 1, tube)
  }
  return m.done(AIR)
}
const neonFar = (ink: Mat, tube: Mat, letters: number): Block[] => [B(c.dark, 0, 0, 0, 0.6, 7, 2.6), ...(['x', 'X'] as const).flatMap((s) => [...Array.from({ length: letters }, (_, i) => D(ink, s, 0.31, 0, (letters > 2 ? 5.5 : 4) - i * 1.5 * (4 / letters), 0.6, letters > 2 ? 1.1 : 2.4)), D(tube, s, 0.31, 1.1, 0.1, 0.13, 6.7), D(tube, s, 0.31, -1.1, 0.1, 0.13, 6.7)])]

const lamp = () => {
  const m = new Draft('city_lamp', 0.1)
  m.box(c.trim, -0.9, 0, 0, 0.3, 6.2, 0.3).box(c.steel, -0.9, 0, 0, 0.5, 0.6, 0.5).box(c.mintFlat, -0.9, 3, 0, 0.4, 0.2, 0.4)
  m.box(c.trim, 0, 6.2, 0, 2.1, 0.2, 0.2).box(c.trim, 0.7, 6.1, 0, 1, 0.2, 0.5).box(c.warm, 0.7, 5.9, 0, 0.9, 0.2, 0.4)
  return m.done()
}
const tank = () => {
  const m = new Draft('city_tank')
  m.box(c.brick, 0, 0, 0, 2.2, 0.25, 2.2)
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(c.trim, x, 0, z, 0.25, 1.8, 0.25)
  m.box(c.trim, 0, 0.9, 0, 2.2, 0.13, 0.13).box(c.trim, 0, 0.9, 0, 0.13, 0.13, 2.2).box(c.wood, 0, 1.7, 0, 3, 0.2, 3)
  m.v.cyl(1, m.v.w / 2, 15, m.v.d / 2, 13, 25, (x) => (x % 5 ? c.wood : c.brick))
  for (const y of [18, 28, 37]) m.v.cyl(1, m.v.w / 2, y, m.v.d / 2, 13.4, 1, c.trim)
  for (let i = 0; i < 7; i++) m.v.cyl(1, m.v.w / 2, 40 + i, m.v.d / 2, 13.5 - i * 2, 1, c.mintFlat)
  m.v.cyl(1, m.v.w / 2, 47, m.v.d / 2, 1.5, 1, c.trim)
  return m.done()
}
const edges = (name: CityPropId) => () => {
  const m = new Draft(name)
  m.solids((p) => (p[4] === 1.4 ? c.greyPale : c.cream))
  for (const p of m.solid) {
    if (p[4] === 1.4) { m.box(c.trim, p[0], 1.1, p[2], p[3], 0.13, p[5]).box(c.dark, p[0], 0.4, p[2], p[3] + 0.1, 0.5, p[5] * 0.6); m.box(c.steel, p[0], 1.38, p[2], p[3] * 0.6, 0.12, p[5] * 0.6) }
    else m.box(c.coralFlat, p[0], 0.88, p[2], p[3], 0.13, p[5])
  }
  return m.done()
}
const cloth: [number, number, number, Mat, number][] = [[-3, 0.9, 1.3, c.coralFlat, -0.25], [-1.6, 1.2, 0.9, c.paper, -0.25], [-0.2, 0.7, 1.5, c.mintFlat, -0.25], [1.4, 1.5, 1.1, c.creamFlat, -0.25], [3, 0.8, 1.4, c.amber, -0.25], [-2.3, 1, 1.4, c.mintFlat, 0.25], [0.8, 0.6, 0.7, c.coralFlat, 0.25], [2.3, 0.9, 1.2, c.paper, 0.25]]
const laundry = () => {
  const m = new Draft('city_laundry')
  for (const s of [-1, 1]) m.box(c.trim, s * 3.9, 0, 0, 0.2, 2.8, 0.2).box(c.trim, s * 3.8, 2.6, 0, 0.13, 0.13, 0.6)
  for (const z of [-0.25, 0.25]) m.box(c.paper, 0, 2.62, z, 7.8, 0.12, 0.12)
  for (const [x, w, h, col, z] of cloth) m.box(col, x, 2.62 - h, z, w, h, 0.12)
  // Heart pants, third from the left.
  m.box(c.paper, -0.2, 1.1, -0.25, 0.25, 0.4, 0.12)
  return m.done()
}
const laundryFar = (n: number): Block[] => [...[-1, 1].map((s) => B(c.trim, s * 3.9, 0, 0, 0.2, 2.8, 0.6, 'Yy')), ...cloth.slice(0, n).map(([x, w, h, col, z]) => B(col, x, 2.62 - h, z, w, h, 0.05, 'xXyY'))]
const mast = () => {
  const m = new Draft('city_mast', 0.2), { v } = m, h = v.h
  for (const x of [0, v.w - 1]) for (const z of [0, v.d - 1]) v.box(x, 0, z, 1, h, 1, c.amberPaint)
  for (let y = 0; y < h; y += 9) for (const s of ['front', 'right', 'back', 'left'] as const) {
    const f = side(v, s)
    f.box(0, y, -1, f.w, 1, 1, c.amberPaint)
    for (let i = 1; i < 9; i++) f.box(y % 18 ? i : 9 - i, y + i, -1, 1, 1, 1, c.amberPaint)
  }
  // A cab door that opens on nothing, and rungs.
  for (let y = 2; y < h; y += 3) v.box(4, y, v.d - 1, 2, 1, 1, c.trim)
  return m.done(AIR)
}
const jib = () => {
  const m = new Draft('city_jib', 0.25), { v } = m
  m.solids((_p, i) => (i === 1 ? c.concrete : c.amberPaint))
  // Lattice sides below a solid walkway.
  for (let x = 0; x < v.w; x += 5) { m.v.box(x + 1, 1, 0, 3, 2, v.d, (_x, _y, z) => (z >= 1 && z < v.d - 1 ? null : undefined)) }
  m.box((x) => ((x >> 3) & 1 ? c.grey : c.greyPale), 0, 0.75, 0, 58, 0.25, 1.4)
  // Cab with a light on, tower head, and red lamps at both ends.
  m.box(null, -15, 1, 0, 2, 5, 1.8).box(c.amberPaint, -15, 1, 0, 0.5, 6, 0.5).box(c.trim, -15, 1, 0, 2, 2.4, 1.8).box(c.warm, -14.2, 1.8, 0, 0.5, 1.2, 1.9).box(c.warm, -15, 1.8, 0, 1.2, 1.2, 2)
  m.box(c.coralFlat, -15, 3.4, 0, 2.2, 0.25, 2).box(c.red, -15, 6.75, 0, 0.5, 0.25, 0.5).box(c.red, 28.8, 1, 0, 0.3, 0.3, 0.3).box(c.red, -28.8, 1, 0, 0.3, 0.3, 0.3)
  for (const [to, n] of [[20, 70], [-26, 26]] as const) for (let i = 0; i <= n; i++) m.box(c.trim, -15 + (to + 15) * (i / n), 6.5 - (i / n) * (to > 0 ? 5.5 : 4), 0, 0.5, 0.25, 0.25)
  return m.done(AIR)
}

const solidsFar = (n: CityPropId, full: () => Part, paint: Parameters<typeof solidBlocks>[1], one: Block[] = [], two: Block[] = one) => ({ [n]: { lod1: far(n, full, [...solidBlocks(n, paint), ...one]), lod2: far(n, full, [...solidBlocks(n, paint), ...two]) } })
const pair = (n: CityPropId, full: () => Part, a: Block[], b: Block[]) => ({ [n]: { lod1: far(n, full, a), lod2: far(n, full, b) } })
const deckMix = blend([c.roof, c.roofB]), poolMix = blend([c.water, c.waterPale], [2, 1])
const MODELS = {
  city_escape: escape, city_skybridge: skybridge, city_plank: plank, city_deck: deck, city_board_a: boardA, city_board_b: boardB, city_board_c: boardC, city_pool: pool, city_lane: lane, city_canopy: canopy,
  city_neon_a: neon('city_neon_a', 'BATH', c.warm, c.red), city_neon_b: neon('city_neon_b', 'SOUP', c.red, c.warm), city_neon_c: neon('city_neon_c', 'NOPE', c.amber, c.mintGlow),
  city_lamp: lamp, city_tank: tank, city_edge_a: edges('city_edge_a'), city_edge_b: edges('city_edge_b'), city_laundry: laundry, city_mast: mast, city_jib: jib,
}
const lampFar = [B(c.trim, -0.9, 0, 0, 0.3, 6.2, 0.3), B(c.trim, 0, 6.15, 0, 2.1, 0.2, 0.4), B(c.warm, 0.7, 5.9, 0, 0.9, 0.25, 0.4, 'Y')]
export const ROOFS: City = {
  MODELS,
  FAR: {
    ...pair('city_escape', escape, escapeFar(7), escapeFar(3)),
    ...solidsFar('city_skybridge', skybridge, (p) => (p[1] ? c.mintFlat : c.greyPale)),
    ...solidsFar('city_plank', plank, () => c.woodPale), ...solidsFar('city_deck', deck, () => deckMix, [B(c.warm, 0, -0.02, 0, 3, 0.03, 8, 'YxXzZ')]),
    ...pair('city_board_a', boardA, farBoardA(4), farBoardA(2)), ...pair('city_board_b', boardB, farBoardB(5), farBoardB(3)), ...pair('city_board_c', boardC, farBoardC(4), farBoardC(3)),
    ...solidsFar('city_pool', pool, (p) => (p[4] === 0.25 ? poolMix : c.paper)), ...solidsFar('city_lane', lane, () => c.woodPale),
    ...pair('city_canopy', canopy, canopyFar(6), canopyFar(3)),
    ...pair('city_neon_a', MODELS.city_neon_a, neonFar(c.warm, c.red, 4), neonFar(c.warm, c.red, 2)), ...pair('city_neon_b', MODELS.city_neon_b, neonFar(c.red, c.warm, 4), neonFar(c.red, c.warm, 2)), ...pair('city_neon_c', MODELS.city_neon_c, neonFar(c.amber, c.mintGlow, 4), neonFar(c.amber, c.mintGlow, 2)),
    ...pair('city_lamp', lamp, lampFar, lampFar),
    ...pair('city_laundry', laundry, laundryFar(8), laundryFar(5)),
    ...pair('city_tank', tank, [B(c.trim, 0, 0, 0, 2.2, 1.8, 2.2, 'Y'), B(c.wood, 0, 1.75, 0, 3.2, 3.2, 2.2), B(c.wood, 0, 1.75, 0, 2.2, 3.2, 3.2), B(c.wood, 0, 1.75, 0, 2.8, 3.2, 2.8), B(c.mintFlat, 0, 4.95, 0, 2.8, 0.35, 2.8, 'y'), B(c.mintFlat, 0, 5.3, 0, 1.6, 0.6, 1.6, 'y')], [B(c.trim, 0, 0, 0, 2, 1.8, 2, 'Y'), B(c.wood, 0, 1.75, 0, 3.2, 3.2, 3.2), B(c.mintFlat, 0, 4.95, 0, 2, 0.95, 2, 'y')]),
    ...pair('city_edge_a', MODELS.city_edge_a, solidBlocks('city_edge_a', () => c.cream), solidBlocks('city_edge_a', () => c.cream)),
    ...pair('city_edge_b', MODELS.city_edge_b, solidBlocks('city_edge_b', (p) => (p[4] === 1.4 ? c.greyPale : c.cream)), solidBlocks('city_edge_b', (p) => (p[4] === 1.4 ? c.greyPale : c.cream))),
    ...pair('city_jib', jib, [B(c.amberPaint, 0, 0, 0, 58, 1, 1.8), B(c.concrete, -26, 0, 0, 4, 2.6, 2.4), B(c.trim, -15, 1, 0, 2, 2.4, 1.8), B(c.amberPaint, -15, 3.4, 0, 0.6, 3.5, 0.6), D(c.warm, 'Z', 0.92, -15, 1.8, 1.4, 1.2)], [B(c.amberPaint, 0, 0, 0, 58, 1, 1.8), B(c.concrete, -26, 0, 0, 4, 2.6, 2.4), B(c.trim, -15, 1, 0, 1.4, 5.8, 1.4)]),
    ...pair('city_mast', mast, [...[-0.9, 0.9].flatMap((x) => [-0.9, 0.9].map((z) => B(c.amberPaint, x, 0, z, 0.2, 9, 0.2, 'Yy'))), ...[0, 1.8, 3.6, 5.4, 7.2, 8.8].map((y) => B(c.amberPaint, 0, y, 0, 1.7, 0.2, 1.7))], [-0.9, 0.9].flatMap((x) => [-0.9, 0.9].map((z) => B(c.amberPaint, x, 0, z, 0.2, 9, 0.2, 'Yy')))),
  },
}
