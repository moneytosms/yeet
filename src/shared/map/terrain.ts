// The shape of the land. Built once onto a 1 m grid, because the simulation asks for heights all the time.
import { lineDistance, type Point } from './roads.ts'

export const WATER_Y = -1
export const RADIUS = 92

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c) }
/** 1 inside `flat`, easing to 0 over `slope` metres. */
const mound = (d: number, flat: number, slope: number) => 1 - ease((d - flat) / slope)

/** Distance from the middle to the waterline in one direction. */
export const coastAt = (x: number, z: number) => {
  const a = Math.atan2(z, x)
  // Out at the four docks and capes, in at the bays between them.
  return 87.8 + 3.4 * Math.cos(a * 4) + 1.8 * Math.sin(a * 3 + 0.6) + 1.7 * Math.sin(a * 9 + 1) + 0.6 * Math.sin(a * 17)
}

const SPINE: Point[] = [[22, -58], [40, -49], [55, -33]]
/** Level building ground: centre x, z, height, radius. Town, yard, crossroads, woods cabin, pass house, boat shed. */
const PADS = [[-63, 8, 1.2, 24], [63, 8, 1.2, 24], [-2, 36, 1.6, 15], [-32, -39, 3, 7], [0, -71, 1.8, 7], [16, 67, 0.7, 7],
  // Berths for beached boats.
  [-3, 76, 0, 5], [11, 79, -0.2, 5], [42, 67, 0.4, 5], [-53, 50, 1, 5], [57, 46, 1.2, 6]]
/** Small shelves in the slopes, so cover there stands level and gives a foothold behind it. */
const LEDGES = [[3, -29], [12, -25], [19, -8], [11, 9], [-10, 8], [-13, 5.5], [15.5, -53], [51, -46], [44.5, -35], [23, -65]]
/** A dry stream bed from the crossroads to the sea: a hidden way between beach, yard and crossroads. */
export const CREEK: Point[] = [[17, 42], [23, 46], [29, 54], [30, 64], [35, 95]]
/** Take-off ramps shaped into the ground: lip position, direction of travel, height, and length of the run-up and of the far side. */
export const JUMPS = [
  { x: 33, z: -52.5, dx: 0.89, dz: 0.45, height: 1.9, run: 7, fall: 4 },
  { x: 53, z: -35, dx: 0.69, dz: 0.73, height: 1.6, run: 7, fall: 7 },
  { x: -23, z: 69, dx: 1, dz: 0, height: 2, run: 7, fall: 3 },
]

function slopes(x: number, z: number): number {
  const d = Math.hypot(x, z), edge = coastAt(x, z) - d
  if (edge <= 0) return WATER_Y - Math.min(6, -edge * 0.45)
  const south = clamp01((z - 40) / 25)
  let h = 1.5 + 0.35 * Math.sin(x * 0.13 + 1) * Math.cos(z * 0.11) + 0.2 * Math.sin(x * 0.31 + z * 0.27)
  // Pine Woods: knolls and hollows.
  h += mound(Math.hypot(x + 38, z + 46), 12, 18) * (1.6 + 1.1 * Math.sin(x * 0.42) * Math.sin(z * 0.38 + 1))
  // North Pass sits in a shallow saddle between woods and ridge.
  h += mound(Math.hypot(x, z + 60), 9, 10) * 0.8
  // Lookout Hill, steep to the north, gentle to the south and along the road.
  h += mound(Math.hypot(x * 0.92, z + 10), 11, mix(15, 23, ease((z + 28) / 30))) * 8.5
  // Jump Ridge.
  h += mound(lineDistance(SPINE, x, z), 4.5, 13) * 6
  // Level ground for building.
  for (const [px, pz, py, flat] of PADS) h = mix(h, py, mound(Math.hypot(x - px, z - pz), flat, 7))
  for (const j of JUMPS) {
    const u = (x - j.x) * j.dx + (z - j.z) * j.dz, v = Math.abs((x - j.x) * j.dz - (z - j.z) * j.dx)
    const rise = u < 0 ? clamp01(1 + u / j.run) : clamp01(1 - u / j.fall)
    h += j.height * rise * mound(v, 3, 2)
  }
  h = mix(WATER_Y, h, ease(edge / mix(8, 17, south)))
  const bed = mix(1.2, -0.9, clamp01((z - 41) / 9))
  return Math.min(h, bed + Math.max(0, lineDistance(CREEK, x, z) - 2) * 0.85)
}

const ledges = LEDGES.map(([x, z]) => ({ x, z, y: slopes(x, z) }))
function shape(x: number, z: number): number {
  let h = slopes(x, z)
  for (const l of ledges) {
    const d = Math.hypot(x - l.x, z - l.z)
    if (d < 5.5) h = mix(h, l.y, mound(d, 2, 3.5))
  }
  return h
}

const HALF = 120, SIZE = HALF * 2 + 1
const grid = new Float32Array(SIZE * SIZE)
for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) grid[j * SIZE + i] = shape(i - HALF, j - HALF)

export function heightAt(x: number, z: number): number {
  const u = Math.max(0, Math.min(SIZE - 1.001, x + HALF)), v = Math.max(0, Math.min(SIZE - 1.001, z + HALF))
  const i = Math.floor(u), j = Math.floor(v), n = j * SIZE + i, fx = u - i, fz = v - j
  return mix(mix(grid[n], grid[n + 1], fx), mix(grid[n + SIZE], grid[n + SIZE + 1], fx), fz)
}
