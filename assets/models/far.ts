// Hand-made distant versions. At a few dozen triangles a silhouette has to be chosen, not sampled.
import * as canyon from './canyon.ts'
import * as city from './city.ts'
import * as volcano from './volcano.ts'
import { CLASS_FAR } from './classes.ts'
import { TOYS_FAR } from './toys.ts'
import { FURNITURE_MODELS } from './rooms.ts'
import type { Part } from '../glb.ts'
import { blend, type Block, type Quad } from '../solids.ts'
import type { Mat } from '../voxel.ts'
import * as p from '../palette.ts'

type Level = 'lod1' | 'lod2'
const prop = (name: string, blocks: Block[], quads?: Quad[]): Part => ({ name, solids: { unit: 1, origin: [0, 0, 0], blocks, ...(quads && { quads }) } })
/** Block in metres from its centre on the ground plane, as in props.ts. Undersides that touch the ground are left out. */
const B = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, skip = ''): Block => [x - w / 2, y, z - d / 2, w, h, d, m, y <= 0.02 ? skip + 'y' : skip]
/** A single outward face just off a wall. `at` is the distance of the wall from the centre, u runs along it. */
const D = (m: Mat, side: 'x' | 'X' | 'z' | 'Z', at: number, u: number, y: number, w: number, h: number): Block => {
  const s = side < 'a' ? 1 : -1, t = 0.03, only = 'xXyYzZ'.replace(side, '')
  return side.toLowerCase() === 'x' ? [s > 0 ? at : -at - t, y, u - w / 2, t, h, w, m, only] : [u - w / 2, y, s > 0 ? at : -at - t, w, h, t, m, only]
}
const wood = blend([p.driftA, p.driftB, p.driftC, p.driftD]), stripe = blend([p.teal, p.linen]), flowers = blend([p.leaf, p.bloom], [9, 1])
const shutters = (side: 'x' | 'X' | 'z' | 'Z', at: number, u: number, y: number, w: number, h: number): Block[] => [
  D(p.teal, side, at, u, y - 0.1, w * 2.1, h + 0.2), D(blend([p.glass, p.linen], [3, 2]), side, at + 0.03, u, y, w, h),
]
const mirror = (f: (s: 1 | -1) => Block[]): Block[] => [...f(1), ...f(-1)]

const houseA = () => prop('house_a', [
  B(blend([p.cream, p.brick], [8, 1]), 0, 0, 0, 8.75, 4, 7.75, 'Y'), B(p.stoneSmall, 0, 0, 0, 9, 0.62, 8),
  ...mirror((s) => [B(p.stone, s * 4.25, 0.6, 3.75, 0.5, 3.4, 0.5, 'Yy'), B(p.stone, s * 4.25, 0.6, -3.75, 0.5, 3.4, 0.5, 'Yy')]),
  B(p.tileRun, 0, 4, 0, 9.5, 0.25, 8.5), B(p.white, 0, 4.25, 0, 9, 0.12, 8, 'yY'), B(p.tileFloor, 0, 4.3, 0, 8.6, 0.2, 7.6, 'yxXzZ'),
  ...mirror((s) => [B(p.white, s * 4.37, 4.37, 0, 0.25, 0.4, 8, 'yY'), B(p.terracotta, s * 4.37, 4.77, 0, 0.25, 0.1, 8, 'y')]),
  B(p.white, 0, 4.37, -3.87, 8.5, 0.4, 0.25, 'yYxX'), B(p.terracotta, 0, 4.77, -3.87, 8.5, 0.1, 0.25, 'yxX'),
  ...mirror((s) => [B(p.white, s * 2.85, 4.37, 3.87, 3.3, 0.4, 0.25, 'yY'), B(p.terracotta, s * 2.85, 4.77, 3.87, 3.3, 0.1, 0.25, 'y')]),
  D(p.shadow, 'Z', 3.9, 0, 0, 2.6, 2.8), ...mirror((s) => [B(p.beam, s * 1.45, 0, 4, 0.36, 2.8, 0.2, 'z')]), B(p.beam, 0, 2.75, 4, 3.7, 0.36, 0.25, 'z'),
  B(p.tealDark, 0, 3.15, 4.02, 4.2, 0.85, 0.12, 'z'), D(blend([p.linen, p.tealDark], [3, 2]), 'Z', 4.1, 0, 3.32, 3.3, 0.55),
  B(blend([p.stoneSmall]), 0, 0, 4.3, 3.4, 0.12, 0.5, 'z'),
  ...mirror((s) => [
    D(p.glass, 'Z', 3.92, s * 2.95, 1.25, 1.5, 1.3), B(stripe, s * 2.95, 2.8, 4.4, 2.25, 0.45, 0.85, 'z'), B(flowers, s * 2.95, 0.75, 4.2, 1.6, 0.55, 0.45, 'z'),
    B(p.terracotta, s * 1.95, 0, 4.4, 0.55, 0.45, 0.55), B(s > 0 ? p.leafPale : flowers, s * 1.95, 0.45, 4.4, 0.75, 0.75, 0.75),
  ]),
  ...shutters('x', 4.38, -2, 1.4, 1, 1.4), ...shutters('x', 4.38, 1.75, 1.4, 1, 1.4), ...shutters('X', 4.38, 2, 1.4, 1, 1.4), ...shutters('X', 4.38, -1.75, 1.4, 1, 1.4),
  B(flowers, -4.6, 0.95, -2, 0.4, 0.5, 1.2, 'X'), B(flowers, 4.6, 0.95, -1.75, 0.4, 0.5, 1.2, 'x'),
  D(p.leaf, 'x', 4.42, 0.2, 0.3, 1.5, 3.4), D(p.leaf, 'X', 4.52, 3.4, 0, 1.2, 3.2),
  D(p.greenPaint, 'z', 3.9, 2.2, 0, 1, 2.1), B(blend([p.coral, p.linen]), 2.2, 2.55, -4.2, 2, 0.35, 0.6, 'Z'), ...shutters('z', 3.9, -1.5, 1.5, 1, 1.2),
  D(p.rust, 'z', 3.9, 0.45, 0, 0.12, 4), B(p.steelPale, -3.4, 2.25, -4.1, 1, 0.75, 0.4, 'Z'),
])

const houseB = () => prop('house_b', [
  B(p.stoneSmall, 0, 0, 0, 7, 2.9, 7, 'Y'), B(p.white, 0, 2.87, 0, 7.1, 0.25, 7.1), B(blend([p.coral, p.brick], [8, 1]), 0, 3.1, 0, 6.8, 2.9, 6.8, 'yY'),
  ...mirror((s) => [B(p.white, s * 3.2, 3.1, 3.2, 0.62, 2.6, 0.62, 'yY'), B(p.white, s * 3.2, 3.1, -3.2, 0.62, 2.6, 0.62, 'yY')]),
  B(p.white, 0, 5.62, 0, 7, 0.38, 7, 'yY'), B(p.tileRun, 0, 6, 0, 8, 0.15, 8), B(p.tileRun, 0, 6.15, 0, 7.5, 0.2, 7.5, 'y'), B(p.tile, 0, 6.35, 0, 7, 0.14, 7, 'y'),
  B(p.paving, 0, 6.4, 0, 6.3, 0.12, 6.3, 'yxXzZ'),
  D(p.white, 'Z', 3.5, -1.5, 0, 2, 2.6), D(blend([p.teal, p.tealDark]), 'Z', 3.53, -1.5, 0.25, 1.4, 2.1), B(p.stone, -1.5, 0, 3.8, 2.5, 0.2, 0.6, 'z'),
  B(p.driftZ, -1.25, 3.12, 3.92, 3.25, 0.25, 0.85, 'z'), B(p.iron, -1.25, 3.4, 4.3, 3.25, 0.55, 0.06, 'y'), B(flowers, -1.25, 3.4, 4.05, 2.9, 0.65, 0.35, 'yz'),
  ...shutters('Z', 3.42, -1.25, 3.45, 1.25, 1.7), ...shutters('Z', 3.42, 1.9, 3.75, 1, 1.4), B(flowers, 1.9, 3.3, 3.65, 1.2, 0.5, 0.4, 'z'),
  D(p.iron, 'Z', 3.5, 1.65, 1, 1.5, 1.25), B(stripe, 1.65, 2.3, 3.85, 2.25, 0.45, 0.75, 'z'), B(p.warmX, 1.65, 0, 3.9, 2, 0.25, 0.5),
  B(p.terracotta, 0, 0, 3.9, 0.6, 0.5, 0.6), B(flowers, 0, 0.5, 3.9, 0.85, 0.85, 0.85),
  ...shutters('x', 3.4, -1.75, 3.75, 1, 1.4), ...shutters('x', 3.4, 1.5, 3.75, 1, 1.4), ...shutters('X', 3.4, 1.75, 3.75, 1, 1.4), ...shutters('X', 3.4, -1.5, 3.75, 1, 1.4),
  B(flowers, -3.6, 3.3, 1.5, 0.4, 0.5, 1.2, 'X'), B(flowers, 3.6, 3.3, 1.75, 0.4, 0.5, 1.2, 'x'),
  D(p.iron, 'X', 3.5, 0, 1.1, 1, 1.1), D(p.iron, 'x', 3.5, 0, 1.1, 1, 1.1), D(p.iron, 'x', 3.5, -2, 1.1, 1, 1.1), D(p.leaf, 'X', 3.56, -2.2, 0, 1.6, 5.2),
  D(p.stone, 'z', 3.5, -1.3, 0, 1.6, 2.4), D(p.greenPaint, 'z', 3.53, -1.3, 0, 1.1, 2.1), D(p.iron, 'z', 3.5, 1.6, 1.1, 1.25, 1.1),
  ...shutters('z', 3.42, 1.9, 3.75, 1, 1.4), ...shutters('z', 3.42, -1.4, 3.75, 1, 1.4), D(p.rust, 'z', 3.5, 0.05, 0, 0.13, 5.9),
  B(p.cream, -2.3, 6.5, -2.3, 0.9, 0.6, 0.9, 'yY'), B(p.terracotta, -2.3, 7.1, -2.3, 1.1, 0.3, 1.1),
  B(p.linen, -0.05, 6.65, -1.7, 0.9, 0.75, 0.1), B(p.tealPale, 0.85, 6.75, -1.7, 0.75, 0.65, 0.1), B(p.coral, 1.9, 6.4, -1.7, 1.1, 1, 0.1),
  ...mirror((s) => [B(p.leaf, s * 2.5, 6.5, 2.5, 0.55, 0.9, 0.55, 'y')]),
])

const tower = () => prop('tower', [
  B(p.stoneSmall, 0, 0, 0, 5, 1, 5), B(p.stoneSmall, 0, 1, 0, 4.75, 1, 4.75, 'y'), B(blend([p.white, p.brick], [9, 1]), 0, 2, 0, 4.5, 6.5, 4.5, 'yY'),
  ...mirror((s) => [B(p.stone, s * 2.05, 2, 2.05, 0.65, 6.2, 0.65, 'yY'), B(p.stone, s * 2.05, 2, -2.05, 0.65, 6.2, 0.65, 'yY')]),
  B(p.terracotta, 0, 5, 0, 4.8, 0.25, 4.8), B(p.stone, 0, 8.1, 0, 4.7, 0.4, 4.7, 'yY'), B(p.stone, 0, 8.5, 0, 5, 0.25, 5, 'Y'), B(blend([p.tealPale, p.glass], [9, 1]), 0, 8.75, 0, 4.95, 1, 4.95, 'yY'),
  B(p.terracotta, 0, 9.75, 0, 5, 0.25, 5, 'yY'), B(p.paving, 0, 9.8, 0, 4.95, 0.2, 4.95, 'yxXzZ'),
  ...mirror((s) => [B(p.white, s * 2.37, 10, 0, 0.25, 0.25, 5, 'y'), B(p.white, 0, 10, s * 2.37, 4.5, 0.25, 0.25, 'yxX')]),
  ...mirror((s) => [2.25, 0.6, -0.6, -2.25].flatMap((z) => [B(blend([p.white, p.terracotta], [3, 1]), s * 2.37, 10.25, z, 0.25, 0.4, 0.5, 'y')])),
  ...mirror((s) => [0.6, -0.6].flatMap((x) => [B(blend([p.white, p.terracotta], [3, 1]), x, 10.25, s * 2.37, 0.5, 0.4, 0.25, 'y')])),
  D(p.stone, 'Z', 2.5, 0, 0, 2, 2.6), D(blend([p.teal, p.tealDark]), 'Z', 2.53, 0, 0.2, 1.4, 2.1), B(p.stone, 0, 0, 2.75, 2.5, 0.2, 0.5, 'z'),
  B(p.beam, 0, 3.1, 2.4, 1.8, 1.8, 0.2, 'z'), D(p.linen, 'Z', 2.5, 0, 3.25, 1.5, 1.5),
  ...(['x', 'X', 'z', 'Z'] as const).flatMap((s) => [D(p.stone, s, 2.27, 0, 5.6, 1.3, 1.8), D(p.glass, s, 2.3, 0, 5.75, 0.7, 1.5)]),
  D(p.rust, 'X', 2.4, 1.3, 0.3, 0.13, 9.7), D(p.rust, 'X', 2.4, 0.65, 0.3, 0.13, 9.7),
  D(p.leaf, 'x', 2.4, -1.3, 1, 2.2, 5), D(p.leaf, 'z', 2.4, -1.4, 1, 1.9, 3.5),
  B(p.steelPale, -1.8, 10, -1.8, 0.14, 2, 0.14, 'y'), B(blend([p.redPaint, p.linen]), -1, 11, -1.8, 1.4, 0.5, 0.08),
])

const warehouse = () => {
  const skin = blend([p.tealPale, p.rust], [3, 1]), out: Block[] = []
  for (const s of [1, -1] as const) {
    const near = s > 0 ? 'X' : 'x', away = s > 0 ? 'x' : 'X'
    out.push(B(p.concrete, s * 5.75, 0, 0, 0.5, 1, 16), B(skin, s * 5.78, 1, 0, 0.3, 4.6, 16, 'yY' + away), B(p.driftY, s * 5.7, 1, 0, 0.3, 4.6, 16, 'yYzZ' + near))
    for (let k = 0; k < 6; k++) out.push(B(p.tealDark, s * 5.75, 0, -7.8 + k * 3.12, 0.55, 5.5, 0.38, 'Y'))
    for (let k = 0; k < 5; k++) out.push(D(p.glass, near, 5.94, -6.25 + k * 3.12, 3.6, 1.5, 1.15), D(p.glass, away, -5.5, -6.25 + k * 3.12, 3.6, 1.5, 1.15))
    out.push(D(p.tealDark, near, 5.95, 0, 3, 16, 0.25), D(p.steelPale, near, 5.97, 0, 3.45, 14, 0.14))
    const front = s > 0 ? 'Z' : 'z'
    out.push(B(p.tealDark, 0, 4.5, s * 7.75, 11, 1.1, 0.35), B(p.redPaint, 0, 4.5, s * 8.05, 7.7, 1.5, 0.25), D(blend([p.linen, p.redPaint], [3, 2]), front, 8.18, 0, 4.7, 6.6, 1.1))
    for (const x of [1, -1]) out.push(D(blend([p.linen, p.redPaint]), front, 8, x * 5.68, 0.1, 0.6, 1.5))
    for (const z of [-4.4, -0.1, 4.1]) out.push(B(p.glass, s * 3, 6, z, 1.5, 0.14, 2.6, 'yxXzZ'))
  }
  out.push(B(blend([p.steelPale, p.steel, p.rust], [3, 2, 1]), 0, 5.6, 0, 12, 0.5, 16), B(p.concrete, 0, 0, 0, 11, 0.025, 16, 'xXzZ'))
  for (const z of [-4.4, -0.1, 4.1]) out.push(B(p.rust, 0, 6.1, z, 1.25, 0.4, 1.5, 'y'))
  return prop('warehouse', out)
}

const dock = () => prop('dock', [
  B(wood, 0, 0.25, 0, 3.95, 0.25, 14), ...mirror((s) => [B(p.beam, s * 1.7, 0, 0, 0.25, 0.25, 14, 'Y')]), B(p.beamPale, 0, 0, 0, 3.8, 0.2, 0.3, 'YxX'),
  ...mirror((s) => [-6.6, -2.25, 2.1, 6.4].flatMap((z) => [B(p.beamPale, s * 1.8, -0.3, z, 0.38, 1.3, 0.38, 'y'), B(p.moss, s * 1.8, -1.6, z, 0.38, 1.3, 0.38, 'Yy')])),
])

const boat = () => {
  const hull = p.hullPaint
  return prop('boat', [
    B(p.redPaint, 0, 0, -1.3, 3, 0.55, 7.3, 'Y'), B(hull, 0, 0.55, -1.3, 3.6, 0.6, 7.3, 'Y'), B(p.teal, 0, 1.12, -1.3, 3.65, 0.26, 7.35, 'yY'), B(p.beam, 0, 1.38, -1.3, 3.65, 0.13, 7.35, 'y'),
    B(p.redPaint, 0, 0, 3.2, 2.7, 0.5, 1.8, 'Yz'), B(hull, 0, 0.5, 3.2, 2.7, 0.65, 1.8, 'Yyz'), B(p.beam, 0, 1.15, 3.2, 2.75, 0.45, 1.8, 'yz'), B(p.redPaint, 0, 0.1, 4.5, 1.4, 0.4, 0.9, 'Yz'), B(hull, 0, 0.5, 4.5, 1.4, 0.7, 0.9, 'Yyz'), B(p.beam, 0, 1.2, 4.5, 1.4, 0.5, 0.9, 'yz'),
    B(p.driftZ, 0, 1.4, -1.2, 3.25, 0.14, 7.1, 'yxXzZ'), B(p.linen, 0, 1.5, 1.05, 1.75, 0.5, 2.1, 'yY'), B(p.tealPale, 0, 2, 1.05, 2, 0.25, 2.4),
    B(p.beamPale, 0, 1.5, -0.25, 0.25, 3.4, 0.25, 'y'), B(p.linen, 0, 2.4, -2.3, 0.45, 0.6, 3.6), B(p.leafDark, -0.6, 1.5, -3, 1.2, 0.35, 1.4, 'y'), B(p.warmX, 0.9, 1.5, -3.1, 0.75, 0.4, 0.85, 'y'),
  ])
}

const bridge = () => prop('bridge', [
  B(wood, 0, 0.4, 0, 4.9, 0.22, 14), ...mirror((s) => [B(p.beam, s * 2.05, 0, 0, 0.35, 0.4, 14, 'Y'), B(p.driftB, s * 2.4, 1.37, 0, 0.19, 0.14, 14, 'zZ'), B(wood, s * 2.4, 0.94, 0, 0.07, 0.19, 14, 'yzZ')]),
  ...mirror((s) => [-6.87, -3.44, 0, 3.44, 6.87].flatMap((z) => [B(p.beamPale, s * 2.4, 0.3, z, 0.2, 1.3, 0.25, 'y')])),
])

const container = () => prop('container', [
  B(blend([p.redPaint, p.rust], [6, 1]), 0, 0.25, 0, 2.58, 2.36, 5.97, 'y'), B(p.iron, 0, 0, 0, 2.6, 0.25, 6),
  D(blend([p.linen, p.redPaint]), 'X', 1.29, 0, 1.1, 2.7, 0.6), D(blend([p.linen, p.redPaint]), 'x', 1.29, 0, 1.1, 2.7, 0.6),
  ...[-0.7, -0.27, 0.27, 0.7].map((x) => D(p.steel, 'Z', 2.985, x, 0.2, 0.12, 2.25)),
])

const crate1 = () => {
  const bar = 0.19, out: Block[] = [B(p.warmX, 0, 0.02, 0, 1.28, 1.3, 1.28, 'y'), B(wood, 0, 1.25, 0, 1.26, 0.08, 1.26, 'yxXzZ')]
  for (const y of [0, 1.21]) for (const s of [1, -1]) out.push(B(p.driftB, 0, y, s * 0.605, 1.4, bar, bar, y ? 'xX' : 'xXy'), B(p.driftB, s * 0.605, y, 0, bar, bar, 1.02, y ? 'zZ' : 'yzZ'))
  for (const x of [1, -1]) for (const z of [1, -1]) {
    out.push(B(p.driftB, x * 0.605, bar, z * 0.605, bar, 1.02, bar, 'yY'))
    for (const y of [0, 1.15]) out.push(B(p.iron, x * 0.58, y, z * 0.58, 0.255, 0.255, 0.255, y ? 'y' : 'yY'))
  }
  // Brace in short steps on each side
  for (const s of ['x', 'X', 'z', 'Z'] as const) for (let i = 0; i < 4; i++) out.push(D(p.driftA, s, 0.66, -0.39 + i * 0.26, 0.2 + i * 0.25, 0.27, 0.3))
  return prop('crate', out)
}
const crate2 = () => prop('crate', [
  B(blend([p.driftB, p.iron], [4, 1]), 0, 0, 0, 1.4, 1.4, 1.4), ...(['x', 'X', 'z', 'Z'] as const).map((s) => D(blend([p.warmX, p.driftA, p.shadow], [6, 2, 1]), s, 0.7, 0, 0.2, 1, 1)),
])

const barrel = () => prop('barrel', ([[0.82, 0.48], [0.48, 0.82]] as const).flatMap(([w, d]) => [
  B(blend([p.teal, p.rust, p.steel], [4, 1, 1]), 0, 0, 0, w, 0.4, d, 'Y'), B(p.linen, 0, 0.4, 0, w, 0.35, d, 'yY'), B(blend([p.teal, p.tealDark, p.steel], [3, 1, 1]), 0, 0.75, 0, w, 0.44, d, 'y'),
]))

const wall = () => prop('wall', [
  B(blend([p.cream, p.brick], [6, 1]), 0, 0.5, 0, 5, 1.7, 0.5, 'yYxX'), B(p.stoneBig, 0, 0, 0, 5, 0.5, 0.62, 'xX'), ...mirror((s) => [B(p.stoneBig, s * 2.75, 0, 0, 0.5, 2.2, 0.62, 'Y')]),
  B(p.tile, 0, 2.2, 0, 6, 0.17, 0.63), D(p.leaf, 'Z', 0.27, 1.6, 0.1, 0.8, 2),
])

const fence = (level: Level) => {
  const out: Block[] = [], near = level === 'lod1', tones = [p.driftA, p.driftC, p.driftB, p.driftD]
  for (const y of [0.25, 0.75]) out.push(B(p.beamPale, 0, y, 0, 3.95, 0.125, 0.06, near ? 'xX' : 'xXyY'))
  if (near) {
    for (let i = 0; i < 13; i++) out.push(B(tones[(i * 7) % 4]!, -1.85 + i * 0.3125, 0, 0.06, 0.19, 0.95 + ((i * 5) % 3) * 0.05, 0.06))
    for (const x of [-1.9, 0, 1.9]) out.push(B(p.beam, x, 0, -0.03, 0.19, 1.1, 0.13))
  } else for (let i = 0; i < 7; i++) out.push(B(tones[i % 4]!, -1.75 + i * 0.583, 0, 0.05, 0.36, 1, 0.06, 'xXY'))
  return prop('fence', out)
}

const sandbags = () => prop('sandbags', [
  B(p.sack[1]!, 0, 0, 0, 2.95, 0.36, 0.88, 'Y'), B(p.sack[0]!, 0, 0.36, 0, 3, 0.36, 0.97), B(p.sack[3]!, 0, 0.72, 0, 2.95, 0.36, 0.88, 'y'),
  ...mirror((s) => [D(p.burlapDark, s > 0 ? 'Z' : 'z', 0.44, 0.5, 0.72, 0.12, 0.36), D(p.burlapDark, s > 0 ? 'Z' : 'z', 0.44, -0.5, 0.72, 0.12, 0.36)]),
])

const palm1 = () => {
  const quads: Quad[] = []
  for (let n = 0; n < 7; n++) {
    const high = n % 2, a = (n / 7) * Math.PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a), m = high ? p.frondPale : n % 4 ? p.frond : p.frondDark
    // The same arch as the full fronds, folded along the middle.
    const at = (t: number, k: number): [number, number, number] => {
      const r = t * (high ? 1.81 : 2.34), y = 5.95 + 0.172 * ((high ? 5.6 : 3.4) * Math.sin(t * Math.PI * 0.62) - (high ? 4.4 : 9.4) * t ** 2.4)
      return [c * r - s * k, y - Math.abs(k) * 0.5, s * r + c * k]
    }
    const cuts = [[0, 0.16], [0.4, 0.28], [0.75, 0.26], [1, 0.1]] as const
    for (let i = 0; i < 3; i++) {
      const [t, w] = cuts[i]!, [u, v] = cuts[i + 1]!
      quads.push({ pts: [at(t, w), at(u, v), at(u, 0), at(t, 0)], m }, { pts: [at(t, 0), at(u, 0), at(u, -v), at(t, -w)], m })
    }
  }
  return prop('palm', [
    B(p.bark, 0.05, 0, 0, 0.5, 6, 0.5), B(p.barkDark, 0, 0, 0, 0.75, 0.25, 0.75), ...[1, 2, 3, 4].map((y) => B(p.barkDark, 0.08, y, 0, 0.66, 0.14, 0.66)), B(p.pineBark, 0, 5.5, 0, 0.75, 0.45, 0.75),
  ], quads)
}
const palm = () => {
  const quads: Quad[] = []
  for (let n = 0; n < 7; n++) {
    const high = n % 2, a = (n / 7) * Math.PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a), m = high ? p.frondPale : n % 4 ? p.frond : p.frondDark
    const at = (r: number, y: number, k: number): [number, number, number] => [c * r - s * k, y, s * r + c * k]
    const [r, tip, y1, y2] = high ? [1.1, 1.85, 6.6, 6.2] : [1.3, 2.35, 6.3, 5]
    quads.push({ pts: [at(0, 5.95, 0.2), at(r, y1, 0.3), at(r, y1, -0.3), at(0, 5.95, -0.2)], m }, { pts: [at(r, y1, 0.3), at(tip, y2, 0.1), at(tip, y2, -0.1), at(r, y1, -0.3)], m })
  }
  return prop('palm', [B(blend([p.bark, p.barkDark], [3, 1]), 0.05, 0, 0, 0.54, 6, 0.54, 'Y')], quads)
}

const pine1 = () => prop('pine', [
  B(p.pineBark, 0, 0, 0, 0.5, 1.6, 0.5, 'Y'), B(p.pineBark, 0, 0, 0, 0.75, 0.25, 0.75),
  // Each whorl is two crossed slabs of boughs under a paler cap, turned a little differently from the next.
  ...([[1.5, 1.95], [2.75, 1.6], [3.88, 1.25], [5, 0.9], [6, 0.55]] as const).flatMap(([y, r], n) => {
    const k = n % 2 ? 1 : -1, slab = (w: number, d: number, low: number, m: Mat) => B(m, k * r * 0.05, y + low, k * r * 0.07, w, 0.42, d)
    return [slab(r * 1.9, r * 1.05, 0, p.needleDark), slab(r * 1.05, r * 1.9, 0.12, p.needle), B(blend([p.needle, p.needlePale]), 0, y + 0.3, 0, r * 1.35, 0.45, r * 1.35, 'y')]
  }),
  B(p.needlePale, 0, 6.6, 0, 0.3, 0.9, 0.3, 'y'),
])
const pine = () => {
  const m = blend([p.needle, p.needleDark, p.needlePale], [4, 2, 3])
  return prop('pine', [
    B(p.pineBark, 0, 0, 0, 0.5, 1.6, 0.5, 'Y'),
    ...([[1.5, 3.2, 1.25], [2.75, 2.6, 1.15], [3.9, 2, 1.1], [5, 1.4, 1], [6, 0.75, 1.5]] as const).map(([y, w, h]) => B(m, 0, y, 0, w, h, w, y > 2 ? 'y' : '')),
  ])
}
const bush = () => prop('bush', [B(p.frond, -0.12, 0, 0, 1.35, 0.8, 1.3), B(p.frondDark, 0.35, 0, -0.45, 0.9, 0.85, 0.8), B(p.frondPale, 0.42, 0, 0.35, 0.85, 0.68, 0.85)])
const rockA = () => prop('rock_a', [B(p.rockLayer, 0, 0, 0, 3.1, 1.1, 2.7), B(p.rockLayer, -0.05, 1.1, 0, 2.7, 0.7, 2.4, 'y'), B(blend([p.rockLayer, p.mossFlat], [4, 1]), 0, 1.8, 0, 1.9, 0.55, 1.6, 'y')])
const rockB = () => prop('rock_b', [B(p.rockLayer, 0, 0, 0, 1.65, 0.75, 1.4), B(blend([p.rockLayer, p.mossFlat], [4, 1]), 0, 0.75, 0, 1.2, 0.42, 1, 'y')])
const lamp = () => prop('lamp', [B(p.tealDark, 0, 0, 0, 0.22, 3.95, 0.22, 'Y'), B(blend([p.warmGlass]), 0, 3.95, 0, 0.5, 0.65, 0.5, 'Y'), B(p.tealDark, 0, 4.6, 0, 0.7, 0.2, 0.7)])

const ramp = () => prop('ramp', [0, 1, 2, 3, 4].flatMap((n) => {
  const z = 2.4 - n * 1.2, h = (n + 1) * 0.5
  return [
    B(p.stoneSmall, 0, 0, z, 4, h, 1.2, n < 4 ? 'z' : ''), B(wood, 0, h, z - 0.05, 3.6, 0.02, 1.05, 'yxXzZ'),
    D(p.rust, 'Z', z + 0.6, 0, h - 0.08, 3.6, 0.08), D(p.stoneDark, 'Z', z + 0.6, 0, h - 0.42, 3.6, 0.3),
  ]
}))

// ---------- soldier, in the voxel units and pivots of soldier.ts ----------

const V = 1.8 / 32
function soldier(level: Level): Part {
  const near = level === 'lod1', at = (x: number, y: number, z: number): [number, number, number] => [x * V, y * V, z * V]
  const part = (name: string, pos: [number, number, number], origin: [number, number, number], blocks: Block[], children: Part[] = []): Part => ({ name, at: pos, solids: { unit: V, origin, blocks }, children })
  const leg = (s: 1 | -1): Part => {
    const x = s > 0 ? 1 : 0, out = s > 0 ? 5.6 : -0.6
    return part(s > 0 ? 'leg_r' : 'leg_l', at(s * 2.6, 13, 0), [3, 13, 4], near ? [
      [x, 5, 1, 5, 8.9, 6, p.trousers, 'Y'], [x - 0.15, 7, 0.85, 5.3, 1, 6.3, p.strap], [x - 0.15, 11, 0.85, 5.3, 1, 6.3, p.strap], [x + 0.8, 6, -0.4, 3.4, 3, 1.5, p.armour, 'Z'],
      [x, 1, 1, 5, 4, 6, p.leather, 'yY'], [x, 1, 0, 5, 2, 1, p.leather, 'yZ'], [x, 0, 0, 5, 1, 7, p.rubber], [out, 8, 2, 1, 4, 3.5, s > 0 ? p.leather : p.pouch],
    ] : [[x, 4.5, 1, 5, 9.4, 6, blend([p.trousers, p.armour, p.strap], [6, 1, 1]), 'yY'], [x, 0, 0, 5, 4.5, 7, blend([p.leather, p.rubber], [3, 1])]])
  }
  const arm = (s: 1 | -1): Part => {
    const x = s > 0 ? 0 : 1
    return part(s > 0 ? 'arm_r' : 'arm_l', at(s * 7.5, 9, 0), [2.5, 12, 2.5], near ? [
      [0, 5, 0, 5, 7.9, 5, p.team], [x, 3, 1, 4, 2, 3, p.skin, 'yY'], [x, 0, 0.4, 4, 3, 3.6, p.glove], [s > 0 ? 3.6 : -0.6, 9, -0.2, 2, 4.4, 5.4, p.armour], [1, 6, 4.6, 3, 2, 1.2, p.armour, 'z'],
    ] : [[0, 5, 0, 5, 8, 5, p.team, 'y'], [x, 0, 0.5, 4, 5, 4, blend([p.glove, p.skin], [2, 1]), 'Y']], s > 0 ? [{ name: 'hand', at: at(0, -10.5, -0.5) }] : [])
  }
  const head = part('head', at(0, 10, 0), [5, 0, 5], near ? [
    [1, 1, 1, 8, 5, 8, p.skin, 'Yy'], [0.8, 0.9, 0.3, 8.4, 2.1, 8.4, p.team], [2, 4, 0.8, 2, 1.7, 0.5, p.eye, 'Zy'], [6, 4, 0.8, 2, 1.7, 0.5, p.eye, 'Zy'], [4, 3, 0, 2, 1, 1, p.skin, 'Z'],
    [0.9, 2.9, 6, 8.2, 2, 3.2, p.hair, 'Y'], [0, 6, 0, 10, 3, 10, p.helmet], [1, 9, 1, 8, 1, 8, p.helmet, 'y'], [0, 4, 6, 10, 2, 4, p.helmet, 'Y'], [1, 6, -1, 8, 1, 1, p.helmet, 'Z'],
    [1, 7, -1, 8, 2, 1, p.rubber, 'Z'], [2, 7.2, -1.15, 2, 1.6, 0.2, p.lens, 'ZyYxX'], [6, 7.2, -1.15, 2, 1.6, 0.2, p.lens, 'ZyYxX'], [4, 9.6, 0.8, 2, 0.5, 8.4, p.team, 'y'], [-0.4, 2, 3, 10.8, 3, 3, p.iron],
  ] : [[1, 0, 1, 8, 2.9, 8, p.team, 'yY'], [1, 2.9, 1, 8, 2.6, 8, blend([p.skin, p.hair], [2, 1]), 'yY'], [0, 5.5, -0.5, 10, 4.3, 10.5, blend([p.helmet, p.rubber, p.lens], [8, 1, 1])]])
  const body = part('body', at(0, 13, 0), [5, 0, 4], near ? [
    [0, 0, 1, 10, 3, 6, p.trousers, 'Y'], [-0.1, 2, 0.9, 10.2, 1, 6.2, p.strap], [0, 3, 1, 10, 7, 6, p.team, 'y'], [1, 4, 0, 8, 5, 1, p.vest, 'Z'], [-0.1, 5, 0.9, 10.2, 2, 6.2, p.vest, 'yY'],
    [1, 3, -1, 2, 3, 1, p.pouch, 'Z'], [4, 3, -1, 2, 3, 1, p.pouch, 'Z'], [7, 3, -1, 2, 3, 1, p.pouch, 'Z'], [1, 9, 0, 8, 1.6, 8, p.scarf, 'y'], [2, 7, -0.7, 3, 3, 1, p.scarf, 'Z'],
    [1, 2, 7, 8, 7, 4.6, p.pack, 'zY'], [0, 9, 8, 10, 3, 3.2, p.linenRoll], [8, 9, 11, 1, 7, 1, p.iron, 'y'],
  ] : [[0, 0, 1, 10, 10.4, 6, blend([p.team]), 'yY'], [1, 2.5, 0, 8, 5, 1, blend([p.vest, p.pouch]), 'ZyY'], [1, 7.5, 0, 8, 2.4, 1, p.scarf, 'Z'], [1, 2, 7, 8, 9, 4, blend([p.pack, p.linenRoll], [2, 1]), 'z']], [head, arm(-1), arm(1)])
  return { name: 'soldier', children: [body, leg(-1), leg(1)] }
}

// ---------- guns, in the voxel units of guns.ts: from z, length, bottom, height, width ----------

const gun = (name: string, w: number, grip: [number, number], bore: number, list: [number, number, number, number, number, Mat, string?][]): Part => ({
  name, solids: { unit: 0.02, origin: [w / 2, grip[0], grip[1]], blocks: list.map(([z, l, y, h, t, m, skip]) => [(w - t) / 2, y, z, t, h, l, m, skip]) },
  children: [{ name: 'muzzle', at: [0, (bore - grip[0]) * 0.02, -grip[1] * 0.02] }],
})
const rifle = () => gun('rifle', 8, [4, 39], 11, [[0, 13, 9.7, 2.6, 2.6, p.steel, 'Z'], [12, 15, 8, 6, 5, p.tealGun], [27, 13, 7, 7.5, 4, p.gunmetal], [28, 7, 14.5, 5.5, 3.5, p.gunmetal, 'y'], [25, 5, -2, 9, 2, p.gunmetal, 'Y'], [41, 9, 5, 7.5, 3, p.woodGrip, 'z']])
const smg = () => gun('smg', 10, [5, 24], 11, [[0, 12, 8.5, 5, 5, blend([p.cream2, p.orange], [3, 1])], [12, 16, 7.5, 6.5, 5, p.coralGun], [13, 15, 15, 7, 6, p.tank], [14, 4, -4, 11, 2, p.gunmetal, 'Y'], [23, 5, 1, 7, 2, p.woodGrip, 'Y'], [28, 12, 5, 8, 1.4, p.steel, 'z']])
const lmg = () => gun('lmg', 14, [5, 44], 13, [[0, 9, 11.4, 3.2, 3.2, p.steel, 'Z'], [9, 17, 10, 6, 6, p.gunmetal], [26, 18, 9, 10, 6, p.oliveGun], [23, 15, -2, 10, 12, blend([p.coralGun, p.cream2], [2, 1])], [22, 14, 19, 3, 2, p.woodGrip], [44, 18, 5, 9, 4, p.woodGrip, 'z']])
const burst = () => gun('burst', 10, [5, 25], 11, [[0, 10, 9, 5.6, 5.6, p.steel, 'Z'], [9, 38, 7.4, 8.6, 6, blend([p.cream2, p.sageGun], [3, 1])], [14, 18, 17.3, 4.6, 4.4, p.gunmetal], [33, 7, -1, 8, 4, p.sageGun, 'Y'], [25, 5, 1, 7, 3, p.woodGrip, 'Y']])
const pistol = () => gun('pistol', 8, [4, 18], 12, [[0, 5, 9, 8, 6, p.tealGun], [5, 18, 8.4, 8, 4, p.gunmetal, 'z'], [16, 6, 0, 8.4, 4, p.woodGrip, 'Y']])
const shotgun = () => gun('shotgun', 10, [5, 38], 12, [[0, 26, 10, 4, 6, p.gunmetal, 'Z'], [3, 2, 9, 6, 8, p.coralGun], [8, 12, 6, 5, 6, p.woodGrip], [26, 13, 7.4, 8, 6, blend([p.gunmetal, p.redPaint], [6, 1])], [39, 9, 3.5, 8, 4, p.woodGrip, 'z']])
const sniper = () => gun('sniper', 12, [4, 53], 11, [[0, 28, 9.8, 2.6, 2.6, p.gunmetal, 'Z'], [26, 29, 7.4, 6.4, 4, p.greenGun], [22, 9, 14.6, 10, 10, blend([p.gunmetal, p.coralGun], [6, 1])], [31, 28, 17, 5, 5, p.gunmetal, 'z'], [55, 17, 5, 9, 4, p.greenGun, 'z']])
const rocket = () => gun('rocket', 14, [5, 31], 14, [[-6, 8, 11.6, 4.8, 4.8, p.redPaint, 'Z'], [2, 51, 10.4, 7.4, 7.4, p.oliveGun], [26, 12, 9.6, 9, 9, p.woodGrip], [53, 7, 8.4, 11.4, 11.4, blend([p.iron, p.rust], [2, 1]), ''], [30, 4, 3, 7, 2, p.woodGrip, 'Y']])
const duck = () => gun('duck', 18, [5, 39], 14, [[0, 23, 8.2, 11.6, 11.6, blend([p.cream2, p.tealGun], [6, 1])], [-1, 1, 10.5, 7.4, 7.4, p.lemon, 'Z'], [23, 11, 6, 16, 16, p.steel], [34, 9, 9, 9, 6, p.gunmetal, 'z'], [36, 4, 18, 6, 6, p.chrome, 'y'], [43, 13, 5, 10, 4, p.woodGrip, 'z']])
const blower = () => gun('blower', 18, [2, 41], 13, [[0, 9, 9, 8, 12.6, blend([p.rubber, p.orange], [4, 1])], [9, 21, 9.2, 7.8, 7.8, p.rubber, 'zZ'], [29, 20, 5.4, 15.4, 15.4, blend([p.orangeGun, p.cream2], [6, 1])], [29, 18, 23.6, 2.6, 3, p.rubber], [40, 5, -2, 8, 4, p.woodGrip, 'Y']])
const duckling = () => ({ ...gun('duck_shell', 16, [9, 12], 9, [[3, 19, 0.4, 9.4, 13, p.lemon], [2.6, 9, 10, 9.6, 8.6, p.lemon, 'y'], [0, 3, 13, 2, 4, p.bill, 'Z'], [19, 4, 9, 4, 5, p.lemon, 'y']].map((b) => { const [z, l, y, h, w, m, k] = b as [number, number, number, number, number, Mat, string?]; const u = 1.1; return [12 + (z - 12) * u, l * u, 9 + (y - 9) * u, h * u, w * u, m, k] })), children: [{ name: 'muzzle', at: [0, 0, -12 * 0.022] as [number, number, number] }] })
const shell = () => gun('rocket_shell', 12, [6, 16], 6, [[0, 5, 4.5, 3, 3, p.redPaint, 'Z'], [5, 6, 3, 6, 6, p.redPaint], [11, 20, 4, 4, 4, blend([p.oliveGun, p.iron], [4, 1]), 'z'], [22, 7, 5.5, 1, 11, p.redPaint, 'z'], [22, 7, 0.5, 11, 1, p.redPaint, 'z']])

// ---------- buggy, in the voxel units of gear.ts ----------

function buggy(): Part {
  const U = 0.0625, origin: [number, number, number] = [16, 0, 30.5]
  const wheel = (name: string, x: number, z: number): Part => {
    const o = x > 0 ? 5.6 : -0.1
    return { name, at: [x * U, 7 * U, z * U], solids: { unit: U, origin: [3, 7, 7], blocks: [[0, 0.2, 2.6, 6, 13.6, 8.8, p.rubber], [0, 2.6, 0.2, 6, 8.8, 13.6, p.rubber], [o, 3.4, 3.4, 0.5, 7.2, 7.2, blend([p.rim, p.steel], [2, 1]), x > 0 ? 'xyYzZ' : 'XyYzZ']] } }
  }
  const paint = p.bodyPaint
  return {
    name: 'buggy', children: [
      {
        name: 'chassis', solids: {
          unit: U, origin, blocks: [
            [6, 5, 3, 20, 3, 51, p.iron], [9, 8, 3, 14, 4.5, 10, paint, 'y'], [9, 8, 13, 14, 6, 9, paint, 'y'], [12.5, 12.4, 3, 6.5, 0.3, 10, p.coralPaint, 'yxXZ'], [12, 14, 13, 8, 2.6, 7, p.coralPaint, 'y'],
            [1, 13, 5, 7, 2.6, 14, paint], [24, 13, 5, 7, 2.6, 14, paint], [1, 13, 41, 7, 3, 14, paint], [24, 13, 41, 7, 3, 14, paint], [5, 7, 20, 3, 5, 21, paint, 'y'], [24, 7, 20, 3, 5, 21, paint, 'y'],
            [6, 5, 0, 20, 2, 2, p.steel], [7, 8, 2.8, 4, 4, 1, p.warmGlass, 'Z'], [21, 8, 2.8, 4, 4, 1, p.warmGlass, 'Z'],
            [7, 8, 29, 7, 11, 7, blend([p.leather, p.redPaint], [4, 1]), 'y'], [18, 8, 29, 7, 11, 7, blend([p.leather, p.redPaint], [4, 1]), 'y'],
            [5, 7, 38, 2, 16, 2, p.steel, 'y'], [25, 7, 38, 2, 16, 2, p.steel, 'y'], [5, 22, 38, 22, 3.5, 2, blend([p.steel, p.iron, p.warmGlass], [2, 1, 1])], [5, 19.8, 20, 22, 1.2, 1, p.steel],
            [10, 7, 41, 12, 8, 12, blend([p.iron, p.steel])], [11, 7, 55, 10, 11, 4, p.rubber, 'z'], [28, 7, 30, 3, 7, 5, p.greenPaint], [1, 7, 24, 4, 4, 13, p.canvas],
          ],
        },
      },
      wheel('wheel_fl', -13, -18.5), wheel('wheel_fr', 13, -18.5), wheel('wheel_rl', -13, 17.5), wheel('wheel_rr', 13, 17.5),
      { name: 'seat_0', at: [-5.5 * U, 9 * U, 1.5 * U] }, { name: 'seat_1', at: [5.5 * U, 9 * U, 1.5 * U] },
    ],
  }
}

export const FAR: Record<string, Partial<Record<Level, () => Part>>> = {
  ...CLASS_FAR, ...TOYS_FAR, ...volcano.FAR, ...canyon.FAR, ...Object.fromEntries(Object.entries(FURNITURE_MODELS).map(([n, d]) => [n, d.far])), ...city.FAR,
  house_a: { lod2: houseA }, house_b: { lod2: houseB }, tower: { lod2: tower }, warehouse: { lod2: warehouse }, dock: { lod2: dock }, boat: { lod2: boat }, bridge: { lod2: bridge },
  container: { lod2: container }, crate: { lod1: crate1, lod2: crate2 }, barrel: { lod2: barrel }, wall: { lod2: wall }, fence: { lod1: () => fence('lod1'), lod2: () => fence('lod2') }, sandbags: { lod2: sandbags },
  palm: { lod1: palm1, lod2: palm }, pine: { lod1: pine1, lod2: pine }, bush: { lod2: bush }, rock_a: { lod2: rockA }, rock_b: { lod2: rockB }, lamp: { lod2: lamp }, ramp: { lod2: ramp },
  soldier: { lod1: () => soldier('lod1'), lod2: () => soldier('lod2') }, buggy: { lod2: buggy },
  rifle: { lod2: rifle }, shotgun: { lod2: shotgun }, sniper: { lod2: sniper }, rocket: { lod2: rocket }, rocket_shell: { lod2: shell }, smg: { lod2: smg }, lmg: { lod2: lmg }, burst: { lod2: burst }, pistol: { lod2: pistol }, duck: { lod2: duck }, blower: { lod2: blower }, duck_shell: { lod2: duckling },
}
