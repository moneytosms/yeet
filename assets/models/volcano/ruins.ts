// What the last people here built, to calm the mountain down. It did not work.
import { noise, Vox, type Face } from '../../voxel.ts'
import type { Part } from '../../glb.ts'
import { blend, type Block } from '../../solids.ts'
import * as p from '../../palette.ts'
import { vine } from '../../kit.ts'
import { B, basaltDark, D, far, grid, hot, hotter, model, mossy, ruin, ruinBig, ruinDark, ruinPale, SIDES, tint, twice } from './kit.ts'

const S = 0.125
/** Greenery on every level top, in clumps. */
const overgrow = (v: Vox, amount: number, seed: number, y0 = 1) => tint(v, 0, y0, 0, v.w, v.h - y0, v.d, mossy, (x, y, z) => !v.has(x, y + 1, z) && noise(Math.floor(x / 3) / 2, Math.floor(y / 4), Math.floor(z / 3) / 2, seed) < amount)
/** A key pattern along a wall. */
const frieze = (f: Face, u: number, y: number, w: number, d: number) => { for (let i = 0; i + 6 <= w; i += 7) f.box(u + i, y, d, 6, 1, 1, ruinDark).box(u + i, y + 1, d, 1, 3, 1, ruinDark).box(u + i, y + 3, d, 4, 1, 1, ruinDark).box(u + i + 3, y + 2, d, 1, 1, 1, ruinDark) }

export function ruinWall(): Part {
  const v = new Vox(48, 24, 8, 2)
  v.box(0, 0, 1, 24, 23, 6, ruin).box(24, 0, 1, 24, 10, 6, ruin)
  v.box(0, 0, 0, 48, 2, 8, ruin)
  for (const s of ['front', 'back'] as const) { const f = v.side(s), u = s === 'front' ? 0 : 24; f.box(u, 17, -1, 24, 5, 1, ruinPale); frieze(f, u + 2, 17, 21, -1) }
  // Broken where the low half starts
  for (const [x, h] of [[21, 5], [18, 2], [23, 9]] as const) v.box(x, 23 - h, 0, 3, h + 1, 8, null)
  for (const [x, w] of [[28, 5], [37, 6]] as const) v.box(x, 9, 1, w, 1, 6, null)
  v.box(24, 10, 2, 3, 2, 4, ruin).box(0, 23, 1, 9, 1, 6, ruin)
  overgrow(v, 0.42, 81)
  vine(v.side('front'), 1, 0, 9, 21, 82, 0.05, -1)
  return model('ruin_wall', grid(v, S))
}

export function ruinArch(): Part {
  const v = new Vox(56, 45, 14, 2)
  for (const x of [0, 42]) { v.box(x, 0, 1, 14, 32, 12, ruin).box(x, 0, 0, 14, 3, 14, ruin).box(x, 29, 0, 14, 3, 14, ruinPale) }
  v.box(0, 32, 1, 56, 11, 12, ruin).box(0, 41, 0, 56, 2, 14, ruinPale)
  // Stepped inside corners
  for (const [i, h] of [[0, 4], [2, 2]] as const) v.box(14 + i, 32 - h, 1, 2, h, 12, ruin).box(40 - i, 32 - h, 1, 2, h, 12, ruin)
  for (const s of ['front', 'back'] as const) {
    const f = v.side(s)
    frieze(f, 3, 35, 14, -1); frieze(f, 40, 35, 14, -1)
    // A small cross face over the way through
    f.box(21, 32, -1, 14, 11, 2, ruinPale).box(23, 37, 0, 3, 2, 1, basaltDark).box(30, 37, 0, 3, 2, 1, basaltDark).box(22, 40, 0, 4, 1, 1, ruinDark).box(26, 39, 0, 1, 1, 1, ruinDark).box(30, 40, 0, 4, 1, 1, ruinDark).box(29, 39, 0, 1, 1, 1, ruinDark).box(25, 34, 0, 6, 1, 1, basaltDark).box(24, 33, 0, 1, 1, 1, basaltDark).box(31, 33, 0, 1, 1, 1, basaltDark)
  }
  v.box(48, 41, 0, 8, 2, 14, null).box(4, 43, 3, 9, 2, 8, ruin).box(0, 41, 9, 5, 2, 5, null)
  overgrow(v, 0.45, 83)
  vine(v.side('front'), 43, 3, 11, 36, 84, 0.06, -1); vine(v.side('back'), 43, 5, 11, 30, 85, 0.05, -1)
  return model('ruin_arch', grid(v, S))
}

export function pillar(): Part {
  const v = new Vox(12, 35, 12, 2)
  v.box(0, 0, 0, 12, 3, 12, ruin).cyl(1, 6, 3, 6, 4.6, 27, ruinPale)
  for (const y of [9, 16, 23]) v.cyl(1, 6, y, 6, 4.6, 1, ruinDark)
  v.box(1, 29, 1, 10, 2, 10, ruin).box(0, 31, 0, 12, 3, 12, ruin).box(7, 32, 0, 5, 2, 6, null).box(2, 34, 5, 6, 1, 5, ruin)
  overgrow(v, 0.5, 86)
  vine(v.side('front'), 1, 3, 9, 24, 87, 0.05, -2)
  return model('pillar', grid(v, S))
}

/** Temple of the Loud God. The way through is its mouth. */
export function temple(): Part {
  // Lower tier: 14 steps up each end.
  const v = new Vox(80, 14, 48, 2)
  v.box(14, 0, 0, 52, 14, 48, ruinBig).box(34, 0, 0, 12, 11, 48, null)
  for (let n = 0; n < 14; n++) for (const x of [n * 2, 78 - n * 2]) if (x < 14 || x > 65) v.box(x, 0, 18, 2, 1, 12, ruin)
  for (const s of ['left', 'right'] as const) {
    const f = v.side(s)
    for (let n = 0; n < 14; n++) f.box(18, 0, -n * 2 - 1, 12, n + 1, 2, n & 1 ? ruin : ruinPale)
    // Low walls beside the flights
    for (const u of [16, 30]) for (let n = 0; n < 7; n++) f.box(u, 0, -n * 2 - 1, 2, n * 2 + 2 > 13 ? 14 : n * 2 + 1, 2, ruinBig)
  }
  for (const s of ['front', 'back'] as const) {
    const f = v.side(s)
    f.box(14, 12, 0, 52, 2, 1, ruinPale).box(14, 0, 0, 52, 1, 1, ruin).box(34, 0, -1, 12, 11, 3, null)
    frieze(f, 16, 5, 14, -1); frieze(f, 50, 5, 14, -1)
    // Lips and teeth of a very wide shout
    f.box(31, 0, 0, 3, 13, 1, ruinPale).box(46, 0, 0, 3, 13, 1, ruinPale).box(33, 11, 0, 14, 2, 1, ruinPale)
    for (const u of [35, 38, 42]) f.box(u, 10, -1, 2, 1, 1, p.linen)
  }
  for (const z of [10, 23, 36]) v.box(34, 6, z, 1, 2, 1, hot).box(45, 6, z, 1, 2, 1, hot)
  overgrow(v, 0.34, 91, 4)
  // Upper tiers.
  const t = new Vox(77, 37, 69, 2)
  t.box(0, 0, 0, 77, 16, 69, ruin).box(14, 16, 12, 48, 16, 45, ruin)
  for (const s of SIDES) {
    const f = t.side(s), mid = f.w / 2
    f.box(0, 13, 0, f.w, 3, 1, ruinPale)
    if (s === 'left' || s === 'right') { frieze(f, 6, 5, f.w - 12, 0); continue }
    // Eyes squeezed by the effort
    for (const q of [-1, 1]) {
      const at = (u: number, w: number) => Math.round(q < 0 ? mid - u - w : mid + u)
      f.box(at(5, 17), 1, 0, 17, 12, 1, ruinPale).box(at(8, 11), 3, 0, 11, 7, 1, ruinDark).box(at(10, 7), 4, 0, 7, 4, 2, hot).box(at(11, 3), 5, 1, 3, 2, 1, hotter)
      for (let i = 0; i < 17; i++) f.box(at(5 + i, 1), 9 + Math.round(i * 0.3), 1, 1, 3, 1, mossy)
    }
    f.box(Math.round(mid) - 3, 0, 0, 6, 9, 2, ruinPale)
    // A crown with a missing tooth
    f.box(16, 20, -12, 45, 8, 1, ruinPale); frieze(f, 18, 22, 42, -11)
  }
  for (const [x, z] of [[14, 12], [57, 12], [14, 52]] as const) t.box(x, 32, z, 5, 5, 5, ruinPale).box(x + 1, 37, z + 1, 3, 1, 3, hot)
  t.box(57, 32, 52, 5, 1, 5, ruinDark)
  t.box(14, 31, 12, 48, 1, 45, (x, _y, z) => ((Math.floor(x / 6) + Math.floor(z / 6)) % 5 === 0 ? ruinDark : undefined))
  overgrow(t, 0.33, 92)
  vine(t.side('left'), 40, 0, 20, 15, 93, 0.05); vine(t.side('right'), 6, 0, 20, 15, 94, 0.05)
  const low = grid(v, [0.275, 3.6 / 14, 0.25], { tol: 0.3 }), high = grid(t, [S, S, S], { ground: false })
  return model('temple', low, { ...high, opts: { ...high.opts, origin: [38.5, -3.6 / S, 34.5] } })
}

/** The Loud God, who cannot stand the noise either. */
export function idol(): Part {
  const v = new Vox(32, 48, 32, 1), F = v.side('front')
  v.box(1, 0, 2, 30, 5, 28, ruin).box(3, 5, 4, 26, 3, 24, ruinPale)
  v.box(5, 8, 5, 22, 32, 21, ruinBig).box(4, 38, 4, 24, 5, 23, ruinPale).box(7, 43, 7, 18, 5, 17, ruin).box(10, 43, 5, 12, 3, 20, ruin)
  // Hands clapped over both ears
  for (const s of ['left', 'right'] as const) { const f = v.side(s); f.box(9, 8, -5, 9, 16, 4, ruin).box(8, 20, -5, 13, 11, 5, ruinPale); for (const u of [8, 11, 14, 17]) f.box(u, 29, -5, 2, 5, 4, ruinPale) }
  F.box(8, 27, -5, 7, 6, 1, basaltDark).box(17, 27, -5, 7, 6, 1, basaltDark).box(10, 28, -5, 3, 3, 1, hot).box(19, 28, -5, 3, 3, 1, hot)
  for (let i = 0; i < 9; i++) F.box(7 + i, 36 - (i >> 1), -5, 1, 3, 3, mossy).box(24 - i, 36 - (i >> 1), -5, 1, 3, 3, mossy)
  F.box(13, 23, -5, 6, 8, 3, ruinPale)
  // Shouting, with a tongue
  F.box(8, 9, -5, 16, 13, 2, ruinPale).box(10, 11, -8, 12, 9, 6, null).box(10, 11, -9, 12, 9, 1, hot).box(12, 11, -8, 8, 2, 6, p.coral)
  for (const u of [11, 14, 17, 20]) F.box(u, 18, -4, 1, 2, 1, p.linen)
  overgrow(v, 0.36, 95, 4)
  vine(v.side('back'), 5, 5, 20, 34, 96, 0.04, -5)
  return model('idol', grid(v, S))
}

export const RUINS: Record<string, () => Part> = { ruin_wall: ruinWall, ruin_arch: ruinArch, pillar, temple, idol }

const stone = blend([ruin, mossy], [5, 1]), top = blend([ruin, mossy], [2, 1])
const templeFar = (steps: number): Block[] => [
  ...twice((s) => [B(stone, s * 4.33, 0, 0, 5.65, 3.6, 12, 'Y'), ...Array.from({ length: steps }, (_, n) => { const w = 3.85 / steps; return B(n & 1 ? ruinPale : ruin, s * (11 - w * (n + 0.5)), 0, 0, w, (3.6 / steps) * (n + 0.5), 3, s > 0 ? 'x' : 'X') })]),
  B(stone, 0, 2.85, 0, 3.1, 0.75, 12, 'Y'), B(top, 0, 3.55, 0, 14.3, 0.08, 12, 'yxXzZ'), B(stone, 0, 3.6, 0, 9.6, 2, 8.6, 'y'), B(stone, 0, 5.6, 0, 6, 2, 5.6, 'y'),
  ...twice((q) => { const f = q > 0 ? 'Z' as const : 'z' as const; return [D(ruinPale, f, 6, 0, 2.8, 4.4, 0.6), ...twice((s) => [D(ruinPale, f, 6, s * 2, 0, 0.8, 3), D(ruinPale, f, 4.3, s * 1.7, 3.7, 2.1, 1.5), D(hot, f, 4.34, s * 1.7, 4.1, 0.95, 0.6), D(mossy, f, 4.36, s * 1.8, 4.85, 2.1, 0.45)])] }),
  ...([[-2.7, -2.5], [2.7, -2.5], [-2.7, 2.5]] as const).map(([x, z]) => B(ruinPale, x, 7.6, z, 0.65, 0.65, 0.65, 'y')),
]
export const RUINS_FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = {
  ruin_wall: { lod2: () => far('ruin_wall', [B(stone, -1.65, 0, 0, 2.7, 2.9, 0.8), B(stone, 1.35, 0, 0, 3.3, 1.25, 0.8, 'x'), B(ruin, 0, 0, 0, 6, 0.25, 1), D(ruinPale, 'Z', 0.4, -1.65, 2.1, 2.7, 0.6), D(ruinPale, 'z', 0.4, -1.65, 2.1, 2.7, 0.6)]) },
  ruin_arch: { lod2: () => far('ruin_arch', [...twice((s) => [B(stone, s * 2.6, 0, 0, 1.75, 4, 1.55, 'Y')]), B(stone, 0, 4, 0, 7, 1.35, 1.6), B(top, -2.4, 5.35, 0, 1.2, 0.25, 1, 'y'), ...twice((q) => [D(ruinPale, q > 0 ? 'Z' : 'z', 0.82, 0, 4, 1.75, 1.35)])]) },
  pillar: { lod2: () => far('pillar', [B(ruin, 0, 0, 0, 1.5, 0.4, 1.5), B(blend([ruinPale, mossy], [4, 1]), 0, 0.4, 0, 1.05, 3.4, 1.05, 'yY'), B(top, 0, 3.8, 0, 1.5, 0.5, 1.5)]) },
  temple: { lod1: () => far('temple', templeFar(14)), lod2: () => far('temple', templeFar(5)) },
  idol: { lod2: () => far('idol', [B(ruin, 0, 0, 0, 3.8, 0.9, 3.5), B(stone, 0, 0.9, 0, 2.8, 4.5, 2.7, 'y'), B(ruin, 0, 5.4, 0, 2.2, 0.6, 2.2, 'y'), ...twice((s) => [B(ruinPale, s * 1.6, 1, 0.2, 0.6, 3.2, 1.6), D(hot, 'Z', 1.38, s * 0.6, 3.45, 0.7, 0.5), D(mossy, 'Z', 1.42, s * 0.65, 4.1, 1, 0.4)]), D(ruinPale, 'Z', 1.36, 0, 1.1, 2, 1.6), D(hot, 'Z', 1.42, 0, 1.4, 1.5, 1.1)]) },
}
