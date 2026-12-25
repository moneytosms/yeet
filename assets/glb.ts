// Turns voxel parts into a GLB: vertex colours, one plain material, plus "team" and "glow" where a part uses them.
// Paint with any material made with { glow: true }: those faces go into "glow", which the game lights up at night.
import { Document, Logger, type Node } from '@gltf-transform/core'
import { writePacked } from './pack.ts'
import { quantize, weld } from '@gltf-transform/functions'
import { solidMesh, type Solids } from './solids.ts'
import { emptyMeshes, matById, mesh, type Mesh, type Meshes, type MeshOpts, type Vox } from './voxel.ts'

export interface Grid {
  vox: Vox
  opts: MeshOpts
  /** Simplifies the grid before it is resampled for distant versions. Return false to leave it out. */
  far?: (v: Vox) => boolean | void
}
export interface Part {
  name: string
  /** Position relative to the parent part, in metres. */
  at?: [number, number, number]
  /** Grids merged into this node. Leave out for an empty node. */
  grids?: Grid[]
  /** Plain blocks for distant versions. */
  solids?: Solids
  /** Ready triangles, from smooth.ts. */
  mesh?: Meshes
  children?: Part[]
}

/** Adds the triangles of one set of meshes to another. */
export function append(from: Meshes, to: Meshes): void {
  for (const k of ['voxel', 'team'] as const) {
    const a = from[k], b = to[k], first = b.pos.length / 3
    for (const list of ['pos', 'nor', 'col'] as const) for (const v of a[list]) b[list].push(v)
    for (const i of a.idx) b.idx.push(i + first)
  }
}

/** Colour multipliers per material, used to match a distant version to its full model. */
export interface Tint { voxel: number; team: number }
const PLAIN: Tint = { voxel: 1, team: 1 }

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const keyOf = (c: number[]) => c.map((v) => v.toFixed(6)).join()

/** Takes the glowing faces out of a mesh. They carry their exact colour, since no shade is baked into them. */
function takeGlow(m: Mesh): Mesh {
  const tones = new Set<string>()
  for (let id = 1, mat = matById(id); mat; mat = matById(++id)) if (mat.glow && !mat.team) for (const t of mat.tones) tones.add(keyOf(t.map(lin)))
  const lit = Array.from({ length: m.pos.length / 3 }, (_, i) => tones.has(keyOf(m.col.slice(i * 3, i * 3 + 3))))
  const out: Mesh = { pos: [], nor: [], col: [], idx: [] }, rest: Mesh = { pos: [], nor: [], col: [], idx: [] }
  if (!lit.includes(true)) return out
  const moved = new Map<number, number>()
  for (let t = 0; t < m.idx.length; t += 3) {
    const tri = m.idx.slice(t, t + 3), to = tri.every((i) => lit[i]) ? out : rest
    for (const i of tri) {
      // Faces do not share corners yet, so a corner only ever goes one way.
      let n = moved.get(i)
      if (n === undefined) {
        moved.set(i, (n = to.pos.length / 3))
        for (const k of ['pos', 'nor', 'col'] as const) to[k].push(...m[k].slice(i * 3, i * 3 + 3))
      }
      to.idx.push(n)
    }
  }
  Object.assign(m, rest)
  return out
}

export async function writeGlb(root: Part, path: string, tint: Tint = PLAIN): Promise<number> {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(root.name)
  const plain = (name: string) => doc.createMaterial(name).setRoughnessFactor(0.88).setMetallicFactor(0)
  const materials = { voxel: plain('voxel'), team: null as ReturnType<typeof plain> | null, glow: null as ReturnType<typeof plain> | null }
  const prim = (m: Mesh, name: 'voxel' | 'team' | 'glow') => {
    const k = name === 'team' ? tint.team : tint.voxel
    const wide = m.pos.length / 3 > 65535, shade = (max: number) => m.col.map((c) => Math.round(Math.min(1, c * k) * max))
    return doc.createPrimitive()
      .setIndices(doc.createAccessor().setArray(wide ? new Uint32Array(m.idx) : new Uint16Array(m.idx)).setBuffer(buffer))
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.pos)).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.nor)).setBuffer(buffer))
      .setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setNormalized(true)
        // Smooth models have few tones and many corners: a byte each will do.
        .setArray(root.mesh ? new Uint8Array(shade(255)) : new Uint16Array(shade(65535))).setBuffer(buffer))
      .setMaterial(materials[name] ??= plain(name))
  }
  let triangles = 0
  const add = (part: Part): Node => {
    const node = doc.createNode(part.name).setTranslation(part.at ?? [0, 0, 0])
    if (part.grids || part.solids || part.mesh) {
      const out = emptyMeshes()
      for (const g of part.grids ?? []) mesh(g.vox, g.opts, out)
      if (part.solids) solidMesh(part.solids, out)
      if (part.mesh) append(part.mesh, out)
      const gm = doc.createMesh(part.name)
      const glow = takeGlow(out.voxel)
      if (out.voxel.idx.length) gm.addPrimitive(prim(out.voxel, 'voxel'))
      if (glow.idx.length) gm.addPrimitive(prim(glow, 'glow'))
      if (out.team.idx.length) gm.addPrimitive(prim(out.team, 'team'))
      triangles += (out.voxel.idx.length + glow.idx.length + out.team.idx.length) / 3
      node.setMesh(gm)
    }
    for (const c of part.children ?? []) node.addChild(add(c))
    return node
  }
  scene.addChild(add(root))
  // Only normals shrink: positions stay in metres so geometry can be instanced without node transforms.
  doc.setLogger(new Logger(Logger.Verbosity.SILENT))
  // Neighbouring faces of one tone share corners exactly, so welding costs nothing to look at.
  await doc.transform(weld(), quantize({ pattern: /^NORMAL$/, quantizeNormal: 8 }))
  await writePacked(path, doc)
  return triangles
}
