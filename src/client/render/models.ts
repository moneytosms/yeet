// Loads public/models/<name>.glb and its .lod1 and .lod2 versions, flattened into joints with one
// geometry each. Every geometry carries vertex colours and a "team" mask.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PROPS } from '../../shared/props.ts'
import type { PropId, WeaponId } from '../../shared/types.ts'
import type { Level } from './lod.ts'
import { standIn, type StandName } from './standins.ts'

export interface Joint { name: string; parent: string; pivot: THREE.Vector3; geo: THREE.BufferGeometry | null }
/** Joints in parent-before-child order. The root joint is named ''. */
export type Model = Joint[]
/** Models light enough to have no distant versions. */
const SINGLE = new Set(['health', 'flag'])
/** Full, lod1 and lod2 of every model. */
export type Models = Record<StandName, [Model, Model, Model]>

/** Which named nodes matter per model, as [name, parent], parents first. */
const RIGS: Partial<Record<StandName, [string, string][]>> = {
  soldier: [['body', ''], ['head', 'body'], ['arm_l', 'body'], ['arm_r', 'body'], ['hand', 'arm_r'], ['leg_l', ''], ['leg_r', '']],
  buggy: [['chassis', ''], ['wheel_fl', ''], ['wheel_fr', ''], ['wheel_rl', ''], ['wheel_rr', ''], ['seat_0', ''], ['seat_1', '']],
  rifle: [['muzzle', '']], shotgun: [['muzzle', '']], sniper: [['muzzle', '']], rocket: [['muzzle', '']],
}
/** A detail file that lacks one of these cannot be posed, so it is not used. */
const NEEDS: Partial<Record<StandName, string[]>> = {
  soldier: ['body', 'head', 'arm_l', 'arm_r', 'leg_l', 'leg_r'],
  buggy: ['chassis', 'wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'],
}

/** Geometry relative to its joint, with the material colour moved into vertex colours. */
function bake(mesh: THREE.Mesh, mat: THREE.Material, start: number, count: number, pivot: THREE.Vector3): THREE.BufferGeometry {
  const src = mesh.geometry
  const team = mat.name === 'team' ? 1 : 0
  const tint = (!team && (mat as THREE.MeshStandardMaterial).color) || new THREE.Color(1, 1, 1)
  const index: ArrayLike<number> = src.index ? src.index.array : [...Array(src.attributes.position.count).keys()]
  const end = Math.min(index.length, start + count)
  const remap = new Map<number, number>()
  const pos: number[] = [], nor: number[] = [], col: number[] = [], mask: number[] = [], idx: number[] = []
  if (!src.attributes.normal) src.computeVertexNormals()
  const P = src.attributes.position, N = src.attributes.normal, C = src.attributes.color
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
  for (let i = start; i < end; i++) {
    const s = index[i]
    let d = remap.get(s)
    if (d === undefined) {
      remap.set(s, (d = remap.size))
      v.fromBufferAttribute(P, s).applyMatrix4(mesh.matrixWorld).sub(pivot)
      pos.push(v.x, v.y, v.z)
      v.fromBufferAttribute(N, s).applyMatrix3(nm).normalize()
      nor.push(v.x, v.y, v.z)
      col.push(tint.r * (C ? C.getX(s) : 1), tint.g * (C ? C.getY(s) : 1), tint.b * (C ? C.getZ(s) : 1))
      mask.push(team)
    }
    idx.push(d)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('team', new THREE.Float32BufferAttribute(mask, 1))
  geo.setIndex(idx)
  return geo
}

const join = (a: THREE.BufferGeometry | null, b: THREE.BufferGeometry) => (a ? mergeGeometries([a, b])! : b)

function fromScene(scene: THREE.Object3D, rig: [string, string][]): Model {
  scene.updateMatrixWorld(true)
  const joints: Model = [{ name: '', parent: '', pivot: new THREE.Vector3(), geo: null }]
  for (const [name, parent] of rig) {
    const node = scene.getObjectByName(name)
    const pivot = node ? node.getWorldPosition(new THREE.Vector3()) : joints.find((j) => j.name === parent)!.pivot.clone()
    joints.push({ name, parent, pivot, geo: null })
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
    for (const g of groups) joint.geo = join(joint.geo, bake(mesh, mats[g.materialIndex ?? 0], g.start, g.count, joint.pivot))
  })
  return joints
}

/** Guns without a model of their own borrow one. */
export const GUN_MODEL: Record<WeaponId, StandName> = {
  rifle: 'rifle', smg: 'rifle', lmg: 'rifle', burst: 'rifle', pistol: 'rifle', shotgun: 'shotgun', sniper: 'sniper', rocket: 'rocket', duck: 'rocket', blower: 'shotgun',
}

const loader = new GLTFLoader()

async function fetchModel(file: string, rig: [string, string][]): Promise<Model | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}models/${file}.glb`)
    // The dev server answers a missing file with the HTML page.
    if (!res.ok || res.headers.get('content-type')?.includes('html')) return null
    return fromScene((await loader.parseAsync(await res.arrayBuffer(), '')).scene, rig)
  } catch (e) {
    console.warn(`model ${file} failed to load`, e)
    return null
  }
}

const fetchFull = async (name: StandName) => (await fetchModel(name, RIGS[name] ?? [])) ?? fromScene(standIn(name), RIGS[name] ?? [])

export const MODEL_NAMES: StandName[] = [
  ...(Object.keys(PROPS) as PropId[]), 'soldier', 'buggy', 'rifle', 'shotgun', 'sniper', 'rocket', 'rocket_shell', 'health', 'flag',
]

/**
 * The light detail levels first, so there is something to show quickly. Until the full
 * models arrive through `full`, lod1 stands in for them.
 */
export async function loadModels(progress: (done: number) => void = () => {}): Promise<{ models: Models; full: () => Promise<Models> }> {
  let done = 0
  const loaded = new Set<StandName>()
  const all = await Promise.all(MODEL_NAMES.map(async (name): Promise<[Model, Model, Model]> => {
    const rig = RIGS[name] ?? []
    const usable = (m: Model | null) => (m && (NEEDS[name] ?? []).every((n) => joint(m, n).geo) ? m : null)
    let [lod1, lod2] = SINGLE.has(name) ? [] : (await Promise.all([fetchModel(`${name}.lod1`, rig), fetchModel(`${name}.lod2`, rig)])).map(usable)
    let base = lod1
    if (!lod1 || !lod2) {
      // No light version on disk: the full model has to do.
      base = await fetchFull(name)
      lod1 ??= base
      lod2 ??= lod1
      loaded.add(name)
    }
    progress(++done / MODEL_NAMES.length)
    return [base!, lod1, lod2]
  }))
  const models = Object.fromEntries(MODEL_NAMES.map((n, i) => [n, all[i]])) as Models
  return {
    models,
    full: async () => {
      const out = { ...models }
      await Promise.all(MODEL_NAMES.filter((n) => !loaded.has(n)).map(async (n) => { out[n] = [await fetchFull(n), models[n][1], models[n][2]] }))
      return out
    },
  }
}

export const joint = (m: Model, name: string): Joint => m.find((j) => j.name === name)!

/** The whole model, or the named joints of it, as one rest-pose geometry. */
export function flat(model: Model, keep: (name: string) => boolean = () => true): THREE.BufferGeometry | null {
  let out: THREE.BufferGeometry | null = null
  for (const j of model) if (j.geo && keep(j.name)) out = join(out, j.geo.clone().translate(j.pivot.x, j.pivot.y, j.pivot.z))
  return out
}

export type { Level }
