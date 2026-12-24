// The shape of Twin Gulch. The land is the same seen from both towns: turn the map half way round and it matches.
// Everything here is written for the west side, x below the middle of the canyon.
export const WATER_Y = -1
export const RADIUS = 160
/** Town level, ledge and shelf level. */
export const HIGH = 20, MID = 10

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c) }

function hash(x: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Smooth noise, -1 to 1. */
function noise(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z), u = ease(x - i), v = ease(z - j)
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1
}

/** Middle of the river. Straight between the arches, then it bends away. */
export const riverAt = (z: number) => Math.sign(z) * 10 * ease((Math.abs(z) - 66) / 50)
/** Distance to the waterline in one direction. */
export const coastAt = (x: number, z: number) => {
  const a = Math.atan2(z, x)
  return 151 + 3.5 * Math.cos(a * 2 + 0.6) + 2.4 * Math.sin(a * 5 + 1) + 1.6 * Math.sin(a * 11)
}

type Point3 = [x: number, z: number, y: number]
/** Ways cut into the slopes: points with heights, and half the width. The first is the road into town. */
export const CUTS: { points: Point3[]; half: number; road?: boolean }[] = [
  { points: [[-131, 34, 2.6], [-112, 36, 8.5], [-97, 24, 14.5], [-85, 9, HIGH]], half: 6, road: true },
  // Off the ledge: up to the rim in the north, down to the river in the south.
  { points: [[-16.5, -37, MID], [-17, -55, HIGH], [-20, -56, HIGH]], half: 2 },
  { points: [[-16.5, 46, MID], [-14.8, 60, 5], [-10.5, 71, 1]], half: 2 },
  // Up the run-off behind the shelf, for buggies on their way to the jump.
  { points: [[-124, -74, 3], [-108, -84, 7], [-94, -90, MID], [-26, -90, MID]], half: 5, road: true },
  // Down off the landing.
  { points: [[-10, 90, 9], [-60, 90, MID], [-96, 88, 8.5], [-118, 78, 3]], half: 5, road: true },
]
/** Lap round the outside, and the street from the gate to the bridges. Only the first half of each is written down. */
export const LAP: [number, number][] = [[0, -122], [-34, -121], [-70, -110], [-100, -90], [-122, -62], [-131, -30], [-132, 0], [-131, 34], [-120, 64], [-100, 88], [-72, 108], [-36, 120], [0, 122]]
export const STREET: [number, number][] = [[-85, 9], [-70, 9], [-56, 10], [-42, 14], [-37, 24], [-22, 24]]

/** Mine floors, dug down from the town: x0, z0, x1, z1 and the height at each end. Outlines lie half way between grid points. */
export const TUNNELS: { x: [number, number]; z: [number, number]; y: [number, number]; along: 'x' | 'z' }[] = [
  { x: [-52.5, -32.5], z: [-11.5, 11.5], y: [MID, MID], along: 'x' }, // chamber
  { x: [-45.5, -39.5], z: [-42.5, -11.5], y: [MID, MID], along: 'z' }, // north gallery
  { x: [-45.5, -39.5], z: [11.5, 34.5], y: [MID, MID], along: 'z' }, // south gallery
  { x: [-39.5, -19.5], z: [-34.5, -29.5], y: [MID, MID], along: 'x' }, // north adit
  { x: [-39.5, -19.5], z: [29.5, 34.5], y: [MID, MID], along: 'x' }, // south adit
  { x: [-33.5, -12.5], z: [5.5, 10.5], y: [MID, 0.9], along: 'x' }, // down to the river
  { x: [-101.5, -52.5], z: [-2.5, 2.5], y: [MID, MID], along: 'x' }, // out of the back door
  { x: [-69.5, -45.5], z: [-42.5, -37.5], y: [HIGH, MID], along: 'x' }, // up to the street
  { x: [-66.5, -45.5], z: [29.5, 34.5], y: [4, MID], along: 'x' }, // down to the secret
  { x: [-79.5, -66.5], z: [28.5, 35.5], y: [4, 4], along: 'x' }, // the secret
]

/** Distance to a line of points, and the height of the closest one. */
function nearest(points: Point3[], x: number, z: number): [number, number] {
  let best = Infinity, y = 0
  for (let n = 0; n < points.length - 1; n++) {
    const [ax, az, ay] = points[n], [bx, bz, by] = points[n + 1], dx = bx - ax, dz = bz - az
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - ax - dx * t, z - az - dz * t)
    if (d < best) { best = d; y = mix(ay, by, t) }
  }
  return [best, y]
}

/** A cliff from `low` to `high`, starting at 0. Here and there it has a foothold half way. */
const cliff = (d: number, low: number, high: number, foothold: number) =>
  d <= 0 ? low : foothold > 0.25 && d < 1.9 ? mix(low, high, 0.45) : high

/** Broad flat steps with a slope between them that can still be walked up. */
const benches = (h: number) => { const n = Math.floor(h / 2.4), t = h / 2.4 - n; return Math.min(MID, (n + ease((t - 0.35) / 0.65)) * 2.4) }

function west(x: number, z: number): number {
  const u = riverAt(z) - x, far = Math.abs(z)
  // The walls run true where bridges, arches and tunnels meet them.
  const free = ease((far - 70) / 8) + [[13, 21], [38, 54]].reduce((n, [a, b]) => n + ease((far - a) / 3) * ease((b - far) / 3), 0)
  const wob = noise(z * 0.16, x < 0 ? 3.5 : 8.5) * 1.5 * free
  const squeeze = 5 * ease((far - 76) / 8) * ease((108 - far) / 10)
  // Floor of the canyon: river, gravel banks, then rising ground.
  let floor = u < 3 ? -1.45 : u < 5 ? mix(-1.45, 0.4, (u - 3) / 2) : 0.4 + (u - 5) * 0.09
  if (u > 13) floor += (u - 13) * 0.28
  if (u > 5.5) floor += noise(x * 0.2, z * 0.2) * 0.22

  // The mesa: town level, a cliff, the shelf, then slopes down to the desert.
  const q = (((x + 52) / 42) ** 4 + (z / 78) ** 4) ** 0.25 + noise(x * 0.05, z * 0.05) * 0.025
  const desert = 2.7 + noise(x * 0.035 + 7, z * 0.035) * 1.5
  const slope = 0.4 + noise(x * 0.03 + 2, z * 0.03) * 0.08
  let mesa = q < 1 ? HIGH : q < 1.3 ? cliff((q - 1) * 46 - 1, HIGH, MID, noise(x * 0.12, z * 0.12)) : mix(MID, desert, clamp01((q - 1.3) / slope))
  mesa = Math.max(mesa, desert)
  if (q > 1.3 && Math.hypot(x, z) < 156) mesa = mix(benches(mesa + noise(x * 0.09, z * 0.09 + 5) * 0.5), mesa, roadAt(x, z))
  let h = Math.min(mesa, floor)
  const wall = 13.4 + wob - squeeze
  if (u > wall && mesa > MID - 0.5) h = Math.min(mesa, cliff(u - wall, floor, MID, noise(z * 0.21, 5)))
  else if (u > wall) h = mix(floor, mesa, clamp01((u - wall) / 7))
  if (u > 19.4 + wob * 0.6 && mesa > MID + 0.5) h = cliff(u - 19.4 - wob * 0.6, MID, mesa, noise(z * 0.19, 9))

  // The jump: a kicker on the lip.
  if (Math.abs(z + 90) < 4.6 && u > wall && u < 26) h = MID + 3 * clamp01((26 - u) / 12) * (1 - clamp01((Math.abs(z + 90) - 3.4) / 1.2))

  const edge = coastAt(x, z) - Math.hypot(x, z)
  h = edge <= 0 ? WATER_Y - Math.min(6, -edge * 0.45) : Math.min(h, mix(WATER_Y, h, ease(edge / 14)))
  for (const c of CUTS) {
    if (c.points[0][0] > -30 && u < wall - 4) continue
    const [d, y] = nearest(c.points, x, z)
    if (Math.abs(z + 90) < 6 && x > -27) continue
    if (d < c.half + 4) h = d <= c.half ? y : mix(y, h, clamp01((d - c.half) / (y < h ? 1.6 : 4)))
  }
  for (const t of TUNNELS) if (x > t.x[0] && x < t.x[1] && z > t.z[0] && z < t.z[1])
    h = mix(t.y[0], t.y[1], clamp01(t.along === 'x' ? (x - t.x[0] - 0.5) / (t.x[1] - t.x[0] - 1) : (z - t.z[0] - 0.5) / (t.z[1] - t.z[0] - 1)))
  return h
}

const HALF = 176, SIZE = HALF * 2 + 1
/** The land baked onto a 1 m grid, because the simulation asks for heights all the time. */
export function bakeLand(): (x: number, z: number) => number {
  const grid = new Float32Array(SIZE * SIZE)
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = i - HALF, z = j - HALF
    // The east is the west turned round.
    if (x <= riverAt(z)) { const n = j * SIZE + i; grid[n] = grid[SIZE * SIZE - 1 - n] = west(x, z) }
  }
  return (x, z) => {
    const u = Math.max(0, Math.min(SIZE - 1.001, x + HALF)), v = Math.max(0, Math.min(SIZE - 1.001, z + HALF))
    const i = Math.floor(u), j = Math.floor(v), n = j * SIZE + i, fx = u - i, fz = v - j
    return mix(mix(grid[n], grid[n + 1], fx), mix(grid[n + SIZE], grid[n + SIZE + 1], fx), fz)
  }
}

const distance = (points: number[][], x: number, z: number) => nearest(points as Point3[], x, z)[0]
/** 1 on a road, 0 off it. */
export function roadAt(x: number, z: number): number {
  if (x > riverAt(z)) { x = -x; z = -z }
  const d = Math.min(distance(LAP, x, z), distance(STREET, x, z) + 0.8, ...CUTS.filter(c => c.road).map(c => distance(c.points, x, z)))
  return clamp01(1 - (d - 2.6) / 1.4)
}
