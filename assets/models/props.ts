import { Vox, hash, noise, type Mat, type Side } from '../voxel.ts'
import type { Part } from '../glb.ts'
import * as p from '../palette.ts'
import { blob, chip, vine } from '../kit.ts'

const S = 0.0625
const SIDES: Side[] = ['front', 'back', 'left', 'right']
const LOOK = { ground: true, tol: 0.16, soft: 2.5, wear: 0.4 }
const prop = (name: string, vox: Vox, more: Partial<NonNullable<Part['grids']>[number]['opts']> = {}): Part => ({
  name, grids: [{ vox, opts: { size: S, origin: [vox.w / 2, 0, vox.d / 2], ...LOOK, ...more } }],
})

export function container(): Part {
  const v = new Vox(42, 42, 96)
  const skin = (x: number, y: number, z: number) => (noise(Math.floor(z / 12) / 1.2, Math.floor(y / 10), x > 20 ? 1 : 7, 3) + (y < 8 ? 0.12 : 0) > 0.74 ? p.rust : p.redPaint)
  v.box(1, 1, 1, 40, 40, 94, skin)
  for (const s of ['left', 'right'] as const) {
    const f = v.side(s)
    for (let u = 5; u < 90; u += 12) f.box(u, 4, 0, 7, 34, 1, skin)
    f.box(28, 16, 0, 40, 13, 1, p.redPaint).text(30, 17, 0, 'ISLA 7', p.linen, 2)
    f.box(0, 0, -1, 96, 4, 2, p.iron).box(0, 38, -1, 96, 4, 2, p.redPaint)
    for (const u of [22, 66]) f.box(u, 1, 0, 8, 2, 1, p.rubber)
  }
  for (let z = 6; z < 88; z += 14) v.box(3, 41, z, 36, 1, 9, skin)
  for (const x of [0, 38]) for (const z of [0, 92]) { v.box(x, 0, z, 4, 42, 4, p.redPaint); for (const y of [0, 38]) v.box(x, y, z, 4, 4, 4, p.steel) }
  const F = v.side('front')
  F.box(4, 0, -1, 34, 4, 2, p.iron).box(4, 38, -1, 34, 4, 2, p.redPaint).box(20, 4, -1, 2, 34, 1, p.rubber)
  for (const u of [9, 16, 25, 32]) { F.box(u, 3, 0, 1, 36, 1, p.steelPale); for (const y of [8, 32]) F.box(u - 1, y, 0, 3, 2, 1, p.steel) }
  F.box(11, 17, 0, 5, 1, 1, p.steelPale).box(26, 17, 0, 5, 1, 1, p.steelPale)
  F.box(5, 27, 0, 3, 5, 1, p.linen)
  const B = v.side('back')
  B.box(4, 0, -1, 34, 4, 2, p.iron).box(4, 38, -1, 34, 4, 2, p.redPaint)
  for (let y = 7; y < 36; y += 10) B.box(5, y, 0, 32, 6, 1, skin)
  return prop('container', v, { soft: 14, wear: 0, tol: 0.3 })
}

export function crate(): Part {
  const v = new Vox(22, 22, 22)
  v.box(1, 0, 1, 20, 21, 20, p.warmX)
  for (const s of SIDES) {
    const f = v.side(s)
    // Gaps between slats, then the frame and a brace
    for (const y of [7, 13]) f.box(3, y, -1, 16, 1, 1, null).box(3, y, -2, 16, 1, 1, p.beam)
    for (let i = 3; i < 19; i += 2) f.box(i, i - 1, 0, 2, 4, 1, p.driftA)
    f.box(0, 0, 0, 22, 3, 1, p.driftB).box(0, 19, 0, 22, 3, 1, p.driftB).box(0, 0, 0, 3, 22, 1, p.driftB).box(19, 0, 0, 3, 22, 1, p.driftB)
    for (const u of [0, 18]) for (const y of [0, 18]) f.box(u, y, 0, 4, 4, 1, p.iron).set(u + (u ? 1 : 2), y + (y ? 1 : 2), 0, p.steelPale)
  }
  v.box(0, 21, 0, 22, 1, 22, p.driftB).box(3, 21, 3, 16, 1, 16, null)
  for (let z = 3; z < 19; z += 6) v.box(3, 20, z, 16, 1, 5, p.driftD).box(3, 20, z + 5, 16, 1, 1, null)
  for (const x of [0, 18]) for (const z of [0, 18]) v.box(x, 21, z, 4, 1, 4, p.iron)
  return prop('crate', v, { wear: 0.25, soft: 6, tol: 0.3 })
}

export function barrel(): Part {
  const v = new Vox(13, 19, 13)
  const paint = (x: number, y: number, z: number) => (noise(x / 3, y / 5, z / 3, 6) + (y < 3 || y > 15 ? 0.13 : 0) > 0.72 ? p.rust : y > 6 && y < 12 ? p.linen : p.teal)
  v.cyl(1, 6.5, 0, 6.5, 6, 19, paint)
  for (const y of [0, 6, 12, 18]) v.cyl(1, 6.5, y, 6.5, 6.6, 1, y === 0 || y === 18 ? p.steel : p.tealDark)
  v.cyl(1, 6.5, 18, 6.5, 5.3, 1, null).cyl(1, 6.5, 17, 6.5, 5.3, 1, p.tealDark)
  v.box(8, 18, 6, 2, 1, 2, p.steelPale).box(3, 18, 4, 1, 1, 1, p.iron)
  return prop('barrel', v, { wear: 0.3 })
}

export function wall(): Part {
  const v = new Vox(96, 38, 10)
  v.box(0, 0, 0, 96, 35, 10, p.stoneBig).box(8, 8, 1, 80, 27, 8, p.brick)
  for (const s of ['front', 'back'] as const) {
    const f = v.side(s)
    f.box(8, 8, 0, 80, 27, 1, null).box(8, 8, -1, 80, 27, 1, p.cream)
    chip(f, 8, 8, 80, 27, s.length, 0.33, 4)
  }
  // Tiled coping
  v.box(0, 35, 0, 96, 1, 10, p.tileDark)
  for (let x = 0; x < 96; x += 12) v.box(x, 36, 0, 11, 1, 10, p.tileFlat[(x / 12) % 3]!).box(x, 37, 2, 11, 1, 6, p.tileFlat[(x / 12) % 3]!)
  vine(v.side('front'), 66, 0, 16, 34, 21, 0.03)
  return prop('wall', v, { wear: 0, soft: 5, tol: 0.3 })
}

export function fence(): Part {
  const v = new Vox(64, 18, 3)
  const tones = [p.driftA, p.driftB, p.driftC, p.driftD]
  v.box(0, 4, 1, 64, 2, 1, p.beamPale).box(0, 12, 1, 64, 2, 1, p.beamPale)
  for (let x = 1, n = 0; x < 62; x += 5, n++) {
    const h = 15 + Math.floor(hash(n, 4) * 3), m = tones[Math.floor(hash(n, 7) * 4)]!
    v.box(x, 0, 2, 3, h - 1, 1, m).box(x + 1, h - 1, 2, 1, 1, 1, m)
    v.set(x + 1, 5, 2, p.iron); v.set(x + 1, 13, 2, p.iron)
  }
  for (const x of [0, 30, 61]) v.box(x, 0, 0, 3, 17, 2, p.beam).box(x, 17, 0, 3, 1, 2, p.driftB)
  return prop('fence', v)
}

export function sandbags(): Part {
  const v = new Vox(48, 18, 16)
  // Plump bags: each layer of a bag is a rounded rectangle, narrower at the seams above and below.
  const inset = [1.6, 0.4, 0, 0, 0.6, 2]
  for (let row = 0; row < 3; row++) for (let n = 0, x = row % 2 ? -8 : 0; x < 48; x += 16, n++) {
    const x0 = Math.max(0, x), x1 = Math.min(48, x + 16), y = row * 6, m = p.sack[Math.floor(hash(n, row, 9) * 4)]!, bulge = row === 1 ? 0 : 0.8
    for (let j = 0; j < 6; j++) {
      const e = inset[j]!, r = 3
      v.fill(x0, y + j, 0, x1, y + j + 1, 16, (i, _y, k) => {
        const dx = Math.max(0, x0 + e + r - i, i - (x1 - e - r)), dz = Math.max(0, e + bulge + r - k, k - (16 - e - bulge - r))
        return Math.hypot(dx, dz) <= r
      }, m)
    }
    // Tied neck and a stitched seam
    for (const k of [0, 15]) if (x1 - x0 > 8) v.box(x0 + 3, y + 3, k, x1 - x0 - 6, 1, 1, (i, j, z) => (v.has(i, j, z) ? p.burlapDark : undefined))
  }
  v.box(2, 0, 3, 44, 17, 10, (x, j, z) => (v.has(x, j, z) ? undefined : p.burlapDark))
  return prop('sandbags', v, { wear: 0, dark: 0.3, tol: 0.2 })
}

export function palm(): Part {
  const trunk = new Vox(8, 48, 8, 4), T = 0.125
  const lean = (y: number) => Math.round(Math.sin((y / 48) * Math.PI) * 0.8)
  for (let y = 0; y < 48; y += 8) {
    const x = lean(y)
    trunk.box(2 + x, y, 2, 4, 8, 4, p.bark).box(1 + x, y, 2, 6, 1, 4, p.barkDark).box(2 + x, y, 1, 4, 1, 6, p.barkDark)
  }
  trunk.box(1, 0, 1, 6, 2, 6, p.barkDark).box(1, 44, 1, 3, 3, 3, p.pineBark).box(5, 44, 4, 3, 3, 3, p.pineBark).box(3, 45, 6, 2, 2, 2, p.pineBark)
  // Fronds on a coarser grid: broad leaf blades that arch out and hang at the tips.
  const v = new Vox(29, 16, 29, 2), c = 14.5
  for (let n = 0; n < 7; n++) {
    const high = n % 2, a = (n / 7) * Math.PI * 2 + 0.2 + hash(n, 1) * 0.2, len = high ? 10.5 : 13.6, m = high ? p.frondPale : n % 4 ? p.frond : p.frondDark
    for (let i = 0; i <= len * 3; i++) {
      const t = i / (len * 3), r = t * len, y = 8.5 + (high ? 5.6 : 3.4) * Math.sin(t * Math.PI * 0.62) - (high ? 4.4 : 9.4) * t ** 2.4
      const wide = t > 0.86 ? 0.4 : t > 0.2 ? 1.2 : 0.8
      for (let k = -1; k <= 1; k++) if (Math.abs(k) <= wide) v.set(c + Math.cos(a) * r - Math.sin(a) * k, y - (k && t > 0.3 ? 0.5 : 0), c + Math.sin(a) * r + Math.cos(a) * k, m)
    }
  }
  v.box(13, 7, 13, 3, 3, 3, p.frondPale)
  return {
    name: 'palm', grids: [
      { vox: trunk, opts: { ...LOOK, size: T, origin: [4, 0, 4], wear: 0, soft: 4, tol: 0.4, dark: 0.45 } },
      { vox: v, opts: { ...LOOK, size: 0.172, origin: [c, -25.6, c], ground: false, wear: 0, tol: 0.4, dark: 0.45, reach: 7, grad: [0.86, 1.06] } },
    ],
  }
}

/** Tall conifer: whorls of drooping branches, each smaller than the one below. */
export function pine(): Part {
  const v = new Vox(32, 60, 32)
  v.box(14, 0, 14, 4, 52, 4, p.pineBark).box(13, 0, 13, 6, 2, 6, p.pineBark)
  const tiers = [[12, 15.6], [22, 12.8], [31, 10], [40, 7.2], [48, 4.4]] as const
  tiers.forEach(([y0, r], n) => {
    const arms = r > 9 ? 7 : r > 5 ? 5 : 4, g = r > 12 ? 3 : r > 7 ? 2 : 1
    const layer = (y: number, h: number, scale: number, m: Mat, hole = 0) => v.fill(0, y, 0, 32, y + h, 32, (x, _y, z) => {
      const X = Math.floor((x - 16) / g) * g + g / 2, Z = Math.floor((z - 16) / g) * g + g / 2, a = Math.atan2(Z, X)
      const d = Math.hypot(X, Z) / (r * scale * (0.86 + 0.16 * Math.cos(a * arms + n * 1.9)))
      return d < 1 && d >= hole
    }, m)
    layer(y0, 2, 1, p.needleDark, 0.62)
    layer(y0 + 2, 3, 0.86, p.needle)
    layer(y0 + 5, 3, 0.56, p.needlePale)
  })
  v.box(15, 55, 15, 2, 5, 2, p.needlePale)
  return prop('pine', v, { size: 0.125, wear: 0, tol: 0.36, dark: 0.34 })
}

export function bush(): Part {
  const v = new Vox(14, 9, 14)
  blob(v, 6, 3, 7, 5.4, 4.4, p.frond, 0, 3)
  blob(v, 10, 2.6, 9.4, 3.6, 3.4, p.frondPale, 0, 5)
  blob(v, 9.4, 3, 4, 3.4, 3.9, p.frondDark, 0, 6)
  v.box(-6, -6, -6, 26, 6, 26, null)
  for (let n = 0; n < 16; n++) {
    const x = Math.floor(hash(n, 1) * 14), z = Math.floor(hash(n, 2) * 14)
    for (let y = 8; y > 2; y--) if (v.has(x, y, z)) { v.set(x, y, z, p.bloomFlat); break }
  }
  return prop('bush', v, { size: 0.128, wear: 0, tol: 0.3 })
}

/** Coastal rock: stacked ledges with chunky, broken outlines. */
function boulder(name: string, w: number, h: number, d: number, seed: number, size: number): Part {
  const v = new Vox(w, h, d)
  for (let y = 0, n = 0; y < h; n++) {
    const t = y / h, high = Math.min(h - y, 2 + Math.floor(hash(n, 1, seed) * 3)), grow = 1 - t ** 2 * 0.6 + (hash(n, 2, seed) - 0.5) * 0.07
    const ox = (hash(n, 3, seed) - 0.5) * w * 0.12 * t * 2, oz = (hash(n, 4, seed) - 0.5) * d * 0.12 * t * 2
    v.fill(0, y, 0, w, y + high, d, (x, _y, z) => {
      const X = Math.floor(x / 2) * 2 + 1, Z = Math.floor(z / 2) * 2 + 1
      const q = (Math.abs((X - w / 2 - ox) / (w / 2)) ** 2.5 + Math.abs((Z - d / 2 - oz) / (d / 2)) ** 2.5) ** (1 / 2.5)
      return q < grow * (0.84 + noise(X / 6, n * 0.35, Z / 6, seed) * 0.3)
    }, p.rockLayer)
    y += high
  }
  // Moss settles on level tops, grass gathers at the foot
  v.fill(0, 2, 0, w, h, d, (x, y, z) => !v.has(x | 0, (y | 0) + 1, z | 0) && v.has(x | 0, y | 0, z | 0) && noise(Math.floor(x / 2) / 2, Math.floor(y / 4), Math.floor(z / 2) / 2, seed) > 0.6, p.mossFlat)
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 8, seed) * 6.28, x = Math.round(w / 2 + Math.cos(a) * w * 0.47), z = Math.round(d / 2 + Math.sin(a) * d * 0.47)
    if (!v.has(x, 0, z) && x >= 0 && z >= 0 && x < w && z < d) v.box(x, 0, z, 1, 1 + Math.floor(hash(i, 9, seed) * 3), 1, p.frondPale)
  }
  return prop(name, v, { size, wear: 0.4, tol: 0.3 })
}
export const rockA = () => boulder('rock_a', 28, 20, 25, 5, 0.12)
export const rockB = () => boulder('rock_b', 24, 16, 21, 9, 0.075)

export function lamp(): Part {
  const v = new Vox(13, 80, 13)
  v.box(3, 0, 3, 7, 2, 7, p.stone).cyl(1, 6.5, 2, 6.5, 2.6, 8, p.iron).cyl(1, 6.5, 10, 6.5, 3, 1, p.tealDark)
  v.box(5, 11, 5, 3, 52, 3, p.tealDark)
  for (const y of [26, 58]) v.cyl(1, 6.5, y, 6.5, 2.6, 2, p.iron)
  // Lantern head
  v.box(1, 62, 6, 11, 1, 1, p.iron).box(6, 62, 1, 1, 1, 11, p.iron)
  v.box(2, 63, 2, 9, 1, 9, p.iron).box(3, 64, 3, 7, 9, 7, p.warmGlass)
  for (const x of [2, 10]) for (const z of [2, 10]) v.box(x, 63, z, 1, 11, 1, p.iron)
  v.box(1, 74, 1, 11, 1, 11, p.tealDark).box(2, 75, 2, 9, 1, 9, p.tealDark).box(4, 76, 4, 5, 1, 5, p.tealDark).box(6, 77, 6, 1, 3, 1, p.iron)
  return prop('lamp', v)
}

export function ramp(): Part {
  const v = new Vox(64, 40, 96)
  const edges = [96, 77, 58, 38, 19, 0]
  for (let n = 0; n < 5; n++) {
    const z0 = edges[n + 1]!, z1 = edges[n]!, h = (n + 1) * 8
    v.box(0, 0, z0, 64, h - 1, z1 - z0, p.stoneSmall)
    // Riser set back under a timber tread with an iron nosing
    v.box(3, h - 7, z1 - 1, 58, 5, 1, p.stoneDark)
    const tones = [p.driftA, p.driftB, p.driftC, p.driftD]
    for (let z = z0, k = 0; z < z1 - 2; z += 6, k++) v.box(3, h - 2, z, 58, 2, Math.min(5, z1 - 2 - z), tones[Math.floor(hash(n, k, 5) * 4)]!)
    v.box(3, h - 1, z1 - 2, 58, 1, 2, p.rust)
    for (const x of [0, 61]) v.box(x, 0, z0, 3, h, z1 - z0, p.stoneSmall)
  }
  vine(v.side('left'), 6, 0, 24, 30, 31, 0.05, -1)
  return prop('ramp', v, { soft: 3, wear: 0.3 })
}
