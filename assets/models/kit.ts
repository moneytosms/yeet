// The rally buggy and the health kit: smooth, bevelled and drawn in metres.
import { Forge, SCALE, skin, type Detail, type P2, type Skin, type V3 } from '../forge.ts'
import * as p from '../palette.ts'

const paint = skin('paint', p.bodyPaint, 0.45, 0, 1.12), coral = skin('paint', p.coralPaint, 0.4, 0, 1.25), green = skin('paint', p.greenPaint, 0.5), canvas = skin('paint', p.canvas, 0.9)
const iron = skin('steel', p.iron, 0.5, 0.6), steel = skin('steel', p.steel, 0.4, 0.7, 1.25), pale = skin('steel', p.steelPale, 0.35, 0.8, 1.15), rubber = skin('rubber', p.rubber, 0.9, 0, 1.3), leather = skin('leather', p.leather, 0.7, 0, 1.25)
const rim = skin('paint', p.rim, 0.4), lamp = skin('glow', '#f4cf96', 1), brake = skin('glow', '#e2583c', 1), duck = skin('paint', p.lemon, 0.4), bill = skin('paint', p.bill, 0.45), rust = skin('steel', p.rust, 0.7), black = skin('bore', '#1b1614', 0.4)
const box = skin('paint', p.medGreen, 0.45), linen = skin('paint', p.linen, 0.6)

/** The forge draws in its own small unit; these take metres. */
const u = (m: number) => m / SCALE, U = (v: V3): V3 => [u(v[0]), u(v[1]), u(v[2])], P = (q: P2[]): P2[] => q.map(([f, y]) => [u(f), u(y)])
const ring = (f: number, y: number, r: number, n: number, from = 0, to = 1): P2[] => Array.from({ length: to - from < 1 ? n + 1 : n }, (_, i): P2 => { const a = (from + ((to - from) * i) / n) * Math.PI * 2; return [f + Math.cos(a) * r, y + Math.sin(a) * r] })

const AXLE = { x: 0.8125, y: 0.4375, front: 1.156, back: -1.094 }

function wheel(g: Forge, name: string, x: number, f: number) {
  const { y } = AXLE, s = Math.sign(x), n = [6, 12, 20][g.d] ?? 20, face = x + s * 0.165
  g.part(name, U([x, y, f]))
  g.plate(P(ring(f, y, AXLE.y, n)), u(0.35), rubber, { x: u(x), bevel: u(0.07) })
  g.plate(P(ring(f, y, 0.265, Math.max(5, Math.min(n - 1, 13)))), u(0.05), rim, { x: u(face), bevel: u(0.015) })
  if (!g.d) return
  g.plate(P(ring(f, y, 0.085, 8)), u(0.05), coral, { x: u(face + s * 0.03), bevel: u(0.012) })
  if (g.d < 2) return
  // Slots between five spokes, and knobbly tread.
  for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3, c = Math.cos(a), h = Math.sin(a), at = (r: number, w: number): P2 => [f + c * r - h * w, y + h * r + c * w]; g.plate(P([at(0.12, -0.025), at(0.215, -0.05), at(0.215, 0.05), at(0.12, 0.025)]), u(0.02), black, { x: u(face + s * 0.022), bevel: 0 }) }
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, c = Math.cos(a), h = Math.sin(a), at = (r: number, w: number): P2 => [f + c * r - h * w, y + h * r + c * w]; g.plate(P([at(0.41, -0.04), at(0.445, -0.03), at(0.445, 0.03), at(0.41, 0.04)]), u(0.15), rubber, { x: u(x + (i % 2 ? 0.075 : -0.075)), bevel: 0 }) }
}

function wheels(g: Forge) {
  wheel(g, 'wheel_fl', -AXLE.x, AXLE.front); wheel(g, 'wheel_fr', AXLE.x, AXLE.front); wheel(g, 'wheel_rl', -AXLE.x, AXLE.back); wheel(g, 'wheel_rr', AXLE.x, AXLE.back)
  g.mark('seat_0', U([-0.344, 0.5625, -0.094])).mark('seat_1', U([0.344, 0.5625, -0.094]))
}

/** Rally buggy, 2 m wide and 3.8 m long. */
function buggy(g: Forge) {
  const near = g.d >= 2, bar = (a: V3, b: V3, r: number, s: Skin) => g.sweep([U(a), U(b)], [u(r), u(r)], s, { steps: 1, blunt: true, n: [3, 4, 8][g.d] ?? 8 })
  const plate = (q: P2[], w: number, s: Skin, x = 0, b = 0.03) => g.plate(P(q), u(w), s, { x: u(x), bevel: u(b) })
  g.part('chassis')
  // Tub, then a nose that slopes down to the lamps with a racing stripe over it.
  plate([[1.6, 0.36], [1.7, 0.5], [0.66, 0.5], [-1.5, 0.5], [-1.5, 0.32], [1.4, 0.3]], 0.98, iron)
  plate([[1.74, 0.5], [1.76, 0.66], [1.62, 0.8], [1.0, 0.96], [0.62, 1.0], [0.58, 0.5]], 0.86, paint, 0, 0.07)
  plate([[1.77, 0.56], [1.775, 0.68], [1.63, 0.82], [1.0, 0.982], [0.62, 1.02], [0.62, 0.9], [1.6, 0.6]], 0.3, coral, 0, 0.015)
  for (const x of [-0.61, 0.61]) plate([[0.7, 0.42], [0.62, 0.8], [0.1, 0.72], [-0.62, 0.74], [-0.72, 0.42]], 0.13, paint, x, 0.05)
  // Mudguards that follow the wheels.
  for (const x of [-AXLE.x, AXLE.x]) for (const f of [AXLE.front, AXLE.back]) {
    const n = [2, 4, 8][g.d] ?? 8, out = ring(f, AXLE.y, 0.57, n, 0.06, 0.44)
    plate([...out, ...ring(f, AXLE.y, 0.5, n, 0.06, 0.44).reverse()], 0.36, f > 0 ? paint : coral, x, 0.025)
  }
  if (g.d) for (const x of [-0.27, 0.27]) { if (near) g.ball(U([x, 0.7, 1.73]), u(0.115), u(0.115), u(0.07), iron); g.ball(U([x, 0.7, 1.77]), u(0.085), u(0.085), u(0.055), lamp) }
  // Bumper, cage and the lamps on it.
  g.sweep([U([-0.68, 0.42, 1.62]), U([-0.5, 0.42, 1.84]), U([0.5, 0.42, 1.84]), U([0.68, 0.42, 1.62])], [u(0.045), u(0.045)], steel, { steps: near ? 2 : 1, n: near ? 8 : 4, blunt: !near })
  // Far off the hoops are three straight bars.
  const hoop = (f: number, top: number, s = steel) => !g.d ? (bar([-0.6, 0.6, f], [-0.55, top, f], 0.045, s), bar([0.6, 0.6, f], [0.55, top, f], 0.045, s), bar([-0.55, top, f], [0.55, top, f], 0.045, s)) : g.sweep([U([-0.62, 0.6, f]), U([-0.6, top - 0.14, f - 0.02]), U([-0.48, top, f - 0.03]), U([0.48, top, f - 0.03]), U([0.6, top - 0.14, f - 0.02]), U([0.62, 0.6, f])], [u(0.042), u(0.042)], s, { steps: near ? 2 : 1, n: near ? 8 : 4, up: [0, 0, 1] })
  hoop(-0.5, 1.5); hoop(0.55, 1.34)
  for (const x of [-0.5, 0.5]) { bar([x, 1.32, 0.52], [x, 1.49, -0.52], 0.038, steel); if (g.d) bar([x, 1.46, -0.55], [x, 0.72, -1.45], 0.038, steel) }
  for (const x of near ? [-0.33, -0.11, 0.11, 0.33] : g.d ? [-0.22, 0.22] : []) { if (near) g.ball(U([x, 1.6, -0.5]), u(0.085), u(0.085), u(0.06), iron); g.ball(U([x, 1.6, -0.465]), u(0.066), u(0.066), u(0.045), lamp) }
  // Seats with belts, dash and wheel.
  for (const x of [-0.344, 0.344]) {
    plate([[0.36, 0.52], [0.36, 0.64], [-0.1, 0.6], [-0.27, 1.12], [-0.4, 1.14], [-0.36, 0.52]], 0.42, leather, x, 0.05)
    if (near) for (const s of [-0.1, 0.1]) plate([[-0.075, 0.63], [-0.235, 1.12], [-0.25, 1.12], [-0.1, 0.62]], 0.045, coral, x + s, 0)
    if (g.d) plate([[-0.27, 1.12], [-0.28, 1.28], [-0.37, 1.28], [-0.4, 1.14]], 0.26, leather, x, 0.035)
  }
  plate([[0.66, 0.8], [0.62, 1.06], [0.5, 1.02], [0.52, 0.8]], 1.16, iron, 0, 0.03)
  if (g.d) {
    bar([-0.344, 0.95, 0.52], [-0.344, 1.0, 0.4], 0.02, steel)
    g.sweep(Array.from({ length: near ? 13 : 7 }, (_, i, a = (i / (near ? 12 : 6)) * Math.PI * 2): V3 => U([-0.344 + Math.cos(a) * 0.16, 1.0 + Math.sin(a) * 0.15, 0.4 + Math.sin(a) * 0.05])), [u(0.02), u(0.02)], rubber, { steps: 1, blunt: true, n: near ? 6 : 4, up: [0, 0, 1] })
  }
  // Engine out in the open, with stacks, and a spare on the back.
  plate([[-0.62, 0.5], [-0.64, 0.86], [-0.76, 0.96], [-1.2, 0.96], [-1.32, 0.86], [-1.34, 0.5]], 0.6, iron, 0, 0.05)
  if (g.d) plate([[-0.76, 0.94], [-0.82, 1.06], [-1.12, 1.06], [-1.18, 0.94]], 0.34, coral, 0, 0.03)
  if (g.d) for (const x of [-0.38, 0.38]) {
    if (near) for (const f of [-0.75, -0.93, -1.11]) g.sweep([U([x * 0.75, 0.84, f]), U([x * 1.05, 0.82, f - 0.03]), U([x * 1.08, 0.66, f - 0.1])], [u(0.035), u(0.035)], pale, { steps: 2, n: 6 })
    g.sweep([U([x * 1.08, 0.64, -0.8]), U([x * 1.08, 0.64, -1.55]), U([x * 1.08, 0.9, -1.78])], [u(0.055), u(0.055), u(0.07)], rust, { steps: near ? 3 : 1, n: near ? 8 : 4, blunt: true })
  }
  if (!g.d) plate([[-1.5, 0.5], [-1.5, 1.14], [-1.76, 1.14], [-1.76, 0.5]], 0.6, rubber)
  else g.turn(P([[-1.5, 0], [-1.5, 0.24], [-1.54, 0.33], [-1.72, 0.33], [-1.77, 0.26], [-1.77, 0.18], [-1.74, 0.17], [-1.74, 0]]), u(0.82), rubber, { n: 16 })
  if (g.d) g.turn(P([[-1.72, 0], [-1.72, 0.17], [-1.76, 0.15], [-1.78, 0.05], [-1.78, 0]]), u(0.82), rim, { n: 12 })
  if (g.d) for (const x of [-0.7, 0.7]) g.ball(U([x, 0.86, -1.63]), u(0.05), u(0.04), u(0.03), brake)
  if (!g.d) return wheels(g)
  // Jerry can on one side, rolled canvas on the other.
  plate([[0.05, 0.5], [0.05, 0.86], [-0.02, 0.92], [-0.24, 0.92], [-0.28, 0.86], [-0.28, 0.5]], 0.14, green, 0.75, 0.03)
  g.sweep([U([-0.76, 0.62, 0.36]), U([-0.76, 0.62, -0.4])], [u(0.1), u(0.1)], canvas, { steps: 1, blunt: true, n: near ? 10 : 5 })
  if (near) for (const f of [0.18, -0.22]) g.sweep([U([-0.76, 0.62, f + 0.03]), U([-0.76, 0.62, f - 0.03])], [u(0.108), u(0.108)], leather, { steps: 1, blunt: true, n: 10 })
  // The mascot.
  if (g.d) g.ball(U([0, 1.06, 1.06]), u(0.1), u(0.075), u(0.13), duck).ball(U([0, 1.18, 1.13]), u(0.07), u(0.07), u(0.07), duck)
  if (near) g.sweep([U([0, 1.17, 1.19]), U([0, 1.165, 1.26])], [u(0.02), u(0.01)], bill, { steps: 1, wide: [2, 3] }).ball(U([0.05, 1.2, 1.175]), u(0.014), u(0.016), u(0.014), black).ball(U([-0.05, 1.2, 1.175]), u(0.014), u(0.016), u(0.014), black)
  wheels(g)
}

/** A field case with a cross on both sides. */
function health(g: Forge) {
  const b = (f0: number, f1: number, y0: number, y1: number, w: number, s: Skin, x = 0, bevel = 0.012) => g.box(u(f0), u(f1), u(y0), u(y1), u(w), s, { x: u(x), bevel: u(bevel) })
  b(-0.18, 0.18, 0, 0.42, 0.62, box, 0, 0.045)
  b(-0.196, 0.196, 0.08, 0.34, 0.09, linen); b(-0.196, 0.196, 0.165, 0.255, 0.27, linen)
  if (g.d < 1) return
  b(-0.03, 0.03, 0.47, 0.51, 0.26, leather, 0, 0.015)
  if (g.d < 2) return
  for (const x of [-0.11, 0.11]) b(-0.025, 0.025, 0.41, 0.49, 0.035, iron, x)
  b(-0.184, 0.184, 0.3, 0.312, 0.63, iron, 0, 0)
  for (const x of [-0.22, 0.22]) b(-0.2, 0.2, 0.27, 0.34, 0.05, pale, x)
}

const DRAW: Record<string, (g: Forge) => void> = { buggy, health }
export const KIT = Object.keys(DRAW)
export function forgeKit(name: string, d: Detail): Forge { const g = new Forge(name, d); DRAW[name]!(g); return g.slim((name === 'buggy' ? 1.6 : 1) * [0.03, 0.012, 0.004, 0.002][d]!) }
