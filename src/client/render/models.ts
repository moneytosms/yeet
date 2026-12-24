// Loads public/models/<name>.glb and flattens each into joints with merged geometry.
// Until a file exists, a box stand-in of the right size is used.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PROPS } from '../../shared/props.ts'
import type { PropId } from '../../shared/types.ts'
import { standIn, type StandName } from './standins.ts'

export interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; team: boolean }
export interface Joint { name: string; parent: string; pivot: THREE.Vector3; parts: Part[] }
/** Joints in parent-before-child order. The root joint is named ''. */
export type Model = Joint[]

export const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true })

/** Which named nodes matter per model, as [name, parent], parents first. */
const RIGS: Partial<Record<StandName, [string, string][]>> = {
  soldier: [['body', ''], ['head', 'body'], ['arm_l', 'body'], ['arm_r', 'body'], ['hand', 'arm_r'], ['leg_l', ''], ['leg_r', '']],
  buggy: [['chassis', ''], ['wheel_fl', ''], ['wheel_fr', ''], ['wheel_rl', ''], ['wheel_rr', ''], ['seat_0', ''], ['seat_1', '']],
  rifle: [['muzzle', '']], shotgun: [['muzzle', '']], sniper: [['muzzle', '']], rocket: [['muzzle', '']],
}

/** Baked geometry relative to its joint, with the material colour moved into vertex colours. */
function bake(mesh: THREE.Mesh, mat: THREE.Material, start: number, count: number, pivot: THREE.Vector3): Part {
  const src = mesh.geometry
  const team = mat.name === 'team'
  const std = mat as THREE.MeshStandardMaterial
  const tint = team || !std.color ? new THREE.Color(1, 1, 1) : std.color
  const index: ArrayLike<number> = src.index ? src.index.array : [...Array(src.attributes.position.count).keys()]
  const end = Math.min(index.length, start + count)
  const remap = new Map<number, number>()
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = []
  if (!src.attributes.normal) src.computeVertexNormals()
  const P = src.attributes.position, N = src.attributes.normal, C = src.attributes.color, U = src.attributes.uv
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
  for (let i = start; i < end; i++) {
    const s = index[i]
    let d = remap.get(s)
    if (d === undefined) {
      d = remap.size
      remap.set(s, d)
      v.fromBufferAttribute(P, s).applyMatrix4(mesh.matrixWorld).sub(pivot)
      pos.push(v.x, v.y, v.z)
      v.fromBufferAttribute(N, s).applyMatrix3(nm).normalize()
      nor.push(v.x, v.y, v.z)
      col.push(tint.r * (C ? C.getX(s) : 1), tint.g * (C ? C.getY(s) : 1), tint.b * (C ? C.getZ(s) : 1))
      if (U) uv.push(U.getX(s), U.getY(s))
    }
    idx.push(d)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  if (std.map && U) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    return { geo, mat: new THREE.MeshLambertMaterial({ map: std.map, vertexColors: true }), team }
  }
  return { geo, mat: solidMat, team }
}

function fromScene(scene: THREE.Object3D, rig: [string, string][]): Model {
  scene.updateMatrixWorld(true)
  const joints: Model = [{ name: '', parent: '', pivot: new THREE.Vector3(), parts: [] }]
  for (const [name, parent] of rig) {
    const node = scene.getObjectByName(name)
    const pivot = node ? node.getWorldPosition(new THREE.Vector3()) : joints.find((j) => j.name === parent)!.pivot.clone()
    joints.push({ name, parent, pivot, parts: [] })
  }
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    let a: THREE.Object3D | null = mesh
    let joint: Joint | undefined
    while (a && !joint) { joint = joints.find((j) => j.name !== '' && j.name === a!.name); a = a.parent }
    joint ??= joints[0]
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const groups = Array.isArray(mesh.material) ? mesh.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }]
    for (const g of groups) joint.parts.push(bake(mesh, mats[g.materialIndex ?? 0], g.start, g.count, joint.pivot))
  })
  // One draw per joint per material kind.
  for (const j of joints) {
    const merged: Part[] = []
    for (const p of j.parts) {
      const same = merged.find((m) => m.mat === p.mat && m.team === p.team)
      if (same) same.geo = mergeGeometries([same.geo, p.geo])!
      else merged.push({ ...p })
    }
    j.parts = merged
  }
  return joints
}

const loader = new GLTFLoader()

async function load(name: StandName): Promise<Model> {
  const rig = RIGS[name] ?? []
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}models/${name}.glb`)
    // The dev server answers a missing file with the HTML page.
    if (res.ok && !res.headers.get('content-type')?.includes('html')) {
      const gltf = await loader.parseAsync(await res.arrayBuffer(), '')
      return fromScene(gltf.scene, rig)
    }
  } catch (e) {
    console.warn(`model ${name} failed to load, using stand-in`, e)
  }
  return fromScene(standIn(name), rig)
}

export const MODEL_NAMES: StandName[] = [
  ...(Object.keys(PROPS) as PropId[]), 'soldier', 'buggy', 'rifle', 'shotgun', 'sniper', 'rocket', 'rocket_shell', 'health', 'flag',
]

export async function loadModels(): Promise<Record<StandName, Model>> {
  const all = await Promise.all(MODEL_NAMES.map(load))
  return Object.fromEntries(MODEL_NAMES.map((n, i) => [n, all[i]])) as Record<StandName, Model>
}

export const joint = (m: Model, name: string): Joint => m.find((j) => j.name === name)!

/** Instanced draw of one set of parts, refilled every frame. */
export class Batch {
  meshes: { mesh: THREE.InstancedMesh; team: boolean }[] = []
  private n = 0
  constructor(scene: THREE.Object3D, parts: Part[], private max: number, shadow = true) {
    for (const p of parts) {
      const mesh = new THREE.InstancedMesh(p.geo, p.mat, max)
      mesh.frustumCulled = false
      mesh.castShadow = shadow
      mesh.receiveShadow = true
      mesh.count = 0
      mesh.visible = false
      // Allocate colours up front so the shader never has to be rebuilt.
      if (p.team) mesh.setColorAt(0, new THREE.Color(1, 1, 1))
      scene.add(mesh)
      this.meshes.push({ mesh, team: p.team })
    }
  }
  begin() { this.n = 0 }
  add(m: THREE.Matrix4, team?: THREE.Color) {
    if (this.n >= this.max) return
    for (const { mesh, team: t } of this.meshes) {
      mesh.setMatrixAt(this.n, m)
      if (t && team) mesh.setColorAt(this.n, team)
    }
    this.n++
  }
  end() {
    for (const { mesh } of this.meshes) {
      mesh.count = this.n
      mesh.visible = this.n > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}

/** The whole model as one rest-pose list of parts, merged per material. */
export function flat(model: Model): Part[] {
  const out: Part[] = []
  for (const j of model) for (const p of j.parts) {
    const geo = p.geo.clone().translate(j.pivot.x, j.pivot.y, j.pivot.z)
    const same = out.find((m) => m.mat === p.mat && m.team === p.team)
    if (same) same.geo = mergeGeometries([same.geo, geo])!
    else out.push({ ...p, geo })
  }
  return out
}
