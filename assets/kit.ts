// Reusable architecture pieces, drawn on a wall face. Walls sit at depth -1 so trims can reach the nominal size at depth 0.
import { hash, noise, type Face, type Mat, type Paint, type Vox } from './voxel.ts'
import * as p from './palette.ts'

interface WindowOpts { frame?: Mat; shutter?: Mat; slat?: Mat; box?: boolean; bars?: boolean; arch?: boolean; lintel?: Mat }

/** Opening with glass, frame, sill and optional shutters, flower box and bars. u, y is the lower left of the glass. */
export function window(f: Face, u: number, y: number, w: number, h: number, o: WindowOpts = {}): void {
  const frame = o.frame ?? p.linen, mid = w >> 1
  f.box(u - 1, y - 1, -2, w + 2, h + 2, 2, null)
  f.box(u - 1, y - 1, -2, w + 2, h + 2, 1, frame)
  f.box(u, y, -2, w, h, 1, null)
  f.box(u, y, -3, w, h, 1, p.glass)
  if (w % 2) f.box(u + mid, y, -2, 1, h, 1, frame)
  else if (w > 5) f.box(u + mid - 1, y, -2, 2, h, 1, frame)
  if (h > 6) f.box(u, y + Math.round(h * 0.62), -2, w, 1, 1, frame)
  if (o.arch) for (const [i, j] of [[0, 1], [0, 2], [1, 1]] as const) { f.set(u + i, y + h - j, -2, frame); f.set(u + w - 1 - i, y + h - j, -2, frame) }
  f.box(u - 2, y - 2, -1, w + 4, 1, 3, p.stone)
  f.box(u - 2, y + h + 1, -1, w + 4, 2, 2, o.lintel ?? p.beamPale)
  if (o.shutter) {
    const s = Math.max(3, mid)
    for (const x of [u - 1 - s, u + w + 1]) {
      f.box(x, y - 1, -1, s, h + 2, 2, o.shutter)
      f.box(x + 1, y, 0, s - 2, h, 1, o.slat ?? o.shutter)
      f.box(x + 1, y + (h >> 1), 0, s - 2, 1, 1, o.shutter)
    }
  }
  if (o.bars) for (let i = 0; i < w; i += 2) f.box(u + i, y, -1, 1, h, 1, p.iron)
  if (o.box) flowerBox(f, u - 1, y - 4, w + 2)
}

export function flowerBox(f: Face, u: number, y: number, w: number): void {
  f.box(u, y, 0, w, 2, 3, p.terracotta)
  for (let i = 0; i < w; i++) for (let d = 0; d < 4; d++) {
    const t = 1 + Math.floor(noise(i / 2.2, d / 2, y, 5 + u) * 4)
    for (let j = 0; j < t; j++) f.set(u + i, y + 2 + j, d, hash(i, j, d, u) > 0.8 ? p.bloom : p.leaf)
    if (d === 3 && hash(i, 3, y, u) > 0.45) f.box(u + i, y + 2 - Math.floor(hash(i, 9, y, u) * 4), 3, 1, 3, 1, p.leaf)
  }
}

/** Striped cloth sloping out from the wall, with a scalloped edge and thin supports. y is the top. */
export function awning(f: Face, u: number, y: number, w: number, depth: number, cloth: Mat, alt: Mat = p.linen): void {
  const stripe = (i: number) => (Math.floor(i / 3) & 1 ? alt : cloth)
  const low = y - 1 - Math.floor((depth - 1) * 0.6)
  for (let i = 0; i < w; i++) {
    for (let d = 0; d < depth; d++) f.set(u + i, y - 1 - Math.floor(d * 0.6), d, stripe(i))
    f.box(u + i, low - (i % 3 === 1 ? 2 : 1), depth - 1, 1, 2, 1, stripe(i))
  }
  for (const i of [0, w - 1]) for (let d = 0; d < depth - 1; d++) f.set(u + i, low - 2 + Math.floor(d * 0.35), d, p.iron)
}

interface DoorOpts { leaf?: Mat; frame?: Mat; depth?: number; arch?: boolean }
export function door(f: Face, u: number, w: number, h: number, o: DoorOpts = {}): void {
  const D = o.depth ?? 3, frame = o.frame ?? p.stone, leaf = o.leaf ?? p.teal
  f.box(u - 2, 0, -D - 1, w + 4, h + 2, D + 2, frame)
  f.box(u, 0, -D, w, h, D + 1, null)
  f.box(u, 0, -D - 1, w, h, 1, leaf)
  const leaves = w > 9 ? 2 : 1, lw = Math.floor(w / leaves)
  for (let n = 0; n < leaves; n++) {
    const x = u + n * lw
    // Raised rails around sunken panels.
    f.box(x, 0, -D, lw, 2, 1, leaf).box(x, h - (o.arch ? 5 : 2), -D, lw, 2, 1, leaf).box(x, h >> 1, -D, lw, 1, 1, leaf)
    f.box(x, 0, -D, 1, h, 1, leaf).box(x + lw - 1, 0, -D, 1, h, 1, leaf)
    f.set(n ? x + 1 : x + lw - 2, (h >> 1) - 1, -D + 1, p.steelPale)
  }
  if (o.arch) for (const [i, j] of [[0, 1], [0, 2], [0, 3], [1, 1], [1, 2], [2, 1]] as const) for (let d = -D; d <= 0; d++) { f.set(u + i, h - j, d, frame); f.set(u + w - 1 - i, h - j, d, frame) }
}

/** Climbing plant: leans on noise so it reads as grown, not stamped. */
export function vine(f: Face, u: number, y: number, w: number, h: number, seed: number, flowers = 0.06, from = 0): void {
  for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) {
    const edge = 1 - Math.min(i, w - 1 - i) / (w / 2), top = j / h
    const n = noise(i / 4, j / 5, 1, seed) * 0.75 + noise(i / 2.6, j / 2.6, 2, seed) * 0.35
    if (n < 0.3 + edge * 0.22 + top * 0.22) continue
    const lift = n > 0.66 ? 2 : 1
    f.box(u + i, y + j, from, 2, 2, lift, p.leaf)
    if (hash(i, j, 0, seed) < flowers * 3) f.set(u + i + (j >> 1) % 2, y + j + 1, from + lift - 1, p.bloom)
  }
}

/** Leafy mass with a broken outline. */
export function blob(v: Vox, cx: number, cy: number, cz: number, r: number, ry: number, m: Paint, flowers = 0, seed = 1): void {
  v.fill(cx - r - 1, cy - ry - 1, cz - r - 1, cx + r + 2, cy + ry + 2, cz + r + 2, (x, y, z) =>
    Math.hypot((x - cx) / r, (y - cy) / ry, (z - cz) / r) < 0.72 + noise(x / 2.2, y / 2.2, z / 2.2, seed) * 0.5,
  (x, y, z) => (flowers && hash(x, y, z, seed) < flowers ? p.bloom : typeof m === 'function' ? m(x, y, z) : m))
}

export function pot(v: Vox, x: number, y: number, z: number, r: number, plant: Mat = p.leaf, flowers = 0.12): void {
  v.cyl(1, x, y, z, r - 0.4, r + 1, p.terracotta)
  v.cyl(1, x, y + Math.floor(r + 1), z, r + 0.3, 1, p.terracotta)
  blob(v, x, y + r * 2 + 2, z, r + 0.9, r + 1.4, plant, flowers, Math.round(x * 7 + z))
}

/** Wall lamp on a bracket. */
export function lantern(f: Face, u: number, y: number): void {
  f.box(u, y + 3, 0, 1, 1, 3, p.iron)
  f.box(u - 1, y - 1, 1, 3, 1, 3, p.iron).box(u - 1, y, 1, 3, 2, 3, p.warmGlass).box(u - 1, y + 2, 1, 3, 1, 3, p.iron)
}

/** Knocks plaster off in patches to show what is under it. */
export function chip(f: Face, u: number, y: number, w: number, h: number, seed: number, amount: number, grid = 1): void {
  for (let j = 0; j < h; j += grid) for (let i = 0; i < w; i += grid) {
    const n = noise((u + i) / 7, (y + j) / 5, 3, seed) * 0.8 + noise((u + i) / 2, (y + j) / 2, 4, seed) * 0.2
    const fade = Math.min(1, Math.min(i, w - 1 - i, h - 1 - j) / 4)
    if (n * (0.6 + 0.4 * fade) > 1 - amount) f.box(u + i, y + j, -1, grid, Math.min(grid, h - j), 1, null)
  }
}
