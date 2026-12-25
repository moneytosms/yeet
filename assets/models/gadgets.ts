// What players throw and put down: kitchen things that have had enough.
import { smooth, type Opt, type V3 } from '../smooth.ts'
import { hash, type Mat } from '../voxel.ts'
import type { Part } from '../glb.ts'
import { blend, type Block } from '../solids.ts'
import * as p from '../palette.ts'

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

export const GADGETS: Record<string, () => Part> = { party_bomb: partyBomb.full, turret: () => turret('full'), shield: shield.full, heal_ring: healRing.full }

// ---------- far away ----------

const plain = (name: string, unit: number, origin: [number, number, number], blocks: Block[], children?: Part[]): Part => ({ name, solids: { unit, origin, blocks }, ...(children && { children }) })
export const GADGETS_FAR: Record<string, { lod1?: () => Part; lod2: () => Part }> = {
  party_bomb: partyBomb, turret: { lod1: () => turret('lod1'), lod2: () => ({
    name: 'turret', children: [
      plain('base', 0.04, [10, 0, 10], [[1, 0, 1, 18, 1, 18, p.woodGrip, 'xXzZ'], [6, 0, 6, 8, 18, 8, p.woodGrip, 'yY'], [3.4, 17, 3.4, 13.2, 3, 13.2, p.coralGun], [8, 20, 8, 4, 3, 4, p.chrome, 'yY']]),
      { ...plain('head', 0.04, [8, 0, 11], [[0, 0, 0, 16, 12, 22, blend([p.chrome])], [-0.1, 4, -0.1, 16.2, 3, 22.2, p.team, 'yY'], [4, 11, 6, 2, 6, 11, p.toast, 'y'], [10, 11, 6, 2, 6, 11, p.toast, 'y'], [3, 2, -6, 10, 2, 6, p.gunmetal, 'Z']]), at: [0, 0.92, 0], children: [{ name: 'muzzle', at: [0, 0.12, -0.68] }] },
    ],
  }) }, shield,
}
