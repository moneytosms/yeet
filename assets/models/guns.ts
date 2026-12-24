import { Vox, type Mat, type Paint } from '../voxel.ts'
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
  /** Eight-sided bar along the barrel, centred on height y. Flat facets stay cheap. */
  oct(z: number, l: number, y: number, r: number, m: Paint, inner = 0): this {
    const cx = this.w / 2, g = r > 5 ? 2 : 1, snap = (n: number) => g === 1 ? n : Math.floor(n / 2) * 2 + 1 // big rounds step two voxels at a time
    this.v.fill(cx - r, y - r, z, cx + r + 1, y + r + 1, z + l, (a, b) => { const p = snap(Math.abs(a - cx)), q = snap(Math.abs(b - y)), d = Math.max(p, q, (p + q) * 0.72); return d <= r && d > inner }, m)
    return this
  }
  /** Raked grip, trigger and guard. z is the front of the grip, y its top. */
  grip(z: number, y: number, m: Mat, l = 7, w = 2): this {
    for (let i = 0; i < l; i++) this.b(z + (i > 1 ? 1 : 0) + (i > 4 ? 1 : 0), 4, y - i, 1, w, i === l - 1 ? p.iron : m)
    return this.b(z - 5, 5, y - 3, 1, 2, p.iron).b(z - 5, 1, y - 3, 4, 2, p.iron).b(z - 2, 1, y - 2, 3, 2, p.steelPale)
  }
  part(name: string, gripY: number, gripZ: number, boreY: number): Part {
    const o: [number, number, number] = [this.w / 2, gripY, gripZ]
    return { name, grids: [{ vox: this.v, opts: { ...LOOK, origin: o } }], children: [{ name: 'muzzle', at: [0, (boreY - gripY) * S, -gripZ * S] }] }
  }
}

export function rifle(): Part {
  const g = new Gun(50)
  // Vented brake, barrel, gas block
  g.b(0, 5, 9, 4, 4, p.iron).b(1, 1, 10, 2, 4, null).b(3, 1, 10, 2, 4, null).b(0, 1, 10, 2, 2, null).b(5, 9, 10, 2, 2, p.steel).b(9, 2, 9, 6, 2, p.iron).b(9, 1, 15, 1, 2, p.redPaint)
  // Slotted handguard with a rail and a hand stop
  g.b(12, 15, 8, 6, 4, p.tealGun).sides(13, 13, 10, 2, 4, p.tealGun)
  for (let z = 14; z < 26; z += 3) g.sides(z, 2, 10, 2, 4, p.iron)
  g.b(12, 1, 8, 6, 4, p.iron).b(18, 2, 6, 2, 2, p.iron).b(12, 25, 14, 1, 2, p.iron)
  g.b(27, 13, 7, 7, 4, p.gunmetal).sides(28, 6, 10, 2, 4, p.steelPale, 1).sides(37, 2, 8, 1, 4, p.redPaint, 1).v.box(6, 11, 35, 1, 1, 3, p.iron)
  // Hooded sight
  g.b(28, 8, 15, 1, 4, p.iron).b(28, 7, 16, 4, 4, p.gunmetal).b(28, 7, 17, 2, 2, p.lens).b(30, 3, 20, 1, 2, p.iron)
  // Banana magazine with a painted floor plate
  for (let i = 0; i < 10; i++) g.b(28 - Math.round(i * i * 0.055), 5, 6 - i, 1, 2, i > 8 ? p.redPaint : i % 3 === 2 ? p.steel : p.gunmetal)
  g.grip(38, 6, p.woodGrip)
  g.b(40, 4, 10, 2, 2, p.steel).b(44, 5, 5, 8, 2, p.woodGrip).b(42, 6, 11, 2, 4, p.woodGrip).b(49, 1, 4, 10, 4, p.rubber)
  return g.part('rifle', 4, 39, 11)
}

/** Half submachine gun, half water blaster. */
export function smg(): Part {
  const g = new Gun(40, 10, 26)
  g.oct(0, 2, 11, 2.6, p.orange, 1.2).oct(2, 10, 11, 1.4, p.steel).oct(3, 9, 11, 3, p.cream2, 2)
  for (const z of [4, 7, 10]) g.v.box(0, 10, z, 10, 2, 1, null).box(4, 13, z, 2, 2, 1, null)
  g.oct(3, 9, 11, 1.4, p.steel)
  g.b(12, 16, 8, 6, 4, p.coralGun).b(12, 1, 7, 8, 6, p.cream2).sides(15, 9, 10, 2, 4, p.cream2).sides(25, 2, 10, 2, 4, p.iron, 1).b(27, 1, 7, 7, 4, p.iron)
  // Tank on top, still a third full
  g.b(15, 2, 14, 2, 2, p.iron).b(24, 2, 14, 2, 2, p.iron).oct(14, 13, 18.5, 3.4, p.tank).oct(13, 1, 18.5, 3, p.cream2).oct(27, 1, 18.5, 3, p.cream2).oct(28, 1, 18.5, 1.4, p.orange).b(19, 2, 22, 1, 4, p.cream2)
  // Long straight magazine and a wire stock
  g.b(14, 4, -3, 10, 2, p.gunmetal).b(14, 4, -4, 1, 2, p.redPaint)
  for (const y of [-1, 2, 5]) g.b(14, 4, y, 1, 2, p.steel)
  g.grip(23, 7, p.woodGrip)
  g.b(28, 11, 12, 1, 2, p.steel).b(30, 9, 6, 1, 2, p.steel).b(30, 1, 6, 6, 2, p.steel).b(38, 2, 4, 10, 2, p.rubber)
  return g.part('smg', 5, 24, 11)
}

/** The ammunition comes in a picnic cooler. */
export function lmg(): Part {
  const g = new Gun(62, 14, 26)
  g.oct(0, 4, 13, 2.6, p.iron, 1.2).oct(3, 8, 13, 1.4, p.steel).oct(9, 16, 13, 3.2, p.gunmetal, 2)
  for (let z = 11; z < 24; z += 4) g.v.box(0, 12, z, 14, 2, 2, null).box(6, 15, z, 2, 3, 2, null)
  g.oct(8, 18, 13, 1.6, p.steel).oct(8, 1, 13, 3.6, p.iron).oct(24, 2, 13, 3.8, p.iron)
  g.b(26, 18, 9, 8, 6, p.oliveGun).b(27, 15, 17, 2, 6, p.gunmetal).b(26, 1, 9, 9, 6, p.iron).sides(36, 4, 12, 2, 6, p.steelPale, 1).sides(42, 1, 10, 2, 6, p.redPaint, 1)
  // Carry handle
  g.b(23, 2, 16, 4, 2, p.iron).b(33, 2, 18, 2, 2, p.iron).b(22, 14, 20, 2, 2, p.woodGrip).b(10, 1, 16, 4, 2, p.iron)
  // Cooler with a lid, a handle, a sticker, and the belt climbing out of it
  g.v.box(1, -2, 24, 11, 8, 13, p.coralGun).box(0, 6, 23, 13, 2, 15, p.cream2).box(1, -2, 24, 11, 1, 13, p.cream2)
  g.v.box(0, 3, 27, 1, 1, 7, p.cream2).box(12, 1, 28, 1, 3, 5, p.cream2).box(13, 2, 29, 1, 1, 3, p.tealGun)
  for (let i = 0; i < 6; i++) g.v.box(3 - (i > 3 ? 0 : 1), 7 + i, 28, 1, 1, 6, i & 1 ? p.iron : p.brassy)
  g.v.box(3, 12, 28, 2, 1, 6, p.brassy)
  // Bipod folded back along the barrel
  for (const x of [3, 10]) g.v.box(x, 8, 9, 1, 2, 14, p.steel).box(x, 7, 21, 1, 2, 3, p.rubber)
  g.b(9, 2, 9, 1, 8, p.iron)
  g.grip(43, 8, p.woodGrip, 7, 4)
  g.b(44, 6, 11, 3, 4, p.steel).b(49, 10, 8, 6, 4, p.woodGrip).b(52, 8, 5, 4, 4, p.woodGrip).b(60, 2, 4, 11, 4, p.rubber).b(50, 8, 14, 1, 4, p.leather)
  return g.part('lmg', 5, 44, 13)
}

/** Three barrels, one plaster, a small scope. */
export function burst(): Part {
  const g = new Gun(48, 10, 26)
  for (const [x, y] of [[4, 13], [2, 9], [6, 9]] as const) g.v.box(x, y, 0, 2, 2, 12, p.steel).box(x, y, 0, 2, 2, 2, p.iron)
  g.b(9, 3, 8, 8, 8, p.sageGun).b(3, 1, 9, 5, 4, p.iron).b(3, 1, 9, 1, 6, p.iron)
  g.b(12, 30, 8, 8, 6, p.cream2).b(12, 28, 7, 1, 4, p.iron).sides(14, 10, 10, 1, 6, p.sageGun, 1).sides(14, 10, 12, 1, 6, p.sageGun, 1)
  // Green cross on a round patch, and a strip of plaster over a crack
  g.sides(34, 6, 10, 2, 6, p.medGreen).sides(36, 2, 8, 6, 6, p.medGreen).sides(27, 2, 9, 5, 6, p.sand).sides(27, 2, 11, 1, 6, p.white)
  // Scope on a riser
  g.b(18, 2, 16, 2, 2, p.iron).b(26, 2, 16, 2, 2, p.iron).oct(15, 16, 19.5, 1.6, p.gunmetal).oct(14, 5, 19.5, 2.8, p.gunmetal).oct(14, 1, 19.5, 1.6, p.lens).oct(28, 4, 19.5, 2.4, p.gunmetal).oct(31, 1, 19.5, 1.4, p.lens).b(22, 2, 21, 2, 2, p.redPaint)
  // Magazine sits behind the grip
  for (let i = 0; i < 8; i++) g.b(33 + Math.round(i * 0.25), 6, 6 - i, 1, 4, i === 7 ? p.redPaint : i % 3 === 2 ? p.steel : p.sageGun)
  g.grip(24, 7, p.woodGrip, 7, 4)
  g.b(42, 5, 6, 10, 6, p.cream2).b(38, 8, 16, 1, 4, p.leather).b(47, 1, 5, 12, 6, p.rubber)
  return g.part('burst', 5, 25, 11)
}

/** Small gun, large opinion of itself. */
export function pistol(): Part {
  const g = new Gun(27, 8, 20)
  g.b(0, 22, 10, 6, 4, p.gunmetal).b(0, 5, 9, 8, 6, p.tealGun).b(0, 1, 11, 3, 2, null).b(1, 1, 11, 3, 2, p.shadow).b(2, 1, 11, 3, 6, p.iron)
  g.b(5, 14, 8, 2, 4, p.iron).b(6, 14, 16, 1, 2, p.iron).b(1, 1, 17, 1, 2, p.redPaint).b(20, 1, 17, 1, 4, p.iron)
  for (const z of [16, 18, 20]) g.sides(z, 1, 11, 4, 4, p.iron, 1)
  g.sides(9, 4, 12, 2, 4, p.steelPale, 1).b(22, 1, 14, 3, 2, p.iron).b(23, 1, 16, 1, 2, p.iron)
  // Fat wooden grips with a painted medallion
  g.b(10, 6, 4, 1, 2, p.iron).b(10, 1, 4, 4, 2, p.iron).b(13, 1, 5, 3, 2, p.steelPale)
  for (let i = 0; i < 9; i++) g.b(15 + Math.floor(i / 3), 6, 8 - i, 1, 4, i === 8 ? p.iron : p.woodGrip)
  g.sides(18, 2, 4, 2, 4, p.redPaint, 1).b(23, 1, -2, 2, 2, p.steelPale)
  return g.part('pistol', 4, 18, 12)
}

export function shotgun(): Part {
  const g = new Gun(48, 10, 24)
  // Two wide barrels in a painted band
  for (const x of [2, 5]) g.v.box(x, 10, 0, 3, 4, 27, p.gunmetal).box(x, 10, 0, 3, 1, 27, p.steel).box(x + (x === 2 ? 1 : 0), 11, 0, 2, 2, 2, null).box(x + (x === 2 ? 1 : 0), 11, 2, 2, 2, 1, p.shadow)
  g.v.box(4, 13, 0, 2, 1, 27, p.iron)
  g.b(3, 2, 9, 6, 8, p.coralGun).b(3, 1, 15, 1, 2, p.redPaint).b(21, 2, 8, 7, 8, p.iron)
  // Pump
  g.b(8, 12, 6, 5, 6, p.woodGrip)
  for (let z = 9; z < 19; z += 2) g.sides(z, 1, 7, 3, 6, p.woodDark, 1)
  g.b(5, 18, 7, 2, 2, p.steel)
  g.b(26, 13, 8, 7, 6, p.gunmetal).b(26, 13, 15, 1, 2, p.iron).b(26, 13, 7, 1, 4, p.iron).v.box(2, 10, 28, 1, 3, 6, p.steelPale)
  // Spare shells on the side
  for (let i = 0; i < 5; i++) g.v.box(8, 9, 27 + i * 2, 1, 5, 1, p.redPaint).box(8, 9, 27 + i * 2, 1, 1, 1, p.brassy)
  g.grip(37, 7, p.woodGrip, 6, 4)
  for (let i = 0; i < 9; i++) g.b(39 + i, 1, 9 - Math.floor(i * 0.6), 5 + (i > 4 ? 1 : 0), 4, p.woodGrip)
  g.b(47, 1, 3, 8, 4, p.rubber).b(43, 2, 6, 7, 4, p.linen)
  return g.part('shotgun', 5, 38, 12)
}

/** The scope was meant for a lighthouse. */
export function sniper(): Part {
  const g = new Gun(72, 12, 30)
  g.b(0, 6, 9, 4, 6, p.iron).b(1, 1, 10, 2, 6, null).b(4, 1, 10, 2, 6, null).b(0, 1, 10, 2, 2, null).oct(6, 26, 11, 1.6, p.gunmetal)
  g.b(26, 16, 8, 4, 4, p.greenGun).b(28, 13, 11, 2, 4, p.greenGun).sides(29, 9, 9, 1, 4, p.iron, 1)
  g.b(42, 13, 7, 7, 4, p.greenGun).b(41, 13, 13, 1, 2, p.gunmetal).v.box(8, 12, 50, 3, 1, 1, p.steelPale).box(10, 11, 49, 2, 2, 2, p.iron)
  // Telescope: wide bell, brass-free rings, turrets
  g.b(36, 3, 14, 3, 2, p.iron).b(48, 3, 14, 3, 2, p.iron)
  g.oct(34, 20, 19.5, 2.4, p.gunmetal).oct(22, 9, 19.5, 5.2, p.gunmetal, 3.9).oct(24, 7, 19.5, 5.2, p.gunmetal).oct(23, 1, 19.5, 4.2, p.lensBig).oct(31, 3, 19.5, 3.8, p.gunmetal).oct(22, 1, 19.5, 5.6, p.coralGun, 4)
  g.oct(53, 6, 19.5, 3.7, p.gunmetal, 2.4).oct(53, 5, 19.5, 3, p.gunmetal).oct(57, 1, 19.5, 2.6, p.lens).oct(58, 1, 19.5, 3.8, p.rubber, 2.4)
  g.b(42, 4, 21, 3, 4, p.iron).b(42, 4, 24, 1, 2, p.redPaint).v.box(9, 18, 42, 2, 3, 4, p.iron)
  g.b(44, 6, 3, 4, 2, p.iron).b(44, 6, 2, 1, 2, p.redPaint)
  g.grip(52, 7, p.greenGun)
  g.b(55, 16, 9, 4, 4, p.greenGun).b(60, 11, 5, 4, 4, p.greenGun).b(56, 12, 13, 2, 4, p.leather).b(70, 2, 4, 11, 4, p.rubber).b(63, 4, 7, 2, 4, null)
  // Bipod folded forward, a scrap of net tied on with two leaves
  g.sides(14, 16, 8, 1, 4, p.steel).b(28, 2, 7, 1, 6, p.iron).b(17, 6, 9, 4, 4, p.burlap).b(22, 1, 8, 5, 4, p.rope).v.box(8, 9, 18, 1, 3, 2, p.leafA).box(3, 10, 20, 1, 4, 2, p.leafB)
  return g.part('sniper', 4, 53, 11)
}

export function rocket(): Part {
  const g = new Gun(62, 14, 28)
  const Y = 14
  g.oct(2, 50, Y, 3.8, p.oliveGun).oct(2, 2, Y, 4.8, p.iron).oct(23, 2, Y, 4.8, p.iron).oct(39, 2, Y, 4.8, p.iron).oct(26, 12, Y, 4.8, p.woodGrip)
  // Shark mouth, painted by someone patient
  g.oct(4, 10, Y, 4.3, p.oliveGun)
  for (const x of [2, 11]) {
    g.v.box(x, 11, 4, 1, 3, 8, p.redPaint)
    for (let i = 0; i < 4; i++) g.v.box(x, 13, 4 + i * 2, 1, 1, 1, p.linen).box(x, 11, 5 + i * 2, 1, 1, 1, p.linen)
    g.v.box(x, 15, 9, 1, 2, 3, p.linen).box(x, 15, 9, 1, 1, 1, p.eye).box(x, 15, 10, 1, 2, 1, p.eye)
  }
  // Flared vent
  g.oct(52, 2, Y, 4.4, p.iron, 2.6).oct(54, 3, Y, 5.4, p.iron, 3.4).oct(57, 3, Y, 6.4, p.rust, 4.6).oct(51, 2, Y, 3, p.shadow)
  // Loaded warhead
  g.oct(-1, 3, Y, 3.4, p.redPaint).oct(-4, 3, Y, 2.4, p.redPaint).oct(-6, 2, Y, 1.4, p.linen)
  g.grip(30, 9, p.woodGrip)
  for (let i = 0; i < 6; i++) g.b(15, 3, 9 - i, 1, 2, i > 4 ? p.iron : p.woodGrip)
  g.v.box(1, 17, 18, 2, 2, 8, p.gunmetal).box(0, 19, 18, 3, 4, 6, p.gunmetal).box(0, 20, 18, 2, 2, 1, p.lens).box(0, 20, 23, 2, 2, 1, p.lens)
  return g.part('rocket', 5, 31, 14)
}

/** Head, bill and eyes of a rubber duck looking to -Z. x, y, z is the middle of the head. */
function duckHead(v: Vox, x: number, y: number, z: number, r: number) {
  v.ellipsoid(x, y, z, r, r, r, p.lemon)
  const f = Math.ceil(z - r)
  v.box(x - 2, y - 2, f - 2, 4, 1, 3, p.bill).box(x - 1, y - 1, f - 1, 2, 1, 2, p.bill)
  for (const s of [-1, 1]) { const e = s > 0 ? x + 2 : x - 3; v.box(e, y, f, 1, 2, 2, p.eye).set(e, y + 1, f, p.eyeWhite) }
}

/** Bathroom plumbing with intent. */
export function duck(): Part {
  const g = new Gun(56, 18, 32), Y = 14, v = g.v
  // Enamel barrel with a rolled lip, and the next round looking out of it
  g.oct(2, 21, Y, 6.2, p.cream2, 4).oct(0, 2, Y, 7.2, p.white, 4.5).oct(8, 14, Y, 4, p.shadow).oct(18, 2, Y, 7.3, p.tealGun, 4)
  duckHead(v, 9, 14, 2, 4.4)
  // Drum with a duck in every chamber
  g.oct(23, 11, Y, 8.4, p.steel).oct(23, 1, Y, 7.6, p.gunmetal).oct(33, 1, Y, 7.6, p.gunmetal)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52, x = Math.round(9 + Math.cos(a) * 5 - 1.5), y = Math.round(14 + Math.sin(a) * 5 - 1.5)
    v.box(x, y, 22, 3, 3, 1, p.lemon).box(x, y, 34, 3, 3, 1, p.lemon).set(x + 1, y + 1, 21, p.bill)
  }
  for (const x of [1, 16]) v.box(x, 11, 26, 1, 6, 5, p.iron)
  g.b(34, 8, 9, 9, 6, p.gunmetal).b(35, 6, 18, 1, 4, p.iron)
  // Bath tap for a sight
  g.b(37, 2, 19, 4, 2, p.chrome).b(36, 4, 23, 1, 8, p.chrome).b(34, 8, 23, 1, 2, p.chrome).b(37, 2, 24, 1, 2, p.redPaint)
  // Shower-head foregrip, plug on its chain
  g.b(12, 3, 3, 5, 2, p.chrome).b(11, 5, 1, 2, 4, p.chrome)
  v.box(2, 7, 14, 1, 1, 1, p.steelPale).box(2, 5, 14, 1, 1, 1, p.steel).box(2, 6, 14, 1, 1, 1, p.steelPale).box(2, 4, 14, 1, 1, 1, p.steelPale).box(1, 2, 13, 3, 2, 3, p.rubber)
  g.grip(38, 8, p.woodGrip, 7, 4)
  g.b(42, 3, 11, 4, 4, p.steel).b(45, 10, 8, 7, 4, p.woodGrip).b(48, 7, 5, 4, 4, p.woodGrip).b(54, 2, 4, 12, 4, p.rubber)
  return g.part('duck', 5, 39, 14)
}

/** A leaf blower with the warranty removed. */
export function blower(): Part {
  const g = new Gun(66, 18, 34), Y = 13, v = g.v
  // Flat nozzle, ribbed tube
  g.b(0, 8, 9, 8, 12, p.rubber).b(0, 6, 11, 4, 10, null).b(5, 1, 11, 4, 10, p.shadow).b(0, 1, 9, 8, 14, p.orange).b(0, 1, 11, 4, 10, null)
  g.b(8, 2, 9, 8, 10, p.rubber).oct(10, 18, Y, 4, p.rubber).oct(26, 3, Y, 5.4, p.iron)
  g.oct(17, 4, Y, 4.8, p.cream2)
  // Motor housing, bulged, with cooling slots
  g.oct(29, 3, Y, 7, p.orangeGun).oct(32, 14, Y, 8.6, p.orangeGun).oct(46, 3, Y, 7.4, p.cream2)
  for (const y of [10, 14]) for (const x of [1, 16]) v.box(x, y, 34, 1, 2, 7, p.iron)
  // Intake grille at the back, a leaf stuck to it
  g.oct(49, 2, Y, 6.4, p.iron, 5).oct(48, 1, Y, 5, p.shadow).b(49, 1, 8, 10, 2, p.iron).b(49, 1, 12, 2, 10, p.iron).b(49, 2, 12, 2, 2, p.redPaint)
  v.box(3, 15, 51, 3, 3, 1, p.leafB).box(4, 14, 51, 1, 5, 1, p.leafA).box(2, 18, 51, 1, 1, 1, p.leafA)
  // Pull starter on the right, fuel tank below, carrying handle above
  v.box(18, 10, 39, 1, 6, 6, p.iron).box(19, 12, 41, 1, 2, 2, p.redPaint).box(18, 8, 42, 1, 3, 1, p.rope).box(18, 6, 40, 1, 2, 5, p.woodGrip)
  g.b(29, 7, 3, 3, 10, p.cream2).b(29, 7, 2, 1, 8, p.cream2).b(28, 1, 3, 2, 4, p.redPaint)
  g.b(30, 3, 20, 4, 2, p.iron).b(43, 3, 21, 3, 2, p.iron).b(29, 18, 24, 2, 4, p.rubber).b(33, 4, 26, 1, 2, p.redPaint)
  g.grip(40, 5, p.woodGrip, 7, 4)
  return g.part('blower', 2, 41, 13)
}

export function rocketShell(): Part {
  const v = new Vox(12, 12, 32, 6)
  const ring = (z: number, l: number, r: number, m: Mat) => v.cyl(2, 6, 6, z, r, l, m)
  ring(0, 2, 1.2, p.steelPale); ring(2, 3, 2.1, p.redPaint); ring(5, 5, 3.1, p.redPaint); ring(10, 1, 3.6, p.linen); ring(11, 2, 3.1, p.iron)
  ring(13, 13, 2.2, p.oliveGun); ring(18, 1, 2.8, p.linen); ring(26, 3, 2.8, p.iron); ring(29, 2, 2, p.redGlass)
  for (let i = 0; i < 4; i++) { const l = 8 - i; v.box(6, 9 + i - 1, 29 - l, 1, 1, l, p.redPaint).box(5, 3 - i, 29 - l, 1, 1, l, p.redPaint).box(3 - i, 6, 29 - l, 1, 1, l, p.redPaint).box(8 + i, 5, 29 - l, 1, 1, l, p.redPaint) }
  return { name: 'rocket_shell', grids: [{ vox: v, opts: { ...LOOK, origin: [6, 6, 16] } }], children: [{ name: 'muzzle', at: [0, 0, -16 * S] }] }
}

/** One proud rubber duck, medal on, fuse lit. */
export function duckShell(): Part {
  const v = new Vox(16, 20, 24, 6)
  // Hull: flat bottom, chest out, tail up
  const two = (n: number) => Math.floor(n / 2) * 2 + 1
  v.fill(0, 0, 2, 16, 12, 24, (x, y, z) => { const a = two(x), b = two(y), c = two(z); return Math.hypot((a - 8) / 7.6, (b - 5) / 5.8, (c - 13) / 10) <= 1 || Math.hypot((a - 8) / 6, (b - 7) / 6, (c - 8) / 6.4) <= 1 }, p.lemon)
  v.box(0, -1, 0, 16, 1, 24, null).box(4, 0, 7, 8, 1, 12, p.lemonDeep)
  v.box(5, 9, 19, 6, 2, 3, p.lemon).box(6, 11, 21, 4, 2, 2, p.lemon)
  for (const x of [0, 14]) v.box(x, 4, 10, 2, 5, 8, p.lemon).box(x, 5, 18, 2, 4, 2, p.lemon).box(x, 4, 11, 2, 1, 5, p.lemonDeep)
  v.box(6, 10, 5, 4, 2, 5, p.lemon)
  duckHead(v, 8, 16, 7, 4.4)
  // Medal for services so far
  v.box(9, 7, 1, 2, 2, 1, p.redPaint).box(9, 5, 0, 2, 2, 2, p.steelPale)
  // Fuse
  v.box(7, 20, 8, 2, 1, 2, p.iron).box(7, 21, 9, 1, 2, 1, p.rope).box(7, 22, 10, 1, 1, 2, p.rope).box(6, 22, 12, 2, 2, 2, p.ember)
  return { name: 'duck_shell', grids: [{ vox: v, opts: { ...LOOK, size: 0.022, origin: [8, 9, 12] } }], children: [{ name: 'muzzle', at: [0, 0, -12 * 0.022] }] }
}
