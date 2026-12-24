// The ground: a flat city on a terrace, a quay all round it, a sunken road through the middle and a harbour basin.
export const WATER_Y = -1
/** Street level, and the quay below it. */
export const G = 4
export const QUAY = 1
export const RADIUS = 160
/** Blocks are 32 m, streets 12 m. */
export const PITCH = 44
export const STREETS = [-66, -22, 22, 66]

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
/** Distance outside a square with rounded corners, negative inside. */
const square = (x: number, z: number, half: number, round: number) => {
  const i = Math.abs(x) - half + round, j = Math.abs(z) - half + round
  return Math.hypot(Math.max(i, 0), Math.max(j, 0)) + Math.min(Math.max(i, j), 0) - round
}
export const coast = (x: number, z: number) => square(x, z, 122, 26)
const within = (x: number, z: number, x0: number, z0: number, x1: number, z1: number) => x > x0 + 0.1 && x < x1 - 0.1 && z > z0 + 0.1 && z < z1 - 0.1

/** The road under the market: x and z extent, and where its ramps end. */
export const TUNNEL = { z: 22, flat: 44, end: 60, roof: 28 }
/** Rooms cut into the tunnel's south wall, behind the posters. */
const SHRINE = [[8, 27.5, 11, 34.5], [-5, 27.5, -2, 34.5], [-5, 33.5, 11, 42]] as const

function shape(x: number, z: number): number {
  const sea = coast(x, z)
  if (sea > 0) return Math.max(-5, QUAY - sea * 0.6)
  if (within(x, z, -13, 86, 13, 130)) return -4
  if (SHRINE.some(([a, b, c, d]) => within(x, z, a, b, c, d))) return 0
  if (Math.abs(z - TUNNEL.z) < 5.9 && Math.abs(x) < TUNNEL.end) return G * clamp((Math.abs(x) - TUNNEL.flat) / (TUNNEL.end - TUNNEL.flat))
  // Streets run down to the quay.
  for (const [along, across] of [[Math.abs(x), z], [Math.abs(z), x]])
    if (along > 92 && STREETS.some(s => Math.abs(across - s) < 5.9)) return G - (G - QUAY) * clamp((along - 92) / 15)
  return square(x, z, 104.4, 3) > 0 ? QUAY : G
}

// Baked, because the simulation asks for heights all the time.
const STEP = 0.5, HALF = 180, N = HALF * 2 / STEP + 1
const grid = new Float32Array(N * N)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) grid[j * N + i] = shape(i * STEP - HALF, j * STEP - HALF)

export function heightAt(x: number, z: number): number {
  const u = clamp((x + HALF) / STEP, 0, N - 1.001), v = clamp((z + HALF) / STEP, 0, N - 1.001)
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = j * N + i
  return (grid[n] * (1 - a) + grid[n + 1] * a) * (1 - b) + (grid[n + N] * (1 - a) + grid[n + N + 1] * a) * b
}
