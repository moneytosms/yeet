// The mountain's own pieces: tunnels, lids, the angry face and loose rock.
import { noise, hash, Vox, type Mat } from '../../voxel.ts'
import type { Part } from '../../glb.ts'
import type { Block } from '../../solids.ts'
import { blend } from '../../solids.ts'
import * as p from '../../palette.ts'
import { lantern } from '../../kit.ts'
import { ash, B, basalt, basaltDark, basaltPale, COLUMN, D, far, grid, hot, hotter, model, mossy, rough, twice } from './kit.ts'

/** Mine tunnel along Z: rough rock, a timber frame and a lamp. */
export function tunnel(): Part {
  const v = new Vox(32, 24, 32, 1)
  v.box(0, 0, 0, 32, 24, 32, basalt).box(4, 0, 0, 24, 19, 32, null)
  for (let z = 0; z < 32; z += 4) for (let y = 0; y < 19; y += 4) for (const s of [0, 1]) if (rough(z + s * 50, y, 4, 21) > 0.52) v.box(s ? 28 : 3, y, z, 1, Math.min(4, 19 - y), 4, null)
  // Shoulders, out of reach of anybody's head.
  for (let z = 0; z < 32; z += 4) for (const s of [0, 1]) { const n = 1 + Math.round(rough(z, s * 9, 4, 5) * 2); v.box(s ? 28 - n : 4, 17, z, n, 2, 4, basalt).box(s ? 27 : 4, 15, z, 1, 2, 4, basalt) }
  for (let z = 0; z < 32; z += 4) for (let x = 8; x < 24; x += 4) if (rough(x, z, 4, 8) > 0.5) v.box(x, 19, z, 4, 1, 4, null)
  // A thread of heat low in one wall, and one across the ceiling.
  for (let z = 0; z < 32; z++) { const y = 3 + Math.round(noise(z / 7, 1, 1, 4) * 6); v.box(1, y, z, 3, 1, 1, null).set(2, y, z, hot) }
  for (let x = 6; x < 27; x++) { const z = 25 + Math.round(noise(x / 5, 2, 1, 7) * 5); v.box(x, 19, z, 1, 2, 1, null).set(x, 21, z, hot) }
  for (const z of [6]) {
    v.box(4, 0, z, 2, 17, 2, p.beamPale).box(26, 0, z, 2, 17, 2, p.beamPale).box(4, 17, z, 24, 2, 2, p.beam)
    v.box(6, 15, z, 2, 2, 2, p.beamPale).box(24, 15, z, 2, 2, 2, p.beamPale)
  }
  v.box(15, 15, 6, 2, 2, 2, p.iron).box(15, 14, 6, 2, 1, 2, p.warmGlass)
  return model('tunnel', grid(v, 0.25, { ground: false, dark: 0.42 }))
}

/** Lid over a hollow: cracked ceiling below, more mountain on top. */
export function cap(): Part {
  const v = new Vox(32, 24, 32, 1)
  v.box(0, 0, 0, 32, 23, 32, basalt).box(0, 23, 0, 32, 1, 32, ash)
  for (let z = 0; z < 32; z += 4) for (let x = 0; x < 32; x += 4) v.box(x, 0, z, 4, Math.round(rough(x, z, 4, 13) * 3.4), 4, null)
  for (let n = 0; n < 32; n++) {
    const z = 6 + Math.round(noise(n / 6, 3, 1, 11) * 14), x = 14 + Math.round(noise(n / 6, 4, 1, 12) * 12)
    v.box(n, 0, z, 1, 4, 1, null).set(n, 4, z, hot)
    if (n > 14) v.box(x, 0, n, 1, 4, 1, null).set(x, 4, n, hot)
  }
  return model('cap', grid(v, 0.25, { ground: false, dark: 0.42 }))
}

/** The mountain does not want visitors. */
export function mouth(): Part {
  const v = new Vox(64, 52, 16, 1), F = v.side('front')
  v.box(0, 0, 0, 64, 52, 14, basalt)
  // Craggy skin, in steps of a metre, thinner towards the outline.
  for (let u = 0; u < 64; u += 4) for (let y = 0; y < 52; y += 4) {
    const out = Math.round(rough(u, y, 4, 31) * 3)
    F.box(u, y, -2, 4, 4, out > 1 ? out - 1 : 1, out ? basalt : null)
  }
  for (const s of [0, 1]) for (let y = 34; y < 52; y += 3) { const n = Math.round(((y - 34) / 18) ** 2 * 7 + rough(y, s * 40, 3, 5) * 3); F.box(s ? 64 - n : 0, y, -15, n, 3, 16, null) }
  for (let u = 0; u < 64; u += 4) F.box(u, 52 - Math.round(rough(u, 3, 4, 9) * 3) - (Math.abs(u - 30) > 20 ? 1 : 0), -15, 4, 6, 16, null)
  // Cheeks and lips round the way in
  F.box(12, 0, 0, 5, 24, 1, basaltPale).box(47, 0, 0, 5, 24, 1, basaltPale).box(17, 19, 0, 30, 5, 1, basaltPale).box(14, 24, 0, 36, 2, 1, basaltPale)
  F.box(20, 0, -15, 24, 19, 17, null)
  for (const [u, h] of [[22, 4], [27, 3], [35, 5], [40, 3]] as const) F.box(u, 19 - h, -1, 3, h, 2, p.linen)
  F.box(31, 15, -1, 3, 4, 2, null)
  // Nose, breathing heat
  F.box(27, 27, -2, 10, 5, 3, basaltPale).box(29, 32, -2, 6, 6, 3, basaltPale)
  F.box(28, 27, 0, 3, 2, 1, hot).box(33, 27, 0, 3, 2, 1, hot)
  // Eyes under a heavy scowl
  for (const s of [0, 1]) {
    const at = (u: number, w: number) => (s ? 64 - u - w : u)
    F.box(at(9, 16), 29, -4, 16, 11, 6, null).box(at(9, 16), 29, -5, 16, 11, 1, hot).box(at(11, 12), 30, -4, 12, 8, 1, hotter).box(at(17, 5), 30, -4, 5, 6, 2, basaltDark)
    F.box(at(8, 18), 27, -3, 18, 2, 3, basaltPale)
    for (let i = 0; i < 22; i++) { const y = 43 - Math.round(i * 0.36); F.box(at(6 + i, 1), y - 3, -4, 1, 6, 5, basaltPale).box(at(6 + i, 1), y + 1 - (i >> 1) % 2, 0, 1, 4 + (i >> 1) % 2, 1, mossy) }
  }
  // One vein that throbs on the forehead
  for (let i = 0; i < 11; i++) F.box(40 + i, 44 + Math.round(noise(i / 3, 1, 1, 9) * 5), -1, 1, 2, 2, hot)
  lantern(F, 15, 11); lantern(F, 48, 11)
  return model('mouth', grid(v, 0.25))
}

/** Lava running down the inside of the crater, caught by ledges on its way. */
export function lavafall(): Part {
  const v = new Vox(18, 68, 16, 1), B = v.side('back')
  v.box(0, 0, 2, 18, 68, 14, basalt)
  for (let u = 0; u < 18; u += 3) for (let y = 0; y < 68; y += 4) if (rough(u, y, 3, 41) > 0.55) B.box(u, y, -2, 3, 4, 1, null)
  for (const y of [20, 44]) { B.box(0, y, -1, 18, 2, 2, basaltPale); for (let u = 0; u < 18; u += 3) B.box(u, y - 1 - Math.round(hash(u, y) * 2), -1, 3, 3, 1, basaltPale) }
  v.box(0, 67, 2, 18, 1, 14, ash)
  // The stream: broad at the lip, split round a rock, and dripping over each ledge.
  for (let y = 0; y < 68; y++) {
    const mid = 9 + Math.round((noise(1, y / 9, 1, 42) - 0.5) * 5), w = 2 + Math.round(noise(4, y / 7, 1, 43) * 2) + (y > 60 ? 2 : 0), ledge = y % 24 === 20 || y % 24 === 21
    B.box(mid - w, y, ledge && y < 46 ? 0 : -2, w * 2, 1, 1, hot).box(mid - 1, y, ledge && y < 46 ? 0 : -2, 2, 1, 1, hotter)
    if (y > 26 && y < 40) B.box(mid - 1, y, -2, 2, 1, 1, basaltDark)
  }
  B.box(4, 0, -1, 10, 3, 1, basaltPale).box(5, 2, -1, 8, 1, 1, hot)
  return model('lavafall', grid(v, 0.5, { ground: false }))
}

/** Hexagonal-ish columns seen from above as chipped squares. */
function column(v: Vox, x: number, z: number, w: number, h: number, n: number) {
  const m = COLUMN[Math.floor(hash(n, 1, 0, 51) * 4)]!
  v.box(x, 0, z, w, h, w, m)
  for (const [i, j] of [[0, 0], [w - 1, 0], [0, w - 1], [w - 1, w - 1]] as const) v.box(x + i, 0, z + j, 1, h, 1, null)
  v.box(x + 2, h - 1, z + 2, w - 4, 1, w - 4, basaltPale)
  for (let y = 5 + Math.floor(hash(n, 2, 0, 51) * 6); y < h - 2; y += 11) v.box(x, y, z, w, 1, w, (i, _y, k) => (v.has(i, y, k) ? basaltDark : undefined))
}

/** Four steps that wind up to a perch. */
export function basaltA(): Part {
  const v = new Vox(32, 45, 32, 2)
  const tops = [[16, 16, 11], [16, 0, 22], [0, 0, 34], [0, 16, 45]] as const
  v.box(1, 0, 1, 30, 9, 30, basaltDark)
  tops.forEach(([x, z, h], q) => { for (const [n, [i, j]] of ([[0, 0], [8, 0], [0, 8], [8, 8]] as const).entries()) column(v, x + i, z + j, 8, h - (n === q ? 0 : Math.floor(hash(n, q, 0, 52) * 2)), q * 4 + n) })
  for (const s of ['front', 'right'] as const) { const f = v.side(s); f.box(15, 0, -1, 2, 5, 1, hot).box(7, 0, -1, 2, 3, 1, hot) }
  return model('basalt_a', grid(v, 0.125))
}

/** A low clump, also used as stepping stones. */
export function basaltB(): Part {
  const v = new Vox(24, 12, 24, 2)
  v.box(2, 0, 2, 20, 9, 20, basaltDark)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) column(v, i * 8, j * 8, 8, 12 - Math.floor(hash(i, j, 0, 53) * 1.8), 20 + i * 3 + j)
  return model('basalt_b', grid(v, 0.125))
}

/** Spat out recently and still cross about it. */
export function emberRock(): Part {
  const w = 24, h = 15, d = 22, v = new Vox(w, h, d, 2)
  const inside = (x: number, y: number, z: number, shrink: number) => {
    const X = Math.floor(x / 3) * 3 + 1.5, Y = Math.floor(y / 3) * 3 + 1.5, Z = Math.floor(z / 3) * 3 + 1.5
    return (Math.abs((X - w / 2) / (w / 2)) ** 3 + Math.max(0, (Y - 3) / (h - 2)) ** 3 + Math.abs((Z - d / 2) / (d / 2)) ** 3) ** (1 / 3) < 0.9 + noise(X / 5, Y / 5, Z / 5, 61) * 0.26 - shrink
  }
  v.fill(0, 0, 0, w, h, d, (x, y, z) => inside(x, y, z, 0), basalt)
  const crack = (x: number, y: number, z: number) => Math.abs(noise(x / 9, y / 9, z / 9, 62) - 0.5) < 0.035
  v.fill(0, 0, 0, w, h, d, (x, y, z) => v.has(x | 0, y | 0, z | 0) && crack(x, y, z), hot)
  return model('ember_rock', grid(v, 0.125))
}

export const ROCK: Record<string, () => Part> = { tunnel, cap, mouth, lavafall, basalt_a: basaltA, basalt_b: basaltB, ember_rock: emberRock }

const rock = blend([basalt]), face: Mat = blend([basalt, basaltPale], [3, 1])
const brows = (s: 1 | -1): Block[] => [B(basaltPale, s * 4.2, 9.4, 1.85, 4, 1.1, 0.4, 'z'), B(basaltPale, s * 2.4, 8.9, 1.85, 2, 1.1, 0.4, 'z'), B(mossy, s * 4.6, 10.4, 1.85, 4, 0.8, 0.45, 'z')]
export const ROCK_FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = {
  tunnel: { lod2: () => far('tunnel', [...twice((s) => [B(rock, s * 3.5, 0, 0, 1, 6, 8)]), B(rock, 0, 4.75, 0, 6, 1.25, 8, 'xX')]) },
  cap: { lod2: () => far('cap', [B(rock, 0, 0.3, 0, 8, 5.4, 8, 'Y'), B(ash, 0, 5.7, 0, 8, 0.3, 8, 'y')]) },
  mouth: {
    lod2: () => far('mouth', [...twice((s) => [B(face, s * 5.4, 0, 0, 5.2, 12.8, 4, 'Y'), D(hot, 'Z', 2, s * 3.8, 7.3, 3.7, 1.9), D(mossy, 'Z', 2, s * 3.6, 9.4, 4.4, 0.8)]), B(face, 0, 4.75, 0, 5.6, 8.1, 4, 'xX'), D(basaltPale, 'Z', 2, 0, 4.75, 7.5, 1.3)]),
    lod1: () => far('mouth', [
      ...twice((s) => [B(face, s * 5.4, 0, -0.1, 5.2, 11.4, 3.7, 'Y'), B(basaltPale, s * 3.6, 0, 1.8, 1.2, 5, 0.4, 'z'), D(hot, 'Z', 1.8, s * 3.8, 7.3, 3.7, 1.9), D(basaltDark, 'Z', 1.84, s * 2.9, 7.5, 0.9, 1.4), ...brows(s)]),
      B(face, 0, 4.75, -0.1, 5.6, 8.1, 3.7, 'xX'), B(face, 0, 11.4, -0.1, 13.5, 1.5, 3.7, 'y'), B(basaltPale, 0, 4.75, 1.8, 7.5, 1.3, 0.4, 'z'), B(basaltPale, 0, 6.8, 1.8, 2.4, 2.6, 0.4, 'z'), D(hot, 'Z', 2, 0, 6.8, 1.8, 0.45), D(p.linen, 'Z', 2, -1.6, 3.9, 1.6, 0.9), D(p.linen, 'Z', 2, 2.4, 3.8, 1.8, 1),
    ]),
  },
  lavafall: { lod2: () => far('lavafall', [B(rock, 0, 0, 0.5, 9, 34, 7), B(basaltPale, 0, 10, -3.4, 9, 1, 1, 'Z'), B(basaltPale, 0, 22, -3.4, 9, 1, 1, 'Z'), D(hot, 'z', 3, 0, 0, 3.6, 30), D(hot, 'z', 3.04, 0, 30, 5.4, 4), D(hotter, 'z', 3.06, 0.2, 0, 1, 34), D(hot, 'z', 3.9, 0, 10, 3, 1), D(hot, 'z', 3.9, 0, 22, 3, 1)]) },
  basalt_a: { lod2: () => far('basalt_a', [B(COLUMN[0]!, 1, 0, 1, 2, 1.4, 2), B(COLUMN[1]!, 1, 0, -1, 2, 2.8, 2), B(COLUMN[2]!, -1, 0, -1, 2, 4.2, 2), B(COLUMN[3]!, -1, 0, 1, 2, 5.6, 2)]) },
  basalt_b: { lod1: () => far('basalt_b', [0, 1, 2].flatMap((i) => [0, 1].map((j) => B(COLUMN[(i * 2 + j) % 4]!, i - 1, 0, j * 1.5 - 0.75, 0.94, 1.5 - ((i + j * 2) % 3) * 0.07, 1.44)))), lod2: () => far('basalt_b', [B(COLUMN[1]!, 0, 0, 0, 2.9, 1.45, 2.9)]) },
  ember_rock: { lod2: () => far('ember_rock', [B(rock, 0, 0, 0, 2.9, 1.3, 2.6), B(rock, 0, 1.3, 0, 2, 0.55, 1.8, 'y'), D(hot, 'Z', 1.3, 0.3, 0.2, 0.25, 0.9), D(hot, 'X', 1.45, -0.2, 0.3, 0.25, 0.9)]) },
}
