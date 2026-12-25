// Every gun, at true proportions, for four levels of detail. The origin is where the right hand closes; the
// barrel points forward. Pieces that move in first person: `bolt` kicks, `mag` leaves on a reload. `sight` is
// where the eye looks along, `hold` where the left hand goes, `muzzle` where shots leave.
import { Forge, SCALE, skin, soften, type Detail, type P2, type Skin, type V3 } from '../forge.ts'
import * as p from '../palette.ts'

const black = skin('steel', p.iron, 0.42, 0.85, 1.7, 0.8), blued = skin('blued', p.gunmetal, 0.3, 0.9, 1.6, 0.62), bright = skin('bright', p.steelPale, 0.24, 0.95, 1.2)
const steel = skin('worn', p.steel, 0.36, 0.9, 1.4), poly = skin('polymer', p.rubber, 0.72, 0, 1.55, 1.12), rubber = skin('rubber', p.rubber, 0.95, 0, 1.2, 0.8)
const paint = (m: Parameters<typeof skin>[1], dim = 0.85) => skin('paint', m, 0.55, 0.1, 1.3, dim)
const wood = skin('wood', p.woodGrip, 0.5, 0, 1.25, 0.95), bore = skin('bore', '#0c0d0d', 0.9), brass = skin('brass', p.brassy, 0.28, 0.9, 1.2, 1.1), glass = skin('glass', '#23474a', 0.06, 0.6, 1)
const red = paint(p.redPaint, 1), linen = paint(p.linen, 0.92), teal = paint(p.tealGun, 0.74), olive = paint(p.oliveGun), green = paint(p.greenGun, 0.85), sage = paint(p.sageGun, 0.85), coral = paint(p.coralGun)
const lemon = paint(p.lemon, 1), bill = paint(p.bill, 1), orange = paint(p.orangeGun, 0.95), cream = paint(p.cream2, 0.95), chrome = skin('chrome', p.chrome, 0.12, 1, 1.1), eye = skin('bore', '#17120f', 0.3)

const rect = (f0: number, f1: number, y0: number, y1: number): P2[] => [[f0, y0], [f1, y0], [f1, y1], [f0, y1]]
/** Raked grip with a swell for the palm, trigger and guard. The same on every gun, so one hand fits all. */
function grip(g: Forge, s: Skin, o: { guard?: Skin; w?: number } = {}) {
  const side: P2[] = [[-2.8, 3.6], [2.1, 3.6], [1.7, 1], [1.9, -0.6], [1.1, -2.6], [1.1, -4], [0.3, -7.2], [-3.9, -7.7], [-4.4, -6.6], [-3.4, -2.4], [-3.5, 0.8]]
  g.plate(g.d === 3 ? soften(side, 0.9, 3) : g.d === 2 ? side : [[-2.8, 3.6], [2.1, 3.6], [0.4, -7.4], [-4.2, -7.4]], o.w ?? 3, s, { bevel: 0.7 })
  if (g.d < 2) return
  if (g.d === 3) for (const x of [-1, 1]) for (let i = 0; i < 6; i++) g.box(-2.6 - i * 0.18, 0.4 - i * 0.16, -0.6 - i * 0.95, -0.25 - i * 0.95, 0.12, s, { x: x * ((o.w ?? 3) / 2 + 0.02), bevel: 0 })
  g.sweep([[0, 3.6, 2], [0, 1.2, 2.9], [0, 0.7, 5], [0, 1.2, 7.2], [0, 3.6, 7.8]], [0.32, 0.32], o.guard ?? black, { wide: [1.9, 1.9], blunt: true, n: g.d === 3 ? 10 : 4 })
  g.sweep([[0, 3.7, 4.3], [0, 2.6, 4.3], [0, 1.4, 5.1]], [0.36, 0.26], steel, { wide: [1.6, 1.6], n: g.d === 3 ? 8 : 4 })
}
/** Rail with teeth to clamp things to. */
function rail(g: Forge, f0: number, f1: number, y: number, s = black) {
  g.box(f0, f1, y, y + 0.45, 2.1, s, { bevel: 0.1 })
  if (g.d === 3) for (let f = f0 + 0.2; f < f1 - 0.5; f += 1) g.box(f, f + 0.55, y + 0.45, y + 0.85, 2.1, s, { bevel: 0 })
  else if (g.d === 2) g.box(f0, f1, y + 0.45, y + 0.8, 1.7, s, { bevel: 0 })
}
/** A magazine that bends: front top corner, length along the gun, depth, and how far the foot swings forward. */
function mag(g: Forge, f: number, y: number, long: number, deep: number, bend: number, w: number, s: Skin, floor: Skin = black) {
  const n = g.d === 3 ? 8 : g.d === 2 ? 4 : bend ? 2 : 1, at = (i: number) => bend * (i / n) ** 1.7, tip = bend ? bend * 0.12 : 0
  const rows = Array.from({ length: n + 1 }, (_, i) => i)
  g.plate([...rows.map((i): P2 => [f + at(i), y - (deep * i) / n + (i / n) * tip]), ...rows.reverse().map((i): P2 => [f - long + at(i), y - (deep * i) / n - (i / n) * tip])], w, s, { bevel: 0.35 })
  g.plate([[f + bend + 0.4, y - deep + tip], [f + bend + 0.3, y - deep + tip - 0.9], [f - long + bend - 0.4, y - deep - tip - 0.9], [f - long + bend - 0.4, y - deep - tip]], w + 0.4, floor, { bevel: 0.25 })
  if (g.d === 3) for (const x of [-1, 1]) for (const u of [0.28, 0.5, 0.72]) g.plate(rows.map((i): P2 => [f - long * u + at(i) + 0.22, y - 1.2 - ((deep - 2.4) * i) / n]).concat(rows.slice().reverse().map((i): P2 => [f - long * u + at(i) - 0.22, y - 1.2 - ((deep - 2.4) * i) / n])), 0.2, s, { x: x * (w / 2), bevel: 0.05 })
}
/** Barrel end with a dark hole and, up close, slots in the brake. */
function brake(g: Forge, f0: number, f1: number, y: number, r: number, s: Skin, slots = 3) {
  g.turn([[f0, 0], [f0, r - 0.2], [f0 + 0.2, r], [f1 - 0.25, r], [f1, r - 0.25], [f1, r * 0.5], [f1 - 1.2, r * 0.5]], y, s)
  g.turn([[f1 - 1.2, 0], [f1 - 1.1, r * 0.5]], y, bore)
  if (g.d === 3) for (let i = 0; i < slots; i++) { const f = f0 + ((f1 - f0) * (i + 0.7)) / (slots + 0.6); g.box(f, f + 0.55, y - r * 0.5, y + r * 0.5, r * 2 + 0.04, bore, { bevel: 0 }).box(f, f + 0.55, y + r - 0.15, y + r + 0.02, r * 0.9, bore, { bevel: 0 }) }
}
/** Ring sight at the back and a hooded post at the front, both at height y over a base. */
function irons(g: Forge, back: number, front: number, base: number, y: number) {
  if (g.d < 2) return
  g.box(back - 0.8, back + 0.8, base, y - 0.8, 1.5, black).turn([[back + 0.3, 0.42], [back + 0.3, 0.95], [back - 0.3, 0.95], [back - 0.3, 0.42], [back + 0.3, 0.42]], y, black)
  g.box(front - 0.7, front + 0.7, base, y - 1, 1.3, black).rod([0, base, front], [0, y, front], 0.13, black)
  g.turn([[front + 0.5, 1.15], [front + 0.5, 1.4], [front - 0.5, 1.4], [front - 0.5, 1.15], [front + 0.5, 1.15]], y, black)
  g.mark('sight', [0, y, back - 0.3])
}
/** A tube with a dot floating in it. */
function redDot(g: Forge, f: number, base: number, y: number) {
  g.box(f - 0.4, f + 2.6, base, y - 2.2, 2.3, black).turn([[f + 3.6, 2.15], [f + 3.6, 2.35], [f + 3.3, 2.5], [f - 1.3, 2.5], [f - 1.6, 2.35], [f - 1.6, 2.15], [f + 3.6, 2.15]], y, black)
}
const hold = (g: Forge, at: V3) => { g.mark('hold', at) }
const screws = (g: Forge, x: number, at: P2[], r = 0.32) => { if (g.d === 3) for (const [f, y] of at) for (const s of [-1, 1]) g.rod([s * (x - 0.1), y, f], [s * (x + 0.09), y, f], r, steel) }
/** Marks cut into both flanks. */
const cuts = (g: Forge, x: number, s: Skin, list: [number, number, number, number][]) => { if (g.d === 3) for (const [f0, f1, y0, y1] of list) for (const k of [-1, 1]) g.plate(soften(rect(f0, f1, y0, y1), 0.3), 0.08, s, { x: k * x, bevel: 0 }) }

type Draw = (g: Forge) => void

const rifle: Draw = (g) => {
  const Y = 8
  grip(g, poly)
  // Lower with the magazine well, upper with the port
  g.plate([[-5.5, 6.7], [-5.5, 3.4], [7.4, 3.4], [7.8, 1.5], [14, 1.2], [14.6, 6.7]], 2.9, black).plate([[-5.5, 6.6], [15.4, 6.6], [15.4, 10.3], [-4.4, 10.3], [-5.5, 9.4]], 3, black)
  if (g.d >= 2) {
    g.box(3.6, 9.4, 7.4, 9.2, 0.12, bore, { x: 1.5, bevel: 0 }).box(3.4, 9.6, 6.9, 7.3, 0.5, black, { x: 1.6 })
    g.rod([1.4, 8.6, 0.6], [2.4, 8.9, -0.4], 0.65, black)
    g.box(-7.2, -4.8, 9.2, 10, 3.6, steel, { bevel: 0.3 })
  }
  screws(g, 1.45, [[-3.6, 4.6], [6.2, 5.6], [13.4, 5.6]]); cuts(g, 1.46, bore, [[-1.2, 2.6, 4.5, 4.9]])
  if (g.d === 3) g.rod([-1.4, 4.7, -1.4], [-2, 4.7, -1.4], 0.55, steel).box(-1.6, 1.2, 4.45, 4.95, 0.5, steel, { x: -1.9 })
  // Eight-sided handguard with slots
  g.turn([[15.4, 0], [15.4, 2.9], [15.9, 3.15], [40.4, 3.15], [41, 2.8], [41, 0]], Y, teal, { n: 8, phase: Math.PI / 8 })
  cuts(g, 2.92, bore, [0, 1, 2, 3].map((i) => [18 + i * 5.7, 21.8 + i * 5.7, 7.4, 8.6]))
  if (g.d === 3) for (let i = 0; i < 4; i++) g.box(18 + i * 5.7, 21.8 + i * 5.7, 5, 5.12, 1.2, bore, { bevel: 0 })
  rail(g, -4, 40.6, 10.6)
  g.turn([[41, 1], [47, 1], [47.2, 1.35], [48.8, 1.35], [49, 0.85], [52, 0.85]], Y, blued)
  brake(g, 52, 58.5, Y, 1.35, black)
  // Collapsing stock on its tube
  g.turn([[-5.5, 0], [-5.5, 1.9], [-6.6, 1.9], [-6.8, 1.5], [-18, 1.5]], Y, black)
  g.plate(soften([[-11, 9.8], [-26.6, 10.2], [-28.4, 9.6], [-28.4, -2.2], [-26, -2.6], [-22.4, 2.4], [-13, 5], [-11, 6]], 0.8, g.d === 3 ? 3 : 1), 3.4, poly, { bevel: 0.6 }).box(-29.6, -28.2, -2.4, 9.9, 3.5, rubber, { bevel: 0.4 })
  cuts(g, 1.72, bore, [[-25, -20, 5.4, 7.2]])
  if (g.d >= 2) { redDot(g, 1.4, 11.4, 14.4); g.mark('sight', [0, 14.4, 0]) }
  if (g.d === 3) g.box(36.4, 39.2, 11.4, 12.2, 2, black).box(36.6, 38.4, 12.2, 12.7, 1.6, black)
  g.part('mag', [0, 1, 10.8]); mag(g, 13.4, 3, 5.9, 18, 3.6, 2.2, poly, black)
  if (g.d === 3) { g.box(8.4, 13, 3, 3.4, 1.4, brass, { bevel: 0.1 }); g.part('bolt', [0, 8.3, 6]); g.box(3.8, 9.2, 7.5, 9.1, 0.3, bright, { x: 1.46, bevel: 0.1 }) }
  g.mark('muzzle', [0, Y, 58.8]); hold(g, [0, 5.1, 27])
}

const smg: Draw = (g) => {
  const Y = 7.6
  grip(g, poly)
  g.plate(soften([[-6.5, 9.6], [-6.5, 5.4], [-4, 3.4], [7.6, 3.4], [8.4, 2.2], [14.4, 2.2], [15, 4.6], [22, 5], [22, 9.6]], 0.6, g.d === 3 ? 2 : 1), 3.1, black)
  g.plate(soften([[15.4, 9.9], [15.4, 4.5], [17, 3.6], [25, 4.3], [26, 5.4], [26, 9.9]], 0.7, g.d === 3 ? 3 : 1), 3.9, poly, { bevel: 0.7 })
  if (g.d === 3) { for (let i = 0; i < 5; i++) for (const x of [-1, 1]) g.box(17.4 + i * 1.6, 18.2 + i * 1.6, 4.9, 8.6, 0.2, poly, { x: x * 1.95 }); g.box(3, 7.4, 7, 8.6, 0.12, bore, { x: 1.55, bevel: 0 }) }
  if (g.d >= 2) { g.box(-6.6, -6, 5.6, 9.5, 3.3, coral, { bevel: 0.1 }).box(14.6, 15.2, 4.8, 9.7, 3.3, coral, { bevel: 0.1 }); g.rod([-1.4, 9, 13], [-3.4, 9.4, 13], 0.5, steel) }
  screws(g, 1.55, [[-4.8, 6.6], [9.6, 4.4], [12.8, 6.4]])
  if (g.d === 3) g.rod([-1.5, 4.8, -0.8], [-2.1, 4.8, -0.8], 0.6, steel).box(-1, 1.7, 4.6, 5, 0.5, red, { x: -2 })
  rail(g, -5, 13, 9.6)
  // Short barrel under a fat can
  g.turn([[26, 0.8], [27, 0.8]], Y, blued)
  g.turn([[26.6, 0], [26.6, 1.5], [27, 1.9], [36.4, 1.9], [36.8, 1.6], [36.8, 0.6], [35.8, 0.6]], Y, black); g.turn([[35.8, 0], [35.9, 0.6]], Y, bore)
  if (g.d === 3) for (const f of [28.4, 30, 31.6]) g.turn([[f, 1.92], [f + 0.2, 1.75], [f + 0.6, 1.75], [f + 0.8, 1.92]], Y, bore)
  // Skeleton stock
  g.rod([0, 8.6, -6.4], [0, 8.6, -23], 0.55, steel)
  if (g.d >= 2) g.sweep([[0, 6.4, -6.4], [0, 5.8, -14], [0, 0.4, -22.8]], [0.5, 0.5], steel, { blunt: true })
  g.plate(soften([[-22.4, 10], [-24.4, 9.8], [-24.8, -1.6], [-22.8, -1.8]], 0.5), 2.6, rubber, { bevel: 0.6 })
  irons(g, -3.2, 21.6, 9.9, 12.7)
  g.part('mag', [0, 2, 11.6]); mag(g, 13.8, 3.4, 4.2, 19, 1.2, 2, black, coral)
  if (g.d === 3) { g.part('bolt', [0, 7.8, 5]); g.box(3.2, 7.2, 7.1, 8.5, 0.3, bright, { x: 1.5, bevel: 0.1 }) }
  g.mark('muzzle', [0, Y, 37.2]); hold(g, [0, 4, 21])
}

const shotgun: Draw = (g) => {
  const Y = 9, T = 5.7
  grip(g, wood, { guard: blued })
  g.plate(soften([[-5.6, 9.6], [-5.6, 4.6], [-3.6, 3.4], [11, 3.4], [16.4, 4], [16.4, 10.5], [-3.4, 10.5]], 0.7, g.d === 3 ? 3 : 1), 3.7, blued, { bevel: 0.5 })
  if (g.d >= 2) g.box(4.6, 11.6, 6.8, 9, 0.12, bore, { x: 1.84, bevel: 0 })
  screws(g, 1.86, [[-2.4, 5], [2, 4.6], [13.6, 5]])
  g.turn([[16.4, 1.45], [60, 1.25], [60.3, 1.1], [60.3, 0.85], [58.6, 0.85]], Y, blued); g.turn([[58.6, 0], [58.7, 0.85]], Y, bore)
  g.turn([[16.4, 1.35], [54, 1.35], [54.2, 1.6], [56, 1.6], [56.6, 1.1], [56.6, 0]], T, blued)
  if (g.d >= 2) g.plate(soften([[50, 10.8], [50, 4], [52, 4], [52, 10.8]], 0.6), 1.5, blued)
  // Ribbed top and a bead
  g.box(8, 59, 10.25, 10.6, 0.9, black, { bevel: 0.05 })
  if (g.d >= 2) { g.ball([0, 11, 58.4], 0.3, 0.3, 0.3, brass); g.box(-2.6, -1.4, 10.5, 11.2, 0.5, black, { x: -0.72 }).box(-2.6, -1.4, 10.5, 11.2, 0.5, black, { x: 0.72 }); g.mark('sight', [0, 11, -2.6]) }
  // Oiled stock, rubber pad
  g.plate(soften([[-5, 9.2], [-11, 7.2], [-31, 7.6], [-32.4, 7], [-32.4, -4.6], [-30, -5], [-13, 1.4], [-5, 3.8]], 1.2, g.d === 3 ? 4 : 1), 3.4, wood, { bevel: 0.9 }).box(-34, -32.2, -4.8, 7.4, 3.5, rubber, { bevel: 0.5 })
  // Spare shells along the left side
  if (g.d >= 2) { g.box(3.4, 14.4, 6.2, 7.2, 0.4, poly, { x: -2 }); for (let i = 0; i < (g.d === 3 ? 5 : 3); i++) { const f = g.d === 3 ? 4.6 + i * 2.1 : 5.4 + i * 3.4; g.rod([-2.6, 5, f], [-2.6, 9.4, f], 0.85, red).rod([-2.6, 4.2, f], [-2.6, 5.2, f], 0.9, brass) } }
  if (g.d === 3) g.box(4.8, 11.2, 7, 8.8, 0.3, bright, { x: 1.76, bevel: 0.1 })
  g.part('bolt', [0, T, 36])
  g.turn([[29, 1.3], [29, 2.3], [29.6, 2.6], [43.4, 2.6], [44, 2.3], [44, 1.3]], T, wood, { n: g.d === 3 ? 18 : undefined })
  if (g.d === 3) for (let i = 0; i < 8; i++) g.turn([[31 + i * 1.5, 2.62], [31.2 + i * 1.5, 2.36], [31.7 + i * 1.5, 2.36], [31.9 + i * 1.5, 2.62]], T, skin('wood', p.woodDark, 0.6), { n: 18 })
  if (g.d >= 2) g.rod([1.1, T - 0.2, 14], [1.1, T - 0.2, 30], 0.3, steel).rod([-1.1, T - 0.2, 14], [-1.1, T - 0.2, 30], 0.3, steel)
  g.mark('muzzle', [0, Y, 60.8]); hold(g, [0, 3.2, 36])
}

const sniper: Draw = (g) => {
  const Y = 7.8, E = 14
  grip(g, green)
  // Chassis, thumbhole stock and a raised cheek rest
  g.plate(soften([[-7, 6.8], [-7, 4], [-3, 3.4], [9, 3.4], [15.6, 3.8], [35, 5], [36.4, 6.4], [36.4, 8], [-7, 8]], 0.7, g.d === 3 ? 3 : 1), 4, green, { bevel: 0.8 })
  g.plate(soften([[-6, 7.6], [-13, 6.2], [-16, 8.8], [-30, 8.8], [-31.4, 8], [-31.4, -4], [-29, -4.6], [-21, -1.6], [-17, 2], [-11, 3], [-6, 3.8]], 1, g.d === 3 ? 4 : 1), 3.6, green, { bevel: 0.9 }).box(-33.4, -31.2, -4.2, 8.6, 3.6, rubber, { bevel: 0.5 })
  if (g.d >= 2) { g.plate(soften([[-15.4, 9], [-27, 9], [-26, 11], [-16.6, 11]], 0.8, 2), 3, poly, { bevel: 0.8 }); if (g.d === 3) for (const f of [-18.6, -24]) g.rod([0, 7, f], [0, 9.6, f], 0.45, steel) }
  cuts(g, 2.01, bore, [[17, 21, 5.7, 6.5], [23, 27, 5.9, 6.7], [29, 33, 6.1, 6.9]]); screws(g, 2, [[-4.6, 5.4], [11.6, 5.2]])
  // Action and a heavy fluted barrel
  g.turn([[-8, 0], [-8, 1.5], [-7.4, 1.9], [14, 1.9], [14.6, 2.1], [18, 2.1], [18.6, 1.6]], Y + 0.6, blued)
  if (g.d >= 2) g.box(1.6, 9.4, 8, 10, 0.12, bore, { x: 1.88, bevel: 0 })
  g.turn([[18, 1.75], [30, 1.6], [70, 1.15]], Y + 0.6, blued)
  brake(g, 69.6, 78, Y + 0.6, 1.8, black, 4)
  rail(g, -6, 14, 10.3)
  // The scope: long tube, wide front, turrets, rings
  g.turn([[-14, 1.4], [-14, 2.1], [-13.6, 2.3], [-8, 2.3], [-6.4, 1.55], [15, 1.55], [20, 2.9], [28.4, 2.9], [28.8, 2.7], [28.8, 2.45], [27.4, 2.45]], E, black)
  g.turn([[27.4, 0], [27.5, 2.45]], E, glass).turn([[-13.4, 1.4], [-13.5, 0]], E, glass)
  if (g.d >= 2) { g.rod([0, E, 4], [0, E + 3, 4], 1.1, black).rod([0, E, 4], [3, E, 4], 1.1, black); if (g.d === 3) for (const f of [-3.6, 11]) g.box(f - 0.9, f + 0.9, 10.9, E + 0.2, 2.4, black).turn([[f - 0.8, 1.6], [f - 0.8, 2], [f + 0.8, 2], [f + 0.8, 1.6]], E, black) }
  if (g.d === 3) { g.turn([[-12, 2.32], [-11.8, 2.5], [-9.6, 2.5], [-9.4, 2.32]], E, rubber); for (let i = 0; i < 2; i++) { const a = (i / 2) * Math.PI * 2; g.rod([Math.cos(a) * 1.1, E + 2, 4 + Math.sin(a) * 1.1], [Math.cos(a) * 1.1, E + 3, 4 + Math.sin(a) * 1.1], 0.14, black) } g.turn([[21, 2.94], [21.2, 3.04], [21.8, 3.04], [22, 2.94]], E, red) }
  g.mark('sight', [0, E, -14])
  // Bipod folded forward
  if (g.d >= 2) { g.box(32, 35, 3.6, 5.2, 3, black); for (const x of [-1, 1]) g.rod([x * 1.7, 4.2, 33], [x * 1.9, 4.8, 52], 0.5, black); if (g.d === 3) for (const x of [-1, 1]) g.rod([x * 1.9, 4.8, 52], [x * 1.9, 4.9, 56], 0.7, rubber) }
  g.part('mag', [0, 3, 11]); mag(g, 14.6, 4, 6.6, 6.6, 0, 2.6, black, black)
  if (g.d >= 2) { g.part('bolt', [0, Y + 0.6, 0]); g.rod([1.2, Y + 0.8, 1], [5.2, Y - 1.6, -0.6], 0.42, bright).ball([5.6, Y - 1.9, -0.8], 1, 1, 1, black); if (g.d === 3) g.box(-11, -8, Y - 0.4, Y + 1.6, 2, bright, { bevel: 0.4 }).box(1.8, 9.2, 8.2, 9.8, 0.3, bright, { x: 1.8, bevel: 0.1 }) }
  g.mark('muzzle', [0, Y + 0.6, 78.4]); hold(g, [0, 4.6, 25])
}

const lmg: Draw = (g) => {
  const Y = 8.4
  grip(g, poly)
  g.plate([[-7.6, 10], [-7.6, 3.8], [-4, 3.4], [15, 3.4], [21, 4.4], [21, 10]], 4.4, olive, { bevel: 0.45 })
  // Feed cover with its latch
  g.plate(soften([[-6.6, 9.9], [15.4, 9.9], [15.4, 12], [-2, 12.6], [-6.6, 11.4]], 0.6), 4.9, black, { bevel: 0.5 })
  if (g.d >= 2) { g.box(6, 13, 8, 9.8, 0.14, bore, { x: 2.2, bevel: 0 }); g.box(-5.6, -3.6, 10.4, 11.4, 5.4, steel) }
  screws(g, 2.2, [[-5.4, 6], [1, 6.6], [16.6, 6.2], [19.4, 8.6]]); cuts(g, 2.21, bore, [[-3, 2.4, 8, 8.5], [8.6, 14.8, 5, 5.5]])
  // Vented shroud over a thick barrel
  g.turn([[21, 0], [21, 2.6], [21.6, 2.9], [40, 2.9], [40.6, 2.5], [40.6, 0]], Y, black, { n: 10 })
  if (g.d === 3) for (let i = 0; i < 6; i++) { g.box(23 + i * 2.8, 24.8 + i * 2.8, 7.6, 9.2, 5.74, bore, { bevel: 0 }); g.box(23 + i * 2.8, 24.8 + i * 2.8, 11.1, 11.24, 1.1, bore, { bevel: 0 }) }
  g.turn([[40.6, 1.2], [58, 1.1]], Y, blued); brake(g, 57.6, 66, Y, 1.7, black, 4)
  // Carrying handle, off to the right as it folds
  if (g.d >= 2) g.sweep([[0.4, 11, 22], [2.6, 13.6, 23], [2.6, 13.8, 31], [2.2, 12.6, 33]], [0.75, 0.75], poly)
  g.plate(soften([[-7.4, 9.8], [-15, 9.2], [-30, 9.4], [-31, 8.6], [-31, -2.8], [-28, -3.2], [-20, 2.6], [-7.4, 4]], 1, g.d === 3 ? 3 : 1), 4, poly, { bevel: 0.8 }).box(-32.6, -30.8, -3, 9.2, 4.2, rubber, { bevel: 0.5 })
  if (g.d >= 2) { redDot(g, 0, 12.2, 16); g.mark('sight', [0, 16, -1.4]) }
  if (g.d >= 2) for (const x of [-1, 1]) g.rod([x * 2.4, 5.4, 41], [x * 2, 5.2, 24], 0.55, steel).rod([x * 2, 5.2, 24], [x * 2, 5.1, 20.6], 0.8, rubber)
  // Canvas-sided box, and the belt climbing out of it
  g.part('mag', [0, 2, 12]); g.box(7, 18, -9.4, 2.8, 8, olive, { x: -0.6, bevel: 0.7 })
  if (g.d >= 2) { g.box(6.8, 18.2, 1.4, 3.2, 8.3, black, { x: -0.6, bevel: 0.3 }).box(8.4, 16.6, -7, -1, 0.2, linen, { x: 3.5, bevel: 0 }); const n = g.d === 3 ? 9 : 4; for (let i = 0; i < n; i++) { const t = i / (n - 1), y = 2.6 + t * 6.4, x = -4.4 + Math.sin(t * 2.6) * -1 + t * 1.9; g.rod([x, y, 7.6], [x, y, 12.6], 0.42, brass); if (g.d === 3) g.sweep([[x, y, 12.4], [x, y, 13.8]], [0.34, 0.12], coral, { steps: 1, n: 8 }).box(8.6, 9.8, y - 0.35, y + 0.35, 1.1, black, { x, bevel: 0.05 }) } }
  if (g.d === 3) { g.part('bolt', [0, 7, 4]); g.rod([2.1, 7, 5], [4.2, 7, 5], 0.5, steel).box(3, 8, 6.7, 7.3, 0.3, steel, { x: 2.2 }) }
  g.mark('muzzle', [0, Y, 66.4]); hold(g, [0, 5.4, 30])
}

const burst: Draw = (g) => {
  const Y = 7.6, E = 14.6
  grip(g, poly)
  // Bullpup: everything behind the grip, in one sage shell
  const back: P2[] = [[16, 9.6], [16, 5], [13, 3.6], [-5, 3.6], [-8.6, 2], [-19.6, 2], [-23, -3], [-33, -4], [-34, -2.6], [-34, 9.6], [-30, 10.4], [-8, 10.6], [13, 10.6]]
  g.plate(g.d === 3 ? soften(back, 1.2, 3) : g.d === 2 ? soften(back, 0.8) : back, 4.2, sage, { bevel: 0.9 }).box(-35.6, -33.8, -3.8, 9.8, 4.2, rubber, { bevel: 0.6 })
  if (g.d >= 2) { g.box(-19, -10, 7, 9, 0.14, bore, { x: 2.08, bevel: 0 }).box(-22, 12, 10.4, 11, 2.4, black, { bevel: 0.15 }) }
  // A medic's cross on the left cheek
  if (g.d >= 2) g.box(-29.6, -24.4, 4, 5.6, 0.12, linen, { x: -2.1, bevel: 0 }).box(-27.8, -26.2, 2.2, 7.4, 0.12, linen, { x: -2.1, bevel: 0 })
  screws(g, 2.1, [[-8, 5], [-21, 6], [10.6, 5.4], [-31, 0]]); cuts(g, 2.12, bore, [[2, 9, 7.2, 7.7], [2, 9, 6, 6.5]])
  // Handguard and three-slot barrel
  g.turn([[15.6, 0], [15.6, 2.7], [16.2, 3], [30, 2.7], [30.6, 2.3], [30.6, 0]], Y, poly, { n: 8, phase: Math.PI / 8 })
  cuts(g, 2.66, bore, [[18, 21, 7, 8.2], [22.4, 25.4, 7, 8.2], [26.6, 29, 7, 8.2]])
  g.turn([[30.6, 1], [40, 0.95]], Y, blued); brake(g, 39.6, 46.6, Y, 1.4, black)
  if (g.d >= 2) g.plate(soften([[17, 5.2], [21.4, 5.2], [20.6, -1.6], [18, -1.8]], 0.7, 2), 2.2, poly, { bevel: 0.5 })
  // Short scope on its bridge
  g.plate(soften([[-6, 10.6], [-4, 12.8], [9, 12.8], [11, 10.6]], 0.6), 1.8, sage, { bevel: 0.4 })
  g.turn([[-7, 1.3], [-7, 1.9], [-6.6, 2.1], [-3, 2.1], [-2, 1.6], [6.6, 1.6], [9, 2.2], [13, 2.2], [13.4, 2], [13.4, 1.7], [12.4, 1.7]], E, black)
  g.turn([[12.4, 0], [12.5, 1.7]], E, glass).turn([[-6.5, 1.3], [-6.6, 0]], E, glass)
  if (g.d >= 2) g.rod([0, E, 2.4], [0, E + 2.4, 2.4], 0.85, black).rod([0, E, 2.4], [2.4, E, 2.4], 0.85, black)
  g.mark('sight', [0, E, -7])
  g.part('mag', [0, 2, -13.6]); mag(g, -10.4, 3, 6, 15, 2, 2.4, poly, black)
  if (g.d === 3) { g.part('bolt', [0, 8, -14]); g.box(-18.8, -10.2, 7.1, 8.9, 0.3, bright, { x: 2, bevel: 0.1 }) }
  g.mark('muzzle', [0, Y, 47]); hold(g, [0, 5, 25.6])
}

const pistol: Draw = (g) => {
  grip(g, black, { w: 2.7 })
  if (g.d >= 2) for (const x of [-1, 1]) g.plate(soften([[-2.4, 1.6], [0.8, 1.4], [0.2, -5.8], [-3.4, -6.4]], 0.6, 2), 0.4, wood, { x: x * 1.45, bevel: 0.15 })
  g.plate(soften([[-5, 5.4], [-4.8, 4.6], [-2.8, 3], [13, 3.4], [13.6, 5.4]], 0.4), 2.4, black)
  if (g.d === 3) { g.rod([0, 4.2, 9], [0, 3.6, 12.6], 0.5, black).box(4, 7.4, 4, 4.5, 0.4, steel, { x: -1.3 }).rod([-1.2, 4.2, 0], [-1.7, 4.2, 0], 0.4, steel); g.turn([[9, 0.75], [14.1, 0.75], [14.1, 0.5], [13, 0.5]], 7, bright).turn([[13, 0], [13.05, 0.5]], 7, bore) }
  // The hammer peeks out behind
  if (g.d >= 2) g.plate(soften([[-5, 5], [-6.6, 6.4], [-6.2, 7.2], [-4.6, 6.4]], 0.3), 0.8, steel)
  g.part('mag', [0, -7, -1.6]); g.plate([[0.1, -7.2], [-4, -7.7], [-4.2, -8.6], [0.1, -8.1]], 2.6, black, { bevel: 0.3 }); if (g.d === 3) g.plate([[1.2, 2], [-2.2, 2], [-3.8, -7.4], [0, -7.2]], 1.9, steel, { bevel: 0.2 })
  g.part('bolt', [0, 7, 0])
  g.plate(soften([[-5.2, 5.4], [13.8, 5.4], [13.8, 8.2], [13.2, 8.8], [-4.8, 8.8], [-5.4, 7.6]], 0.3), 2.6, steel, { bevel: 0.45 })
  if (g.d < 3) g.turn([[13.6, 0], [13.9, 0.6]], 7, bore)
  if (g.d === 3) { for (let i = 0; i < 6; i++) for (const x of [-1, 1]) g.box(-4.4 + i * 0.65, -4.1 + i * 0.65, 5.8, 8.2, 0.1, bore, { x: x * 1.3, bevel: 0 }); g.box(2.8, 6.6, 7.6, 8.84, 1.5, bore, { x: 0.6, bevel: 0 }).turn([[13.5, 0.8], [13.86, 0.8]], 7, bore) }
  if (g.d >= 2) { g.box(-4.4, -3.2, 8.7, 9.7, 0.75, black, { x: -0.72, bevel: 0.1 }).box(-4.4, -3.2, 8.7, 9.7, 0.75, black, { x: 0.72, bevel: 0.1 }).box(12, 12.8, 8.7, 9.7, 0.4, black, { bevel: 0.05 }); if (g.d === 3) g.box(11.92, 12.02, 9.35, 9.68, 0.36, coral, { bevel: 0 }) }
  g.mark('sight', [0, 9.7, -4.4]); g.mark('muzzle', [0, 7, 14.4]); hold(g, [0, 0, 1])
}

/** The round of the rocket launcher, its middle at f and its nose forward. */
function warhead(g: Forge, f: number, y: number, k = 1) {
  g.turn([[f + 13 * k, 0], [f + 12.6 * k, 0.6 * k], [f + 9 * k, 2.4 * k], [f + 4 * k, 3.9 * k], [f + 2 * k, 4.1 * k], [f, 3.7 * k], [f - 4 * k, 1.9 * k], [f - 5 * k, 1.7 * k], [f - 14 * k, 1.7 * k], [f - 14 * k, 0]], y, red)
  g.turn([[f + 2.4 * k, 4.12 * k], [f + 2.2 * k, 4.18 * k], [f + 0.9 * k, 4.02 * k], [f + 0.7 * k, 3.9 * k]], y, linen)
  if (g.d === 3) g.turn([[f + 13.4 * k, 0], [f + 13.4 * k, 0.5 * k], [f + 12 * k, 0.9 * k]], y, bright).turn([[f - 6 * k, 1.74 * k], [f - 6.2 * k, 1.9 * k], [f - 7 * k, 1.9 * k], [f - 7.2 * k, 1.74 * k]], y, black)
}
const rocket: Draw = (g) => {
  const Y = 9.4
  grip(g, wood)
  g.turn([[-40, 3.1], [-40, 3.6], [30, 3.6], [30.6, 3.9], [34, 3.9], [34.4, 3.6], [34.4, 3.1], [28, 3.1]], Y, olive); g.turn([[28, 0], [28.1, 3.1]], Y, bore)
  // Wooden heat guard, blast cone
  g.turn([[-16, 3.6], [-15.6, 4.3], [-3, 4.3], [-2.6, 3.6]], Y, wood); if (g.d >= 2) for (const f of [-16.6, -2.8]) g.turn([[f, 3.6], [f, 4.5], [f + 0.9, 4.5], [f + 0.9, 3.6]], Y, black)
  g.turn([[-40, 3.6], [-41, 3.9], [-50, 6.4], [-50.4, 6.2], [-50.2, 5.9], [-41, 3.2]], Y, black); g.turn([[-41, 3.2], [-40.9, 0]], Y, bore)
  if (g.d >= 2) { g.box(-5, 9, 3.4, 6.4, 2.4, black).box(12, 13.6, 3.2, 6, 1.6, black); g.turn([[22, 3.62], [22.2, 3.7], [24.6, 3.7], [24.8, 3.62]], Y, linen) }
  g.plate(soften([[14.6, 6.2], [18.6, 6.2], [17.8, -2.4], [15, -2.6]], 0.7, g.d === 3 ? 3 : 1), 2.6, wood, { bevel: 0.7 })
  // Leaf sights on the left
  if (g.d >= 2) { for (const f of [4, 24]) g.box(f - 0.8, f + 0.8, Y + 2, Y + 3.8, 1.4, black, { x: -2.6 }); g.box(3.8, 4.3, Y + 3.6, Y + 8, 0.4, black, { x: -3.6, bevel: 0.05 }).box(3.8, 4.3, Y + 3.6, Y + 8, 0.4, black, { x: -1.6, bevel: 0.05 }).box(3.8, 4.3, Y + 7.8, Y + 8.2, 2.4, black, { x: -2.6, bevel: 0.05 }).rod([-2.6, Y + 3.6, 24], [-2.6, Y + 6.2, 24], 0.18, black) }
  if (g.d === 3) for (const y of [5, 6.2, 7.2]) g.box(3.9, 4.2, Y + y - 0.08, Y + y + 0.08, 0.7, black, { x: -3.1, bevel: 0 }).box(3.9, 4.2, Y + y - 0.08, Y + y + 0.08, 0.7, black, { x: -2.1, bevel: 0 })
  g.mark('sight', [-2.6, Y + 6.2, 3])
  g.part('mag', [0, Y, 36]); warhead(g, 41, Y)
  g.mark('muzzle', [0, Y, 55]); hold(g, [0, 1.6, 16.6])
}

/** A rubber duck's head: middle and size, looking forward. */
function duckHead(g: Forge, [x, y, f]: V3, r: number) {
  g.ball([x, y, f], r, r * 0.96, r, lemon)
  g.sweep([[x, y - r * 0.18, f + r * 0.8], [x, y - r * 0.28, f + r * 1.25], [x, y - r * 0.14, f + r * 1.6]], [r * 0.24, r * 0.2, r * 0.12], bill, { wide: [2, 2.3, 2.4] })
  if (g.d >= 2) for (const s of [-1, 1]) { g.ball([x + s * r * 0.62, y + r * 0.3, f + r * 0.66], r * 0.17, r * 0.21, r * 0.14, eye); if (g.d === 3) g.ball([x + s * r * 0.66, y + r * 0.38, f + r * 0.77], r * 0.06, r * 0.06, r * 0.05, linen) }
}
const duck: Draw = (g) => {
  const Y = 9.6
  grip(g, wood)
  g.plate(soften([[-6, 11.4], [-6, 4.4], [-4, 3.4], [8, 3.4], [8.6, 5], [8.6, 14.6], [2, 14.6]], 0.8, g.d === 3 ? 3 : 1), 4, black, { bevel: 0.5 })
  // Enamel barrel with a rolled lip, someone looking out
  g.turn([[22, 0], [22, 3.9], [36, 3.9], [36.4, 4.5], [37.2, 4.7], [38, 4.4], [38, 3.5], [36, 3.4], [30, 3.4]], Y, cream); g.turn([[30, 0], [30.1, 3.4]], Y, bore)
  if (g.d >= 2) g.turn([[33, 3.92], [33.2, 4.02], [34.4, 4.02], [34.6, 3.92]], Y, teal).turn([[21.2, 0], [21.2, 4.6], [22.8, 4.6], [22.8, 3.9]], Y, chrome)
  duckHead(g, [0, Y - 0.2, 34.6], 2.9)
  g.rod([0, 15, 8], [0, 15, 23], 0.8, black).box(20.6, 23, 13, 15.6, 2, black)
  // Bath tap for a sight
  if (g.d >= 2) { g.rod([0, 15.4, 21.8], [0, 17.6, 21.8], 0.4, chrome).rod([-1.6, 17.2, 21.8], [1.6, 17.2, 21.8], 0.34, chrome).ball([0, 18, 21.8], 0.5, 0.35, 0.5, red); g.box(6, 7, 14.4, 17.4, 0.6, chrome, { x: -0.9 }).box(6, 7, 14.4, 17.4, 0.6, chrome, { x: 0.9 }) }
  g.mark('sight', [0, 18, 5])
  g.plate(soften([[-5.6, 10.8], [-13, 9.4], [-29, 9.6], [-30, 9], [-30, -2.6], [-28, -3], [-14, 3.4], [-5.6, 4.6]], 1.1, g.d === 3 ? 4 : 1), 3.6, wood, { bevel: 0.9 }).box(-31.6, -29.8, -2.8, 9.4, 3.8, rubber, { bevel: 0.5 })
  g.plate(soften([[25, 5.8], [29.4, 5.8], [28.6, -1.6], [25.8, -1.8]], 0.7, g.d === 3 ? 3 : 1), 2.6, wood, { bevel: 0.7 })
  // Six ducks in the drum
  g.part('mag', [0, Y, 14.6]); g.turn([[8.8, 0], [8.8, 5.8], [9.4, 6.3], [20.4, 6.3], [21, 5.8], [21, 0]], Y, steel, { n: g.d === 3 ? 30 : undefined })
  if (g.d >= 2) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52, x = Math.cos(a) * 3.8, y = Y + Math.sin(a) * 3.8; g.turn([[21.02, 0], [21.04, 1.7]], y, bore, { x }); if (g.d === 3) { g.ball([x, y, 20.4], 1.35, 1.3, 1.35, lemon).ball([x, y - 0.3, 21.9], 0.7, 0.25, 0.7, bill) } }
  g.mark('muzzle', [0, Y, 38.6]); hold(g, [0, 2, 27.2])
}

const blower: Draw = (g) => {
  const Y = 11
  grip(g, poly)
  // Bulging orange housing, cream belly tank, a fan you should not touch
  g.turn([[-12, 5.4], [-11.4, 6.2], [-6, 7.2], [2, 7.2], [8, 5.6], [11, 4.2], [11, 0]], Y, orange, { n: g.d === 3 ? 28 : undefined })
  g.turn([[-12, 5.5], [-12.6, 5.5], [-12.6, 5], [-11.6, 5], [-10, 4.8]], Y, black); g.turn([[-9, 0], [-9.1, 4.9]], Y, bore)
  if (g.d === 3) for (let i = 0; i < 4; i++) g.rod([Math.cos(i * 0.785) * 5.2, Y + Math.sin(i * 0.785) * 5.2, -12.3], [-Math.cos(i * 0.785) * 5.2, Y - Math.sin(i * 0.785) * 5.2, -12.3], 0.18, black)
  cuts(g, 7.1, bore, [0, 1, 2, 3].map((i) => [-5 + i * 1.8, -4 + i * 1.8, 9.6, 12.8]))
  g.plate(soften([[8.4, 6.6], [15, 7.4], [15, 2.6], [9, 2]], 0.9, g.d === 3 ? 3 : 1), 5.4, cream, { bevel: 1 }); if (g.d >= 2) g.rod([0, 6, 15], [0, 6, 16.4], 1, red)
  // Handle over the top, pull cord on the right
  if (g.d >= 2) { g.sweep([[0, 17.4, -8], [0, 21, -5], [0, 21.2, 5], [0, 15.6, 9]], [0.95, 0.95], poly, { steps: 5 }); g.rod([6, Y, -2], [7.8, Y, -2], 2.6, black).rod([7.8, Y + 0.4, -2], [8.8, Y + 0.6, -2], 0.3, linen).rod([8.8, Y + 0.6, -3.4], [8.8, Y + 0.6, -0.6], 0.55, red) }
  // Ribbed tube to a flattened mouth
  g.turn([[10.6, 3.6], [24, 3.3], [24.2, 3.7], [26, 3.7], [26.2, 3.1], [38, 3]], Y, poly)
  if (g.d === 3) for (let i = 0; i < 6; i++) g.turn([[12 + i * 1.8, 3.55], [12.3 + i * 1.8, 3.95], [12.9 + i * 1.8, 3.95], [13.2 + i * 1.8, 3.5]], Y, poly)
  g.sweep([[0, Y, 37], [0, Y, 42], [0, Y, 47]], [3.05, 2.6, 2.3], black, { wide: [1, 1.5, 2], blunt: true, steps: 5 }); if (g.d >= 2) g.sweep([[0, Y, 46.9], [0, Y, 47.06]], [1.9, 1.9], bore, { wide: [2.1, 2.1], blunt: true, steps: 1 }); g.sweep([[0, Y, 45.4], [0, Y, 46.6]], [2.5, 2.45], orange, { wide: [1.95, 2], blunt: true, steps: 1 })
  if (g.d >= 2) { g.part('bolt', [0, Y, -10]); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.sweep([[Math.cos(a) * 0.8, Y + Math.sin(a) * 0.8, -10], [Math.cos(a + 0.35) * 4.4, Y + Math.sin(a + 0.35) * 4.4, -9.6]], [0.3, 0.3], steel, { wide: [3, 4.5], steps: 1, blunt: true }) } g.ball([0, Y, -10.2], 1, 1, 0.8, red) }
  g.mark('sight', [0, 23, -8]); g.mark('muzzle', [0, Y, 48]); hold(g, [0, 7.4, 31])
}

/** A rubber duck foot on a stick, with talons somebody has been sharpening. */
const claws: Draw = (g) => {
  g.sweep([[0, -10, -2.8], [0, -4, -1.6], [0, 4, 0], [0, 12, 2.4]], [1.25, 1.1, 1.05, 1.25], wood)
  if (g.d >= 2) { for (const y of [-6.6, 5.6]) g.sweep([[0, y - 0.7, y < 0 ? -2.3 : 0.4], [0, y + 0.7, y < 0 ? -1.9 : 0.8]], [1.4, 1.4], linen, { steps: 1 }) }
  g.ball([0, 13.4, 3], 2.5, 2.2, 2.4, orange)
  // Web, three toes, three claws
  g.sweep([[0, 13.6, 3], [0, 14.6, 8], [0, 14, 13.6]], [1, 0.7, 0.45], orange, { wide: [2, 6, 13], blunt: true, steps: 5 })
  for (const x of [-1, 0, 1]) {
    g.sweep([[x * 1, 13.8, 3.6], [x * 3.6, 15.4, 9], [x * 6, 14.6, 15.4 - Math.abs(x)]], [1.3, 1.15, 1], orange, { steps: 5 })
    g.sweep([[x * 6, 14.9, 15 - Math.abs(x)], [x * 6.7, 14.7, 18.4 - Math.abs(x)], [x * 7, 12, 21 - Math.abs(x)]], [0.95, 0.7, 0.16], cream, { steps: 6 })
  }
  g.mark('muzzle', [0, 14, 22]); g.mark('sight', [0, 26, -10]); hold(g, [-16, -10, 6])
}

/** What each class swings when it comes to blows: held upright, the business end on top. */
const ends = (g: Forge) => { g.mark('muzzle', [0, 27, 6]); g.mark('sight', [0, 26, -10]); hold(g, [-16, -10, 6]) }
const pan: Draw = (g) => {
  g.sweep([[0, -11, -1.6], [0, -3, -0.6], [0, 5, 0]], [1.5, 1.3, 1.25], wood).sweep([[0, 4, 0], [0, 10, 0.4], [0, 16, 0.6]], [0.9, 0.8, 0.8], black, { wide: [1.6, 1.6, 2.4] })
  g.turn([[2.2, 0], [2.2, 9.6], [1.8, 10.2], [-1.8, 12.2], [-1.9, 11.4], [1.2, 9.4], [1.2, 0]], 27, black)
  // Breakfast is still in it.
  g.ball([0.8, 26.4, 1], 6, 5, 0.6, cream).ball([-3.4, 29.2, 1], 3.4, 3, 0.5, cream).ball([1, 26.8, 0.4], 2.5, 2.4, 1.3, lemon)
  ends(g)
}
const flipper: Draw = (g) => {
  g.sweep([[0, -10, -1.8], [0, -2, -0.4], [0, 7, 0.4], [0, 13, 0.8]], [1.7, 1.9, 2.4, 1.3], rubber, { wide: [2.6, 3.6, 6.4, 8.4] })
  g.sweep([[0, 11, 0.8], [0, 22, 1.8], [0, 34, 4.6], [0, 40, 7]], [1, 0.75, 0.55, 0.4], orange, { wide: [8.4, 12, 16, 15], blunt: true, steps: 6 })
  for (const x of [-1, 1]) g.sweep([[x * 3.9, 10, 0.8], [x * 5.6, 22, 1.8], [x * 7.6, 38, 6.1]], [1.3, 1.1, 0.7], teal, { steps: 6 })
  ends(g)
}
const trowel: Draw = (g) => {
  g.sweep([[0, -11, -1.8], [0, -4, -0.6], [0, 6, 0]], [1.7, 1.5, 1.35], wood).sweep([[0, 5, 0], [0, 7.4, 0]], [1.6, 1.4], red, { steps: 1 })
  g.sweep([[0, 7, 0], [0, 12, -1.4], [0, 16, 0.4]], [0.8, 0.75, 0.8], steel)
  g.sweep([[0, 15, 0.4], [0, 19, 1], [0, 27, 1.6], [0, 35, 2.2], [0, 39, 2.4]], [0.7, 0.6, 0.5, 0.4, 0.2], chrome, { wide: [4, 11, 12, 7, 0.8], steps: 8 })
  ends(g)
}
const pin: Draw = (g) => {
  g.sweep([[0, -11, 0], [0, -8, 0], [0, -1, 0], [0, 6, 0]], [1.9, 2.2, 1.7, 1.3], red).sweep([[0, 38, 0], [0, 43, 0], [0, 48, 0], [0, 50, 0]], [1.3, 1.7, 2.2, 1.6], red)
  g.sweep([[0, 5, 0], [0, 6, 0], [0, 22, 0], [0, 38, 0], [0, 39, 0]], [4.3, 5.2, 5.4, 5.2, 4.3], wood)
  ends(g)
}
const plunger: Draw = (g) => {
  g.sweep([[0, -12, 0], [0, 6, 0], [0, 25, 0]], [1.25, 1.25, 1.25], wood)
  g.sweep([[0, 23, 0], [0, 25.4, 0], [0, 28, 0], [0, 32, 0], [0, 35, 0], [0, 36.2, 0]], [2, 3.4, 7, 8.4, 8.6, 9.3], red)
  ends(g)
}
const crutch: Draw = (g) => {
  for (const x of [-1, 1]) g.sweep([[x * 1.1, -9, 0], [x * 2.6, 0, 0], [x * 4.6, 16, 0], [x * 5.2, 34, 0]], [0.85, 0.85, 0.85, 0.85], chrome)
  g.rod([0, -15, 0], [0, -6, 0], 1.15, steel).sweep([[0, -17.5, 0], [0, -14, 0]], [2.1, 1.7], rubber, { steps: 1 })
  g.sweep([[-3, 1, 0], [3, 1, 0]], [1.4, 1.4], rubber, { steps: 1 }).rod([-4.6, 17, 0], [4.6, 17, 0], 0.8, steel)
  g.sweep([[-8.6, 36.6, 0], [-4, 35, 0], [4, 35, 0], [8.6, 36.6, 0]], [2, 2.5, 2.5, 2], coral)
  ends(g)
}

const rocketShell: Draw = (g) => {
  warhead(g, 2, 0, 1.15)
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; g.sweep([[Math.cos(a) * 1.6, Math.sin(a) * 1.6, -9], [Math.cos(a) * 5.4, Math.sin(a) * 5.4, -15]], [0.25, 0.2], linen, { wide: [7, 10], up: [-Math.sin(a), Math.cos(a), 0], steps: 1, blunt: true }) }
  g.turn([[-14.4, 0], [-14.2, 1.5]], 0, skin('glow', p.ember, 1))
  g.mark('muzzle', [0, 0, 17])
}
/** One proud rubber duck, fuse lit. */
const duckShell: Draw = (g) => {
  g.ball([0, -1, -2], 7.6, 6.2, 10, lemon).sweep([[0, 1, -8], [0, 4.4, -13.6]], [3.4, 0.9], lemon)
  for (const x of [-1, 1]) g.sweep([[x * 6.6, 0.4, 2], [x * 7.6, 0.2, -4], [x * 6.6, 2.6, -9.6]], [2.4, 2.8, 0.8], lemon, { wide: [0.5, 0.5, 0.5] })
  duckHead(g, [0, 8.2, 4.4], 5.2)
  g.rod([0, 13, 3.6], [0, 14.4, 3.2], 0.8, black).ball([0, 15.4, 2.8], 1.1, 1.3, 1.1, skin('glow', p.ember, 1))
  g.mark('muzzle', [0, 0, 13])
}

export const GUNS: Record<string, Draw> = { rifle, shotgun, sniper, smg, lmg, burst, pistol, rocket, duck, blower, claws, bonk_trooper: pan, bonk_scout: flipper, bonk_sniper: trowel, bonk_heavy: pin, bonk_engineer: plunger, bonk_medic: crutch, rocket_shell: rocketShell, duck_shell: duckShell }
export const SHELLS = ['rocket_shell', 'duck_shell']

/** Draws one gun. In the world, pieces and points that only first person needs are folded in or left out. */
export function forge(name: string, d: Detail): Forge {
  const g = new Forge(name, d)
  GUNS[name]!(g)
  if (d === 3) return g.slim(0.00018)
  const root = g.pieces.get(name)!
  for (const [k, piece] of g.pieces) {
    if (k === name || k === 'muzzle' || k === 'hold') continue
    // Coordinates are kept relative to the piece, so shift them back.
    for (const [key, f] of piece.faces) {
      const to = root.faces.get(key) ?? { skin: f.skin, pos: [], nor: [], col: [] }
      root.faces.set(key, to)
      for (let i = 0; i < f.pos.length; i += 3) to.pos.push(f.pos[i]! + piece.at[0] * SCALE, f.pos[i + 1]! + piece.at[1] * SCALE, f.pos[i + 2]! - piece.at[2] * SCALE)
      for (const n of f.nor) to.nor.push(n)
      for (const c of f.col) to.col.push(c)
    }
    g.pieces.delete(k)
  }
  return g.slim([0.012, 0.006, 0.0016][d]!)
}
