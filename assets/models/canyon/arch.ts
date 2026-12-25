// Upgraded architectural helpers for Twin Gulch buildings built on smooth.ts without touching plan.ts or smooth.ts.
import type { Smooth } from '../../smooth.ts'
import type { Wall } from '../../../src/shared/props/build.ts'
import * as p from '../../palette.ts'
import { dark, iron, lampGlow, type Mat } from './lib.ts'

/** Curved multi-segment striped awning with scalloped valance, side cheeks and iron support arms. */
export function curvedAwning(b: Smooth, x: number, y: number, z: number, w: number, m: Mat, proj = 0.85, drop = 0.36): void {
  const n = Math.max(4, Math.round(w / 0.42)), segs = 4
  const pt = (t: number): [number, number] => {
    const a = (t * Math.PI) / 2
    return [z + proj * Math.sin(a), y + drop * Math.cos(a)]
  }
  for (let i = 0; i < n; i++) {
    const x0 = x - w / 2 + (i * w) / n, x1 = x0 + w / n, col = i % 2 ? p.linen : m
    for (let k = 0; k < segs; k++) {
      const [z0, y0] = pt(k / segs), [z1, y1] = pt((k + 1) / segs)
      b.sheet(col, [[x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0]], { upto: 1 })
    }
    // Scalloped valance skirt along front lip
    b.sheet(col, [[x0, y - 0.16, z + proj], [x1, y - 0.16, z + proj], [x1, y, z + proj], [x0, y, z + proj]], { upto: 0 })
    b.sheet(col, [[x0, y - 0.16, z + proj], [(x0 + x1) / 2, y - 0.23, z + proj], [x1, y - 0.16, z + proj]], { upto: 0 })
  }
  // Iron support brackets & front bar
  for (const s of [-1, 1]) {
    const bx = x + s * (w / 2 - 0.1)
    b.rod(iron, [bx, y - 0.34, z + 0.04], [bx, y, z + proj - 0.05], 0.025, { upto: 0, thin: true })
  }
  b.rod(iron, [x - w / 2, y, z + proj - 0.02], [x + w / 2, y, z + proj - 0.02], 0.02, { upto: 0, thin: true })
}

/** False/blind shuttered window to break up large blank canyon facades without changing collision. */
export function fauxWindow(
  b: Smooth,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  face: 'x' | 'X' | 'z' | 'Z',
  frame: Mat,
  shutter?: Mat,
  lit = false,
): void {
  const isZ = face.toLowerCase() === 'z', s = face < 'a' ? 1 : -1
  const glass = lit ? lampGlow : dark
  const box = (m: Mat, u: number, v: number, d: number, bw: number, bh: number, bd: number, upto: 0 | 1 = 0) =>
    isZ
      ? b.box(m, x + u, y + v, z + s * d, bw, bh, bd, { r: 0.015, upto, thin: true })
      : b.box(m, x + s * d, y + v, z + u, bd, bh, bw, { r: 0.015, upto, thin: true })
  // Recessed pane
  box(glass, 0, 0, 0.025, w, h, 0.03, 1)
  // Frame casing, mullions, projecting sill & lintel
  for (const e of [-1, 1]) box(frame, e * (w / 2 + 0.05), -0.02, 0.055, 0.12, h + 0.04, 0.08, 0)
  box(frame, 0, h - 0.02, 0.075, w + 0.34, 0.14, 0.13, 1)
  box(frame, 0, -0.1, 0.085, w + 0.32, 0.1, 0.16, 1)
  box(frame, 0, 0, 0.048, 0.06, h, 0.04, 0)
  box(frame, 0, h * 0.5, 0.048, w, 0.06, 0.04, 0)
  // Optional folded louvered shutters
  if (shutter) {
    for (const e of [-1, 1]) {
      box(shutter, e * (w / 2 + 0.14 + w * 0.24), 0.02, 0.05, w * 0.48, h - 0.04, 0.06, 0)
      box(shutter, e * (w / 2 + 0.14 + w * 0.24), h * 0.46, 0.08, w * 0.46, 0.08, 0.03, 0)
    }
  }
}

/** Vertical rainwater downspout with wall straps & bottom elbow. */
export function downspout(b: Smooth, x: number, y0: number, y1: number, z: number): void {
  b.rod(iron, [x, y0 + 0.18, z], [x, y1, z], 0.055, { n: 8, upto: 0 })
  for (let y = y0 + 1.2; y < y1 - 0.4; y += 2.4) b.box(iron, x, y, z, 0.16, 0.08, 0.14, { r: 0.015, upto: 0 })
  b.box(iron, x, y1 - 0.14, z, 0.22, 0.2, 0.2, { r: 0.02, upto: 0 })
}

/** Framed interior wanted poster / landscape painting mounted cleanly off a wall. */
export function poster(b: Smooth, x: number, y: number, z: number, face: 'x' | 'X' | 'z' | 'Z', frame: Mat, bg: Mat, ink: Mat): void {
  const isZ = face.toLowerCase() === 'z', s = face < 'a' ? 1 : -1
  const box = (m: Mat, u: number, v: number, d: number, w: number, h: number, t: number) =>
    isZ ? b.box(m, x + u, y + v, z + s * d, w, h, t, { r: 0.012, upto: 0, thin: true }) : b.box(m, x + s * d, y + v, z + u, t, h, w, { r: 0.012, upto: 0, thin: true })
  box(frame, 0, 0, 0.025, 0.96, 1.18, 0.05)
  box(bg, 0, 0.08, 0.048, 0.8, 1.02, 0.02)
  box(ink, 0, 0.44, 0.06, 0.42, 0.42, 0.012)
  box(ink, 0, 0.22, 0.06, 0.56, 0.08, 0.012)
}

/** Bevelled patch panel with iron nail studs for Rust Bottom walls. */
export function metalPatch(b: Smooth, m: Mat, w: Wall, u: number, y: number, a: number, h: number, tilt: number): void {
  const out = Math.sign(w.at) * (w.t / 2 + 0.035), isX = w.along === 'x'
  const cx = isX ? u : w.at + out, cz = isX ? w.at + out : u
  b.box(m, cx, y, cz, isX ? a : 0.055, h, isX ? 0.055 : a, {
    r: 0.018, boards: ['u', 0.24], upto: 0, turn: isX ? [0, 0, tilt] : [tilt, 0, 0],
  })
}

/** Turned/round balcony baluster bar with caps. */
export function roundBaluster(b: Smooth, m: Mat, x: number, y: number, z: number, h: number): void {
  b.cyl(m, 'y', x, y, z, 0.04, h, { n: 8, r: 0.01, upto: 0 })
}

/** Baseboard skirting inside a canyon room. */
export function skirting(b: Smooth, m: Mat, x: number, y: number, z: number, w: number, d: number): void {
  b.box(m, x, y, z, w, 0.22, d, { r: 0.015, upto: 0, thin: true })
}
