// Buildings of both towns. Same bones, very different ideas about upkeep: Upper Crust paints, Rust Bottom patches.
import * as p from '../../palette.ts'
import { BARN, CANYON_PROPS, COTTAGE, HOTEL, HOUSE, SHOP } from '../../../src/shared/props/canyon.ts'
import { block, drawFloor, drawGable, drawStairs, drawWalls, type Skin } from '../../plan.ts'
import type { Smooth } from '../../smooth.ts'
import { curvedAwning, downspout, fauxWindow, metalPatch, poster, roundBaluster } from './arch.ts'
import { bone, cappedSmooth, clay, enamel, hash, iron, lampGlow, plankDry, plankPale, rust, sageWall, sheet, sheetPale, soot, tealDeep, tealFaded, timber, timberPale, type Mat } from './lib.ts'
import { signText } from './type.ts'

interface Style { posh: boolean; wall: Mat; second: Mat; trim: Mat; roof: Mat; floor: Mat; stair: Mat; ink: Mat; board: Mat; cloth: Mat }
const POSH: Style = { posh: true, wall: tealFaded, second: sageWall, trim: bone, roof: clay, floor: plankPale, stair: timberPale, ink: enamel, board: tealDeep, cloth: p.teal }
const RUST: Style = { posh: false, wall: plankDry, second: sheetPale, trim: timber, roof: sheet, floor: plankDry, stair: timber, ink: soot, board: sheetPale, cloth: rust }
const skin = (o: Style, wall = o.wall): Skin => ({ wall, boards: o.posh ? ['y', 0.42] : ['u', 0.55], trim: o.trim, ...(o.posh && { shutter: o.board, plinth: p.stone }), corner: o.trim })
const words = (b: Smooth, m: Mat, t: string, x: number, y: number, z: number, h: number, face: 'x' | 'X' | 'z' | 'Z' = 'Z', far = false) =>
  signText(b, m, t, x, y, z, h, face, far ? { keep: true, upto: 1 } : { upto: 1 }, 0.17)

/** Lantern on a bracket with iron cone cap, wire guard bars and warm bulb. */
export function hang(b: Smooth, x: number, y: number, z: number, drop = 0.5) {
  b.rod(iron, [x, y, z], [x, y - drop, z], 0.02, { upto: 0, thin: true })
  b.cyl(iron, 'y', x, y - drop - 0.06, z, 0.22, 0.13, { r2: 0.05, n: 10, upto: 0, thin: true })
  b.ball(lampGlow, x, y - drop - 0.14, z, 0.12, 0.14, 0.12, { n: 1, upto: 0, thin: true })
  b.cyl(iron, 'y', x, y - drop - 0.28, z, 0.14, 0.03, { n: 8, upto: 0, thin: true })
}
const crateOf = (b: Smooth, m: Mat, x: number, y: number, z: number, s: number) => { b.box(m, x, y, z, s, s, s, { boards: ['y', 0.2], r: 0.03, upto: 0 }) }
const patches = (b: Smooth, list: [Parameters<typeof metalPatch>[2], number, number, number, number, Mat, number][]) => {
  for (const [w, u, y, a, h, m, tilt] of list) metalPatch(b, m, w, u, y, a, h, tilt)
}

const hotel = (o: Style) => (b: Smooth) => {
  const s = skin(o), T = HOTEL.things
  drawWalls(b, HOTEL, s)
  HOTEL.floors.forEach((f, i) => i < 3 ? drawFloor(b, o.floor, f) : i < 6 ? drawFloor(b, o.posh ? plankPale : sheet, f) : i === 8 ? drawFloor(b, o.floor, f, 'x', { upto: 1 }) : i === 9 ? undefined : block(b, o.trim, f, { r: 0.05, keep: i < 8 }))
  // Balcony rail with bevelled handrail, curb rail and round turned balusters
  b.span(o.trim, -4.62, 4.62, 5.4, 5.52, 6.22, 6.42, { r: 0.035, keep: true }).span(o.trim, -4.62, 4.62, 4.6, 4.7, 6.26, 6.38, { r: 0.02, upto: 0 })
  for (let x = -4.5; x < 4.6; x += 0.48) roundBaluster(b, o.trim, x, 4.68, 6.32, 0.74)
  b.span(o.trim, -4.6, 4.6, 4.66, 5.42, 6.3, 6.34, { r: 0, far: true })
  // Underside balcony corbels
  for (const x of [-4, -1.5, 1.5, 4]) b.box(o.trim, x, 4.18, 5.48, 0.22, 0.26, 0.68, { r: 0.03, upto: 0 })
  // String courses, stepped cornice & roof parapet cap
  for (const z of [5.05, -5.05]) b.box(o.trim, 0, 4.24, z, 12.24, 0.34, 0.14, { r: 0.04, upto: 1 }).box(o.trim, 0, 8.5, z * 0.99, 12.36, 0.36, 0.3, { r: 0.06, upto: 1 })
  for (const x of [6.05, -6.05]) b.box(o.trim, x, 4.24, 0, 0.14, 0.34, 10, { r: 0.04, upto: 1 }).box(o.trim, x * 0.992, 8.5, 0, 0.26, 0.36, 10, { r: 0.06, upto: 1 })
  // Break up the large blank hotel side/back wall bays with framed shuttered windows & downspouts!
  fauxWindow(b, 0, 1.15, -5.05, 1.6, 1.7, 'z', o.trim, o.posh ? o.board : undefined, false)
  fauxWindow(b, -3.4, 1.15, -5.05, 1.4, 1.7, 'z', o.trim, o.posh ? o.board : undefined, true)
  fauxWindow(b, 3.4, 1.15, -5.05, 1.4, 1.7, 'z', o.trim, o.posh ? o.board : undefined, false)
  fauxWindow(b, 0, 5.3, -5.05, 1.6, 1.6, 'z', o.trim, o.posh ? o.board : undefined, false)
  downspout(b, 5.82, 0.05, 8.5, -5.12)
  downspout(b, -5.82, 0.05, 8.5, 5.12)
  drawStairs(b, o.stair, timber, HOTEL.stairs)
  // Signboard over the balcony with bevelled frame & crisp rounded vector lettering
  b.box(o.posh ? enamel : sheetPale, 0, 7.36, 5.04, 8.4, 1.1, 0.16, { r: 0.04, keep: true })
  for (const y of [7.34, 8.42]) b.box(o.posh ? tealDeep : iron, 0, y, 5.1, 8.52, 0.08, 0.1, { r: 0.02, upto: 0 })
  words(b, o.posh ? tealDeep : soot, o.posh ? 'HOTEL SMUG' : 'HOTEL-ISH', 0, 7.9, 5.13, 0.68, 'Z', true)
  if (o.posh) for (const x of [-4, 4]) curvedAwning(b, x, 3.22, 5.02, 2.25, o.cloth, 0.85, 0.34)
  else patches(b, [[HOTEL.walls[1]!, -1.65, 0.85, 1.5, 1.4, sheetPale, 0.04], [HOTEL.walls[1]!, 1.65, 0.75, 1.3, 1.5, sheet, -0.04], [HOTEL.walls[4]!, 0, 5.6, 1.8, 1.4, sheet, 0.06], [HOTEL.walls[6]!, -3, 5.2, 1.6, 1.8, sheetPale, -0.05]])
  // Downstairs bar, stools, bottles, framed poster. Upstairs bed, wardrobe, sofa, rug.
  block(b, o.posh ? tealDeep : timber, T.bar!, { r: 0.04, boards: ['u', 0.3] }); b.box(o.stair, -4.15, 1.11, 0.5, 1.06, 0.08, 4.36, { r: 0.03, upto: 0 })
  block(b, o.stair, T.shelf!, { r: 0.03, upto: 1 })
  for (let i = 0; i < 9; i++) b.cyl([p.teal, clay, p.greenPaint, bone][i % 4]!, 'y', -5.12, 0.7 + (i % 3) * 0.5, -2.6 + Math.floor(i / 3) * 0.5, 0.075, 0.3, { n: 8, r2: 0.04, upto: 0, thin: true })
  for (const z of [-1, 0.4, 1.8]) b.cyl(o.posh ? clay : rust, 'y', -3.25, 0.62, z, 0.22, 0.1, { n: 12, upto: 0 }).cyl(iron, 'y', -3.25, 0, z, 0.05, 0.62, { n: 8, upto: 0 })
  { const [x, , z, w, h, d] = T.table!; b.box(o.stair, x, h - 0.1, z, w, 0.1, d, { r: 0.03, upto: 1 }); for (const i of [-1, 1]) for (const k of [-1, 1]) b.box(o.stair, x + i * (w / 2 - 0.1), 0, z + k * (d / 2 - 0.1), 0.1, h - 0.1, 0.1, { r: 0.02, upto: 0 }); b.box(o.cloth, x, h - 0.005, z, w * 0.5, 0.012, d + 0.04, { r: 0, upto: 0 }).box(o.stair, x, 0.1, z, w * 0.8, 0.08, d * 0.8, { r: 0.02, upto: 0 }) }
  block(b, o.stair, T.bed!, { r: 0.05, upto: 1 }); b.box(p.linen, 4.5, 5.08, -1.5, 2.06, 0.2, 1.66, { r: 0.08, upto: 0 }).box(o.cloth, 4.2, 5.14, -1.5, 1.4, 0.18, 1.72, { r: 0.07, upto: 0 }).box(o.stair, 5.56, 4.6, -1.5, 0.1, 1.3, 1.8, { r: 0.04, upto: 0 })
  block(b, o.stair, T.wardrobe!, { r: 0.05, boards: ['u', 0.4], upto: 1 })
  { const [x, y, z, w, h, d] = T.sofa!; b.box(o.cloth, x, y + 0.1, z + 0.05, w, h - 0.25, d - 0.1, { r: 0.08, upto: 1 }).box(o.cloth, x, y + 0.1, z - 0.36, w, 0.85, 0.22, { r: 0.08, upto: 0 }); for (const i of [-1, 1]) b.box(o.cloth, x + i * (w / 2 - 0.08), y, z, 0.24, 0.72, d, { r: 0.08, upto: 0 }) }
  hang(b, 0.5, 4.2, 0.8); hang(b, -4, 4.2, 0.6); hang(b, 0.5, 8.6, 0.4); hang(b, 0, 4.28, 5.8, 0.35)
  poster(b, 2.6, 1.5, -4.65, 'Z', o.stair, bone, o.cloth)
  b.box(o.cloth, 0.4, 0, 1.6, 1.9, 0.025, 2.6, { r: 0.01, upto: 0 }).box(o.cloth, 0, 4.6, 0.8, 3, 0.025, 1.6, { r: 0.01, upto: 0 })
}

const shop = (o: Style) => (b: Smooth) => {
  const s = skin(o, o.second), T = SHOP.things, F = SHOP.floors
  drawWalls(b, SHOP, { ...s, shutter: undefined })
  F.slice(0, 4).forEach((f) => drawFloor(b, o.posh ? plankPale : sheet, f))
  // False front with bevelled cornice, side trim caps and crisp rounded vector sign
  block(b, o.second, F[4]!, { r: 0.03, keep: true, ...(o.posh ? { boards: ['y', 0.34] as const } : { boards: ['u', 0.42] as const }) } as object)
  for (const i of [5, 6]) block(b, o.trim, F[i]!, { r: 0.04 })
  b.box(o.trim, -0.5, 6.34, 3.85, 9.36, 0.2, 0.48, { r: 0.05, keep: true }).box(o.trim, -0.5, 4.3, 4.04, 9.24, 0.18, 0.18, { r: 0.04, upto: 1 })
  b.box(o.board, -0.5, 4.75, 4.05, 7.8, 1.24, 0.14, { r: 0.04, keep: true })
  for (const y of [4.73, 5.93]) b.box(o.trim, -0.5, y, 4.11, 7.96, 0.08, 0.08, { r: 0.02, upto: 0 })
  words(b, o.ink, o.posh ? 'TOO DEAR' : 'TOO CHEAP', -0.5, 5.37, 4.135, 0.84, 'Z', true)
  if (o.posh) for (const x of [-3.5, 2.5]) curvedAwning(b, x, 3.3, 4.02, 2.35, o.cloth, 0.85, 0.34)
  else {
    curvedAwning(b, -0.5, 3.3, 4.02, 3.05, o.cloth, 0.85, 0.34)
    patches(b, [[SHOP.walls[2]!, -2.2, 0.7, 1.7, 1.5, sheet, 0.05], [SHOP.walls[1]!, 1.4, 1.2, 2.4, 1.4, sheet, -0.04]])
  }
  downspout(b, 3.95, 0.05, 4.3, -2.55)
  drawStairs(b, o.stair, timber, SHOP.stairs)
  b.span(timber, 0.32, 0.46, 4.36, 4.5, -2.46, 0.06, { upto: 0 }).span(timber, 2.54, 2.68, 4.36, 4.5, -2.46, 0.06, { upto: 0 }).span(timber, 0.4, 2.6, 4.36, 4.5, -0.06, 0.08, { upto: 0 }).span(timber, 0.4, 2.6, 4.36, 4.5, -2.5, -2.36, { upto: 0 })
  // Goods, cash register & framed shop sign
  block(b, o.posh ? tealDeep : timber, T.counter!, { r: 0.04, boards: ['u', 0.35] }); b.box(o.stair, -0.5, 1.06, -1.3, 4.36, 0.08, 0.96, { r: 0.03, upto: 0 }).box(iron, 0.9, 1.12, -1.3, 0.34, 0.2, 0.3, { r: 0.04, upto: 0 }).box(p.lens, 0.9, 1.3, -1.36, 0.24, 0.1, 0.08, { r: 0.02, upto: 0 })
  { const [x, , z, w, h] = T.shelf!; b.box(timber, x, 0, z - 0.2, w, h, 0.08, { r: 0.02, upto: 1 }); for (const y of [0.05, 0.8, 1.55, h - 0.07]) b.box(o.stair, x, y, z, w, 0.07, 0.5, { r: 0.015, upto: 1 }); for (const e of [-1, 0, 1]) b.box(o.stair, x + e * (w / 2 - 0.04), 0, z, 0.08, h, 0.5, { r: 0.015, upto: 0 })
    for (let i = 0; i < 21; i++) { const y = [0.12, 0.87, 1.62][i % 3]!, u = x - w / 2 + 0.3 + Math.floor(i / 3) * 0.6, m = [tealFaded, clay, bone, p.greenPaint, rust][Math.floor(hash(i, 3) * 5)]!; if (hash(i, 9) > 0.6) b.box(m, u, y, z + 0.02, 0.34, 0.3 + hash(i, 4) * 0.2, 0.32, { upto: 0, r: 0.03 }); else b.cyl(m, 'y', u, y, z, 0.14, 0.34, { n: 10, r2: 0.1, upto: 0 }) } }
  block(b, o.stair, T.chest!, { r: 0.05, boards: ['y', 0.3], upto: 1 }); for (const z of [1.6, 2.4]) b.box(iron, 3.1, 0, z, 1.03, 0.93, 0.09, { r: 0.02, upto: 0 })
  poster(b, -4.65, 1.55, 1.2, 'X', o.stair, bone, o.cloth)
  hang(b, -2.2, 4, 0.6); hang(b, 2.4, 4, 1.2); hang(b, -0.5, 3.7, 4.3, 0.3)
}

const house = (o: Style) => (b: Smooth) => {
  const wall = o.posh ? bone : plankDry, s: Skin = { ...skin(o, wall), ...(o.posh ? { shutter: clay } : {}), ...(o.posh && { trim: timberPale, corner: timberPale }) }, T = HOUSE.things, F = HOUSE.floors
  drawWalls(b, HOUSE, s)
  F.slice(0, 4).forEach((f) => drawFloor(b, o.floor, f))
  // Balcony rail with round balusters
  for (const [x0, x1, z0, z1] of [[-3.66, 1.66, 4.84, 5.02], [-3.62, -3.44, 3.5, 5], [1.44, 1.62, 3.5, 5]] as const) {
    b.span(s.trim, x0, x1, 4.7, 4.82, z0, z1, { r: 0.035 }); const wide = x1 - x0 > 1, n = Math.round((wide ? x1 - x0 : z1 - z0) / 0.42)
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; roundBaluster(b, s.trim, wide ? x0 + (x1 - x0) * t : (x0 + x1) / 2, 3.88, wide ? (z0 + z1) / 2 : z0 + (z1 - z0) * t, 0.84) }
    b.span(s.trim, x0 + 0.06, x1 - 0.06, 3.9, 4.72, z0 + 0.06, z1 - 0.06, { r: 0, far: true })
  }
  for (const i of [7, 8]) block(b, s.trim, F[i]!, { r: 0.03, keep: true })
  drawStairs(b, o.stair, timber, HOUSE.stairs)
  drawGable(b, o.roof, o.posh ? bone : rust, 'x', -4.3, 4.3, 3.9, 7.3, 2, 8, o.posh ? 0.46 : 1, wall)
  // Downspout on front corner + chimney with cap
  downspout(b, -3.9, 0.05, 7.3, 3.6)
  b.box(o.posh ? p.brick : p.stoneDark, 2.6, 8, -1.2, 0.72, 2.1, 0.72, { r: 0.03, keep: true }).box(p.stone, 2.6, 10.05, -1.2, 0.94, 0.16, 0.94, { r: 0.04, upto: 1 }).cyl(clay, 'y', 2.6, 10.18, -1.2, 0.18, 0.34, { n: 10, r2: 0.14, upto: 0 })
  { const [x, , z, w, h, d] = T.table!; b.box(o.stair, x, h - 0.1, z, w, 0.1, d, { upto: 1 }).box(o.stair, x, 0, z, 0.3, h - 0.1, 0.3, { r: 0.05, upto: 0 }).box(o.stair, x, 0.08, z, w * 0.9, 0.36, d * 0.85, { r: 0.04, boards: ['y', 0.18], upto: 0 }).cyl(clay, 'y', x + 0.2, h, z, 0.16, 0.2, { n: 10, r2: 0.22, upto: 0 }) }
  block(b, o.board, T.dresser!, { r: 0.04, boards: ['y', 0.48], upto: 1 }); for (const y of [0.5, 1, 1.4]) b.ball(enamel, 0.2, y, -2.68, 0.05, 0.05, 0.04, { n: 0, upto: 0 })
  { const [x, y, z, w, , d] = T.bed!; b.box(o.stair, x, y, z, w, 0.4, d, { r: 0.05, upto: 1 }).box(p.linen, x, y + 0.36, z, w - 0.08, 0.22, d - 0.08, { r: 0.08, upto: 0 }).box(o.cloth, x + 0.3, y + 0.42, z, w - 0.7, 0.18, d, { r: 0.07, upto: 0 }).box(o.stair, x - w / 2 + 0.05, y, z, 0.1, 1.1, d, { r: 0.04, upto: 0 }) }
  if (!o.posh) patches(b, [[HOUSE.walls[1]!, 1.6, 0.8, 2, 1.5, sheet, 0.05], [HOUSE.walls[3]!, -1.4, 0.6, 1.8, 2, sheetPale, -0.03]])
  else for (const u of [-2]) { b.box(p.terracotta, u, 0.62, 3.66, 1.7, 0.24, 0.26, { r: 0.04, upto: 0 }); for (let i = 0; i < 8; i++) b.ball(i % 3 ? p.leaf : p.bloom, u - 0.7 + i * 0.2, 0.92, 3.68, 0.14, 0.14, 0.12, { n: 1, upto: 0, thin: true, tone: hash(i, 4) }) }
  hang(b, 0, 3.6, 0); hang(b, 0, 7.3, 0.4)
  poster(b, -3.55, 1.5, -0.2, 'X', o.stair, bone, o.cloth)
  b.box(o.cloth, 0.6, 0, 1, 1.7, 0.025, 2.4, { r: 0.01, upto: 0 })
}

const cottage = (o: Style) => (b: Smooth) => {
  const wall = o.posh ? p.coral : sheet, s: Skin = { ...skin(o, wall), ...(o.posh ? { boards: undefined, shutter: tealDeep } : { boards: ['u', 0.3] }) }, T = COTTAGE.things, F = COTTAGE.floors
  drawWalls(b, COTTAGE, s)
  drawFloor(b, o.posh ? plankPale : sheet, F[0]!, 'z'); F.slice(1).forEach((f) => { block(b, o.trim, f, { r: 0.04, keep: true }); b.box(o.trim, f[0], 3.2, f[2], 0.4, 0.2, 0.34, { r: 0.05, upto: 0 }) })
  b.span(o.trim, -4.44, 4.44, 3.36, 3.74, 4.8, 4.95, { r: 0.04 })
  block(b, o.floor, COTTAGE.roof[0]!, { r: 0.02, boards: ['x', 0.3] })
  drawGable(b, o.roof, o.posh ? bone : rust, 'x', -4.3, 4.3, 3.1, 3.7, 1.7, 7, o.posh ? 0.44 : 0.9, wall)
  { const [x, , z, w, h, d] = T.stove!; b.box(iron, x, 0.12, z, w, h - 0.12, d, { r: 0.08, upto: 1 }).box(p.oven, x, 0.4, z + d / 2 + 0.005, 0.4, 0.28, 0.03, { r: 0.01, upto: 0 }).cyl(iron, 'y', x, h, z - 0.1, 0.11, 2.4, { n: 10, upto: 1 }); for (const i of [-1, 1]) for (const k of [-1, 1]) b.box(iron, x + i * 0.36, 0, z + k * 0.36, 0.1, 0.16, 0.1, { upto: 0 }) }
  { const [x, y, z, w] = T.crate!; crateOf(b, o.stair, x, y, z, w); b.span(timber, x - 0.62, x + 0.62, 0, 0.14, z + 0.5, z + 0.58, { upto: 0 }).span(timber, x - 0.62, x + 0.62, 1.06, 1.2, z + 0.5, z + 0.58, { upto: 0 }) }
  { const [x, , z, w, h, d] = T.bench!; b.box(o.stair, x, h - 0.1, z, w, 0.1, d, { upto: 1 }).box(o.cloth, x, h - 0.01, z, w - 0.1, 0.1, d - 0.1, { r: 0.04, upto: 0 }); for (const k of [-1, 1]) b.box(o.stair, x, 0, z + k * (d / 2 - 0.12), w - 0.1, h - 0.1, 0.12, { upto: 0 }) }
  hang(b, 0.4, 3.4, 0.2); hang(b, 0, 3.4, 3.8, 0.35)
  if (!o.posh) patches(b, [[COTTAGE.walls[1]!, -1.6, 0.8, 1.9, 1.6, sheetPale, 0.05]])
}

const barn = (o: Style) => (b: Smooth) => {
  const wall = o.posh ? clay : plankDry, T = BARN.things, F = BARN.floors
  drawWalls(b, BARN, { wall, boards: ['u', 0.5], trim: o.posh ? bone : timber })
  drawFloor(b, o.floor, F[0]!, 'z'); for (const i of [1, 2]) block(b, timber, F[i]!, { r: 0.03 })
  drawStairs(b, o.stair, timber, BARN.stairs)
  BARN.roof.slice(0, 4).forEach((r) => block(b, timber, r, { r: 0.02, boards: ['z', 0.4] }))
  for (const [z0, z1] of [[-6.3, -1], [1.2, 6.3]] as const) drawGable(b, o.roof, o.posh ? bone : rust, 'z', z0, z1, 5.3, 5.9, 2, 8, o.posh ? 0.6 : 1.1, wall)
  for (const z of [-4, 4]) { b.span(timber, -4.7, 4.7, 5.3, 5.56, z - 0.12, z + 0.12, { upto: 0 }); for (const s of [-1, 1]) b.beam(timber, [s * 4.68, 4.95, z], [s * 4.2, 5.36, z], 0.16, 0.16, { upto: 0 }) }
  for (const z of [6.06, -6.06]) for (const s of [-1, 1]) {
    b.box(o.posh ? bone : timberPale, s * 3.2, 0.1, z, 2, 3.6, 0.1, { r: 0.03, boards: ['u', 0.4], upto: 1 })
    b.beam(o.posh ? clay : rust, [s * 3.2 - 0.9, 0.3, z * 1.012], [s * 3.2 + 0.9, 3.5, z * 1.012], 0.16, 0.06, { upto: 0 }); for (const y of [0.2, 1.8, 3.4]) b.box(o.posh ? clay : rust, s * 3.2, y, z * 1.012, 1.9, 0.16, 0.07, { upto: 0 })
  }
  for (const k of ['hay', 'hay2', 'hay3']) { const [x, y, z, w, h, d] = T[k]!; b.box(p.canvas, x, y, z, w, h, d, { r: 0.1, boards: ['y', 0.22] }); for (const s of [-1, 1]) b.box(p.ropeFlat, x + s * w * 0.25, y, z, 0.06, h + 0.015, d + 0.03, { r: 0.01, upto: 0 }) }
  { const [x, , z, w, h] = T.stall!; for (const y of [0.25, 0.7, 1.15]) b.box(o.stair, x, y, z, w, 0.24, 0.1, { r: 0.03, upto: 1 }); for (const s of [-1, 0, 1]) b.box(timber, x + s * (w / 2 - 0.1), 0, z, 0.18, h, 0.2, { r: 0.03, upto: 0 }) }
  words(b, o.posh ? tealDeep : soot, o.posh ? 'PONIES' : 'NO PONIES', 0, 4.75, 6.06, 0.72, 'Z', true)
  hang(b, 0, 5.6, 3, 0.9); hang(b, 0, 5.6, -3, 0.9)
}

const TOWER = CANYON_PROPS.tank_posh.solid
const tank = (o: Style) => (b: Smooth) => {
  const body = o.posh ? bone : sheet, leg = o.posh ? timberPale : iron
  TOWER.slice(0, 4).forEach((l) => block(b, leg, l, { r: 0.05, keep: true }))
  TOWER.slice(4, 28).forEach(([x, y, z, w, h, d], i) => { b.box(o.stair, x, y, z, w, h, d, { r: 0.04, boards: [w > d ? 'z' : 'x', 0.3] }); if (i % 8 === 7) b.box(leg, x, y + h, z, 0.12, 0.1, 0.12, { upto: 0 }) })
  drawFloor(b, o.floor, TOWER[28]!)
  for (const i of [35, 36, 37]) block(b, o.trim, TOWER[i]!, { r: 0.04 })
  TOWER.slice(38, 46).forEach((g) => block(b, leg, g, { r: 0.03 }))
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [4.9, 8.1, 10.9]) b.beam(leg, [x * 2.35, y, z * 2.4], [x * 1.65, y + 0.72, z * 2.4], 0.14, 0.14, { upto: 0 })
  // Smoother 24-side round tank in staves, hooped, with finial cap
  b.cyl(body, 'y', 0, 12, 0.8, 2.4, 4.1, { n: 24, keep: true })
  if (!o.posh) for (let i = 0; i < 5; i++) { const a = i * 1.3; b.box(sheetPale, Math.sin(a) * 2.36, 12.6 + (i % 3) * 1, 0.8 + Math.cos(a) * 2.36, 1, 0.9, 0.12, { r: 0.03, turn: [0, a, 0.05], upto: 0 }) }
  for (const y of [12.2, 13.3, 15.7]) b.cyl(iron, 'y', 0, y, 0.8, 2.46, 0.12, { n: 24, r: 0.02, upto: 1 })
  b.cyl(o.posh ? tealDeep : rust, 'y', 0, 16.1, 0.8, 2.6, 0.78, { n: 24, r2: 0.28, keep: true }).cyl(iron, 'y', 0, 16.85, 0.8, 0.12, 0.24, { n: 8, r2: 0.03, upto: 0 }).cyl(iron, 'y', 0, 8, 0.8, 0.25, 4, { n: 10 })
  for (const [face, x, z] of [['Z', 0, 3.18], ['z', 0, -1.58], ['X', 2.38, 0.8], ['x', -2.38, 0.8]] as const) {
    const wide = face.toLowerCase() === 'z', out = face < 'a' ? 0.1 : -0.1
    b.box(o.posh ? enamel : sheetPale, x, 13.55, z, wide ? 3.1 : 0.16, 2, wide ? 0.16 : 3.1, { r: 0.04, keep: true })
    for (const [t, y] of o.posh ? [['UPPER', 15.0], ['CRUST', 14.08]] as const : [['RUST', 15.0], ['BOTTOM', 14.08]] as const) words(b, o.posh ? tealDeep : soot, t, x + (wide ? 0 : out), y, z + (wide ? out : 0), 0.56, face, true)
  }
}

const LIGHT = { tol: 0.22 }
export const TOWN = {
  hotel_posh: cappedSmooth('hotel_posh', hotel(POSH), LIGHT),
  hotel_rust: cappedSmooth('hotel_rust', hotel(RUST), LIGHT),
  shop_posh: cappedSmooth('shop_posh', shop(POSH), LIGHT),
  shop_rust: cappedSmooth('shop_rust', shop(RUST), LIGHT),
  house_posh: cappedSmooth('house_posh', house(POSH), LIGHT),
  house_rust: cappedSmooth('house_rust', house(RUST), LIGHT),
  cottage_posh: cappedSmooth('cottage_posh', cottage(POSH), LIGHT),
  cottage_rust: cappedSmooth('cottage_rust', cottage(RUST), LIGHT),
  barn_posh: cappedSmooth('barn_posh', barn(POSH), LIGHT),
  barn_rust: cappedSmooth('barn_rust', barn(RUST), LIGHT),
  tank_posh: cappedSmooth('tank_posh', tank(POSH), LIGHT),
  tank_rust: cappedSmooth('tank_rust', tank(RUST), LIGHT),
}
