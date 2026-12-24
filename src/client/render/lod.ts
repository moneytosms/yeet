// Which detail level to draw, by apparent size, with a margin so things do not flicker at a boundary.
export type Level = 0 | 1 | 2
export const LOD1_FROM = 18, LOD2_FROM = 45
const MARGIN = 0.12
/** The field of view the distances above are written for. */
const BASE = Math.tan((65 * Math.PI) / 360)

/** Distance as it looks through this lens: a zoomed view makes things nearer. */
export const apparent = (distance: number, fov: number) => Math.max(0, distance) * (Math.tan((fov * Math.PI) / 360) / BASE)

/** scale below 1 switches to coarser models sooner. */
export function pickLevel(current: Level | undefined, distance: number, scale = 1): Level {
  const from = [LOD1_FROM * scale, LOD2_FROM * scale]
  const level: Level = distance > from[1] ? 2 : distance > from[0] ? 1 : 0
  if (current === undefined || level === current) return level
  if (level > current) return distance > from[current] * (1 + MARGIN) ? level : current
  return distance < from[current - 1] * (1 - MARGIN) ? level : current
}
