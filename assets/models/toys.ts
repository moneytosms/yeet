// Gadgets and moving parts of the maps. Everything here was something else first.
import { smooth, type Opt, type V3 } from '../smooth.ts'
import { hash, Vox, type Mat, type Paint } from '../voxel.ts'
import type { Part } from '../glb.ts'
import { blend, type Block } from '../solids.ts'
import * as p from '../palette.ts'

const LOOK = { tol: 0.2, soft: 2.8, wear: 0.35, dark: 0.36, reach: 8, grad: [0.92, 1.04] as [number, number] }
const over = (v: Vox, m: Mat): Paint => (x, y, z) => (v.has(x, y, z) ? m : undefined)

/** A mirror ball with a fuse. Rolls, so it is centred on its origin. */
const partyBomb = smooth('party_bomb', (b) => {
  const at = (r: number, u: number, v: number): V3 => [r * Math.cos(v) * Math.cos(u), r * Math.sin(v), r * Math.cos(v) * Math.sin(u)], tiles = [p.steelPale, p.enamel, p.tealPale, p.chrome, p.linen]
  b.ball(p.iron, 0, 0, 0, 0.187, 0.187, 0.187, { keep: true })
  for (let i = 0; i < 9; i++) {
    const v = ((i + 0.5) / 9 - 0.5) * Math.PI * 0.94, n = Math.max(6, Math.round(18 * Math.cos(v))), h = 0.143, w = Math.PI / n * 0.88
    for (let k = 0; k < n; k++) { const u = (k / n) * Math.PI * 2; b.sheet(i === 4 ? p.coralGun : tiles[Math.floor(hash(i, k) * 5)]!, [at(0.198, u - w, v - h), at(0.198, u - w, v + h), at(0.198, u + w, v + h), at(0.198, u + w, v - h)], { thin: true }) }
  }
  b.cyl(p.coralGun, 'y', 0, 0.175, 0, 0.07, 0.05, { n: 10, r: 0.01, keep: true })
  b.rod(p.rope, [0, 0.22, 0], [0.02, 0.27, 0], 0.014, { upto: 1 }).rod(p.rope, [0.02, 0.27, 0], [0.06, 0.29, 0], 0.014, { upto: 1 }).ball(p.ember, 0.07, 0.3, 0, 0.026, 0.026, 0.026, { n: 1, keep: true })
}, { ground: false })

/** Bar stool below, toaster above. Head turns on its own origin; looks to -Z. */
const stool = smooth('base', (b) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.beam(p.woodGrip, [x * 0.32, 0.02, z * 0.32], [x * 0.14, 0.7, z * 0.14], 0.075, 0.075, { r: 0, keep: true }).box(p.rubber, x * 0.32, 0, z * 0.32, 0.1, 0.05, 0.1, { upto: 0 })
  for (const k of [-0.25, 0.25]) b.rod(p.steel, [-0.25, 0.27, k], [0.25, 0.27, k], 0.018, { upto: 0 }).rod(p.steel, [k, 0.27, -0.25], [k, 0.27, 0.25], 0.018, { upto: 0 })
  b.cyl(p.chrome, 'y', 0, 0.66, 0, 0.25, 0.06, { n: 14, r: 0.01, upto: 1 }).cyl(p.coralGun, 'y', 0, 0.71, 0, 0.29, 0.12, { n: 18, r: 0.04, keep: true }).cyl(p.chrome, 'y', 0, 0.82, 0, 0.09, 0.12, { n: 10, r: 0 })
})
const toaster = smooth('head', (b) => {
  b.box(p.iron, 0, 0, 0, 0.56, 0.06, 0.8, { r: 0 }).box(p.chrome, 0, 0.04, 0, 0.64, 0.44, 0.88, { r: 0.1, keep: true }).box(p.team, 0, 0.16, 0, 0.66, 0.11, 0.9, { r: 0.02, keep: true })
  for (const x of [-0.13, 0.13]) {
    b.box(p.shadow, x, 0.478, 0, 0.15, 0.006, 0.56, { r: 0, upto: 0 }).box(p.crust, x, 0.38, 0, 0.09, 0.3, 0.46, { r: 0, keep: true }).box(p.toast, x, 0.4, 0, 0.1, 0.25, 0.4, { r: 0.02 })
    b.cyl(p.gunmetal, 'z', x * 1.25, 0.12, -0.66, 0.045, 0.3, { n: 10, r: 0, keep: true }).cyl(p.iron, 'z', x * 1.25, 0.12, -0.7, 0.06, 0.07, { n: 10, r: 0.01, upto: 1 })
  }
  b.box(p.iron, 0, 0.29, -0.45, 0.26, 0.11, 0.05, { r: 0, upto: 1 }).cyl(p.redGlass, 'z', 0, 0.345, -0.5, 0.045, 0.05, { n: 10, r: 0.01 })
  b.box(p.rubber, 0.34, 0.3, 0.18, 0.05, 0.07, 0.12, { upto: 0 }).cyl(p.redPaint, 'x', -0.35, 0.33, 0.1, 0.05, 0.04, { n: 10, r: 0.01, upto: 0 })
  // Lead with the plug still on
  const lead: V3[] = [[0, 0.06, 0.42], [0, 0.05, 0.52], [0, -0.04, 0.58], [0, -0.16, 0.58]]
  lead.slice(1).forEach((q, i) => b.rod(p.rubber, lead[i]!, q, 0.014, { upto: 0 })); b.box(p.linen, 0, -0.24, 0.58, 0.1, 0.09, 0.06, { r: 0, upto: 0 })
}, { ground: false })
const turret = (l: 'full' | 'lod1'): Part => ({ name: 'turret', children: [stool[l](), { ...toaster[l](), at: [0, 0.92, 0], children: [{ name: 'muzzle', at: [0, 0.12, -0.68] }] }] })

/** Fridge door, washing machine, oven: a kitchen that has had enough. 3.2 m wide, 2.2 m high, faces -Z. */
const shield = smooth('shield', (b) => {
  // Drawn half as wide again as it is high in the game, so what is round is drawn narrow.
  const round = (m: Mat, x: number, y: number, z0: number, z1: number, r: number, o: Opt = {}) => b.prism(m, 'z', z0, z1, Array.from({ length: 18 }, (_, i): [number, number] => [x + Math.cos((i / 18) * Math.PI * 2) * r * 0.79, y + Math.sin((i / 18) * Math.PI * 2) * r]), o)
  const plate = (m: Mat, x: number, w: number) => b.box(m, x, 0, 0, w, 1.44, 0.2, { r: 0.05, keep: true }).box(m, x, 1.76, 0, w, 0.44, 0.2, { r: 0.05, keep: true })
  plate(p.enamel, -1.1, 0.98); plate(p.white, 0, 1.14); plate(p.tealPale, 1.1, 0.98)
  b.box(p.iron, 0, 0.05, 0.02, 3.1, 1.38, 0.12, { r: 0 })
  // Fridge: freezer line, handles, a note and magnets
  b.box(p.rubber, -1.1, 0.58, -0.1, 0.96, 0.03, 0.02, { r: 0, upto: 1 })
  for (const [y, h] of [[0.72, 0.44], [0.22, 0.28]] as const) b.rod(p.chrome, [-0.73, y, -0.17], [-0.73, y + h, -0.17], 0.022, { n: 8, upto: 1 }).box(p.chrome, -0.73, y + 0.02, -0.13, 0.03, 0.03, 0.08, { upto: 0 }).box(p.chrome, -0.73, y + h - 0.05, -0.13, 0.03, 0.03, 0.08, { upto: 0 })
  b.box(p.paper, -1.25, 0.84, -0.11, 0.28, 0.36, 0.012, { turn: [0, 0, 0.06], upto: 1 }); for (const y of [0.92, 1, 1.08]) b.box(p.steel, -1.25, y, -0.119, 0.18, 0.02, 0.006, { turn: [0, 0, 0.06], upto: 0 })
  round(p.redPaint, -1.24, 1.18, -0.14, -0.1, 0.04, { upto: 0 }); round(p.orange, -0.95, 1.02, -0.13, -0.1, 0.05, { upto: 0 }); round(p.teal, -1.38, 0.28, -0.13, -0.1, 0.05, { upto: 0 }); round(p.redPaint, -1.18, 0.38, -0.13, -0.1, 0.05, { upto: 0 })
  // Washing machine: porthole mid-cycle, drawer and dial above
  round(p.chrome, 0, 0.63, -0.17, -0.09, 0.47, { keep: true }); round(p.glass, 0, 0.63, -0.18, -0.16, 0.37, { keep: true })
  for (const [m, x, y, w, a] of [[p.redPaint, -0.09, 0.45, 0.26, 0.3], [p.linen, 0.1, 0.5, 0.24, -0.4], [p.teal, -0.05, 0.62, 0.2, -0.2]] as const) b.box(m, x, y, -0.183, w, 0.11, 0.012, { turn: [0, 0, a], upto: 1 })
  b.box(p.enamel, -0.27, 1.2, -0.11, 0.4, 0.14, 0.03, { upto: 1 }); round(p.iron, 0.3, 1.27, -0.15, -0.1, 0.09, { upto: 1 }); b.box(p.redPaint, 0.3, 1.27, -0.155, 0.02, 0.07, 0.012, { upto: 0 })
  // Oven: Sunday lunch is unaffected
  b.box(p.tealDark, 1.1, 0.14, -0.12, 0.8, 0.84, 0.05, { r: 0, upto: 1 }).box(p.oven, 1.1, 0.26, -0.148, 0.6, 0.54, 0.02, { r: 0, keep: true }).box(p.steel, 1.1, 0.38, -0.162, 0.6, 0.03, 0.012, { upto: 0 })
  b.ball(p.toast, 1.08, 0.5, -0.155, 0.17, 0.13, 0.03, { n: 2, upto: 1 }).box(p.crust, 1.25, 0.47, -0.17, 0.12, 0.05, 0.02, { turn: [0, 0, 0.5], upto: 0 })
  b.rod(p.chrome, [0.76, 1.06, -0.19], [1.44, 1.06, -0.19], 0.022, { n: 8, upto: 1 }); for (const x of [0.8, 1.4]) b.box(p.chrome, x, 1.045, -0.14, 0.03, 0.03, 0.1, { upto: 0 })
  for (const x of [0.8, 1, 1.2, 1.4]) round(p.iron, x, 1.26, -0.14, -0.1, 0.055, { upto: 0 })
  // View slot with an iron lip, and the team's stripe above it
  for (const y of [1.4, 1.74]) b.box(p.iron, 0, y, 0, 3.12, 0.06, 0.36, { r: 0, keep: true })
  for (const x of [-1.5, 1.5]) b.box(p.iron, x, 1.44, 0, 0.1, 0.32, 0.24, { r: 0, keep: true })
  for (const z of [-0.105, 0.105]) b.box(p.team, 0, 1.9, z, 3.14, 0.2, 0.03, { r: 0, keep: true })
  // Back: bed slats, struts and sandbags
  for (const y of [0.3, 1.02]) b.box(p.driftB, 0, y, 0.13, 3, 0.15, 0.05, { r: 0 })
  for (const x of [-1, 0, 1]) {
    b.box(p.driftA, x, 0, 0.18, 0.15, 1.4, 0.06, { r: 0, upto: 1 }).beam(p.iron, [x, 1.1, 0.2], [x, 0.12, 0.6], 0.06, 0.06, { r: 0 })
    b.box(p.sack[0]!, x - 0.12, 0, 0.58, 0.28, 0.15, 0.3, { r: 0.06 }).box(p.sack[1]!, x + 0.15, 0, 0.57, 0.27, 0.14, 0.32, { r: 0.06, turn: [0, 0.1, 0] }).box(p.sack[2]!, x, 0.13, 0.57, 0.3, 0.14, 0.27, { r: 0.06, turn: [0, -0.12, 0], upto: 1 })
  }
})

/** Flat ring of radius 1 with four crosses, drawn far wider than high. Scale x and z to the healing radius. */
const healRing = smooth('heal_ring', (b) => {
  const at = (r: number, i: number, y: number): V3 => { const a = (i / 96) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r] }
  for (let i = 0; i < 96; i++) {
    const m = Math.floor(i / 3) % 2 ? p.teamFlat : p.sock
    if (Math.abs(((i + 12.5) % 24) - 12) < 2.5) continue
    b.sheet(m, [at(0.945, i, 0.02), at(0.945, i + 1, 0.02), at(0.985, i + 1, 0.02), at(0.985, i, 0.02)], { thin: true }).sheet(m, [at(0.985, i, 0.02), at(0.985, i + 1, 0.02), at(1, i + 1, 0), at(1, i, 0)], { thin: true })
  }
  for (const [x, z] of [[0, -0.95], [0, 0.95], [-0.95, 0], [0.95, 0]] as const) b.box(p.medGreen, x, 0, z, 0.15, 0.035, 0.05, { r: 0, thin: true }).box(p.medGreen, x, 0, z, 0.05, 0.036, 0.15, { r: 0, thin: true })
})

/** Fishing lure on a grapple line. Flies to -Z; the line ties on at the origin. */
function hook(): Part {
  const v = new Vox(16, 16, 24, 5)
  const bar = (z: number, l: number, r: number, m: Paint) => v.cyl(2, 8, 8, z, r, l, m)
  bar(-1, 2, 1.2, p.chrome); bar(1, 2, 2.4, p.coralGun); bar(3, 7, 3.4, p.coralGun); bar(10, 4, 3.4, p.linen); bar(14, 4, 2.4, p.linen); bar(18, 4, 1.4, p.steel); bar(22, 2, 2.2, p.chrome)
  for (const x of [4, 11]) v.box(x, 8, 4, 1, 3, 3, p.linen).box(x === 4 ? 3 : 12, 8, 4, 1, 2, 2, p.eye)
  // A mouth set in a straight line, three scales, a fin
  v.box(4, 6, 1, 8, 1, 4, over(v, p.shadow)).box(7, 11, 8, 2, 3, 5, p.teal).box(7, 14, 10, 2, 1, 3, p.teal)
  // Three barbs, swept back then forward
  for (const [dx, dy] of [[-1, -0.6], [1, -0.6], [0, 1]] as const) {
    v.line([8 + dx * 1.5, 8 + dy * 1.5, 19], [8 + dx * 7, 8 + dy * 7, 17], 0.9, p.steelPale)
    v.line([8 + dx * 7, 8 + dy * 7, 17], [8 + dx * 7.6, 8 + dy * 7.6, 11], 0.9, p.steelPale)
  }
  return { name: 'hook', grids: [{ vox: v, opts: { ...LOOK, size: 0.022, origin: [8, 8, 23] } }] }
}

const disc = (v: Vox, c: number, y: number, r: number, h: number, m: Paint, inner = 0) => v.cyl(1, c, y, c, r, h, m, inner)

/** Garden trampoline, radius 1. The arrows are for those who ask. */
function pad(): Part {
  const v = new Vox(40, 6, 40, 3)
  for (const [x, z] of [[4, 12], [4, 26], [34, 12], [34, 26], [12, 4], [26, 4], [12, 34], [26, 34]] as const) v.box(x, 0, z, 2, 3, 2, p.steel)
  disc(v, 20, 2, 19.8, 2, p.iron, 16.4); disc(v, 20, 4, 20, 1, p.coralGun, 16.4)
  for (let a = 0; a < 8; a++) { const t = (a + 0.5) * Math.PI / 4; v.fill(0, 4, 0, 40, 5, 40, (x, _y, z) => { const d = Math.hypot(x - 20, z - 20); return d <= 20 && d > 16.4 && Math.abs(Math.atan2(Math.sin(Math.atan2(z - 20, x - 20) - t), Math.cos(Math.atan2(z - 20, x - 20) - t))) < 0.2 }, p.padRing) }
  disc(v, 20, 3, 15.4, 1, p.net)
  for (let i = 0; i < 28; i++) { const t = (i / 28) * Math.PI * 2; v.line([20 + Math.cos(t) * 15.4, 3, 20 + Math.sin(t) * 15.4], [20 + Math.cos(t) * 17, 3, 20 + Math.sin(t) * 17], 0.5, p.chrome) }
  // Double chevron up, on a painted ring
  disc(v, 20, 3, 12.4, 1, p.padRing, 11)
  for (const z of [12, 19]) for (let i = 0; i < 7; i++) v.box(19 - i, 3, z + i, 2, 1, 3, p.coralGun).box(19 + i, 3, z + i, 2, 1, 3, p.coralGun)
  return { name: 'pad', grids: [{ vox: v, opts: { ...LOOK, size: 0.05, origin: [20, 0, 20], ground: true } }] }
}

/** Floor fan, radius 1. "blades" turns around its own origin. Ribbons show which way is up. */
function vent(): Part {
  const v = new Vox(40, 6, 40, 14)
  disc(v, 20, 0, 20, 2, p.iron); disc(v, 20, 1, 17, 1, p.shadow)
  disc(v, 20, 2, 20, 3, p.tealGun, 17)
  // Hazard blocks round the rim
  for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; v.box(Math.round(20 + Math.cos(t) * 18.2 - 1.5), 4, Math.round(20 + Math.sin(t) * 18.2 - 1.5), 3, 2, 3, p.cream2) }
  // Guard: one cross and a hub
  v.box(3, 5, 19, 34, 1, 2, p.iron).box(19, 5, 3, 2, 1, 34, p.iron); v.box(16, 5, 16, 8, 2, 8, p.coralGun)
  // Streamers tied to the guard
  for (const [x, z, h, m] of [[8, 19, 10, p.redPaint], [31, 20, 12, p.linen], [19, 8, 13, p.linen], [20, 31, 9, p.redPaint]] as const)
    for (let i = 0; i < h; i++) v.box(x + Math.round(Math.sin(i * 0.8 + x) * 1.2), 6 + i, z, 1, 1, 1, m)
  const b = new Vox(32, 3, 32, 2)
  for (let n = 0; n < 4; n++) b.fill(0, 0, 0, 32, 2, 32, (x, y, z) => {
    const r = Math.hypot(x - 16, z - 16), t = Math.atan2(z - 16, x - 16) - (n / 4) * Math.PI * 2 - r * 0.03, a = Math.atan2(Math.sin(t), Math.cos(t))
    return r < 15.6 && a > -0.45 && a < 0.45 && (y > 1 ? a > 0 : a <= 0)
  }, p.cream2)
  return {
    name: 'vent', grids: [{ vox: v, opts: { ...LOOK, size: 0.05, origin: [20, 0, 20], ground: true } }],
    children: [{ name: 'blades', at: [0, 0.12, 0], grids: [{ vox: b, opts: { ...LOOK, size: 0.05, origin: [16, 0, 16] } }] }],
  }
}

/** 3 m mast. The cable runs along Z over the wheel at 2.9 m. */
function zipPost(): Part {
  const v = new Vox(24, 60, 24, 6)
  // Barrel full of concrete
  v.cyl(1, 12, 0, 12, 8.2, 11, p.rust).cyl(1, 12, 1, 12, 8.8, 1, p.iron).cyl(1, 12, 8, 12, 8.8, 1, p.iron).cyl(1, 12, 10, 12, 7.2, 1, p.concrete)
  v.box(10, 8, 10, 4, 48, 4, p.beamPale)
  for (const y of [14, 34, 50]) v.box(9, y, 9, 6, 2, 6, p.iron)
  // Fork and wheel
  v.box(8, 52, 10, 2, 8, 4, p.iron).box(14, 52, 10, 2, 8, 4, p.iron).box(8, 52, 10, 8, 2, 4, p.iron).cyl(0, 11, 57, 12, 3.6, 2, p.coralGun).cyl(0, 10, 57, 12, 4.4, 1, p.chrome).cyl(0, 13, 57, 12, 4.4, 1, p.chrome).box(7, 56, 11, 10, 2, 2, p.steelPale)
  // Ladder pegs
  for (let y = 18; y < 48; y += 6) v.box(6, y, 11, 4, 1, 2, p.steel).box(14, y + 3, 11, 4, 1, 2, p.steel)
  // "You must be this tall to ride", at knee height
  v.box(4, 20, 7, 16, 12, 1, p.driftD).box(4, 20, 7, 16, 1, 1, p.driftB).box(5, 21, 6, 14, 10, 1, p.linen).box(10, 25, 8, 4, 2, 2, p.iron)
  v.box(8, 22, 5, 3, 3, 1, p.teal).box(8, 25, 5, 3, 2, 1, p.skinWarm).box(8, 27, 5, 3, 1, 1, p.redPaint).box(9, 28, 5, 1, 1, 1, p.redPaint)
  v.box(13, 27, 5, 5, 1, 1, p.redPaint).box(13, 26, 5, 1, 1, 1, p.redPaint).box(13, 28, 5, 1, 1, 1, p.redPaint)
  // Pennant in cloth
  for (let i = 0; i < 10; i++) v.box(14 + i, 43 + (i >> 1), 12, 1, 8 - (i >> 1) * 2 + 1, 1, i % 4 < 2 ? p.redPaint : p.linen)
  return { name: 'zip_post', grids: [{ vox: v, opts: { ...LOOK, size: 0.05, origin: [12, 0, 12], ground: true } }] }
}

/** A coat hanger with a wheel. The origin sits on the cable, which runs along Z. */
function zipHandle(): Part {
  const v = new Vox(40, 26, 8, 4), wire = (a: number[], b: number[]) => v.line(a, b, 1, p.chrome)
  // Wheel in its cheeks
  v.cyl(0, 19, 23, 4, 3.2, 2, p.coralGun).cyl(0, 18, 23, 4, 2.2, 4, p.steelPale).box(17, 18, 3, 1, 7, 2, p.iron).box(22, 18, 3, 1, 7, 2, p.iron).box(17, 17, 3, 6, 2, 2, p.iron)
  v.box(19, 13, 3, 2, 4, 2, p.chrome)
  // Shoulders, bar, taped grips
  wire([20, 13, 4], [3, 5, 4]); wire([20, 13, 4], [37, 5, 4]); wire([3, 5, 4], [3, 2, 4]); wire([37, 5, 4], [37, 2, 4]); v.box(2, 0, 2, 36, 3, 3, p.woodGrip)
  for (const x of [6, 25]) v.box(x, 0, 2, 9, 3, 3, over(v, p.redPaint)).box(x, -1, 2, 9, 1, 3, p.redPaint).box(x, 0, 1, 9, 3, 1, p.redPaint)
  // Paper label: dry clean only
  v.box(18, 3, 2, 4, 5, 1, p.linen).box(19, 5, 1, 2, 1, 1, p.teal)
  return { name: 'zip_handle', grids: [{ vox: v, opts: { ...LOOK, size: 0.02, origin: [20, 26.5, 4] } }] }
}

export const TOYS: Record<string, () => Part> = { party_bomb: partyBomb.full, turret: () => turret('full'), shield: shield.full, heal_ring: healRing.full, hook, pad, vent, zip_post: zipPost, zip_handle: zipHandle }

// ---------- far away ----------

const plain = (name: string, unit: number, origin: [number, number, number], blocks: Block[], children?: Part[]): Part => ({ name, solids: { unit, origin, blocks }, ...(children && { children }) })
export const TOYS_FAR: Record<string, { lod1?: () => Part; lod2: () => Part }> = {
  party_bomb: partyBomb, turret: { lod1: () => turret('lod1'), lod2: () => ({
    name: 'turret', children: [
      plain('base', 0.04, [10, 0, 10], [[1, 0, 1, 18, 1, 18, p.woodGrip, 'xXzZ'], [6, 0, 6, 8, 18, 8, p.woodGrip, 'yY'], [3.4, 17, 3.4, 13.2, 3, 13.2, p.coralGun], [8, 20, 8, 4, 3, 4, p.chrome, 'yY']]),
      { ...plain('head', 0.04, [8, 0, 11], [[0, 0, 0, 16, 12, 22, blend([p.chrome])], [-0.1, 4, -0.1, 16.2, 3, 22.2, p.team, 'yY'], [4, 11, 6, 2, 6, 11, p.toast, 'y'], [10, 11, 6, 2, 6, 11, p.toast, 'y'], [3, 2, -6, 10, 2, 6, p.gunmetal, 'Z']]), at: [0, 0.92, 0], children: [{ name: 'muzzle', at: [0, 0.12, -0.68] }] },
    ],
  }) }, shield,
  hook: { lod2: () => plain('hook', 0.022, [8, 8, 23], [[4.6, 4.6, 0, 6.8, 6.8, 10, p.coralGun], [4.8, 4.8, 10, 6.4, 6.4, 8, p.linen, 'z'], [7, 7, 18, 2, 2, 6, p.steel, 'z'], [0, 2.6, 11, 16, 1.6, 8, p.steelPale], [7.2, 9, 11, 1.6, 7, 8, p.steelPale]]) },
  pad: {
    lod1: () => plain('pad', 0.05, [20, 0, 20], [
      ...([[0, 13, 40, 14], [2, 8, 36, 24], [5, 5, 30, 30], [8, 2, 24, 36], [13, 0, 14, 40]] as const).flatMap(([x, z, w, d]): Block[] => [[x, 2, z, w, 1.9, d, p.iron], [x, 3.9, z, w, 1.1, d, p.coralGun, 'y']]),
      [5, 5, 12, 30, 0.08, 16, p.net, 'yxXzZ'], [12, 5, 5, 16, 0.08, 30, p.net, 'yxXzZ'], [8, 5, 8, 24, 0.08, 24, p.net, 'yxXzZ'],
      ...[11, 18].flatMap((z) => [0, 1, 2, 3].flatMap((i): Block[] => [[18 - i * 2, 5.1, z + i * 2, 2, 0.05, 4, p.coralGun, 'yxXzZ'], [20 + i * 2, 5.1, z + i * 2, 2, 0.05, 4, p.coralGun, 'yxXzZ']])),
    ]),
    lod2: () => plain('pad', 0.05, [20, 0, 20], [[0, 2, 8, 40, 3, 24, p.coralGun], [8, 2, 0, 24, 3, 40, p.coralGun], [4, 2, 4, 32, 2.8, 32, p.coralGun, 'y'], [7, 5, 7, 26, 0.1, 26, p.net, 'yxXzZ'], [14, 5.1, 14, 12, 0.1, 12, p.padRing, 'yxXzZ']]),
  },
  vent: { lod2: () => plain('vent', 0.05, [20, 0, 20], [[0, 0, 8, 40, 5, 24, p.tealGun, 'y'], [8, 0, 0, 24, 5, 40, p.tealGun, 'y'], [4, 0, 4, 32, 4.9, 32, p.tealGun, 'y'], [6, 5, 6, 28, 0.1, 28, p.shadow, 'yxXzZ'], [16, 5, 16, 8, 2, 8, p.coralGun, 'y'], [7, 5, 19, 1, 9, 1, p.redPaint, 'y'], [31, 5, 20, 1, 9, 1, p.linen, 'y']], [{ ...plain('blades', 0.05, [16, 0, 16], [[2, 2.8, 12, 28, 0.1, 8, p.cream2, 'yxXzZ'], [12, 2.8, 2, 8, 0.1, 28, p.cream2, 'yxXzZ']]), at: [0, 0.12, 0] }]) },
  zip_post: { lod2: () => plain('zip_post', 0.05, [12, 0, 12], [[4, 0, 4, 16, 11, 16, p.rust, 'y'], [10, 11, 10, 4, 42, 4, p.beamPale, 'yY'], [8, 52, 8, 8, 9.4, 8, blend([p.coralGun, p.chrome, p.iron])], [4, 20, 6, 16, 12, 1.6, p.linen], [14, 45, 12, 8, 5, 1, p.redPaint]]) },
  zip_handle: { lod2: () => plain('zip_handle', 0.02, [20, 26.5, 4], [[2, -0.6, 1.6, 36, 4, 4, blend([p.woodGrip, p.redPaint])], [10, 7, 3, 20, 2, 2, p.chrome], [2.4, 3, 3, 8, 4.4, 2, p.chrome], [29.6, 3, 3, 8, 4.4, 2, p.chrome], [17, 9, 1, 6, 17.6, 6, blend([p.coralGun, p.iron, p.chrome])]]) },
}
