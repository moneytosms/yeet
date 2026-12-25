// Roofs and what hangs between them: stairs, bridges, billboards, neon, washing, the crane.
import { CITY_PROPS, type CityPropId } from '../../../src/shared/props/city.ts'
import type { Part as Solid } from '../../../src/shared/props/def.ts'
import { smooth, type Smooth } from '../../smooth.ts'
import type { Mat } from '../../voxel.ts'
import { rail } from '../rooms.ts'
import { c, city, type CityModel } from './kit.ts'

/** A model in the space of its prop, with the solids at hand. */
const draw = (id: CityPropId, f: (s: Smooth, solid: Solid[]) => void, ground = true): CityModel => smooth(id, CITY_PROPS[id].size[1], (s) => f(s, CITY_PROPS[id].solid as Solid[]), { ground })
const air = (id: CityPropId, f: (s: Smooth, solid: Solid[]) => void) => draw(id, f, false)
const bev = (s: Smooth, b = 0.04) => (s.level ? 0 : b)

const board = (id: CityPropId, paper: Mat, art: (s: Smooth) => void) => air(id, (s, [face, walk, ...legs]) => {
  s.box(c.trim, ...face!, bev(s)).box(paper, 0, 1.7, -0.17, 13.5, 5, 0.06, 0, { skip: 'z' }).box(c.steel, ...walk!)
  for (const l of legs) s.box(c.steel, ...l, bev(s))
  s.mid(() => { s.at(0, 0, -0.14, 0, () => art(s)); s.at(0, 0, -1, 180, () => s.text(c.greyPale, 'BACK', 0, 3, 0.02, 0.4)) })
  s.near(() => { for (let x = -6; x <= 6; x += 3) s.box(c.amber, x, 1.8, 1, 0.5, 0.1, 0.25, 0, { skip: 'y' }) })
})
/** Flat round shape on a poster. */
const disc = (s: Smooth, m: Mat, x: number, y: number, r: number, up = r) => { const n = s.level ? 8 : 18, p = Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * up, 0.03] as [number, number, number]); s.face(m, p) }
const neon = (id: CityPropId, word: string, ink: Mat, tube: Mat) => air(id, (s, [p]) => {
  s.box(c.dark, ...p!, bev(s))
  for (const side of [-90, 90]) s.at(side / 300, 0, 0, side, () => {
    ;[...word].forEach((ch, i) => s.text(ink, ch, 0, 5.4 - i * 1.65, 0, 0.27, 0.04))
    s.mid(() => { for (const x of [-1.15, 1.15]) s.box(tube, x, 0.15, 0.03, 0.09, 6.7, 0.05, 0, { skip: 'z' }); for (const y of [0.15, 6.76]) s.box(tube, 0, y, 0.03, 2.3, 0.09, 0.05, 0, { skip: 'z' }) })
  })
})
const edge = (id: CityPropId) => draw(id, (s, solid) => {
  for (const [x, y, z, w, h, d] of solid) {
    if (h > 1.2) { s.box(c.greyPale, x, y, z, w, h, d, bev(s, 0.08)); s.near(() => { for (const v of [0.3, 0.55, 0.8]) s.box(c.dark, x, v, z, w + 0.03, 0.1, d * 0.7).box(c.dark, x, v, z, w * 0.7, 0.1, d + 0.03) }) }
    else s.box(c.cream, x, y, z, w, h - 0.12, d, 0, { skip: 'Y' }).box(c.coralFlat, x, h - 0.12, z, w + 0.06, 0.12, d + 0.06, bev(s, 0.03))
  }
})
const cloth: [number, number, number, Mat, number][] = [[-3, 0.9, 1.3, c.coralFlat, -0.25], [-1.6, 1.2, 0.9, c.paper, -0.25], [-0.2, 0.7, 1.5, c.mintFlat, -0.25], [1.4, 1.5, 1.1, c.creamFlat, -0.25], [3, 0.8, 1.4, c.amberPaint, -0.25], [-2.3, 1, 1.4, c.mintFlat, 0.25], [0.8, 0.6, 0.7, c.coralFlat, 0.25], [2.3, 0.9, 1.2, c.paper, 0.25]]

export const ROOFS = city({
  city_escape: draw('city_escape', (s, solid) => { for (const [x, y, z, w, h, d] of solid) s.box(c.steel, x, y + h - 0.12, z, w, 0.12, d, bev(s, 0.02)).box(c.trim, x, y, z, w, h - 0.12, d, 0, { skip: 'Y' }) }),
  city_skybridge: air('city_skybridge', (s, [floor, ...sides]) => {
    s.box({ all: c.trim, Y: c.greyPale }, ...floor!, bev(s))
    for (const p of sides) rail(s, p, c.mintFlat)
    s.near(() => { for (let z = -5; z <= 5; z += 2) for (const x of [-1.52, 1.52]) s.box(c.warm, x, 0.2, z, 0.05, 0.12, 0.4) })
  }),
  city_plank: air('city_plank', (s, [p]) => { s.box(c.woodPale, ...p!, bev(s, 0.03)).mid(() => { for (const x of [-2, 2]) s.box(c.hazard, x, 0.02, 0, 0.25, 0.3, 1.62) }) }),
  city_deck: air('city_deck', (s, [p]) => { s.box({ all: c.concrete, Y: c.roofB }, ...p!, bev(s)).mid(() => { for (const z of [-4, 0, 4]) s.box(c.warm, 0, -0.06, z, 3, 0.08, 0.5) }) }),
  city_board_a: board('city_board_a', c.creamFlat, (s) => {
    s.text(c.red, 'SLURP', 2, 4.2, 0, 0.36).text(c.trim, 'TWICE A DAY', 2, 2.7, 0, 0.16)
    disc(s, c.coralFlat, -4.4, 3.1, 1.6, 1.1); disc(s, c.amber, -4.4, 3.8, 1.3, 0.4)
    s.near(() => { for (const x of [-3.9, -3.5]) s.tube(c.wood, [[x, 3.8, 0.04], [x + 1.1, 6, 0.04]], 0.05) })
  }),
  city_board_b: board('city_board_b', c.mintFlat, (s) => {
    s.text(c.paper, 'DUCK SOAP', -1.6, 4.6, 0, 0.24).text(c.trim, 'SMELLS LIKE DUCK', -1.8, 2.8, 0, 0.125)
    disc(s, c.duck, 4.6, 3.2, 1.5, 1); s.at(0, 0, 0.02, 0, () => { disc(s, c.duck, 5.2, 4.9, 0.9); disc(s, c.bill, 6.1, 4.8, 0.45, 0.2) }); s.at(0, 0, 0.04, 0, () => disc(s, c.dark, 5.4, 5.2, 0.13))
  }),
  city_board_c: board('city_board_c', c.coralFlat, (s) => {
    s.text(c.paper, 'VOTE', 1.4, 4.7, 0, 0.3).text(c.warm, 'NOBODY', 1.4, 2.6, 0, 0.3)
    disc(s, c.trim, -4.6, 2.5, 1.5, 0.7); disc(s, c.skin, -4.6, 4.2, 1, 1.3); s.box(c.trim, -4.6, 5.2, 0.02, 2.6, 0.2, 0.04).box(c.trim, -4.6, 5.3, 0.02, 1.7, 1, 0.04).box(c.trim, -4.6, 4.2, 0.04, 1.6, 0.3, 0.04)
  }),
  city_pool: draw('city_pool', (s, [water, ...rim]) => { s.box(c.water, ...water!); for (const p of rim) s.box(c.paper, ...p, bev(s, 0.08)); s.near(() => { for (let n = 0; n < 9; n++) s.face(c.waterPale, ((x, z) => [[x - 0.7, 0.26, z + 0.1], [x + 0.7, 0.26, z + 0.1], [x + 0.5, 0.26, z - 0.1], [x - 0.5, 0.26, z - 0.1]] as [number, number, number][])(-4 + ((n * 5) % 9), -4.8 + n * 1.15)) }) }),
  city_lane: draw('city_lane', (s, [p]) => { s.box(c.woodPale, ...p!, bev(s, 0.03)).mid(() => { for (const x of [-2.1, 2.1]) s.box(c.trim, x, 0.3, 0, 0.5, 0.02, 20, 0, { skip: 'y' }); s.box(c.coralFlat, 0, 0.3, 6.5, 3.7, 0.02, 0.15, 0, { skip: 'y' }) }) }),
  city_canopy: draw('city_canopy', (s, [roof, ...poles]) => {
    const n = s.level === 2 ? 4 : 8, w = 8 / n
    for (let i = 0; i < n; i++) s.box(i % 2 ? c.creamFlat : c.coralFlat, -4 + w * (i + 0.5), roof![1], 0, w, 0.4, 6, bev(s, 0.05))
    for (const p of poles) s.box(c.trim, ...p)
    s.near(() => { for (const x of [-3, -1, 1, 3]) s.ball(c.warm, x, 3.42, 0, 0.13, 0.13, 6) })
  }),
  city_neon_a: neon('city_neon_a', 'BATH', c.warm, c.red), city_neon_b: neon('city_neon_b', 'SOUP', c.red, c.warm), city_neon_c: neon('city_neon_c', 'NOPE', c.amber, c.mintGlow),
  city_lamp: draw('city_lamp', (s) => { s.can(c.trim, -0.9, 0, 0, 0.13, 6.2, 8, 0.09).box(c.trim, 0, 6.18, 0, 2.05, 0.14, 0.14).box(c.trim, 0.7, 6.1, 0, 1, 0.16, 0.44, bev(s, 0.05)).box(c.warm, 0.7, 6.04, 0, 0.85, 0.07, 0.34); s.near(() => s.can(c.steel, -0.9, 0, 0, 0.25, 0.5, 8, 0.18)) }),
  city_tank: draw('city_tank', (s, solid) => {
    for (const p of solid.slice(3)) s.box(c.trim, ...p)
    s.lathe((i, a) => i > 1 ? c.mintFlat : Math.floor(a * 12) % 2 ? c.wood : c.brick, 0, 1.8, 0, [[0, 0], [1.6, 0], [1.6, 3.2], [1.72, 3.2], [0, 4.2]], 12)
    s.near(() => { for (const y of [2.2, 3.4, 4.6]) s.lathe(c.trim, 0, y, 0, [[1.6, 0], [1.66, 0], [1.66, 0.09], [1.6, 0.09]], 12) })
  }),
  city_edge_a: edge('city_edge_a'), city_edge_b: edge('city_edge_b'),
  city_laundry: draw('city_laundry', (s, solid) => { for (const p of solid) s.box(c.trim, ...p); s.mid(() => { for (const z of [-0.25, 0.25]) s.tube(c.paper, [[-3.9, 2.64, z], [3.9, 2.64, z]], 0.02, 3); for (const x of [-3.9, 3.9]) s.box(c.trim, x, 2.58, 0, 0.12, 0.12, 0.6) }); for (const [x, w, h, m, z] of cloth) s.sheet(m, [[x - w / 2, 2.63 - h, z + 0.06], [x + w / 2, 2.63 - h, z - 0.05], [x + w / 2, 2.63, z], [x - w / 2, 2.63, z]]) }),
  city_mast: air('city_mast', (s) => {
    s.box(c.trim, 0, 0, 0, 1.76, 9, 1.76, 0, { skip: 'y' })
    for (const x of [-0.9, 0.9]) for (const z of [-0.9, 0.9]) s.box(c.amberPaint, x, 0, z, 0.2, 9, 0.2)
    s.mid(() => { for (let n = 0; n < 4; n++) for (let q = 0; q < 4; q++) s.at(0, n * 2.25, 0, q * 90, () => { s.box(c.amberPaint, 0, 0, 0.94, 1.7, 0.14, 0.1, 0, { skip: 'z' }); s.at(0, 1.2, 0.93, 0, () => s.box(c.amberPaint, 0, -0.06, 0, 2.7, 0.12, 0.08, 0, { skip: 'z' }), 0, n % 2 ? 50 : -50) }) })
  }),
  city_jib: air('city_jib', (s, [arm, weight, cab]) => {
    s.box({ all: c.trim, Y: c.greyPale }, 0, 0, 0, arm![3], 1, 1.64).box(c.concrete, ...weight!, bev(s, 0.08))
    for (const z of [-0.83, 0.83]) for (const y of [0, 0.86]) s.box(c.amberPaint, 0, y, z, 58, 0.14, 0.14)
    s.mid(() => { for (let n = 0; n < 24; n += s.level + 1) for (const z of [-0.84, 0.84]) s.at(-27.6 + n * 2.4, 0.5, z, 0, () => s.box(c.amberPaint, 0, -0.05, 0, 1.4, 0.1, 0.08), 0, n % 2 ? 38 : -38) })
    const [x, , , , h] = cab!
    s.box(c.amberPaint, x, 1, 0, 2, h, 1.8, bev(s, 0.08)).box(c.warm, x, 2.1, 0, 1.5, 1, 1.86).box(c.trim, x, 6, 0, 0.5, 0.8, 0.5).box(c.red, x, 6.8, 0, 0.3, 0.2, 0.3)
    s.mid(() => { for (const z of [-0.5, 0.5]) s.tube(c.steel, [[20, 1, z], [x, 6.6, 0], [-26, 2.6, z]], 0.05, 4) })
  }),
})
