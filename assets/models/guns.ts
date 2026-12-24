import { Vox, type Mat } from '../voxel.ts'
import type { Part } from '../glb.ts'
import * as p from '../palette.ts'

// 2 cm voxels. z 0 is the muzzle, the barrel points to -Z. Origin sits in the grip, where the hand closes.
const S = 0.02
const LOOK = { size: S, tol: 0.1, soft: 1.6, wear: 0.55, dark: 0.36, reach: 7, grad: [0.92, 1.04] as [number, number] }

class Gun {
  readonly v: Vox
  constructor(readonly len: number, readonly w = 8, readonly h = 24) { this.v = new Vox(w, h, len, 6) }
  /** Centred block: from z, length, bottom, height, width. */
  b(z: number, l: number, y: number, h: number, w: number, m: Mat | null): this { this.v.box((this.w - w) / 2, y, z, w, h, l, m); return this }
  /** The same detail on both flanks, outside a body of width w. */
  sides(z: number, l: number, y: number, h: number, w: number, m: Mat | null, inset = 0): this {
    for (const x of [(this.w - w) / 2 - 1 + inset, (this.w + w) / 2 - inset]) this.v.box(x, y, z, 1, h, l, m)
    return this
  }
  part(name: string, gripY: number, gripZ: number, boreY: number): Part {
    const o: [number, number, number] = [this.w / 2, gripY, gripZ]
    return { name, grids: [{ vox: this.v, opts: { ...LOOK, origin: o } }], children: [{ name: 'muzzle', at: [0, (boreY - gripY) * S, -gripZ * S] }] }
  }
}

export function rifle(): Part {
  const g = new Gun(46)
  g.b(0, 4, 9, 4, 4, p.iron).b(1, 1, 10, 2, 4, null).b(0, 1, 10, 2, 2, null).b(4, 9, 10, 2, 2, p.steel)
  g.b(9, 2, 12, 3, 2, p.iron).b(13, 13, 8, 5, 4, p.tealGun).sides(14, 11, 9, 1, 4, p.iron, 1).sides(14, 11, 11, 1, 4, p.iron, 1).b(12, 1, 8, 5, 4, p.iron)
  g.b(24, 13, 7, 6, 4, p.gunmetal).sides(26, 5, 10, 2, 4, p.steelPale, 1).sides(34, 2, 9, 1, 4, p.redPaint, 1)
  g.b(14, 22, 13, 1, 2, p.iron)
  // Red dot sight
  g.b(25, 6, 14, 1, 4, p.iron).b(25, 6, 15, 3, 4, p.gunmetal).b(25, 6, 15, 2, 2, p.lens).b(30, 1, 18, 1, 2, p.iron)
  // Curved magazine
  for (let i = 0; i < 8; i++) g.b(26 - Math.round(i * i * 0.05), 4, 6 - i, 1, 2, i === 7 ? p.iron : i % 3 === 2 ? p.steel : p.gunmetal)
  g.b(30, 4, 4, 1, 2, p.iron).b(31, 1, 5, 2, 2, p.steelPale)
  for (let i = 0; i < 6; i++) g.b(34 + (i > 2 ? 1 : 0) + (i > 4 ? 1 : 0), 3, 6 - i, 1, 2, p.woodGrip)
  g.b(37, 5, 9, 2, 2, p.steel).b(41, 5, 6, 7, 2, p.woodGrip).b(40, 4, 11, 2, 4, p.woodGrip).b(45, 1, 5, 8, 2, p.rubber)
  g.b(20, 1, 6, 2, 2, p.iron)
  return g.part('rifle', 4, 35, 11)
}

export function shotgun(): Part {
  const g = new Gun(44)
  g.b(0, 26, 11, 2, 2, p.gunmetal).b(0, 24, 8, 2, 2, p.steel).b(0, 2, 10, 4, 4, p.iron).b(0, 1, 11, 2, 2, null).b(1, 1, 14, 1, 2, p.redPaint).b(20, 2, 8, 5, 4, p.iron)
  g.b(8, 11, 7, 4, 4, p.woodGrip)
  for (let z = 9; z < 18; z += 2) g.sides(z, 1, 7, 4, 4, p.woodDark, 1)
  g.b(24, 12, 7, 6, 4, p.gunmetal).b(24, 12, 13, 1, 2, p.iron).sides(27, 5, 9, 2, 4, p.steelPale, 1)
  // Spare shells on the side
  for (let i = 0; i < 4; i++) g.v.box(6, 8, 26 + i * 2, 1, 4, 1, p.redPaint).box(6, 8, 26 + i * 2, 1, 1, 1, p.brassy)
  g.b(29, 5, 5, 1, 2, p.iron).b(30, 1, 6, 1, 2, p.steelPale)
  for (let i = 0; i < 6; i++) g.b(33 + (i > 1 ? 1 : 0) + (i > 3 ? 1 : 0), 4, 7 - i, 1, 2, p.woodGrip)
  for (let i = 0; i < 8; i++) g.b(36 + i, 1, 8 - Math.floor(i * 0.6), 5, i > 1 ? 4 : 2, p.woodGrip)
  g.b(43, 1, 3, 7, 4, p.rubber)
  return g.part('shotgun', 5, 35, 12)
}

export function sniper(): Part {
  const g = new Gun(64)
  g.b(0, 5, 9, 4, 4, p.iron).b(1, 1, 10, 2, 4, null).b(3, 1, 10, 2, 4, null).b(0, 1, 10, 2, 2, null).b(5, 23, 10, 2, 2, p.gunmetal)
  g.b(22, 14, 7, 3, 4, p.greenGun).b(24, 11, 10, 2, 4, p.greenGun).sides(25, 8, 8, 1, 4, p.iron, 1)
  g.b(35, 12, 7, 5, 4, p.greenGun).b(35, 11, 11, 2, 2, p.gunmetal)
  g.v.box(6, 11, 43, 2, 1, 1, p.steelPale).box(8, 10, 43, 1, 2, 1, p.iron)
  // Long scope
  g.b(28, 18, 15, 2, 2, p.gunmetal).b(24, 5, 14, 4, 4, p.gunmetal).b(24, 1, 15, 2, 2, p.lens).b(44, 4, 14, 4, 4, p.gunmetal).b(47, 1, 15, 2, 2, p.lens).b(34, 3, 17, 1, 4, p.iron)
  for (const z of [31, 40]) g.b(z, 2, 13, 2, 2, p.iron)
  g.b(37, 5, 3, 4, 2, p.iron).b(41, 4, 5, 1, 2, p.iron)
  for (let i = 0; i < 6; i++) g.b(45 + (i > 1 ? 1 : 0) + (i > 3 ? 1 : 0), 3, 7 - i, 1, 2, p.greenGun)
  g.b(47, 14, 8, 4, 4, p.greenGun).b(51, 5, 8, 1, 4, null).b(50, 10, 12, 2, 2, p.leather).b(52, 9, 5, 3, 4, p.greenGun).b(61, 2, 5, 8, 4, p.rubber)
  // Bipod folded forward, cloth wrap on the barrel
  g.sides(12, 14, 7, 1, 2, p.steel).b(24, 2, 6, 1, 4, p.iron).b(14, 5, 9, 4, 4, p.canvas).b(18, 1, 8, 5, 4, p.burlap)
  return g.part('sniper', 4, 47, 11)
}

export function rocket(): Part {
  const g = new Gun(58, 12, 26)
  const tube = (z: number, l: number, r: number, m: Mat, inner = 0) => g.v.cyl(2, 6, 14, z, r, l, m, inner)
  tube(2, 48, 3.3, p.oliveGun)
  tube(4, 3, 4.1, p.iron); tube(22, 2, 4.1, p.iron); tube(38, 2, 4.1, p.iron)
  tube(25, 12, 4.1, p.woodGrip)
  // Flared vent at the rear
  tube(50, 2, 3.7, p.iron); tube(52, 3, 4.6, p.iron); tube(55, 2, 5.4, p.rust); tube(52, 6, 2.6, p.rubber); g.v.cyl(2, 6, 14, 54, 3.6, 4, null); tube(53, 1, 3.6, p.rubber)
  // Loaded warhead
  tube(0, 3, 2.6, p.redPaint); tube(-3, 3, 1.8, p.redPaint); g.b(-4, 1, 13, 2, 2, p.steelPale)
  tube(9, 2, 3.8, p.linen)
  // Grips, trigger, sight, strap
  for (let i = 0; i < 7; i++) g.b(28 + (i > 3 ? 1 : 0), 3, 9 - i, 1, 2, p.woodGrip)
  g.b(24, 4, 8, 1, 2, p.iron).b(25, 1, 9, 1, 2, p.steelPale).b(27, 6, 9, 2, 4, p.iron)
  for (let i = 0; i < 5; i++) g.b(13, 3, 9 - i, 1, 2, p.woodGrip)
  g.v.box(1, 17, 18, 2, 2, 8, p.gunmetal).box(1, 19, 18, 2, 3, 6, p.gunmetal).box(1, 19, 18, 2, 2, 1, p.lens).box(1, 19, 23, 2, 2, 1, p.lens)
  return g.part('rocket', 5, 29, 14)
}

export function rocketShell(): Part {
  const v = new Vox(12, 12, 32, 6)
  const ring = (z: number, l: number, r: number, m: Mat) => v.cyl(2, 6, 6, z, r, l, m)
  ring(0, 2, 1.2, p.steelPale); ring(2, 3, 2.1, p.redPaint); ring(5, 5, 3.1, p.redPaint); ring(10, 1, 3.6, p.linen); ring(11, 2, 3.1, p.iron)
  ring(13, 13, 2.2, p.oliveGun); ring(18, 1, 2.8, p.linen); ring(26, 3, 2.8, p.iron); ring(29, 2, 2, p.redGlass)
  for (let i = 0; i < 4; i++) { const l = 8 - i; v.box(6, 9 + i - 1, 29 - l, 1, 1, l, p.redPaint).box(5, 3 - i, 29 - l, 1, 1, l, p.redPaint).box(3 - i, 6, 29 - l, 1, 1, l, p.redPaint).box(8 + i, 5, 29 - l, 1, 1, l, p.redPaint) }
  return { name: 'rocket_shell', grids: [{ vox: v, opts: { ...LOOK, origin: [6, 6, 16] } }], children: [{ name: 'muzzle', at: [0, 0, -16 * S] }] }
}
