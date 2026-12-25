// Compares what a prop looks like with what stops a player: its model's surface against its solid boxes.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { PROPS } from '../src/shared/props.ts'
import type { PropDef } from '../src/shared/props/def.ts'
import type { PropId } from '../src/shared/types.ts'

type P3 = [number, number, number]
type Tri = [P3, P3, P3]
interface Gltf {
  nodes: { mesh?: number; children?: number[]; translation?: number[] }[]
  meshes?: { primitives: { attributes: Record<string, number>; indices: number }[] }[]
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number }[]
  bufferViews: { byteOffset?: number; byteStride?: number }[]
  scenes: { nodes: number[] }[]
}

/** Every triangle of a model in metres. */
export function triangles(name: string): Tri[] {
  const buf = gunzipSync(readFileSync(`public/models/${name}.glb`)), json = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + json).toString()) as Gltf, bin = 28 + json, out: Tri[] = []
  const visit = (i: number, at: number[]) => {
    const n = g.nodes[i], t = at.map((v, k) => v + (n.translation?.[k] ?? 0))
    if (n.mesh !== undefined) for (const p of g.meshes![n.mesh].primitives) {
      const a = g.accessors[p.attributes.POSITION], v = g.bufferViews[a.bufferView], from = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? 12
      const ia = g.accessors[p.indices], io = bin + (g.bufferViews[ia.bufferView].byteOffset ?? 0) + (ia.byteOffset ?? 0)
      const index = (k: number) => ia.componentType === 5125 ? buf.readUInt32LE(io + k * 4) : buf.readUInt16LE(io + k * 2)
      const point = (k: number) => [0, 1, 2].map(c => buf.readFloatLE(from + index(k) * step + c * 4) + t[c]) as P3
      for (let k = 0; k < ia.count; k += 3) out.push([point(k), point(k + 1), point(k + 2)])
    }
    n.children?.forEach(c => visit(c, t))
  }
  g.scenes[0].nodes.forEach(i => visit(i, [0, 0, 0]))
  return out
}

/** Points all over a surface, no further apart than `gap`. */
function sprinkle(tris: Tri[], gap: number): P3[] {
  const out = new Map<string, P3>()
  for (const [a, b, c] of tris) {
    const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = Math.max(1, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...w), Math.hypot(...u.map((v, k) => v - w[k]))) / gap))
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const p = a.map((v, k) => v + u[k] * i / n + w[k] * j / n) as P3
      out.set(p.map(v => Math.round(v / gap * 2)).join(), p)
    }
  }
  return [...out.values()]
}

interface Bounds { min: P3; max: P3 }
const bounds = (d: PropDef['solid']): Bounds[] => d.map(([x, y, z, w, h, l]) => ({ min: [x - w / 2, y, z - l / 2], max: [x + w / 2, y + h, z + l / 2] }))
const away = (p: P3, b: Bounds) => Math.hypot(...p.map((v, k) => Math.max(b.min[k] - v, 0, v - b.max[k])))

/** Neighbouring points as one piece, smallest corner to largest, when it is longer than 0.4 m and thicker than a rope. */
function pieces(points: P3[], cell = 0.25): Bounds[] {
  const cells = new Map<string, P3[]>(), out: Bounds[] = []
  for (const p of points) { const k = p.map(v => Math.floor(v / cell)).join(); const l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]) }
  const left = new Set(cells.keys())
  for (const first of left) {
    const stack = [first], min: P3 = [Infinity, Infinity, Infinity], max: P3 = [-Infinity, -Infinity, -Infinity]
    left.delete(first)
    while (stack.length) {
      const k = stack.pop()!, [x, y, z] = k.split(',').map(Number)
      for (const p of cells.get(k)!) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], p[c]); max[c] = Math.max(max[c], p[c]) }
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) { const q = `${x + i},${y + j},${z + l}`; if (left.delete(q)) stack.push(q) }
    }
    const size = max.map((v, k) => v - min[k]).sort((a, b) => b - a)
    if (size[0] > 0.4 && size[1] > 0.16) out.push({ min, max })
  }
  return out
}

/** `ghost`: seen but walked through. `wall`: solid but not there to see. */
export function audit(name: PropId): { ghost: Bounds[]; wall: Bounds[] } {
  const def: PropDef = PROPS[name], solid = bounds(def.solid), soft = bounds(def.soft ?? []), skin = sprinkle(triangles(name), 0.12)
  const ghost = pieces(skin.filter(p => p[1] > 0.16 && !solid.some(b => away(p, b) < 0.16) && !soft.some(b => away(p, b) < 0.05)))
  const near = new Map<string, P3[]>(), at = (p: P3) => p.map(v => Math.floor(v / 0.4))
  for (const p of skin) { const k = at(p).join(), l = near.get(k); if (l) l.push(p); else near.set(k, [p]) }
  const seen = (p: P3) => { const [x, y, z] = at(p); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (near.get(`${x + i},${y + j},${z + k}`)?.some(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.32)) return true; return false }
  const bare: P3[] = []
  for (const b of solid) for (let ax = 0; ax < 3; ax++) for (const v of [b.min[ax], b.max[ax]]) {
    const [u, w] = [(ax + 1) % 3, (ax + 2) % 3], nu = Math.ceil((b.max[u] - b.min[u]) / 0.2), nw = Math.ceil((b.max[w] - b.min[w]) / 0.2)
    if (ax === 1 && v < 0.05) continue
    for (let i = 0; i < nu; i++) for (let j = 0; j < nw; j++) {
      const p: P3 = [0, 0, 0]
      p[ax] = v; p[u] = b.min[u] + (b.max[u] - b.min[u]) * (i + 0.5) / nu; p[w] = b.min[w] + (b.max[w] - b.min[w]) * (j + 0.5) / nw
      // Faces pressed against another part cannot be touched.
      if (!solid.some(o => o !== b && p.every((c, k) => c > o.min[k] - 0.02 && c < o.max[k] + 0.02)) && !seen(p)) bare.push(p)
    }
  }
  return { ghost, wall: pieces(bare) }
}
export const say = (b: Bounds) => [0, 1, 2].map(k => `${b.min[k].toFixed(1)}..${b.max[k].toFixed(1)}`).join(' ')
