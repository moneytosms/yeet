// The photo studio behind `npm run art`: the game's own renderer with its camera taken off the rails,
// and soldiers that can be posed by hand. shots.ts says what is in each picture.
import * as THREE from 'three'
import { CLASSES } from '../../src/shared/constants.ts'
import { getMap } from '../../src/shared/maps.ts'
import type { ClassId, GameEvent, MapDef, MapId, Player, Snapshot, WeaponId } from '../../src/shared/types.ts'
import type { GameRenderer } from '../../src/client/render/api.ts'
import { Actors } from '../../src/client/render/actors.ts'
import { CameraRig } from '../../src/client/render/camera.ts'
import { createRenderer } from '../../src/client/render/index.ts'
import { CUPPED, JOINTS, newRig, pose, rig, type Motion, type Pose } from '../../src/client/render/pose.ts'
import { flat, joint, Library, type Model } from '../../src/client/render/models.ts'
import type { ModelName } from '../../src/client/render/standins.ts'
import { floorBelow } from '../../src/client/render/near.ts'
import { paintMaterial } from '../../src/client/render/pool.ts'

/** Right of, above and ahead of the middle of the picture, in metres. Above is from the ground there, or with `sky` from the middle. */
export type At = [right: number, up: number, ahead: number]
export const PAINT = { red: 0xd4503c, teal: 0x1f97a2, green: 0x6f9a4a, cream: 0xe9d8bb, orange: 0xe07b3c, sick: 0x8fb84a, ink: 0x3a4a42 }

export interface Figure {
  cls: ClassId; paint: number; at: At
  /** Counts the height from the middle of the picture instead of the ground below. */
  sky?: boolean
  /** `at` is a place on the map: x, y, z. */
  world?: boolean
  /** 0 looks away from the camera, Math.PI into it. */
  face: number
  /** Leans forward and to the side, round the belly: for whoever is off the ground. */
  tip?: number; roll?: number
  weapon?: WeaponId | null
  /** Metres a second, for the legs. */
  run?: number; phase?: number; air?: boolean; pitch?: number
  pose?: Partial<Pose>
  head?: number; size?: number
}
export interface Thing { model: ModelName; at: At; sky?: boolean; world?: boolean; turn?: [number, number, number]; size?: number; paint?: number }
export interface Shot {
  map: MapId
  /** Middle of the picture, the way the camera looks, and optionally the height to look for the floor from. */
  x: number; z: number; y?: number; yaw: number
  /** Heights count from here instead of from the floor, and people without `sky` stand on whatever is highest. */ base?: number
  eye: At; to: At; fov: number; tilt?: number
  figures?: Figure[]; things?: Thing[]
  /** From one place on the map to another. */ ropes?: [At, At][]
  /** What the game itself draws there. */
  view?(s: Stage): Partial<Snapshot>
  /** Effects, and how many seconds before the picture they go off. */
  events?(s: Stage): [number, GameEvent][]
  /** The shrinking zone's wall, this far ahead, stronger than the game's. */ wall?: number
  rim?: number; /** Metres round the eye with fine detail and shadows. */ focus?: number
}

let held: CameraRig | null = null, stage3d: THREE.Scene | null = null
const setMap = CameraRig.prototype.setMap
CameraRig.prototype.setMap = function (map) { held = this; setMap.call(this, map) }
const actorsMap = Actors.prototype.setMap
Actors.prototype.setMap = function (map) { stage3d = (this as unknown as { scene: THREE.Scene }).scene; actorsMap.call(this, map) }

const RIM = { value: new THREE.Color(0xffe2b8) }
/** The game's paint with light from behind along every edge. */
export function rimPaint(colour: number, rim = RIM): THREE.MeshLambertMaterial {
  const m = paintMaterial({ value: new THREE.Color(colour) }), before = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    s.uniforms.uRim = rim
    s.fragmentShader = 'uniform vec3 uRim;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n { float e = 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ); totalEmissiveRadiance += uRim * pow( e, 3.0 ) * ( 0.35 + 0.65 * smoothstep( -0.2, 0.8, normalize( vNormal ).y ) ) * ( 0.4 + vColor.rgb ); }')
  }
  m.customProgramCacheKey = () => 'paint-rim'
  return m
}

export const STILL: Player = {
  id: 1, name: '', bot: false, team: 0, cls: 'trooper', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false,
  hook: null, zip: null, hookWait: 0, abilityWait: 0, hp: 100, alive: true, weapon: 'rifle', guns: ['rifle', 'pistol'], ammo: {}, reloading: false, reload: 0, vehicle: null, seat: 0,
  kills: 0, deaths: 0, score: 0, lastSeq: 0,
}
const MIDDLE = 0.95

/** One soldier, posed. Stands on the origin facing -Z. */
export function sculpt(f: Omit<Figure, 'at'>, model: Model, gun: Model | null, mat: THREE.Material): THREE.Group {
  const root = new THREE.Group(), joints = newRig()
  const who: Player = { ...STILL, cls: f.cls, weapon: f.weapon ?? CLASSES[f.cls].guns[0], vel: { x: 0, y: 0, z: -(f.run ?? 0) }, grounded: !f.air }
  const motion: Motion = { phase: f.phase ?? 0, recoil: 0, flinch: 0, airborne: f.air ? 0.35 : 0, land: 0 }
  const P: Pose = { ...pose(who, motion, 0, f.pitch ?? 0, false, 0.4), ...f.pose }
  joints.root.makeTranslation(0, -P.drop, 0)
  rig(joints, model, P, 0, gun ? (joint(gun, 'hold').pivot.lengthSq() ? joint(gun, 'hold').pivot : CUPPED) : CUPPED, f.head ?? 1)
  for (const j of model) if (j.geo) {
    const mesh = new THREE.Mesh(j.geo, mat)
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(j.name && (JOINTS as readonly string[]).includes(j.name) ? joints[j.name as 'body'] : joints.root)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  const geo = gun && flat(gun)
  if (geo) {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(joints.gun)
    mesh.castShadow = true
    root.add(mesh)
  }
  return root
}

const library = new Library()
const models = new Map<string, Model>()
export async function fetchModels(names: ModelName[]): Promise<void> {
  const need = [...new Set(names)].filter((n) => !models.has(n))
  if (!need.length) return
  const got = await (await library.load(need, () => {})).full()
  for (const n of need) models.set(n, got[n][0])
}
export const modelOf = (name: ModelName) => models.get(name)!

/** A tall striped curtain of light, seen from inside. */
function ring(radius: number): THREE.Mesh {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = 8; c.height = 512
  const fade = g.createLinearGradient(0, 512, 0, 0)
  fade.addColorStop(0, 'rgb(255 196 120 / .95)'); fade.addColorStop(0.1, 'rgb(240 84 44 / .88)'); fade.addColorStop(0.55, 'rgb(214 52 30 / .68)'); fade.addColorStop(1, 'rgb(190 40 30 / 0)')
  g.fillStyle = fade
  g.fillRect(0, 0, 8, 512)
  g.globalCompositeOperation = 'source-atop'
  g.fillStyle = 'rgb(255 214 150 / .4)'
  for (let y = 40; y < 512; y += 52) g.fillRect(0, y, 8, 9)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 15, 96, 1, true).translate(0, 7.5, 0), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
}

export class Stage {
  private made: THREE.Object3D[] = []
  shot!: Shot
  base = 0
  private constructor(readonly map: MapDef, private renderer: GameRenderer) {}

  static async open(canvas: HTMLCanvasElement, id: MapId): Promise<Stage> {
    const map = getMap(id), renderer = await createRenderer(canvas, map)
    renderer.setQuality('high')
    renderer.reduceMotion = true
    await renderer.ready
    return new Stage(map, renderer)
  }

  /** A place in the picture, as a place on the map. */
  spot([right, up, ahead]: At, sky = false): THREE.Vector3 {
    const { x, z, yaw } = this.shot, px = x - Math.sin(yaw) * ahead + Math.cos(yaw) * right, pz = z - Math.cos(yaw) * ahead - Math.sin(yaw) * right
    return new THREE.Vector3(px, (sky ? this.base : floorBelow(this.map, px, this.shot.base === undefined ? this.base + 3 : 500, pz)) + up, pz)
  }

  private place = (o: { at: At; sky?: boolean; world?: boolean }) => o.world ? new THREE.Vector3(...o.at) : this.spot(o.at, o.sky)

  async take(shot: Shot): Promise<void> {
    this.shot = shot
    const scene = stage3d!, cam = held!.camera
    for (const o of this.made) scene.remove(o)
    this.made = []
    this.base = shot.base ?? floorBelow(this.map, shot.x, shot.y ?? 500, shot.z)
    RIM.value.set(shot.rim ?? 0xffe2b8)
    const figures = shot.figures ?? [], things = shot.things ?? []
    await fetchModels([...figures.flatMap((f) => [`soldier_${f.cls}` as ModelName, ...(f.weapon === null ? [] : [f.weapon ?? CLASSES[f.cls].guns[0]] as ModelName[])]), ...things.map((t) => t.model)])
    for (const f of figures) {
      const g = sculpt(f, modelOf(`soldier_${f.cls}` as ModelName), f.weapon === null ? null : modelOf((f.weapon ?? CLASSES[f.cls].guns[0]) as ModelName), rimPaint(f.paint))
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(f.tip ?? 0, shot.yaw + f.face, f.roll ?? 0, 'YXZ')), size = f.size ?? 1
      const mid = new THREE.Vector3(0, MIDDLE * size, 0).applyQuaternion(q)
      g.quaternion.copy(q)
      g.scale.setScalar(size)
      g.position.copy(this.place(f)).add(new THREE.Vector3(0, MIDDLE * size, 0)).sub(mid)
      scene.add(g)
      this.made.push(g)
    }
    for (const t of things) {
      const mesh = new THREE.Mesh(flat(modelOf(t.model))!, rimPaint(t.paint ?? 0xffffff))
      mesh.position.copy(this.place(t))
      mesh.rotation.set(t.turn?.[0] ?? 0, shot.yaw + (t.turn?.[1] ?? 0), t.turn?.[2] ?? 0, 'YXZ')
      mesh.scale.setScalar(t.size ?? 1)
      mesh.castShadow = mesh.receiveShadow = true
      scene.add(mesh)
      this.made.push(mesh)
    }
    for (const [a, b] of shot.ropes ?? []) {
      const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), mid = p.clone().lerp(q, 0.55).add(new THREE.Vector3(0, -p.distanceTo(q) * 0.04, 0))
      const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p, mid, q), 24, 0.055, 7), rimPaint(0xe9c48f))
      rope.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(rope.geometry.attributes.position.count * 3).fill(0.4), 3))
      rope.castShadow = true
      scene.add(rope); this.made.push(rope)
    }
    if (shot.wall !== undefined) { const w = ring(26); w.position.copy(this.spot([0, -2, shot.wall - 26], true)); scene.add(w); this.made.push(w) }
    const eye = this.spot(shot.eye, true), to = this.spot(shot.to, true)
    cam.fov = shot.fov
    cam.position.copy(eye)
    cam.up.set(0, 1, 0)
    cam.lookAt(to)
    if (shot.tilt) cam.rotateZ(shot.tilt)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    held!.focus.copy(this.spot([0, 0, shot.focus ?? 2], true))
    held!.subject.copy(eye)
    const view: Snapshot = {
      tick: 60, mapId: this.map.id, mode: 'ffa', phase: 'playing', timeLeft: 300, teamScores: [0, 0, 0], winner: null, players: [], vehicles: [], projectiles: [], pickups: [],
      gadgets: [], foes: [], build: false, length: 'normal', pieces: [], chaos: null, objective: {}, ...shot.view?.(this),
    }
    const dt = 1 / 30, long = 1.4, events = shot.events?.(this) ?? []
    const draw = (e: GameEvent[]) => { this.renderer.events(e, -1); this.renderer.frame(view, -1, { mode: 'third', yaw: 0, pitch: 0, aiming: false }, dt) }
    draw([])
    // The ducks of a mission are only fetched once one is on.
    await this.renderer.ready
    for (let left = long; left > 0; left -= dt) draw(events.filter(([at]) => at <= left && at > left - dt).map(([, e]) => e))
  }
}
