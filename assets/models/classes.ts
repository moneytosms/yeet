// The six classes: smooth, chunky figures on the joints of the old soldier, plus knees.
// Drawn with the forge in its units (161 to 1.8 m): x right, y up, f forward. Each wears one joke with a straight face.
import { Forge, SCALE, skin, soften, type Detail, type P2, type Skin, type V3 } from '../forge.ts'
import type { RGB } from '../voxel.ts'
import * as p from '../palette.ts'

const U = 1.8 / 32 / SCALE
const HIP = 13 * U, LEG = 2.6 * U, SHOULDER = 22 * U, ARM = 7.5 * U, NECK = 23 * U, HAND = SHOULDER - 10.5 * U, KNEE = 36
type Side = 1 | -1
interface Figure { head(g: Forge): void; body(g: Forge): void; arm(g: Forge, s: Side): void; thigh(g: Forge, s: Side): void; shin(g: Forge, s: Side): void }

const S = (c: string | Parameters<typeof skin>[1], edge = 1.2, dim = 1) => skin('plain', c, 0.85, 0, edge, dim)
const team = skin('team', '#ece6db', 0.9, 0, 1.08), teamDark = skin('team', '#b9b2a6', 0.9, 0, 1.15)
const rubber = S('#33302c', 1.5), linen = S('#f0e8d6', 1.04), steel = S('#8f9490', 1.35), chrome = S('#c9ccc5', 1.2), iron = S('#4a4e4b', 1.5), dark = S('#26201c', 1.2), white = S('#fbf5ea', 1.02)
const red = S('#cf4a35', 1.2), orange = S('#e0713c', 1.2), leather = S('#7b5238', 1.3), strap = S('#453a2e', 1.35), lemon = S('#f4d35e', 1.12)
const glove = S(p.glove, 1.2, 1.25), hair = S('#3f2c23', 1.25), leafA = S('#55793f', 1.2), leafB = S('#75964b', 1.15), leafC = S('#40613a', 1.2)

const rect = (f0: number, f1: number, y0: number, y1: number): P2[] => [[f0, y0], [f1, y0], [f1, y1], [f0, y1]]
/** A pillow-edged block: rounded in the side view, bevelled across. */
const pad = (g: Forge, f0: number, f1: number, y0: number, y1: number, w: number, s: Skin, o: { x?: number; bevel?: number; round?: number } = {}) => {
  const b = o.bevel ?? 1.6
  g.plate(g.d >= 2 && (o.round ?? b) > 1.3 ? soften(rect(f0, f1, y0, y1), o.round ?? b, b > 2.9 ? 2 : 1) : rect(f0, f1, y0, y1), w, s, { ...o, bevel: b })
}
/** A tube with only as many bends as this distance can show. */
const tube = (g: Forge, points: V3[], radii: number[], s: Skin, o: { wide?: number[]; n?: number; blunt?: boolean; up?: V3 } = {}) => {
  if (g.d === 0 && points.length > 2) { const m = radii[radii.length >> 1]!; points = [points[0]!, points[points.length - 1]!]; radii = [m, m]; o = { ...o, wide: o.wide && [o.wide[o.wide.length >> 1]!] } }
  const fat = Math.max(...radii)
  g.sweep(points, radii, s, { ...o, steps: g.d === 2 && points.length < 4 && points.length > 2 && fat > 4 ? 2 : 1, n: g.d === 2 ? Math.min(o.n ?? 99, fat > 11 ? 12 : fat > 7 ? 10 : fat > 4 ? 8 : fat > 1.7 ? 6 : 4) : g.d === 1 ? (fat > 8 ? 6 : 4) : 4, blunt: o.blunt || g.d < 2 })
}
/** Standing ring or cone about the upright axis: heights and radii. */
const spun = (g: Forge, at: V3, profile: P2[], s: Skin, n = 14) => {
  const k = g.d === 2 ? Math.min(n, 16) : g.d === 1 ? 6 : 4
  // The forge turns things along the barrel, so an upright one is built as a blunt tube.
  for (let i = 0; i < profile.length - 1; i++) {
    const [y0, r0] = profile[i]!, [y1, r1] = profile[i + 1]!
    g.sweep([[at[0], at[1] + y0, at[2]], [at[0], at[1] + y1, at[2]]], [Math.max(0.05, r0), Math.max(0.05, r1)], s, { steps: 1, blunt: true, n: k })
  }
}
/** A four-cornered sheet of the medic's cone, seen from outside (1), inside (-1) or above (0). */
function panel(g: Forge, c: V3[], s: Skin, way: number) {
  const faces = g.pieces.get('head')!.faces, key = s.name + s.rgb.join()
  if (!faces.has(key)) faces.set(key, { skin: s, pos: [], nor: [], col: [] })
  const to = faces.get(key)!, P = c.map((v) => [v[0] * SCALE, (v[1] - NECK) * SCALE, -v[2] * SCALE])
  const N = c.map((v) => { const r = Math.hypot(v[0], v[2]), l = Math.hypot(r, r * 0.6); return way ? [(v[0] / l) * way, (-0.6 * r * way) / l, (-v[2] / l) * way] : [0, 1, 0] })
  const e = [0, 1, 2].map((k) => P[1]![k]! - P[0]![k]!), h = [0, 1, 2].map((k) => P[2]![k]! - P[0]![k]!)
  const out = (e[1]! * h[2]! - e[2]! * h[1]!) * N[0]![0]! + (e[2]! * h[0]! - e[0]! * h[2]!) * N[0]![1]! + (e[0]! * h[1]! - e[1]! * h[0]!) * N[0]![2]! > 0
  for (const i of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { to.pos.push(...P[i]!); to.nor.push(...N[i]!); to.col.push(...s.rgb) }
}
const at = (s: Side, x: number, y: number, f: number): V3 => [s * x, y, f]

// ---------- shared anatomy ----------

interface Look { skin: Skin; brow: Skin; wide?: number; mouth?: 'smile' | 'flat' | 'none'; nose?: number }
const HY = NECK + 20
/** An egg of a head: big eyes with glints, a button nose, ears, brows and a mouth. */
function face(g: Forge, o: Look) {
  const w = o.wide ?? 1
  if (g.d === 0) { g.box(-15, 16, NECK, HY + 14, 33 * w, o.skin); return }
  tube(g, [[0, NECK - 4, -1], [0, NECK + 6, -1]], [9, 9], o.skin, { blunt: true })
  g.sweep([[0, NECK + 7, 0], [0, HY - 4, 1], [0, HY + 7, 0], [0, HY + 13, -1]], [12.5, 18, 17.5, 13], o.skin, { n: g.d === 2 ? 14 : 6, steps: 2, wide: [1.05 * w, 1.08 * w, 1.06 * w, 1.02 * w] })
  for (const s of [-1, 1] as const) {
    g.ball(at(s, 8 * w, HY, 15.6), 5, 6, 3.6, white)
    g.ball(at(s, 7.3 * w, HY - 0.3, 18), 2.7, 3.7, 1.9, dark)
    if (g.d === 2) {
      g.ball(at(s, 6.4 * w, HY + 1.4, 19.7), 0.8, 0.9, 0.5, white)
      g.ball(at(s, 19 * w, HY - 1, -1), 2.6, 5, 3.8, o.skin)
      tube(g, [at(s, 4 * w, HY + 7.4, 17.6), at(s, 8.4 * w, HY + 9, 17), at(s, 12.4 * w, HY + 7.2, 14.4)], [1.3, 1.6, 1.1], o.brow)
    }
  }
  const n = o.nose ?? 1
  g.ball([0, HY - 5.4, 18.6], 3.3 * n, 3 * n, 3.4 * n, o.skin)
  if (g.d === 2 && o.mouth !== 'none') tube(g, o.mouth === 'flat' ? [[-3.6, HY - 11.4, 16.6], [3.6, HY - 11, 16.6]] : [[-4.4, HY - 10.4, 16.4], [0, HY - 12, 16.9], [4.8, HY - 9.4, 16]], [0.8, 0.9, 0.8], S('#7a3b30'))
}
/** Chest and belly in one soft shape, a little narrower at the belt. */
function torso(g: Forge, cloth: Skin, o: { w?: number; r?: number; belt?: Skin; low?: Skin } = {}) {
  const w = o.w ?? 1, r = o.r ?? 1
  g.sweep([[0, HIP - 1, 0], [0, HIP + 10, 0.5], [0, HIP + 26, 1], [0, HIP + 38, 0], [0, HIP + 48, -1]], [14 * r, 14.6 * r, 16 * r, 15 * r, 9 * r], cloth, { n: g.d === 2 ? 14 : g.d === 1 ? 6 : 4, steps: 2, wide: [1.56 * w, 1.5 * w, 1.56 * w, 1.62 * w, 1.4 * w], blunt: g.d < 2 })
  g.sweep([[0, HIP - 5, 0], [0, HIP + 5, 0.3]], [14 * r, 14.8 * r], o.low ?? cloth, { n: g.d === 2 ? 14 : g.d === 1 ? 6 : 4, steps: 1, wide: [1.5 * w, 1.56 * w], blunt: true })
  if (o.belt && g.d) {
    g.sweep([[0, HIP + 4, 0.4], [0, HIP + 9.4, 0.6]], [15.6 * r, 15.6 * r], o.belt, { n: g.d === 2 ? 14 : 6, steps: 1, wide: [1.52 * w], blunt: true })
    pad(g, 14.6 * r, 17.4 * r, HIP + 3.4, HIP + 10, 8, chrome, { bevel: 0.7 })
  }
}
interface Sleeve { cloth: Skin; cuff?: Skin; bare: Skin; hand: Skin; to?: number; fat?: number }
/** Shoulder, an elbow with a natural bend, and a fist that closes round whatever the hand node holds. */
function limb(g: Forge, s: Side, o: Sleeve) {
  const k = o.fat ?? 1, x = ARM, split = o.to ?? 0.62
  const line: V3[] = [at(s, x - 2, SHOULDER + 3, -1), at(s, x + 2.4, SHOULDER - 13, -2.4), at(s, x + 3.6, SHOULDER - 25, -3.4), at(s, x + 1.6, SHOULDER - 38, -0.4), at(s, x, HAND + 6, 1.6)]
  const down = (t: number): V3 => { const u = t * 4, i = Math.min(3, Math.floor(u)), a = line[i]!, b = line[i + 1]!; return [0, 1, 2].map((q) => a[q]! + (b[q]! - a[q]!) * (u - i)) as V3 }
  if (g.d === 0) { tube(g, [line[0]!, down(split)], [10 * k, 9 * k], o.cloth); tube(g, [down(split), [s * x, HAND - 6, 2]], [6.5 * k, 7.5 * k], o.hand); return }
  tube(g, line.slice(1), [7 * k, 6.8 * k, 6.2 * k, 5.2 * k], o.bare, { n: g.d === 2 ? 12 : 6 })
  const cut = [0, 0.33, 0.66, 1].map((t) => down(t * split))
  tube(g, cut, [10.2 * k, 9.8 * k, 9 * k, 8.8 * k], o.cloth, { n: g.d === 2 ? 14 : 6 })
  if (o.cuff) tube(g, [down(split - 0.05), down(split + 0.03)], [9.8 * k, 9.7 * k], o.cuff, { n: g.d === 2 ? 14 : 6, blunt: true })
  // Fist: palm, four fingers round the front, thumb across
  const h = (dx: number, dy: number, f: number): V3 => [s * (x + dx), HAND + dy, 2.5 + f]
  if (g.d === 1) { g.ball(h(0, -1, 0), 7.4 * k, 7.6, 8, o.hand); return }
  tube(g, [h(0, 10, -1), h(0.4, 5, -0.6)], [6.6 * k, 6.9 * k], o.hand, { n: 12 })
  g.ball(h(1.6, 0.6, 0), 5.8 * k, 7, 7.4, o.hand)
  for (let i = 0; i < 3; i++) { const f = 5 - i * 4.8; tube(g, [h(5.8, 0.6, f), h(5.2, -5.4, f), h(-0.4, -7.2, f), h(-4.6, -4, f)], [2.8, 3, 2.9, 2.4], o.hand, { n: 7 }) }
  tube(g, [h(0.6, 4, 5.6), h(-4.4, 2.4, 6.2), h(-5, -2.4, 5)], [2.6, 2.6, 2.1], o.hand, { n: 7 })
}
function thigh(g: Forge, s: Side, cloth: Skin, k = 1, to = KNEE - 3) {
  tube(g, [at(s, LEG - 1.4, HIP + 3, 0), at(s, LEG, HIP - 12, 0.6), at(s, LEG, to, 0.6)], [12.2 * k, 11.4 * k, 9.4 * k], cloth, { n: 14 })
}
/** Shin and a proper boot: sole, heel, toe cap, laces. */
function shin(g: Forge, s: Side, o: { cloth: Skin; boot: Skin; sole?: Skin; lace?: Skin; high?: number; k?: number; toe?: Skin }) {
  const k = o.k ?? 1, x = s * LEG, high = o.high ?? 20
  if (g.d === 0) { g.box(-8, 9, 8, KNEE + 4, 17 * k, o.cloth, { x }); g.box(-10, 16, 0, 11, 18 * k, o.boot, { x }); return }
  tube(g, [[x, KNEE + 5, 0.6], [x, KNEE - 8, 0], [x, 11, -1]], [9.6 * k, 9 * k, 7.8 * k], o.cloth, { n: 14 })
  if (g.d === 2) tube(g, [[x, high, -1], [x, 8, -1]], [9.4 * k, 9 * k], o.boot, { n: 14 })
  if (g.d === 2) tube(g, [[x, high - 1.6, -1], [x, high + 1.2, -1]], [10.2 * k, 10.2 * k], o.lace ?? o.sole ?? rubber, { n: 14, blunt: true })
  const upper: P2[] = [[-10, 3], [16, 3], [17.6, 6.4], [14.6, 10.4], [6, 13.6], [-2, 16], [-9.6, 15]], w = 17 * k
  g.plate(g.d === 2 ? soften(upper, 2.6, 1) : upper, w, o.boot, { x, bevel: 3.4 })
  if (o.toe) g.plate(g.d === 2 ? soften([[9, 2.8], [17, 2.8], [18.6, 6.4], [15.4, 10.6], [9, 12.6]], 2, 1) : [[9, 3], [18, 3], [15, 11], [9, 12]], w + 0.8, o.toe, { x, bevel: 3 })
  pad(g, -11, 18, 0, 3.8, w + 1.6, o.sole ?? rubber, { x, bevel: 1.4 })
  if (g.d === 2) for (let i = 0; i < 2; i++) tube(g, [[x - 4 * k, 12.6 + i * 2.6 - 0.8, 9.2 - i * 3], [x + 4 * k, 12.6 + i * 2.6 - 0.8, 9.2 - i * 3]], [1, 1], o.lace ?? linen, { n: 5 })
}
const kneePad = (g: Forge, s: Side, m: Skin) => { if (g.d) g.ball(at(s, LEG, KNEE + 1, 8), 7, 7.6, 4.4, m) }
const pocket = (g: Forge, x: number, y: number, f: number, m: Skin, flap: Skin = m) => { pad(g, f - 1, f + 4, y, y + 9, 8.6, m, { x, bevel: 1.2 }); if (g.d === 2) pad(g, f, f + 4.8, y + 6, y + 10, 9.2, flap, { x, bevel: 0.8 }) }

function build(name: string, f: Figure, d: Detail): Forge {
  const g = new Forge(name, d)
  g.sides = (r) => d === 2 ? (r > 14 ? 12 : r > 7 ? 10 : r > 4 ? 8 : r > 2.2 ? 6 : 5) : d === 1 ? (r > 12 ? 6 : r > 6 ? 5 : 4) : 4
  g.part('body', [0, HIP, 0]); f.body(g)
  g.part('head', [0, NECK, 0], 'body'); f.head(g)
  for (const s of [-1, 1] as const) {
    const side = s > 0 ? 'r' : 'l'
    g.part(`arm_${side}`, [s * ARM, SHOULDER, 0], 'body'); f.arm(g, s)
    g.part(`leg_${side}`, [s * LEG, HIP, 0]); f.thigh(g, s)
    g.part(`shin_${side}`, [s * LEG, KNEE, 0], `leg_${side}`); f.shin(g, s)
  }
  g.part('hand', [ARM, HAND, 0.5 * U], 'arm_r')
  occlude(g)
  return g
}

// ---------- trooper: a duck on duty, in a party hat ----------

const khaki = S('#94846a', 1.2), olive = S('#6d7452', 1.25), vest = S('#5f664c', 1.25), pouch = S('#8a855c', 1.2), skinA = S('#c98f6a', 1.05)
const trooper: Figure = {
  thigh(g, s) { thigh(g, s, khaki); if (g.d) { tube(g, [at(s, LEG, HIP - 13, 0.6), at(s, LEG, HIP - 16, 0.6)], [12, 11.8], strap, { blunt: true, n: 14 }); if (s > 0) pad(g, -5, 6, HIP - 24, HIP - 8, 5, leather, { x: LEG + 12, bevel: 1.4 }); else pocket(g, -LEG - 11, HIP - 22, -3, pouch) } },
  shin(g, s) { shin(g, s, { cloth: khaki, boot: leather, lace: linen }); kneePad(g, s, olive) },
  arm(g, s) {
    limb(g, s, { cloth: team, cuff: teamDark, bare: skinA, hand: glove })
    if (g.d) { g.ball(at(s, ARM + 3, SHOULDER + 1, -1), 10.6, 8.6, 11.4, olive); if (g.d === 2) for (const y of [-1, 3]) tube(g, [at(s, ARM + 12.8, SHOULDER + y, 5), at(s, ARM + 13.6, SHOULDER + y, -1), at(s, ARM + 12.8, SHOULDER + y, -7)], [0.9, 0.9, 0.9], linen, { n: 5 }) }
  },
  body(g) {
    torso(g, team, { belt: strap, low: khaki })
    if (g.d) tube(g, [[0, HIP + 12, 1.4], [0, HIP + 24, 1.8], [0, HIP + 33, 1]], [16.4, 17.8, 16.6], vest, { n: 18, wide: [1.44, 1.46, 1.36], blunt: true })
    if (g.d === 2) for (const x of [-14, 0, 14]) pocket(g, x, HIP + 11, x ? 14 : 17, pouch, olive)
    // Bandolier of party poppers
    if (g.d === 2) {
      tube(g, [[-21, HIP + 39, 11], [-8, HIP + 32, 18.6], [6, HIP + 27, 19.4], [20, HIP + 21, 13]], [1.8, 1.8, 1.8, 1.8], strap, { n: 6 })
      ;[red, lemon, linen].forEach((m, i) => { const x = -11 + i * 9, y = HIP + 34 - i * 3.6, f = 18.2 + (i === 1 || i === 2 ? 1.8 : 0); tube(g, [[x, y - 5, f], [x, y + 3, f]], [2.6, 1.7], m, { n: 8, blunt: true }); tube(g, [[x, y + 3, f], [x + 0.6, y + 6, f + 0.6]], [0.5, 0.5], linen, { n: 4 }) })
      tube(g, [[-13, NECK - 3, 3], [0, NECK - 6, 11], [13, NECK - 3, 3]], [4, 4.6, 4], teamDark)
      tube(g, [[-13, NECK - 3, 0], [0, NECK - 2, -10], [13, NECK - 3, 0]], [4, 4.4, 4], teamDark)
    }
    // The field pack is gift wrapped, ribbon and all
    pad(g, -39, -16, HIP + 2, HIP + 42, 44, S('#ead9b4', 1.06), { bevel: 3 })
    pad(g, -39.8, -15.6, HIP + 1.4, HIP + 42.6, 7, team, { bevel: 0.8, round: 3 }); if (g.d) pad(g, -39.6, -15.8, HIP + 18, HIP + 25, 45, team, { bevel: 0.8, round: 0.8 })
    for (const s of [-1, 1] as const) { if (g.d) { tube(g, [[0, HIP + 44, -27], at(s, 9, HIP + 53, -27), at(s, 16, HIP + 48, -27), at(s, 8, HIP + 43, -27), [0, HIP + 44, -27]], [2, 4.2, 4.4, 3.6, 2], team, { n: 7 }) } }
    if (g.d) g.ball([0, HIP + 45, -27], 4, 3.6, 4.4, teamDark)
  },
  head(g) {
    face(g, { skin: skinA, brow: hair, mouth: 'none' })
    if (g.d === 2) { tube(g, [[-17, HY - 6, -6], [0, HY - 8, -17], [17, HY - 6, -6]], [6, 7, 6], hair); tube(g, [[-19, HY + 2, 2], [-14, NECK + 5, 9], [0, NECK + 2.5, 13], [14, NECK + 5, 9], [19, HY + 2, 2]], [1, 1, 1.2, 1, 1], strap, { n: 5 }) }
    // Party blower, held like a cigar
    if (g.d) { tube(g, [[3, HY - 11, 15], [7, HY - 10, 25]], [1.6, 1.8], linen, { n: 7 }); tube(g, [[7, HY - 10, 25], [10, HY - 9, 32]], [2.2, 2.6], red, { n: 7, blunt: true }) }
    // Helmet with a rolled rim and a dark band
    const brim = HY + 6
    g.sweep([[0, brim, -1], [0, brim + 8, -1.4], [0, brim + 16, -1.6], [0, brim + 20, -1.6]], [22.4, 21.6, 15.6, 8], olive, { n: g.d === 2 ? 14 : g.d === 1 ? 6 : 4, steps: 2, blunt: g.d < 2 })
    if (g.d) { spun(g, [0, brim - 2.6, -0.4], [[0, 24.4], [3.4, 24.8]], olive, 18); if (g.d === 2) spun(g, [0, brim + 2.6, -1], [[0, 22.9], [4, 22.6]], teamDark, 18) }
    // The duck has seen things. It still came dressed for the occasion
    const D = brim + 24
    g.sweep([[0, D + 1, -14], [0, D, -4], [0, D + 1, 5]], [5, 10.4, 7.6], lemon, { n: g.d === 2 ? 14 : g.d ? 6 : 4, steps: 2, wide: [1, 1.02, 1], blunt: !g.d })
    if (g.d) {
      tube(g, [[0, D + 3, -14], [0, D + 9, -19]], [4, 1.4], lemon, { n: 8 })
      g.ball([0, D + 12, 4], 7.6, 7.4, 7.6, lemon)
      g.plate(g.d === 2 ? soften([[9, D + 9], [17, D + 8.4], [17, D + 10.6], [10, D + 13]], 1, 1) : [[9, D + 9], [17, D + 9], [10, D + 13]], 8, orange, { bevel: 1.2 })
      for (const s of [-1, 1] as const) { g.ball(at(s, 4.6, D + 14, 9.6), 1.5, 1.9, 1.3, dark); if (g.d === 2) g.ball(at(s, 9.6, D + 1, -4), 2.6, 5.4, 7.4, S('#e8c04a', 1.1)) }
    } else g.box(-2, 15, D + 6, D + 19, 13, lemon)
    // Hat, striped in team colours
    const H = D + 18, stripes: [number, number, Skin][] = [[0, 5.6, team], [5, 4.2, red], [10, 2.8, team], [15, 1.4, red]]
    if (g.d === 2) { stripes.forEach(([y, r, m], i) => tube(g, [[0, H + y * 0.9, 3 - y * 0.08], [0, H + (y + 5) * 0.9, 3 - (y + 5) * 0.08]], [r, Math.max(0.4, r - 1.4)], i % 2 ? linen : m, { n: 10, blunt: true })); g.ball([0, H + 18.6, 1.2], 2.9, 2.9, 2.9, red) }
    else tube(g, [[0, H, 3], [0, H + 20, 1.4]], [5.6, 1], team, { blunt: true })
  },
}

// ---------- scout: water wings, goggles, flippers ----------

const skinB = S('#d29a72', 1.05)
const scout: Figure = {
  thigh(g, s) { if (g.d) thigh(g, s, skinB, 0.86); tube(g, [at(s, LEG - 1, HIP + 4, 0), at(s, LEG, KNEE + 11, 0.4)], [12.6, 12.4], team, { n: 14 }); if (g.d === 2) { tube(g, [at(s, LEG, KNEE + 9, 0.4), at(s, LEG, KNEE + 12, 0.4)], [13, 13], linen, { n: 14, blunt: true }) } },
  shin(g, s) {
    shin(g, s, { cloth: skinB, boot: orange, sole: linen, lace: linen, high: 15, k: 0.9 })
    if (g.d) { tube(g, [at(s, LEG, 28, -0.4), at(s, LEG, 13, -1)], [8.9, 8.4], linen, { n: 14 }); tube(g, [at(s, LEG, 26.4, -0.3), at(s, LEG, 23, -0.4)], [9.3, 9.3], team, { n: 14, blunt: true }) }
  },
  arm(g, s) {
    limb(g, s, { cloth: skinB, bare: skinB, hand: glove, to: 0.3, fat: 0.88 })
    // Water wing: two fat rings and a valve
    const wing = (y: number): V3 => at(s, ARM + 2.6, SHOULDER + y, -2)
    if (g.d) { for (const y of [-9, -19]) tube(g, [wing(y + 5.4), wing(y), wing(y - 5.4)], [10.4, 14.6, 10.4], team, { n: 16 }); tube(g, [at(s, ARM + 15, SHOULDER - 9, 3), at(s, ARM + 19, SHOULDER - 9, 4)], [1.6, 1.3], linen, { n: 6 }) } else g.box(-13, 11, SHOULDER - 25, SHOULDER - 3, 26, team, { x: s * (ARM + 2) })
  },
  body(g) {
    torso(g, team, { r: 0.9, low: team })
    if (g.d) { tube(g, [[0, HIP + 4, 0.4], [0, HIP + 8, 0.6]], [14.4, 14.4], linen, { n: 18, wide: [1.54], blunt: true }) }
    // Race number, whistle on a cord
    pad(g, 12, 15.8, HIP + 13, HIP + 34, 25, white, { bevel: 0.8 })
    if (g.d === 2) {
      for (const x of [-5.6, 5.6]) tube(g, [[x - 3.4, HIP + 29, 16.4], [x + 2, HIP + 30, 16.4], [x + 3, HIP + 25.6, 16.4], [x - 3.4, HIP + 18, 16.4], [x + 3.6, HIP + 18, 16.4]], [1.1, 1.1, 1.1, 1.1, 1.1], red, { n: 5 })
      tube(g, [[-10, NECK - 2, 8], [0, HIP + 37, 16.6], [10, NECK - 2, 8]], [0.8, 0.8, 0.8], strap, { n: 5 }); tube(g, [[-3, HIP + 36, 17.6], [3, HIP + 36, 17.6]], [2.4, 1.6], lemon, { n: 8 })
    }
    // Flippers crossed on the back like a pair of swords
    for (const s of [-1, 1] as const) {
      const p2 = (t: number): V3 => [s * (-20 + t * 44), HIP - 10 + t * 74, -19 - (s > 0 ? 3 : 0)]
      if (g.d) { tube(g, [p2(0), p2(0.16), p2(0.34)], [4.4, 5, 4.6], rubber, { wide: [1], n: 10 }); tube(g, [p2(0.32), p2(0.6), p2(1)], [2.4, 2, 1.4], orange, { wide: [2.6, 4.4, 8], n: 8, up: [0, 0, 1] }); if (g.d === 2) for (const e of [-1, 1]) tube(g, [[p2(0.34)[0] + e * 5, p2(0.34)[1] - e * s * 3, p2(0)[2]], [p2(1)[0] + e * 9, p2(1)[1] - e * s * 5.4, p2(0)[2]]], [1.7, 1.5], linen, { n: 5 }) }
      else tube(g, [p2(0.1), p2(1)], [2, 2], orange, { wide: [4] })
    }
    if (g.d) { pad(g, -19, -13, HIP + 20, HIP + 27, 40, strap, { bevel: 1.2 }); pad(g, -28, -24, HIP + 18, HIP + 29, 12, strap, { bevel: 1.2 }) }
  },
  head(g) {
    face(g, { skin: skinB, brow: hair, mouth: 'none' })
    // Swim cap, tight, with a stripe
    g.sweep([[0, HY + 4, -2.4], [0, HY + 13, -1.6], [0, HY + 20, -1.4]], [20.6, 18.8, 10], team, { n: g.d === 2 ? 14 : g.d ? 6 : 4, steps: 2, blunt: !g.d })
    if (g.d) tube(g, [[0, HY + 8, 17.4], [0, HY + 19, 8], [0, HY + 22.6, -3], [0, HY + 18, -15], [0, HY + 6, -22]], [1.2, 1.2, 1.2, 1.2, 1.2], linen, { wide: [2.6], n: 7, up: [1, 0, 0] })
    // Goggles, one size too large
    const lens = S('#79c4b8', 1.1)
    if (g.d) {
      for (const s of [-1, 1] as const) { g.turn([[13, 10], [22, 10.6], [24, 9.4], [24, 7.6]], HY + 1, rubber, { x: s * 10 }); g.ball(at(s, 10, HY + 1, 21.6), 8.4, 8.4, 3.2, lens); if (g.d === 2) { g.ball(at(s, 8.4, HY, 24), 2.6, 3.4, 1, dark); g.ball(at(s, 12.4, HY + 4, 23.6), 1.6, 1.2, 0.8, white) } }
      tube(g, [[-19, HY + 1, 12], [-22, HY + 2, -2], [0, HY + 3, -21], [22, HY + 2, -2], [19, HY + 1, 12]], [2, 2, 2, 2, 2], rubber, { n: 6 })
    } else g.box(12, 24, HY - 8, HY + 9, 38, lens)
    // Nose clip and snorkel
    if (g.d === 2) tube(g, [[-4, HY - 5.6, 21], [4, HY - 5.6, 21]], [1.3, 1.3], linen, { n: 5 })
    tube(g, g.d ? [[0, HY - 11.6, 17], [15, HY - 14, 16], [24, HY - 8, 8], [25, HY + 14, 3], [25, HY + 32, 0]] : [[25, HY - 10, 6], [25, HY + 32, 0]], [2.4, 2.6, 2.8, 2.7, 2.7], orange, { n: 9 })
    if (g.d === 2) tube(g, [[25, HY + 25, 1], [25, HY + 30, 0.4]], [3.4, 3.4], linen, { n: 9, blunt: true })
  },
}

// ---------- sniper: a pot plant that breathes ----------

const skinC = S('#8a5a40', 1.08), clay = S('#c06a43', 1.2), soil = S('#4a3529', 1.2), moss = S('#6b5540', 1.2)
/** A pointed leaf with a fold down the middle. */
function leaf(g: Forge, from: V3, to: V3, w: number, m: Skin) {
  const mid = from.map((v, i) => v + (to[i]! - v) * 0.45) as V3
  tube(g, [from, [mid[0], mid[1] + w * 0.25, mid[2]], to], [w * 0.1, w * 0.24, 0.12], m, { wide: [2, 2.6, 1.4], n: 4, blunt: true })
}
const sniper: Figure = {
  thigh(g, s) { thigh(g, s, moss) },
  shin(g, s) { shin(g, s, { cloth: moss, boot: S('#6f5a46', 1.25), lace: leafA, high: 17 }); if (g.d === 2) { kneePad(g, s, S('#8a6f4e', 1.2)); leaf(g, at(s, LEG + 8, 18, 2), at(s, LEG + 16, 27, 5), 9, leafA); leaf(g, at(s, LEG + 7, 18, -4), at(s, LEG + 13, 30, -9), 8, leafB) } },
  arm(g, s) {
    limb(g, s, { cloth: team, cuff: teamDark, bare: skinC, hand: glove })
    if (g.d === 2) for (const [a, b, m] of [[[4, 6, 6], [18, -6, 12], leafA], [[4, 8, -2], [20, 2, -4], leafB], [[3, 7, -6], [14, -8, -14], leafC], [[0, 10, 2], [8, 18, 6], leafB]] as [V3, V3, Skin][]) leaf(g, at(s, ARM + a[0], SHOULDER + a[1], a[2]), at(s, ARM + b[0], SHOULDER + b[1], b[2]), 13, m)
  },
  body(g) {
    torso(g, team, { r: 0.96 })
    if (g.d === 2) for (const s of [-1, 1] as const) tube(g, [at(s, 9, HIP + 46, 6), at(s, 11, HIP + 34, 15.4), at(s, 11, HIP + 18, 16)], [2, 2, 2], leather, { wide: [1.4], n: 6 })
    // Terracotta pot with a rolled rim, and soil to the brim
    spun(g, [0, HIP - 14, 0], g.d ? [[0, 24], [3, 26], [26, 33]] : [[0, 25], [26, 33]], clay, 20)
    spun(g, [0, HIP + 10, 0], g.d ? [[0, 34], [1.6, 36.4], [8, 36.8], [9.6, 35]] : [[0, 36], [9.6, 36]], clay, 20)
    if (g.d) spun(g, [0, HIP + 19, 0], [[0, 33], [0.8, 32]], soil, 16)
    for (let i = 0; i < (g.d === 2 ? 9 : g.d ? 3 : 0); i++) { const a = i * (g.d === 2 ? 0.698 : 2.09) + 0.2, c = Math.cos(a), q = Math.sin(a); leaf(g, [c * 29, HIP + 19, q * 29], [c * 43, HIP + 27 + (i % 3) * 4, q * 43], 13, [leafA, leafB, leafC][i % 3]!) }
    // Garden centre price tag, still on
    if (g.d) { pad(g, 37, 38.6, HIP - 10, HIP + 8, 15, linen, { x: 10, bevel: 0.5, round: 2 }); if (g.d === 2) { tube(g, [[10, HIP + 6, 38], [8, HIP + 16, 37.4]], [0.6, 0.6], strap, { n: 4 }); for (const y of [-6, -1]) tube(g, [[5.4, HIP + y, 39], [14, HIP + y, 39]], [1, 1], red, { n: 5 }) } }
    // Leaves down the back, tied with a ribbon
    if (g.d) for (let i = 0; i < (g.d === 2 ? 9 : 3); i++) { const x = (i % 3 - 1) * 14, y = HIP + 44 - Math.floor(i / 3) * 9; leaf(g, [x * 0.6, y, -14], [x * 1.4, y - 9, -31 + Math.abs(x) * 0.3], 17, [leafB, leafA, leafC][(i * 2) % 3]!) }
    if (g.d === 2) for (const s of [-1, 1] as const) { tube(g, [[0, HIP + 32, -30], at(s, 9, HIP + 37, -30), at(s, 13, HIP + 31, -30), [0, HIP + 32, -30]], [1.6, 3, 3, 1.6], team, { n: 6 }); tube(g, [[0, HIP + 32, -30], at(s, 6, HIP + 18, -31)], [1.8, 2.2], teamDark, { n: 6 }) }
  },
  head(g) {
    face(g, { skin: skinC, brow: leafC, mouth: 'flat' })
    // A clipped bush with a letterbox to see through
    const puffs: [number, number, number, number][] = [[0, 26, -4, 24], [-19, 17, 0, 17], [19, 18, 0, 17], [-13, 4, -15, 18], [14, 4, -15, 18], [-22, -3, 0, 13], [22, -3, 0, 13], [0, 20, 14, 16], [-13, 17, 13, 12], [14, 18, 12, 12], [0, 34, -2, 15], [0, -6, -16, 15]]
    const some = g.d === 2 ? puffs : g.d === 1 ? puffs.slice(0, 6) : puffs.slice(0, 3)
    some.forEach(([x, y, f, r], i) => { const m = [leafB, leafA, leafA, leafC, leafC, leafA, leafB][i % 7]!; if (g.d === 2) g.sweep([[x, HY + y - r * 0.5, f], [x, HY + y, f], [x, HY + y + r * 0.5, f]], [r * 0.8, r, r * 0.74], m, { n: 8, steps: 1 }); else if (g.d) g.ball([x, HY + y, f], r, r * 0.95, r, m); else g.box(f - r, f + r, HY + y - r * 0.8, HY + y + r * 0.8, r * 2, m, { x }) })
    if (g.d === 2) {
      // Sprigs break the outline, blossoms dot it, one branch nobody clipped
      for (let i = 0; i < 14; i++) { const a = i * 2.4, h = -0.3 + (i / 14) * 1.2, c = Math.cos(a) * Math.cos(h), q = Math.sin(a) * Math.cos(h), k = 31; if (q > 0.55 && h < 0.45) continue; leaf(g, [c * k * 0.9, HY + 13 + Math.sin(h) * 24, q * k * 0.8 - 2], [c * (k + 9), HY + 18 + Math.sin(h) * 34, q * (k + 7) - 2], 10, i % 3 ? leafB : leafA) }
      for (const [x, y, f] of [[-26, 24, 9], [24, 27, 8], [6, 21, 29], [-29, 4, -7], [16, 8, -31], [-14, 34, -20], [28, 6, -6]] as V3[]) g.ball([x, HY + y, f], 3, 3, 3, red)
    }
    tube(g, [[26, HY + 14, 0], [40, HY + 19, 2], [52, HY + 17, 3]], [2, 1.6, 1], S('#8d745a', 1.2), { n: 6 }); if (g.d) for (const [x, y] of [[52, 23], [47, 10], [56, 15]] as const) leaf(g, [44, HY + 18, 2], [x, HY + y, 6], 12, leafB)
    // A robin who has not noticed
    const R = HY + 46
    if (g.d) {
      tube(g, [[-7, R - 1, 4], [0, R - 3, 10], [7, R - 1, 4], [0, R - 2, -5], [-7, R - 1, 4]], [2, 2, 2, 2, 2], S('#a88a5c', 1.2), { n: 6 })
      g.sweep([[0, R + 4, -4], [0, R + 5, 2], [0, R + 7, 6]], [4, 7, 5], S('#8a6c4e', 1.1), { n: g.d === 2 ? 10 : 6, steps: 2 }); g.ball([0, R + 5, 6.4], 5, 5, 4, orange); g.ball([0, R + 12.6, 5], 5, 4.8, 5, S('#8a6c4e', 1.1)); g.ball([0, R + 11.4, 7.6], 3.7, 3.4, 3, orange)
      tube(g, [[0, R + 11.8, 9.6], [0, R + 11.2, 13.4]], [1.3, 0.3], iron, { n: 5 }); if (g.d === 2) { for (const s of [-1, 1] as const) g.ball(at(s, 3.2, R + 13.6, 8.4), 0.9, 1, 0.8, dark); tube(g, [[0, R + 5, -6], [0, R + 9, -14]], [2, 1.2], S('#6d543c'), { wide: [1.8], n: 6 }) }
    } else g.box(-4, 11, R - 2, R + 16, 11, orange)
  },
}

// ---------- heavy: the fridge, with a bowler hat ----------

const skinD = S('#e0aa86', 1.05), ginger = S('#a85a33', 1.2), enamel = S('#ebe4d3', 1.06), wool = S('#6f6250', 1.2)
const heavy: Figure = {
  thigh(g, s) { thigh(g, s, wool, 1.02) },
  shin(g, s) { shin(g, s, { cloth: wool, boot: leather, lace: strap, toe: steel, high: 19, k: 1.12 }); kneePad(g, s, steel) },
  arm(g, s) {
    // Hangs clear of the cabinet
    limb(g, s, { cloth: team, cuff: teamDark, bare: skinD, hand: S('#cf5a40', 1.15), fat: 1.24, to: 0.5 })
    if (g.d) tube(g, [at(s, ARM + 1, HAND + 13, 0.6), at(s, ARM + 1, HAND + 8, 1)], [9.6, 9.8], linen, { n: 14, blunt: true })
    if (g.d === 2) for (const [y, f] of [[-19, 9], [-24, 9.6]] as const) tube(g, [at(s, ARM - 2, HAND + 50 + y, f - 1), at(s, ARM + 6, HAND + 50 + y - 1, f)], [1.4, 1.4], teamDark, { n: 5 })
  },
  body(g) {
    // Cabinet: cream below, team coloured freezer above, doors standing proud with dark seals
    const w = 66
    pad(g, -28, 17, HIP - 17, HIP + 32, w, enamel, { bevel: 4 }); pad(g, -28, 17, HIP + 32.6, HIP + 54, w, team, { bevel: 4 })
    if (g.d) {
      pad(g, 16.4, 18.6, HIP - 14, HIP + 50, w - 4, rubber, { bevel: 0.4 })
      pad(g, 18, 23, HIP - 14, HIP + 30, w - 2, enamel, { bevel: 2.2 }); pad(g, 18, 23, HIP + 33, HIP + 51, w - 2, team, { bevel: 2.2 })
      for (const [a, b] of [[4, 24], [36, 47]] as const) tube(g, [[-24, HIP + a, 23], [-24, HIP + a + 1, 28], [-24, HIP + b - 1, 28], [-24, HIP + b, 23]], [1.8, 1.8, 1.8, 1.8], chrome, { n: 8 })
    }
    if (g.d === 2) {
      // Magnets, a shopping list, a badge, hinges
      pad(g, 23, 23.8, HIP, HIP + 20, 15, S('#f3e6c4', 1.05), { x: 10, bevel: 0.3 }); for (const y of [4, 8, 12]) tube(g, [[5, HIP + y, 24.2], [y === 8 ? 13 : 15, HIP + y, 24.2]], [0.6, 0.6], steel, { n: 4 })
      g.ball([10, HIP + 20, 24], 2.6, 2.6, 1.4, red); g.ball([-8, HIP + 22, 23.6], 3, 3, 1.4, lemon); g.ball([-5, HIP + 6, 23.6], 3.4, 2.6, 1.4, orange); g.ball([-1, HIP + 24, 23.6], 2.4, 2.4, 1.4, S('#4f9d92'))
      pad(g, 22.6, 24.4, HIP + 43, HIP + 46.6, 17, chrome, { x: 14, bevel: 0.6 }); for (const y of [-8, 24, 38]) pad(g, 13, 22, HIP + y, HIP + y + 7, 3, chrome, { x: 33, bevel: 0.8 })
    }
    // Back: condenser coil, motor, and a lead that is not plugged in
    if (g.d) { pad(g, -31, -27, HIP - 2, HIP + 48, w - 10, iron, { bevel: 1 }); const c: V3[] = []; for (let i = 0; i < 7; i++) { const y = HIP + 2 + i * 7, e = i % 2 ? 1 : -1; c.push([-22 * e, y, -33], [22 * e, y, -33]) } if (g.d === 2) for (let i = 0; i < c.length - 1; i++) tube(g, [c[i]!, c[i + 1]!], [1.3, 1.3], steel, { n: 5 }); pad(g, -36, -27, HIP - 16, HIP - 4, 24, rubber, { x: -12, bevel: 2 }) }
    tube(g, g.d ? [[20, HIP - 12, -30], [23, HIP - 22, -38], [19, HIP - 34, -42], [21, HIP - 46, -43]] : [[20, HIP - 14, -31], [21, HIP - 46, -43]], [1.4, 1.4, 1.4, 1.4], rubber, { n: 6 })
    if (g.d) { pad(g, -48, -38, HIP - 57, HIP - 46, 9, linen, { x: 21, bevel: 1.6 }); for (const x of [18.6, 23.4]) tube(g, [[x, HIP - 57, -43], [x, HIP - 62, -43]], [0.9, 0.9], chrome, { n: 5 }) }
  },
  head(g) {
    // A small head on a large appliance
    face(g, { skin: skinD, brow: ginger, wide: 0.9, mouth: 'none', nose: 1.35 })
    // Moustache with its own opinion
    if (g.d) for (const s of [-1, 1] as const) tube(g, [[0, HY - 9, 18.6], at(s, 7, HY - 11.4, 18), at(s, 15, HY - 9, 14), at(s, 20, HY - 2, 11.6)], [2.6, 3.8, 2.6, 0.8], ginger, { n: 8 })
    else g.box(14, 21, HY - 13, HY - 7, 36, ginger)
    if (g.d === 2) for (const s of [-1, 1] as const) tube(g, [at(s, 16, HY + 6, 4), at(s, 16.6, HY - 4, 5)], [2.6, 2.2], ginger)
    if (g.d) tube(g, [[-13, HY + 4, -10], [0, HY - 1, -16], [13, HY + 4, -10]], [5, 6.4, 5], ginger)
    // Bowler, two sizes too small, a touch off centre
    const bowler = S('#3d3630', 1.35), B = HY + 14.4
    spun(g, [2, B, 0], g.d ? [[0, 16.6], [1.8, 17.4], [2.6, 16.4]] : [[0, 16], [2, 16]], bowler, 18)
    g.sweep([[2, B + 1, 0], [2, B + 8, 0], [2, B + 13, 0]], [12, 11.6, 7.4], bowler, { n: g.d === 2 ? 16 : g.d ? 8 : 4, steps: 2, blunt: !g.d })
    if (g.d) spun(g, [2, B + 2.4, 0], [[0, 12.4], [4, 12.3]], team, 16)
  },
}

// ---------- engineer: everything in the shed ----------

const canvas = S('#97794f', 1.2), canvasDark = S('#76603f', 1.2), pink = S('#ea9c8a', 1.1), grey = S('#b5ac9d', 1.12), boxGreen = S('#5f7d5b', 1.25), wood = S('#a06d47', 1.2)
const engineer: Figure = {
  thigh(g, s) { thigh(g, s, canvas); if (g.d === 2) { if (s > 0) { tube(g, [at(s, LEG + 13, HIP - 26, 1), at(s, LEG + 13, HIP - 6, 1)], [1.5, 1.5], wood, { n: 6 }); pad(g, -6, 7, HIP - 5, HIP, 5, steel, { x: LEG + 13, bevel: 1 }) } else pocket(g, -LEG - 11, HIP - 23, -4, canvasDark) } },
  shin(g, s) { shin(g, s, { cloth: canvas, boot: S('#84704f', 1.25), toe: steel, lace: strap }); kneePad(g, s, rubber) },
  arm(g, s) {
    limb(g, s, { cloth: team, cuff: teamDark, bare: skinD, hand: pink, to: 0.44 })
    // Washing-up gloves to the elbow, with a rolled cuff
    if (g.d) { tube(g, [at(s, ARM + 3, HAND + 25, -2.6), at(s, ARM + 1.6, HAND + 14, 0), at(s, ARM, HAND + 7, 1.4)], [8, 7.4, 6.8], pink, { n: 13 }); tube(g, [at(s, ARM + 3.2, HAND + 27.6, -2.8), at(s, ARM + 3, HAND + 23.6, -2.4)], [9.8, 9.6], pink, { n: 13 }) }
  },
  body(g) {
    torso(g, team, { low: canvas })
    if (g.d) {
      tube(g, [[0, HIP, 0.4], [0, HIP + 10, 0.6], [0, HIP + 16, 1]], [15, 15.8, 15.6], canvas, { n: 18, wide: [1.53], blunt: true })
      // Bib, braces, pocket with a folding rule
      pad(g, 12, 18.6, HIP + 12, HIP + 35, 31, canvas, { bevel: 1.8 }); pad(g, 17, 20.4, HIP + 18, HIP + 28, 17, canvasDark, { bevel: 1.2 })
      for (const s of [-1, 1] as const) { tube(g, [at(s, 12, HIP + 33, 17.6), at(s, 13.4, HIP + 44, 10), at(s, 12.4, HIP + 46, -4), at(s, 9, HIP + 36, -15)], [1.4, 1.4, 1.4, 1.4], canvas, { wide: [2.6], n: 6 }); if (g.d === 2) g.ball(at(s, 12, HIP + 33, 18.8), 2.6, 2.6, 1.4, chrome) }
      if (g.d === 2) { pad(g, 18.8, 20.4, HIP + 24, HIP + 35, 3, lemon, { x: -4, bevel: 0.5 }); tube(g, [[2, HIP + 24, 20], [2.6, HIP + 34, 20]], [1.1, 1.1], red, { n: 6 }) }
      // Tool belt
      tube(g, [[0, HIP + 5, 0.6], [0, HIP + 11, 0.6]], [17, 17], leather, { n: 18, wide: [1.5], blunt: true }); pad(g, 16.4, 19.6, HIP + 3.4, HIP + 12.4, 11, chrome, { bevel: 0.9 })
      if (g.d === 2) for (const s of [-1, 1] as const) pad(g, 9, 17, HIP - 3, HIP + 6, 9, leather, { x: s * 17, bevel: 1.2 })
      if (g.d === 2) { tube(g, [[-19, HIP + 4, 14], [-20, HIP + 15, 14.6]], [1.5, 1.7], red, { n: 6 }); tube(g, [[17, HIP + 4, 14], [18, HIP + 14, 14.4]], [1.2, 1.2], chrome, { n: 6 }) }
    }
    // The toolbox: far too wide, corners in steel
    pad(g, -48, -17, HIP, HIP + 40, 74, boxGreen, { bevel: 2.6 })
    if (g.d) {
      pad(g, -48.8, -16.4, HIP + 28, HIP + 31, 75, rubber, { bevel: 0.6 })
      if (g.d === 2) { for (const s of [-1, 1]) for (const y of [0, 32]) for (const f of [-49]) pad(g, f, f + 9, HIP + y - 0.8, HIP + y + 8.8, 9, chrome, { x: s * 33.4, bevel: 1.6 }); for (const x of [-15, 15]) pad(g, -51, -47, HIP + 23, HIP + 35, 8, chrome, { x, bevel: 1.2 }); pad(g, -49.6, -47, HIP + 8, HIP + 19, 20, linen, { bevel: 0.6 }); tube(g, [[-6, HIP + 13.4, -50], [6, HIP + 13.4, -50]], [1.6, 1.6], red, { n: 5 }) }
      if (g.d === 2) tube(g, [[-20, HIP + 39, -32], [-19, HIP + 49, -32], [19, HIP + 49, -32], [20, HIP + 39, -32]], [2, 2.6, 2.6, 2], wood, { n: 8 })
      tube(g, [[-28, HIP + 38, -30], [-30, HIP + 66, -30]], [2.2, 2.2], chrome, { n: 7 }); if (g.d === 2) tube(g, [[-30, HIP + 66, -30], [-35, HIP + 70, -30], [-36, HIP + 77, -30]], [2.6, 2.2, 1.8], chrome, { n: 7 }); if (g.d === 2) tube(g, [[-30, HIP + 66, -30], [-26, HIP + 71, -30], [-27, HIP + 78, -30]], [2.6, 2.2, 1.8], chrome, { n: 7 })
    }
    tube(g, [[28, HIP + 38, -30], [30, HIP + 86, -30]], [2, 2], wood, { n: 7 })
    spun(g, [30, HIP + 85, -30], g.d ? [[0, 3], [3, 8.6], [8, 11], [13, 12]] : [[0, 9], [13, 9]], red, 14)
  },
  head(g) {
    face(g, { skin: skinD, brow: grey, mouth: 'none', nose: 1.2 })
    // Beard you could lose a screw in
    if (g.d) {
      g.sweep([[0, HY - 9, 9], [0, HY - 17, 11], [0, HY - 25, 10]], [12, 12, 5], grey, { n: g.d === 2 ? 14 : 6, steps: 2, wide: [1.44, 1.3, 1.1] })
      if (g.d === 2) { for (const s of [-1, 1] as const) { tube(g, [[0, HY - 8.4, 21], at(s, 7, HY - 9.4, 20.4), at(s, 13, HY - 13, 16)], [2, 2.8, 1.4], S('#c6beb0', 1.1), { n: 7 }); tube(g, [at(s, 17.4, HY + 4, 4), at(s, 17.6, HY - 9, 6)], [3.4, 5], grey) } tube(g, [[-2.6, HY - 12.6, 21.4], [2.6, HY - 12.6, 21.4]], [1, 1], S('#7a3b30'), { n: 5 }) }
      tube(g, [[-15, HY + 1, -9], [0, HY - 3, -16], [15, HY + 1, -9]], [5.4, 7, 5.4], grey)
    } else g.box(8, 22, HY - 25, HY - 7, 28, grey)
    // Safety glasses
    if (g.d === 2) { const lens = S('#a8d8cc', 1.05); for (const s of [-1, 1] as const) { tube(g, [at(s, 14.4, HY + 6, 18), at(s, 2.6, HY + 6, 21), at(s, 2.6, HY - 6, 21), at(s, 14.4, HY - 6, 18), at(s, 14.4, HY + 6, 18)], [1, 1, 1, 1, 1], rubber, { n: 5 }); if (g.d === 2) g.ball(at(s, 11.4, HY + 3, 20), 1.4, 1, 0.5, lens); tube(g, [at(s, 14.4, HY + 3, 18), at(s, 20, HY + 3, 2)], [1, 1], rubber, { n: 5 }) } }
    // Hard hat: full brim, ridge, lamp
    const B = HY + 8.6
    spun(g, [0, B, 1], g.d ? [[0, 24.4], [1.6, 27], [3.2, 25.4]] : [[0, 24], [3, 24]], team, 20)
    g.sweep([[0, B + 2, 0], [0, B + 10, -0.4], [0, B + 17, -0.6]], [21.6, 20, 11], team, { n: g.d === 2 ? 14 : g.d ? 6 : 4, steps: 2, blunt: !g.d })
    if (g.d) for (const x of [0]) tube(g, [[x, B + 5, 20.6], [x, B + 17, 12], [x, B + 22, -1], [x, B + 17, -13], [x, B + 5, -21.6]], [1.5, 1.7, 1.8, 1.7, 1.5], teamDark, { wide: [2.4], n: 6 })
    if (g.d) { g.turn([[18, 5.6], [25, 6.2], [25.6, 4.6]], B + 8, iron); g.turn([[25, 4.8], [26.6, 3.4], [26.8, 0.1]], B + 8, skin('glow', '#ffd9a0', 0.4)) }
    if (g.d === 2) { tube(g, [[21, HY + 6, -8], [22.6, HY + 4, 8]], [1.2, 1.2], orange, { n: 6, blunt: true }); tube(g, [[22.6, HY + 4, 8], [22.9, HY + 3.6, 11]], [1.2, 0.2], linen, { n: 6 }) }
  },
}

// ---------- medic: own patient ----------

const scrubs = S('#a9c6b0', 1.1), mint = S('#8fcabb', 1.12), bag = S('#4f8460', 1.25), bagDark = S('#3a5d44', 1.25), coneOut = S('#f1ecdf', 1.02), sticking = S('#e8bd94', 1.05)
const medic: Figure = {
  thigh(g, s) { thigh(g, s, scrubs) },
  shin(g, s) {
    shin(g, s, { cloth: scrubs, boot: linen, sole: S('#d9d2c2', 1.1), lace: mint, high: 13 })
    if (g.d === 2) { const f = 17; for (const [x, y] of [[-3, 9], [3, 8]] as const) g.ball([s * LEG + x, y, f - 2], 1.2, 1.2, 1.2, iron); for (const e of [-1, 1]) tube(g, [[s * LEG - 5, KNEE - 6 - e * 3, 8.8], [s * LEG + 5, KNEE - 6 + e * 3, 8.8]], [1.4, 1.4], sticking, { wide: [1], n: 5 }) }
  },
  arm(g, s) {
    limb(g, s, { cloth: team, cuff: linen, bare: skinB, hand: mint, to: 0.7 })
    if (g.d) { tube(g, [at(s, ARM + 1.8, SHOULDER - 8, -2), at(s, ARM + 3, SHOULDER - 18, -3)], [10.6, 10.2], linen, { n: 14, blunt: true }); const f = -2.6; if (g.d === 2) { tube(g, [at(s, ARM + 12.6, SHOULDER - 13, f - 4), at(s, ARM + 12.6, SHOULDER - 13, f + 4)], [1.6, 1.6], bag, { n: 5 }); tube(g, [at(s, ARM + 12.4, SHOULDER - 9, f), at(s, ARM + 12.8, SHOULDER - 17, f)], [1.6, 1.6], bag, { n: 5 }) } }
  },
  body(g) {
    torso(g, scrubs)
    // Long coat, open at the front over scrubs
    for (const s of [-1, 1] as const) {
      if (g.d) { tube(g, [at(s, 14, HIP + 46, 2), at(s, 16.6, HIP + 30, 3), at(s, 16, HIP + 12, 2), at(s, 18, HIP - 8, 1), at(s, 20, HIP - 24, 0)], [10, 14.4, 14, 13.6, 13], team, { wide: [0.8, 0.72, 0.7, 0.62, 0.5], n: 12, blunt: true }); if (g.d === 2) { tube(g, [at(s, 6, HIP + 47, 9), at(s, 11, HIP + 36, 17), at(s, 7, HIP + 22, 17.6)], [1.6, 3, 1], linen, { wide: [1.7], n: 6 }); pad(g, 13, 16.4, HIP - 2, HIP + 9, 10, teamDark, { x: s * 17, bevel: 0.9 }) } }
    }
    if (g.d) tube(g, [[0, HIP + 40, -7], [0, HIP + 10, -7], [0, HIP - 24, -8]], [9, 9.4, 8], team, { wide: [2.3, 2.5, 3], n: 10, blunt: true }); else g.box(-15, 14, HIP - 24, HIP + 46, 52, team)
    // Stethoscope
    if (g.d === 2) { tube(g, [[-9, NECK - 3, 6], [-9, HIP + 34, 19], [-2, HIP + 24, 20], [8, HIP + 30, 19.6], [10, NECK - 3, 6]], [1.1, 1.1, 1.1, 1.1, 1.1], rubber, { n: 6 }); tube(g, [[-2, HIP + 24, 20], [-3, HIP + 16, 19.6]], [1, 1], rubber, { n: 6 }); g.ball([-3, HIP + 14, 19.6], 3.6, 3.6, 1.6, chrome) }
    // The bag. It was issued to a horse
    pad(g, -52, -18, HIP - 16, HIP + 36, 66, bag, { x: -10, bevel: 5 })
    if (g.d) {
      pad(g, -53, -17, HIP + 20, HIP + 38, 68, bagDark, { x: -10, bevel: 5 })
      pad(g, -54.6, -51, HIP - 11, HIP + 17, 10, linen, { x: -10, bevel: 1 }); pad(g, -54.6, -51, HIP - 2, HIP + 8, 28, linen, { x: -10, bevel: 1 })
      for (const x of [-30, 10]) pad(g, -54, -16, HIP + 15, HIP + 22, 7, leather, { x, bevel: 1 })
      if (g.d === 2) tube(g, [[-26, HIP + 37, -34], [-26, HIP + 46, -34]], [5, 5], linen, { n: 10, blunt: true }); tube(g, [[6, HIP + 36, -32], [7, HIP + 52, -31]], [2.6, 2.6], orange, { n: 8 }); tube(g, [[-8, HIP + 36, -36], [-8, HIP + 49, -36]], [3.6, 3.2], S('#9fd0c4', 1.1), { n: 8 })
    }
    // Bandage that got away
    tube(g, g.d ? [[18, HIP + 28, -50], [22, HIP + 6, -57], [17, HIP - 18, -56], [22, HIP - 42, -61]] : [[20, HIP + 10, -54], [20, HIP - 42, -58]], [1, 1, 1, 1], linen, { wide: [4.6], n: 6, up: [0, 0, 1] })
    if (g.d) tube(g, [[-24, HIP + 6, 13], [-6, HIP + 22, 19.4], [12, HIP + 36, 17], [22, HIP + 46, 2]], [1.5, 1.5, 1.5, 1.5], leather, { wide: [1.9], n: 6 })
  },
  head(g) {
    face(g, { skin: skinB, brow: hair, mouth: 'smile' })
    if (g.d === 2) { tube(g, [[4, HY - 10.4, 17], [10, HY - 11.6, 28]], [0.8, 0.8], white, { n: 6, blunt: true }); g.ball([10, HY - 11.6, 28], 1.3, 1.3, 1.3, red); tube(g, [[10.6, HY - 6.8, 15.6], [15, HY - 5, 12.4]], [1.4, 1.4], sticking, { n: 5 }) }
    // Hair in a bun, held with a pen
    g.sweep([[0, HY + 2, -5], [0, HY + 11, -3.6], [0, HY + 18, -4]], [20.4, 18.6, 10], hair, { n: g.d === 2 ? 16 : g.d ? 8 : 4, steps: 2, blunt: !g.d })
    if (g.d) { tube(g, [[-14, HY + 11, 12], [0, HY + 15, 14], [15, HY + 8, 11]], [4, 5, 4], hair); g.ball([0, HY + 24, -8], 9, 8.4, 9, hair); tube(g, [[-13, HY + 21, -8], [14, HY + 28, -8]], [1.1, 1.1], orange, { n: 6 }) }
    // Head mirror
    if (g.d) { tube(g, [[-19, HY + 8, 3], [0, HY + 11, 19.6], [19, HY + 8, 3]], [1.4, 1.4, 1.4], strap, { n: 6 }); g.turn([[18, 7.6], [20.6, 8], [20, 4], [19.4, 1.4], [19.4, 0.1]], HY + 13, chrome); if (g.d === 2) g.ball([0, HY + 13, 20], 1.4, 1.4, 0.8, iron) }
    // The cone: low in front, high behind, rim in team colour. Two skins, so it is solid from both sides
    const n = g.d === 2 ? 20 : g.d ? 9 : 5, B = NECK - 1
    const ring = (i: number, t: number, k = 0): V3 => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), back = (1 - q) / 2, top = 9 + back * 38, r = 20 + t * (9 + back * 17) - k; return [c * r, B + t * top + k * 0.3, q * r - t * back * 7] }
    for (let i = 0; i < n; i++) {
      panel(g, [ring(i, 0), ring(i + 1, 0), ring(i + 1, 0.9), ring(i, 0.9)], coneOut, 1); panel(g, [ring(i, 0, 1), ring(i + 1, 0, 1), ring(i + 1, 0.9, 1), ring(i, 0.9, 1)], coneOut, -1)
      panel(g, [ring(i, 0.9), ring(i + 1, 0.9), ring(i + 1, 1), ring(i, 1)], team, 1); panel(g, [ring(i, 0.9, 1), ring(i + 1, 0.9, 1), ring(i + 1, 1, 1), ring(i, 1, 1)], team, -1); if (g.d) panel(g, [ring(i, 1), ring(i + 1, 1), ring(i + 1, 1, 1), ring(i, 1, 1)], team, 0)
    }
  },
}

const FIGURES: Record<string, Figure> = { trooper, scout, sniper, heavy, engineer, medic }
export const CLASS_NAMES = Object.keys(FIGURES).map((n) => `soldier_${n}`)
export const figure = (name: string, d: Detail) => build(name, FIGURES[name.replace('soldier_', '')]!, d)

// ---------- baked shade ----------

const RAYS: V3[] = Array.from({ length: 22 }, (_, i) => { const y = 1 - ((i + 0.5) / 22) * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r] })
/** Darkens every corner by how much of the figure stands close round it. */
function occlude(g: Forge) {
  const tris: number[][] = [], REACH = 0.2
  for (const p of g.pieces.values()) for (const f of p.faces.values()) for (let i = 0; i < f.pos.length; i += 9) {
    const q = Array.from({ length: 9 }, (_, k) => f.pos[i + k]! + p.at[k % 3]! * SCALE * (k % 3 === 2 ? -1 : 1))
    const c = [0, 1, 2].map((k) => (q[k]! + q[k + 3]! + q[k + 6]!) / 3), r = Math.max(...[0, 3, 6].map((k) => Math.hypot(q[k]! - c[0]!, q[k + 1]! - c[1]!, q[k + 2]! - c[2]!)))
    tris.push([...c, r, ...q])
  }
  const done = new Map<string, number>(), buried = new Set<string>()
  for (const p of g.pieces.values()) for (const f of p.faces.values()) {
    if (f.skin.name.startsWith('glow')) continue
    const hidden: boolean[] = []
    for (let i = 0; i < f.pos.length; i += 3) {
      const o = [0, 1, 2].map((k) => f.pos[i + k]! + p.at[k]! * SCALE * (k === 2 ? -1 : 1) + f.nor[i + k]! * 0.006) as V3, n = f.nor.slice(i, i + 3) as V3
      const key = [...o, ...n].map((v) => v.toFixed(3)).join()
      let l = done.get(key)
      if (l === undefined) {
        const near = tris.filter((t) => Math.hypot(t[0]! - o[0], t[1]! - o[1], t[2]! - o[2]) < REACH + t[3]!)
        let open = 0, all = 0, within = 0
        for (const d of RAYS) {
          const w = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]
          if (w <= 0.08) continue
          let far = REACH, back = false
          for (const t of near) { const h = hit(o, d, t); if (Math.abs(h) < far) { far = Math.abs(h); back = h < 0 } }
          if (back) within += w
          all += w; open += w * (far / REACH)
        }
        const a = open / (all || 1)
        if (within > all * 0.8) buried.add(key)
        // Shade gathers low down as well, where less sky is seen.
        done.set(key, (l = (0.5 + 0.5 * a) * (0.92 + 0.08 * Math.min(1, o[1] / 1.2))))
      }
      hidden[i / 3] = buried.has(key)
      // A little warmth stays in the shadow.
      const rgb: RGB = [l ** 0.85, l, l ** 1.08]
      for (let k = 0; k < 3; k++) f.col[i + k]! *= rgb[k]!
    }
    // Faces wholly inside something else are never seen.
    const keep = hidden.map((_, i) => !(hidden[i - (i % 3)] && hidden[i - (i % 3) + 1] && hidden[i - (i % 3) + 2]))
    for (const list of ['pos', 'nor', 'col'] as const) f[list] = f[list].filter((_, i) => keep[Math.floor(i / 3)])
  }
}
/** Distance along d from o to a triangle, below 0 when seen from behind, or Infinity. */
function hit(o: V3, d: V3, t: number[]): number {
  const [ax, ay, az] = [t[4]!, t[5]!, t[6]!], ux = t[7]! - ax, uy = t[8]! - ay, uz = t[9]! - az, vx = t[10]! - ax, vy = t[11]! - ay, vz = t[12]! - az
  const px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx, det = ux * px + uy * py + uz * pz
  if (Math.abs(det) < 1e-12) return Infinity
  const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * px + sy * py + sz * pz) / det
  if (u < 0 || u > 1) return Infinity
  const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det
  if (v < 0 || u + v > 1) return Infinity
  const far = (vx * qx + vy * qy + vz * qz) / det
  return far > 0 ? (det > 0 ? far : -far) : Infinity
}
