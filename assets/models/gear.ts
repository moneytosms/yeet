import { Vox } from '../voxel.ts'
import type { Part } from '../glb.ts'
import * as p from '../palette.ts'

const LOOK = { size: 0.0625, tol: 0.11, soft: 1.6, wear: 0.45, dark: 0.3, reach: 9 }

export function flag(): Part {
  const v = new Vox(12, 56, 12, 4)
  v.box(1, 0, 1, 10, 2, 10, p.stone).box(2, 2, 2, 8, 2, 8, p.stoneDark).cyl(1, 6, 4, 6, 2.2, 3, p.iron)
  v.box(5, 4, 5, 2, 50, 2, p.beamPale)
  for (const y of [12, 34, 51]) v.cyl(1, 6, y, 6, 1.6, 1, p.rope)
  v.cyl(1, 6, 54, 6, 1.9, 1, p.steelPale).box(5, 55, 5, 2, 2, 2, p.steelPale)
  // Cloth flies towards +X, rippling, with a bleached band and a torn end
  const c = new Vox(30, 20, 9, 3)
  for (let x = 0; x < 30; x++) {
    const z = 4 + Math.round(Math.sin(x / 4.2) * (x / 30) * 2.6), drop = Math.round((x / 30) * 2), torn = x > 26 ? [3, 0, 5][x % 3]! : 0
    c.box(x, 1 - drop + torn, z, 1, 18 - torn * 1.5, 1, p.team)
    c.box(x, 1 - drop + torn, z, 1, 18 - torn * 1.5, 1, (_x, y) => (y + drop === 4 || y + drop === 15 ? p.teamShade : undefined))
    if (Math.abs(x - 13) < 4) c.box(x, 10 - drop - (4 - Math.abs(x - 13)), z, 1, 2 * (4 - Math.abs(x - 13)), 1, p.teamShade)
  }
  return {
    name: 'flag', grids: [{ vox: v, opts: { ...LOOK, size: 0.05, origin: [6, 0, 6], ground: true } }],
    children: [{ name: 'cloth', at: [0.05, 1.68, 0], grids: [{ vox: c, opts: { ...LOOK, size: 0.05, origin: [0, 0, 4], tol: 0.2, dark: 0.45 } }] }],
  }
}
