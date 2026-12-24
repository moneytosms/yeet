// The mine, its runaway train, and the bridges.
import { B, blendMats, bone, dark, far, hash, iron, lampGlow, model, ore, plankDry, plankPale, rust, solidVox, tealDeep, tealFaded, timber, timberPale, Vox, type Part } from './lib.ts'

export function frame(): Part {
  const v = solidVox('mine_frame', () => timber)
  // Corner braces, wedges and a lamp.
  for (let i = 0; i < 6; i++) { v.box(4 + i, 27 + i, 1, 2, 2, 3, timberPale); v.box(v.w - 6 - i, 27 + i, 1, 2, 2, 3, timberPale) }
  v.box(20, 30, 1, 1, 4, 1, iron).box(19, 27, 0, 3, 1, 3, iron).box(19, 28, 0, 3, 2, 3, lampGlow).box(19, 30, 0, 3, 1, 3, iron)
  for (const x of [2, v.w - 5]) v.box(x, 0, 0, 3, 2, 5, iron)
  return model('mine_frame', v)
}

export function rail(): Part {
  const v = new Vox(32, 3, 128, 2)
  for (let z = 3; z < 128; z += 14) v.box(1 + Math.floor(hash(z) * 2), 0, z, 29, 1, 5, z % 28 < 14 ? timber : timberPale)
  for (const x of [6, 24]) v.box(x, 1, 0, 2, 2, 128, rust)
  return model('rail', v, { size: 0.0625, tol: 0.6 })
}

const TUB = (v: Vox, x: number, y: number, z: number) => {
  v.box(x, y, z, 24, 14, 38, rust).box(x + 2, y + 3, z + 2, 20, 11, 34, null)
  for (const k of [0, 18, 35]) v.box(x - 1, y, z + k, 26, 13, 3, iron)
  v.box(x + 2, y + 3, z + 3, 20, 11, 32, null)
  v.box(x - 1, y + 13, z - 1, 26, 2, 40, iron).box(x + 2, y + 13, z + 2, 20, 2, 34, null)
}
export function cart(): Part {
  const v = new Vox(28, 25, 41)
  TUB(v, 2, 7, 1)
  v.fill(4, 12, 3, 24, 25, 37, (x, y, z) => y < 18 + Math.sin(x * 0.5) * 2 + Math.cos(z * 0.35) * 2.5 + hash(x >> 1, z >> 1) * 2, ore)
  v.box(4, 4, 2, 20, 3, 36, timber)
  for (const z of [9, 31]) { v.box(1, 3, z, 26, 1, 1, iron); for (const x of [2, 23]) v.cyl(0, x, 3.5, z + 0.5, 3.5, 3, iron) }
  return model('cart', v, { size: 0.064, tol: 0.34, soft: 3 })
}
export function cartSpill(): Part {
  const v = new Vox(46, 23, 41)
  // On its side, open end to +X.
  v.box(2, 1, 1, 20, 20, 38, rust).box(8, 3, 3, 14, 16, 34, null)
  for (const z of [0, 19, 38]) v.box(1, 0, z, 21, 22, 2, iron)
  v.box(8, 3, 2, 14, 16, 36, null)
  for (const y of [4, 17]) for (const z of [6, 30]) v.cyl(0, 0, y, z + 0.5, 3.4, 2, iron)
  v.fill(6, 0, 3, 46, 16, 38, (x, y, z) => y < 13 - (x - 8) * 0.34 - Math.abs(z - 20) * 0.22 + hash(x >> 1, z >> 1, 3) * 3, ore)
  return model('cart_spill', v, { size: 0.064, tol: 0.34, soft: 3 })
}

export function loco(): Part {
  // Faces -Z: smokestack at the front, cab at the back.
  const v = new Vox(24, 30, 56), wheel = (z: number, r: number) => { for (const x of [1, 20]) { v.cyl(0, x, r, z, r, 3, iron); v.cyl(0, x === 1 ? 0.5 : 22, r, z, r * 0.45, 1, rust) } }
  v.box(3, 4, 2, 18, 3, 52, timber)
  v.cyl(2, 12, 12, 4, 6.6, 32, tealDeep)
  for (const z of [4, 14, 25, 34]) v.cyl(2, 12, 12, z, 7, 1, rust)
  v.cyl(2, 12, 12, 3, 5.4, 1, iron).box(9, 11, 1, 6, 2, 2, lampGlow)
  v.cyl(1, 12, 17, 9, 2.2, 6, iron).cyl(1, 12, 23, 9, 3.4, 4, iron).cyl(1, 12, 26, 9, 2.4, 1, dark)
  v.cyl(1, 12, 18, 20, 2.6, 4, rust).cyl(1, 12, 18, 29, 1.6, 3, bone)
  v.box(2, 7, 37, 20, 18, 17, tealFaded).box(4, 9, 39, 16, 16, 15, null).box(1, 25, 35, 22, 2, 20, rust).box(3, 27, 37, 18, 1, 16, rust)
  for (const x of [2, 21]) v.box(x, 15, 41, 1, 8, 9, null)
  v.box(6, 15, 37, 4, 6, 1, null).box(14, 15, 37, 4, 6, 1, null).box(4, 7, 40, 16, 6, 3, iron)
  wheel(10, 3.4); wheel(20, 3.4); wheel(31, 4.4); wheel(46, 4.4)
  // Cowcatcher
  for (let i = 0; i < 4; i++) v.box(3 + i, 3 - i, 3 - i, 18 - i * 2, 2, 2, rust)
  return model('loco', v, { tol: 0.28, soft: 3 })
}
export const locoFar1 = () => far('loco', [
  B(iron, 0, 0, 0, 2.7, 0.9, 6.8), B(tealDeep, 0, 0.8, -0.8, 1.6, 1.5, 4), B(iron, 0, 2.2, -2.3, 0.8, 1.25, 0.8), B(rust, 0, 2.2, -0.9, 0.6, 0.6, 0.6),
  B(tealFaded, 0, 0.9, 2.2, 2.5, 2.2, 2.1, 'Y'), B(rust, 0, 3.1, 2.1, 2.8, 0.4, 2.5), B(dark, 0, 1.9, 2.2, 2.56, 0.9, 1.1, 'yYzZ'),
])
export const locoFar2 = () => far('loco', [B(iron, 0, 0, 0, 2.7, 0.9, 6.8), B(tealDeep, 0, 0.8, -0.8, 1.7, 1.5, 4), B(iron, 0, 2.2, -2.3, 0.8, 1.2, 0.8), B(tealFaded, 0, 0.9, 2.2, 2.6, 2.6, 2.4)])

export function trestle(): Part {
  const v = solidVox('rail_bridge', (n) => (n ? timber : null)), Z = v.d
  // Stringers under a planked deck.
  for (const x of [4, 18, 32]) v.box(x, 88, 0, 4, 3, Z, timber)
  for (let z = 0; z < Z; z += 4) v.box(z % 8 ? 0 : 1, 91, z, v.w - (z % 8 ? 0 : 1), 2, 3, z % 12 ? plankPale : timberPale)
  v.box(1, 91, 0, v.w - 2, 1, Z, timber)
  // Cross braces on each leg pair, and along the bents.
  const mid = Z / 2 - 1
  for (const [a, b] of [[4, 44], [46, 86]] as const) { v.line([5, a, mid], [34, b, mid], 1, timberPale); v.line([34, a, mid], [5, b, mid], 1, timberPale) }
  for (const y of [44, 85]) v.box(2, y, mid, 36, 3, 3, timber)
  for (const x of [5, 34]) { v.line([x, 58, mid], [x, 87, 2], 1, timber); v.line([x, 58, mid], [x, 87, Z - 3], 1, timber) }
  // Low posts and one rope for a rail.
  for (const x of [0, v.w - 1]) for (const z of [6, 38]) v.box(x, 93, z, 1, 6, 1, timber)
  return model('rail_bridge', v, { tol: 0.4, soft: 6 })
}
export const trestleFar1 = () => far('rail_bridge', [
  B(plankPale, 0, 11.4, 0, 5, 0.24, 8), B(timber, 0, 11, 0, 4.2, 0.4, 8, 'Y'), ...[-1.75, 1.75].flatMap((x) => [B(timber, x, 0, 0, 0.5, 11, 0.5, 'Y')]), B(timber, 0, 5.5, 0, 4, 0.4, 0.4), B(timber, 0, 10.6, 0, 4, 0.4, 0.4),
  ...[-2.44, 2.44].flatMap((x) => [-3.2, 0.8].map((z) => B(timber, x, 11.6, z, 0.12, 0.75, 0.12, 'y'))),
])
export const trestleFar2 = () => far('rail_bridge', [B(plankPale, 0, 11.1, 0, 5, 0.9, 8), B(timber, -1.75, 0, 0, 0.5, 11.1, 0.5, 'Y'), B(timber, 1.75, 0, 0, 0.5, 11.1, 0.5, 'Y')])

const SAG = (z: number) => 1.6 * (Math.min(14, Math.floor(z / 1.5) + 1) / 14) ** 2
export function ropeHalf(): Part {
  const v = new Vox(24, 26, 168, 3)
  // Two loose planks on each solid step, none quite the same length.
  for (let n = 0; n < 42; n++) {
    const z = n * 4, y = Math.round((SAG((z + 1) / 8) + 0.3) * 8), l = Math.floor(hash(n, 1) * 2), r = Math.floor(hash(n, 2) * 2)
    v.box(1 + l, y - 1, z, 22 - l - r, 1, 3, [plankDry, plankPale, timberPale][Math.floor(hash(n, 3) * 3)]!)
  }
  // Ropes: two underfoot, two to hold, tied together now and then.
  for (let z = 0; z < 168; z++) {
    const y = Math.round((1.6 * (z / 168) ** 2 + 0.2) * 8)
    for (const x of [3, 20]) if (z % 4 === 3) v.set(x, y, z, timber)
    const hang = Math.round(1.6 - Math.sin(((z % 42) / 42) * Math.PI) * 1.6)
    for (const x of [0, 23]) { v.set(x, y + 6 + hang, z, bone); if (z % 14 === 6) v.box(x, y, z, 1, 6 + hang, 1, bone) }
  }
  for (const x of [0, 22]) v.box(x, 5, 164, 2, 21, 3, timber).box(x, 24, 164, 2, 1, 3, rust)
  return model('rope_half', v, { tol: 0.6, dark: 0.55, ground: false })
}
const ropeSteps = (n: number) => Array.from({ length: n }, (_, i) => { const d = 21 / n, z = (i + 0.5) * d, y = SAG(z); return B(blendMats, 0, y + 0.05, z - 10.5, 2.8, 0.25, d, 'zZ') })
const ropeLine = (n: number) => [-1.44, 1.44].flatMap((x) => Array.from({ length: n }, (_, i) => { const d = 21 / n, z = (i + 0.5) * d; return B(bone, x, 1.6 * (z / 21) ** 2 + 1.05, z - 10.5, 0.1, 0.12, d, 'zZ') }))
const ropePosts = [-1.38, 1.38].map((x) => B(timber, x, 0.7, 10.2, 0.25, 2.5, 0.35))
export const ropeFar1 = () => far('rope_half', [...ropeSteps(14), ...ropeLine(7), ...ropePosts])
export const ropeFar2 = () => far('rope_half', [...ropeSteps(4), ...ropePosts])

export const frameFar = () => far('mine_frame', [B(timber, -2.4, 0, 0, 0.4, 4.2, 0.4, 'Y'), B(timber, 2.4, 0, 0, 0.4, 4.2, 0.4, 'Y'), B(timber, 0, 4.2, 0, 5.4, 0.4, 0.6)])
export const railFar = () => far('rail', [B(iron, -0.72, 0.02, 0, 0.12, 0.17, 8, 'yzZ'), B(iron, 0.72, 0.02, 0, 0.12, 0.17, 8, 'yzZ'), ...[-3, -1, 1, 3].map((z) => B(timber, 0, 0, z, 1.88, 0.08, 0.4, 'xXzZ'))])
