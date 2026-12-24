// Turns voxel parts into a GLB: vertex colours, one plain material, plus "team" where a part uses it.
import { Document, Logger, NodeIO, type Node } from '@gltf-transform/core'
import { quantize, weld } from '@gltf-transform/functions'
import { solidMesh, type Solids } from './solids.ts'
import { emptyMeshes, mesh, type Mesh, type MeshOpts, type Vox } from './voxel.ts'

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
  children?: Part[]
}

/** Colour multipliers per material, used to match a distant version to its full model. */
export interface Tint { voxel: number; team: number }
const PLAIN: Tint = { voxel: 1, team: 1 }

export async function writeGlb(root: Part, path: string, tint: Tint = PLAIN): Promise<number> {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(root.name)
  const plain = (name: string) => doc.createMaterial(name).setRoughnessFactor(0.88).setMetallicFactor(0)
  const materials = { voxel: plain('voxel'), team: null as ReturnType<typeof plain> | null }
  const prim = (m: Mesh, team: boolean) => {
    const k = team ? tint.team : tint.voxel
    const wide = m.pos.length / 3 > 65535
    return doc.createPrimitive()
      .setIndices(doc.createAccessor().setArray(wide ? new Uint32Array(m.idx) : new Uint16Array(m.idx)).setBuffer(buffer))
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.pos)).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.nor)).setBuffer(buffer))
      .setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setNormalized(true)
        .setArray(new Uint16Array(m.col.map((c) => Math.round(Math.min(1, c * k) * 65535)))).setBuffer(buffer))
      .setMaterial(team ? (materials.team ??= plain('team')) : materials.voxel)
  }
  let triangles = 0
  const add = (part: Part): Node => {
    const node = doc.createNode(part.name).setTranslation(part.at ?? [0, 0, 0])
    if (part.grids || part.solids) {
      const out = emptyMeshes()
      for (const g of part.grids ?? []) mesh(g.vox, g.opts, out)
      if (part.solids) solidMesh(part.solids, out)
      const gm = doc.createMesh(part.name)
      if (out.voxel.idx.length) gm.addPrimitive(prim(out.voxel, false))
      if (out.team.idx.length) gm.addPrimitive(prim(out.team, true))
      triangles += (out.voxel.idx.length + out.team.idx.length) / 3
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
  await new NodeIO().write(path, doc)
  return triangles
}
