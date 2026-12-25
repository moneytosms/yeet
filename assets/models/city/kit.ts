// Shared by the city models: night colours, a grid addressed in the same metres as the props file, and distant versions built from the solids.
import type { Part } from '../../glb.ts'
import type { Drawn } from '../../smooth.ts'
import { match, measure } from '../../lod.ts'
import { blend, type Block } from '../../solids.ts'
import { CITY_PROPS, type CityPropId } from '../../../src/shared/props/city.ts'
import type { Part as Solid } from '../../../src/shared/props/def.ts'
import { flat, hash, mat, patches, plain, Vox, Face, type Mat, type MeshOpts, type Paint, type Side } from '../../voxel.ts'
import { ember, redGlass, warmGlass } from '../../palette.ts'

export const one = (c: string) => mat(c, { pattern: flat, steps: [0] })
const wall = (c: string, seed: number) => mat(c, { steps: [-0.07, 0, 0, 0.04], pattern: patches(16, seed, 1.6) })
export const c = {
  coral: wall('#b98873', 301), mint: wall('#93a99a', 302), cream: wall('#d5c6aa', 303), clay: wall('#8d6c5e', 304), concrete: wall('#959789', 305), slate: wall('#5f6b63', 306),
  coralFlat: one('#c27b66'), mintFlat: one('#93c0a8'), creamFlat: one('#e4d8bf'), paper: one('#efe5d2'), brick: one('#8c5340'), grey: one('#8b8f85'), greyPale: one('#9b9d92'),
  trim: one('#2b3a34'), dark: one('#1c2623'), roof: one('#58635c'), roofB: one('#626e66'), steel: one('#6d7771'), wood: one('#8a6146'), woodPale: one('#ae825d'), rust: one('#8a4a30'),
  amberPaint: one('#c98a5a'), leaf: one('#55784a'), leafB: one('#6f9458'), glass: one('#3b5a53'), glassB: one('#2e4742'), skin: one('#d99a70'),
  hazard: mat(['#d8cdb2', '#33403a'], { pattern: (x, y, z) => ((((x + y + z) % 8) + 8) % 8 < 4 ? 0.2 : 0.8) }),
  duck: one('#f3e08c'), duckShade: one('#dfc873'), bill: one('#dd6a3f'), water: one('#5fae9f'), waterPale: one('#8fd0bd'),
  // Light. The renderer makes these shine at night.
  warm: warmGlass, red: redGlass, amber: ember, mintGlow: mat('#a4f0cf', { pattern: flat, steps: [0], glow: true }),
}
/** Big square slabs in two tones. */
export const slabs = (a: Mat, b: Mat, size: number): Paint => (x, _y, z) => ((Math.floor(x / size) + Math.floor(z / size)) & 1 ? a : b)

export const LOOK: Omit<MeshOpts, 'size' | 'origin'> = { ground: true, tol: 0.24, dark: 0.42, soft: 3, wear: 0 }

/** A model being drawn, in metres from the centre of its footprint. */
export class Draft {
  readonly v: Vox
  readonly solid: Solid[]
  constructor(readonly name: CityPropId, readonly s = 0.125) {
    const { size, solid } = CITY_PROPS[name]
    this.v = new Vox(Math.round(size[0] / s), Math.round(size[1] / s), Math.round(size[2] / s), 4)
    this.solid = solid as Solid[]
  }
  /** Same numbers as a solid: centre, bottom, centre, then sizes. */
  box(m: Paint, x: number, y: number, z: number, w: number, h: number, d: number): this {
    const { v, s } = this, r = (n: number) => Math.round(n)
    const a = [r((x - w / 2) / s + v.w / 2), r(y / s), r((z - d / 2) / s + v.d / 2)], b = [r((x + w / 2) / s + v.w / 2), r((y + h) / s), r((z + d / 2) / s + v.d / 2)]
    v.box(a[0]!, a[1]!, a[2]!, Math.max(1, b[0]! - a[0]!), Math.max(1, b[1]! - a[1]!), Math.max(1, b[2]! - a[2]!), m)
    return this
  }
  /** Everything a player can bump into, painted by index. */
  solids(paint: (part: Solid, i: number) => Paint): this { this.solid.forEach((p, i) => this.box(paint(p, i), ...p)); return this }
  ball(m: Paint, x: number, y: number, z: number, rx: number, ry: number, rz: number): this {
    const { v, s } = this
    v.ellipsoid(x / s + v.w / 2, y / s, z / s + v.d / 2, rx / s, ry / s, rz / s, m)
    return this
  }
  done(o: Partial<MeshOpts> = {}): Part { return { name: this.name, grids: [{ vox: this.v, opts: { ...LOOK, size: this.s, origin: [this.v.w / 2, 0, this.v.d / 2], ...o } }] } }
}

/** A wall to draw on: depth 0 stands proud of the wall by one voxel, -1 is its surface. */
class Wall extends Face { override at(u: number, d: number): [number, number] { return super.at(u, d + 1) } }
export const side = (v: Vox, s: Side): Face => new Wall(v, s)

/** Window set into a wall: dark frame, one bar, glass or light one step in. u, y is the lower left of the hole in voxels. */
export function pane(f: Face, u: number, y: number, w: number, h: number, glass: Mat, frame: Mat = c.trim, sill?: Mat): void {
  f.box(u - 1, y - 1, -1, w + 2, h + 2, 1, frame)
  f.box(u, y, -1, w, h, 1, null).box(u, y, -2, w, h, 1, glass)
  if (w > 7) f.box(u + (w >> 1), y, -1, 1, h, 1, frame)
  if (sill) f.box(u - 2, y - 2, 0, w + 4, 1, 1, sill)
}
/** Which windows still have someone awake. */
export const awake = (n: number, seed: number, share = 0.4): Mat => (hash(n, seed, 3) < share ? (hash(n, seed, 4) < 0.22 ? c.amber : c.warm) : hash(n, seed, 5) < 0.5 ? c.glass : c.glassB)
/** Letters from top to bottom. */
export const down = (f: Face, u: number, top: number, d: number, str: string, m: Paint, scale: number): void => [...str].forEach((ch, i) => f.text(u, top - 5 * scale - i * 6 * scale, d, ch, m, scale))
export const width = (str: string, scale = 1) => (str.length * 4 - 1) * scale

// ---------- distant versions ----------

/** Block in metres, centred like a solid. Undersides on the ground are left out. */
export const B = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, skip = ''): Block => [x - w / 2, y, z - d / 2, w, h, d, m, y <= 0.02 ? skip + 'y' : skip]
/** One face just off a wall: `at` is how far the wall is from the centre, u runs along it. */
export const D = (m: Mat, side: 'x' | 'X' | 'z' | 'Z', at: number, u: number, y: number, w: number, h: number): Block => {
  const s = side < 'a' ? 1 : -1, t = 0.03, only = 'xXyYzZ'.replace(side, '')
  return side.toLowerCase() === 'x' ? [s > 0 ? at : -at - t, y, u - w / 2, t, h, w, m, only] : [u - w / 2, y, s > 0 ? at : -at - t, w, h, t, m, only]
}
/** Lamps keep their exact brightness from afar: everything else is toned until the whole needs no correction. */
export function far(name: CityPropId, full: () => Part, blocks: Block[]): () => Part {
  return () => {
    const target = measure(full())
    let k = 1
    const make = (): Part => ({ name, solids: { unit: 1, origin: [0, 0, 0], blocks: blocks.map(([x, y, z, w, h, d, m, skip]) => {
      const [r, g, b] = blend([m]).tones[0]!
      return [x, y, z, w, h, d, m.glow ? m : plain([Math.min(1, r * k), Math.min(1, g * k), Math.min(1, b * k)]), skip] as Block
    }) } })
    for (let i = 0; i < 14; i++) { const t = match(measure(make()), target).voxel; if (Math.abs(t - 1) < 0.001) break; k = Math.max(0.35, Math.min(1.6, k * t ** 0.5)) }
    return make()
  }
}
/** The solids of a prop as blocks. `keep` picks them by index. */
export const solidBlocks = (name: CityPropId, paint: (p: Solid, i: number) => Mat | null): Block[] =>
  (CITY_PROPS[name].solid as Solid[]).flatMap((p, i) => { const m = paint(p, i); return m ? [B(m, ...p)] : [] })
/** A smooth model with its distant versions. */
export type CityModel = Drawn
export const city = (m: Record<string, CityModel>): City => ({ MODELS: Object.fromEntries(Object.entries(m).map(([n, d]) => [n, d.full])), FAR: Object.fromEntries(Object.entries(m).map(([n, d]) => [n, d.far])) })
export type City = { MODELS: Record<string, () => Part>; FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> }
