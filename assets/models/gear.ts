// Smooth bevelled flagpole with a wavy double-sided team pennant.
import { Smooth, type P3 } from '../bevel.ts'
import type { Part } from '../glb.ts'
import * as p from '../palette.ts'

export function flag(): Part {
  const pole = new Smooth(0, { ground: true, dark: 0.44 })
  // Stepped stone plinth & iron collar
  pole.box(p.stone, 0, 0, 0, 0.5, 0.1, 0.5, 0.025)
  pole.box(p.stoneDark, 0, 0.1, 0, 0.36, 0.1, 0.36, 0.02)
  pole.can(p.iron, 0, 0.2, 0, 0.11, 0.15, 10)
  // Smooth tapered wooden pole with rope lashings & finial ball
  pole.can(p.beamPale, 0, 0.25, 0, 0.058, 2.48, 10, 0.044)
  for (const y of [0.6, 1.7, 2.55]) pole.can(p.ropeFlat, 0, y, 0, 0.068, 0.06, 10)
  pole.can(p.steelPale, 0, 2.68, 0, 0.088, 0.06, 10)
  pole.ball(p.steelPale, 0, 2.8, 0, 0.075, 0.075, 10)

  // Smooth rippling double-sided cloth banner with swallowtail trailing notch and diamond stripe
  const cloth = new Smooth(0, { ground: false, dark: 0.4 })
  const cols = 12, rows = 4, W = 1.48, H = 0.88
  const pt = (u: number, v: number): P3 => {
    const x = u * W
    const z = Math.sin(u * Math.PI * 2.15) * u * 0.14
    const drop = -u * 0.08
    const notch = u > 0.84 ? Math.max(0, 1 - Math.abs(v - 0.5) * 3.8) * (u - 0.84) * 1.1 : 0
    return [x - notch, v * H + drop, z]
  }
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const u0 = i / cols, u1 = (i + 1) / cols, v0 = j / rows, v1 = (j + 1) / rows
      const um = (u0 + u1) * 0.5, vm = (v0 + v1) * 0.5
      const band = j === 0 || j === rows - 1
      const diamond = Math.abs(um - 0.46) * 1.3 + Math.abs(vm - 0.5) * 1.0 < 0.24
      const m = band || diamond ? p.teamShade : p.team
      cloth.sheet(m, [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)], 1 - u0 * 0.06)
    }
  }

  return {
    name: 'flag',
    mesh: pole.done(2.9),
    children: [{ name: 'cloth', at: [0.05, 1.68, 0], mesh: cloth.done(1.0) }],
  }
}
