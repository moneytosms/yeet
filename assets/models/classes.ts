// The six classes: smooth, chunky figures with elbows, ankles and hands that turn, all on the same joints.
// Drawn with the forge in its units (161 to 1.8 m): x right, y up, f forward. Each wears one joke with a straight face.
import { Forge, SCALE, skin, soften, type Detail, type P2, type Skin, type V3 } from '../forge.ts'
import type { RGB } from '../voxel.ts'

const U = 1.8 / 32 / SCALE
// Arms hang straight down in the file. pose.ts knows these lengths too.
const HIP = 13 * U, LEG = 2.6 * U, SHOULDER = 108, ARM = 34, ELBOW = SHOULDER - 27, FIST = ELBOW - 30, NECK = 23 * U, KNEE = 36, ANKLE = 10
type Side = 1 | -1
type Limb = (g: Forge, s: Side) => void
/** `top` is what sits loose on the head and swings, about the point `loose`. */
interface Figure { head(g: Forge): void; top(g: Forge): void; loose: V3; body(g: Forge): void; arm: Limb; fore: Limb; hand: Limb; thigh: Limb; shin: Limb; foot: Limb }

const S = (c: string | Parameters<typeof skin>[1], edge = 1.2, dim = 1) => skin('plain', c, 0.85, 0, edge, dim)
const team = skin('team', '#ece6db', 0.9, 0, 1.08), teamDark = skin('team', '#b9b2a6', 0.9, 0, 1.15)
const rubber = S('#3a3632', 1.4), linen = S('#f0e8d6', 1.04), steel = S('#8f9490', 1.35), chrome = S('#c9ccc5', 1.2), iron = S('#4a4e4b', 1.5), dark = S('#26201c', 1.2), white = S('#fbf5ea', 1.02)
// Eyes stay round however close: these two are never thinned.
const eye = S('#fcf6eb', 1), pupil = S('#27211d', 1)
const red = S('#cf4a35', 1.2), orange = S('#e0713c', 1.2), leather = S('#84583a', 1.3), strap = S('#4d4134', 1.35), lemon = S('#f4d35e', 1.12)
const glove = S('#6b5038', 1.2), hair = S('#4a3328', 1.25), leafA = S('#55793f', 1.2), leafB = S('#75964b', 1.15), leafC = S('#40613a', 1.2)

const rect = (f0: number, f1: number, y0: number, y1: number): P2[] => [[f0, y0], [f1, y0], [f1, y1], [f0, y1]]
/** A pillow-edged block: rounded in the side view and across. */
const pad = (g: Forge, f0: number, f1: number, y0: number, y1: number, w: number, s: Skin, o: { x?: number; bevel?: number; round?: number } = {}) => {
  const b = o.bevel ?? 1.6, r = o.round ?? b
  g.plate(r > 1.3 && g.d ? soften(rect(f0, f1, y0, y1), r * 1.5, g.d === 2 && r > 2 ? 3 : 1) : rect(f0, f1, y0, y1), w, s, { ...o, bevel: b })
}
/** A tube with only as many bends and sides as this distance can show. */
const tube = (g: Forge, points: V3[], radii: number[], s: Skin, o: { wide?: number[]; n?: number; blunt?: boolean; up?: V3 } = {}) => {
  if (g.d === 0 && points.length > 2) { const m = radii[radii.length >> 1]!; points = [points[0]!, points[points.length - 1]!]; radii = [m, m]; o = { ...o, wide: o.wide && [o.wide[o.wide.length >> 1]!] } }
  const fat = Math.max(...radii)
  g.sweep(points, radii, s, { ...o, steps: g.d === 2 && points.length > 2 && fat > 3.1 ? 2 : 1, n: Math.min(o.n ?? 99, g.sides(fat)), blunt: o.blunt || !g.d || (g.d === 1 && fat < 4) || (g.d === 2 && fat < 1.3) })
}
/** Turned about an upright axis: heights and radii, closed at both ends. */
const spun = (g: Forge, at: V3, profile: P2[], s: Skin) => {
  g.turn([[profile[0]![0], 0], ...profile, [profile[profile.length - 1]![0], 0]], at[1], s, { x: at[0], up: at[2], n: g.sides(Math.max(...profile.map((q) => q[1]))) })
}
/** A four-cornered sheet of the medic's cone, seen from outside (1), inside (-1) or above (0). */
const panel = (g: Forge, c: V3[], s: Skin, way: number) => g.face(c, c.map((v): V3 => { const r = Math.hypot(v[0], v[2]); return way ? [v[0] * way, -0.6 * r * way, v[2] * way] : [0, 1, 0] }), s)
const at = (s: Side, x: number, y: number, f: number): V3 => [s * x, y, f]

// ---------- shared anatomy ----------

interface Look { skin: Skin; brow: Skin; wide?: number; mouth?: 'smile' | 'flat' | 'none'; nose?: number; hair?: Skin }
const HY = NECK + 20
/** An egg of a head: big eyes with glints, a button nose, ears, brows and a mouth. */
function face(g: Forge, o: Look) {
  const w = o.wide ?? 1
  g.sweep([[0, NECK - 4, -1], [0, NECK + 7, -1]], [9.5, 9.5], o.skin, { blunt: true, steps: 1, n: g.sides(9) })
  g.sweep([[0, NECK + 11, 1], [0, HY - 3, 1], [0, HY + 6, 0], [0, HY + 10, -0.6]], [14.6, 18.4, 18, 16.4], o.skin, { n: g.sides(18), steps: g.d === 2 ? 2 : 1, wide: [1.08 * w, 1.07 * w, 1.05 * w, 1.03 * w] })
  // Hair fits the back of the head like a cap, so nobody has a face there
  if (o.hair) g.ball([0, HY + 0.5, -4.6], 19.8 * w, 17, 16.6, o.hair)
  for (const s of [-1, 1] as const) {
    g.ball(at(s, 8 * w, HY, 15.4), 5.6, 6.8, 4, eye, g.d === 2 ? 12 : undefined)
    g.ball(at(s, 7.4 * w, HY - 0.3, 18.2), 3, 4.2, 1.9, pupil, g.d === 2 ? 10 : undefined)
    if (g.d === 2) {
      g.ball(at(s, 6.2 * w, HY + 1.6, 19.9), 1, 1.2, 0.5, eye, 6)
      g.ball(at(s, 19.4 * w, HY - 1, -1), 2.8, 5.2, 4, o.skin)
      tube(g, [at(s, 3.6 * w, HY + 8.4, 17.8), at(s, 8.4 * w, HY + 10.2, 17), at(s, 13 * w, HY + 8, 14)], [1.5, 2, 1.3], o.brow)
    }
  }
  const n = o.nose ?? 1
  if (g.d) g.ball([0, HY - 5.4, 18.8], 3.7 * n, 3.3 * n, 3.7 * n, o.skin)
  if (g.d === 2 && o.mouth !== 'none') tube(g, o.mouth === 'flat' ? [[-3.6, HY - 11.4, 17.6], [3.6, HY - 11, 17.6]] : [[-4.8, HY - 10, 17.2], [0, HY - 12, 17.7], [5.2, HY - 9, 16.8]], [0.9, 1.06, 0.9], S('#7a3b30'))
}
/** Chest and belly in one soft shape, a little narrower at the belt. */
function torso(g: Forge, cloth: Skin, o: { w?: number; r?: number; belt?: Skin; low?: Skin } = {}) {
  const w = o.w ?? 1, r = o.r ?? 1, n = g.sides(23)
  g.sweep([[0, HIP + 2, 0], [0, HIP + 12, 0.6], [0, HIP + 26, 1.2], [0, HIP + 37, 0], [0, HIP + 45, -1]], [14.6 * r, 15 * r, 16.4 * r, 14.8 * r, 9.4 * r], cloth, { n, steps: g.d === 2 ? 2 : 1, wide: [1.5 * w, 1.46 * w, 1.5 * w, 1.52 * w, 1.42 * w], blunt: !g.d })
  g.sweep([[0, HIP - 3, 0], [0, HIP + 6, 0.3]], [15 * r, 15.6 * r], o.low ?? cloth, { n, steps: 1, wide: [1.44 * w, 1.5 * w] })
  if (o.belt && g.d) {
    spun2(g, HIP + 4, HIP + 9.6, 16 * r, 1.5 * w, o.belt)
    pad(g, 14.8 * r, 18 * r, HIP + 3, HIP + 10.6, 9, chrome, { bevel: 0.9 })
  }
}
/** A flat oval band round the waist. */
const spun2 = (g: Forge, y0: number, y1: number, r: number, wide: number, s: Skin, f = 0.5) => g.sweep([[0, y0, f], [0, y1, f]], [r, r], s, { n: g.sides(23), steps: 1, wide: [wide], blunt: true })
/** Upper arm: a round shoulder down to the elbow. Everything on it is written `down` from the shoulder. */
function upper(g: Forge, s: Side, cloth: Skin, k = 1, o: { bare?: Skin; to?: number; cuff?: Skin } = {}) {
  const x = ARM, d = (y: number, f = 0): V3 => at(s, x, SHOULDER - y, f)
  if (o.bare && g.d) tube(g, [d(8), d(27)], [7.6 * k, 7 * k], o.bare)
  tube(g, [d(1), d(12), d(o.to ?? 27)], [11.4 * k, 10 * k, (o.to ? 9.6 : 8.8) * k], cloth)
  if (o.cuff && g.d) tube(g, [d((o.to ?? 20) - 3), d((o.to ?? 20) + 2)], [10.3 * k, 10.2 * k], o.cuff, { blunt: true })
}
/** Forearm from the elbow, sleeved down to `to`, bare or gloved below. */
function lower(g: Forge, s: Side, cloth: Skin, bare: Skin, o: { k?: number; to?: number; cuff?: Skin } = {}) {
  const k = o.k ?? 1, to = o.to ?? 12, d = (y: number): V3 => at(s, ARM, ELBOW - y, 0)
  if (!g.d) { tube(g, [d(0), d(23)], [8 * k, 6.6 * k], cloth); return }
  tube(g, [d(0), d(12), d(25)], [7.4 * k, 6.9 * k, 5.6 * k], bare)
  if (to > 0) tube(g, [d(0), d(to * 0.5), d(to)], [8.9 * k, 8.8 * k, 8.4 * k], cloth)
  if (o.cuff) tube(g, [d(to - 2), d(to + 2.6)], [9.3 * k, 9.2 * k], o.cuff, { blunt: true })
}
/** A fist closed round a bar that runs forward through its middle: palm outside, fingers under and up the inside, thumb across. */
function fist(g: Forge, s: Side, m: Skin, k = 1, cuff?: Skin) {
  const h = (dx: number, dy: number, f: number): V3 => [s * (ARM + dx * k), FIST + dy * k, f * k]
  if (!g.d) { g.ball(h(0, 0, 0), 7.6 * k, 7.6 * k, 8.4 * k, m); return }
  tube(g, [h(0.6, 9.5, 0), h(1.4, 4, 0)], [6.1 * k, 6.6 * k], m)
  if (cuff) tube(g, [h(0.3, 12.4, 0), h(0.5, 8.8, 0)], [7.5 * k, 7.8 * k], cuff, { blunt: true })
  g.ball(h(2.4, 0.2, 0), 5.4 * k, 6.8 * k, 8.6 * k, m)
  if (g.d === 1) { g.ball(h(-1, -3, 0), 5.6 * k, 4.6 * k, 8 * k, m); return }
  for (let i = 0; i < 4; i++) { const f = 6.5 - i * 4.3, r = i === 3 ? 0.9 : 1; tube(g, [h(5.2, -4.6, f), h(-0.6, -7.6 * r, f), h(-5.4, -4, f)], [2.7 * k * r, 2.7 * k * r, 2.3 * k * r], m, { n: 6 }) }
  tube(g, [h(1, 5.4, 6.6), h(-4.6, 3.6, 8), h(-6.4, -0.6, 6.4)], [2.9 * k, 2.8 * k, 2.4 * k], m, { n: 6 })
}
function thigh(g: Forge, s: Side, cloth: Skin, k = 1, to = KNEE) {
  tube(g, [at(s, LEG - 1, HIP + 1, 0), at(s, LEG, HIP - 12, 0.8), at(s, LEG, to, 0.4)], [12.6 * k, 11.6 * k, 9 * k], cloth)
}
function calf(g: Forge, s: Side, cloth: Skin, k = 1) {
  tube(g, [at(s, LEG, KNEE, 0.4), at(s, LEG, KNEE - 12, -0.8), at(s, LEG, ANKLE, -0.6)], [9.2 * k, 9 * k, 7 * k], cloth)
}
/** A round-toed boot with a thick sole, turning at the ankle. */
function boot(g: Forge, s: Side, m: Skin, o: { sole?: Skin; lace?: Skin; high?: number; k?: number; toe?: Skin } = {}) {
  const k = o.k ?? 1, x = s * LEG, high = o.high ?? 20
  if (g.d) {
    tube(g, [[x, high, -0.8], [x, 7, -1]], [8.9 * k, 8.4 * k], m)
    tube(g, [[x, high - 2, -0.8], [x, high + 1.6, -0.8]], [9.7 * k, 9.8 * k], o.lace ?? o.sole ?? rubber, { blunt: true })
  }
  tube(g, [[x, 8.2, -5], [x, 8.6, 3], [x, 7, 11]], [7.8 * k, 8.4 * k, 6.6 * k], m, { wide: [1.05, 1.06, 1.24] })
  if (o.toe) g.ball([x, 7, 11.4], 8.9 * k, 6.9 * k, 7.4 * k, o.toe)
  const plan: P2[] = [[-12.4, -6.6], [-4, -7], [10, -9.4], [18.6, -7.4], [18.6, 7.4], [10, 9.4], [-4, 7], [-12.4, 6.6]]
  g.plate((g.d ? soften(plan, 5, g.d === 2 ? 3 : 1) : plan).map(([f, y]): P2 => [f, y * k]), 4.6, o.sole ?? rubber, { x, flat: 2.3, bevel: 1.3 })
  if (g.d === 2) for (let i = 0; i < 2; i++) tube(g, [[x - 4.4 * k, 15.2 - i * 2.4, 5.6 + i * 3.4], [x, 16.4 - i * 2.2, 6.6 + i * 3.4], [x + 4.4 * k, 15.2 - i * 2.4, 5.6 + i * 3.4]], [1.06, 1.1, 1.06], o.lace ?? linen, { n: 5 })
}
const kneePad = (g: Forge, s: Side, m: Skin) => { if (g.d) g.ball(at(s, LEG, KNEE - 0.6, 5), 7.8, 8, 7, m) }
const pocket = (g: Forge, x: number, y: number, f: number, m: Skin, flap: Skin = m) => { pad(g, f - 1, f + 4.4, y, y + 9, 9, m, { x, bevel: 1.5 }); if (g.d === 2) pad(g, f, f + 5.4, y + 5.6, y + 10, 9.8, flap, { x, bevel: 1.2 }) }

function build(name: string, f: Figure, d: Detail): Forge {
  const g = new Forge(name, d)
  g.sides = (r) => d === 2 ? (r > 16 ? 18 : r > 10 ? 14 : r > 7 ? 11 : r > 4 ? 9 : r > 2.2 ? 6 : r > 1.2 ? 5 : 4) : d === 1 ? (r > 16 ? 11 : r > 10 ? 9 : r > 6 ? 7 : r > 3 ? 5 : 3) : r > 12 ? 7 : r > 6 ? 5 : 3
  // Far off the small joints are part of the bigger ones: the nodes stay, empty.
  const put = (part: string, at: V3, parent: string, draw: () => void) => { g.part(part, at, parent); if (d === 0) { const a = g.pieces.get(parent)!; g.part(parent, a.at, a.parent) } draw() }
  g.part('body', [0, HIP, 0]); f.body(g)
  g.part('head', [0, NECK, 0], 'body'); f.head(g)
  put('top', f.loose, 'head', () => f.top(g))
  for (const s of [-1, 1] as const) {
    const side = s > 0 ? 'r' : 'l'
    g.part(`arm_${side}`, [s * ARM, SHOULDER, 0], 'body'); f.arm(g, s)
    g.part(`fore_${side}`, [s * ARM, ELBOW, 0], `arm_${side}`); f.fore(g, s)
    put(`hand_${side}`, [s * ARM, FIST, 0], `fore_${side}`, () => f.hand(g, s))
    g.part(`leg_${side}`, [s * LEG, HIP, 0]); f.thigh(g, s)
    g.part(`shin_${side}`, [s * LEG, KNEE, 0], `leg_${side}`); f.shin(g, s)
    put(`foot_${side}`, [s * LEG, ANKLE, 0], `shin_${side}`, () => f.foot(g, s))
  }
  occlude(g, false)
  g.slim([0.02, 0.009, 0.0065][d]!, [eye, pupil])
  occlude(g, true)
  return g
}

// ---------- trooper: a duck on duty, in a party hat ----------

const khaki = S('#a08f72', 1.2), olive = S('#6d7452', 1.25), vest = S('#626a4e', 1.25), pouch = S('#8a855c', 1.2), skinA = S('#d09a74', 1.05)
const BRIM = HY + 6, DUCK = BRIM + 23
const trooper: Figure = {
  thigh(g, s) {
    thigh(g, s, khaki)
    if (!g.d) return
    tube(g, [at(s, LEG, HIP - 13, 0.8), at(s, LEG, HIP - 16.6, 0.8)], [12.3, 12.1], strap, { blunt: true })
    if (s > 0) pad(g, -5, 6, HIP - 24, HIP - 8, 5, leather, { x: LEG + 12, bevel: 1.6 }); else pocket(g, -LEG - 11, HIP - 24, -3, pouch)
  },
  shin(g, s) { calf(g, s, khaki); kneePad(g, s, olive) },
  foot(g, s) { boot(g, s, leather, { lace: linen }) },
  arm(g, s) {
    upper(g, s, team)
    if (g.d) g.ball(at(s, ARM + 1.6, SHOULDER - 0.4, 0), 12, 10.4, 12.4, olive)
    if (g.d === 2) for (const y of [-3, 1.4]) tube(g, [at(s, ARM + 11.6, SHOULDER + y, 6), at(s, ARM + 13.6, SHOULDER + y, 0), at(s, ARM + 11.6, SHOULDER + y, -6)], [1, 1.1, 1], linen, { n: 5 })
  },
  fore(g, s) { lower(g, s, team, skinA, { cuff: teamDark, to: 11 }) },
  hand(g, s) { fist(g, s, glove, 1, leather) },
  body(g) {
    torso(g, team, { belt: strap, low: khaki })
    if (g.d) g.sweep([[0, HIP + 13, 1], [0, HIP + 25, 1.6], [0, HIP + 34, 0.6]], [16.6, 17.9, 16.4], vest, { n: g.sides(23), steps: g.d === 2 ? 3 : 1, wide: [1.44, 1.45, 1.4], blunt: true })
    if (g.d === 2) for (const x of [-14, 14]) pocket(g, x, HIP + 12, 14.6, pouch, olive)
    // Bandolier of party poppers
    if (g.d === 2) {
      tube(g, [[-21, HIP + 39, 10], [-8, HIP + 33, 18.4], [6, HIP + 27.6, 19.6], [21, HIP + 21, 12.6]], [2, 2, 2, 2], strap, { n: 7 })
      ;[red, lemon, linen].forEach((m, i) => { const x = -11 + i * 9, y = HIP + 34.6 - i * 3.6, f = 18.6 + (i ? 1.8 : 0); tube(g, [[x, y - 5, f], [x, y + 3, f]], [3, 1.9], m, { n: 9, blunt: true }); g.ball([x, y - 5, f], 3, 1.6, 3, m); tube(g, [[x, y + 3, f], [x + 0.6, y + 6.6, f + 0.6]], [0.6, 0.6], linen, { n: 4 }) })
      tube(g, [[-14, NECK - 3, 2], [0, NECK - 6, 12], [14, NECK - 3, 2]], [4.4, 5, 4.4], teamDark)
    }
    // The field pack is gift wrapped, ribbon and all
    pad(g, -39, -15, HIP + 2, HIP + 41, 43, S('#ead9b4', 1.06), { bevel: 3.6 })
    pad(g, -39.9, -14, HIP + 1.2, HIP + 41.8, 7.4, team, { bevel: 1, round: 3.6 }); if (g.d) pad(g, -39.7, -15, HIP + 17.6, HIP + 25, 44.4, team, { bevel: 3.4, round: 1 })
    if (g.d) for (const s of [-1, 1] as const) tube(g, [[0, HIP + 43, -27], at(s, 9, HIP + 53, -27), at(s, 17, HIP + 48, -27), at(s, 9, HIP + 42.4, -27), [0, HIP + 43, -27]], [2, 4.4, 4.8, 3.8, 2], team, { n: 9 })
    if (g.d) g.ball([0, HIP + 45, -27], 4.6, 4, 5, teamDark)
  },
  head(g) {
    face(g, { skin: skinA, brow: hair, mouth: 'none', hair })
    if (g.d === 2) tube(g, [[-19.6, HY + 4, 3], [-15.6, NECK + 7, 9], [0, NECK + 3, 14.6], [15.6, NECK + 7, 9], [19.6, HY + 4, 3]], [1.1, 1.1, 1.4, 1.1, 1.1], strap, { n: 6 })
    // Party blower, held like a cigar
    if (g.d) { tube(g, [[3, HY - 11, 15], [7, HY - 10, 25]], [1.7, 1.9], linen, { n: 8 }); tube(g, [[7, HY - 10, 25], [10, HY - 9, 32]], [2.4, 2.9], red, { n: 9, blunt: true }) }
    // Helmet with a rolled rim and a dark band
    spun(g, [0, BRIM, -1], g.d ? [[0, 22.9], [7, 22], [13, 19], [18, 13.4], [21, 6.4]] : [[0, 22.9], [9, 21.4], [20, 8]], olive)
    if (g.d) { spun(g, [0, BRIM - 2.6, -0.6], [[0, 24.6], [1.2, 25.6], [2.8, 25.4], [4, 23]], olive); if (g.d === 2) spun(g, [0, BRIM + 2.8, -1], [[0, 23], [0.6, 23.4], [4, 23], [4.6, 22.4]], teamDark) }
  },
  loose: [0, BRIM + 20, -1],
  // The duck has seen things. It still came dressed for the occasion
  top(g) {
    const D = DUCK
    g.sweep([[0, D + 1, -11], [0, D, -4], [0, D + 0.6, 4], [0, D + 2, 9]], [6, 10.4, 9.4, 5], lemon, { n: g.sides(12), steps: g.d === 2 ? 2 : 1, wide: [1, 1.04, 1.02] })
    if (g.d) {
      tube(g, [[0, D + 2, -13], [0, D + 9, -20]], [4.6, 1.4], lemon)
      g.ball([0, D + 12.4, 4], 8.2, 7.8, 8.2, lemon)
      tube(g, [[0, D + 11, 10], [0, D + 10, 14.4], [0, D + 11, 18]], [2.4, 1.9, 1.3], orange, { wide: [1.7, 2.2, 2.4], n: 9 })
      for (const s of [-1, 1] as const) { g.ball(at(s, 5, D + 14.6, 9.6), 1.8, 2.3, 1.4, dark); if (g.d === 2) { g.ball(at(s, 5.4, D + 15.6, 10.8), 0.6, 0.7, 0.4, white); tube(g, [at(s, 9.4, D + 1, 1), at(s, 10.8, D + 0.6, -4), at(s, 9.6, D + 3.4, -10.6)], [4, 4.6, 1.6], S('#ebc54c', 1.1), { wide: [0.6] }) } }
    } else g.ball([0, D + 12, 6], 8, 8, 8, lemon)
    // Hat, striped in team colours
    const H = D + 18.6
    if (g.d === 2) for (const [y, r0, r1, m] of [[0, 6, 4.4, team], [5, 4.4, 2.8, linen], [10, 2.8, 1.3, team], [15, 1.3, 0.5, linen]] as [number, number, number, Skin][]) tube(g, [[0, H + y * 0.9, 3 - y * 0.08], [0, H + (y + 5) * 0.9, 3 - (y + 5) * 0.08]], [r0, r1], m, { n: 12, blunt: true })
    else tube(g, [[0, H, 3], [0, H + 18, 1.4]], [6, 1], team, { blunt: true })
    if (g.d) g.ball([0, H + 19, 1.2], 3.1, 3.1, 3.1, red)
  },
}

// ---------- scout: water wings, goggles, flippers ----------

const skinB = S('#daa47c', 1.05)
const scout: Figure = {
  thigh(g, s) {
    if (g.d) thigh(g, s, skinB, 0.86)
    tube(g, [at(s, LEG - 1, HIP + 2, 0), at(s, LEG, KNEE + 11, 0.6)], [12.8, 12.6], team, { blunt: !g.d })
    if (g.d === 2) tube(g, [at(s, LEG, KNEE + 8, 0.6), at(s, LEG, KNEE + 11.6, 0.6)], [13.1, 13.3], linen, { blunt: true })
  },
  shin(g, s) {
    calf(g, s, skinB, 0.88)
    if (g.d) { tube(g, [at(s, LEG, 27, -0.8), at(s, LEG, 11, -0.8)], [8.8, 7.6], linen, { blunt: true }); for (const y of [23, 17]) tube(g, [at(s, LEG, y + 1.8, -0.8), at(s, LEG, y - 1.8, -0.8)], [9 - (23 - y) * 0.05, 8.9 - (23 - y) * 0.05], team, { blunt: true }) }
  },
  foot(g, s) { boot(g, s, orange, { sole: linen, lace: linen, high: 13, k: 0.92 }) },
  arm(g, s) {
    upper(g, s, skinB, 0.84)
    // Water wing: two fat rings and a valve
    const wing = (y: number): V3 => at(s, ARM, SHOULDER - y, 0)
    if (g.d) { for (const y of [9, 18.6]) tube(g, [wing(y - 2), wing(y + 2)], [13.6, 13.6], team); if (g.d === 2) tube(g, [at(s, ARM + 13, SHOULDER - 9, 3), at(s, ARM + 18, SHOULDER - 8, 4)], [1.9, 1.6], linen, { n: 8 }) } else tube(g, [wing(4), wing(24)], [13.6, 13.6], team)
  },
  fore(g, s) { lower(g, s, skinB, skinB, { k: 0.92, to: 0 }); if (g.d === 2) tube(g, [at(s, ARM, FIST + 15.6, 0), at(s, ARM, FIST + 10.4, 0)], [7.2, 7], team, { blunt: true }) },
  hand(g, s) { fist(g, s, skinB, 0.96) },
  body(g) {
    torso(g, team, { r: 0.92, low: team })
    if (g.d) spun2(g, HIP + 4, HIP + 8, 14.6, 1.52, linen)
    // Race number, whistle on a cord
    pad(g, 12, 16.6, HIP + 13, HIP + 34, 25, white, { bevel: 1.2, round: 2 })
    if (g.d === 2) {
      for (const x of [-5.6, 5.6]) tube(g, [[x - 3.4, HIP + 29, 16.8], [x + 2, HIP + 30, 16.8], [x + 3, HIP + 25.6, 16.8], [x - 3.4, HIP + 18, 16.8], [x + 3.6, HIP + 18, 16.8]], [1.2, 1.2, 1.2, 1.2, 1.2], red, { n: 5 })
      tube(g, [[-10, NECK - 2, 8], [0, HIP + 37, 17], [10, NECK - 2, 8]], [0.9, 0.9, 0.9], strap, { n: 5 }); tube(g, [[-3, HIP + 36, 18], [3, HIP + 36, 18]], [2.6, 1.8], lemon, { n: 9 })
    }
    // Flippers crossed on the back like a pair of swords
    for (const s of [-1, 1] as const) {
      const p2 = (t: number): V3 => [s * (-20 + t * 44), HIP - 10 + t * 74, -19 - (s > 0 ? 3.4 : 0)]
      if (g.d) { tube(g, [p2(0), p2(0.16), p2(0.34)], [4.8, 5.6, 5], rubber); tube(g, [p2(0.32), p2(0.6), p2(1)], [2.6, 2.2, 1.6], orange, { wide: [2.4, 4.2, 6.6], n: 12, up: [0, 0, 1] }); if (g.d === 2) for (const e of [-1, 0, 1]) tube(g, [[p2(0.4)[0] + e * 4, p2(0.4)[1] - e * s * 2.4, p2(0)[2]], [p2(1)[0] + e * 8, p2(1)[1] - e * s * 4.8, p2(0)[2]]], [2.6, 1.9], S('#ee8a52', 1.1), { n: 6 }) }
      else tube(g, [p2(0.1), p2(1)], [2, 2], orange, { wide: [4] })
    }
    if (g.d) { pad(g, -20, -13, HIP + 20, HIP + 27, 40, strap, { bevel: 1.4 }); pad(g, -29, -24, HIP + 18, HIP + 29, 12, strap, { bevel: 1.6 }) }
  },
  head(g) {
    face(g, { skin: skinB, brow: hair, mouth: 'none' })
    // Swim cap, tight, with a stripe
    g.sweep([[0, HY + 4.6, -2.2], [0, HY + 12, -1.6]], [20.6, 18.6], team, { n: g.sides(21), steps: g.d === 2 ? 3 : 1 })
    g.ball([0, HY + 4, -5], 20.4, 13, 17, team)
    if (g.d) tube(g, [[0, HY + 9, 18], [0, HY + 20.6, 12.4], [0, HY + 26.6, -1.6], [0, HY + 20.6, -15.6], [0, HY + 8, -21.4]], [1.3, 1.3, 1.3, 1.3, 1.3], linen, { wide: [2.8], n: 8, up: [1, 0, 0] })
    // Goggles, one size too large
    const lens = S('#79c4b8', 1.1)
    for (const s of [-1, 1] as const) {
      if (g.d) g.turn([[12, 9], [13, 10.4], [21, 11], [23.4, 10.8], [24.4, 9.6], [24, 8]], HY + 1, rubber, { x: s * 10.4, n: g.sides(17) })
      g.ball(at(s, 10.4, HY + 1, 21), 8.8, 8.8, 3.6, lens)
      if (g.d === 2) { g.ball(at(s, 8.6, HY + 0.2, 24.1), 2.9, 3.8, 0.9, dark); g.ball(at(s, 13, HY + 4.6, 23.8), 1.9, 1.5, 0.7, white) }
    }
    if (g.d) tube(g, [[-20, HY + 1, 12], [-22.4, HY + 2, -3], [-13, HY + 3, -19.4], [0, HY + 3.4, -23], [13, HY + 3, -19.4], [22.4, HY + 2, -3], [20, HY + 1, 12]], [1.6, 1.6, 1.6, 1.6, 1.6, 1.6, 1.6], rubber, { wide: [0.8], n: 7 })
    if (g.d === 2) tube(g, [[-4.4, HY - 5.6, 21.4], [4.4, HY - 5.6, 21.4]], [1.5, 1.5], linen, { n: 7 })
  },
  loose: [22, HY - 9, 9],
  top(g) {
    tube(g, g.d ? [[1, HY - 11.6, 17], [14, HY - 14, 16.4], [24, HY - 8, 9], [26, HY + 12, 3], [26, HY + 32, 0]] : [[25, HY - 10, 6], [25, HY + 32, 0]], [2.6, 2.8, 3, 3, 3], orange, { n: 10 })
    if (g.d === 2) tube(g, [[26, HY + 25, 1], [26, HY + 30, 0.4]], [3.8, 3.8], linen, { blunt: true })
  },
}

// ---------- sniper: a pot plant that breathes ----------

const skinC = S('#96633f', 1.08), clay = S('#c96f47', 1.2), soil = S('#4a3529', 1.2), moss = S('#77604a', 1.2)
/** A pointed leaf with a fold down the middle. */
function leaf(g: Forge, from: V3, to: V3, w: number, m: Skin) {
  const mid = from.map((v, i) => v + (to[i]! - v) * 0.45) as V3
  tube(g, [from, [mid[0], mid[1] + w * 0.25, mid[2]], to], [w * 0.1, w * 0.22, 0.12], m, { wide: [2, 2.8, 1.4], n: 6, blunt: true })
}
/** A clipped bush: puffs of leaf that flow into one another, lighter towards the sky. */
function bush(g: Forge, puffs: [number, number, number, number][]) {
  for (const [x, y, f, r] of puffs) g.ball([x, HY + y, f], r, r * 0.92, r, y > 22 ? leafB : y > 8 ? S('#64874a', 1.1) : leafA, g.d === 2 ? 13 : undefined)
}
const sniper: Figure = {
  thigh(g, s) { thigh(g, s, moss) },
  shin(g, s) { calf(g, s, moss); kneePad(g, s, S('#94785a', 1.2)) },
  foot(g, s) { boot(g, s, S('#7a6450', 1.25), { lace: leafA, high: 17 }); if (g.d === 2) { leaf(g, at(s, LEG + 8, 18, 2), at(s, LEG + 17, 27, 5), 10, leafA); leaf(g, at(s, LEG + 7, 18, -4), at(s, LEG + 14, 30, -9), 9, leafB) } },
  arm(g, s) {
    upper(g, s, team)
    if (g.d === 2) for (const [a, b, m] of [[[4, 6, 6], [18, -4, 12], leafA], [[4, 8, -2], [21, 3, -4], leafB], [[3, 7, -6], [14, -6, -14], leafC], [[0, 10, 2], [9, 19, 6], leafB]] as [V3, V3, Skin][]) leaf(g, at(s, ARM + a[0], SHOULDER + a[1], a[2]), at(s, ARM + b[0], SHOULDER + b[1], b[2]), 14, m)
  },
  fore(g, s) { lower(g, s, team, skinC, { cuff: teamDark, to: 13 }) },
  hand(g, s) { fist(g, s, glove, 1, leafC) },
  body(g) {
    torso(g, team, { r: 0.98 })
    if (g.d === 2) for (const s of [-1, 1] as const) tube(g, [at(s, 10, HIP + 47, 4), at(s, 12, HIP + 36, 15), at(s, 12, HIP + 18, 16.6)], [2, 2, 2], leather, { wide: [1.6], n: 7 })
    // Terracotta pot with a rolled rim, and soil to the brim
    spun(g, [0, HIP - 14, 0], g.d ? [[0, 21], [1.4, 24], [5, 25.6], [25, 32.6]] : [[0, 24], [25, 33]], clay)
    spun(g, [0, HIP + 9.6, 0], g.d ? [[0, 33.4], [1, 35.6], [3, 36.8], [7, 37], [9.4, 36], [10, 33.6]] : [[0, 36], [10, 36]], clay)
    if (g.d) spun(g, [0, HIP + 18.8, 0], [[0, 34], [1.2, 32]], soil)
    for (let i = 0; i < (g.d === 2 ? 9 : 0); i++) { const a = i * 0.698 + 0.2, c = Math.cos(a), q = Math.sin(a); leaf(g, [c * 29, HIP + 19, q * 29], [c * 44, HIP + 27 + (i % 3) * 4, q * 44], 14, [leafA, leafB, leafC][i % 3]!) }
    // Garden centre price tag, still on
    if (g.d) { pad(g, 37, 38.8, HIP - 10, HIP + 8, 15, linen, { x: 10, bevel: 0.6, round: 2.4 }); if (g.d === 2) { tube(g, [[10, HIP + 6, 38], [8, HIP + 16, 37.4]], [0.7, 0.7], strap, { n: 4 }); for (const y of [-6, -1]) tube(g, [[5.4, HIP + y, 39], [14, HIP + y, 39]], [1, 1], red, { n: 5 }) } }
    // Leaves down the back, tied with a ribbon
    if (g.d) for (let i = 0; i < (g.d === 2 ? 6 : 3); i++) { const x = (i % 3 - 1) * 15, y = HIP + 44 - Math.floor(i / 3) * 10; leaf(g, [x * 0.6, y, -13], [x * 1.4, y - 9, -32 + Math.abs(x) * 0.3], 19, [leafB, leafA, leafC][(i * 2) % 3]!) }
    if (g.d === 2) for (const s of [-1, 1] as const) { tube(g, [[0, HIP + 32, -30], at(s, 9, HIP + 38, -30), at(s, 14, HIP + 32, -30), [0, HIP + 32, -30]], [1.8, 3.4, 3.4, 1.8], team, { n: 8 }); tube(g, [[0, HIP + 32, -30], at(s, 6, HIP + 17, -31)], [2, 2.4], teamDark, { n: 7 }) }
  },
  head(g) {
    face(g, { skin: skinC, brow: leafC, mouth: 'flat' })
    // A bush with a letterbox to see through
    const puffs: [number, number, number, number][] = [[0, 25, -4, 24], [-19, 15, 0, 17], [19, 16, 0, 17], [-13, 3, -14, 18], [14, 3, -14, 18], [-22, -4, -1, 12], [22, -4, -1, 12], [0, 20, 11, 17], [0, -5, -16, 15]]
    bush(g, g.d === 2 ? puffs : g.d === 1 ? puffs.slice(0, 7) : [puffs[0]!, [-15, 8, -5, 19], [15, 8, -5, 19]])
    if (g.d === 2) {
      // Sprigs break the outline, blossoms dot it
      for (let i = 0; i < 7; i++) { const a = i * 2.4 + 0.4, h = -0.3 + (i / 7) * 1.4, c = Math.cos(a) * Math.cos(h), q = Math.sin(a) * Math.cos(h), k = 30; if (q > 0.5 && h < 0.45) continue; leaf(g, [c * k * 0.9, HY + 13 + Math.sin(h) * 24, q * k * 0.8 - 2], [c * (k + 9), HY + 18 + Math.sin(h) * 34, q * (k + 7) - 2], 12, i % 3 ? leafB : leafA) }
      for (const [x, y, f] of [[-27, 25, 8], [26, 27, 6], [7, 21, 28], [-29, 4, -9], [16, 8, -31], [-9, 36, 14]] as V3[]) g.ball([x, HY + y, f], 3.4, 3.4, 3.4, red)
    }
  },
  loose: [0, HY + 40, -2],
  top(g) {
    // One branch nobody clipped, and a robin who has not noticed
    const twig = S('#8d745a', 1.2), R = HY + 46, brown = S('#96785a', 1.1)
    if (g.d) { tube(g, [[10, HY + 36, 0], [28, HY + 46, 2], [40, HY + 45, 3]], [2.2, 1.7, 1], twig, { n: 7 }); for (const [x, y] of [[43, 52], [36, 38], [49, 43]] as const) leaf(g, [35, HY + 45.6, 2], [x, HY + y, 6], 13, leafB) }
    if (g.d) {
      tube(g, [[-7, R - 1, 4], [0, R - 3, 10], [7, R - 1, 4], [0, R - 2, -5], [-7, R - 1, 4]], [2.2, 2.2, 2.2, 2.2, 2.2], S('#a88a5c', 1.2), { n: 7 })
      g.ball([0, R + 5.6, 1], 6.8, 6.4, 8.4, brown); g.ball([0, R + 5, 4.6], 5.8, 5.4, 5.6, orange); g.ball([0, R + 12.8, 5], 5.6, 5.3, 5.6, brown); g.ball([0, R + 11.4, 7.4], 4.4, 4, 3.6, orange)
      tube(g, [[0, R + 12, 10], [0, R + 11.4, 14.4]], [1.5, 0.3], iron, { n: 6 }); if (g.d === 2) { for (const s of [-1, 1] as const) g.ball(at(s, 3.6, R + 14, 8.6), 1.1, 1.3, 0.9, dark); tube(g, [[0, R + 6, -6], [0, R + 10, -15]], [2.2, 1.2], S('#7a6046'), { wide: [1.8], n: 7 }) }
    } else g.ball([0, R + 7, 3], 6, 9, 7, orange)
  },
}

// ---------- heavy: the fridge, with a bowler hat ----------

const skinD = S('#e6b18d', 1.05), ginger = S('#b5633a', 1.2), enamel = S('#ebe4d3', 1.06), wool = S('#7a6c59', 1.2)
const BOWL = HY + 13.4
const heavy: Figure = {
  thigh(g, s) { thigh(g, s, wool, 1.02) },
  shin(g, s) { calf(g, s, wool, 1.08); kneePad(g, s, steel) },
  foot(g, s) { boot(g, s, leather, { lace: strap, toe: steel, high: 19, k: 1.1 }) },
  arm(g, s) { upper(g, s, team, 1.18) },
  fore(g, s) { lower(g, s, team, skinD, { k: 1.16, to: 7, cuff: teamDark }) },
  hand(g, s) { fist(g, s, S('#d3654a', 1.15), 1.14, linen) },
  body(g) {
    // Cabinet: cream below, team coloured freezer above, doors standing proud with dark seals
    const w = 62
    pad(g, -28, 17, HIP - 17, HIP + 31, w, enamel, { bevel: 5 }); pad(g, -28, 17, HIP + 31.8, HIP + 53, w, team, { bevel: 5 })
    if (g.d) {
      pad(g, 14, 18.8, HIP - 13, HIP + 49, w - 5, rubber, { bevel: 0.6 })
      pad(g, 17.6, 23.4, HIP - 14, HIP + 29.4, w - 2, enamel, { bevel: 2.6, round: 3 }); pad(g, 17.6, 23.4, HIP + 32.6, HIP + 50.6, w - 2, team, { bevel: 2.6, round: 3 })
      for (const [a, b] of [[4, 24], [36, 47]] as const) tube(g, [[-23, HIP + a, 22], [-23, HIP + a + 1.4, 28], [-23, HIP + b - 1.4, 28], [-23, HIP + b, 22]], [2.1, 2.1, 2.1, 2.1], chrome, { n: 9 })
    }
    if (g.d === 2) {
      // Magnets, a shopping list, a badge, hinges
      pad(g, 23, 24, HIP, HIP + 20, 15, S('#f3e6c4', 1.05), { x: 10, bevel: 0.3 }); for (const y of [4, 8, 12]) tube(g, [[5, HIP + y, 24.4], [y === 8 ? 13 : 15, HIP + y, 24.4]], [0.7, 0.7], steel, { n: 4 })
      g.ball([10, HIP + 20, 24], 3, 3, 1.8, red); g.ball([-8, HIP + 22, 23.6], 3.4, 3.4, 1.8, lemon); g.ball([-5, HIP + 6, 23.6], 3.8, 3, 1.8, orange); g.ball([-1, HIP + 25, 23.6], 2.6, 2.6, 1.6, S('#4f9d92'))
      pad(g, 22.6, 24.8, HIP + 42, HIP + 46, 17, chrome, { x: 13, bevel: 0.9 }); for (const y of [-8, 23, 38]) pad(g, 13, 22, HIP + y, HIP + y + 7, 3, chrome, { x: 31, bevel: 1 })
    }
    // Back: condenser coil, motor, and a lead that is not plugged in
    if (g.d) { pad(g, -31, -26, HIP - 2, HIP + 48, w - 10, iron, { bevel: 1.4 }); if (g.d === 2) { const c: V3[] = []; for (let i = 0; i < 6; i++) { const y = HIP + 4 + i * 7.8, e = i % 2 ? 1 : -1; c.push([-20 * e, y, -33], [20 * e, y, -33]) } for (let i = 0; i < c.length - 1; i++) tube(g, [c[i]!, c[i + 1]!], [1.5, 1.5], steel, { n: 6 }) } pad(g, -37, -26, HIP - 16, HIP - 4, 24, rubber, { x: -12, bevel: 2.4 }) }
    tube(g, g.d ? [[20, HIP - 12, -30], [23, HIP - 22, -38], [19, HIP - 34, -42], [21, HIP - 46, -43]] : [[20, HIP - 14, -31], [21, HIP - 46, -43]], [1.6, 1.6, 1.6, 1.6], rubber, { n: 7 })
    if (g.d) { pad(g, -48, -38, HIP - 57, HIP - 45, 9.6, linen, { x: 21, bevel: 2 }); for (const x of [18.6, 23.4]) tube(g, [[x, HIP - 56, -43], [x, HIP - 62, -43]], [1, 1], chrome, { n: 5 }) }
  },
  head(g) {
    // A small head on a large appliance
    face(g, { skin: skinD, brow: ginger, wide: 0.92, mouth: 'none', nose: 1.35, hair: ginger })
    // Moustache with its own opinion
    for (const s of [-1, 1] as const) tube(g, g.d ? [[0, HY - 9.4, 19], at(s, 7, HY - 12, 18.6), at(s, 15, HY - 10, 14.4), at(s, 20, HY - 2, 12)] : [[0, HY - 10, 18], at(s, 17, HY - 8, 14)], [3, 4.4, 3, 0.9], ginger, { n: 9 })
  },
  // Bowler, two sizes too small, a touch off centre
  loose: [2, BOWL, 0],
  top(g) {
    const felt = S('#4a4038', 1.35)
    spun(g, [2, BOWL, 0], g.d ? [[-0.4, 15], [0, 18], [1.6, 19.4], [3.2, 18.6], [3.6, 14]] : [[0, 17], [2, 17]], felt)
    g.sweep([[2, BOWL + 2, 0], [2, BOWL + 7, 0], [2, BOWL + 11, 0]], [13.4, 13.2, 10.6], felt, { n: g.sides(13), steps: g.d === 2 ? 3 : 1 })
    if (g.d) spun(g, [2, BOWL + 2.8, 0], [[0, 13.8], [0.5, 14.2], [4.4, 14.1], [5, 13.4]], team)
  },
}

// ---------- engineer: everything in the shed ----------

const canvas = S('#a58659', 1.2), canvasDark = S('#836b47', 1.2), pink = S('#ea9c8a', 1.1), grey = S('#bdb4a5', 1.12), boxGreen = S('#5f7d5b', 1.25), wood = S('#a06d47', 1.2)
const HARD = HY + 8.6
const engineer: Figure = {
  thigh(g, s) {
    thigh(g, s, canvas)
    if (g.d !== 2) return
    if (s > 0) { tube(g, [at(s, LEG + 13, HIP - 26, 1), at(s, LEG + 13, HIP - 6, 1)], [1.7, 1.5], wood, { n: 7 }); pad(g, -6, 7, HIP - 5, HIP, 5, steel, { x: LEG + 13, bevel: 1.2 }) } else pocket(g, -LEG - 11, HIP - 25, -4, canvasDark)
  },
  shin(g, s) { calf(g, s, canvas); kneePad(g, s, rubber) },
  foot(g, s) { boot(g, s, S('#8e7857', 1.25), { toe: steel, lace: strap }) },
  arm(g, s) { upper(g, s, team, 1, { bare: skinD, to: 19, cuff: teamDark }) },
  // Washing-up gloves to the elbow, with a rolled cuff
  fore(g, s) {
    lower(g, s, skinD, pink, { to: 0 })
    if (g.d) { tube(g, [at(s, ARM, ELBOW - 7, 0), at(s, ARM, ELBOW - 16, 0), at(s, ARM, ELBOW - 25, 0)], [8.4, 7.6, 6.6], pink, { blunt: true }); tube(g, [at(s, ARM, ELBOW - 4.6, 0), at(s, ARM, ELBOW - 8.4, 0)], [9.7, 9.7], pink); tube(g, [at(s, ARM, ELBOW, 0), at(s, ARM, ELBOW - 6, 0)], [7.8, 7.6], skinD) }
  },
  hand(g, s) { fist(g, s, pink, 1.04) },
  body(g) {
    torso(g, team, { low: canvas })
    if (g.d) {
      g.sweep([[0, HIP - 1, 0.4], [0, HIP + 10, 0.7], [0, HIP + 16, 1]], [15, 15.8, 16], canvas, { n: g.sides(23), steps: 1, wide: [1.5], blunt: true })
      // Bib, braces, pocket with a folding rule
      pad(g, 11, 19, HIP + 12, HIP + 35, 31, canvas, { bevel: 2.6 }); pad(g, 17, 21, HIP + 17, HIP + 28, 18, canvasDark, { bevel: 1.6 })
      for (const s of [-1, 1] as const) { tube(g, [at(s, 12, HIP + 33, 17.6), at(s, 14, HIP + 45, 9), at(s, 13, HIP + 47, -4), at(s, 9, HIP + 36, -15)], [1.6, 1.6, 1.6, 1.6], canvas, { wide: [2.6], n: 7 }); if (g.d === 2) g.ball(at(s, 12, HIP + 33, 19), 3, 3, 1.8, chrome) }
      // Tool belt
      spun2(g, HIP + 5, HIP + 11, 17, 1.48, leather); pad(g, 16.4, 20, HIP + 3, HIP + 13, 12, chrome, { bevel: 1.2 })
      if (g.d === 2) pad(g, 9, 18, HIP - 3, HIP + 7, 9.6, leather, { x: 17, bevel: 1.8 })
    }
    // The toolbox: far too wide, corners in steel
    pad(g, -48, -16, HIP, HIP + 39, 72, boxGreen, { bevel: 4 })
    if (g.d) {
      pad(g, -48.8, -15.4, HIP + 27, HIP + 30, 73.4, rubber, { bevel: 1 })
      if (g.d === 2) { for (const x of [-32.6, 32.6]) pad(g, -49.6, -39, HIP + 31, HIP + 40, 9.6, chrome, { x, bevel: 3 }); for (const x of [-15, 15]) pad(g, -51.4, -47, HIP + 22, HIP + 35, 8.4, chrome, { x, bevel: 1.6 }); pad(g, -49.8, -47, HIP + 8, HIP + 19, 20, linen, { bevel: 0.9 }); tube(g, [[-6, HIP + 13.4, -50], [6, HIP + 13.4, -50]], [1.8, 1.8], red, { n: 6 }); tube(g, [[-20, HIP + 38, -32], [-18, HIP + 49, -32], [18, HIP + 49, -32], [20, HIP + 38, -32]], [2.2, 2.8, 2.8, 2.2], wood, { n: 8 }) }
      tube(g, [[-28, HIP + 37, -30], [-30, HIP + 66, -30]], [2.4, 2.4], chrome); if (g.d === 2) for (const [a, b] of [[-35.4, -36.4], [-25.8, -26.6]] as const) tube(g, [[-30, HIP + 65, -30], [a, HIP + 71, -30], [b, HIP + 78, -30]], [3, 2.6, 2], chrome, { n: 8 })
    }
    tube(g, [[28, HIP + 37, -30], [30, HIP + 86, -30]], [2.2, 2.2], wood, { n: 8 })
    spun(g, [30, HIP + 84, -30], g.d ? [[0, 3], [3, 7.6], [7, 11], [12, 12.4], [14, 12]] : [[0, 7], [13, 11]], red)
  },
  head(g) {
    face(g, { skin: skinD, brow: grey, mouth: 'none', nose: 1.2, hair: grey })
    // Beard you could lose a screw in
    g.sweep([[0, HY - 10, 9], [0, HY - 16, 11.4], [0, HY - 22, 11]], [13.4, 12.6, 7.4], grey, { n: g.sides(16), steps: g.d === 2 ? 3 : 1, wide: [1.4, 1.26, 1.1] })
    if (g.d === 2) { for (const s of [-1, 1] as const) { tube(g, [[0, HY - 9, 21.4], at(s, 7, HY - 10.4, 21), at(s, 14, HY - 14, 16.4)], [2.4, 3.4, 1.5], S('#d0c8ba', 1.1), { n: 9 }); tube(g, [at(s, 18, HY + 4, 4), at(s, 17.6, HY - 9, 6)], [3.4, 5.4], grey) } tube(g, [[-3, HY - 13.6, 22.4], [3, HY - 13.6, 22.4]], [1.2, 1.2], S('#7a3b30'), { n: 6 }) }
    // Safety glasses
    if (g.d === 2) for (const s of [-1, 1] as const) { tube(g, [at(s, 14.6, HY + 6.4, 18.4), at(s, 8.6, HY + 7.6, 21.4), at(s, 2.4, HY + 6, 21.8), at(s, 2.4, HY - 5.6, 21.8), at(s, 8.6, HY - 7, 21.4), at(s, 14.6, HY - 6, 18.4), at(s, 16, HY, 17.6), at(s, 14.6, HY + 6.4, 18.4)], [1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1], rubber, { n: 5 }); tube(g, [at(s, 16, HY + 2, 17.6), at(s, 20.4, HY + 2, 2)], [1.06, 1.06], rubber, { n: 5 }) }
  },
  // Hard hat: full brim, ridge, lamp
  loose: [0, HARD, -4],
  top(g) {
    spun(g, [0, HARD, 1], g.d ? [[-0.4, 21], [0, 26], [1.6, 27.6], [3.2, 26.4], [4, 21]] : [[0, 25], [3, 25]], team)
    g.sweep([[0, HARD + 2, 0], [0, HARD + 8, -0.4], [0, HARD + 13, -0.6]], [22, 21, 14.8], team, { n: g.sides(22), steps: g.d === 2 ? 3 : 1 })
    if (g.d === 2) for (const x of [-6.6, 0, 6.6]) tube(g, [[x, HARD + 6, 20.6 - Math.abs(x) * 0.2], [x * 0.9, HARD + 20 - Math.abs(x) * 0.2, 11], [x * 0.8, HARD + 25 - Math.abs(x) * 0.2, -1], [x * 0.9, HARD + 20 - Math.abs(x) * 0.2, -12], [x, HARD + 6, -21.6 + Math.abs(x) * 0.2]], [1.4, 1.6, 1.7, 1.6, 1.4], teamDark, { wide: [1.4], n: 7 })
    if (g.d) { g.turn([[17, 5.6], [18, 6.6], [25, 7], [26.4, 6.4], [26.6, 5]], HARD + 8, iron, { n: g.sides(8) }); g.turn([[25.6, 5.4], [27, 4], [27.6, 0.1]], HARD + 8, skin('glow', '#ffd9a0', 0.4), { n: g.sides(8) }) }
  },
}

// ---------- medic: own patient ----------

const scrubs = S('#a9c6b0', 1.1), mint = S('#8fcabb', 1.12), bag = S('#4f8460', 1.25), bagDark = S('#3a5d44', 1.25), coneOut = S('#f1ecdf', 1.02), sticking = S('#e8bd94', 1.05)
const medic: Figure = {
  thigh(g, s) { thigh(g, s, scrubs) },
  shin(g, s) {
    calf(g, s, scrubs)
    if (g.d === 2) for (const e of [-1, 1]) tube(g, [[s * LEG - 5.6, KNEE - 6 - e * 3.4, 7.6], [s * LEG, KNEE - 6, 9], [s * LEG + 5.6, KNEE - 6 + e * 3.4, 7.6]], [1.5, 1.6, 1.5], sticking, { n: 6 })
  },
  // Bunny slippers without the ears: eyes on the toes
  foot(g, s) { boot(g, s, linen, { sole: S('#d9d2c2', 1.1), lace: mint, high: 13 }); if (g.d === 2) for (const x of [-3.6, 3.6]) g.ball([s * LEG + x, 11, 15.4], 1.4, 1.5, 1.2, iron) },
  arm(g, s) {
    upper(g, s, team)
    if (!g.d) return
    tube(g, [at(s, ARM, SHOULDER - 9, 0), at(s, ARM, SHOULDER - 19, 0)], [11, 10.3], linen, { blunt: true })
    if (g.d === 2) for (const [y0, y1, f] of [[14, 14, 4], [10, 18, 0]] as const) tube(g, [at(s, ARM + 10, SHOULDER - y0, -f), at(s, ARM + 10, SHOULDER - y1, f)], [1.9, 1.9], bag, { n: 6 })
  },
  fore(g, s) { lower(g, s, team, skinB, { to: 15, cuff: linen }) },
  hand(g, s) { fist(g, s, mint, 1, mint) },
  body(g) {
    torso(g, scrubs)
    // Long coat, open at the front over scrubs
    for (const s of [-1, 1] as const) {
      if (!g.d) continue
      g.sweep([at(s, 13, HIP + 44, 1), at(s, 15.6, HIP + 30, 2.4), at(s, 15.4, HIP + 12, 1.6), at(s, 17, HIP - 8, 1), at(s, 19, HIP - 24, 0)], [11, 15.6, 15.2, 14.6, 14.4], team, { n: g.sides(12), steps: g.d === 2 ? 2 : 1, wide: [0.86, 0.72, 0.7, 0.62, 0.54], blunt: true })
      if (g.d === 2) { tube(g, [at(s, 6, HIP + 48, 8), at(s, 11, HIP + 37, 17.4), at(s, 7, HIP + 22, 18.4)], [1.8, 3.2, 1.2], linen, { wide: [1.7], n: 8 }); pad(g, 12.6, 17.4, HIP - 2, HIP + 9, 10, teamDark, { x: s * 17, bevel: 1.6 }) }
    }
    if (g.d) g.sweep([[0, HIP + 40, -7], [0, HIP + 10, -7], [0, HIP - 24, -7.4]], [9.4, 9.8, 8.8], team, { wide: [2.3, 2.45, 2.9], n: g.sides(20), steps: 1, blunt: true }); else g.box(-15, 14, HIP - 24, HIP + 46, 52, team)
    // Stethoscope
    if (g.d === 2) { tube(g, [[-10, NECK - 2, 5], [-9, HIP + 34, 19.4], [-2, HIP + 24, 20.6], [8, HIP + 31, 20.2], [11, NECK - 2, 5]], [1.3, 1.3, 1.3, 1.3, 1.3], rubber, { n: 7 }); tube(g, [[-2, HIP + 24, 20.6], [-3, HIP + 16, 20]], [1.2, 1.2], rubber, { n: 6 }); g.ball([-3, HIP + 14, 20], 4, 4, 2, chrome) }
    // The bag. It was issued to a horse
    pad(g, -52, -17, HIP - 16, HIP + 34, 64, bag, { x: -8, bevel: 7 })
    if (g.d) {
      pad(g, -53, -16, HIP + 18, HIP + 37, 66, bagDark, { x: -8, bevel: 7 })
      pad(g, -55, -50, HIP - 12, HIP + 16, 10, linen, { x: -8, bevel: 1.8 }); pad(g, -55, -50, HIP - 3, HIP + 7, 28, linen, { x: -8, bevel: 1.8 })
      for (const x of [-28, 12]) pad(g, -55, -16, HIP + 13, HIP + 21, 7.4, leather, { x, bevel: 1.6 })
      if (g.d === 2) tube(g, [[-26, HIP + 35, -34], [-26, HIP + 46, -34]], [5.6, 5.6], linen, { blunt: true }); tube(g, [[6, HIP + 35, -32], [7, HIP + 52, -31]], [3, 3], orange); tube(g, [[-8, HIP + 35, -36], [-8, HIP + 48, -36]], [4, 3.6], S('#9fd0c4', 1.1))
    }
    // Bandage that got away
    tube(g, g.d ? [[18, HIP + 26, -50], [22, HIP + 6, -57], [17, HIP - 18, -56], [22, HIP - 42, -61]] : [[20, HIP + 10, -54], [20, HIP - 42, -58]], [1.2, 1.2, 1.2, 1.2], linen, { wide: [4], n: 8, up: [0, 0, 1] })
    if (g.d) tube(g, [[-24, HIP + 6, 12], [-6, HIP + 22, 20.4], [12, HIP + 36, 18], [22, HIP + 47, 0]], [1.7, 1.7, 1.7, 1.7], leather, { wide: [1.9], n: 7 })
  },
  head(g) {
    face(g, { skin: skinB, brow: hair, mouth: 'smile', hair })
    if (g.d === 2) { tube(g, [[4, HY - 10.4, 17], [10, HY - 11.6, 28]], [0.9, 0.9], white, { n: 6, blunt: true }); g.ball([10, HY - 11.6, 28], 1.6, 1.6, 1.6, red); tube(g, [[10.6, HY - 6.4, 16.6], [15, HY - 5, 13.6]], [1.7, 1.7], sticking, { n: 7 }) }
    // Hair in a bun, held with a pen
    g.sweep([[0, HY + 6, -4], [0, HY + 11, -3.2]], [20, 18.4], hair, { n: g.sides(20), steps: g.d === 2 ? 3 : 1 })
    if (g.d) { tube(g, [[-15, HY + 11, 10], [0, HY + 15, 14.4], [16, HY + 8, 10]], [4.6, 5.6, 4.6], hair); g.ball([0, HY + 27, -8], 9.6, 8.8, 9.6, hair); tube(g, [[-14, HY + 24, -8], [14, HY + 31, -8]], [1.3, 1.3], orange, { n: 7 }) }
    // Head mirror
    if (g.d) { tube(g, [[-19.6, HY + 8, 3], [0, HY + 11.6, 20], [19.6, HY + 8, 3]], [1.6, 1.6, 1.6], strap, { n: 7 }); g.turn([[18.4, 7.4], [20, 8.6], [21.6, 8.4], [21, 5], [20, 1.4], [19.8, 0.1]], HY + 13, chrome, { n: g.sides(12) }); if (g.d === 2) g.ball([0, HY + 13, 20.4], 1.6, 1.6, 0.9, iron) }
  },
  loose: [0, NECK, 0],
  // The cone: low in front, high behind, rim in team colour. Two skins, so it is solid from both sides
  top(g) {
    const n = g.d === 2 ? 32 : g.d ? 16 : 8, B = NECK - 1
    const ring = (i: number, t: number, k = 0): V3 => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), back = (1 - q) / 2, top = 9 + back * 38, r = 20 + t * (9 + back * 17) - k; return [c * r, B + t * top + k * 0.3, q * r - t * back * 7] }
    for (let i = 0; i < n; i++) {
      for (const [k, way] of [[0, 1], [1.2, -1]] as const) { panel(g, [ring(i, 0, k), ring(i + 1, 0, k), ring(i + 1, 0.9, k), ring(i, 0.9, k)], coneOut, way); panel(g, [ring(i, 0.9, k), ring(i + 1, 0.9, k), ring(i + 1, 1, k), ring(i, 1, k)], team, way) }
      if (g.d) panel(g, [ring(i, 1), ring(i + 1, 1), ring(i + 1, 1, 1.2), ring(i, 1, 1.2)], team, 0)
    }
  },
}

const FIGURES: Record<string, Figure> = { trooper, scout, sniper, heavy, engineer, medic }
export const CLASS_NAMES = Object.keys(FIGURES).map((n) => `soldier_${n}`)
export const figure = (name: string, d: Detail) => build(name, FIGURES[name.replace('soldier_', '')]!, d)

// ---------- baked shade ----------

const RAYS: V3[] = Array.from({ length: 22 }, (_, i) => { const y = 1 - ((i + 0.5) / 22) * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r] })
/** Takes out what nobody can see, and with `paint` darkens every corner by how much of the figure stands close round it. */
function occlude(g: Forge, paint: boolean) {
  const tris: number[][] = [], REACH = 0.2
  for (const p of g.pieces.values()) for (const f of p.faces.values()) for (let i = 0; i < f.pos.length; i += 9) {
    const q = Array.from({ length: 9 }, (_, k) => f.pos[i + k]! + p.at[k % 3]! * SCALE * (k % 3 === 2 ? -1 : 1))
    const c = [0, 1, 2].map((k) => (q[k]! + q[k + 3]! + q[k + 6]!) / 3), r = Math.max(...[0, 3, 6].map((k) => Math.hypot(q[k]! - c[0]!, q[k + 1]! - c[1]!, q[k + 2]! - c[2]!)))
    tris.push([...c, r, ...q])
  }
  const cells = new Map<string, number[][]>(), done = new Map<string, number>(), buried = new Set<string>()
  for (const p of g.pieces.values()) for (const f of p.faces.values()) {
    if (f.skin.name.startsWith('glow')) continue
    const hidden: boolean[] = []
    for (let i = 0; i < f.pos.length; i += 3) {
      const o = [0, 1, 2].map((k) => f.pos[i + k]! + p.at[k]! * SCALE * (k === 2 ? -1 : 1) + f.nor[i + k]! * 0.006) as V3, n = f.nor.slice(i, i + 3) as V3
      const key = [...o, ...n].map((v) => v.toFixed(3)).join()
      let l = done.get(key)
      if (l === undefined) {
        const cell = o.map((v) => Math.round(v / 0.1)), id = cell.join()
        let close = cells.get(id)
        if (!close) cells.set(id, close = tris.filter((t) => Math.hypot(t[0]! - cell[0]! * 0.1, t[1]! - cell[1]! * 0.1, t[2]! - cell[2]! * 0.1) < REACH + 0.09 + t[3]!))
        const near = close.filter((t) => Math.hypot(t[0]! - o[0], t[1]! - o[1], t[2]! - o[2]) < REACH + t[3]!)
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
      if (!paint) continue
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
