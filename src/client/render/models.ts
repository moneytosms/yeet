// Loads public/models/<name>.glb and its .lod1 and .lod2 versions, flattened into joints with one
// geometry each. Every geometry carries vertex colours and a mask: x marks parts in the
// team colour, y marks parts that glow at night.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CLASSES, WEAPONS } from '../../shared/constants.ts'
import type { ClassId, MapDef, WeaponId } from '../../shared/types.ts'
import { FOE_PARTS, FOE_PARENT } from './foes.ts'
import { standIn, type ModelName } from './standins.ts'
import { unpack } from './unpack.ts'

export interface Joint { name: string; parent: string; pivot: THREE.Vector3; geo: THREE.BufferGeometry | null }
/** Joints in parent-before-child order. The root joint is named ''. */
export type Model = Joint[]
/** Full, lod1 and lod2 of one model. */
export type Lods = [Model, Model, Model]
export type Models = Record<ModelName, Lods>

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[]
/** The silly thing looks different for each class. */
export type GunName = Exclude<WeaponId, 'bonk'> | `bonk_${ClassId}`
export const gunOf = (weapon: WeaponId, cls: ClassId): GunName => weapon === 'bonk' ? `bonk_${cls}` : weapon
export const GUNS = [...(Object.keys(WEAPONS) as WeaponId[]).filter((w) => w !== 'bonk'), ...CLASS_IDS.map((c) => `bonk_${c}` as const)] as GunName[]
/** Models light enough to have no distant versions. */
const SINGLE = new Set<ModelName>(['flag', 'heal_ring'])
/** What to draw while a model has no file yet. */
const ALIAS: Partial<Record<ModelName, ModelName>> = {
  smg: 'rifle', lmg: 'rifle', burst: 'rifle', pistol: 'rifle', duck: 'rocket', blower: 'shotgun',
}

const BODY: [string, string][] = [['body', ''], ['head', 'body'], ['arm_l', 'body'], ['arm_r', 'body'], ['leg_l', ''], ['leg_r', ''], ['shin_l', 'leg_l'], ['shin_r', 'leg_r'],
  ['top', 'head'], ['fore_l', 'arm_l'], ['fore_r', 'arm_r'], ['hand_l', 'fore_l'], ['hand_r', 'fore_r'], ['foot_l', 'shin_l'], ['foot_r', 'shin_r']]
const WHEELS: [string, string][] = [['wheel_fl', ''], ['wheel_fr', ''], ['wheel_rl', ''], ['wheel_rr', '']]
/** Which named nodes matter, as [name, parent], parents first. */
const rigOf = (name: ModelName): [string, string][] =>
  name.startsWith('soldier') ? BODY
    : name === 'buggy' ? [['chassis', ''], ...WHEELS, ['seat_0', ''], ['seat_1', '']]
    : name === 'turret' ? [['head', ''], ['muzzle', 'head']]
    : name === 'vent' ? [['blades', '']]
    : name.startsWith('foe_') ? FOE_PARTS.map((p) => [p, FOE_PARENT[p] ?? ''])
    : name.startsWith('hat_') ? [['hat', '']]
    : name === 'generator' ? [['key', '']]
    : (GUNS as string[]).includes(name) ? [['muzzle', ''], ['hold', '']] : []
/** A detail file that lacks one of these cannot be posed, so it is not used. */
const needsOf = (name: ModelName): string[] =>
  name.startsWith('soldier') ? ['body', 'head', 'arm_l', 'arm_r', 'leg_l', 'leg_r'] : name === 'buggy' ? ['chassis', ...WHEELS.map((w) => w[0])] : name === 'turret' ? ['head'] : []

/** Lamp and signal glass in models made before there was a "glow" material. */
const GLOWING = [0xf4cf96, 0xe2583c, 0xff9a5c, 0xe8a25c, 0xf0b872].map((c) => new THREE.Color(c))
const isGlowing = (r: number, g: number, b: number) => GLOWING.some((c) => Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b) < 0.02)

/** Geometry relative to its joint, with the material colour moved into vertex colours. */
function bake(mesh: THREE.Mesh, mat: THREE.Material, start: number, count: number, pivot: THREE.Vector3): THREE.BufferGeometry {
  const src = mesh.geometry
  const team = mat.name === 'team' ? 1 : 0
  const glow = mat.name.startsWith('glow')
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
      const r = tint.r * (C ? C.getX(s) : 1), g = tint.g * (C ? C.getY(s) : 1), b = tint.b * (C ? C.getZ(s) : 1)
      col.push(r, g, b)
      mask.push(team, glow || (!team && isGlowing(r, g, b)) ? 1 : 0)
    }
    idx.push(d)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('mask', new THREE.Uint8BufferAttribute(mask, 2))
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

const loader = new GLTFLoader()

async function fetchModel(file: string, rig: [string, string][]): Promise<Model | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}models/${file}.glb`)
    // The dev server answers a missing file with the HTML page.
    if (!res.ok || res.headers.get('content-type')?.includes('html')) return null
    return fromScene((await loader.parseAsync(await unpack(res), '')).scene, rig)
  } catch (e) {
    console.warn(`model ${file} failed to load`, e)
    return null
  }
}

/** Every model a map needs: its own props, plus what players carry and drive everywhere. */
export function modelsFor(map: MapDef): ModelName[] {
  return [...new Set<ModelName>([
    ...map.props.map((p) => p.model), ...CLASS_IDS.map((c) => `soldier_${c}` as const), ...GUNS,
    'buggy', 'rocket_shell', 'duck_shell', 'party_bomb', 'turret', 'shield', 'heal_ring', 'hook', 'zip_handle', 'health', 'flag',
    ...(map.pads.length ? ['pad' as const] : []), ...(map.vents.length ? ['vent' as const] : []), ...(map.ziplines.length ? ['zip_post' as const] : []),
  ])]
}

/** What only a mission shows; fetched when one starts. */
export const missionModels = (map: MapDef): ModelName[] =>
  ['foe_nipper', 'foe_gunner', 'foe_roller', 'foe_flyer', 'foe_nest', 'foe_boss', `hat_${map.id}`, 'generator', 'duck_cart', 'mission_key', 'cork_shell', 'egg_shell', 'magma_shell']

/** Loaded models, kept while the map in play needs them. */
export class Library {
  private light = new Map<ModelName, Promise<{ lods: Lods; whole: boolean }>>()
  private whole = new Map<ModelName, Promise<Model>>()

  private full(name: ModelName): Promise<Model> {
    let p = this.whole.get(name)
    if (!p) this.whole.set(name, p = (async () => {
      const alias = ALIAS[name]
      return (await fetchModel(name, rigOf(name))) ?? (alias ? this.full(alias) : fromScene(standIn(name), rigOf(name)))
    })())
    return p
  }

  /** The light detail levels, or the full model where there are none. */
  private first(name: ModelName): Promise<{ lods: Lods; whole: boolean }> {
    let p = this.light.get(name)
    if (!p) this.light.set(name, p = (async () => {
      const usable = (m: Model | null) => (m && needsOf(name).every((n) => joint(m, n).geo) ? m : null)
      const [lod1, lod2] = SINGLE.has(name) ? [null, null] : (await Promise.all([fetchModel(`${name}.lod1`, rigOf(name)), fetchModel(`${name}.lod2`, rigOf(name))])).map(usable)
      if (lod1 && lod2) return { lods: [lod1, lod1, lod2] as Lods, whole: false }
      const base = await this.full(name), alias = ALIAS[name]
      if (alias && base === await this.full(alias)) {
        const { lods } = await this.first(alias)
        return { lods: [base, lods[1], lods[2]] as Lods, whole: true }
      }
      return { lods: [base, lod1 ?? base, lod2 ?? lod1 ?? base] as Lods, whole: true }
    })())
    return p
  }

  /**
   * The light detail levels first, so there is something to show quickly. Until the full
   * models arrive through `full`, lod1 stands in for them. Models not in the list are forgotten.
   */
  async load(names: ModelName[], progress: (done: number) => void): Promise<{ models: Models; full: () => Promise<Models> }> {
    const keep = new Set<ModelName>([...names, ...names.flatMap((n) => ALIAS[n] ?? [])])
    for (const m of [this.light, this.whole]) for (const n of m.keys()) if (!keep.has(n)) m.delete(n)
    let done = 0
    const all = await Promise.all(names.map(async (n) => {
      const got = await this.first(n)
      progress(++done / names.length)
      return got
    }))
    return {
      models: Object.fromEntries(names.map((n, i) => [n, all[i].lods])) as Models,
      full: async () => Object.fromEntries(await Promise.all(names.map(async (n, i) => {
        const { lods, whole } = all[i]
        return [n, whole ? lods : [await this.full(n), lods[1], lods[2]]]
      }))) as Models,
    }
  }
}

export const joint = (m: Model, name: string): Joint => m.find((j) => j.name === name)!

const flats = new WeakMap<Model, Map<string, THREE.BufferGeometry | null>>()
/** The whole model, or the joints that pass, as one rest-pose geometry. `key` names the choice. */
export function flat(model: Model, key = '', keep: (name: string) => boolean = () => true): THREE.BufferGeometry | null {
  let made = flats.get(model)
  if (!made) flats.set(model, (made = new Map()))
  let out = made.get(key)
  if (out === undefined) {
    out = null
    for (const j of model) if (j.geo && keep(j.name)) out = join(out, j.geo.clone().translate(j.pivot.x, j.pivot.y, j.pivot.z))
    made.set(key, out)
  }
  return out
}
