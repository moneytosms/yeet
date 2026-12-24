// Jungle and what the last eruption left of it.
import { hash, noise, Vox, type Mat } from '../../voxel.ts'
import type { Part } from '../../glb.ts'
import * as p from '../../palette.ts'
import { B, char, far, grid, hot, model } from './kit.ts'

/** Broad flat crowns on a buttressed trunk, with creepers. */
export function jungleTree(): Part {
  const v = new Vox(32, 50, 32, 1), c = 16
  v.box(14, 0, 14, 5, 38, 5, p.pineBark)
  for (const [x, z, w, d] of [[11, 15, 11, 3], [15, 11, 3, 11]] as const) v.box(x, 0, z, w, 4, d, p.pineBark).box(x + (w > 5 ? 1 : 0), 4, z + (d > 5 ? 1 : 0), w - (w > 5 ? 2 : 0), 3, d - (d > 5 ? 2 : 0), p.pineBark)
  v.line([16, 26, 16], [25, 35, 13], 1, p.pineBark).line([16, 28, 16], [7, 38, 20], 1, p.pineBark)
  const crown = (x: number, y: number, z: number, r: number, h: number, seed: number, dark: Mat, light: Mat) => {
    const edge = (i: number, k: number, by: number) => Math.hypot(Math.floor(i / 2) * 2 + 1 - x, Math.floor(k / 2) * 2 + 1 - z) < r * by * (0.86 + noise(Math.floor(i / 2) / 2, seed, Math.floor(k / 2) / 2, 5) * 0.32)
    v.fill(0, y, 0, 32, y + 2, 32, (i, _j, k) => edge(i, k, 1), dark)
    v.fill(0, y + 2, 0, 32, y + 2 + h, 32, (i, _j, k) => edge(i, k, 0.82), light)
    v.fill(0, y + 2 + h, 0, 32, y + 3 + h, 32, (i, _j, k) => edge(i, k, 0.48), light)
  }
  crown(24, 32, 11, 8, 1, 1, p.leafC, p.leafA); crown(8, 36, 22, 8.5, 2, 2, p.leafC, p.leafA); crown(c, 41, 15, 14, 3, 3, p.leafC, p.leafA); crown(18, 46, 17, 8, 2, 4, p.leafA, p.leafB)
  for (let n = 0; n < 9; n++) {
    const a = hash(n, 1) * 6.3, x = Math.floor(c + Math.cos(a) * 9), z = Math.floor(c + Math.sin(a) * 9), len = 5 + Math.floor(hash(n, 2) * 10)
    v.box(x, 41 - len, z, 1, len, 1, n % 3 ? p.frondDark : p.frondPale)
    if (n % 3 === 0) v.box(x, 40 - len, z, 1, 1, 1, p.bloomFlat)
  }
  return model('jungle_tree', grid(v, 0.2, { dark: 0.45, tol: 0.45 }))
}

export function fern(): Part {
  const v = new Vox(20, 11, 20, 1), c = 10
  for (let n = 0; n < 9; n++) {
    const high = n % 3 === 0, a = (n / 9) * Math.PI * 2 + hash(n, 4) * 0.4, len = high ? 6 : 9.4, m = high ? p.frondPale : n % 2 ? p.frond : p.leafB
    for (let i = 0; i <= len * 2; i++) {
      const t = i / (len * 2), r = t * len, y = (high ? 10.4 : 7) * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) - (high ? 0 : 3.4) * t ** 3
      v.box(Math.floor(c + Math.cos(a) * r), Math.floor(y), Math.floor(c + Math.sin(a) * r), t > 0.2 && t < 0.85 ? 2 : 1, 1, t > 0.2 && t < 0.85 ? 2 : 1, m)
    }
  }
  return model('fern', grid(v, 0.1, { dark: 0.5, tol: 0.5 }))
}

export function deadTree(): Part {
  const v = new Vox(27, 48, 27, 1), c = 13
  v.box(11, 0, 11, 5, 26, 5, char).box(9, 0, 12, 9, 3, 3, char).box(12, 0, 9, 3, 3, 9, char).box(12, 26, 12, 3, 15, 3, char).box(13, 41, 13, 2, 7, 2, char)
  const arm = (y: number, x: number, z: number, up: number, tip: Mat) => {
    const X = c + x, Z = c + z, sx = Math.sign(x), sz = Math.sign(z)
    if (x) v.box(Math.min(c, X), y, 12, Math.abs(x) + 2, 2, 2, char)
    if (z) v.box(X, y, Math.min(c, Z), 2, 2, Math.abs(z) + 2, char)
    v.box(X, y, Z, 2, up, 2, char).box(X + sx, y + up - 2, Z + sz, 1, 4, 1, char).set(X + sx, y + up + 2, Z + sz, tip)
  }
  arm(20, 10, 0, 9, hot); arm(25, -9, 5, 8, char); arm(31, 3, -10, 7, hot); arm(16, -5, -7, 5, char); arm(36, -5, 0, 6, hot)
  v.box(12, 6, 15, 1, 8, 1, hot).box(13, 11, 15, 1, 6, 1, hot).box(15, 3, 13, 1, 7, 1, hot)
  return model('dead_tree', grid(v, 0.125, { dark: 0.45 }))
}

export const PLANTS: Record<string, () => Part> = { jungle_tree: jungleTree, fern, dead_tree: deadTree }
export const PLANTS_FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = {
  jungle_tree: { lod2: () => far('jungle_tree', [B(p.pineBark, 0, 0, 0, 0.95, 8, 0.95, 'Y'), B(p.leafC, 0, 8.1, -0.1, 6, 0.5, 4), B(p.leafA, 0, 8.2, -0.1, 4, 0.6, 5.8), B(p.leafB, 0.3, 8.8, 0.1, 3, 1.1, 2.8, 'y'), B(p.leafA, 1.5, 6.4, -1, 3.2, 0.6, 3)]) },
  fern: { lod2: () => far('fern', [B(p.frond, 0, 0, 0, 0.5, 0.7, 0.5)], [0, 1, 2, 3, 4, 5].map((n) => {
    const a = n * 1.047 + 0.3, x = Math.cos(a), z = Math.sin(a), y = n % 2 ? 1.1 : 0.7
    return { m: n % 2 ? p.frondPale : p.frond, pts: [[-z * 0.15, 0.35, x * 0.15], [x * 0.6 - z * 0.25, y, z * 0.6 + x * 0.25], [x * 0.95, y * 0.4, z * 0.9], [x * 0.6 + z * 0.25, y, z * 0.6 - x * 0.25]] }
  })) },
  dead_tree: { lod1: () => far('dead_tree', [B(char, 0, 0, 0, 0.6, 3.3, 0.6, 'Y'), B(char, 0, 3.3, 0, 0.35, 2.7, 0.35, 'y'), B(char, 0.75, 2.5, 0, 1.4, 0.25, 0.25), B(char, 1.35, 2.7, 0, 0.25, 1.2, 0.25), B(char, -0.6, 3.1, 0, 1.2, 0.25, 0.25), B(char, -1.1, 3.1, 0.6, 0.25, 1.1, 0.25), B(char, 0.4, 3.9, -0.6, 0.25, 0.25, 1.4), B(char, 0.4, 3.9, -1.25, 0.25, 1.1, 0.25)]), lod2: () => far('dead_tree', [B(char, 0, 0, 0, 0.6, 3.3, 0.6, 'Y'), B(char, 0, 3.3, 0, 0.35, 2.7, 0.35, 'y'), B(char, 0.75, 2.6, 0, 1.4, 0.25, 0.25), B(char, -0.65, 3.2, 0.6, 1.1, 0.25, 0.25), B(char, 0.4, 3.9, -0.7, 0.25, 0.8, 1.2)]) },
}
