// Road and path centre lines. Everything is a plain list of [x, z] points; x grows east, z grows south.
export type Point = [number, number]

/** Full-strength road reaches this far from the centre line, then fades out over ROAD_FADE. */
export const ROAD_HALF = 2.6
const ROAD_FADE = 1.2

export interface Road { name: string; points: Point[] }
/** Corner points. The first road is the lap of the island and closes on itself. */
const ROUGH: Road[] = [
  { name: 'Island loop', points: [
    [-43, 12], [-43, -12], [-49, -32], [-36, -52], [-14, -60], [6, -60], [22, -58], [40, -49], [55, -33],
    [60, -14], [60, 8], [60, 27], [52, 41], [40, 54], [18, 54], [0, 57], [-20, 57], [-38, 46], [-44, 30], [-43, 12],
  ] },
  { name: 'Hill road', points: [[-43, 4], [-30, 5], [-16, 1], [0, 0], [16, 1], [30, 4], [42, 0], [52, -8], [60, -14]] },
  { name: 'Low road', points: [[-44, 30], [-22, 36], [0, 36], [22, 33], [42, 25], [60, 27]] },
  { name: 'Beach path', points: [[0, 0], [2, 18], [0, 36], [0, 57], [0, 70]] },
  { name: 'Pass path', points: [[-14, -60], [-19, -42], [-17, -24], [-16, 1]] },
  { name: 'Gulch path', points: [[6, -60], [16, -42], [30, -28], [40, -14], [42, 0]] },
]

/** Rounds corners by cutting them twice. End points stay put. */
function smooth(points: Point[]): Point[] {
  for (let pass = 0; pass < 2; pass++) {
    const out: Point[] = [points[0]]
    for (let n = 0; n < points.length - 1; n++) {
      const [ax, az] = points[n], [bx, bz] = points[n + 1]
      out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75])
    }
    out.push(points[points.length - 1])
    points = out
  }
  return points
}
export const ROADS: Road[] = ROUGH.map(r => ({ name: r.name, points: smooth(r.points) }))

/** Distance from a point to a line of points. */
export function lineDistance(points: Point[], x: number, z: number): number {
  let best = Infinity
  for (let n = 0; n < points.length - 1; n++) {
    const [ax, az] = points[n], dx = points[n + 1][0] - ax, dz = points[n + 1][1] - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    const ex = x - ax - dx * t, ez = z - az - dz * t
    best = Math.min(best, ex * ex + ez * ez)
  }
  return Math.sqrt(best)
}
export const roadDistance = (x: number, z: number) => Math.min(...ROADS.map(r => lineDistance(r.points, x, z)))

/** 1 on a road, 0 off it, with a soft edge. */
export const roadAt = (x: number, z: number) => Math.max(0, Math.min(1, 1 - (roadDistance(x, z) - ROAD_HALF) / ROAD_FADE))

/** Points every `gap` metres along a line, with the unit direction of travel. */
export function along(points: Point[], gap: number): { x: number; z: number; dx: number; dz: number }[] {
  const out = []
  let left = 0
  for (let n = 0; n < points.length - 1; n++) {
    const [ax, az] = points[n], len = Math.hypot(points[n + 1][0] - ax, points[n + 1][1] - az)
    const dx = (points[n + 1][0] - ax) / len, dz = (points[n + 1][1] - az) / len
    for (; left < len; left += gap) out.push({ x: ax + dx * left, z: az + dz * left, dx, dz })
    left -= len
  }
  return out
}
