import { Vox, hash, noise, type Side } from '../voxel.ts'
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
  const skin = (x: number, y: number, z: number) => (noise(Math.floor(z / 4) / 2.5, Math.floor(y / 5) / 2, x > 20 ? 1 : 7, 3) + (y < 8 ? 0.12 : 0) > 0.74 ? p.rust : p.redPaint)
  v.box(1, 1, 1, 40, 40, 94, skin)
  for (const s of ['left', 'right'] as const) {
    const f = v.side(s)
    for (let u = 5; u < 90; u += 8) f.box(u, 4, 0, 4, 34, 1, skin)
    f.box(28, 16, 0, 40, 13, 1, p.redPaint).text(30, 17, 0, 'ISLA 7', p.linen, 2)
    f.box(0, 0, -1, 96, 4, 2, p.iron).box(0, 38, -1, 96, 4, 2, p.redPaint)
    for (const u of [22, 66]) f.box(u, 1, 0, 8, 2, 1, p.rubber)
  }
  for (let z = 6; z < 92; z += 8) v.box(3, 41, z, 36, 1, 4, skin)
  for (const x of [0, 38]) for (const z of [0, 92]) { v.box(x, 0, z, 4, 42, 4, p.redPaint); for (const y of [0, 38]) v.box(x, y, z, 4, 4, 4, p.steel) }
  const F = v.side('front')
  F.box(4, 0, -1, 34, 4, 2, p.iron).box(4, 38, -1, 34, 4, 2, p.redPaint).box(20, 4, -1, 2, 34, 1, p.rubber)
  for (const u of [9, 16, 25, 32]) { F.box(u, 3, 0, 1, 36, 1, p.steelPale); for (const y of [8, 20, 32]) F.box(u - 1, y, 0, 3, 2, 1, p.steel) }
  F.box(11, 17, 0, 5, 1, 1, p.steelPale).box(26, 17, 0, 5, 1, 1, p.steelPale)
  F.box(5, 27, 0, 3, 5, 1, p.linen)
  const B = v.side('back')
  B.box(4, 0, -1, 34, 4, 2, p.iron).box(4, 38, -1, 34, 4, 2, p.redPaint)
  for (let y = 7; y < 36; y += 7) B.box(5, y, 0, 32, 3, 1, skin)
  return prop('container', v, { soft: 14, wear: 0, tol: 0.3 })
}

export function crate(): Part {
  const v = new Vox(22, 22, 22)
  v.box(1, 0, 1, 20, 21, 20, p.warmX)
  for (const s of SIDES) {
    const f = v.side(s)
    // Gaps between slats, then the frame and a brace
    for (const y of [6, 10, 14]) f.box(3, y, -1, 16, 1, 1, null).box(3, y, -2, 16, 1, 1, p.beam)
    for (let i = 3; i < 19; i++) f.box(i, i - 1, 0, 1, 3, 1, p.driftA)
    f.box(0, 0, 0, 22, 3, 1, p.driftB).box(0, 19, 0, 22, 3, 1, p.driftB).box(0, 0, 0, 3, 22, 1, p.driftB).box(19, 0, 0, 3, 22, 1, p.driftB)
    for (const u of [0, 18]) for (const y of [0, 18]) f.box(u, y, 0, 4, 4, 1, p.iron).set(u + (u ? 1 : 2), y + (y ? 1 : 2), 0, p.steelPale)
  }
  v.box(0, 21, 0, 22, 1, 22, p.driftB).box(3, 21, 3, 16, 1, 16, null)
  for (let z = 3; z < 19; z += 4) v.box(3, 20, z, 16, 1, 3, p.driftD).box(3, 20, z + 3, 16, 1, 1, null)
  for (const x of [0, 18]) for (const z of [0, 18]) v.box(x, 21, z, 4, 1, 4, p.iron)
  return prop('crate', v)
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
  v.box(0, 0, 0, 96, 35, 10, p.stoneSmall).box(8, 8, 1, 80, 27, 8, p.brick)
  for (const s of ['front', 'back'] as const) {
    const f = v.side(s)
    f.box(8, 8, 0, 80, 27, 1, null).box(8, 8, -1, 80, 27, 1, p.cream)
    chip(f, 8, 8, 80, 27, s.length, 0.36, 3)
  }
  // Tiled coping
  v.box(0, 35, 0, 96, 1, 10, p.tileDark)
  for (let x = 0; x < 96; x += 8) v.box(x, 36, 0, 7, 1, 10, p.tileFlat[(x / 8) % 3]!).box(x, 37, 2, 7, 1, 6, p.tileFlat[(x / 8) % 3]!)
  vine(v.side('front'), 62, 0, 22, 36, 21, 0.06)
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
  const v = new Vox(40, 56, 40)
  const lean = (y: number) => Math.sin((y / 48) * Math.PI) * 0.9
  for (let y = 0; y < 48; y++) v.cyl(1, 20 + lean(y), y, 20, (y < 3 ? 3 - y * 0.3 : 2.1) - (y > 30 ? 0.3 : 0) + (y % 5 === 0 ? 0.35 : 0), 1, y % 5 === 0 ? p.barkDark : p.bark)
  v.ellipsoid(20, 47, 20, 2.6, 2.6, 2.6, p.leafPale)
  for (const [x, z] of [[17.5, 19], [22, 18], [20, 22.6], [18, 22]] as const) v.ellipsoid(x, 45, z, 1.5, 1.5, 1.5, p.pineBark)
  for (let n = 0; n < 8; n++) {
    const high = n % 2, a = (n / 8) * Math.PI * 2 + hash(n, 1) * 0.25, len = high ? 15 : 19, c = Math.cos(a), s = Math.sin(a), m = high ? p.frondPale : n % 3 ? p.frond : p.frondDark
    for (let i = 0; i <= len * 2; i++) {
      const t = i / (len * 2), r = t * len, y = 48 + (high ? 8 : 5) * Math.sin(t * Math.PI * 0.62) - (high ? 6 : 13) * t ** 2.4
      const wide = 3.1 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.14)) * (Math.floor(r) % 2 ? 1 : 0.72)
      for (let k = -Math.ceil(wide); k <= Math.ceil(wide); k++) if (Math.abs(k) <= wide) v.set(20 + c * r - s * k, y - Math.abs(k) * 0.55, 20 + s * r + c * k, m)
    }
  }
  return prop('palm', v, { size: 0.125, wear: 0, soft: 3, tol: 0.36, dark: 0.45 })
}

/** Umbrella pine: bare leaning trunk, forked limbs, flat clouds of needles. */
export function pine(): Part {
  const v = new Vox(32, 60, 32)
  const at = (y: number) => 16 + Math.sin(y / 14) * 0.8
  for (let y = 0; y < 44; y++) v.cyl(1, at(y), y, 16, y < 2 ? 3.4 : y < 26 ? 2.4 : 1.9, 1, p.pineBark)
  const pads = [[9, 41, 12, 7.5, 3.4], [23.5, 44, 20, 8, 3.8], [14, 48, 22, 8.5, 3.8], [19, 50, 9.5, 8.4, 3.8], [16, 55, 16, 10, 4.2]] as const
  for (const [x, y, z] of pads) v.line([at(30), y - 13, 16], [x, y - 1, z], 1, p.pineBark)
  pads.forEach(([cx, cy, cz, r, h], n) => v.fill(0, cy - h, 0, 32, cy + h + 1, 32, (x, y, z) => {
    x = Math.floor(x / 2) * 2 + 1; z = Math.floor(z / 2) * 2 + 1
    const bump = noise(Math.floor(x / 3), Math.floor(y / 2), Math.floor(z / 3), n + 4) * 0.5
    const dy = (y - cy) / (y < cy ? h * 0.6 : h)
    return Math.hypot((x - cx) / r, dy, (z - cz) / r) < 0.76 + bump * 0.6
  }, (_x, y) => (y >= cy + 1 ? p.needlePale : y >= cy - 1 ? p.needle : p.needleDark)))
  return prop('pine', v, { size: 0.125, wear: 0, soft: 3, tol: 0.3, dark: 0.34 })
}

export function bush(): Part {
  const v = new Vox(18, 12, 18)
  blob(v, 8, 4, 9, 7, 5.4, p.leaf, 0, 3)
  blob(v, 13, 3.4, 12, 4.6, 4.4, p.leafPale, 0, 5)
  blob(v, 12, 4, 5, 4.4, 5, p.leafDark, 0, 6)
  v.box(-6, -6, -6, 30, 6, 30, null)
  for (let n = 0; n < 26; n++) {
    const x = Math.floor(hash(n, 1) * 18), z = Math.floor(hash(n, 2) * 18)
    for (let y = 11; y > 2; y--) if (v.has(x, y, z)) { v.set(x, y, z, p.bloom); break }
  }
  return prop('bush', v, { size: 0.1, wear: 0, tol: 0.18, soft: 2 })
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
  return prop(name, v, { size, wear: 0.5, tol: 0.22 })
}
export const rockA = () => boulder('rock_a', 34, 24, 30, 5, 0.1)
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
