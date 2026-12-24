// The six classes. Same joints and pivots as soldier.ts, on a finer grid: 40 voxels to 1.8 m.
// Faces -Z, so low z is the front, and +X is the right hand side. Each wears one joke with a straight face.
import { hash, noise, Vox, type Mat, type Paint } from '../voxel.ts'
import type { Part } from '../glb.ts'
import { blend } from '../solids.ts'
import * as p from '../palette.ts'

const S = 1.8 / 40, V = 1.8 / 32
const LOOK = { size: S, tol: 0.13, soft: 1.8, wear: 0.4, dark: 0.36, reach: 8, grad: [0.93, 1.04] as [number, number] }
type Side = 1 | -1
interface Figure { head(v: Vox): void; body(v: Vox): void; arm(v: Vox, side: Side): void; leg(v: Vox, x: number, side: Side): void }

/** Box with its four upright edges shaved. */
const block = (v: Vox, x: number, y: number, z: number, w: number, h: number, d: number, m: Paint) => {
  v.box(x, y, z, w, h, d, m)
  for (const i of [x, x + w - 1]) for (const k of [z, z + d - 1]) v.box(i, y, k, 1, h, 1, null)
}
/** Repaints what is already there. */
const over = (v: Vox, m: Mat): Paint => (x, y, z) => (v.has(x, y, z) ? m : undefined)

/** Eight-sided distance: flat facets instead of a noisy circle. */
const octo = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * 0.72)
/** Flat eight-sided slab centred on cx, cz. */
const slab = (v: Vox, cx: number, y: number, cz: number, r: number, h: number, m: Paint, inner = 0) =>
  v.fill(cx - r, y, cz - r, cx + r + 1, y + h, cz + r + 1, (x, _y, z) => { const d = octo(x - cx, z - cz); return d <= r && d > inner }, m)

function build(name: string, f: Figure): Part {
  const grid = (w: number, h: number, d: number, pad: number, origin: [number, number, number], draw: (v: Vox) => void) => {
    const v = new Vox(w, h, d, pad)
    draw(v)
    return [{ vox: v, opts: { ...LOOK, origin } }]
  }
  const leg = (s: Side): Part => ({ name: s > 0 ? 'leg_r' : 'leg_l', at: [s * 2.6 * V, 13 * V, 0], grids: grid(7, 17, 10, 5, [3.5, 16.25, 5], (v) => f.leg(v, s > 0 ? 1 : 0, s)) })
  const arm = (s: Side): Part => ({
    name: s > 0 ? 'arm_r' : 'arm_l', at: [s * 7.5 * V, 9 * V, 0], grids: grid(6, 16, 6, 6, [3, 15, 3], (v) => f.arm(v, s)),
    ...(s > 0 && { children: [{ name: 'hand', at: [0, -10.5 * V, -0.5 * V] as [number, number, number] }] }),
  })
  return {
    name, children: [
      { name: 'body', at: [0, 13 * V, 0], grids: grid(12, 14, 8, 16, [6, 0, 4], (v) => f.body(v)), children: [{ name: 'head', at: [0, 10 * V, 0], grids: grid(12, 13, 12, 13, [6, 0, 6], (v) => f.head(v)) }, arm(-1), arm(1)] },
      leg(-1), leg(1),
    ],
  }
}

// ---------- shared anatomy ----------

/** Skull with ears, nose, and eyes that have seen worse. */
function face(v: Vox, skin: Mat, brow: Mat, o: { lid?: boolean } = {}) {
  v.box(4, 0, 4, 4, 1, 4, skin)
  block(v, 1, 1, 1, 10, 8, 10, skin)
  v.box(2, 1, 1, 8, 1, 1, null)
  for (const x of [0, 11]) v.box(x, 4, 5, 1, 3, 2, skin)
  for (const x of [3, 7]) v.box(x, 4, 1, 2, 2, 1, p.eyeWhite).box(x === 3 ? 4 : 7, 4, 1, 1, 2, 1, p.eye)
  if (o.lid !== false) for (const x of [3, 7]) v.box(x, 6, 0, 2, 1, 1, brow)
  v.box(5, 3, 0, 2, 2, 1, skin)
}
/** Trouser leg from the hip to the boot top. */
function trouserLeg(v: Vox, x: number, m: Mat, dark: Mat, y = 6) {
  block(v, x, y, 2, 6, 15 - y, 7, m)
  v.box(x, 13, 3, 6, 4, 5, m).box(x, 10, 3, 6, 1, 5, dark).box(x, y, 3, 6, 1, 5, dark)
}
function boot(v: Vox, x: number, upper: Mat, sole: Mat, trim: Mat, high = 6) {
  v.box(x, 0, 0, 6, 1, 9, sole).box(x, 1, 1, 6, 2, 8, upper).box(x + 1, 1, 0, 4, 2, 1, upper)
  block(v, x, 3, 3, 6, high - 3, 6, upper)
  v.box(x + 1, 3, 2, 4, 1, 1, trim)
  for (let y = 4; y < high; y += 2) v.box(x + 1, y, 3, 4, 1, 1, trim)
}
/** Upper arm, forearm and fist. The fist sits where the hand node grips. */
function limb(v: Vox, side: Side, sleeve: Mat, cuff: Mat | null, skin: Mat, glove: Mat, o: { short?: number } = {}) {
  const from = o.short ?? 7
  block(v, 1, 4, 1, 4, 5, 4, skin)
  v.box(1, 4, 1, 4, 5, 4, skin)
  block(v, 0, from, 0, 6, 15 - from, 6, sleeve)
  v.box(1, 15, 1, 4, 1, 4, sleeve)
  if (cuff) block(v, 0, from, 0, 6, 1, 6, cuff)
  block(v, 0, 0, 0, 6, 4, 6, glove)
  v.box(side > 0 ? 0 : 5, 1, 0, 1, 2, 1, glove).box(1, 0, -1, 4, 3, 1, glove)
}

// ---------- trooper: regulation party hat ----------

const trooper: Figure = {
  leg(v, x, side) {
    trouserLeg(v, x, p.trousers, p.trousersDark)
    boot(v, x, p.leather, p.rubber, p.canvas)
    v.box(x + 1, 7, 1, 4, 4, 1, p.armour).box(x + 2, 8, 0, 2, 2, 1, p.armour).box(x, 8, 2, 6, 1, 7, over(v, p.strap))
    const out = side > 0 ? 7 : -1
    v.box(out, 10, 3, 1, 4, 4, side > 0 ? p.leather : p.pouch).box(out, side > 0 ? 14 : 13, 4, 1, 2, 2, side > 0 ? p.iron : p.strap)
  },
  arm(v, side) {
    limb(v, side, p.team, p.teamShade, p.skin, p.glove)
    const out = side > 0 ? 6 : -1
    // Shoulder plate with three stripes for services to dancing
    v.box(out, 11, 1, 1, 4, 4, p.armour).box(0, 16, 1, 6, 1, 4, p.armour)
    for (const y of [11, 13]) v.box(out + side, y, 2, 1, 1, 2, p.linen)
  },
  body(v) {
    v.box(0, 0, 1, 12, 3, 6, p.trousers).box(0, 2, 1, 12, 1, 6, p.strap).box(5, 2, 0, 2, 1, 1, p.steelPale)
    v.box(0, 3, 1, 12, 10, 6, p.team).box(1, 4, 0, 10, 7, 1, p.vest).box(1, 4, 7, 10, 7, 1, p.vest).box(0, 5, 1, 12, 3, 6, p.vest)
    // Pouches below, a bandolier of party poppers above
    for (const x of [1, 5, 9]) v.box(x, 3, -1, 2, 3, 1, p.pouch).box(x, 5, -1, 2, 1, 1, p.strap)
    for (let i = 0; i < 10; i++) v.box(1 + i, 11 - Math.floor(i * 0.55), -1, 1, 1, 1, p.strap)
    const pop = [p.redPaint, p.linen, p.teal, p.redPaint]
    for (let i = 0; i < 4; i++) { const x = 2 + i * 2, y = 10 - Math.floor(i * 1.15); v.box(x, y - 2, -2, 1, 3, 1, pop[i]!).set(x, y + 1, -2, p.rope) }
    v.box(2, 12, 0, 8, 2, 8, p.team).box(3, 13, 3, 6, 1, 4, null).box(3, 11, -1, 3, 2, 1, p.teamShade)
    // The field pack is gift wrapped, ribbon and all
    v.box(0, 1, 8, 12, 10, 5, p.paper).box(5, 1, 8, 2, 11, 6, over(v, p.team)).box(0, 5, 8, 12, 2, 5, over(v, p.team))
    v.box(5, 1, 12, 2, 10, 1, p.team).box(0, 5, 12, 12, 2, 1, p.team)
    v.box(5, 11, 9, 2, 2, 2, p.teamShade).box(1, 11, 9, 4, 3, 2, p.team).box(7, 11, 9, 4, 3, 2, p.team).box(2, 12, 9, 2, 1, 2, null).box(8, 12, 9, 2, 1, 2, null)
    v.box(3, 9, 13, 1, 2, 1, p.team).box(8, 8, 13, 1, 3, 1, p.team)
  },
  head(v) {
    face(v, p.skin, p.hair)
    v.box(1, 2, 7, 10, 5, 4, over(v, p.hair))
    // Party blower, held like a cigar
    v.box(6, 2, -1, 1, 1, 2, p.linen).box(6, 2, -3, 1, 1, 2, p.redPaint).box(6, 2, -5, 1, 1, 2, p.linen).box(6, 1, -7, 1, 3, 2, p.redPaint).box(6, 2, -6, 1, 1, 1, p.linen)
    // Steel helmet
    block(v, 0, 7, 0, 12, 3, 12, p.helmet)
    v.box(1, 7, -1, 10, 1, 1, p.helmet).box(0, 5, 7, 12, 2, 4, over(v, p.helmet)).box(1, 5, 11, 10, 2, 1, p.helmet)
    block(v, 1, 10, 1, 10, 1, 10, p.helmet)
    v.box(0, 8, 0, 12, 1, 12, over(v, p.strap))
    for (const x of [0, 11]) v.box(x, 2, 3, 1, 5, 1, p.strap)
    // The hat, worn exactly straight
    for (let y = 0; y < 10; y++) slab(v, 6, 11 + y, 6, 5.4 - Math.floor(y / 2) * 1.1, 1, y % 4 < 2 ? p.team : p.linen)
    v.box(5, 20, 4, 2, 4, 4, p.linen).box(4, 20, 5, 4, 4, 2, p.linen).box(4, 21, 4, 4, 2, 4, p.linen)
  },
}

// ---------- scout: water wings, goggles, flippers ----------

const scout: Figure = {
  leg(v, x, side) {
    // Bare shins, tube socks, running shoes
    block(v, x, 5, 3, 6, 7, 6, p.skinWarm)
    v.box(x, 4, 3, 6, 3, 6, p.sock).box(x, 5, 3, 6, 1, 6, p.team)
    for (const i of [x, x + 5]) for (const k of [3, 8]) v.box(i, 4, k, 1, 3, 1, null)
    v.box(x, 0, 0, 6, 1, 9, p.linen).box(x, 1, 1, 6, 2, 8, p.orange).box(x + 1, 1, 0, 4, 1, 1, p.orange).box(x, 3, 4, 6, 1, 5, p.orange).box(x + 1, 3, 3, 4, 1, 2, p.linen).box(side > 0 ? 7 : -1, 1, 3, 1, 1, 4, p.linen)
    // Shorts
    block(v, x, 10, 2, 6, 5, 7, p.team)
    v.box(x, 14, 3, 6, 3, 5, p.team).box(x, 10, 3, 6, 1, 5, p.teamShade).box(side > 0 ? 6 : 0, 10, 4, 1, 6, 2, p.linen)
  },
  arm(v, side) {
    limb(v, side, p.skinWarm, null, p.skinWarm, p.glove, { short: 8 })
    v.box(0, 4, 0, 6, 1, 6, over(v, p.linen))
    // Water wing: two fat rings and a valve
    for (const [y, r] of [[7, 4.2], [8, 5.1], [9, 5.1], [10, 4.4], [11, 5.1], [12, 5.1], [13, 4.2]] as const) v.cyl(1, 3, y, 3, r, 1, y === 10 ? p.teamShade : p.team)
    v.box(side > 0 ? 8 : -3, 11, 2, 1, 2, 2, p.linen)
    v.box(1, 14, 1, 4, 2, 4, p.skinWarm)
  },
  body(v) {
    block(v, 0, 0, 0, 12, 3, 8, p.team)
    v.box(1, 2, 0, 10, 1, 8, p.linen).box(5, 0, -1, 1, 2, 1, p.linen).box(6, 1, -1, 1, 1, 1, p.linen)
    v.box(0, 3, 1, 12, 9, 6, p.linen).box(1, 3, 0, 10, 8, 1, p.linen).box(1, 3, 7, 10, 8, 1, p.linen).box(1, 12, 1, 10, 1, 6, p.skinWarm)
    v.box(0, 3, 0, 2, 9, 8, over(v, p.team)).box(10, 3, 0, 2, 9, 8, over(v, p.team))
    // Race number on the chest
    v.box(2, 4, -1, 8, 7, 1, p.white)
    const two = ['111', '001', '111', '100', '111']
    two.forEach((r, j) => [...r].forEach((c, i) => { if (c === '1') v.box(3 + (2 - i), 9 - j, -1, 1, 1, 1, p.redPaint).box(6 + (2 - i), 9 - j, -1, 1, 1, 1, (_x, _y) => (j % 4 === 0 || i !== 1 ? p.redPaint : undefined)) }))
    // Whistle on a cord
    v.box(3, 11, -1, 1, 2, 1, p.strap).box(8, 11, -1, 1, 2, 1, p.strap)
    // Flippers crossed on the back like a pair of swords
    for (const s of [-1, 1]) for (let i = 0; i < 24; i++) {
      const w = i < 5 ? 3 : i < 9 ? 4 : i < 14 ? 5 : 6, cx = 6 + s * (i - 9) * 0.5, y = -3 + i, z = s > 0 ? 9 : 10
      for (let k = 0; k < w; k++) {
        const rib = k === 0 || k === w - 1
        v.box(Math.round(cx - w / 2) + k, y, z, 1, 1, 1, i < 6 ? p.rubber : rib ? p.linen : p.orange)
      }
      if (i < 5) v.box(Math.round(cx - 1.5), y, z + (s > 0 ? -1 : 1), 3, 1, 1, p.rubber)
    }
    v.box(1, 6, 8, 10, 2, 1, p.strap).box(4, 5, 11, 4, 3, 1, p.strap).box(5, 6, 12, 2, 1, 1, p.steelPale)
  },
  head(v) {
    face(v, p.skinWarm, p.hair, { lid: false })
    v.box(4, 2, 0, 4, 1, 1, p.lip)
    // Swim cap, tight, with one stripe
    block(v, 1, 7, 1, 10, 3, 10, p.team)
    v.box(1, 4, 7, 10, 3, 4, over(v, p.team)).box(2, 10, 2, 8, 1, 8, p.team).box(1, 6, 5, 10, 1, 6, over(v, p.team))
    v.box(5, 7, 1, 2, 4, 10, over(v, p.linen)).box(5, 4, 10, 2, 4, 1, p.linen)
    // Goggles, one size too large
    for (const x of [1, 6]) {
      v.box(x, 3, -1, 5, 4, 2, p.rubber).box(x + 1, 4, -2, 3, 2, 1, p.lens).box(x + 1, 3, -2, 3, 1, 1, p.rubber).box(x + 1, 6, -2, 3, 1, 1, p.rubber).box(x, 4, -2, 1, 2, 1, p.rubber).box(x + 4, 4, -2, 1, 2, 1, p.rubber)
    }
    v.box(1, 5, 1, 10, 1, 10, over(v, p.strap)).box(0, 5, 2, 1, 1, 8, p.strap).box(11, 5, 2, 1, 1, 8, p.strap).box(2, 5, 11, 8, 1, 1, p.strap)
    // Nose clip and snorkel
    v.box(4, 3, -1, 4, 1, 1, p.linen)
    v.box(4, 1, -1, 5, 1, 1, p.rubber).box(9, 1, -1, 3, 1, 1, p.orange).box(12, 1, -1, 2, 2, 3, p.orange).box(12, 3, 1, 2, 11, 2, p.orange).box(12, 11, 1, 2, 2, 2, p.linen).box(12, 14, 2, 2, 2, 2, p.orange)
  },
}

// ---------- sniper: a pot plant that breathes ----------

/** Clumps of leaves: 2-voxel cells, so the outline is broken but cheap. */
function foliage(v: Vox, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, seed: number, keep: (x: number, y: number, z: number) => boolean = () => true) {
  for (let z = Math.floor(cz - rz - 2); z < cz + rz + 2; z += 2) for (let y = Math.floor(cy - ry - 2); y < cy + ry + 2; y += 2) for (let x = Math.floor(cx - rx - 2); x < cx + rx + 2; x += 2) {
    const d = Math.hypot((x + 1 - cx) / rx, (y + 1 - cy) / ry, (z + 1 - cz) / rz)
    if (d > 0.74 + noise(x / 4, y / 4, z / 4, seed) * 0.46 || !keep(x + 1, y + 1, z + 1)) continue
    const n = noise(x / 5, y / 4, z / 5, seed + 3)
    v.box(x, y, z, 2, 2, 2, y > cy + ry * 0.45 || n > 0.66 ? p.leafB : n < 0.36 ? p.leafC : p.leafA)
  }
}
const sniper: Figure = {
  leg(v, x, side) {
    trouserLeg(v, x, p.duckCanvasDark, p.soil, 5)
    boot(v, x, p.barkDark, p.rubber, p.moss, 5)
    v.box(x + 1, 7, 1, 4, 3, 1, p.duckCanvas).box(side > 0 ? 7 : -1, 4, 4, 1, 3, 2, p.leafA).box(side > 0 ? 7 : -1, 6, 6, 1, 3, 1, p.leafB)
  },
  arm(v, side) {
    limb(v, side, p.team, p.teamShade, p.skinDeep, p.glove)
    const out = side > 0 ? 5 : -1
    v.box(out, 11, 0, 2, 4, 3, p.leafA).box(out, 13, 3, 2, 3, 3, p.leafC).box(1, 15, 1, 4, 2, 5, p.leafB).box(out, 9, 2, 2, 2, 2, p.leafB)
  },
  body(v) {
    v.box(1, 0, 1, 10, 13, 6, p.team).box(0, 5, 1, 12, 7, 6, p.team).box(5, 6, 0, 2, 6, 1, p.teamShade)
    v.box(2, 11, 0, 8, 2, 8, p.team).box(2, 7, 0, 2, 2, 1, p.leather).box(8, 7, 0, 2, 2, 1, p.leather)
    // Terracotta pot with a rolled rim, soil and spill
    slab(v, 6, -3, 4, 7, 3, p.potClay, 6); slab(v, 6, 0, 4, 8, 4, p.potClay); slab(v, 6, 4, 4, 9, 2, p.potClay); slab(v, 6, 5, 4, 8, 1, p.soil)
    v.box(1, 6, 1, 10, 5, 6, over(v, p.team))
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698 + 0.2, x = Math.round(6 + Math.cos(a) * 8.4 - 1), z = Math.round(4 + Math.sin(a) * 8.4 - 1), low = 2 + Math.floor(hash(i, 4) * 3)
      v.box(x, low, z, 2, 8 - low, 2, i % 3 ? p.leafA : p.leafB)
    }
    // Garden centre price tag, still on
    v.box(9, 2, -6, 1, 4, 1, p.rope).box(7, -3, -6, 5, 5, 1, p.linen).box(8, -1, -6, 3, 1, 1, p.redPaint).box(8, 0, -6, 1, 1, 1, p.redPaint)
    // Leaves down the back, tied with a ribbon
    foliage(v, 6, 9, 9, 6.4, 5.6, 3.4, 5, (_x, _y, z) => z > 7)
    v.box(-1, 8, 7, 14, 2, 8, over(v, p.team))
    v.box(4, 8, 12, 4, 2, 2, p.team).box(1, 7, 13, 3, 4, 1, p.team).box(8, 7, 13, 3, 4, 1, p.team).box(3, 4, 13, 2, 4, 1, p.teamShade).box(7, 3, 13, 2, 5, 1, p.teamShade)
  },
  head(v) {
    face(v, p.skinDeep, p.hair)
    v.box(1, 2, 1, 10, 2, 1, over(v, p.leafC)).box(2, 7, 1, 8, 1, 1, p.leafC)
    // A clipped bush with a letterbox to see through
    foliage(v, 6.4, 8, 7, 10.4, 7.6, 9.8, 11, (x, y, z) => !(z < 2.6 && y > 3 && y < 7.4 && x > 1.4 && x < 10.6) && y > 0 && !(z < -1 && y < 9))
    // One branch nobody clipped
    v.box(14, 10, 6, 6, 1, 1, p.bark).box(19, 10, 5, 1, 3, 1, p.bark).box(18, 11, 6, 3, 2, 2, p.leafB).box(15, 8, 7, 2, 2, 2, p.leafA)
    v.box(2, 7, -1, 8, 1, 2, p.leafC)
    for (const [x, y, z] of [[-3, 9, 3], [13, 12, 5], [5, 12, -2], [14, 5, 10], [-2, 12, 11], [9, 9, 16], [1, 6, 16], [18, 13, 6]] as const) v.box(x, y, z, 2, 2, 2, p.bloomFlat).set(x, y, z, p.linen)
    // A robin who has not noticed
    slab(v, 4, 16, 7, 4, 1, p.rope); slab(v, 4, 15, 7, 3, 1, p.barkDark)
    v.box(2, 17, 5, 4, 3, 5, p.feather).box(2, 17, 4, 4, 3, 1, p.orange).box(2, 20, 4, 4, 3, 4, p.feather).box(2, 20, 3, 4, 2, 1, p.orange).box(3, 21, 2, 2, 1, 1, p.iron)
    v.box(1, 21, 4, 6, 1, 1, p.eye).box(1, 18, 6, 6, 2, 3, p.duckCanvasDark).box(3, 19, 10, 2, 1, 2, p.feather).box(3, 20, 11, 2, 1, 2, p.feather).box(3, 17, 4, 2, 1, 1, p.linen)
  },
}

// ---------- heavy: the fridge, with a bowler hat ----------

const heavy: Figure = {
  leg(v) {
    const w = 7, o = 0
    block(v, o, 5, 1, w, 10, 8, p.trousersDark)
    v.box(o, 14, 2, w, 2, 6, p.trousersDark).box(o, 9, 2, w, 1, 6, p.strap)
    v.box(o, 0, 0, w, 1, 9, p.rubber).box(o, 1, 0, w, 3, 9, p.leather).box(o, 1, -1, w, 2, 1, p.steel).box(o, 4, 2, w, 2, 7, p.leather).box(o + 1, 4, 1, 5, 1, 1, p.canvas)
    v.box(o + 1, 7, 0, 5, 4, 1, p.steel).box(o + 2, 8, -1, 3, 2, 1, p.steel)
  },
  arm(v, side) {
    // The arm hangs further out than the joint, clear of the cabinet
    const x = side > 0 ? 1 : -2
    block(v, x, 8, -1, 7, 8, 8, p.team)
    v.box(x + 1, 16, 0, 5, 1, 6, p.team).box(x + 1, 8, -1, 5, 1, 8, p.teamShade)
    block(v, x + 1, 4, 0, 5, 5, 6, p.skinPale)
    v.box(side > 0 ? x + 6 : x, 5, 2, 1, 2, 2, over(v, p.tealDark))
    // Oven mitts, for barrel changes
    block(v, x, 0, -1, 7, 4, 8, p.mitt)
    v.box(x, 4, 0, 7, 1, 6, p.linen).box(side > 0 ? x - 1 : x + 7, 1, 0, 1, 3, 3, p.mitt)
  },
  body(v) {
    const X = -2, W = 16
    // Cabinet: cream below, team coloured freezer above, rounded shoulders
    v.box(X, -4, -2, W, 12, 12, p.enamel).box(X, 8, -2, W, 7, 12, p.enamelTeam)
    for (const x of [X, X + W - 1]) for (const z of [-2, 9]) v.box(x, -4, z, 1, 19, 1, null)
    v.box(X, 14, -2, 1, 1, 12, null).box(X + W - 1, 14, -2, 1, 1, 12, null).box(X, 14, -2, W, 1, 1, null).box(X, 14, 9, W, 1, 1, null)
    // Doors stand proud, with a dark seal between them
    v.box(X, 7, -2, W, 1, 2, p.rubber).box(X, -4, -2, W, 1, 1, p.rubber)
    v.box(X, -3, -3, W, 10, 1, p.enamel).box(X, 8, -3, W, 6, 1, p.enamelTeam)
    v.box(X + 2, 1, -5, 1, 5, 1, p.chrome).box(X + 2, 1, -4, 1, 1, 1, p.chrome).box(X + 2, 5, -4, 1, 1, 1, p.chrome).box(X + 2, 9, -5, 1, 4, 1, p.chrome).box(X + 2, 9, -4, 1, 1, 1, p.chrome).box(X + 2, 12, -4, 1, 1, 1, p.chrome)
    for (const y of [-2, 5, 11]) v.box(X + W, y, -3, 1, 2, 2, p.chrome)
    // Magnets, a shopping list, a brand badge
    v.box(7, 0, -4, 4, 5, 1, p.paper).box(8, 5, -4, 2, 1, 1, p.redPaint)
    for (const y of [1, 3]) v.box(8, y, -4, y === 3 ? 2 : 3, 1, 1, p.steel)
    v.box(3, 5, -4, 2, 1, 1, p.teal).box(3, -1, -4, 2, 1, 1, p.orange).box(4, 0, -4, 1, 1, 1, p.orange).box(8, 11, -4, 4, 1, 1, p.chrome)
    // Back: condenser coil, motor, and a lead that is not plugged in
    v.box(X + 1, -1, 10, W - 2, 14, 1, p.iron)
    for (let y = 0; y < 13; y += 2) v.box(X + 2, y, 11, W - 4, 1, 1, p.steel).box(y % 4 === 0 ? X + W - 3 : X + 2, y, 11, 1, 3, 1, p.steel)
    v.box(X + 2, -4, 10, 6, 3, 2, p.rubber).box(X + 10, -3, 10, 4, 2, 2, p.steelPale)
    v.box(11, -5, 11, 1, 4, 1, p.rubber).box(11, -5, 11, 1, 1, 4, p.rubber).box(11, -9, 14, 1, 5, 1, p.rubber).box(10, -12, 14, 3, 3, 1, p.linen).box(10, -13, 14, 1, 1, 1, p.steel).box(12, -13, 14, 1, 1, 1, p.steel)
  },
  head(v) {
    // A small head on a large appliance
    v.box(3, 0, 3, 6, 1, 6, p.skinPale)
    block(v, 2, 1, 2, 8, 7, 8, p.skinPale)
    v.box(1, 3, 5, 1, 2, 2, p.skinPale).box(10, 3, 5, 1, 2, 2, p.skinPale)
    for (const x of [3, 7]) v.box(x, 4, 2, 2, 1, 1, p.eyeWhite).box(x === 3 ? 4 : 7, 4, 2, 1, 1, 1, p.eye).box(x, 5, 1, 2, 1, 1, p.hairRed)
    v.box(5, 3, 1, 2, 2, 1, p.skinPale)
    // Moustache with its own opinion
    v.box(3, 2, 0, 6, 1, 2, p.hairRed).box(1, 2, 1, 2, 1, 1, p.hairRed).box(9, 2, 1, 2, 1, 1, p.hairRed).box(0, 3, 1, 1, 2, 1, p.hairRed).box(11, 3, 1, 1, 2, 1, p.hairRed).box(3, 1, 1, 6, 1, 1, p.hairRed).box(5, 1, 1, 2, 1, 1, p.lip)
    v.box(2, 3, 7, 8, 3, 3, over(v, p.hairRed)).box(2, 5, 4, 1, 1, 4, p.hairRed).box(9, 5, 4, 1, 1, 4, p.hairRed)
    // Bowler, two sizes too small, a touch off centre
    v.cyl(1, 6.5, 8, 6, 3.1, 1, p.bowler).cyl(1, 6.5, 9, 6, 2.2, 3, p.bowler).cyl(1, 6.5, 9, 6, 2.2, 1, p.team)
  },
}

// ---------- engineer: everything in the shed ----------

const engineer: Figure = {
  leg(v, x, side) {
    trouserLeg(v, x, p.duckCanvas, p.duckCanvasDark)
    boot(v, x, p.pack, p.rubber, p.strap)
    v.box(x, 1, 0, 6, 2, 2, p.steel).box(x, 7, 0, 6, 4, 2, p.rubber).box(x + 1, 8, -1, 4, 2, 1, p.iron)
    const out = side > 0 ? 7 : -1
    // Hammer loop on one side, ruler pocket on the other
    if (side > 0) v.box(out, 8, 4, 1, 6, 1, p.woodGrip).box(out, 13, 2, 1, 2, 5, p.steel)
    else v.box(out, 9, 3, 1, 3, 4, p.duckCanvas).box(out, 11, 4, 1, 4, 1, p.linen)
  },
  arm(v, side) {
    limb(v, side, p.team, p.teamShade, p.skinPale, p.glovePink, { short: 9 })
    // Washing-up gloves to the elbow, with a rolled cuff
    block(v, 0, 4, 0, 6, 4, 6, p.glovePink)
    v.box(-1, 7, 0, 8, 2, 6, p.glovePink).box(0, 7, -1, 6, 2, 8, p.glovePink)
    v.box(0, 9, 0, 6, 1, 6, over(v, p.skinPale))
  },
  body(v) {
    v.box(0, 0, 1, 12, 4, 6, p.duckCanvas).box(0, 4, 1, 12, 9, 6, p.team).box(1, 0, 0, 10, 3, 1, p.duckCanvas)
    // Bib, braces, pocket with a folding rule
    v.box(2, 4, 0, 8, 6, 1, p.duckCanvas).box(2, 4, 7, 8, 5, 1, p.duckCanvas).box(4, 6, -1, 4, 3, 1, p.duckCanvasDark).box(4, 8, -1, 1, 3, 1, p.orange).box(6, 8, -1, 1, 2, 1, p.steelPale)
    for (const x of [2, 8]) v.box(x, 9, 0, 2, 4, 1, p.duckCanvas).box(x, 10, -1, 2, 1, 1, p.chrome).box(x, 13, 0, 2, 1, 8, p.duckCanvas)
    // Tool belt
    v.box(-1, 2, 0, 14, 2, 8, over(v, p.leather)).box(0, 2, -1, 12, 1, 1, p.leather).box(5, 1, -2, 3, 3, 1, p.steel).box(0, 0, -2, 4, 3, 2, p.leather).box(9, 0, -2, 3, 3, 2, p.leather).box(1, 3, -2, 1, 3, 1, p.redPaint).box(3, 3, -2, 1, 2, 1, p.steelPale).box(10, 3, -2, 1, 3, 1, p.woodGrip)
    // The toolbox: far too wide, corners in steel, lid ajar
    v.box(-3, 0, 8, 18, 11, 7, p.toolbox).box(-3, 8, 8, 18, 1, 7, over(v, p.rubber))
    for (const x of [-3, 13]) for (const z of [8, 13]) for (const y of [0, 9]) v.box(x, y, z, 2, 2, 2, p.chrome)
    v.box(1, 6, 15, 2, 4, 1, p.chrome).box(9, 6, 15, 2, 4, 1, p.chrome).box(4, 3, 15, 4, 3, 1, p.linen).box(5, 4, 15, 2, 1, 1, p.redPaint)
    v.box(-1, 0, 15, 14, 1, 1, p.iron)
    // Handle, spanner, level and the plunger
    v.box(1, 11, 11, 1, 3, 1, p.steel).box(10, 11, 11, 1, 3, 1, p.steel).box(1, 14, 10, 10, 2, 3, p.woodGrip)
    v.box(-2, 11, 11, 2, 8, 1, p.chrome).box(-3, 18, 11, 4, 2, 1, p.chrome).box(-3, 20, 11, 1, 2, 1, p.chrome).box(0, 20, 11, 1, 2, 1, p.chrome)
    v.box(12, 11, 11, 2, 13, 2, p.woodGrip).cyl(1, 13, 24, 12, 1.7, 1, p.redPaint).cyl(1, 13, 25, 12, 2.6, 2, p.redPaint).cyl(1, 13, 27, 12, 3.3, 2, p.redPaint, 2.2)
  },
  head(v) {
    face(v, p.skinPale, p.hairGrey)
    // Beard you could lose a screw in
    v.box(1, 1, 0, 10, 3, 10, (x, y, z) => (z < 7 && !(x > 4 && x < 7 && y === 3 && z < 1) ? (v.has(x, y, z) || z === 0 ? p.hairGrey : undefined) : undefined))
    v.box(2, 0, 0, 8, 1, 3, p.hairGrey).box(3, -1, 0, 6, 1, 2, p.hairGrey).box(5, 2, -1, 2, 1, 1, p.lip).box(3, 3, -1, 6, 1, 1, p.hairGrey)
    v.box(1, 2, 7, 10, 5, 4, over(v, p.hairGrey))
    // Safety glasses
    v.box(2, 4, 0, 3, 2, 1, p.lens).box(7, 4, 0, 3, 2, 1, p.lens).box(5, 5, 0, 2, 1, 1, p.rubber).box(0, 5, 1, 1, 1, 6, p.rubber).box(11, 5, 1, 1, 1, 6, p.rubber)
    // Hard hat: full brim, ridge, lamp
    v.cyl(1, 6, 7, 6, 7.4, 1, p.team)
    block(v, 0, 8, 0, 12, 2, 12, p.team); block(v, 1, 10, 1, 10, 1, 10, p.team)
    v.box(2, 11, 2, 8, 1, 8, p.team).box(5, 8, 0, 2, 5, 12, (x, y, z) => (v.has(x, y - 1, z) ? p.teamShade : undefined))
    v.box(4, 8, -1, 4, 3, 1, p.iron).box(5, 8, -2, 2, 2, 1, p.warmGlass)
    // Pencil
    v.box(12, 6, 3, 1, 1, 5, p.orange).box(12, 6, 2, 1, 1, 1, p.eye)
  },
}

// ---------- medic: own patient ----------

const medic: Figure = {
  leg(v, x) {
    trouserLeg(v, x, p.scrubs, p.scrubs, 4)
    v.box(x, 0, 0, 6, 1, 9, p.linen).box(x, 1, 0, 6, 3, 9, p.linen).box(x + 1, 3, 0, 4, 1, 3, p.linen).box(x, 3, 0, 6, 1, 1, null).box(x + 1, 2, -1, 1, 1, 1, p.iron).box(x + 4, 2, -1, 1, 1, 1, p.iron)
    v.box(x + 1, 8, 1, 4, 2, 1, p.linen).box(x + 2, 8, 0, 2, 2, 1, p.skinWarm)
  },
  arm(v, side) {
    limb(v, side, p.team, p.linen, p.skinWarm, p.tealPale)
    const out = side > 0 ? 6 : -1
    v.box(0, 10, 0, 6, 4, 6, over(v, p.linen)).box(out, 11, 1, 1, 2, 4, p.medGreen).box(out, 10, 2, 1, 4, 2, p.medGreen)
  },
  body(v) {
    // Long coat, open at the front over scrubs
    v.box(0, 0, 1, 12, 13, 6, p.team).box(1, 0, 0, 10, 12, 1, p.team).box(1, 0, 7, 10, 12, 1, p.team)
    v.box(4, 0, 0, 4, 12, 1, p.scrubs).box(3, 8, -1, 1, 5, 1, p.linen).box(8, 8, -1, 1, 5, 1, p.linen).box(4, 6, -1, 1, 2, 1, p.linen).box(7, 6, -1, 1, 2, 1, p.linen)
    v.box(-1, -5, 0, 2, 7, 7, p.team).box(11, -5, 0, 2, 7, 7, p.team).box(1, -5, 7, 10, 7, 1, p.team).box(-1, -5, 7, 14, 1, 1, p.teamShade)
    // Stethoscope
    v.box(4, 8, -1, 1, 4, 1, p.rubber).box(7, 9, -1, 1, 3, 1, p.rubber).box(4, 7, -1, 1, 1, 1, p.chrome).box(3, 5, -1, 2, 2, 1, p.chrome).box(9, 4, -1, 2, 3, 1, p.linen).box(9, 6, -1, 1, 2, 1, p.redPaint)
    // The bag. It was issued to a horse
    v.box(-7, -4, 8, 16, 13, 8, p.bagGreen)
    for (const x of [-7, 8]) for (const z of [8, 15]) v.box(x, -4, z, 1, 13, 1, null)
    v.box(-7, 5, 8, 16, 4, 8, over(v, p.bagDark)).box(-7, 9, 9, 16, 1, 6, p.bagDark).box(-7, 4, 8, 16, 1, 9, (x, y, z) => (v.has(x, y, z) ? p.leather : undefined))
    v.box(-1, -3, 16, 4, 10, 1, p.linen).box(-4, 0, 16, 10, 4, 1, p.linen)
    v.box(-8, 0, 10, 1, 2, 4, p.linen).box(-8, -2, 11, 1, 6, 2, p.linen)
    v.box(-5, 10, 10, 3, 2, 3, p.linen).box(-1, 10, 11, 1, 4, 1, p.orange).box(1, 10, 11, 2, 3, 2, p.glass).box(1, 13, 11, 2, 1, 2, p.linen).box(4, 10, 11, 4, 2, 2, p.woodGrip)
    // Bandage that got away
    v.box(7, 5, 16, 2, 4, 1, p.linen).box(8, 0, 17, 2, 6, 1, p.linen).box(7, -8, 17, 2, 8, 1, p.linen).box(6, -11, 18, 2, 4, 1, p.linen)
    // Strap across the chest
    for (let i = 0; i < 12; i++) v.box(i, 1 + i, -1, 1, 2, 1, p.leather)
  },
  head(v) {
    face(v, p.skinWarm, p.hair)
    v.box(4, 2, 0, 4, 1, 1, p.lip).box(7, 2, -4, 1, 1, 4, p.mirror).box(7, 2, -4, 1, 1, 1, p.redPaint)
    // Hair in a bun, held with a pen
    v.box(1, 8, 1, 10, 2, 10, p.hair).box(2, 10, 2, 8, 1, 8, p.hair).box(1, 3, 6, 10, 5, 5, over(v, p.hair)).box(1, 7, 1, 3, 1, 1, p.hair)
    for (const [x, z] of [[1, 1], [10, 1], [1, 10], [10, 10]] as const) v.box(x, 8, z, 1, 2, 1, null)
    v.box(4, 10, 6, 4, 4, 4, p.hair).box(4, 13, 6, 1, 1, 1, null).box(2, 12, 7, 8, 1, 1, p.orange)
    // Head mirror and a plaster
    v.box(1, 8, 0, 10, 1, 1, p.strap).cyl(2, 6, 9.5, -1, 2.4, 1, p.chrome).box(5, 9, -1, 2, 1, 1, p.iron)
    v.box(9, 3, 0, 2, 1, 1, p.sand).box(8, 7, 0, 3, 1, 1, p.sand)
    // The cone: low in front, high behind, rim in team colour
    for (let z = -9; z < 22; z++) for (let x = -10; x < 22; x++) for (let y = 0; y < 13; y++) {
      const r = 6 + Math.floor(y / 2) * 1.5, d = octo(x + 0.5 - 6, z + 0.5 - 6), top = Math.round(2.6 + Math.max(0, Math.floor((z + 5) / 3) * 1.25))
      if (y > top || d > r || d <= r - 1.5 || v.has(x, y, z)) continue
      v.set(x, y, z, y >= top - 1 ? p.team : p.cone)
    }
    v.box(3, 0, 12, 6, 2, 1, p.linen)
  },
}

// ---------- far away: the joke, in two hundred triangles ----------

type B = [x: number, y: number, z: number, w: number, h: number, d: number, m: Mat, skip?: string]
interface Shape { head: B[]; body: B[]; sleeve: Mat; hand: Mat; leg: Mat; foot: Mat; wide?: number }
const FAR_SHAPES: Record<string, Shape> = {
  trooper: {
    sleeve: p.team, hand: blend([p.glove, p.skin], [2, 1]), leg: blend([p.trousers, p.strap, p.armour], [6, 1, 1]), foot: p.leather,
    head: [[1, 0, 1, 10, 7, 10, blend([p.skin, p.hair], [3, 1]), 'yY'], [0, 6.5, -0.5, 12, 4.3, 12.5, p.helmet], [1, 10.8, 1, 10, 2.4, 10, p.team, 'y'], [2.2, 13.2, 2.2, 7.6, 2.2, 7.6, p.linen, 'y'], [3.4, 15.4, 3.4, 5.2, 2.4, 5.2, p.team, 'y'], [4.4, 17.8, 4.4, 3.2, 2.2, 3.2, p.linen, 'yY'], [3.8, 20, 3.8, 4.4, 4, 4.4, p.linen]],
    body: [[0, 0, 1, 12, 13, 6, p.team, 'yz'], [0, 3, 0, 12, 8, 1, blend([p.vest, p.pouch]), 'ZyY'], [0, 0, 1, 12, 3, 0.2, p.trousers, 'ZyYxX'], [0, 1, 7, 12, 10, 6, p.paper, 'z'], [5, 1, 12.6, 2, 10, 0.7, p.team, 'z'], [0, 5, 12.6, 12, 2, 0.6, p.team, 'z'], [1, 11, 9, 10, 2.6, 2, p.team, 'y']],
  },
  scout: {
    sleeve: p.skinWarm, hand: p.glove, leg: blend([p.team, p.teamShade], [4, 1]), foot: p.orange,
    head: [[1, 0, 1, 10, 7, 10, p.skinWarm, 'yY'], [0.8, 6, 0.8, 10.4, 5, 10.4, p.team], [4.8, 6.5, 0.6, 2.4, 4.8, 10.8, p.linen, 'y'], [1, 3, -2, 10, 4, 3, p.rubber, 'Z'], [2, 4, -2.3, 3, 2, 0.4, p.lens, 'ZyYxX'], [7, 4, -2.3, 3, 2, 0.4, p.lens, 'ZyYxX'], [12, 1, 0, 2, 15, 2, p.orange]],
    body: [[0, 0, 0.5, 12, 12.6, 7, p.team, 'yz'], [2, 3, -0.4, 8, 8, 1, p.white, 'Zy'], [0, 0, 0.5, 12, 3, 0.2, p.team, 'ZyYxX'], [0, 10, 9, 3.5, 6, 1.2, p.orange, 'xX'], [-3, 14, 9, 4.5, 7, 1.2, p.orange, 'xX'], [8.5, 10, 9, 3.5, 6, 1.2, p.orange, 'xX'], [10.5, 14, 9, 4.5, 7, 1.2, p.orange, 'xX'], [3, 1, 8, 6, 9, 2.5, blend([p.rubber, p.orange], [2, 1]), 'z']],
  },
  sniper: {
    sleeve: blend([p.team]), hand: blend([p.glove, p.skinDeep], [2, 1]), leg: p.duckCanvasDark, foot: p.barkDark,
    head: [[-3.6, 1, -0.4, 20, 10, 16.4, p.leafA], [-1.6, 8, -2, 16, 7.4, 18, blend([p.leafB, p.leafA])], [16, 10, 5, 5, 3, 3, p.leafB, 'x'], [1.6, 4, -0.7, 8.8, 3, 0.4, blend([p.skinDeep, p.eye, p.eyeWhite], [2, 1, 1]), 'ZyYxX'], [-2.4, 11.5, -2.6, 2.4, 2.4, 2.4, p.bloomFlat, 'yZ'], [8, 9.5, 14.6, 2.4, 2.4, 2.4, p.bloomFlat, 'z'], [2, 15.4, 4, 4, 7.4, 6, p.feather, 'y'], [2, 17, 3, 4, 4.8, 1, p.orange, 'Z']],
    body: [[-2, -3, -4, 16, 7, 16, p.potClay, 'Y'], [-3, 4, -5, 18, 2, 18, p.potClay], [0, 6, 0.5, 12, 7, 6.5, p.team, 'y'], [0, 6, 7, 12, 7.5, 5, blend([p.leafA, p.leafC]), 'yz'], [-0.4, 8, 7, 12.8, 2, 5.5, p.team, 'z'], [7, -3, -5.4, 5, 5, 0.6, p.linen, 'ZY']],
  },
  heavy: {
    sleeve: p.team, hand: blend([p.mitt]), leg: p.trousersDark, foot: blend([p.leather, p.steel], [3, 1]), wide: 1,
    head: [[2, 0, 2, 8, 8, 8, blend([p.skinPale, p.hairRed], [5, 1]), 'y'], [0, 2, 0.6, 12, 1.6, 1.4, p.hairRed, 'Z'], [3.4, 8, 3, 6.2, 1, 6, p.bowler, 'y'], [4.4, 9, 4, 4.2, 3, 4, blend([p.bowler])]],
    body: [[-2, -4, -3, 16, 12, 13, p.enamel, 'Y'], [-2, 8, -3, 16, 7, 13, p.enamelTeam, 'y'], [-2, 7, -3.1, 16, 1, 13, p.rubber, 'yYZ'], [0, 1, -5, 1, 5, 2, p.chrome, 'Z'], [0, 9, -5, 1, 4, 2, p.chrome, 'Z'], [7, 0, -3.5, 4, 5, 0.6, p.paper, 'ZyY'], [-1, -1, 10, 14, 14, 1.4, blend([p.iron, p.steel], [3, 2]), 'z'], [10, -12, 14, 3, 3, 1, p.linen]],
  },
  engineer: {
    sleeve: p.team, hand: p.glovePink, leg: blend([p.duckCanvas, p.rubber], [4, 1]), foot: blend([p.pack, p.steel, p.rubber], [2, 1, 1]),
    head: [[1, 0, 1, 10, 7, 10, blend([p.skinPale, p.hairGrey], [2, 1]), 'yY'], [2, -1, -0.4, 8, 4.6, 2, p.hairGrey, 'Z'], [2, 4, -0.6, 8, 2, 1, p.lens, 'ZyY'], [-1, 7, -1, 14, 1, 14, p.team], [0.4, 8, 0.4, 11.2, 3.6, 11.2, p.team, 'y'], [4, 8, -1.4, 4, 3, 2, blend([p.warmGlass, p.iron], [2, 1]), 'Zy']],
    body: [[0, 0, 1, 12, 13, 6, p.team, 'yz'], [1, 0, 0, 10, 10, 1, p.duckCanvas, 'ZyY'], [-1, 1, -1, 14, 3, 9, p.leather, 'Zy'], [-3, 0, 8, 18, 11, 7, blend([p.toolbox, p.chrome], [6, 1])], [1, 12.4, 10, 10, 3, 3, p.woodGrip], [-3, 11, 11, 4, 11, 1, p.chrome, 'y'], [12, 11, 11, 2, 14, 2, p.woodGrip, 'yY'], [10, 25, 9, 6, 4, 6, p.redPaint]],
  },
  medic: {
    sleeve: blend([p.team]), hand: p.tealPale, leg: p.scrubs, foot: p.linen,
    head: [[1, 0, 1, 10, 8, 10, blend([p.skinWarm, p.hair], [3, 1]), 'yY'], [1, 8, 1, 10, 3, 10, p.hair, 'y'], [4, 8, -1.4, 4.4, 4, 1.4, p.chrome, 'Z'], [-1, 0, -1.5, 14, 3.6, 15, p.cone], [-3.4, 3.4, 5, 18.8, 4, 11, p.cone], [-5, 7, 8.6, 22, 3.6, 9.4, p.cone], [-5.2, 10.4, 9.6, 22.4, 1.6, 9, p.team]],
    body: [[-0.6, -5, 0.6, 13.2, 18, 7.4, p.team, 'Z'], [4, 0, 0, 4, 12, 0.7, p.scrubs, 'ZyY'], [-7, -4, 8, 16, 14, 8, blend([p.bagGreen, p.bagDark], [2, 1])], [-1, -3, 16, 4, 10, 0.6, p.linen, 'z'], [-4, 0, 16, 10, 4, 0.7, p.linen, 'z'], [7, -10, 16.4, 2, 18, 0.7, p.linen, 'z']],
  },
}
function farShape(name: string, f: Shape): Part {
  const solid = (blocks: B[], origin: [number, number, number]) => ({ unit: S, origin, blocks })
  const leg = (s: Side): Part => ({
    name: s > 0 ? 'leg_r' : 'leg_l', at: [s * 2.6 * V, 13 * V, 0],
    solids: solid([[s > 0 ? 1 : 0, 4.5, 2, 6, 12.5, 7, f.leg, 'yY'], [s > 0 ? 1 : 0, 0, 0, 6, 4.5, 9, f.foot]], [3.5, 16.25, 5]),
  })
  const arm = (s: Side): Part => {
    const x = f.wide ? (s > 0 ? 1 : -2) : 0, w = f.wide ? 7 : 6
    const wing: B[] = name === 'soldier_scout' ? [[-1.6, 7, -1.6, 9.2, 3, 9.2, p.team], [-1.6, 10.6, -1.6, 9.2, 3, 9.2, p.team]] : []
    return {
      name: s > 0 ? 'arm_r' : 'arm_l', at: [s * 7.5 * V, 9 * V, 0],
      solids: solid([[x, 7, 0, w, 9, 6, f.sleeve, wing.length ? 'y' : ''], [x, 0, -0.5, w, 7, 6.5, f.hand, 'Y'], ...wing], [3, 15, 3]),
      ...(s > 0 && { children: [{ name: 'hand', at: [0, -10.5 * V, -0.5 * V] as [number, number, number] }] }),
    }
  }
  return {
    name, children: [
      { name: 'body', at: [0, 13 * V, 0], solids: solid(f.body, [6, 0, 4]), children: [{ name: 'head', at: [0, 10 * V, 0], solids: solid(f.head, [6, 0, 6]) }, arm(-1), arm(1)] },
      leg(-1), leg(1),
    ],
  }
}

const FIGURES: Record<string, Figure> = { trooper, scout, sniper, heavy, engineer, medic }
const each = <T>(f: (n: string) => T): Record<string, T> => Object.fromEntries(Object.keys(FIGURES).map((n) => [`soldier_${n}`, f(n)]))
export const CLASSES = each((n) => () => build(`soldier_${n}`, FIGURES[n]!))
export const CLASS_FAR = each((n) => ({ lod2: () => farShape(`soldier_${n}`, FAR_SHAPES[n]!) }))
