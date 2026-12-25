// Plants, signs, small buildings and the two best-kept secrets in the canyon.
import * as p from '../../palette.ts'
import { CANYON_PROPS } from '../../../src/shared/props/canyon.ts'
import { block } from '../../plan.ts'
import type { Smooth, V3 } from '../../smooth.ts'
import { bone, cactusGreen, cappedSmooth, clay, dark, enamel, goat, hash, iron, plankDry, plankDryX, rust, sageLeaf, sheet, sheetPale, soot, tealDeep, timber, timberPale, type Mat } from './lib.ts'
import { signText, smoothTextW } from './type.ts'

const cactus = (b: Smooth) => {
  const stem = (x: number, y: number, z: number, r: number, h: number, keep = false) => {
    b.cyl(cactusGreen, 'y', x, y, z, r, h - r * 0.5, { n: 14, r: 0.02, keep, tone: 0.2 })
    b.ball(cactusGreen, x, y + h - r * 0.5, z, r, r * 0.92, r, { n: 2, tone: 0.9, keep, upto: 1 })
  }
  stem(0, 0, 0, 0.3, 3.35, true)
  // Smooth curved elbow bends (no abrupt cylinder-to-ball seam!)
  for (const [s, y, top] of [[-1, 1.1, 2.4], [1, 1.5, 2.9]] as const) {
    const pts: V3[] = [
      [s * 0.16, y + 0.16, 0],
      [s * 0.44, y + 0.18, 0],
      [s * 0.62, y + 0.3, 0],
      [s * 0.66, y + 0.5, 0],
    ]
    for (let i = 0; i < pts.length - 1; i++) {
      b.rod(cactusGreen, pts[i]!, pts[i + 1]!, 0.19, { n: 12, tone: 0.2 })
      b.ball(cactusGreen, pts[i + 1]![0], pts[i + 1]![1], 0, 0.19, 0.19, 0.19, { n: 1, tone: 0.2, upto: 0 })
    }
    stem(s * 0.66, y + 0.46, 0, 0.19, top - y - 0.46)
  }
  // Subtle saguaro vertical ribs & multi-petal desert blossom
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7
    b.box(cactusGreen, Math.cos(a) * 0.285, 0.12, Math.sin(a) * 0.285, 0.045, 2.92, 0.045, { r: 0, upto: 0, tone: 0.99, turn: [0, -a, 0] })
  }
  b.ball(p.ember, 0, 3.4, 0, 0.07, 0.05, 0.07, { n: 0, upto: 0, thin: true })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    b.ball(p.bloomFlat, Math.cos(a) * 0.11, 3.37, Math.sin(a) * 0.11, 0.095, 0.05, 0.095, { n: 1, upto: 0, thin: true })
  }
}

const sagebrush = (b: Smooth) => {
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, r = i ? 0.15 + (i / 15) * 0.38 : 0, s = 0.36 - (i / 15) * 0.14
    b.ball(sageLeaf, Math.cos(a) * r, 0.05 + (1 - r) * 0.28 * hash(i, 2) + s * 0.5, Math.sin(a) * r, s * 1.15, s * 1.1, s * 1.15, { n: 1, thin: true, upto: 1, keep: i < 4 })
  }
  b.rock(sageLeaf, 0, 0, 0, 1.45, 0.8, 1.45, { n: 2, square: 0.6, rough: 0.1, band: 0.2, far: true, thin: true })
  for (let i = 0; i < 5; i++) { const a = i * 1.3; b.rod(timberPale, [0, 0, 0], [Math.cos(a) * 0.4, 0.4, Math.sin(a) * 0.4], 0.03, { upto: 0, thin: true }) }
}

const goatMayor = (b: Smooth) => {
  b.box(timber, 0, 0, 0.6, 2.24, 0.9, 0.9, { r: 0.04, boards: ['u', 0.4], keep: true }).box(timberPale, 0, 0.9, 0.6, 2.44, 0.12, 1.06, { r: 0.04, keep: true })
  for (const x of [-0.7, 0.7]) b.box(timberPale, x, 0.2, 1.06, 0.8, 0.52, 0.06, { r: 0.02, upto: 0 })
  b.box(enamel, 0, 1.02, 0.98, 1.04, 0.24, 0.08, { r: 0.02, upto: 0 })
  signText(b, soot, 'MAYOR', 0, 1.14, 1.025, 0.15, 'Z', { upto: 0 })
  b.box(bone, -0.75, 1.02, 0.6, 0.36, 0.05, 0.46, { r: 0.01, upto: 0, turn: [0, 0.2, 0] }).ball(clay, 0.85, 1.05, 0.7, 0.13, 0.13, 0.13, { n: 1, upto: 0 }).box(bone, 0.4, 1.02, 0.5, 0.3, 0.02, 0.4, { r: 0, upto: 0, turn: [0, -0.3, 0] })
  for (const s of [-1, 1]) {
    b.cyl(goat, 'y', s * 0.2, 0.1, -0.5, 0.1, 0.6, { n: 10, r2: 0.15, upto: 1 }).box(dark, s * 0.2, 0, -0.47, 0.2, 0.13, 0.26, { r: 0.03, upto: 0 })
    b.rod(goat, [s * 0.26, 1.42, -0.3], [s * 0.3, 1.08, 0.32], 0.085, { n: 10, upto: 0 }).box(dark, s * 0.3, 1.01, 0.36, 0.17, 0.13, 0.2, { r: 0.03, upto: 0 })
  }
  b.ball(goat, 0, 0.98, -0.5, 0.42, 0.56, 0.38, { keep: true }).ball(goat, 0, 1.38, -0.42, 0.33, 0.36, 0.3, { n: 2 }).ball(goat, 0, 1.78, -0.28, 0.23, 0.26, 0.26, { keep: true }).ball(goat, 0, 1.68, 0, 0.16, 0.16, 0.26, { n: 2 }).ball(bone, 0, 1.64, 0.16, 0.13, 0.12, 0.13, { n: 1, upto: 1 })
  b.cyl(bone, 'y', 0, 1.18, 0.06, 0.02, 0.4, { r2: 0.1, n: 8, upto: 0 })
  for (const s of [-1, 1]) {
    b.ball(p.eyeWhite, s * 0.17, 1.86, -0.1, 0.06, 0.06, 0.05, { n: 1, upto: 0 }).ball(dark, s * 0.18, 1.86, -0.055, 0.035, 0.035, 0.03, { n: 0, upto: 0 }).ball(goat, s * 0.34, 1.8, -0.3, 0.17, 0.06, 0.08, { n: 1, upto: 0 })
    b.rod(timberPale, [s * 0.14, 1.98, -0.3], [s * 0.32, 2.18, -0.42], 0.06, { upto: 1 }).rod(timberPale, [s * 0.32, 2.18, -0.42], [s * 0.4, 2.12, -0.62], 0.045, { upto: 0 })
  }
  b.cyl(dark, 'y', 0, 2, -0.32, 0.36, 0.05, { n: 18, keep: true }).cyl(dark, 'y', 0, 2.04, -0.32, 0.23, 0.56, { n: 18, r2: 0.26, keep: true }).cyl(clay, 'y', 0, 2.06, -0.32, 0.245, 0.12, { n: 18, upto: 0 })
  b.box(clay, 0, 1.2, -0.2, 0.16, 0.9, 0.05, { r: 0.01, turn: [-0.2, 0, 0.75], upto: 0 })
}

const throne = (b: Smooth) => {
  b.box(p.stoneSmall, 0, 0, 0, 2.4, 0.25, 2.4, { r: 0.05, keep: true }).box(p.stone, 0, 0.25, 0, 2.1, 0.25, 2.1, { r: 0.05 })
  b.cyl(enamel, 'y', 0, 0.5, 0.15, 0.26, 0.45, { n: 18, r2: 0.34 }).cyl(enamel, 'y', 0, 0.92, 0.15, 0.34, 0.34, { n: 22, r2: 0.5 }).cyl(timber, 'y', 0, 1.26, 0.15, 0.54, 0.08, { n: 22, upto: 1 }).cyl(p.glass, 'y', 0, 1.33, 0.18, 0.34, 0.015, { n: 18, r: 0, upto: 0 })
  b.box(enamel, 0, 1.4, -0.82, 1.24, 1.06, 0.44, { r: 0.08, keep: true }).box(enamel, 0, 2.44, -0.82, 1.34, 0.14, 0.52, { r: 0.05, upto: 1 }).box(enamel, 0, 0.5, -0.82, 0.8, 0.95, 0.4, { r: 0.05 }).rod(p.brassy, [0.62, 2.3, -0.6], [0.92, 2.2, -0.5], 0.04, { upto: 0 })
  for (let i = 0; i < 6; i++) {
    const x = -0.5 + i * 0.2, h = 0.3 + (i === 2 || i === 3 ? 0.22 : (i % 2) * 0.12)
    b.box(i % 2 ? rust : p.steelPale, x, 2.56, -0.82, 0.07, h, 0.04, { r: 0.01, upto: 0 }).cyl(i % 2 ? rust : p.steelPale, 'z', x, 2.56 + h, -0.85, 0.075, 0.06, { n: 8, upto: 0, r: 0.01 })
  }
  for (const s of [-1, 1]) {
    b.cyl(iron, 'y', s, 0.5, -0.85, 0.07, 1.6, { n: 10 }).cyl(iron, 'y', s, 0.5, -0.85, 0.18, 0.08, { n: 12, upto: 0 }).cyl(p.warmGlass, 'y', s, 2.12, -0.85, 0.12, 0.34, { n: 10, r2: 0.16 }).cyl(iron, 'y', s, 2.44, -0.85, 0.19, 0.1, { n: 10, r2: 0.05, upto: 0 })
  }
}

const outhouse = (b: Smooth) => {
  const S = CANYON_PROPS.outhouse.solid
  S.slice(0, 4).forEach((s) => block(b, plankDry, s, { r: 0.01, boards: ['u', 0.3], keep: true }))
  block(b, sheet, S[4]!, { r: 0.03, boards: ['x', 0.36], keep: true })
  for (const s of [-1, 1]) b.box(timber, s * 1.2, 0, 1.22, 0.26, 3.3, 0.24, { r: 0.03, upto: 1 })
  b.box(enamel, 0, 3.02, 1.34, 1.15, 0.52, 0.07, { r: 0.02, upto: 1 })
  signText(b, clay, 'WC', 0, 3.28, 1.385, 0.34, 'Z', { upto: 1 })
  b.box(timberPale, 1.28, 0.02, 0.15, 0.09, 2.5, 1.2, { r: 0.02, boards: ['u', 0.3], turn: [0, 0, 0.05], upto: 0 }).cyl(dark, 'x', 1.33, 1.95, 0.2, 0.14, 0.03, { n: 12, upto: 0, r: 0 }).cyl(iron, 'y', 0.9, 3.6, -0.9, 0.07, 0.55, { n: 10, upto: 1 }).box(enamel, -0.92, 1.1, -0.95, 0.16, 0.3, 0.3, { r: 0.05, upto: 0 })
}

const well = (b: Smooth) => {
  const S = CANYON_PROPS.well.solid
  for (const [n, s] of S.slice(0, 4).entries()) {
    block(b, p.stone, s, { r: 0.05, keep: true })
    const [x, , z, w, , d] = s
    for (let i = 0; i < 4; i++) b.box(p.stoneSmall, w > d ? x - w / 2 + (i + 0.5) * w / 4 : x, 0.05 + (i % 2) * 0.4, w > d ? z : z - d / 2 + (i + 0.5) * d / 4, w > d ? w / 4 - 0.05 : w + 0.06, 0.34, w > d ? d + 0.06 : d / 4 - 0.05, { r: 0.05, upto: 0, tone: hash(n, i) })
  }
  for (const i of [4, 5]) block(b, timber, S[i]!, { r: 0.04, keep: true })
  block(b, timber, S[6]!, { r: 0.04 })
  b.cyl(timberPale, 'x', -1.2, 1.9, -1.35, 0.11, 2.4, { n: 12 }).rod(iron, [1.5, 1.9, -1.35], [1.56, 2.2, -1.35], 0.03, { upto: 0 })
  b.rod(p.ropeFlat, [-0.95, 1.9, -1.3], [-0.95, 0.98, -1.3], 0.025, { upto: 0 }).cyl(timberPale, 'y', -0.95, 0.8, -1.3, 0.16, 0.24, { n: 14, r2: 0.2, upto: 1 }).cyl(iron, 'y', -0.95, 0.9, -1.3, 0.19, 0.04, { n: 14, r: 0, upto: 0 })
}

interface Sign { lines: string[]; board: Mat; ink: Mat; rough: boolean }
const posh = (...lines: string[]): Sign => ({ lines, board: enamel, ink: tealDeep, rough: false })
const rough = (...lines: string[]): Sign => ({ lines, board: sheetPale, ink: soot, rough: true })
const SIGNS: Record<string, Sign> = {
  sign_posh_a: posh('WE CAN', 'SMELL YOU', 'FROM HERE'), sign_rust_a: rough('YOUR MAYOR', 'IS A GOAT'),
  sign_posh_b: posh('TOWN OF', 'THE YEAR', 'SAYS US'), sign_rust_b: rough('NICE HATS', 'SAID', 'NOBODY'),
  sign_posh_c: posh('WELCOME', 'WIPE YOUR', 'FEET'), sign_rust_c: rough('WELCOME', 'WIPE YOUR', 'NOSE'),
  sign_jump: { lines: ['LEAP OF', 'REGRET', 'TRY THE REST'], board: plankDryX, ink: soot, rough: true },
}
const board = (s: Sign) => (b: Smooth) => {
  const post = s.rough ? timber : timberPale, n = s.lines.length, room = 3.3 / n
  for (const x of [-3, 3]) {
    b.box(post, x, 0, -0.1, 0.4, 5.55, 0.24, { r: 0.04, keep: true })
    b.box(iron, x, 0.02, -0.1, 0.48, 0.22, 0.32, { r: 0.03, upto: 0 })
  }
  if (s.rough) for (let i = 0; i < 6; i++) b.box(s.board, (hash(i, 5) - 0.5) * 0.12, 1.62 + i * 0.626, 0.02, 7.7 + hash(i, 6) * 0.14, 0.6, 0.22, { r: 0.03, tone: hash(i, 8), upto: 1, keep: true })
  else {
    b.box(s.board, 0, 1.62, 0.02, 7.8, 3.76, 0.2, { r: 0.04, upto: 1, keep: true })
    for (const y of [1.6, 5.26]) b.box(s.ink, 0, y, 0.04, 7.96, 0.14, 0.26, { r: 0.03, upto: 1 })
    for (const x of [-3.92, 3.92]) b.box(s.ink, x, 1.6, 0.04, 0.14, 3.78, 0.26, { r: 0.03, upto: 1 })
  }
  b.box(s.board, 0, 1.62, 0.02, 7.9, 3.76, 0.22, { r: 0, far: true })
  s.lines.forEach((t, i) => {
    const h = Math.min(room * 0.72, 6.7 / Math.max(1, smoothTextW(t, 1)))
    signText(b, s.ink, t, 0, 1.82 + (n - i - 0.5) * room, 0.145, h, 'Z', { upto: 1 }, 0.21)
  })
  ;(s.rough ? ['OUT OF', 'PAINT', 'SORRY'] : ['STOP', 'READING', 'THE BACK']).forEach((t, i) => {
    signText(b, s.ink, t, 0, 4.55 - i * 0.98, -0.11, 0.58, 'z', { upto: 0 }, 0.17)
  })
}

export const BITS = {
  cactus: cappedSmooth('cactus', cactus),
  sagebrush: cappedSmooth('sagebrush', sagebrush),
  goat_mayor: cappedSmooth('goat_mayor', goatMayor),
  throne: cappedSmooth('throne', throne),
  outhouse: cappedSmooth('outhouse', outhouse),
  well: cappedSmooth('well', well),
  ...Object.fromEntries(Object.entries(SIGNS).map(([id, s]) => [id, cappedSmooth(id, board(s))])),
}
export type { V3 }
