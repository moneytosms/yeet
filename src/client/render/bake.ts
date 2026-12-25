// Light worked out once per map: how much sky, sun and lamplight reaches every part of the air. Walls stand between
// cells, not in them, and the shader reads which side of a wall it is on, so light never leaks round a corner.
import { propBoxes } from '../../shared/props.ts'
import type { Box, MapDef, Vec3 } from '../../shared/types.ts'
import type { Pace } from './pace.ts'

/** Metres between cell centres, along the ground and up. */
export const CELL = 1.4, STOREY = 1.2
/** Things that stand in rooms and on streets shade by themselves; only what makes a room counts here. */
const LOOSE = /^(room_|crate|barrel|sandbags|cart|rail$|sagebrush|cactus|fern|bush|torch|lamp|sunbed|parasol|warning|swing|city_(planter|taxi|dumpster|wash|laundry|pin|vending|duckling|ac|lamp|neon|poster|board|bus|mast|escape))/
/** A link is a wall once one panel covers this much of it. */
const WALL = 0.2
/** How far a lamp reaches, metres. */
const THROW = 7.5

/** A patch of glowing surface: where, which way it faces, and its colour times its area in square metres. */
export interface Lamp { pos: Vec3; nor: Vec3; r: number; g: number; b: number }
export interface Baked {
  nx: number; ny: number; nz: number
  /** World position of the first cell's centre. */
  from: Vec3
  /** Sky, sun, warm lamplight, cool lamplight; a byte each, square rooted. */
  light: Uint8Array
  /** Where on the way to the next cell along x, y and z a wall stands: 0 to 254, or 255 for none. Alpha: see lightField. */
  walls: Uint8Array
}

export async function bakeLight(map: MapDef, lamps: Lamp[], pace: Pace): Promise<Baked> {
  const boxes = map.props.filter((p) => !LOOSE.test(p.model)).flatMap(propBoxes).filter(big)
  let x0 = -20, x1 = 20, z0 = -20, z1 = 20, top = 8
  for (const { min, max } of boxes) { x0 = Math.min(x0, min.x); x1 = Math.max(x1, max.x); z0 = Math.min(z0, min.z); z1 = Math.max(z1, max.z); top = Math.max(top, max.y) }
  const nx = Math.ceil((x1 - x0) / CELL) + 3, nz = Math.ceil((z1 - z0) / CELL) + 3, from = { x: x0 - CELL, y: map.waterY - 1, z: z0 - CELL }
  const land = new Float32Array(nx * nz)
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) top = Math.max(top, (land[k * nx + i] = map.heightAt(from.x + i * CELL, from.z + k * CELL)) + 2)
  const ny = Math.ceil((top - from.y) / STOREY) + 2, floor = nx * nz, n = floor * ny
  const at = (i: number, j: number, k: number) => j * floor + k * nx + i, step = [1, floor, nx]
  const size = [CELL, STOREY, CELL], count = [nx, ny, nz], start = [from.x, from.y, from.z]

  // Walls: how much of each link they cover, and where they stand on it.
  const cover = [new Uint8Array(n), new Uint8Array(n), new Uint8Array(n)], walls = new Uint8Array(n * 4).fill(255), most = new Uint8Array(n * 3)
  let work = 0
  for (const { min, max } of boxes) {
    const lo = [min.x, min.y, min.z].map((v, a) => (v - start[a]) / size[a]), hi = [max.x, max.y, max.z].map((v, a) => (v - start[a]) / size[a])
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3
      // Only a panel facing this way parts one side from the other: a floor does not divide the room it lies under.
      const panel = Math.min((hi[u] - lo[u]) * size[u], (hi[v] - lo[v]) * size[v]) > 0.7
      const a0 = Math.max(0, Math.floor(lo[a])), a1 = Math.min(count[a] - 2, Math.ceil(hi[a]) - 1)
      const u0 = Math.max(0, Math.round(lo[u])), u1 = Math.min(count[u] - 1, Math.round(hi[u])), v0 = Math.max(0, Math.round(lo[v])), v1 = Math.min(count[v] - 1, Math.round(hi[v]))
      for (let q = v0; q <= v1; q++) for (let p = u0; p <= u1; p++) {
        const share = (Math.min(hi[u], p + 0.5) - Math.max(lo[u], p - 0.5)) * (Math.min(hi[v], q + 0.5) - Math.max(lo[v], q - 0.5))
        const c = Math.round(255 * share)
        if (c < 4) continue
        for (let s = a0; s <= a1; s++) {
          const id = s * step[a] + p * step[u] + q * step[v], along = lo[a] <= s && hi[a] >= s + 1
          if (along ? share < 0.75 : !panel && share < 0.5) continue
          cover[a][id] = Math.min(255, cover[a][id] + c)
          if (panel && !along && c > most[id * 3 + a]) { most[id * 3 + a] = c; walls[id * 4 + a] = Math.min(254, Math.max(0, 254 * (Math.max(lo[a], s) + Math.min(hi[a], s + 1) - 2 * s) / 2)) }
        }
      }
    }
    if (!(++work & 63)) { const wait = pace.rest(); if (wait) await wait }
  }
  for (let a = 0; a < 3; a++) for (let id = 0; id < n; id++) if (most[id * 3 + a] < 255 * WALL) walls[id * 4 + a] = 255
  // A window or the head of a door still parts inside from outside, or its edges would show as pale squares on the wall.
  // At floor level the light runs on over the sill, so there it goes in alpha, for upright faces only.
  const own = walls.slice()
  for (const a of [0, 2]) for (let id = floor; id < n - floor; id++) {
    if (own[id * 4 + a] < 255) continue
    const low = cover[1][id - floor] > 100 || from.y + (((id / floor) | 0) - 1) * STOREY < land[id % floor]
    for (const s of [floor, -floor, step[2 - a], -step[2 - a]]) {
      const w = own[(id + s) * 4 + a]
      if (w === 255 || (s === floor && cover[1][id] >= 100) || (s === -floor && low)) continue
      if (!low) walls[id * 4 + a] = w
      else { const four = Math.round((w / 255) * 14), old = walls[id * 4 + 3]; walls[id * 4 + 3] = a ? (old & 240) | four : (old & 15) | (four << 4) }
    }
  }
  const open = (a: number, id: number) => 1 - cover[a][id] / 255

  // Straight down: what the sky sees.
  const sky = new Float32Array(n), solid = new Uint8Array(n), dim: number[] = []
  for (let c = 0; c < floor; c++) {
    let light = 1
    for (let j = ny - 1; j >= 0; j--) {
      const id = j * floor + c
      if (from.y + j * STOREY < land[c] - 0.1) { solid[id] = 1; continue }
      if (j < ny - 1) light *= open(1, id)
      sky[id] = light
      if (light < 0.95) dim.push(id)
    }
  }
  // Then sideways, through doors and windows and off the walls, until it settles.
  const sun = await sunlight(map, { nx, ny, nz, floor, n }, solid, open, pace), first = Float32Array.from(dim, (id) => Math.max(sky[id] * 0.75, sun[id] * 0.6))
  const wall = 0.74, inner = dim.filter((id) => { const c = id % floor, i = c % nx, k = (c / nx) | 0, j = (id / floor) | 0; return i > 0 && i < nx - 1 && k > 0 && k < nz - 1 && j > 0 && j < ny - 1 })
  const base = new Float32Array(n)
  dim.forEach((id, q) => { base[id] = sky[id] = first[q] })
  for (let pass = 0; pass < 14; pass++) {
    for (let q = 0; q < inner.length; q++) {
      const id = inner[pass & 1 ? inner.length - 1 - q : q]
      let sum = 0, back = 0
      for (let a = 0; a < 3; a++) {
        const s = step[a], up = solid[id + s] ? 0 : open(a, id), down = solid[id - s] ? 0 : open(a, id - s)
        sum += sky[id + s] * up + sky[id - s] * down
        back += 2 - up - down
      }
      const v = (sum * 0.97) / (6 - back * wall)
      sky[id] = v > base[id] ? v : base[id]
    }
    const wait = pace.rest()
    if (wait) await wait
  }

  // Lamps throw their light straight, as far as walls let it.
  const warm = new Float32Array(n), cool = new Float32Array(n), reach = Math.ceil(THROW / CELL), rise = Math.ceil(THROW / STOREY)
  for (const l of lamps) {
    // From just in front of the glass.
    const p = [l.pos.x + l.nor.x * 0.35, l.pos.y + l.nor.y * 0.35, l.pos.z + l.nor.z * 0.35].map((v, a) => (v - start[a]) / size[a]), [ci, cj, ck] = p.map(Math.round)
    if (ci < 1 || ck < 1 || cj < 0 || ci > nx - 2 || ck > nz - 2 || cj > ny - 2) continue
    // Everything a lamp can be here is a mix of candle and sea glass.
    const c = Math.max(0, l.b * 1.25 - l.r * 0.35), w = Math.max(0, l.r - c * 0.3)
    for (let j = Math.max(0, cj - rise); j <= Math.min(ny - 1, cj + rise); j++) for (let k = Math.max(0, ck - reach); k <= Math.min(nz - 1, ck + reach); k++) for (let i = Math.max(0, ci - reach); i <= Math.min(nx - 1, ci + reach); i++) {
      const dx = (i - p[0]) * CELL, dy = (j - p[1]) * STOREY, dz = (k - p[2]) * CELL, d2 = dx * dx + dy * dy + dz * dz
      if (d2 > THROW * THROW || solid[at(i, j, k)]) continue
      const d = Math.sqrt(d2), front = d < 0.8 ? 1 : 0.35 + 0.65 * Math.max(0, (dx * l.nor.x + dy * l.nor.y + dz * l.nor.z) / d)
      let power = (front * (1 - d / THROW) ** 2) / (1 + d2 * 0.35)
      // Walk back to the lamp a cell at a time.
      const far = Math.max(Math.abs(i - ci), Math.abs(j - cj), Math.abs(k - ck))
      let a = ci, b = cj, e = ck
      for (let s = 1; s <= far && power > 0.002; s++) {
        const a2 = Math.round(ci + ((i - ci) * s) / far), b2 = Math.round(cj + ((j - cj) * s) / far), e2 = Math.round(ck + ((k - ck) * s) / far)
        if (a2 !== a) power *= open(0, at(Math.min(a, a2), b, e))
        if (b2 !== b) power *= open(1, at(a2, Math.min(b, b2), e))
        if (e2 !== e) power *= open(2, at(a2, b2, Math.min(e, e2)))
        a = a2; b = b2; e = e2
      }
      const id = at(i, j, k)
      warm[id] += w * power
      cool[id] += c * power
    }
    if (!(++work & 15)) { const wait = pace.rest(); if (wait) await wait }
  }

  // Inside the ground stands what is just above it, so that slopes blend.
  for (let j = ny - 2; j >= 0; j--) for (let c = 0; c < floor; c++) {
    const id = j * floor + c
    if (!solid[id]) continue
    for (const f of [sky, sun, warm, cool]) f[id] = f[id + floor]
  }
  const light = new Uint8Array(n * 4), byte = (v: number) => 255 * Math.sqrt(v > 1 ? 1 : v)
  for (let id = 0; id < n; id++) {
    light[id * 4] = byte(sky[id])
    light[id * 4 + 1] = 255 * sun[id]
    light[id * 4 + 2] = byte(warm[id] / LAMP)
    light[id * 4 + 3] = byte(cool[id] / LAMP)
  }
  return { nx, ny, nz, from, light, walls }
}
/** The brightest lamplight that can be written down. */
export const LAMP = 3

/** Whether a solid is large enough to keep light out. */
const big = ({ min, max }: Box) => {
  const s = [max.x - min.x, max.y - min.y, max.z - min.z].sort((a, b) => b - a)
  return s[0] > 1.5 && s[1] > 0.55
}

/** Whether the sun reaches each cell, a layer at a time from the top. */
async function sunlight(map: MapDef, { nx, ny, nz, floor, n }: { nx: number; ny: number; nz: number; floor: number; n: number }, solid: Uint8Array, open: (a: number, id: number) => number, pace: Pace): Promise<Float32Array> {
  const sun = new Float32Array(n).fill(1), d = map.look.sun, sx = (d.x / d.y) * (STOREY / CELL), sz = (d.z / d.y) * (STOREY / CELL), steps = Math.max(1, Math.ceil(Math.max(Math.abs(sx), Math.abs(sz)) * 1.5))
  for (let j = ny - 2; j >= 0; j--) {
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const id = j * floor + k * nx + i
      if (solid[id]) { sun[id] = 0; continue }
      // Sideways first, then up into the layer above.
      let light = 1, a = i, e = k
      for (let s = 1; s <= steps && light > 0.02; s++) {
        const a2 = Math.min(nx - 1, Math.max(0, Math.round(i + (sx * s) / steps))), e2 = Math.min(nz - 1, Math.max(0, Math.round(k + (sz * s) / steps)))
        if (a2 !== a) light *= open(0, j * floor + e * nx + Math.min(a, a2))
        if (e2 !== e) light *= open(2, j * floor + Math.min(e, e2) * nx + a2)
        a = a2; e = e2
        if (s === ((steps + 1) >> 1)) light *= open(1, j * floor + e * nx + a)
      }
      const x = i + sx, z = k + sz, xi = Math.floor(x), zi = Math.floor(z)
      if (light > 0.02 && xi >= 0 && zi >= 0 && xi < nx - 1 && zi < nz - 1) {
        const q = (j + 1) * floor + zi * nx + xi, fx = x - xi, fz = z - zi
        light *= (sun[q] * (1 - fx) + sun[q + 1] * fx) * (1 - fz) + (sun[q + nx] * (1 - fx) + sun[q + nx + 1] * fx) * fz
      }
      sun[id] = light
    }
    const wait = pace.rest()
    if (wait) await wait
  }
  return sun
}
