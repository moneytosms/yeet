// Plants, signs and the two best-kept secrets in the canyon.
import * as p from '../../palette.ts'
import { B, bone, cactusGreen, clay, dark, enamel, far, goat, hash, iron, letters, model, noise, plankDryX, rust, sageLeaf, sheetPale, soot, tealDeep, textWidth, timber, timberPale, Vox, type Block, type Mat, type Part } from './lib.ts'

export function cactus(): Part {
  const v = new Vox(14, 27, 8), arm = (x: number, y: number, top: number) => v.box(Math.min(x, 6), y, 3, Math.abs(x - 6) + 2, 2, 2, cactusGreen).box(x, y, 3, 3, top - y, 3, cactusGreen).box(x + 1, top, 4, 1, 1, 1, cactusGreen)
  v.box(5, 0, 2, 5, 25, 5, cactusGreen).box(4, 1, 3, 7, 22, 3, cactusGreen).box(6, 25, 3, 3, 1, 3, cactusGreen).box(7, 26, 4, 1, 1, 1, p.bloomFlat)
  arm(0, 9, 17); arm(11, 12, 21)
  return model('cactus', v, { tol: 0.4 })
}
export function sagebrush(): Part {
  const v = new Vox(16, 9, 16)
  v.fill(0, 0, 0, 16, 9, 16, (x, y, z) => { const d = Math.hypot(x - 8, z - 8) / 8 + (y / 9) ** 2 * 0.7; return d < 1.02 && noise(x / 1.7, y / 1.9, z / 1.7, 5) > 0.3 + d * 0.32 }, sageLeaf)
  v.box(7, 0, 7, 2, 4, 2, timberPale).box(7, 7, 7, 3, 2, 2, sageLeaf)
  return model('sagebrush', v, { size: 0.1, tol: 0.5 })
}

/** The mayor of Upper Crust, at work. It was a landslide. */
export function goatMayor(): Part {
  const v = new Vox(42, 42, 36)
  // Desk with papers, a nameplate and a bell.
  v.box(2, 0, 19, 38, 14, 12, timber).box(1, 14, 18, 40, 2, 14, timberPale).box(5, 3, 31, 14, 9, 1, timberPale).box(23, 3, 31, 14, 9, 1, timberPale)
  v.box(12, 16, 28, 18, 3, 1, enamel).box(6, 16, 22, 6, 1, 5, bone).box(33, 16, 23, 3, 3, 3, clay).box(26, 16, 21, 5, 1, 6, bone)
  // Goat on its hind legs, hooves on the desk.
  v.box(16, 0, 6, 3, 9, 4, goat).box(23, 0, 6, 3, 9, 4, goat).box(16, 0, 6, 3, 2, 4, dark).box(23, 0, 6, 3, 2, 4, dark)
  v.box(15, 8, 4, 12, 15, 9, goat).box(15, 18, 12, 3, 3, 9, goat).box(24, 18, 12, 3, 3, 9, goat).box(15, 17, 20, 3, 2, 2, dark).box(24, 17, 20, 3, 2, 2, dark)
  v.box(17, 23, 6, 8, 8, 8, goat).box(18, 23, 13, 6, 5, 6, goat).box(19, 19, 15, 4, 4, 2, bone).box(20, 26, 19, 2, 1, 1, dark)
  for (const x of [16, 25]) v.box(x, 28, 10, 1, 2, 2, dark)
  v.box(12, 27, 8, 5, 2, 2, goat).box(25, 27, 8, 5, 2, 2, goat)
  // Pale muzzle and blaze, a long beard, and horns that sweep out from under the hat.
  v.box(18, 23, 18, 6, 4, 1, bone).box(20, 27, 13, 2, 4, 1, bone).box(20, 16, 16, 2, 4, 2, bone)
  for (const [a, b] of [[14, 12], [26, 28]] as const) v.box(a, 30, 6, 2, 3, 3, timberPale).box(b, 32, 4, 2, 5, 3, timberPale).box(b, 35, 1, 2, 2, 4, timberPale)
  // Sash of office and a top hat.
  for (let i = 0; i < 12; i++) v.box(15 + i, 21 - i, 13, 2, 3, 1, clay)
  v.box(15, 31, 6, 12, 1, 9, dark).box(17, 32, 7, 8, 9, 7, dark).box(17, 33, 7, 8, 2, 7, clay)
  return model('goat_mayor', v, { size: 0.0625, tol: 0.3, soft: 2.5 })
}
/** Rust Bottom's seat of power. */
export function throne(): Part {
  const v = new Vox(38, 48, 38)
  v.box(0, 0, 0, 38, 4, 38, p.stoneSmall).box(2, 4, 2, 34, 4, 34, p.stone)
  v.cyl(1, 19, 8, 23, 5, 8, enamel).box(11, 8, 10, 16, 5, 12, enamel)
  v.cyl(1, 19, 16, 23, 8, 6, enamel, 5).cyl(1, 19, 17, 23, 5, 1, p.glass).cyl(1, 19, 22, 23, 8.6, 1, timber, 5)
  v.box(10, 21, 3, 18, 17, 7, enamel).box(9, 38, 2, 20, 2, 9, enamel).box(8, 32, 9, 3, 1, 3, iron).box(27, 38, 5, 2, 4, 2, rust)
  // Crown rail of spanners, because someone cared.
  for (let i = 0; i < 6; i++) v.box(10 + i * 3, 40, 5, 2, 3 + (i % 2) * 3 + (i === 2 || i === 3 ? 1 : 0), 2, i % 2 ? rust : iron)
  for (const x of [4, 32]) v.box(x, 8, 6, 2, 18, 2, iron).box(x - 1, 26, 5, 4, 5, 4, p.warmGlass)
  return model('throne', v, { size: 0.0625, tol: 0.3, soft: 2.5 })
}

export const goatFar = () => far('goat_mayor', [B(timber, 0, 0, 0.44, 2.5, 1, 0.88), B(goat, 0, 0, -0.45, 0.8, 1.9, 1.1), B(dark, 0, 1.9, -0.35, 0.6, 0.66, 0.5), B(timberPale, 0, 1.95, -0.6, 1.7, 0.3, 0.8)])
export const throneFar = () => far('throne', [B(p.stone, 0, 0, 0, 2.38, 0.5, 2.38), B(enamel, 0, 0.5, 0.1, 1, 0.9, 1.1), B(enamel, 0, 1.3, -0.75, 1.2, 1.3, 0.45), B(rust, 0, 2.5, -0.8, 1.1, 0.4, 0.15)])
export const sageFar = () => far('sagebrush', [B(sageLeaf, 0, 0, 0, 1.6, 0.4, 1, 'z'), B(sageLeaf, 0, 0, 0, 1, 0.4, 1.6), B(sageLeaf, 0, 0.4, 0, 0.9, 0.42, 0.9)])

interface Sign { lines: string[]; board: Mat; ink: Mat; rough: boolean }
const posh = (...lines: string[]): Sign => ({ lines, board: enamel, ink: tealDeep, rough: false }), rough = (...lines: string[]): Sign => ({ lines, board: sheetPale, ink: soot, rough: true })
export const SIGNS: Record<string, Sign> = {
  sign_posh_a: posh('WE CAN', 'SMELL YOU', 'FROM HERE'), sign_rust_a: rough('YOUR MAYOR', 'IS A GOAT'),
  sign_posh_b: posh('TOWN OF', 'THE YEAR', 'SAYS US'), sign_rust_b: rough('NICE HATS', 'SAID', 'NOBODY'),
  sign_posh_c: posh('WELCOME', 'WIPE YOUR', 'FEET'), sign_rust_c: rough('WELCOME', 'WIPE YOUR', 'NOSE'),
  sign_jump: { lines: ['LEAP OF', 'REGRET', 'TRY THE REST'], board: plankDryX, ink: soot, rough: true },
}
/** Where each line goes on a board 128 by 60 voxels: scale and lower left corner. */
const lay = (s: Sign) => {
  const n = s.lines.length, tall = n > 2 ? 3 : 4, room = 56 / n
  return s.lines.map((t, i) => { const k = Math.min(tall, Math.floor(118 / textWidth(t))); return { t, k, x: Math.round(64 - (textWidth(t) * k) / 2), y: Math.round(28 + (n - 1 - i) * room + (room - 5 * k) / 2) } })
}
export const sign = (id: string) => (): Part => {
  const s = SIGNS[id]!, v = new Vox(128, 90, 8, 4), post = s.rough ? timber : timberPale
  for (const x of [13, 109]) v.box(x, 0, 1, 6, 88, 3, post)
  v.box(0, 26, 2, 128, 60, 4, s.board)
  if (s.rough) for (let i = 0; i < 9; i++) v.box(Math.floor(hash(i, 1) * 118), hash(i, 2) > 0.5 ? 84 : 26, 2, 4 + Math.floor(hash(i, 3) * 6), 2, 4, null)
  else v.box(0, 26, 6, 128, 2, 1, tealDeep).box(0, 84, 6, 128, 2, 1, tealDeep).box(0, 26, 6, 2, 60, 1, tealDeep).box(126, 26, 6, 2, 60, 1, tealDeep)
  for (const { t, k, x, y } of lay(s)) for (const [i, j, w, h] of letters(t)) v.box(x + i * k, y + j * k, 5, w * k, h * k, 1, s.ink)
  // Both towns also sign the back, for whoever is still reading.
  const back = s.rough ? ['OUT OF', 'PAINT', 'SORRY'] : ['STOP', 'READING', 'THE BACK']
  back.forEach((t, n) => { for (const [i, j, w, h] of letters(t)) v.box(64 + textWidth(t) - (i + w) * 2, 68 - n * 16 + j * 2, 1, w * 2, h * 2, 1, s.ink) })
  return model(id, v, { size: 0.0625, tol: s.rough ? 0.42 : 0.2, soft: 10 })
}
const board = (s: Sign): Block[] => [B(s.board, 0, 1.62, 0, 8, 3.76, 0.25), B(s.rough ? timber : timberPale, -3, 0, -0.1, 0.38, 5.6, 0.2), B(s.rough ? timber : timberPale, 3, 0, -0.1, 0.38, 5.6, 0.2)]
/** Still readable across the canyon: every letter keeps its strokes as flat faces. */
export const signFar1 = (id: string) => () => far(id, [...board(SIGNS[id]!), ...lay(SIGNS[id]!).flatMap(({ t, k, x, y }) => letters(t).map(([i, j, w, h]): Block => [(x + i * k) / 16 - 4, (y + j * k) / 16, 0.13, (w * k) / 16, (h * k) / 16, 0.02, SIGNS[id]!.ink, 'xXyYz']))])
export const signFar2 = (id: string) => () => far(id, [...board(SIGNS[id]!)])
