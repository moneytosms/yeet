// The island's houses, harbour, cover and plants. Several of these stand on the other maps too.
import { ISLAND_PLANS } from '../../src/shared/props/island-plans.ts'
import { ISLAND_PROPS, type IslandPropId } from '../../src/shared/props/island.ts'
import type { Part as Solid } from '../../src/shared/props/def.ts'
import { smooth, type Drawn, type P3, type Smooth } from '../bevel.ts'
import { flat, hash, mat, type Mat } from '../voxel.ts'
import { building, FURN as f, glow, lamp as light, rail, wall as planWall, type Coat } from './rooms.ts'

const one = (c: string) => mat(c, { pattern: flat, steps: [0] })
const m = {
  cream: one('#efe0c4'), coral: one('#d98f74'), sage: one('#a9bb93'), white: one('#f5ecda'), stone: one('#a8a394'), stoneDark: one('#837f73'), tile: one('#c0694c'), tileDark: one('#a65840'), teal: one('#4f8f88'), tealDark: one('#3b6d68'),
  wood: one('#a9764f'), woodPale: one('#c69a6b'), woodDark: one('#6f4b35'), drift: one('#b89b78'), driftB: one('#a48767'), sand: one('#d8bd8c'), sandDark: one('#c2a574'), rust: one('#a3573a'), steel: one('#8b938d'), dark: one('#2f3a36'),
  leaf: one('#6f9a4e'), leafB: one('#5a8545'), leafC: one('#86ad58'), pine: one('#4c7548'), pineB: one('#5c8752'), pineC: one('#6d9a5c'), bark: one('#7a5a43'), bloom: one('#e58f7a'), rock: one('#9a958a'), rockB: one('#a9a498'), water: one('#5cb7ae'), fish: one('#e07f5c'), fishB: one('#f0b08c'),
}
const floorOf = (a: string, b: string): [Mat, Mat] => [one(a), one(b)]
const base = { step: m.woodPale, post: m.stone, rail: m.white, ceiling: one('#e4d6bd'), glass: [f.glass, f.glass, glow.warm], frame: m.white, trim: m.white }
const COATS = {
  cream: { ...base, wall: m.cream, foot: m.stone, inner: one('#ead9bd'), dado: m.teal, floor: floorOf('#b98a62', '#ad7f59'), shutter: m.teal },
  coral: { ...base, wall: m.coral, foot: m.stoneDark, inner: one('#dfe0cd'), dado: m.sage, floor: floorOf('#c9b08c', '#bda37f'), shutter: m.white },
  sage: { ...base, wall: m.sage, foot: m.stone, inner: m.cream, dado: m.coral, floor: floorOf('#b98a62', '#ad7f59'), shutter: m.coral },
  steel: { ...base, wall: m.teal, foot: m.tealDark, inner: one('#8fb3a6'), dado: m.tealDark, trim: m.steel, frame: m.white, floor: floorOf('#999', '#999') },
} satisfies Record<string, Coat>
const bev = (s: Smooth, b = 0.05) => (s.level ? 0 : b)
const draw = (id: IslandPropId, make: (s: Smooth, solid: Solid[]) => void, ground = true): Drawn => smooth(id, ISLAND_PROPS[id].size[1], (s) => make(s, ISLAND_PROPS[id].solid as Solid[]), { ground })

/** Terracotta edge all round a flat roof, `y` at its underside. */
const eaves = (s: Smooth, w: number, d: number, y: number, z = 0) => { for (const [a, b, i, j] of [[0, d / 2, w + 0.2, 0.2], [0, -d / 2, w + 0.2, 0.2], [w / 2, 0, 0.2, d], [-w / 2, 0, 0.2, d]] as const) s.box(m.tile, a, y, z + b, i, 0.3, j, bev(s))
  // A gutter under the long edges, and a pipe down one corner at each end.
  s.near(() => { for (const e of [-1, 1]) { s.tube(m.white, [[-w / 2 - 0.05, y + 0.02, z + e * (d / 2 + 0.1)], [w / 2 + 0.05, y + 0.02, z + e * (d / 2 + 0.1)]], 0.06, 7); s.tube(m.white, [[e * (w / 2 - 0.1), y, z + e * (d / 2 + 0.1)], [e * (w / 2 - 0.1), 0.05, z + e * (d / 2 + 0.1)]], 0.05, 7) } })
}
const vines = (s: Smooth, x: number, y: number, z: number, n: number) => s.near(() => { for (let k = 0; k < n; k++) s.ball(k % 3 ? m.leafB : m.bloom, x + (hash(k, 3) - 0.5) * 0.5, y - k * 0.3, z, 0.17, 0.17, 6) })
const house = (id: 'house_a' | 'house_c', coat: Coat) => draw(id, (s) => { building(s, ISLAND_PLANS[id], coat); eaves(s, 9, 8, 4.1); light(s, 0, 4, 1); vines(s, 4.2, 3.8, 3.95, 9) })
const boards = (s: Smooth, x: number, y: number, w: number, h: number, seed: number) => {
  if (s.level === 2) {
    s.face(m.wood, [[x - w / 2 - 0.05, y + 0.08, 0.04], [x + w / 2 + 0.05, y + 0.08, 0.04], [x + w / 2 + 0.05, y + h - 0.06, 0.04], [x - w / 2 - 0.05, y + h - 0.06, 0.04]])
    return
  }
  s.box(m.dark, x, y, 0.01, w, h, 0.03, 0, { skip: 'z' })
  if (s.level === 1) {
    for (const f of [0.18, 0.62]) s.box(f < 0.5 ? m.wood : m.woodPale, x, y + f * h - h * 0.16, 0.055, w + 0.24, h * 0.34, 0.05, 0, { skip: 'z' })
  } else {
    for (let i = 0; i < 4; i++) s.at(x, y + (i + 0.5) * h / 4, 0.06, 0, () => s.box(i % 2 ? m.wood : m.woodPale, 0, -h * 0.1, 0, w + 0.3, h * 0.2, 0.06, 0, { skip: 'z' }), 0, (hash(seed, i) - 0.5) * 8)
  }
}
const rock = (id: 'rock_a' | 'rock_b', w: number, h: number, d: number, seed: number) => draw(id, (s) => {
  s.stone(m.rock, 0, 0, 0, w, h, d, seed, 0.12)
  // A shoulder leaning on it and crumbs at its foot.
  s.mid(() => s.at(-w * 0.25, 0, d * 0.17, 14, () => s.stone(m.rockB, 0, 0, 0, w * 0.44, h * 0.6, d * 0.54, seed + 2, 0.12)))
  s.near(() => { s.stone(m.rockB, w * 0.36, 0, d * 0.36, w * 0.24, h * 0.26, d * 0.22, seed + 4); s.stone(m.rock, w * 0.42, 0, -d * 0.3, w * 0.16, h * 0.16, d * 0.18, seed + 6) })
})
/** A palm leaf: a rib that rises and bows down under its own weight, with leaflets that fold down and end in teeth. */
const frond = (s: Smooth, a: number, len: number, mt: Mat, y: number, droop = 1) => s.at(0, y, 0, a, () => {
  const n = [6, 4, 2][s.level]!, rib = (t: number): P3 => [0, Math.sin(t * 2.1) * 0.55 - t * t * 0.95 * droop, (t - 0.12 * t * t * droop) * len], wide = (t: number) => 0.09 + Math.sin(Math.min(1, t * 1.12) * Math.PI) ** 0.7 * 0.42 * (1 - t * 0.35)
  for (let k = 0; k < n; k++) for (const e of [-1, 1]) {
    const t = k / n, u = (k + 1) / n, p = rib(t), q = rib(u), w = wide(t), v = k === n - 1 ? 0.02 : wide(u) * (s.level ? 1 : 0.72), out = (c: P3, by: number, ahead: number): P3 => [c[0] + e * by, c[1] - by * 0.42, c[2] + ahead]
    const pts: P3[] = [p, q, out(q, v, 0.05), out(p, w, 0.12)], slope = Math.atan2(q[1] - p[1], q[2] - p[2]), nor: P3[] = pts.map((_, i) => [i > 1 ? e * 0.5 : e * 0.12, Math.cos(slope), -Math.sin(slope)])
    const turn = e > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]
    // Lit from above on both sides, darker below.
    s.face(mt, turn.map((i) => pts[i]!), turn.map((i) => nor[i]!), 0.92 + (k % 2) * 0.08); s.face(mt, [...turn].reverse().map((i) => pts[i]!), [...turn].reverse().map((i) => nor[i]!), 0.72)
  }
})
/** Blades of the windmill and the lattice on them. */
const sail = (s: Smooth, a: number) => s.at(0, 8.8, 2.85, 0, () => { s.box(m.woodDark, 0, 0.2, 0, 0.16, 4, 0.12); s.box(m.white, 0.42, 1, 0.02, 0.66, 3.1, 0.05).near(() => { for (let n = 0; n < 6; n++) s.box(m.wood, 0.42, 1.1 + n * 0.55, 0.03, 0.72, 0.05, 0.08) }) }, 0, a)

export const ISLAND_MODELS: Record<string, Drawn> = {
  house_a: house('house_a', COATS.cream), house_c: house('house_c', COATS.coral),
  villa: draw('villa', (s) => {
    building(s, ISLAND_PLANS.villa, { ...COATS.sage, bare: true })
    eaves(s, 8, 5, 7.7, -1.5); light(s, 0, 3.6, 1.4); light(s, 0, 7.6, -0.4)
    s.near(() => { for (const x of [-3.2, 3.2]) s.can(m.tile, x, 4.98, 3.9, 0.12, 0.2, 8, 0.15).ball(m.leafB, x, 5.25, 3.9, 0.15, 0.15, 7) })
  }),
  house_b: draw('house_b', (s) => {
    s.box({ all: m.coral, y: m.stone }, 0, 0, 0, 7, 6.5, 7, 0, { skip: 'Y' }).box({ all: m.tile, Y: m.tileDark }, 0, 6.35, 0, 7.2, 0.17, 7.2, bev(s))
    for (const [n, x, z] of [[0, 0, 3.5], [1, 3.5, 0], [2, 0, -3.5], [3, -3.5, 0]] as const) s.at(x, 0, z, n * 90, () => {
      s.box(m.stoneDark, 0, 0, 0.02, 7, 0.6, 0.08, 0, { skip: 'zxXy' })
      if (!n) boards(s, 0, 0.05, 1.5, 2.3, 8)
      for (const u of n ? [-1.8, 1.8] : [-2.3, 2.3]) boards(s, u, 1.1, 1.1, 1.3, n * 5 + u)
      for (const u of [-1.8, 1.8]) boards(s, u, 4, 1.1, 1.3, n * 7 + u)
      s.mid(() => s.box(m.white, 0, 3.2, 0.02, 7.06, 0.2, 0.1, 0, { skip: 'z' }))
    })
    s.mid(() => { for (const x of [-3.35, 3.35]) for (const z of [-3.35, 3.35]) s.box(m.white, x, 0, z, 0.4, 6.4, 0.4) }).box(m.stone, 2, 6.5, -2, 0.8, 0.9, 0.8, bev(s)).box(m.tile, 2, 7.35, -2, 0.95, 0.13, 0.95)
  }),
  tower: draw('tower', (s) => {
    const p = ISLAND_PLANS.tower, [core, ...posts] = p.posts
    s.box(m.cream, ...core!, 0)
    for (const y of [0, 2.4, 4.9, 7.4]) s.box(m.coral, 0, y + 0.02, 0, 2.66, 0.5, 2.66, 0, { skip: 'yY' })
    for (const q of posts) s.box(m.woodDark, ...q, 0)
    for (const [x, y, z, w, h, d] of p.steps) s.box(m.woodPale, x, y + h - 0.16, z, w, 0.16, d, bev(s, 0.02)).box(m.woodDark, x, y, z, w - 0.1, h - 0.16, d - 0.1, 0, { skip: s.level === 2 ? 'yY' : 'Y' })
    for (const [x, y, z, w, h, d] of p.floors.slice(0, 2)) s.box({ all: m.white, Y: m.woodPale, y: m.wood }, x, y, z, w, h, d, bev(s))
    s.box({ all: m.tile, y: m.cream }, 0, 12.6, 0, 7.1, 0.25, 7.1, bev(s)).box(m.tileDark, 0, 12.85, 0, 5.2, 0.15, 5.2, bev(s))
    for (const q of p.rails) rail(s, q, m.white)
    s.mid(() => light(s, 0, 12.6, 0))
    s.box(m.teal, 0, 12.58, 3.52, 3, 0.42, 0.06, 0, { skip: 'yYz' }).mid(() => s.text(m.white, 'LOOKOUT', 0, 12.64, 3.55, 0.06))
  }),
  warehouse: draw('warehouse', (s, solid) => {
    for (const x of [-1, 1] as const) {
      if (s.level === 2) {
        const w = 0.5, wx = 5.75 * x
        s.box(m.teal, wx, 0, -7.1, w, 5.5, 1.8, 0, { skip: 'yYz' }).box(m.teal, wx, 0, -2.5, w, 5.5, 2.6, 0, { skip: 'yY' })
        s.box(m.teal, wx, 0, 2.5, w, 5.5, 2.6, 0, { skip: 'yY' }).box(m.teal, wx, 0, 7.1, w, 5.5, 1.8, 0, { skip: 'yYZ' })
        for (const z of [-5, 5]) s.box(m.teal, wx, 0, z, w, 1.2, 2.4, 0, { skip: 'yzZ' }).box(m.teal, wx, 2.9, z, w, 2.6, 2.4, 0, { skip: 'yYzZ' })
        s.box(m.teal, wx, 2.9, 0, w, 2.6, 2.4, 0, { skip: 'yYzZ' })
      } else {
        planWall(s, { x: 5.75 * x, from: -8, to: 8, h: 5.5, t: 0.5, out: x, gaps: [{ at: -5, w: 2.4, sill: 1.2, top: 2.9 }, { at: 0, w: 2.4 }, { at: 5, w: 2.4, sill: 1.2, top: 2.9 }] }, COATS.steel)
      }
    }
    s.box({ all: m.steel, Y: m.coral, y: m.steel }, 0, 5.5, 0, 12.1, 0.6, 16.1, bev(s))
    for (const [k, q] of solid.slice(-2).entries()) { s.box(m.white, ...q, 0); s.at(0, 0, k ? -8 : 8, k * 180, () => s.text(m.tealDark, 'FRAGILE-ISH', 0, 4.58, 0.02, 0.15)) }
    s.mid(() => { for (const z of [-4.5, 0, 4.5]) light(s, 0, 5.5, z, 5, 0.5) })
    s.near(() => { for (let z = -7; z <= 7; z += 2) s.box(m.coral, 0, 6.1, z, 11.8, 0.09, 0.3); for (const x of [-6.02, 6.02]) for (const z of [-7.8, -2.6, 2.6, 7.8]) s.box(m.tealDark, x, 0, z, 0.1, 5.5, 0.24) })
  }),
  dock: draw('dock', (s, [, ...posts]) => {
    const n = s.level === 2 ? 1 : s.level ? 7 : 14, w = 14 / n
    for (let k = 0; k < n; k++) s.box(k % 2 ? m.drift : m.driftB, 0, 0.32, -7 + w * (k + 0.5), 4, 0.18, w - (n > 1 ? 0.06 : 0), bev(s, 0.02))
    for (const x of [-1.5, 1.5]) s.box(m.woodDark, x, 0, 0, 0.3, 0.32, 14)
    for (const [x, y, z, , h] of posts) s.can(m.woodDark, x, y, z, 0.2, h, 8)
  }, false),
  bridge: draw('bridge', (s, [deck, ...sides]) => {
    const n = s.level === 2 ? 1 : 12
    s.box(m.stoneDark, 0, 0, 0, 4.9, 0.44, 14)
    for (let k = 0; k < n; k++) s.box(k % 2 ? m.drift : m.driftB, 0, 0.44, -7 + (14 / n) * (k + 0.5), deck![3], 0.16, 14 / n - (n > 1 ? 0.06 : 0), bev(s, 0.02))
    for (const q of sides) rail(s, q, m.woodDark)
  }),
  boat: draw('boat', (s, solid) => {
    const [cabin, mast] = solid.slice(-2)
    const ring = (y: number, w: number, a: number, b: number): P3[] => [[-w * 0.8, y, -a], [w * 0.8, y, -a], [w, y, -a * 0.5], [w, y, b * 0.45], [w * 0.62, y, b * 0.8], [0, y, b], [-w * 0.62, y, b * 0.8], [-w, y, b * 0.45], [-w, y, -a * 0.5]]
    const rows: [P3[], Mat][] = [[ring(0, 1.45, 4.3, 4.2), m.tealDark], [ring(0.5, 1.7, 4.4, 4.5), m.white], [ring(1.15, 1.8, 4.5, 4.7), m.coral], [ring(1.4, 1.82, 4.5, 4.8), m.coral]]
    for (let r = 0; r < 3; r++) { const a = rows[r]![0], b = rows[r + 1]![0]; for (let k = 0; k < 9; k++) s.face(rows[r]![1], [a[(k + 1) % 9]!, a[k]!, b[k]!, b[(k + 1) % 9]!]) }
    const deck = rows[3]![0]; for (let k = 1; k < 8; k++) s.face(m.woodPale, [deck[0]!, deck[k + 1]!, deck[k]!])
    const [x, y, z, w, h, d] = cabin!
    s.box(m.white, x, y, z, w, h - 0.12, d, bev(s, 0.08)).box(m.teal, x, y + h - 0.12, z, w + 0.2, 0.12, d + 0.2, bev(s, 0.03))
    for (const [q, i, j] of [[0, 0, d / 2], [90, w / 2, 0], [-90, -w / 2, 0]] as const) s.at(x + i, y + 0.75, z + j, q, () => s.box(f.glass, 0, 0, 0.01, 1.5, 0.55, 0.04, 0, { skip: 'z' }))
    s.can(m.woodDark, mast![0], mast![1], mast![2], 0.07, 1.8, 6)
    s.near(() => { s.box(m.wood, 0, 1.4, 1.4, 1.3, 0.12, 0.9, 0.03) })
  }),
  container: draw('container', (s, [q]) => {
    s.box(m.teal, 0, 0, 0, 2.5, 2.6, 5.9, 0)
    for (const x of [-1.22, 1.22]) { for (const z of [-2.92, 2.92]) s.box(m.tealDark, x, 0, z, 0.16, q![4], 0.16); for (const y of [0, 2.46]) s.box(m.tealDark, x, y, 0, 0.16, 0.14, 5.7) }
    s.near(() => { for (const e of [-1, 1]) for (let n = 0; n < 9; n++) s.box(m.teal, e * 1.26, 0.18, -2.4 + n * 0.6, 0.06, 2.24, 0.3, 0, { tone: 1.06, skip: e > 0 ? 'xyY' : 'XyY' }) })
    s.mid(() => { for (const x of [-0.6, 0.6]) s.box(m.teal, x, 0.12, 2.95, 1.1, 2.34, 0.05, bev(s, 0.02), { tone: 1.05 }); for (const x of [-0.2, 0.2]) s.box(m.white, x, 0.2, 2.99, 0.05, 2.2, 0.05); for (const y of [0, 2.46]) for (const z of [-2.95, 2.95]) s.box(m.tealDark, 0, y, z, 2.4, 0.14, 0.12) })
  }),
  crate: draw('crate', (s) => {
    s.box(m.woodPale, 0, 0, 0, 1.32, 1.36, 1.32, 0)
    s.mid(() => { for (let n = 0; n < 4; n++) s.at(0, 0, 0, n * 90, () => { for (const y of [0.02, 1.22]) s.box(m.wood, 0, y, 0.66, 1.4, 0.18, 0.08, bev(s, 0.02)); for (const x of [-0.61, 0.61]) s.box(m.wood, x, 0.2, 0.66, 0.18, 1.02, 0.07); s.near(() => s.at(0, 0.71, 0.665, 0, () => s.box(m.wood, 0, -0.07, 0, 1.4, 0.14, 0.04, 0, { skip: 'z' }), 0, 40)) }) })
  }),
  barrel: draw('barrel', (s) => { s.lathe((i) => (i === 1 || i === 3 ? m.white : m.coral), 0, 0, 0, [[0.38, 0], [0.42, 0.3], [0.43, 0.4], [0.43, 0.8], [0.42, 0.9], [0.38, 1.18], [0.34, 1.2], [0, 1.16]], 12); s.near(() => s.can(m.dark, 0.15, 1.16, 0, 0.07, 0.06, 6)) }),
  wall: draw('wall', (s) => {
    s.box(m.stone, 0, 0, 0, 6, 2.2, 0.5, 0).box(m.cream, 0, 2.2, 0, 6.1, 0.2, 0.62, bev(s)).box(m.stoneDark, 0, 0, 0, 6, 0.35, 0.62, bev(s))
    s.near(() => { for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) if (hash(r, k, 5) > 0.2) for (const e of [-1, 1]) s.box(hash(r, k, 9) > 0.5 ? m.rockB : m.rock, -2.4 + k * 1.5 + (r % 2) * 0.35 - 0.1, 0.42 + r * 0.44, e * 0.25, 1.2 + hash(r, k) * 0.2, 0.4, 0.08, 0.03, { skip: e > 0 ? 'z' : 'Z' }) })
  }),
  fence: draw('fence', (s) => { for (const x of [-1.9, 0, 1.9]) s.box(m.woodDark, x, 0, 0, 0.16, 1.1, 0.18, bev(s, 0.03)); for (const y of [0.12, 0.48, 0.84]) s.box(m.woodPale, 0, y, 0, 4, 0.18, 0.08, bev(s, 0.02)) }),
  sandbags: draw('sandbags', (s) => {
    if (s.level === 2) { s.box(m.sand, 0, 0, 0, 3, 1.1, 0.85); return }
    for (let r = 0; r < 4; r++) { const n = r % 2 ? 4 : 5; for (let k = 0; k < n; k++) s.box(hash(r, k) > 0.5 ? m.sand : m.sandDark, (k - (n - 1) / 2) * 0.62 + (hash(k, r) - 0.5) * 0.04, r * 0.27, 0, 0.6, 0.29, 0.92 - r * 0.05, s.level ? 0 : 0.1) }
  }),
  rock_a: rock('rock_a', 3.27, 2.4, 2.87, 12), rock_b: rock('rock_b', 1.75, 1.08, 1.55, 7),
  bush: draw('bush', (s) => {
    for (const [k, [x, y, z, r, q]] of ([[0, 0.5, 0, 0.6, m.leaf], [-0.5, 0.34, 0.2, 0.42, m.leafB], [0.5, 0.36, -0.1, 0.44, m.leafC], [0.1, 0.32, 0.42, 0.38, m.leaf], [-0.12, 0.34, -0.42, 0.4, m.leafB]] as const).entries()) if (s.level < 2 || k < 3) s.puff(q, x, y, z, r, r * 0.84, k + 2, k ? 10 : 13)
    s.near(() => { for (let n = 0; n < 7; n++) { const a = n * 2.4, h = 0.25 + hash(n) * 0.6; s.puff(m.bloom, Math.sin(a) * 0.58 * Math.cos(h), 0.52 + Math.sin(h) * 0.5, Math.cos(a) * 0.55 * Math.cos(h), 0.09, 0.08, n, 6) } })
  }),
  palm: draw('palm', (s) => {
    // The trunk leans, thickens at the foot and carries old leaf scars.
    const n = [7, 4, 1][s.level]!, lean = (y: number) => 0.045 * y * y * 0.16
    for (let k = 0; k < n; k++) { const y0 = (k / n) * 5.5, y1 = ((k + 1) / n) * 5.5, r = (y: number) => 0.15 + 0.15 * (1 - y / 5.5) ** 2.2, x = lean(y0); s.at(x, y0, 0, 0, () => s.lathe(k % 2 ? m.bark : m.wood, 0, 0, 0, s.level ? [[r(y0), 0], [r(y1), y1 - y0 + 0.03]] : [[r(y0) * 0.97, 0], [r(y1) * 1.13, y1 - y0 - 0.06], [r(y1) * 1.02, y1 - y0 + 0.03]], 7), 0, -(Math.atan2(lean(y1) - x, y1 - y0) * 180) / Math.PI) }
    s.at(lean(5.5), 5.45, 0, 0, () => {
      const c = [9, 7, 5][s.level]!
      for (let k = 0; k < c; k++) frond(s, (k * 360) / c + (k % 2) * 9, 2.35 - (k % 3) * 0.16, k % 2 ? m.leaf : m.leafC, (k % 3) * 0.1, 1.05 - (k % 3) * 0.28)
      s.mid(() => { for (const a of [0, 2.1, 4.2]) s.ball(m.woodDark, Math.sin(a) * 0.24, -0.12, Math.cos(a) * 0.24, 0.17, 0.17, 7) })
      s.near(() => { for (const a of [40, 160, 280]) frond(s, a, 1.1, m.leafC, 0.12, -0.5) })
    })
  }),
  pine: draw('pine', (s) => {
    s.can(m.bark, 0, 0, 0, 0.3, 2.4, 7, 0.22)
    const rows = [[0.95, 1.95, 2.35, m.pine], [2.25, 1.66, 2.15, m.pineB], [3.5, 1.32, 1.95, m.pine], [4.65, 0.98, 1.75, m.pineB], [5.7, 0.62, 1.8, m.pineC]] as const
    for (const [k, [y, r, h, q]] of rows.entries()) s.skirt(q, 0, y, 0, r, h, k + 1)
  }),
  lamp: draw('lamp', (s) => { s.can(m.dark, -0.3, 0, 0, 0.13, 4.6, 8, 0.08).box(m.dark, 0, 4.55, 0, 0.75, 0.1, 0.1).box(glow.warm, 0.28, 4.22, 0, 0.34, 0.36, 0.34).box(m.dark, 0.28, 4.58, 0, 0.5, 0.12, 0.5, bev(s, 0.03)).box(m.dark, 0.28, 4.16, 0, 0.4, 0.06, 0.4); s.mid(() => s.can(m.dark, 0.28, 4.7, 0, 0.05, 0.25, 6)); s.near(() => s.can(m.dark, -0.3, 0, 0, 0.24, 0.35, 8, 0.16)) }),
  ramp: draw('ramp', (s, solid) => { for (const [x, y, z, w, h, d] of solid) s.box(m.woodPale, x, h - 0.14, z, w, 0.14, d + 0.04, bev(s, 0.03)).box(m.wood, x, y, z, w - 0.12, h - 0.14, d, 0, { skip: 'yY' }) }),
  fountain: draw('fountain', (s) => {
    s.lathe((i) => (i === 3 ? m.cream : m.stone), 0, 0, 0, [[3.35, 0], [3.35, 0.5], [3.45, 0.55], [3.45, 0.75], [3, 0.75], [3, 0.5]], 20)
    s.lathe(m.water, 0, 0, 0, [[3, 0.6], [0, 0.62]], 20).lathe(m.stone, 0, 0.6, 0, [[1.15, 0], [0.9, 0.3], [0.8, 1.7], [1.2, 2.1], [0, 2.2]], 12)
    // A fish on its tail, very pleased with itself.
    s.lathe((i) => (i < 1 ? m.fishB : m.fish), 0, 2.7, 0, [[0.5, 0], [0.95, 0.5], [1.12, 1.4], [0.95, 2.3], [0.55, 3], [0.3, 3.5]], 12, true)
    s.prism(m.fishB, 'z', -0.12, 0.3, [[-1.1, 7.1], [0, 6], [1.1, 7.1], [0, 6.7]]).prism(m.fishB, 'z', -0.12, 0.3, [[0, 6], [1.1, 7.1], [0.7, 6.3]])
    s.mid(() => { for (const x of [-1, 1]) s.ball(m.white, x * 0.6, 3.75, 0.85, 0.26, 0.26, 8).ball(m.dark, x * 0.65, 3.78, 1.04, 0.12, 0.12, 6); s.ball(m.fishB, 0, 3.1, 0.95, 0.32, 0.14, 8) })
  }),
  windmill: draw('windmill', (s) => {
    s.lathe((i) => (i === 0 ? m.stone : i === 2 || i === 3 || i === 4 ? m.woodPale : i > 5 ? m.tile : m.cream), 0, 0, 0, [[2.65, 0], [2.5, 0.8], [2.4, 4], [3.4, 4.05], [3.4, 4.4], [2.2, 4.4], [2.05, 8.5], [2.25, 8.5], [1.8, 9.7], [0, 10.8]], 12)
    s.at(0, 0, 2.46, 0, () => boards(s, 0, 0.1, 1.2, 2.2, 3))
    s.box(m.woodDark, 0, 8.55, 2.3, 0.45, 0.45, 1.4, 0)
    for (const a of [12, 102, 192, 282]) sail(s, a)
    // Align upper windows cleanly on the outside face of the tapered wall (radius ~2.16 at y=5.6, ~2.10 at y=7.2).
    s.mid(() => { for (const [y, z] of [[5.6, 2.16], [7.2, 2.1]] as const) s.at(0, y, z, 0, () => s.box(m.white, 0, 0, 0, 0.96, 0.96, 0.12, bev(s, 0.02)).box(f.glass, 0, 0.1, 0.035, 0.72, 0.72, 0.08)) })
  }),
}
