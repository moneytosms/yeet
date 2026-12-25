// Loose things: the duck and everybody who works for it, food, traffic, rubbish and planters.
import { CITY_PROPS, type CityPropId } from '../../../src/shared/props/city.ts'
import type { Part as Solid } from '../../../src/shared/props/def.ts'
import { smooth, type Smooth } from '../../bevel.ts'
import type { Mat } from '../../voxel.ts'
import { FURN as f } from '../rooms.ts'
import { c, city, type CityModel } from './kit.ts'
import { roundedText } from './type.ts'

const draw = (id: CityPropId, make: (s: Smooth, solid: Solid[]) => void): CityModel =>
  smooth(id, CITY_PROPS[id].size[1], (s) => make(s, CITY_PROPS[id].solid as Solid[]))
const bev = (s: Smooth, b = 0.04) => (s.level ? 0 : b)

/** Smooth duck, any size: higher-segment body, rounded wings, head, shiny eyes with highlight dot and curved bill. */
const duckling = (s: Smooth, k: number, y: number, z: number, n = 22) => {
  s.lathe(c.duck, 0, y, z - 0.4 * k, ([[0, 0], [2.2, 0], [2.75, 0.65], [2.95, 1.5], [2.88, 2.3], [2.45, 3.0], [1.7, 3.55], [0, 3.85]] as [number, number][]).map(([r, h]) => [r * k, h * k]), n, true)
  s.ball(c.duck, 0, y + 5.38 * k, z + 1.18 * k, 1.98 * k, 2.06 * k, n)
  // Smooth sculpted tail wedge
  s.prism(c.duck, 'x', -0.9 * k, 0.9 * k, [[z - 2.2 * k, y + 2.2 * k], [z - 3.9 * k, y + 3.45 * k], [z - 2.05 * k, y + 3.35 * k]])
  // Rounded bill with upper/lower contour
  s.lathe(c.bill, 0, y + 4.7 * k, z + 2.95 * k, [[0, 0], [0.95 * k, 0.08 * k], [1.14 * k, 0.34 * k], [0.95 * k, 0.6 * k], [0.55 * k, 0.72 * k], [0, 0.76 * k]], Math.max(10, Math.round(n * 0.7)), true)
  s.mid(() => {
    for (const x of [-1, 1]) {
      s.ball(c.duckShade, x * 2.52 * k, y + 1.92 * k, z - 0.58 * k, 0.44 * k, 0.92 * k, Math.max(8, Math.round(n * 0.6)))
      s.ball(c.dark, x * 0.86 * k, y + 5.95 * k, z + 2.7 * k, 0.27 * k, 0.33 * k, 12)
    }
  })
  s.near(() => {
    for (const x of [-1, 1]) {
      // Crisp specular glint dot on eyes + soft rosy cheek tint
      s.ball(c.paper, x * 0.92 * k, y + 6.08 * k, z + 2.92 * k, 0.09 * k, 0.1 * k, 8)
      s.ball(c.coralFlat, x * 1.48 * k, y + 5.25 * k, z + 2.22 * k, 0.26 * k, 0.16 * k, 8)
    }
  })
}

const stall = (id: CityPropId, cloth: Mat, sign: string, wares: (s: Smooth) => void) => draw(id, (s, [table, wall, roof]) => {
  s.box(c.wood, ...table!, bev(s, 0.05)).box(c.mintFlat, ...wall!, bev(s, 0.05))
  const n = s.level === 2 ? 2 : 6, segs = s.level === 0 ? 5 : 1
  // Curved striped canopy with scalloped front valance
  for (let i = 0; i < n; i++) {
    const x0 = -2 + (4 / n) * i, x1 = x0 + 4 / n, m = i % 2 ? c.creamFlat : cloth
    for (let k = 0; k < segs; k++) {
      const t0 = k / segs, t1 = (k + 1) / segs
      const y0 = roof![1] + 0.1 + 0.26 * Math.sin(t0 * Math.PI), z0 = -1.5 + t0 * 3
      const y1 = roof![1] + 0.1 + 0.26 * Math.sin(t1 * Math.PI), z1 = -1.5 + t1 * 3
      if (s.level) s.box(m, (x0 + x1) / 2, roof![1], 0, 4 / n, 0.36, 3, 0)
      else s.sheet(m, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]])
    }
    if (s.level === 0) {
      s.sheet(m, [[x0, roof![1] + 0.02, 1.5], [x1, roof![1] + 0.02, 1.5], [x1, roof![1] + 0.14, 1.5], [x0, roof![1] + 0.14, 1.5]])
    }
  }
  for (const x of [-1.9, 1.9]) s.can(c.trim, x, 1.1, 1.3, 0.06, 1.55, 8)
  s.near(() => {
    s.box(c.trim, 0, 2.63, 1.52, 3.6, 0.42, 0.06, 0.02)
    roundedText(s, c.creamFlat, sign, 0, 2.71, 1.555, 0.26, 0.02, 0.17)
    s.box(c.trim, 0, 0.8, -1.52, 2.0, 0.8, 0.06, 0.02)
    s.at(0, 1.04, -1.555, 180, () => roundedText(s, c.mintGlow, 'PSST', 0, 0, 0, 0.32, 0.02))
  })
  s.near(() => {
    // Counter wood overhang lip + hanging warm lanterns + wares
    s.box(c.woodPale, 0, 1.04, 0, table![3] + 0.12, 0.09, table![5] + 0.12, 0.025)
    for (const x of [-1.2, 0, 1.2]) {
      s.tube(c.dark, [[x, roof![1] + 0.2, 1.2], [x, 2.62, 1.2]], 0.015, 4)
      s.ball(c.warm, x, 2.5, 1.2, 0.14, 0.14, 10)
    }
    wares(s)
  })
})

/** Rounded tire with alloy rim and hub cap. */
const wheel = (s: Smooth, x: number, z: number, r: number) => s.at(x, r, z, 0, () => {
  s.can(f.rubber, 0, -0.12, 0, r, 0.24, s.level === 0 ? 18 : 12, r, 0.04)
  s.near(() => {
    s.can(c.greyPale, 0, x > 0 ? -0.135 : 0.095, 0, r * 0.56, 0.04, 12)
    s.can(c.steel, 0, x > 0 ? -0.145 : 0.115, 0, r * 0.22, 0.03, 8)
  })
}, 0, 90)

export const THINGS = city({
  city_duck: draw('city_duck', (s) => duckling(s, 1, 0, 0, s.level === 0 ? 18 : 12)),
  city_duckling: draw('city_duckling', (s) => duckling(s, 0.12, 0, 0, s.level === 0 ? 9 : 6)),
  city_idol: draw('city_idol', (s) => {
    s.box(c.slate, 0, 0, 0, 2.2, 0.3, 2.2, bev(s, 0.06)).box(c.concrete, 0, 0.3, 0, 2, 0.6, 2, bev(s, 0.06))
    s.near(() => s.box(c.paper, 0, 0.86, 0, 2.1, 0.06, 2.1, 0))
    duckling(s, 0.27, 0.9, 0, s.level === 0 ? 12 : 8)
    s.near(() => {
      roundedText(s, c.red, 'DUCK', 0, 0.44, 1.005, 0.32, 0.025, 0.18)
      s.lathe(c.red, 0, 2.86, 0.3, [[0.3, 0], [0.33, 0.12], [0.22, 0.16]], 10)
    })
  }),
  city_pin: draw('city_pin', (s) =>
    s.lathe((i) => (i === 5 || i === 6 ? c.coralFlat : c.paper), 0, 0, 0, [[0, 0], [0.34, 0], [0.5, 0.45], [0.55, 0.9], [0.46, 1.3], [0.28, 1.72], [0.27, 1.98], [0.36, 2.38], [0.28, 2.68], [0, 2.8]], s.level === 0 ? 18 : 12, true),
  ),
  city_ball: draw('city_ball', (s) => {
    s.ball(c.trim, 0, 1.2, 0, 1.2, 1.2, s.level === 0 ? 22 : 16)
    s.near(() => {
      for (const [x, z] of [[-0.25, 0.2], [0.25, 0.2], [0, -0.3]] as const) s.ball(c.mintFlat, x, 2.28, z, 0.13, 0.08, 10)
    })
  }),
  city_stall_a: stall('city_stall_a', c.coralFlat, 'NOODLES', (s) => {
    for (const x of [-1.4, -0.7, 0.1]) {
      s.lathe(c.paper, x, 1.13, 1.1, [[0.12, 0], [0.25, 0.18], [0.21, 0.18], [0, 0.12]], 14)
      s.can(c.amberPaint, x, 1.22, 1.1, 0.19, 0.03, 12)
      s.tube(c.woodPale, [[x + 0.05, 1.25, 1.0], [x + 0.26, 1.44, 1.2]], 0.015, 5)
    }
    s.can(c.steel, 1.2, 1.13, 1.05, 0.27, 0.16, 14)
  }),
  city_stall_b: stall('city_stall_b', c.mintFlat, 'SOCKS', (s) => {
    for (let i = 0; i < 8; i++) {
      const m = [c.coralFlat, c.paper, c.amberPaint, c.leafB][i % 4]!
      s.box(m, -1.6 + i * 0.45, 1.3, -1.07, 0.16, 0.6, 0.07, 0.025).box(m, -1.5 + i * 0.45, 1.3, -1.07, 0.3, 0.16, 0.07, 0.025)
    }
  }),
  city_bowl: draw('city_bowl', (s) => {
    s.lathe((i) => (i === 2 ? c.coralFlat : c.mintFlat), 0, 0, 0, [[2.75, 0], [2.9, 0.48], [2.98, 1.02], [3, 1.3], [2.6, 1.3], [2.35, 0.4]], s.level === 0 ? 26 : 20, false)
    s.lathe(c.amberPaint, 0, 0, 0, [[2.4, 0.4], [0, 0.4]], s.level === 0 ? 26 : 20)
    s.near(() => {
      for (let i = 0; i < 7; i++) s.tube(c.creamFlat, [[-1.6 + i * 0.52, 0.42, -1.3], [-1.2 + i * 0.52, 0.48, 0], [-1.7 + i * 0.52, 0.42, 1.4]], 0.075, 8)
      s.lathe(c.paper, 1.2, 0.4, 1, [[0.6, 0], [0, 0.07]], 16).lathe(c.duck, 1.2, 0.45, 1, [[0.28, 0], [0, 0.07]], 12)
      // Scallion rings
      for (const [gx, gz] of [[-0.6, 0.6], [0.2, -0.5], [-0.9, -0.7]] as const) s.can(c.leafB, gx, 0.43, gz, 0.13, 0.04, 10)
    })
    for (const x of [0.4, 0.9]) s.tube(c.coralFlat, [[x, 0.5, 1.6], [x + 0.3, 3.5, 2.9]], 0.095, 10)
  }),
  city_ac: draw('city_ac', (s, [p]) => {
    s.box(c.greyPale, ...p!, bev(s, 0.07))
    s.near(() => {
      // Corner rubber mounting feet + top cap lip
      for (const fx of [-0.95, 0.95]) for (const fz of [-0.5, 0.5]) s.box(c.dark, fx, 0, fz, 0.2, 0.08, 0.18, 0.02)
      s.box(c.concrete, 0, p![1] + p![4] - 0.06, 0, p![3] + 0.06, 0.08, p![5] + 0.06, 0.025)
      for (const x of [-0.55, 0.55]) {
        // Fan shroud ring + recessed spinning blades
        s.at(x, 0.72, 0.705, 0, () => {
          s.lathe(c.dark, 0, 0, 0, [[0.47, 0], [0.47, 0.025], [0, 0.025]], 18)
          s.lathe(c.steel, 0, 0.02, 0, [[0.49, 0], [0.49, 0.04], [0.44, 0.04], [0.44, 0]], 18)
        }, 90)
        for (let i = 0; i < 4; i++) s.at(x, 0.72, 0.73, 0, () => s.box(c.steel, 0, -0.05, 0, 0.82, 0.11, 0.025, 0.01), 0, i * 45)
        s.at(x, 0.72, 0.745, 0, () => s.can(c.dark, 0, 0, 0, 0.1, 0.03, 10), 90)
      }
    })
  }),
  city_skylight: draw('city_skylight', (s) => {
    s.box(c.trim, 0, 0, 0, 4, 0.9, 2.6, bev(s, 0.05)).box(c.warm, 0, 0.9, 0, 3.6, 0.06, 2.2, bev(s, 0.02))
    s.mid(() => { for (const x of [-0.9, 0, 0.9]) s.box(c.trim, x, 0.9, 0, 0.12, 0.1, 2.4, bev(s, 0.02)) })
    s.near(() => { for (const z of [-1.15, 1.15]) s.box(c.steel, 0, 0.89, z, 3.8, 0.12, 0.1, 0.02) })
  }),
  city_taxi: draw('city_taxi', (s) => {
    // Sculpted lower body + cab greenhouse + rounded roof + roof taxi lamp
    s.box(c.mintFlat, 0, s.level === 2 ? 0 : 0.28, 0, 2, s.level === 2 ? 0.95 : 0.67, 4.4, bev(s, 0.16))
    s.prism(c.glassB, 'x', -0.84, 0.84, [[-1.45, 0.94], [0.85, 0.94], [0.45, 1.5], [-1.1, 1.5]], { shade: true })
    s.box(c.creamFlat, 0, 1.48, -0.32, 1.7, 0.09, 1.6, bev(s, 0.04))
    s.box(c.amber, 0, 1.56, -0.3, 0.72, 0.16, 0.3, bev(s, 0.04))
    s.mid(() => { for (const x of [-0.88, 0.88]) for (const z of [-1.4, 1.4]) wheel(s, x, z, 0.35) })
    s.near(() => {
      // Round headlights & taillights with dark bezels
      for (const x of [-0.66, 0.66]) {
        s.at(x, 0.62, 2.21, 0, () => {
          s.can(c.dark, 0, 0, 0, 0.17, 0.03, 12)
          s.can(c.warm, 0, 0.02, 0, 0.13, 0.03, 12)
        }, 90)
        s.box(c.red, x, 0.56, -2.21, 0.38, 0.16, 0.04, 0.02)
      }
      // Front grill + rounded bumpers + side mirrors
      s.box(c.dark, 0, 0.52, 2.205, 0.82, 0.2, 0.03, 0.015)
      for (const z of [2.22, -2.22]) s.box(c.greyPale, 0, 0.3, z, 1.88, 0.16, 0.1, 0.04)
      for (const x of [-0.98, 0.98]) s.box(c.mintFlat, x, 0.98, 0.58, 0.16, 0.1, 0.14, 0.03)
      // Cleanly offset checker stripe (zero z-fighting)
      for (let n = 0; n < 12; n++) for (const x of [-1.015, 1.015]) s.box(n % 2 ? c.paper : c.trim, x, 0.66, -1.32 + n * 0.24, 0.025, 0.12, 0.235)
    })
  }),
  city_bus: draw('city_bus', (s) => {
    s.box(c.coralFlat, 0, s.level === 2 ? 0 : 0.28, 0, 2.8, 2.7, 10, bev(s, 0.16))
    s.box(c.creamFlat, 0, 2.95, 0, 2.62, 0.24, 9.72, bev(s, 0.1))
    for (const x of [-1.41, 1.41]) {
      if (s.level) s.box(c.warm, x, 1.5, 0, 0.03, 1.1, 9)
      else for (let n = 0; n < 6; n++) s.box(n % 3 === 1 ? c.glassB : c.warm, x, 1.5, -3.9 + n * 1.56, 0.04, 1.1, 1.36, 0.02)
    }
    s.box(c.glassB, 0, 1.25, 5.01, 2.34, 1.2, 0.05, bev(s, 0.03))
    s.mid(() => {
      for (const x of [-1.22, 1.22]) for (const z of [-3.2, 3.2]) wheel(s, x, z, 0.5)
      s.box(c.trim, 0, 2.52, 5.02, 2.34, 0.42, 0.06, bev(s, 0.02))
      roundedText(s, c.amber, 'NOT IT', 0, 2.59, 5.055, 0.27, 0.02, 0.18)
      s.box(c.glassB, 0, 1.4, -5.01, 2, 1.1, 0.04)
    })
    s.near(() => {
      for (const z of [5.02, -5.02]) s.box(c.greyPale, 0, 0.34, z, 2.68, 0.2, 0.12, 0.04)
      for (const x of [-1.0, 1.0]) {
        s.at(x, 0.72, 5.03, 0, () => s.can(c.warm, 0, 0, 0, 0.16, 0.04, 12), 90)
        s.box(c.red, x, 0.65, -5.02, 0.42, 0.22, 0.05, 0.025)
      }
      // Side mirrors + AC roof pod
      for (const x of [-1.46, 1.46]) s.box(c.dark, x, 1.85, 4.6, 0.18, 0.34, 0.14, 0.03)
      s.box(c.paper, 0, 3.16, -1.2, 1.5, 0.13, 2.4, 0.04)
    })
  }),
  city_vending: draw('city_vending', (s, [p]) => {
    s.box(c.coralFlat, ...p!, bev(s, 0.07))
    s.box(c.warm, -0.18, 0.65, 0.505, 0.92, 1.3, 0.03)
    s.near(() => {
      // Dark window bezel + shelves + round drink cans!
      for (const y of [0.65, 1.05, 1.45]) {
        s.box(c.trim, -0.18, y, 0.52, 0.94, 0.05, 0.05, 0.01)
        for (let n = 0; n < 4; n++) {
          s.can([c.mintFlat, c.coralFlat, c.leaf][(n + (y * 10 | 0)) % 3]!, -0.51 + n * 0.22, y + 0.05, 0.535, 0.065, 0.24, 10)
        }
      }
      s.box(c.creamFlat, 0.5, 0.9, 0.51, 0.22, 0.72, 0.05, 0.02)
      s.box(c.dark, -0.18, 0.22, 0.51, 0.84, 0.28, 0.05, 0.02)
      // Coin return + top glow stripe
      s.box(c.mintGlow, -0.18, 1.98, 0.51, 0.96, 0.08, 0.03, 0.01)
    })
  }),
  city_dumpster: draw('city_dumpster', (s) => {
    s.box(c.leaf, 0, 0.1, 0, 2.5, 1.05, 1.4, bev(s, 0.05))
    s.box(c.steel, -0.02, 1.15, 0, 2.6, 0.14, 1.5, bev(s, 0.05))
    s.near(() => {
      for (const x of [-0.9, 0, 0.9]) s.box(c.leafB, x, 0.16, 0, 0.12, 0.94, 1.48, 0.025)
      roundedText(s, c.paper, 'NO', 0.48, 0.48, 0.72, 0.36, 0.02, 0.18)
      // Caster wheels
      for (const x of [-0.95, 0.95]) for (const z of [-0.48, 0.48]) {
        s.at(x, 0.09, z, 0, () => s.can(c.dark, 0, -0.05, 0, 0.09, 0.1, 10), 0, 90)
      }
      // Split lid seam & hinge bar
      s.box(c.dark, 0, 1.29, 0, 0.04, 0.03, 1.5)
      s.tube(c.dark, [[-1.1, 1.22, -0.74], [1.1, 1.22, -0.74]], 0.03, 6)
    })
  }),
  // FIXED: Flowers are firmly anchored on green stems emerging straight out of the lush foliage mounds!
  city_planter: draw('city_planter', (s, [p]) => {
    const [, py, , pw, ph, pd] = p!
    s.box(c.concrete, ...p!, bev(s, 0.07))
    s.near(() => {
      // Stepped bevelled rim cap + dark recessed soil bed inside
      s.box(c.greyPale, 0, py + ph - 0.12, 0, pw + 0.08, 0.12, pd + 0.08, 0.035)
      s.box(c.dark, 0, py + ph - 0.01, 0, pw - 0.24, 0.03, pd - 0.24, 0, { skip: 'y' })
    })
    const bushes: [number, number, Mat][] = [
      [-1.3, 0.56, c.leaf], [-0.3, 0.72, c.leafB], [0.65, 0.6, c.leaf], [1.38, 0.48, c.leafB],
    ]
    for (const [x, r, m] of bushes) {
      const cy = py + ph - 0.04 + r * 0.42
      s.ball(m, x, cy, 0, r * 1.02, r * 0.88, s.level === 0 ? 14 : 9)
      s.near(() => {
        // Flowers seated directly INSIDE the bush surface (zero floating!)
        const fCount = r > 0.6 ? 3 : 2
        for (let k = 0; k < fCount; k++) {
          const ang = -0.65 + k * 0.65
          const fx = x + Math.sin(ang) * r * 0.72
          const fy = cy + Math.cos(ang * 0.6) * r * 0.74
          const fz = r * 0.56
          s.ball(k % 2 ? c.coralFlat : c.amber, fx, fy, fz, 0.1, 0.09, 8)
        }
      })
    }
  }),
  city_poster: draw('city_poster', (s) => {
    s.box(c.creamFlat, 0, 0, -0.05, 3.6, 3.5, 0.08, bev(s, 0.03))
    s.box(c.coralFlat, 0, 0.2, 0.0, 3.2, 3.1, 0.04, bev(s, 0.02))
    s.near(() => {
      roundedText(s, c.paper, 'LOST', 0, 2.52, 0.025, 0.46, 0.02, 0.18)
      roundedText(s, c.paper, '1 DUCK', 0, 0.36, 0.025, 0.42, 0.02, 0.18)
      const disc2 = (m: Mat, cx: number, cy: number, rx: number, ry: number, z: number, n = 16) =>
        s.face(m, Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z] as [number, number, number] }))
      disc2(c.duck, -0.05, 1.48, 0.72, 0.42, 0.04)
      disc2(c.duck, 0.48, 2.0, 0.42, 0.42, 0.045)
      disc2(c.bill, 0.92, 1.96, 0.22, 0.12, 0.05)
      disc2(c.dark, 0.58, 2.08, 0.06, 0.07, 0.055, 10)
    })
  }),
})
