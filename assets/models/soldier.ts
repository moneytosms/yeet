import { Vox, type Paint } from '../voxel.ts'
import type { Part } from '../glb.ts'
import * as p from '../palette.ts'

// 32 voxels tall. Faces -Z, so low z is the front, and +X is the right hand side.
const S = 1.8 / 32
const LOOK = { size: S, tol: 0.09, soft: 1.3, wear: 0.4, dark: 0.36, reach: 7, grad: [0.92, 1.04] as [number, number] }
const HIP = 13, SHOULDER = 22, NECK = 23

/** Rounded limb block: a box with its four long edges shaved. */
const block = (v: Vox, x: number, y: number, z: number, w: number, h: number, d: number, m: Paint) => {
  v.box(x, y, z, w, h, d, m)
  for (const i of [x, x + w - 1]) for (const k of [z, z + d - 1]) v.box(i, y, k, 1, h, 1, null)
}

function leg(side: 1 | -1): Part {
  // The column nearest the other leg stays empty, so the stance reads as two legs.
  const v = new Vox(6, 14, 8, 4), x = side > 0 ? 1 : 0, out = side > 0 ? 6 : -1
  block(v, x, 6, 1, 5, 7, 6, p.trousers)
  v.box(0, 11, 2, 6, 2, 4, p.trousers).box(x, 5, 2, 5, 2, 4, p.trousers).box(x + 1, 5, 1, 3, 1, 6, p.trousers).box(x, 9, 2, 5, 1, 4, p.trousersDark)
  // Boot: sole, toe cap, laces, cuff
  v.box(x, 0, 0, 5, 1, 7, p.rubber).box(x, 1, 1, 5, 2, 6, p.leather).box(x + 1, 1, 0, 3, 2, 1, p.leather).box(x, 3, 3, 5, 2, 4, p.leather).box(x + 1, 3, 2, 3, 1, 1, p.canvas).box(x + 1, 4, 2, 3, 1, 1, p.leather)
  // Knee pad and thigh rig
  v.box(x + 1, 6, 0, 3, 3, 1, p.armour).box(x, 7, 1, 5, 1, 5, p.strap).box(x + 2, 7, -1, 1, 1, 1, p.armour)
  v.box(x, 11, 1, 5, 1, 6, p.strap)
  if (side > 0) v.box(out, 8, 2, 1, 4, 3, p.leather).box(out, 11, 3, 1, 3, 1, p.iron)
  else v.box(out, 8, 2, 1, 4, 4, p.pouch).box(out, 11, 2, 1, 1, 4, p.strap)
  return { name: side > 0 ? 'leg_r' : 'leg_l', at: [side * 2.6 * S, HIP * S, 0], grids: [{ vox: v, opts: { ...LOOK, origin: [3, 13, 4] } }] }
}

function arm(side: 1 | -1): Part {
  const v = new Vox(5, 13, 5, 4), x = side > 0 ? 0 : 1, out = side > 0 ? 4 : 0
  // Rolled sleeve, bare forearm with a wrap, glove
  block(v, 0, 6, 0, 5, 7, 5, p.team)
  v.box(0, 5, 0, 5, 1, 5, p.teamShade).box(1, 12, 1, 3, 1, 3, p.team)
  v.box(x, 3, 1, 4, 3, 3, p.skin)
  v.box(x, 0, 1, 4, 3, 3, p.glove).box(x, 2, 0, 4, 1, 1, p.glove).box(x, 0, 0, 4, 1, 1, p.glove).box(side > 0 ? 0 : 4, 1, 0, 1, 2, 1, p.glove)
  if (side < 0) v.box(1, 3, 0, 4, 1, 1, p.strap).box(2, 3, 0, 2, 1, 1, p.steelPale)
  // Shoulder plate with a coloured patch, elbow guard
  v.box(out, 9, 0, 1, 4, 5, p.armour).box(out + side, 10, 1, 1, 2, 3, p.armour).box(0, 13, 1, 5, 1, 3, p.armour)
  v.box(1, 6, 5, 3, 2, 1, p.armour)
  const node: Part = { name: side > 0 ? 'arm_r' : 'arm_l', at: [side * 7.5 * S, (SHOULDER - HIP) * S, 0], grids: [{ vox: v, opts: { ...LOOK, origin: [2.5, 12, 2.5] } }] }
  if (side > 0) node.children = [{ name: 'hand', at: [0, -10.5 * S, -0.5 * S] }]
  return node
}

function body(): Part {
  const v = new Vox(10, 12, 8, 7)
  // Hips, jacket, then the vest over it
  v.box(0, 0, 1, 10, 2, 6, p.trousers).box(0, 2, 1, 10, 1, 6, p.strap).box(4, 2, 0, 2, 1, 1, p.steelPale)
  v.box(0, 3, 1, 10, 7, 6, p.team)
  v.box(0, 3, 1, 1, 1, 6, p.teamShade).box(9, 3, 1, 1, 1, 6, p.teamShade)
  v.box(1, 4, 0, 8, 5, 1, p.vest).box(1, 4, 7, 8, 6, 1, p.vest)
  v.box(0, 5, 1, 10, 2, 6, p.vest)
  // Magazines, radio, knife
  for (const x of [1, 4, 7]) v.box(x, 3, -1, 2, 3, 1, p.pouch).box(x, 5, -1, 2, 1, 1, p.strap).box(x, 6, 0, 2, 1, 1, p.iron)
  v.box(7, 9, 0, 1, 2, 1, p.iron).box(6, 7, -1, 3, 1, 1, p.redPaint)
  // Knotted scarf
  v.box(1, 9, 0, 8, 1, 8, p.scarf).box(2, 10, 0, 6, 1, 7, p.scarf).box(3, 10, 3, 4, 1, 4, null).box(2, 8, -1, 3, 2, 1, p.scarf).box(2, 7, -1, 1, 1, 1, p.scarf)
  // Pack with bedroll, bottle and whip aerial
  v.box(1, 2, 8, 8, 7, 3, p.pack).box(2, 3, 11, 6, 4, 1, p.pack).box(2, 6, 11, 6, 1, 1, p.strap).box(1, 8, 8, 8, 1, 3, p.strap)
  v.cyl(0, 0, 10.5, 9.5, 1.7, 10, p.linenRoll)
  for (const x of [2, 7]) v.box(x, 9, 8, 1, 3, 3, p.strap)
  v.box(0, 3, 8, 1, 4, 2, p.steelPale).box(9, 3, 8, 1, 3, 2, p.pouch).box(8, 9, 11, 1, 7, 1, p.iron)
  return { name: 'body', at: [0, HIP * S, 0], grids: [{ vox: v, opts: { ...LOOK, origin: [5, 0, 4] } }] }
}

function head(): Part {
  const v = new Vox(10, 9, 10, 4)
  v.box(3, 0, 3, 4, 1, 4, p.skin)
  block(v, 1, 1, 1, 8, 6, 8, p.skin)
  // Face cloth, eyes, brow
  v.box(1, 1, 1, 8, 2, 8, (x, y, z) => (v.has(x, y, z) ? p.team : undefined)).box(2, 1, 0, 6, 2, 1, p.team).box(4, 3, 0, 2, 1, 1, p.skin)
  for (const x of [2, 6]) v.box(x, 4, 1, 2, 1, 1, p.eyeWhite).box(x === 2 ? 3 : 6, 4, 1, 1, 1, 1, p.eye)
  v.box(2, 5, 0, 2, 1, 1, p.hair).box(6, 5, 0, 2, 1, 1, p.hair)
  v.box(1, 2, 6, 8, 3, 3, (x, y, z) => (v.has(x, y, z) ? p.hair : undefined))
  // Helmet: stepped shell, short brim, ear cover
  block(v, 0, 6, 0, 10, 2, 10, p.helmet)
  block(v, 0, 8, 0, 10, 1, 10, p.helmet)
  v.box(1, 9, 1, 8, 1, 8, p.helmet).box(1, 9, 1, 1, 1, 1, null).box(8, 9, 1, 1, 1, 1, null).box(1, 9, 8, 1, 1, 1, null).box(8, 9, 8, 1, 1, 1, null)
  v.box(1, 6, -1, 8, 1, 1, p.helmet).box(0, 4, 6, 10, 2, 3, p.helmet).box(1, 4, 9, 8, 2, 1, p.helmet)
  // Cover stripe in the team colour, goggles pushed up over the brim
  v.box(4, 9, 1, 2, 1, 8, p.team).box(4, 6, 9, 2, 3, 1, p.team)
  v.box(1, 7, -1, 8, 2, 1, p.rubber).box(2, 7, -1, 2, 2, 1, p.lens).box(6, 7, -1, 2, 2, 1, p.lens)
  for (const x of [-1, 10]) v.box(x, 7, 1, 1, 1, 8, p.strap)
  // Headset with a boom microphone
  for (const x of [0, 9]) v.box(x, 2, 3, 1, 3, 3, p.iron)
  v.box(0, 2, 1, 1, 1, 2, p.iron).box(1, 2, 0, 1, 1, 1, p.iron)
  return { name: 'head', at: [0, (NECK - HIP) * S, 0], grids: [{ vox: v, opts: { ...LOOK, origin: [5, 0, 5] } }] }
}

export function soldier(): Part {
  const b = body()
  b.children = [head(), arm(-1), arm(1)]
  return { name: 'soldier', children: [b, leg(-1), leg(1)] }
}
