// The shape of the volcano, baked onto a 1 m grid because the simulation asks for heights all the time.
// Angles are degrees clockwise from east seen from above: 0 east, 90 south, 180 west, 270 north.
// Everything that matters for play repeats after half a turn, so both teams climb the same mountain.

export const WATER_Y = -1
export const RADIUS = 160
/** Heights of the levels: lava shore, middle terrace, crater ledge, upper terrace, rim. */
export const SHORE = 8, MID = 17, LEDGE = 27, UPPER = 32, RIM = 46
export const LAVA = { x: 0, y: 6, z: 0, radius: 24 }

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c) }
/** 1 inside `flat`, easing to 0 over `slope` metres. */
const mound = (d: number, flat: number, slope: number) => 1 - ease((d - flat) / slope)
const RAD = Math.PI / 180
export const polar = (deg: number, r: number): [number, number] => [Math.cos(deg * RAD) * r, Math.sin(deg * RAD) * r]
export const angleOf = (x: number, z: number) => (Math.atan2(z, x) / RAD + 360) % 360

/** Straight lines through [at, value] points. */
function line(points: [number, number][], at: number): number {
  if (at <= points[0][0]) return points[0][1]
  for (let n = 1; n < points.length; n++) {
    const [a, va] = points[n - 1], [b, vb] = points[n]
    if (at <= b) return mix(va, vb, (at - a) / (b - a))
  }
  return points[points.length - 1][1]
}

export const coastAt = (deg: number) => {
  const a = deg * RAD
  // Capes at the villages, the spa and the north beach, bays between them.
  return 146.5 + 4.5 * Math.cos(a * 4) + 2.2 * Math.sin(a * 5 + 0.7) + 1.4 * Math.sin(a * 11 + 2) + 0.7 * Math.sin(a * 23)
}

/** The slide from the rim to the beach, and the take-off at its end. */
export const CHUTE = 55
const chute: [number, number][] = [[49, 46], [60, 37], [70, 30.4], [84, 22.2], [95, 16.8], [108, 8.6], [114, 4.4], [118, 3.2], [124, 2.9], [128, 3], [137, 6.4], [139, 1], [147, -3], [150, -1.6], [153, 0.4], [161, 0.4], [168, -6]]

/** Ramps cut along the cliffs: angle and height at both ends, and how far out they run. */
export const RAMPS = [
  { from: 19, to: 45, low: 3.6, high: MID, r: 106.5, wide: 3.6 },
  { from: 161, to: 135, low: 3.6, high: MID, r: 106.5, wide: 3.6 },
  { from: 100, to: 129, low: MID, high: UPPER, r: 79.5, wide: 2.6 },
  { from: 133, to: 166, low: UPPER, high: RIM, r: 56, wide: 2.3 },
]

/** The path that winds up the inside of the crater: height by angle within half a turn. */
const helix: [number, number][] = [[20, SHORE], [82, LEDGE], [98, LEDGE], [164, RIM]]
export const ledgeAt = (u: number) => { const y = line(helix, u); return { y, r: 31.5 + (y - SHORE) / 38 * 8.5 } }

/** The mountain has ears: a peak on the rim to the south and one to the north, walkable from inside. */
const horn = (u: number, r: number) => 8 * mound(Math.abs(u - 84), 3, 15) * mound(Math.abs(r - 51.2), 0.8, 6.5)
/** Small open pools of lava on the terraces: angle, distance, radius, surface. */
export const POOLS = [{ u: 38, r: 66, radius: 3.6, y: UPPER - 0.7 }, { u: 146, r: 88.6, radius: 3.6, y: MID - 0.7 }]

function crater(u: number, r: number): number {
  if (r < 26) return line([[21.5, 4.4], [25.5, SHORE]], r)
  if (u < 18.5 || u > 166) return line([[36, SHORE], [41.5, RIM + horn(u, r)]], r)
  const l = ledgeAt(u), inner = l.r - 2.3, foot = inner - Math.min(3, (l.y - SHORE) * 0.3)
  if (r < inner) return line([[foot, SHORE], [inner, l.y]], r)
  return line([[l.r + 2.3, l.y], [Math.max(l.r + 2.6, 42.6), RIM + horn(u, r)]], r)
}

/** Cliffs stand in columns a couple of metres wide, some set back a little. */
const flute = (u: number, r: number) => { const n = Math.sin(Math.floor(u * RAD * r / 2.4) * 127.1 + r) * 43758.5; return (n - Math.floor(n)) * 1.5 - 0.5 }
/** Gentle grass falls in broad shelves with short banks between them, not in a hundred tiny steps. */
const shelf = (y: number) => { const n = Math.floor(y / 0.5); return y < 1.5 ? y : (n + ease((y / 0.5 - n - 0.7) / 0.3)) * 0.5 }

function outside(deg: number, u: number, r: number): number {
  const a = deg * RAD
  // Straight walls at the tunnel mouths, ragged ones elsewhere.
  const free = ease((Math.min(u, 180 - u) - 12) / 14)
  const low = 110 + free * (3 * Math.sin(a * 6) + 1.6 * Math.sin(a * 14 + 1) - 1 + 1.6 * Math.sin(a * 3) + flute(u, 110))
  const mid = 83 - 2.5 * mound(Math.abs(u - 90), 8, 8) + free * (1.5 * Math.sin(a * 8 + 2) + 1.2 * Math.sin(a * 18) + flute(u, 83))
  const up = 60 + free * (1.2 * Math.sin(a * 10 + 1) + 0.8 * Math.sin(a * 22) + flute(u, 60))
  const roll = free * (0.35 * Math.sin(a * 9 + r * 0.13) + 0.2 * Math.sin(a * 31 - r * 0.3))
  const crag = free * Math.max(0, Math.sin(a * 6 + 0.4)) * mound(Math.abs(r - 48.5), 1, 3) * 1.1 + horn(u, r)
  const y = line([
    [up - 5, RIM + crag], [up, UPPER + roll], [mid - 5, UPPER + roll], [mid, MID + roll], [low - 5, MID + roll],
    [low, 4 + roll], [coastAt(deg) - 19, 2 + roll], [coastAt(deg) - 13, 0.9], [coastAt(deg), WATER_Y], [coastAt(deg) + 14, -7],
  ], r)
  return r > low ? shelf(y) : y
}

/** The tunnel from the beach to the lava shore: a straight, a cavern and a second straight set to one side. */
export const TUNNEL = { mouth: 111, cavern: [86, 102] as const, side: 7, half: 9, end: 34 }
export const tunnelFloor = (x: number) => line([[36, SHORE], [84, 5], [111, 4]], x)
/** Hidden room beside the tunnel, and the crack that leads there. */
export const GROTTO = { x: 68, z: -8, half: 6 }
/** Open space under the mountain at (x, z) on the east side. */
export function hollow(x: number, z: number): boolean {
  const { cavern: [a, b], mouth, side, half, end } = TUNNEL
  return x >= b && x <= mouth + 3 && Math.abs(z) <= 3 || x >= a && x <= b && Math.abs(z) <= half || x >= end && x <= a && Math.abs(z - side) <= 3
    || Math.abs(x - GROTTO.x) <= GROTTO.half && Math.abs(z - GROTTO.z) <= GROTTO.half || Math.abs(x - GROTTO.x) <= 1.5 && z <= 4 && z >= GROTTO.z
}

/** Level ground under houses, so no grass comes through the floor: middle, half width and half depth. The villages count twice. */
const FLATS: [number, number, number, number][] = [[0, 131, 8.5, 6.5], [24, 133, 4, 4.5], [-25, 132, 4, 4.5], [16, -130, 4, 4.5], [-27, -130, 4, 4.5],
  ...[[133, -15], [136, 14.5], [130, 27.5], [129, -29]].flatMap(([x, z]): [number, number, number, number][] => [[x, z, 4.5, 4.5], [-x, -z, 4.5, 4.5]])]

function shape(x: number, z: number): number {
  const r = Math.hypot(x, z), deg = angleOf(x, z), u = deg % 180
  const s = x < 0 ? -1 : 1
  if (Math.abs(z) < 20 && r > 30 && hollow(x * s, z * s)) return tunnelFloor(x * s)
  /** 1 in the southern half, -1 in the northern one. */
  const half = deg < 180 ? 1 : -1
  let h = r < 45 ? crater(u, r) : outside(deg, u, r)
  if (r > 45) {
    const off = Math.abs(r * Math.sin((u - CHUTE) * RAD))
    if (Math.abs(u - CHUTE) < 40) h = mix(h, line(chute, r), mound(off, r > 149 ? 7 : 4.6, 2.6))
    for (const p of RAMPS) {
      const t = (u - p.from) / (p.to - p.from), end = 1.5 / Math.abs(p.to - p.from)
      // The terrace above reaches right up to the ramp, so no gutter opens between them.
      if (r < p.r && r > p.r - 14) h = mix(h, Math.max(h, p.high), mound(Math.max(-t, t - 1, 0) / end, 1, 3) * mound(r, p.r - p.wide - 0.6, 0.8))
      if (t > -end && t < 1 + end) h = mix(h, mix(p.low, p.high, clamp01(t)), mound(Math.abs(r - p.r), p.wide, 1.2))
    }
    for (const p of POOLS) if (Math.abs(u - p.u) < 12) {
      const [px, pz] = polar(p.u, p.r), d = Math.hypot(x * half - px, z * half - pz)
      h = mix(h, line([[p.radius - 1.6, p.y - 1.3], [p.radius + 0.6, p.y + 0.7]], d), mound(d, p.radius + 1, 2.5))
    }
  }
  for (const [cx, cz, w, d] of FLATS) {
    const off = Math.max(Math.abs(x - cx) - w, Math.abs(z - cz) - d)
    if (off < 3) { const a = angleOf(cx, cz); h = mix(h, outside(a, a % 180, Math.hypot(cx, cz)), mound(off, 1, 2)) }
  }
  return h
}

export const HALF = 184
const SIZE = HALF * 2 + 1
let grid: Float32Array | undefined
export function bake() {
  grid ??= Float32Array.from({ length: SIZE * SIZE }, (_, n) => shape(n % SIZE - HALF, Math.floor(n / SIZE) - HALF))
}
export function heightAt(x: number, z: number): number {
  if (!grid) bake()
  const g = grid!, u = Math.max(0, Math.min(SIZE - 1.001, x + HALF)), v = Math.max(0, Math.min(SIZE - 1.001, z + HALF))
  const i = Math.floor(u), j = Math.floor(v), n = j * SIZE + i, fx = u - i, fz = v - j
  return mix(mix(g[n], g[n + 1], fx), mix(g[n + SIZE], g[n + SIZE + 1], fx), fz)
}

const blotch = (x: number, z: number) => Math.sin(x * 0.17 + 1.3 * Math.sin(z * 0.09)) * Math.cos(z * 0.15 + 1.1 * Math.sin(x * 0.07)) + 0.4 * Math.sin(x * 0.43 + z * 0.37)

/** Roads, ramps, the chute, and all the ash: the higher and the further south, the less grows. */
export function roadAt(x: number, z: number): number {
  const r = Math.hypot(x, z), deg = angleOf(x, z), u = deg % 180, s = x < 0 ? -1 : 1
  if (r < 54) return 1
  // No grass grows through a floor.
  if (FLATS.some(([cx, cz, w, d]) => Math.abs(x - cx) < w - 1 && Math.abs(z - cz) < d - 1)) return 1
  if (Math.abs(z) < 20 && hollow(x * s, z * s)) return 1
  const soft = (d: number, half: number) => clamp01(1 - (d - half) / 1.4)
  const green = line([[56, -1.4], [78, -0.2], [84, 0.5], [104, 0.9], [112, 1.5], [150, 1.6]], r) - Math.sin(deg * RAD) * 0.9
  let best = Math.max(clamp01(0.5 - (green + blotch(x, z) * 0.8) * 1.6), soft(Math.abs(r - 119), 2.6), soft(Math.abs(r - 94), 2.2), r < 60 ? soft(r - 54, 3) : 0)
  // Nothing green clings to a cliff.
  if (r < 114) best = Math.max(best, clamp01((Math.hypot(heightAt(x + 0.7, z) - heightAt(x - 0.7, z), heightAt(x, z + 0.7) - heightAt(x, z - 0.7)) / 1.4 - 0.7) * 3))
  if (r < 149) best = Math.max(best, soft(Math.abs(r * Math.sin((u - CHUTE) * RAD)), Math.abs(u - CHUTE) < 40 ? 4.4 : -9))
  for (const p of RAMPS) if ((u - p.from) * (u - p.to) <= 0) best = Math.max(best, soft(Math.abs(r - p.r), p.wide))
  return best
}
