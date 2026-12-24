/** Mulberry32. The whole state is one number on the world, so a world replays exactly. */
export function random(w: { rng: number }): number {
  w.rng = (w.rng + 0x6d2b79f5) | 0
  let t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
