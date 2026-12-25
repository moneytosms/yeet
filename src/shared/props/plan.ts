// Buildings as floor plans. The solids below and the model (assets/models/rooms.ts) are both made from the same plan,
// so a gap you can see is a gap you can go through, and a wall you can see is a wall.
import type { Part, PropDef } from './def.ts'

/** A hole in a wall. `at` is its middle along the wall. Without a sill it is a door. Heights are above the wall's foot. */
export interface Gap { at: number; w: number; sill?: number; top?: number; look?: 'plain' | 'roller' }
/** A closed window: drawn, not open. */
export interface Blind { at: number; w: number; y: number; h: number }
/** Runs along x when `z` is given, along z when `x` is. `out` is which side is outdoors: 1 towards +, -1 towards -, missing for a wall between rooms. */
export interface Wall { x?: number; z?: number; from: number; to: number; y?: number; h: number; t?: number; out?: 1 | -1; gaps?: Gap[]; blind?: Blind[] }
/** What, x, z, quarter turns, and height of the floor it stands on. */
export type Stuff = [kind: FurnitureId, x: number, z: number, rot?: number, y?: number]
export interface Plan {
  size: PropDef['size']
  walls: Wall[]
  floors: Part[]
  steps?: Part[]
  posts?: Part[]
  /** Low walls and rails you shoot over. */
  rails?: Part[]
  stuff?: Stuff[]
  /** Cloth over the street doors. */
  awnings?: boolean
}

/** Things in rooms. All of it hides at least a crouching player and is as solid as it looks. Front faces +Z. */
export const FURNITURE = {
  sofa: [[0, 0, 0.1, 2.2, 0.55, 0.9], [0, 0, -0.35, 2.2, 1.05, 0.3]],
  couch: [[0, 0, 0.1, 2.2, 0.55, 0.9], [0, 0, -0.35, 2.2, 1.05, 0.3]],
  table: [[0, 0, 0, 1.8, 0.85, 1.1]],
  counter: [[0, 0, 0, 3, 1.15, 0.7]],
  shelf: [[0, 0, 0, 2.4, 2.2, 0.6]],
  bed: [[0, 0, 0.1, 1.7, 0.6, 2.2], [0, 0, -1.1, 1.7, 1.15, 0.2]],
  bunk: [[0, 0, 0.1, 1.7, 0.6, 2.2], [0, 0, -1.1, 1.7, 1.15, 0.2]],
  fridge: [[0, 0, 0, 0.95, 2, 0.8]],
  washers: [[0, 0, 0, 3, 1.15, 0.9]],
  desk: [[0, 0, 0, 2, 0.8, 0.9], [0, 0, -0.42, 2, 1.4, 0.16]],
  arcade: [[0, 0, 0, 0.9, 2, 0.95]],
  lockers: [[0, 0, 0, 2.2, 2.1, 0.6]],
  booth: [[0, 0, 0.85, 2.2, 1.15, 0.35], [0, 0, -0.85, 2.2, 1.15, 0.35], [0, 0, 0, 1.6, 0.85, 0.7]],
  pallet: [[0, 0, 0, 1.6, 1.45, 1.2]],
  car: [[0, 0, 0, 1.9, 0.95, 4.2], [0, 0.95, -0.2, 1.7, 0.6, 2]],
  bar: [[0, 0, 0, 5, 1.15, 0.8]],
  stage: [[0, 0, 0, 7, 0.5, 4]],
} satisfies Record<string, Part[]>
export type FurnitureId = keyof typeof FURNITURE
export type RoomPropId = `room_${FurnitureId}`
/** Furniture as props of its own, so every room shares the same few models. */
export const ROOM_PROPS = Object.fromEntries(Object.entries(FURNITURE).map(([kind, solid]) => {
  const reach = (k: 0 | 2) => Math.max(...solid.map(p => Math.abs(p[k]) + p[k + 3 as 3 | 5] / 2)) * 2
  return [`room_${kind}`, { size: [reach(0), Math.max(...solid.map(p => p[1] + p[4])), reach(2)], stand: true, solid }]
})) as unknown as Record<RoomPropId, PropDef>

/** What stands in a building at (x, y, z) turned by `rot`: model, place and turn. */
export const furnish = (p: Plan, x: number, y: number, z: number, rot: number) => (p.stuff ?? []).map(([kind, i, j, r = 0, up = 0]) => {
  const [a, b] = [[i, j], [j, -i], [-i, -j], [-j, i]][rot & 3]
  return [`room_${kind}` as RoomPropId, x + a, y + up, z + b, (r + rot) & 3] as const
})
export const THICK = 0.4
export const topOf = (g: Gap) => g.top ?? (g.sill === undefined ? 2.8 : 2.9)

/** The solid pieces of a wall: a band over the gaps and one under them where they line up, and piers between. */
export function pieces(w: Wall): Part[] {
  const { from, to, h, y = 0, t = THICK } = w, gaps = [...(w.gaps ?? [])].sort((a, b) => a.at - b.at), out: Part[] = []
  const add = (a: number, b: number, lo: number, hi: number) => {
    if (b - a < 0.02 || hi - lo < 0.02) return
    out.push(w.z !== undefined ? [(a + b) / 2, y + lo, w.z, b - a, hi - lo, t] : [w.x!, y + lo, (a + b) / 2, t, hi - lo, b - a])
  }
  if (!gaps.length) { add(from, to, 0, h); return out }
  const top = gaps.every(g => topOf(g) === topOf(gaps[0])) ? topOf(gaps[0]) : h, sill = gaps.every(g => g.sill === gaps[0].sill) ? gaps[0].sill ?? 0 : 0
  add(from, to, top, h); add(from, to, 0, sill)
  let at = from
  for (const g of gaps) {
    add(at, g.at - g.w / 2, sill, top)
    if (topOf(g) < top) add(g.at - g.w / 2, g.at + g.w / 2, topOf(g), top)
    if ((g.sill ?? 0) > sill) add(g.at - g.w / 2, g.at + g.w / 2, sill, g.sill!)
    at = g.at + g.w / 2
  }
  add(at, to, sill, top)
  return out
}

/** Street doors that get an awning. */
export const awned = (p: Plan) => p.awnings ? p.walls.flatMap(w => w.out ? (w.gaps ?? []).filter(g => g.sill === undefined && g.look !== 'roller').map(g => ({ w, g })) : []) : []
/** The building alone; `furnish` gives what stands in it. */
export const planDef = (p: Plan): PropDef => ({
  size: p.size, stand: true,
  solid: [
    ...p.walls.flatMap(pieces), ...p.floors, ...(p.steps ?? []), ...(p.posts ?? []), ...(p.rails ?? []),
  ],
  soft: awned(p).map(({ w, g }): Part => { const y = topOf(g) - 0.1, o = (w.x ?? w.z!) + w.out! * 0.7; return w.z !== undefined ? [g.at, y, o, g.w + 0.8, 0.8, 1.2] : [o, y, g.at, 1.2, 0.8, g.w + 0.8] }),
})

/** Thin treads half a metre apart from `from`: `run` deep each, climbing towards +X (or -X, +Z, -Z). The floor above is the last step. */
export function flight(along: 'X' | 'x' | 'Z' | 'z', from: number, at: number, run: number, width: number, n = 7, y = 0): Part[] {
  const s = along < 'a' ? 1 : -1
  return Array.from({ length: n }, (_, k) => { const c = from + s * run * (k + 0.5); return along.toLowerCase() === 'x' ? [c, y + k * 0.5, at, run, 0.5, width] : [at, y + k * 0.5, c, width, 0.5, run] })
}

/** A round slab out of crossed boxes. */
export const round = (x: number, y: number, z: number, r: number, h: number): Part[] => (r > 2 ? [12, 23, 34, 45, 56, 67, 78] : r > 1.5 ? [15, 30, 45, 60, 75] : [22, 45, 68]).map(a => [x, y, z, 2 * r * Math.cos(a * Math.PI / 180), h, 2 * r * Math.sin(a * Math.PI / 180)])
