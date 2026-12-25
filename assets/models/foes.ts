// The wind-up ducks of the missions mode and what belongs to them: smooth tin, rivets and a key on every back.
// Drawn in centimetres. `body`, `head`, `jaw`, `wing_l`, `wing_r`, `foot_l`, `foot_r` and `key` move in the game. The coat is the
// 'team' material, so one model comes in any colour and can flash when hit.
import { Forge, skin, type Detail, type Skin, type V3 } from '../forge.ts'
import * as p from '../palette.ts'

const coat = skin('team', '#ffffff', 0.45), shade = skin('team', '#c4bcb0', 0.5), pale = skin('team', '#ffffff', 0.4, 0, 1.2)
const bill = skin('paint', p.bill, 0.45, 0, 1.2, 1), dark = skin('steel', p.iron, 0.5, 0.6, 1.5, 0.75), steel = skin('worn', p.steelPale, 0.35, 0.8, 1.2)
const red = skin('paint', p.redPaint, 0.4, 0.1, 1.3, 1.05), linen = skin('paint', p.linen, 0.6), ember = skin('glow', '#ff7a3c', 1), white = skin('paint', '#f6efe2', 0.4)
const olive = skin('paint', p.oliveGun, 0.55), leather = skin('paint', p.leather, 0.7), teal = skin('paint', p.tealGun, 0.5, 0.1, 1.3, 0.8), rock = skin('paint', p.stoneDark, 0.9, 0, 1.2, 0.55)
const cork = skin('paint', p.driftA, 0.9), wood = skin('paint', p.warmX, 0.7), rope = skin('paint', p.ropeFlat, 0.9), black = skin('bore', '#1b1614', 0.4)

type Draw = (g: Forge) => void
interface Look { k: number; body?: [number, number, number]; head?: number; neck?: number; teeth?: boolean; belly?: boolean; key?: number }

/** A butterfly key whose axis runs straight back from `f`. */
function key(g: Forge, y: number, f: number, k: number, s: Skin = red) {
  g.turn([[f, 0], [f, 0.06 * k], [f - 0.36 * k, 0.06 * k], [f - 0.36 * k, 0]], y, steel).turn([[f - 0.02 * k, 0], [f - 0.02 * k, 0.11 * k], [f - 0.07 * k, 0.11 * k], [f - 0.07 * k, 0]], y, steel)
  const m = f - 0.34 * k, w = 0.045 * k
  for (const x of [-1, 1]) g.turn([[m + w, 0.1 * k], [m + w, 0.2 * k], [m + w * 0.4, 0.235 * k], [m - w * 0.4, 0.235 * k], [m - w, 0.2 * k], [m - w, 0.1 * k], [m + w, 0.1 * k]], y, s, { x: x * 0.21 * k })
  g.ball([0, y, m], 0.09 * k, 0.09 * k, 0.07 * k, steel)
}

/** A duck about 1.7 k tall. Everything hangs on `k`, so it can be a toy or a monument. */
function duck(g: Forge, o: Look): { head: V3; r: number } {
  const { k } = o, [bw, bh, bl] = o.body ?? [0.45, 0.41, 0.58], r = (o.head ?? 0.33) * k, by = 0.32 * k + bh * k, hy = by + bh * k * 0.55 + (o.neck ?? 0.25) * k, hf = bl * k * 0.55
  for (const x of [-1, 1]) {
    g.part(x < 0 ? 'foot_l' : 'foot_r', [x * bw * 0.5 * k, 0.4 * k, 0])
    g.rod([x * bw * 0.5 * k, 0.42 * k, 0], [x * bw * 0.5 * k, 0.07 * k, 0], 0.045 * k, steel)
    g.sweep([[x * bw * 0.5 * k, 0.05 * k, -0.08 * k], [x * bw * 0.55 * k, 0.045 * k, 0.12 * k], [x * bw * 0.6 * k, 0.03 * k, 0.32 * k]], [0.05 * k, 0.05 * k, 0.028 * k], bill, { wide: [1.2, 2.6, 5.4] })
  }
  g.part('body', [0, 0.4 * k, 0])
  g.ball([0, by, 0], bw * k, bh * k, bl * k, coat)
  // Two halves of pressed tin, with the rim and rivets that hold them together.
  g.ball([0, by - 0.02 * k, 0], (bw + 0.018) * k, 0.035 * k, (bl + 0.018) * k, shade)
  if (g.d === 3) for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, at = (d: number): V3 => [Math.cos(a) * (bw + d) * k, by + 0.045 * k, Math.sin(a) * (bl + d) * k]; g.sweep([at(0), at(0.026)], [0.017 * k, 0.009 * k], steel, { steps: 1, blunt: true, n: 7 }) }
  if (o.belly) g.ball([0, by - 0.05 * k, bl * 0.42 * k], bw * 0.7 * k, bh * 0.72 * k, bl * 0.64 * k, linen)
  g.sweep([[0, by, -bl * 0.75 * k], [0, by + 0.05 * k, -bl * 1.08 * k], [0, by + 0.2 * k, -bl * 1.28 * k]], [0.2 * k, 0.14 * k, 0.035 * k], coat, { wide: [1.2, 1.1, 1.5] })
  g.sweep([[0, by + bh * 0.4 * k, hf * 0.75], [0, hy, hf]], [0.27 * k, r * 0.74], coat)
  for (const x of [-1, 1]) {
    g.part(x < 0 ? 'wing_l' : 'wing_r', [x * bw * 0.92 * k, by + 0.14 * k, 0.12 * k], 'body')
    const e = x * bw * 1.02 * k
    g.sweep([[e, by + 0.08 * k, 0.24 * k], [e + x * 0.05 * k, by, -0.08 * k], [e, by + 0.13 * k, -0.5 * k]], [0.17 * k, 0.2 * k, 0.04 * k], pale, { wide: [0.34, 0.34, 0.5], up: [0, 1, 0] })
    // Feathers along the trailing edge.
    if (g.d >= 2) for (const n of [0, 1, 2]) g.sweep([[e + x * 0.04 * k, by - (0.02 - n * 0.045) * k, (-0.1 - n * 0.07) * k], [e + x * 0.02 * k, by - (0.12 - n * 0.075) * k, (-0.3 - n * 0.09) * k]], [0.07 * k, 0.025 * k], pale, { steps: 1, n: 8, wide: [0.5, 0.5] })
  }
  g.part('key', [0, by + 0.21 * k, 0], 'body')
  key(g, by + 0.21 * k, -bl * 0.8 * k, (o.key ?? 1) * k)
  g.part('head', [0, hy - r * 0.55, hf], 'body')
  g.ball([0, hy, hf], r * 0.97, r, r, coat)
  g.ball([0, hy + r * 0.02, hf], r * 0.99, 0.02 * k, r * 1.02, shade)
  const bf = hf + r * 0.82, y = hy - r * 0.16
  g.sweep([[0, y + r * 0.08, bf - r * 0.1], [0, y + r * 0.02, bf + r * 0.45], [0, y + r * 0.1, bf + r * 0.85]], [r * 0.3, r * 0.2, r * 0.1], bill, { wide: [1.5, 2.4, 3.6] })
  if (o.teeth && g.d >= 2) for (const x of [-1, 1]) for (let n = 0; n < 4; n++) { const t: V3 = [x * r * (0.44 - n * 0.02), y - r * 0.03, bf + r * (0.18 + n * 0.17)]; g.sweep([t, [t[0], t[1] - r * 0.2, t[2]]], [r * 0.075, r * 0.008], steel, { blunt: true, steps: 1 }) }
  for (const x of [-1, 1]) {
    // Wide awake and cross about it.
    g.ball([x * r * 0.47, hy + r * 0.3, hf + r * 0.72], r * 0.29, r * 0.31, r * 0.24, white)
    g.ball([x * r * 0.45, hy + r * 0.26, hf + r * 0.9], r * 0.135, r * 0.15, r * 0.09, ember)
    g.ball([x * r * 0.44, hy + r * 0.26, hf + r * 0.965], r * 0.06, r * 0.075, r * 0.04, black)
    g.sweep([[x * r * 0.14, hy + r * 0.42, hf + r * 1], [x * r * 0.46, hy + r * 0.63, hf + r * 0.88], [x * r * 0.8, hy + r * 0.74, hf + r * 0.55]], [r * 0.09, r * 0.11, r * 0.05], dark, { wide: [1, 1.3, 1] })
  }
  g.part('jaw', [0, y - r * 0.12, bf - r * 0.1], 'head')
  g.sweep([[0, y - r * 0.18, bf - r * 0.1], [0, y - r * 0.2, bf + r * 0.4], [0, y - r * 0.12, bf + r * 0.72]], [r * 0.18, r * 0.13, r * 0.07], skin('paint', p.bill, 0.45, 0, 1.2, 0.8), { wide: [1.7, 2.6, 3.2] })
  if (o.teeth && g.d >= 2) for (const x of [-1, 1]) for (let n = 0; n < 3; n++) { const t: V3 = [x * r * 0.32, y - r * 0.14, bf + r * (0.2 + n * 0.17)]; g.sweep([t, [t[0], t[1] + r * 0.18, t[2]]], [r * 0.07, r * 0.008], steel, { blunt: true, steps: 1 }) }
  g.part('head')
  return { head: [0, hy, hf], r }
}

/** A closed ring lying flat. */
const hoop = (g: Forge, [x, y, f]: V3, R: number, r: number, s: Skin, o: { wide?: number; n?: number } = {}) => {
  const n = o.n ?? 16
  g.sweep(Array.from({ length: n + 1 }, (_, i): V3 => [x + Math.cos((i / n) * Math.PI * 2) * R, y, f + Math.sin((i / n) * Math.PI * 2) * R]), [r, r], s, { blunt: true, steps: 1, up: [0, 1, 0], wide: [o.wide ?? 1, o.wide ?? 1] })
}
/** Height at which the boss's head sits, so that hats fit. */
const BOSS = { k: 440, y: 0, f: 0, r: 0 }

const nipper: Draw = (g) => { duck(g, { k: 58, teeth: true, head: 0.4, neck: 0.16, key: 1.15 }) }
const gunner: Draw = (g) => {
  const { head: [, y, f], r } = duck(g, { k: 88, neck: 0.3, head: 0.29, body: [0.4, 0.44, 0.48], belly: true })
  // A helmet too small for it and a cork gun where others have a voice.
  g.turn([[f + r * 2.7, r * 0.2], [f + r * 2.7, r * 0.4], [f + r * 2.4, r * 0.4], [f + r * 2.3, r * 0.3], [f + r * 0.9, r * 0.33], [f + r * 0.9, 0]], y - r * 0.14, dark).turn([[f + r * 2.85, 0], [f + r * 2.85, r * 0.2], [f + r * 2.4, r * 0.24]], y - r * 0.14, cork)
  g.ball([0, y + r * 0.48, f - r * 0.05], r * 1.08, r * 0.72, r * 1.12, olive)
  hoop(g, [0, y + r * 0.42, f - r * 0.05], r * 1.13, r * 0.09, olive, { wide: 1.8 })
  g.sweep([[-r * 0.98, y + r * 0.3, f], [-r * 0.8, y - r * 0.6, f + r * 0.2], [0, y - r * 1, f + r * 0.35], [r * 0.8, y - r * 0.6, f + r * 0.2], [r * 0.98, y + r * 0.3, f]], [r * 0.05, r * 0.05], leather)
}
const roller: Draw = (g) => {
  const { head: [, y, f], r } = duck(g, { k: 118, body: [0.66, 0.62, 0.68], neck: 0.02, head: 0.33, key: 1.2 })
  g.part('body')
  // Hooped like a barrel, with a dented bumper.
  const by = (0.32 + 0.62) * 118
  for (const x of [-0.36, 0.36]) { const R = Math.sqrt(1 - (x / 0.66) ** 2) * 118; g.sweep(Array.from({ length: 25 }, (_, i): V3 => { const a = (i / 24) * Math.PI * 2; return [x * 118, by + Math.sin(a) * 0.635 * R, Math.cos(a) * 0.695 * R] }), [4.4, 4.4], linen, { blunt: true, steps: 1, up: [1, 0, 0], wide: [0.4, 0.4] }) }
  g.sweep([[-62, by - 18, 38], [-36, by - 22, 72], [0, by - 24, 86], [36, by - 22, 72], [62, by - 18, 38]], [7, 9, 7], dark)
  g.part('head')
  // Goggles pushed up on the forehead
  g.sweep([[-r * 0.95, y + r * 0.5, f], [0, y + r * 0.86, f + r * 0.62], [r * 0.95, y + r * 0.5, f]], [r * 0.09, r * 0.09], leather)
}
const flyer: Draw = (g) => {
  const { head: [, y, f], r } = duck(g, { k: 62, body: [0.36, 0.32, 0.6], neck: 0.16, head: 0.33, key: 1.1 })
  // Leather cap, scarf, and long wings bolted over the painted ones.
  g.ball([0, y + r * 0.22, f - r * 0.14], r * 1.05, r * 0.95, r * 1.02, leather)
  g.part('body')
  hoop(g, [0, y - r * 0.85, f * 0.96], r * 0.72, r * 0.2, red)
  g.sweep([[0, y - r * 0.8, f - r * 0.7], [4, y - r * 0.6, f - r * 2], [-3, y - r * 0.75, f - r * 3.2]], [r * 0.12, r * 0.14, r * 0.08], red, { wide: [2, 2.6, 3.4] })
  for (const x of [-1, 1]) {
    g.part(x < 0 ? 'wing_l' : 'wing_r')
    const by = (0.32 + 0.32) * 62 + 9, e = x * 0.33 * 62
    g.sweep([[e, by, 8], [e + x * 34, by + 7, 6], [e + x * 74, by + 2, -8]], [11, 13, 5], coat, { up: [0, 0, 1], wide: [0.2, 0.17, 0.2] })
    if (g.d >= 2) for (const n of [0, 1, 2]) g.sweep([[e + x * (26 + n * 17), by + 5 - n, 0], [e + x * (32 + n * 19), by + 3 - n * 2, -20 + n * 2]], [4.4, 1.5], shade, { up: [0, 0, 1], wide: [0.35, 0.4] })
  }
}
const nest: Draw = (g) => {
  g.part('body')
  for (const [R, y, r, s] of [[128, 16, 20, wood], [120, 44, 18, rope], [126, 70, 17, wood], [112, 92, 13, rope]] as const) hoop(g, [0, y, 0], R, r, s, { n: 20 })
  g.ball([0, 40, 0], 104, 34, 104, leather)
  if (g.d >= 2) for (let i = 0; i < 17; i++) { const a = i * 2.4, R = 118 + (i % 3) * 9; g.rod([Math.cos(a) * R, 20 + (i % 4) * 16, Math.sin(a) * R], [Math.cos(a + 0.55) * (R + 16), 62 + (i % 5) * 13, Math.sin(a + 0.55) * (R + 16)], 2.6, i % 2 ? wood : steel) }
  for (const [x, f, k] of [[-44, 22, 1], [42, 34, 0.9], [4, -46, 1.05]] as const) { g.ball([x, 92 + 14 * k, f], 35 * k, 46 * k, 35 * k, white); hoop(g, [x, 92 + 10 * k, f], 35.5 * k, 2.4, red, { n: 14 }) }
  g.part('key', [0, 150, 0], 'body')
  g.rod([0, 88, 0], [0, 150, 0], 5, steel)
  key(g, 150, 0, 120)
}
const boss: Draw = (g) => {
  g.most = 16
  const { head: [, y, f], r } = duck(g, { k: BOSS.k, body: [0.5, 0.44, 0.56], neck: 0.26, head: 0.33, key: 1.15, belly: true })
  Object.assign(BOSS, { y, f, r })
  if (g.d < 2) return
  g.part('body')
  // Patched up more than once.
  const by = (0.32 + 0.44) * BOSS.k
  for (const [x, dy, df, w] of [[1, 0.2, 0.12, 60], [-1, 0.12, -0.2, 74]] as const) g.box(df * BOSS.k - w / 2, df * BOSS.k + w / 2, by + dy * BOSS.k - w * 0.4, by + dy * BOSS.k + w * 0.4, 10, steel, { x: x * BOSS.k * 0.452, bevel: 3 })
}
/** Hats are drawn on the boss's own head, then hung from its neck. */
const hat = (draw: (g: Forge, y: number, f: number, r: number) => void): Draw => (g) => {
  boss(new Forge('foe_boss', 0))
  const { y, f, r } = BOSS
  g.most = 16
  g.part('hat', [0, y - r * 0.55, f])
  draw(g, y, f, r)
}
const HATS: Record<string, Draw> = {
  // Admiral: a bicorne with a cockade
  hat_island: hat((g, y, f, r) => {
    g.sweep([[-r * 1.5, y + r * 0.62, f - r * 0.1], [-r * 0.8, y + r * 1.05, f], [0, y + r * 1.25, f], [r * 0.8, y + r * 1.05, f], [r * 1.5, y + r * 0.62, f - r * 0.1]], [r * 0.12, r * 0.42, r * 0.62, r * 0.42, r * 0.12], teal, { up: [0, 1, 0], wide: [0.8, 0.7, 0.75, 0.7, 0.8] })
    g.sweep([[-r * 1.5, y + r * 0.66, f + r * 0.12], [-r * 0.8, y + r * 1.36, f + r * 0.2], [0, y + r * 1.72, f + r * 0.2], [r * 0.8, y + r * 1.36, f + r * 0.2], [r * 1.5, y + r * 0.66, f + r * 0.12]], [r * 0.07, r * 0.07], linen)
    g.ball([0, y + r * 1.28, f + r * 0.5], r * 0.24, r * 0.24, r * 0.08, red).ball([0, y + r * 1.28, f + r * 0.57], r * 0.12, r * 0.12, r * 0.05, linen)
  }),
  // A broken crater worn as a crown
  hat_volcano: hat((g, y, f, r) => {
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, h = r * (0.5 + (i % 3) * 0.22); g.sweep([[Math.cos(a) * r * 0.72, y + r * 0.6, f + Math.sin(a) * r * 0.72], [Math.cos(a) * r * 0.62, y + r * 0.75 + h * 0.6, f + Math.sin(a) * r * 0.62], [Math.cos(a) * r * 0.5, y + r * 0.72 + h, f + Math.sin(a) * r * 0.5]], [r * 0.34, r * 0.27, r * 0.1], rock, { n: 6 }) }
    g.ball([0, y + r * 0.92, f], r * 0.55, r * 0.22, r * 0.55, ember)
  }),
  // Sheriff
  hat_canyon: hat((g, y, f, r) => {
    g.sweep([[0, y + r * 0.82, f - r * 1.7], [0, y + r * 0.64, f - r * 0.8], [0, y + r * 0.6, f], [0, y + r * 0.64, f + r * 0.8], [0, y + r * 0.78, f + r * 1.6]], [r * 0.05, r * 0.09, r * 0.1, r * 0.09, r * 0.05], leather, { up: [0, 1, 0], wide: [8, 14, 17, 14, 8] })
    g.ball([0, y + r * 1.02, f - r * 0.02], r * 0.78, r * 0.66, r * 0.84, leather)
    for (const x of [-1, 1]) g.ball([x * r * 0.26, y + r * 1.5, f], r * 0.3, r * 0.2, r * 0.66, leather)
    hoop(g, [0, y + r * 0.78, f - r * 0.02], r * 0.86, r * 0.08, red, { wide: 0.6 })
    g.ball([0, y + r * 0.92, f + r * 0.83], r * 0.16, r * 0.16, r * 0.05, steel)
  }),
  // Bellhop
  hat_city: hat((g, y, f, r) => {
    for (let i = 0; i < 4; i++) g.ball([r * 0.12, y + r * (0.78 + i * 0.12), f - r * 0.05], r * (0.66 - i * 0.02), r * 0.14, r * (0.66 - i * 0.02), red)
    hoop(g, [r * 0.12, y + r * 0.72, f - r * 0.05], r * 0.68, r * 0.055, linen)
    hoop(g, [r * 0.12, y + r * 1.22, f - r * 0.05], r * 0.57, r * 0.045, linen)
    g.ball([r * 0.12, y + r * 1.32, f - r * 0.05], r * 0.12, r * 0.12, r * 0.12, linen)
  }),
}
const generator: Draw = (g) => {
  g.box(-70, 70, 0, 14, 130, wood, { bevel: 3 }).box(-54, 54, 14, 92, 92, teal, { bevel: 9 }).box(-46, 46, 92, 100, 78, dark, { bevel: 3 })
  for (const x of [-1, 1]) {
    g.turn([[18, 0], [18, 24], [14, 28], [-14, 28], [-18, 24], [-18, 0]], 54, steel, { x: x * 50 })
    if (g.d >= 2) for (const f of [-38, -32, 32, 38]) g.box(f - 1.4, f + 1.4, 26, 82, 3, black, { x: x * 46, bevel: 0.5 })
  }
  g.rod([0, 100, -20], [0, 152, -20], 9, dark).ball([0, 156, -20], 15, 9, 15, dark)
  for (const f of [8, 34]) g.rod([0, 100, f], [0, 118, f], 5, steel).ball([0, 132, f], 14, 17, 14, ember)
  g.part('key', [0, 58, 0])
  key(g, 58, -54, 110)
}
const cart: Draw = (g) => {
  g.box(-130, 130, 52, 66, 150, wood, { bevel: 4 })
  for (const x of [-1, 1]) g.box(-130, 130, 66, 92, 9, wood, { x: x * 71, bevel: 3 })
  for (const f of [-126, 126]) g.box(f - 5, f + 5, 66, 92, 150, wood, { bevel: 3 })
  for (const x of [-1, 1]) for (const f of [-88, 88]) {
    const c = (R: number): V3[] => Array.from({ length: 21 }, (_, i): V3 => { const a = (i / 20) * Math.PI * 2; return [x * 88, 42 + Math.sin(a) * R, f + Math.cos(a) * R] })
    g.sweep(c(37), [6, 6], dark, { blunt: true, steps: 1, up: [1, 0, 0] })
    if (g.d) for (let i = 0; i < 3; i++) { const a = i * 1.047 + 0.3; g.rod([x * 88, 42 + Math.sin(a) * 34, f + Math.cos(a) * 34], [x * 88, 42 - Math.sin(a) * 34, f - Math.cos(a) * 34], 3.4, wood) }
    g.rod([x * 70, 42, f], [x * 96, 42, f], 8, steel)
  }
  // The guest of honour: a stone duck, tied down
  g.ball([0, 118, -12], 52, 50, 70, linen).sweep([[0, 142, 26], [0, 186, 40]], [32, 28], linen).ball([0, 200, 44], 37, 37, 37, linen)
  g.sweep([[0, 194, 76], [0, 190, 104]], [11, 5], cork, { wide: [2, 3.4] }).sweep([[0, 126, -70], [0, 156, -102]], [24, 6], linen)
  for (const x of [-1, 1]) g.ball([x * 18, 210, 74], 5, 6, 4, black)
  for (const f of [-36, 8]) g.sweep([[-72, 84, f], [-52, 128, f], [0, 171, f], [52, 128, f], [72, 84, f]], [3.4, 3.4], rope)
  hoop(g, [0, 238, 40], 24, 5, red)
}

export const FOES: Record<string, Draw> = {
  foe_nipper: nipper, foe_gunner: gunner, foe_roller: roller, foe_flyer: flyer, foe_nest: nest, foe_boss: boss, ...HATS, generator, duck_cart: cart,
  mission_key: (g) => key(g, 0, 22, 78),
  cork_shell: (g) => { g.turn([[13, 0], [13, 9], [-13, 11.5], [-13, 0]], 0, cork).turn([[14, 0], [14, 5], [13, 6]], 0, red) },
  egg_shell: (g) => { g.ball([0, 0, 0], 17, 17, 23, white); hoop(g, [0, 0, 0], 17.4, 1.8, red) },
  magma_shell: (g) => { g.ball([0, 0, 0], 40, 40, 50, ember); for (let i = 0; i < 11; i++) { const a = i * 2.4, y = 1 - (i / 10) * 2, c = Math.sqrt(1 - y * y); g.ball([Math.cos(a) * c * 27, y * 27, Math.sin(a) * c * 34], 20, 19, 22, rock) } },
}

export function forgeFoe(name: string, d: Detail): Forge {
  const g = new Forge(name, d)
  FOES[name]!(g)
  return g.slim((name === 'foe_boss' ? 3 : 1) * [0.02, 0.008, 0.003, 0.0025][d]!)
}
