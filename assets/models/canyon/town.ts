// Buildings of both towns. Same bones, very different ideas about upkeep: Upper Crust paints, Rust Bottom patches.
import * as p from '../../palette.ts'
import { awning, chip, door, lantern, window } from '../../kit.ts'
import type { Side } from '../../voxel.ts'
import { B, blend, bone, clay, dark, decal, decalX, enamel, far, farText, hash, iron, lampGlow, model, noise, plankDry, plankDryX, plankPale, rust, S, sageWall, sheet, sheetPale, soot, solids, solidVox, tealDeep, tealFaded, timber, timberPale, write, type Block, type Mat, type Part, type Vox } from './lib.ts'

interface Style { posh: boolean; wall: Mat; trim: Mat; roof: Mat; floor: Mat; stair: Mat }
const POSH: Style = { posh: true, wall: tealFaded, trim: bone, roof: plankPale, floor: plankPale, stair: timberPale }
const RUST: Style = { posh: false, wall: plankDry, trim: rust, roof: sheet, floor: plankDry, stair: timber }
const SIDES: Side[] = ['front', 'back', 'left', 'right']
/** Rust Bottom mends its walls with whatever blew in. */
const patch = (v: Vox, s: Side, u: number, y: number, w: number, h: number, m: Mat) => {
  const f = v.side(s)
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (f.has(u + i, y + j, -1)) f.set(u + i, y + j, 0, m)
  for (const [i, j] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]] as const) if (f.has(u + i, y + j, 0)) f.set(u + i, y + j, 0, iron)
}
/** Clapboard shadow lines every few courses. */
const courses = (v: Vox, s: Side, y0: number, y1: number, m: Mat, gap = 6) => {
  const f = v.side(s)
  for (let y = y0; y < y1; y += gap) for (let u = 0; u < f.w; u++) if (f.has(u, y, -1)) f.set(u, y, 0, m)
}

function hotel(id: 'hotel_posh' | 'hotel_rust', o: Style): Part {
  const floors = [11, 12, 13], roofs = [26, 27, 28]
  const v = solidVox(id, (n) => (n >= 31 ? o.stair : floors.includes(n) ? o.floor : roofs.includes(n) ? o.roof : n >= 29 ? o.trim : o.wall), S, [12, 10.4, 10])
  for (const s of SIDES) {
    const f = v.side(s)
    for (const [y, h] of [[34, 3], [68, 4]] as const) for (let u = 0; u < f.w; u++) if (f.has(u, y, -1)) f.box(u, y, 0, 1, h, 1, o.trim)
    for (const u of [0, f.w - 4]) f.box(u, 0, 0, 4, 72, 1, o.trim)
    if (o.posh) courses(v, s, 6, 68, tealDeep, 9)
    else { patch(v, s, 8, 6, 16, 12, sheetPale); patch(v, s, f.w - 30, 44, 18, 10, sheet) }
  }
  const F = v.side('front'), Bk = v.side('back')
  // Name board across the upper front, between the tall windows and the parapet.
  F.box(9, 58, 0, 78, 13, 1, o.posh ? enamel : sheetPale).box(8, 57, 0, 80, 1, 2, o.trim).box(8, 71, 0, 80, 1, 2, o.trim)
  write(F, 48, 60, 1, o.posh ? 'HOTEL SMUG' : 'HOTEL-ISH', o.posh ? tealDeep : soot, 2)
  // Frames round every opening that players use.
  F.box(35, 0, 0, 3, 23, 2, o.trim).box(58, 0, 0, 3, 23, 2, o.trim).box(35, 23, 0, 26, 3, 2, o.trim)
  for (const f of [F, Bk]) for (const u of [14, 67]) f.box(u - 2, 37, 0, 2, 20, 1, o.trim).box(u + 15, 37, 0, 2, 20, 1, o.trim).box(u - 2, 56, 0, 19, 2, 1, o.trim)
  window(F, 9, 10, 14, 11, { frame: o.trim, ...(o.posh ? { shutter: tealDeep, slat: tealDeep } : { bars: true }) })
  window(F, 73, 10, 14, 11, { frame: o.trim, ...(o.posh ? { shutter: tealDeep, slat: tealDeep } : { bars: true }) })
  window(Bk, 40, 44, 14, 10, { frame: o.trim, bars: !o.posh })
  for (const s of ['left', 'right'] as const) {
    const f = v.side(s), u0 = s === 'right' ? 28 : 32
    f.box(u0 - 2, 0, 0, 2, 23, 1, o.trim).box(u0 + 19, 0, 0, 2, 23, 1, o.trim).box(u0 - 2, 23, 0, 23, 2, 1, o.trim)
    window(f, 12, 46, 9, 12, { frame: o.trim }); window(f, 58, 46, 9, 12, { frame: o.trim })
  }
  lantern(F, 31, 17); lantern(F, 64, 17)
  if (o.posh) for (let u = 6; u < 92; u += 10) F.box(u, 76, 0, 4, 2, 1, tealDeep)
  else { F.box(20, 73, 0, 26, 3, 1, timber); Bk.box(66, 0, 0, 2, 70, 2, rust) }
  // Inside: a bar downstairs, a bed upstairs, lamps on both ceilings.
  v.box(62, 0, 52, 5, 9, 16, o.stair).box(61, 9, 51, 7, 1, 18, o.trim)
  v.box(76, 37, 12, 14, 4, 10, bone).box(76, 41, 12, 4, 2, 10, enamel).box(74, 37, 11, 2, 9, 12, o.stair)
  for (const [y, x, z] of [[33, 48, 44], [68, 48, 34]] as const) v.box(x, y - 5, z, 1, 6, 1, iron).box(x - 1, y - 7, z - 1, 3, 2, 3, lampGlow)
  return model(id, v, { tol: 0.34, soft: 7 }, (g) => { g.box(4, 2, 16, 88, 30, 20, dark) })
}
export const hotelPosh = () => hotel('hotel_posh', POSH), hotelRust = () => hotel('hotel_rust', RUST)
const hotelFar = (id: 'hotel_posh' | 'hotel_rust', o: Style, fine: boolean) => () => far(id, [
  B(o.wall, 0, 0, 0, 12, 9, 10, 'Y'), B(o.roof, 0, 9, 0, 12, 0.02, 10, 'xXyzZ'), B(o.trim, -1.2, 9, 4.85, 9.5, 0.9, 0.3), B(o.trim, -1.2, 9, -4.85, 9.5, 0.9, 0.3), B(o.trim, 0, 4.25, 0, 12.25, 0.4, 10.25),
  decal(o.posh ? enamel : sheetPale, 0, 7.25, 5.02, 9.75, 1.6), decal(dark, 0, 0, 5, 2.6, 2.8), ...[-5, 5].flatMap((z) => [-3.3, 3.3].map((x) => decal(dark, x, 4.65, z, 1.8, 2.35))),
  ...[-6, 6].map((x) => decalX(dark, x, 0, 0.2, 2.8, 2.4)), ...[-4.1, 4.1].map((x) => decal(blend([p.glass, o.trim]), x, 1.25, 5, 1.75, 1.4)),
  ...(fine ? [B(o.trim, 0, 8.5, 0, 12.25, 0.4, 10.25), ...farText(o.posh ? 'HOTEL SMUG' : 'HOTEL-ISH', o.posh ? tealDeep : soot, 48, 60, 5.14, 96, 2)] : []),
])
export const hotelPoshFar = [hotelFar('hotel_posh', POSH, true), hotelFar('hotel_posh', POSH, false)] as const
export const hotelRustFar = [hotelFar('hotel_rust', RUST, true), hotelFar('hotel_rust', RUST, false)] as const

function shop(id: 'shop_posh' | 'shop_rust', o: Style): Part {
  const wall = o.posh ? sageWall : plankDry
  const v = solidVox(id, (n) => (n === 6 ? o.roof : n === 7 ? (o.posh ? bone : sheet) : n > 7 ? o.stair : wall), S, [10.4, 6.6, 8])
  const F = v.side('front'), Bk = v.side('back'), L = v.side('left'), R = v.side('right')
  // False front: a grand face on a small shed. Building runs from u 2 to 74.
  F.box(1, 34, 0, 74, 2, 2, o.trim).box(1, 50, 0, 74, 2, 2, o.trim).box(18, 52, -2, 40, 1, 3, o.trim)
  F.box(5, 37, 0, 66, 12, 1, o.posh ? tealDeep : sheetPale)
  write(F, 38, 38, 1, o.posh ? 'TOO DEAR' : 'TOO CHEAP', o.posh ? enamel : soot, 2)
  for (const u of [2, 71]) F.box(u, 0, 0, 3, 34, 1, o.trim)
  F.box(25, 0, 0, 3, 23, 1, o.trim).box(48, 0, 0, 3, 23, 1, o.trim).box(25, 23, 0, 26, 2, 1, o.trim)
  window(F, 9, 10, 11, 11, { frame: o.trim, bars: !o.posh, box: o.posh }); window(F, 56, 10, 11, 11, { frame: o.trim, bars: !o.posh, box: o.posh })
  if (o.posh) { awning(F, 6, 30, 18, 6, p.teal); awning(F, 53, 30, 18, 6, p.teal); chip(F, 2, 6, 72, 24, 5, 0.2, 2) }
  else { F.box(5, 27, 0, 18, 1, 6, sheet).box(54, 27, 0, 16, 1, 6, sheet); patch(v, 'front', 30, 26, 14, 6, sheet); patch(v, 'left', 8, 5, 18, 14, sheetPale); patch(v, 'back', 38, 12, 20, 12, sheet) }
  L.box(20, 11, -1, 12, 11, 1, null); L.box(20, 11, -2, 12, 11, 1, p.glass); L.box(19, 10, 0, 14, 1, 1, o.trim).box(19, 22, 0, 14, 1, 1, o.trim)
  door(Bk, 30, 9, 17, { leaf: o.posh ? p.teal : rust, frame: o.trim })
  // Roof clutter low enough to run over, and a chimney pipe.
  v.box(4, 36, 5, 3, 6, 3, o.posh ? clay : rust)
  // Stair stringer and handrail posts.
  for (let i = 0; i < 9; i += 2) R.box(Math.round(63 - (3 - i * 0.7 + 4 - 0.4) * 8), 0, 0, 1, Math.round((i + 1) * 4), 1, o.stair)
  // Inside: counter and shelves.
  v.box(8, 0, 14, 30, 8, 5, o.stair).box(7, 8, 13, 32, 1, 7, o.trim)
  for (const y of [12, 19]) { v.box(8, y, 3, 56, 1, 4, o.stair); for (let i = 0; i < 52; i += 4) if (hash(i, y, 7) > 0.35) v.box(10 + i, y + 1, 4, 2, 2 + Math.floor(hash(i, y, 8) * 3), 2, [tealFaded, clay, bone, p.greenPaint][Math.floor(hash(i, y, 9) * 4)]!) }
  v.box(40, 24, 34, 1, 8, 1, iron).box(39, 22, 33, 3, 2, 3, lampGlow)
  return model(id, v, { tol: 0.34, soft: 7 }, (g) => { g.box(6, 2, 10, 62, 28, 30, dark) })
}
export const shopPosh = () => shop('shop_posh', POSH), shopRust = () => shop('shop_rust', RUST)
const shopFar = (id: 'shop_posh' | 'shop_rust', o: Style, fine: boolean) => () => {
  const wall = o.posh ? sageWall : plankDry
  return far(id, [
    B(wall, -0.5, 0, 0, 9, 4.5, 8, 'Y'), B(o.roof, -0.5, 4.5, 0, 9, 0.02, 8, 'xXyzZ'), B(o.posh ? bone : sheet, -0.5, 4.3, 3.95, 9.2, 2.2, 0.4),
    decal(dark, -0.5, 0, 4, 2.6, 2.8), decal(o.posh ? tealDeep : sheetPale, -0.5, 4.6, 4.15, 8.2, 1.5), ...[-3.8, 2.6].map((x) => decal(p.glass, x, 1.2, 4, 1.5, 1.4)), decalX(p.glass, -5, 1.4, 0.75, 1.4, 1.5),
    ...(fine ? [
      ...farText(o.posh ? 'TOO DEAR' : 'TOO CHEAP', o.posh ? enamel : soot, 38, 38, 4.2, 84, 2),
      ...[-3.6, 2.4].map((x) => B(o.posh ? blend([p.teal, p.linen]) : sheet, x, 3.2, 4.4, 2.2, 0.35, 0.8)), ...[0, 1, 2].map((i) => B(o.stair, 4.6, 0, 1.95 - i * 2.1, 1.2, 1.5 + i * 1.5, 2.1)),
    ] : [B(o.stair, 4.6, 0, -1.2, 1.2, 3, 4.2)]),
  ])
}
export const shopPoshFar = [shopFar('shop_posh', POSH, true), shopFar('shop_posh', POSH, false)] as const
export const shopRustFar = [shopFar('shop_rust', RUST, true), shopFar('shop_rust', RUST, false)] as const

function tank(id: 'tank_posh' | 'tank_rust', o: Style): Part {
  const body = o.posh ? bone : sheet, leg = o.posh ? timberPale : iron
  const v = solidVox(id, (n) => (n < 4 ? leg : n < 28 ? o.stair : n === 28 ? o.floor : n === 29 ? null : o.trim))
  // Round tank inside its square shadow, hooped, with a hat.
  const cx = 33.6, cz = 40, skin = (x: number, y: number, z: number) => (o.posh ? (y > 116 && y < 122 ? tealDeep : body) : noise(x / 7, y / 9, z / 7, 21) > 0.55 ? sheetPale : body)
  v.cyl(1, cx, 96, cz, 17.4, 35, skin)
  for (const y of [98, 108, 127]) v.cyl(1, cx, y, cz, 18, 1, iron)
  for (let i = 0; i < 5; i++) v.cyl(1, cx, 131 + i, cz, 18.6 - i * 3.4, 1, o.posh ? tealFaded : rust)
  v.cyl(1, cx, 60, cz, 2.2, 33, iron)
  // Bracing between the legs.
  for (const [a, b] of [[4, 44], [46, 88]] as const) for (const z of [14, 52]) { v.line([15, a, z], [52, b, z], 0.6, leg); v.line([52, a, z], [15, b, z], 0.6, leg) }
  // The town's name, or what is left of it.
  for (const s of ['front', 'back', 'left', 'right'] as const) {
    const g = v.side(s), d = s === 'front' ? -9 : s === 'back' ? -22 : s === 'left' ? -16 : -16
    g.box(16, 109, d, 35, 16, 1, o.posh ? enamel : sheetPale)
    write(g, 33.5, 118, d + 1, o.posh ? 'UPPER' : 'RUST', o.posh ? tealDeep : soot); write(g, 33.5, 111, d + 1, o.posh ? 'CRUST' : 'BOTTOM', o.posh ? tealDeep : soot)
  }
  return model(id, v, { tol: 0.36, soft: 7 })
}
export const tankPosh = () => tank('tank_posh', POSH), tankRust = () => tank('tank_rust', RUST)
const tankFar = (id: 'tank_posh' | 'tank_rust', o: Style, fine: boolean) => () => {
  const body = o.posh ? bone : blend([sheet, sheetPale]), leg = o.posh ? timberPale : iron
  const legs = (y: number): Block[] => [-2.4, 2.4].flatMap((x) => [-2.4, 2.4].map((z) => B(leg, x, 0, z, 0.5, y, 0.5, 'Y')))
  return far(id, [
    ...legs(11.6), B(o.floor, 0, 11.6, 0.7, 8.4, 0.4, 7), B(body, 0, 12, 0.8, 4.2, 4.4, 4.2), B(o.posh ? tealFaded : rust, 0, 16.4, 0.8, 3, 0.5, 3), B(o.trim, 0, 13.6, 0.8, 4.3, 1.9, 4.3, 'yY'),
    ...(fine ? solids(id, (n) => (n >= 4 && n < 28 && n % 2 ? o.stair : null), () => 'xXzZ').map((b): Block => [b[0], b[1], b[2], b[3], b[4], b[5], b[6], 'y']) : [B(o.stair, 0, 2, 3.5, 7, 0.4, 1.2), B(o.stair, 3.5, 6, 0, 1.2, 0.4, 7), B(o.stair, 0, 10, -3.5, 7, 0.4, 1.2)]),
  ])
}
export const tankPoshFar = [tankFar('tank_posh', POSH, true), tankFar('tank_posh', POSH, false)] as const
export const tankRustFar = [tankFar('tank_rust', RUST, true), tankFar('tank_rust', RUST, false)] as const

export function crane(): Part {
  const v = solidVox('crane', (n) => (n === 0 || n === 2 ? plankPale : n === 7 ? rust : timber), S, [3.6, 14, 26])
  // Boom rails and trusses under the walkway, stays from the masthead.
  for (let z = 30; z < 200; z += 14) { v.line([10, 68, z], [10, 61, z + 7], 0.5, timber); v.line([10, 61, z + 7], [10, 68, z + 14], 0.5, timber); v.line([18, 68, z], [18, 61, z + 7], 0.5, timber); v.line([18, 61, z + 7], [18, 68, z + 14], 0.5, timber) }
  for (const x of [9, 18]) v.box(x, 60, 32, 2, 2, 168, timber)
  for (const x of [10, 18]) v.line([14, 107, 32], [x, 73, 196], 0.5, iron)
  v.line([14, 107, 28], [14, 82, 6], 0.5, iron)
  v.cyl(0, 11, 107, 32, 4, 7, rust).cyl(0, 11, 70, 200, 4, 7, rust)
  // Hook block hanging from the tip. Nobody remembers what it was meant to lift.
  v.box(14, 34, 200, 1, 34, 1, iron).box(11, 28, 198, 7, 6, 5, rust).box(13, 24, 200, 3, 4, 1, iron).box(15, 22, 200, 3, 2, 1, iron)
  for (const y of [10, 38]) for (const z of [9, 34]) { v.line([1, y, z], [27, y + 24, z], 0.6, timberPale); v.line([27, y, z], [1, y + 24, z], 0.6, timberPale) }
  return model('crane', v, { tol: 0.4, soft: 6, ground: false })
}
const craneFar = (fine: boolean) => () => far('crane', [
  B(plankPale, 0, 8.7, -9.2, 3.6, 0.4, 3.6), B(timber, 0, 0, -9.2, 0.8, 13.5, 0.8), B(plankPale, 0, 8.6, 2.6, 1.4, 0.5, 20, 'z'), B(rust, 0, 9.1, -11.7, 1.8, 1.2, 1.4), B(timber, 0, 7.5, 2.4, 1.3, 0.25, 21), B(iron, 0, 3, 12.1, 0.8, 1.2, 0.6),
  ...[-1.55, 1.55].flatMap((x) => [-10.75, -7.65].map((z) => B(timber, x, 0, z, 0.3, 8.7, 0.3, 'Y'))),
  ...(fine ? [B(iron, 0, 4, 12.1, 0.12, 4.6, 0.12), ...[0, 1, 2, 3, 4, 5].map((i) => B(iron, 0, 12.6 - i * 0.66, -7 + i * 3.4, 0.14, 0.7, 3.4, 'xX')), ...[-2, 1, 4, 7, 10].map((z) => B(timber, 0, 7.6, z, 1.2, 1, 0.2, 'yY'))] : []),
])
export const craneFars = [craneFar(true), craneFar(false)] as const

export function outhouse(): Part {
  const v = solidVox('outhouse', (n) => (n === 3 ? sheet : plankDry)), F = v.side('front')
  v.box(0, 24, 0, 21, 2, 21, sheet).box(0, 26, 0, 21, 1, 15, sheetPale)
  F.box(1, 0, -1, 2, 24, 1, timber).box(18, 0, -1, 2, 24, 1, timber)
  // A moon over the door that is no longer there, and a sign that should have been a warning.
  F.box(5, 20, -1, 11, 6, 1, enamel); write(F, 10.5, 20, 0, 'WC', clay)
  v.box(2, 9, 2, 1, 4, 3, enamel)
  v.side('left').box(8, 15, -2, 5, 4, 2, null); v.side('right').box(8, 15, -2, 5, 4, 2, null)
  return model('outhouse', v, { soft: 5 })
}
export function well(): Part {
  const v = solidVox('well', () => p.stoneSmall)
  v.box(1, 7, 1, 22, 1, 22, (x, y, z) => (v.has(x, y, z) ? timberPale : undefined))
  for (const x of [2, 20]) v.box(x, 7, 11, 2, 18, 2, timber)
  v.cyl(0, 3, 17, 12, 1.4, 18, timberPale)
  for (let i = 0; i < 7; i++) v.box(0, 22 + i, 3 + i, 24, 1, 18 - i * 2, i % 2 ? clay : rust)
  v.box(16, 9, 11, 1, 8, 1, bone).box(14, 6, 9, 5, 4, 5, plankDryX)
  return model('well', v, { soft: 4 })
}
