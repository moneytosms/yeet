// Roofs and what hangs between them: stairs, bridges, billboards, neon, washing, the crane.
import { CITY_PROPS, type CityPropId } from '../../../src/shared/props/city.ts'
import type { Part as Solid } from '../../../src/shared/props/def.ts'
import { smooth, type P3, type Smooth } from '../../bevel.ts'
import type { Mat } from '../../voxel.ts'
import { cityRail } from './arch.ts'
import { c, city, type CityModel } from './kit.ts'
import { roundedDown, roundedText } from './type.ts'

const draw = (id: CityPropId, f: (s: Smooth, solid: Solid[]) => void, ground = true): CityModel =>
  smooth(id, CITY_PROPS[id].size[1], (s) => f(s, CITY_PROPS[id].solid as Solid[]), { ground })
const air = (id: CityPropId, f: (s: Smooth, solid: Solid[]) => void) => draw(id, f, false)
const bev = (s: Smooth, b = 0.04) => (s.level ? 0 : b)

/** Flat round disc facing +Z. */
const disc = (s: Smooth, m: Mat, x: number, y: number, r: number, up = r, z = 0.03) => {
  const n = s.level ? 8 : 22
  const p = Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * up, z] as P3)
  s.face(m, p)
}

const board = (id: CityPropId, paper: Mat, art: (s: Smooth) => void) => air(id, (s, [face, walk, ...legs]) => {
  s.box(c.trim, ...face!, bev(s, 0.06)).box(paper, 0, 1.7, -0.17, 13.5, 5, 0.06, 0, { skip: 'z' }).box(c.steel, ...walk!)
  for (const l of legs) s.box(c.steel, ...l, bev(s))
  s.near(() => {
    // Frame lip around billboard border
    for (const y of [1.62, 6.72]) s.box(c.dark, 0, y, -0.19, 13.7, 0.14, 0.14, 0.02)
    for (const x of [-6.8, 6.8]) s.box(c.dark, x, 1.62, -0.19, 0.14, 5.2, 0.14, 0.02)
    // Back diagonal truss braces
    for (const x of [-4.5, 0, 4.5]) s.tube(c.steel, [[x, 1.7, 0.1], [x, 0.1, 0.9]], 0.05, 6)
    // Hooded front spotlights on curved arms
    for (let x = -5.4; x <= 5.4; x += 3.6) {
      s.tube(c.dark, [[x, 1.55, -0.1], [x, 1.4, -1.05]], 0.035, 6)
      s.box(c.dark, x, 1.38, -1.08, 0.56, 0.16, 0.28, 0.02)
      s.box(c.amber, x, 1.46, -1.02, 0.42, 0.09, 0.18, 0.01)
    }
  })
  s.mid(() => {
    s.at(0, 0, -0.19, 180, () => art(s))
    s.at(0, 0, 0.34, 0, () => roundedText(s, c.greyPale, 'BACK', 0, 3.3, 0.02, 1.5, 0.03))
  })
})

const neon = (id: CityPropId, word: string, ink: Mat, tube: Mat) => air(id, (s, [p]) => {
  s.box(c.dark, ...p!, bev(s))
  for (const side of [-90, 90]) s.at(side / 300, 0, 0, side, () => {
    if (s.level === 2) s.mid(() => roundedDown(s, ink, word, 0, 6.28, 0.01, 1.05, 1.42, 0.045, 0.19))
    else roundedDown(s, ink, word, 0, 6.28, 0.01, 1.05, 1.42, 0.045, 0.19)
    s.mid(() => {
      for (const x of [-1.15, 1.15]) s.box(tube, x, 0.15, 0.03, 0.09, 6.7, 0.05, 0, { skip: 'z' })
      for (const y of [0.15, 6.76]) s.box(tube, 0, y, 0.03, 2.3, 0.09, 0.05, 0, { skip: 'z' })
    })
    s.near(() => {
      for (const x of [-1.12, 1.12]) for (const y of [0.4, 2.3, 4.4, 6.4]) s.can(c.steel, x, y, 0.02, 0.04, 0.06, 6)
    })
  })
})

const edge = (id: CityPropId) => draw(id, (s, solid) => {
  for (const [x, y, z, w, h, d] of solid) {
    if (h > 1.2) {
      s.box(c.greyPale, x, y, z, w, h, d, bev(s, 0.08))
      s.near(() => {
        s.box(c.concrete, x, y + h - 0.1, z, w + 0.12, 0.12, d + 0.12, 0.03)
        for (const v of [0.3, 0.56, 0.82]) {
          s.box(c.dark, x, v, z, w + 0.03, 0.09, d * 0.68, 0.01)
          s.box(c.dark, x, v, z, w * 0.68, 0.09, d + 0.03, 0.01)
        }
        // Small roof vent cap
        s.can(c.steel, x + 0.2, y + h, z - 0.1, 0.14, 0.18, 10)
      })
    } else {
      s.box(c.cream, x, y, z, w, h - 0.12, d, 0, { skip: 'Y' })
      s.box(c.coralFlat, x, h - 0.12, z, w + 0.06, 0.12, d + 0.06, bev(s, 0.035))
      s.near(() => s.box(c.paper, x, h - 0.03, z, w + 0.08, 0.045, d + 0.08, 0.015))
    }
  }
})

const cloth: [number, number, number, Mat, number][] = [
  [-3, 0.9, 1.3, c.coralFlat, -0.25], [-1.6, 1.2, 0.9, c.paper, -0.25], [-0.2, 0.7, 1.5, c.mintFlat, -0.25],
  [1.4, 1.5, 1.1, c.creamFlat, -0.25], [3, 0.8, 1.4, c.amberPaint, -0.25], [-2.3, 1, 1.4, c.mintFlat, 0.25],
  [0.8, 0.6, 0.7, c.coralFlat, 0.25], [2.3, 0.9, 1.2, c.paper, 0.25],
]

/** Smooth arched canopy roof in alternating stripes with scalloped valance and corner brackets. */
function archedCanopy(s: Smooth, y: number, w: number, d: number, rise: number, stripes: number, a: Mat, b: Mat): void {
  const sw = w / stripes, segs = s.level === 0 ? 6 : 2
  const arc = (t: number): [number, number] => [((t - 0.5) * d), y + rise * Math.sin(t * Math.PI)]
  for (let i = 0; i < stripes; i++) {
    const x0 = -w / 2 + i * sw, x1 = x0 + sw, m = i % 2 ? b : a
    for (let k = 0; k < segs; k++) {
      const [z0, y0] = arc(k / segs), [z1, y1] = arc((k + 1) / segs)
      s.sheet(m, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]])
    }
    // Front and back valance skirts
    for (const side of [-1, 1]) {
      const z = side * (d / 2)
      s.sheet(m, [[x0, y - 0.26, z], [x1, y - 0.26, z], [x1, y, z], [x0, y, z]])
      s.near(() => {
        const xm = (x0 + x1) / 2
        s.sheet(m, [[x0, y - 0.26, z], [xm, y - 0.36, z], [x1, y - 0.26, z]])
      })
    }
  }
}

export const ROOFS = city({
  city_escape: draw('city_escape', (s, solid) => {
    for (const [x, y, z, w, h, d] of solid) {
      s.box(c.steel, x, y + h - 0.12, z, w, 0.12, d, bev(s, 0.025))
      s.box(c.trim, x, y, z, w, h - 0.12, d, 0, { skip: 'Y' })
    }
    if (solid.length >= 2) s.near(() => {
      // Diagonal steel stringers + slender safety handrail
      const a = solid[0]!, b = solid[solid.length - 1]!
      for (const sx of [-0.92, 0.92]) {
        const y0 = Math.min(4.06, a[1] + a[4] + 0.55), y1 = Math.min(4.06, b[1] + b[4] + 0.1)
        s.tube(c.steel, [[sx, a[1] + 0.1, a[2]], [sx, b[1] + 0.1, b[2]]], 0.048, 6)
        s.tube(c.amberPaint, [[sx, y0, a[2]], [sx, y1, b[2]]], 0.03, 6)
        for (const [st, ty] of [[a, y0], [b, y1]] as const) {
          s.tube(c.trim, [[sx, st[1] + st[4], st[2]], [sx, ty, st[2]]], 0.026, 6)
        }
      }
    })
  }),
  city_skybridge: air('city_skybridge', (s, [floor, ...sides]) => {
    s.box({ all: c.trim, Y: c.greyPale }, ...floor!, bev(s))
    for (const p of sides) cityRail(s, p, c.mintFlat)
    s.near(() => {
      for (let z = -5; z <= 5; z += 2) {
        for (const x of [-1.52, 1.52]) s.box(c.warm, x, 0.2, z, 0.05, 0.12, 0.4, 0.01)
        // Underside cross ribs
        s.box(c.dark, 0, -0.06, z, 2.9, 0.12, 0.14, 0.02)
      }
    })
  }),
  city_plank: air('city_plank', (s, [p]) => {
    s.box(c.woodPale, ...p!, bev(s, 0.035))
    s.mid(() => { for (const x of [-2, 2]) s.box(c.hazard, x, 0.02, 0, 0.25, 0.3, 1.62) })
    s.near(() => { for (const z of [-0.52, 0, 0.52]) s.box(c.wood, 0, p![1] + p![4] - 0.01, z, p![3] - 0.12, 0.02, 0.04) })
  }),
  city_deck: air('city_deck', (s, [p]) => {
    s.box({ all: c.concrete, Y: c.roofB }, ...p!, bev(s))
    s.mid(() => { for (const z of [-4, 0, 4]) s.box(c.warm, 0, -0.06, z, 3, 0.08, 0.5, s.level ? 0 : 0.015) })
    s.near(() => { for (const z of [-4, 0, 4]) s.box(c.dark, 0, -0.02, z, 3.16, 0.06, 0.62, 0.015) })
  }),
  city_board_a: board('city_board_a', c.creamFlat, (s) => {
    roundedText(s, c.red, 'SLURP', 2.1, 4.1, 0.01, 1.45, 0.04, 0.18)
    roundedText(s, c.trim, 'TWICE A DAY', 2.1, 2.65, 0.01, 0.62, 0.025, 0.16)
    disc(s, c.coralFlat, -4.4, 3.1, 1.6, 1.1)
    disc(s, c.amber, -4.4, 3.85, 1.32, 0.42, 0.045)
    s.near(() => { for (const x of [-3.9, -3.5]) s.tube(c.wood, [[x, 3.8, 0.05], [x + 1.1, 6, 0.05]], 0.055, 8) })
  }),
  city_board_b: board('city_board_b', c.mintFlat, (s) => {
    roundedText(s, c.paper, 'DUCK SOAP', -1.8, 4.5, 0.01, 1.0, 0.04, 0.17)
    roundedText(s, c.trim, 'SMELLS LIKE DUCK', -1.8, 2.8, 0.01, 0.5, 0.025, 0.16)
    disc(s, c.duck, 4.6, 3.2, 1.5, 1.02)
    s.at(0, 0, 0.02, 0, () => { disc(s, c.duck, 5.2, 4.9, 0.92, 0.92); disc(s, c.bill, 6.1, 4.8, 0.48, 0.22) })
    s.at(0, 0, 0.045, 0, () => { disc(s, c.dark, 5.4, 5.2, 0.14); disc(s, c.paper, 5.45, 5.25, 0.05, 0.05, 0.04) })
  }),
  city_board_c: board('city_board_c', c.coralFlat, (s) => {
    roundedText(s, c.paper, 'VOTE', 1.6, 4.65, 0.01, 1.2, 0.04, 0.18)
    roundedText(s, c.warm, 'NOBODY', 1.6, 2.55, 0.01, 1.15, 0.04, 0.18)
    disc(s, c.trim, -4.6, 2.5, 1.5, 0.72)
    disc(s, c.skin, -4.6, 4.2, 1.02, 1.32, 0.04)
    s.box(c.trim, -4.6, 5.2, 0.03, 2.6, 0.2, 0.05, 0.02).box(c.trim, -4.6, 5.3, 0.03, 1.7, 1, 0.05, 0.02).box(c.trim, -4.6, 4.2, 0.05, 1.6, 0.3, 0.05, 0.02)
  }),
  // FIXED: water is cleanly inset inside the rim so ZERO z-fighting along the bottom outer edge!
  city_pool: draw('city_pool', (s, [water, ...rim]) => {
    const [wx, wy, wz, ww, wh, wd] = water!
    // Inset water strictly inside coping stones + lower height cleanly
    s.box(c.water, wx, wy + 0.02, wz, ww - 0.56, Math.max(0.16, wh - 0.06), wd - 0.56, 0, { skip: 'y' })
    for (const p of rim) {
      s.box(c.paper, p[0], p[1], p[2], p[3], p[4], p[5], bev(s, 0.08))
      s.near(() => s.box(c.creamFlat, p[0], p[1] + p[4] - 0.05, p[2], p[3] + 0.04, 0.07, p[5] + 0.04, 0.025))
    }
    s.near(() => {
      // Soft water glint strips cleanly above water surface
      for (let n = 0; n < 8; n++) {
        const x = -4 + ((n * 5) % 8.5), z = -4.6 + n * 1.15
        s.face(c.waterPale, [[x - 0.72, wy + wh - 0.035, z + 0.09], [x + 0.72, wy + wh - 0.035, z + 0.09], [x + 0.52, wy + wh - 0.035, z - 0.09], [x - 0.52, wy + wh - 0.035, z - 0.09]])
      }
      // Chrome pool coping grabs & step rails (stays within prop height bound)
      for (const lx of [-0.45, 0.45]) {
        s.tube(c.steel, [[lx, 0.3, 6.45], [lx, 0.56, 6.45], [lx, 0.56, 6.76], [lx, 0.48, 6.76]], 0.032, 8)
      }
      s.tube(c.steel, [[-0.45, 0.42, 6.42], [0.45, 0.42, 6.42]], 0.022, 6)
    })
  }),
  city_lane: draw('city_lane', (s, [p]) => {
    s.box(c.woodPale, ...p!, bev(s, 0.035))
    s.mid(() => {
      for (const x of [-2.1, 2.1]) s.box(c.trim, x, 0.3, 0, 0.5, 0.025, 20, 0, { skip: 'y' })
      s.box(c.coralFlat, 0, 0.305, 6.5, 3.7, 0.02, 0.16, 0, { skip: 'y' })
    })
    s.near(() => {
      // Bowling lane floorboards & target arrows
      for (let i = -3; i <= 3; i++) s.box(c.wood, i * 0.52, 0.302, 0, 0.02, 0.01, 19.6, 0, { skip: 'y' })
      for (let k = -2; k <= 2; k++) {
        const ax = k * 0.52, az = 1.8 + Math.abs(k) * 0.55
        s.face(c.dark, [[ax - 0.08, 0.315, az], [ax + 0.08, 0.315, az], [ax, 0.315, az - 0.4]])
      }
    })
  }),
  city_canopy: draw('city_canopy', (s, [roof, ...poles]) => {
    if (s.level === 0) archedCanopy(s, roof![1] + 0.1, 8, 6, 0.36, 10, c.coralFlat, c.creamFlat)
    else {
      const n = s.level === 2 ? 2 : 6, w = 8 / n
      for (let i = 0; i < n; i++) s.box(i % 2 ? c.creamFlat : c.coralFlat, -4 + w * (i + 0.5), roof![1], 0, w, 0.36, 6, 0)
    }
    for (const p of poles) {
      s.can(c.trim, p[0], p[1], p[2], 0.075, p[4], s.level === 0 ? 10 : 6)
      s.near(() => s.can(c.steel, p[0], p[1], p[2], 0.13, 0.14, 10))
    }
    s.near(() => {
      // Perimeter frame bar + hanging warm globe lanterns
      for (const z of [-2.85, 2.85]) s.tube(c.trim, [[-3.9, roof![1] + 0.04, z], [3.9, roof![1] + 0.04, z]], 0.035, 6)
      for (const x of [-3.9, 3.9]) s.tube(c.trim, [[x, roof![1] + 0.04, -2.85], [x, roof![1] + 0.04, 2.85]], 0.035, 6)
      for (const x of [-3, -1, 1, 3]) {
        s.tube(c.dark, [[x, roof![1] + 0.25, 0], [x, roof![1] - 0.18, 0]], 0.015, 4)
        s.ball(c.warm, x, roof![1] - 0.28, 0, 0.14, 0.14, 10)
      }
    })
  }),
  city_neon_a: neon('city_neon_a', 'BATH', c.warm, c.red),
  city_neon_b: neon('city_neon_b', 'SOUP', c.red, c.warm),
  city_neon_c: neon('city_neon_c', 'NOPE', c.amber, c.mintGlow),
  city_lamp: draw('city_lamp', (s) => {
    // Flared base, tapered round pole, curved swan-neck arm, hooded fixture with lens
    s.can(c.trim, -0.9, 0, 0, 0.13, 5.9, s.level === 0 ? 12 : 8, 0.085)
    s.near(() => {
      s.lathe(c.steel, -0.9, 0, 0, [[0.28, 0], [0.28, 0.16], [0.22, 0.4], [0.16, 0.72], [0.125, 0.85]], 12, true)
      s.tube(c.trim, [[-0.9, 5.88, 0], [-0.7, 6.2, 0], [-0.15, 6.28, 0], [0.68, 6.24, 0]], 0.06, 8)
    })
    s.box(c.trim, 0, 6.18, 0, 2.0, 0.12, 0.12, bev(s, 0.03))
    s.box(c.trim, 0.7, 6.08, 0, 1.02, 0.18, 0.46, bev(s, 0.06))
    s.box(c.warm, 0.7, 6.02, 0, 0.86, 0.07, 0.34, bev(s, 0.02))
  }),
  city_tank: draw('city_tank', (s, solid) => {
    for (const p of solid.slice(3)) {
      s.box(c.trim, ...p, bev(s, 0.03))
    }
    s.near(() => {
      // Cross braces between legs & access ladder
      s.tube(c.dark, [[-1.1, 0.2, 1.1], [1.1, 1.75, 1.1]], 0.035, 6)
      s.tube(c.dark, [[1.1, 0.2, 1.1], [-1.1, 1.75, 1.1]], 0.035, 6)
      for (const lx of [-0.22, 0.22]) s.tube(c.steel, [[lx, 0, 1.56], [lx, 5.0, 1.66]], 0.028, 6)
      for (let y = 0.4; y < 5; y += 0.45) s.tube(c.steel, [[-0.22, y, 1.57], [0.22, y, 1.57]], 0.022, 6)
    })
    s.lathe((i, a) => i > 1 ? c.mintFlat : Math.floor(a * 16) % 2 ? c.wood : c.brick, 0, 1.8, 0, [[0, 0], [1.6, 0], [1.6, 3.2], [1.74, 3.2], [0, 4.2]], s.level === 0 ? 20 : 12)
    s.near(() => {
      for (const y of [2.15, 3.1, 4.0, 4.85]) s.lathe(c.trim, 0, y, 0, [[1.6, 0], [1.665, 0], [1.665, 0.09], [1.6, 0.09]], 20)
      // Top finial cap
      s.can(c.steel, 0, 5.9, 0, 0.09, 0.22, 10, 0.03)
    })
  }),
  city_edge_a: edge('city_edge_a'),
  city_edge_b: edge('city_edge_b'),
  city_laundry: draw('city_laundry', (s, solid) => {
    for (const p of solid) s.box(c.trim, ...p, bev(s, 0.02))
    s.mid(() => {
      for (const z of [-0.25, 0.25]) s.tube(c.paper, [[-3.9, 2.64, z], [3.9, 2.64, z]], 0.022, 5)
      for (const x of [-3.9, 3.9]) s.box(c.trim, x, 2.58, 0, 0.12, 0.12, 0.6, bev(s, 0.02))
    })
    for (const [x, w, h, m, z] of cloth) {
      s.sheet(m, [[x - w / 2, 2.63 - h, z + 0.06], [x + w / 2, 2.63 - h, z - 0.05], [x + w / 2, 2.63, z], [x - w / 2, 2.63, z]])
      s.near(() => {
        for (const px of [-w * 0.36, w * 0.36]) s.box(c.woodPale, x + px, 2.61, z, 0.04, 0.1, 0.04)
      })
    }
  }),
  city_mast: air('city_mast', (s) => {
    s.box(c.trim, 0, 0, 0, 1.76, 9, 1.76, 0, { skip: 'y' })
    for (const x of [-0.9, 0.9]) for (const z of [-0.9, 0.9]) s.box(c.amberPaint, x, 0, z, 0.2, 9, 0.2, bev(s, 0.03))
    s.mid(() => {
      for (let n = 0; n < 4; n++) for (let q = 0; q < 4; q++) s.at(0, n * 2.25, 0, q * 90, () => {
        s.box(c.amberPaint, 0, 0, 0.94, 1.7, 0.14, 0.1, 0, { skip: 'z' })
        s.at(0, 1.2, 0.93, 0, () => s.box(c.amberPaint, 0, -0.06, 0, 2.7, 0.12, 0.08, 0, { skip: 'z' }), 0, n % 2 ? 50 : -50)
      })
    })
  }),
  city_jib: air('city_jib', (s, [arm, weight, cab]) => {
    s.box({ all: c.trim, Y: c.greyPale }, 0, 0, 0, arm![3], 1, 1.64).box(c.concrete, ...weight!, bev(s, 0.08))
    for (const z of [-0.83, 0.83]) for (const y of [0, 0.86]) s.box(c.amberPaint, 0, y, z, 58, 0.14, 0.14, bev(s, 0.02))
    s.mid(() => { for (let n = 0; n < 24; n += s.level + 1) for (const z of [-0.84, 0.84]) s.at(-27.6 + n * 2.4, 0.5, z, 0, () => s.box(c.amberPaint, 0, -0.05, 0, 1.4, 0.1, 0.08), 0, n % 2 ? 38 : -38) })
    const [x, , , , h] = cab!
    s.box(c.amberPaint, x, 1, 0, 2, h, 1.8, bev(s, 0.08)).box(c.warm, x, 2.1, 0, 1.5, 1, 1.86).box(c.trim, x, 6, 0, 0.5, 0.8, 0.5, bev(s, 0.04)).box(c.red, x, 6.8, 0, 0.3, 0.2, 0.3, bev(s, 0.04))
    s.mid(() => { for (const z of [-0.5, 0.5]) s.tube(c.steel, [[20, 1, z], [x, 6.6, 0], [-26, 2.6, z]], 0.05, 6) })
  }),
})
