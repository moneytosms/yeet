// Single things on nothing: classes, guns, gadgets and the logo, lit like a studio.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { ClassId, WeaponId } from '../../src/shared/types.ts'
import { CLASSES } from '../../src/shared/constants.ts'
import { flat, type GunName } from '../../src/client/render/models.ts'
import type { ModelName } from '../../src/client/render/standins.ts'
import type { Pose } from '../../src/client/render/pose.ts'
import { fetchModels, modelOf, PAINT, rimPaint, sculpt } from './studio.ts'

const { PI } = Math
function studio(canvas: HTMLCanvasElement, key = 3.2) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
  gl.setSize(innerWidth, innerHeight, false)
  gl.toneMapping = THREE.ACESFilmicToneMapping
  gl.toneMappingExposure = 1.05
  gl.shadowMap.enabled = true
  gl.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffe0b4, key), rim = new THREE.DirectionalLight(0x9fe4dc, 2.6)
  scene.add(new THREE.HemisphereLight(0xe4f2ee, 0x9a7150, 1.5), sun, rim)
  sun.position.set(-3.5, 5, 5)
  rim.position.set(4, 3, -5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.02
  sun.shadow.radius = 3
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, far: 20 })
  return { gl, scene, sun }
}
/** Looks at everything from this way, as close as it fits. `room` is the share left empty. */
function frame(o: THREE.Object3D, dir: THREE.Vector3, fov: number, room: number) {
  const cam = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.05, 60), box = new THREE.Box3().setFromObject(o, true), c = box.getCenter(new THREE.Vector3())
  cam.position.copy(c).addScaledVector(dir.normalize(), 12)
  cam.lookAt(c)
  cam.updateMatrixWorld()
  // Its outline as seen from there, then the lens is moved and narrowed to it.
  let [l, r, b, t] = [Infinity, -Infinity, Infinity, -Infinity]
  const v = new THREE.Vector3()
  o.traverse((m) => {
    const mesh = m as THREE.Mesh, p = mesh.geometry?.attributes.position
    if (p && !mesh.userData.loose) for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(cam.matrixWorldInverse); const x = v.x / -v.z, y = v.y / -v.z; l = Math.min(l, x); r = Math.max(r, x); b = Math.min(b, y); t = Math.max(t, y) }
  })
  const a = innerWidth / innerHeight, half = Math.max((t - b) / 2, (r - l) / 2 / a) / (1 - room), x = (l + r) / 2, y = (t + b) / 2, n = cam.near
  cam.projectionMatrix.makePerspective((x - half * a) * n, (x + half * a) * n, (y + half) * n, (y - half) * n, n, cam.far)
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  return cam
}

interface Look { paint: number; face: number; from: [number, number, number]; pose: Partial<Pose>; tip?: number; roll?: number }
const CLASS: Record<ClassId, Look> = {
  // Gun on the shoulder, one hand waving you over.
  trooper: { paint: PAINT.red, face: PI + 0.35, from: [0, 0.02, 1], pose: { at: [0.34, 0.42, -0.2], turn: [1.05, 0.25, 0.1], on_l: 0, left: [-0.62, 0.72, -0.28], body: [0, 0.15, 0.06], head: [0.06, -0.3, -0.1], leg_l: [0.15, 0, -0.2], leg_r: [-0.1, 0, 0.2] } },
  scout: { paint: PAINT.teal, face: PI - 0.55, from: [0, -0.05, 1], tip: 0.12, pose: { leg_l: [1.05, 0, -0.1], knee_l: 1.3, leg_r: [-0.35, 0, 0.1], knee_r: 0.5, foot_r: -0.5, body: [-0.18, 0.2, 0], head: [0.15, 0.35, 0.08], at: [0.16, 0.36, -0.36], turn: [0.35, 0.5, 0], on_l: 0, left: [-0.6, 0.35, 0.3] } },
  // Rifle upright beside him like a walking stick, chin up.
  sniper: { paint: PAINT.green, face: PI + 0.45, from: [0, 0, 1], pose: { at: [0.36, 0.22, -0.28], turn: [1.4, 0.4, 0], on_l: 0, left: [-0.42, 0.1, -0.05], body: [0.04, 0.1, 0], head: [0.14, -0.35, 0.05], leg_l: [0.05, 0, -0.16], leg_r: [0, 0, 0.2] } },
  heavy: { paint: PAINT.red, face: PI - 0.4, from: [0, -0.08, 1], pose: { at: [0.2, 0.2, -0.36], turn: [0.12, 0.75, 0], body: [0.08, 0.1, 0.05], head: [-0.06, 0.25, 0.1], leg_l: [0.25, 0, -0.3], leg_r: [-0.1, 0, 0.32], drop: 0.05 } },
  engineer: { paint: PAINT.orange, face: PI + 0.3, from: [0, 0.03, 1], pose: { at: [0.44, 0.34, -0.3], turn: [1.1, 0.2, -0.45], on_l: 0, left: [-0.46, 0.06, -0.12], body: [0, -0.1, -0.1], head: [0, -0.15, 0.24], leg_l: [0.3, 0, -0.22], knee_l: 0.4, leg_r: [0, 0, 0.12] } },
  medic: { paint: PAINT.teal, face: PI - 0.3, from: [0, 0, 1], pose: { at: [0.24, 0.2, -0.3], turn: [0.3, 0.65, 0], on_l: 0, left: [-0.5, 1.02, -0.1], body: [0.05, 0, -0.1], head: [0.12, 0.2, -0.14], leg_l: [0.1, 0, -0.22], leg_r: [0.55, 0, 0.12], knee_r: 0.9 } },
}
export async function portrait(canvas: HTMLCanvasElement, cls: ClassId) {
  const weapon = CLASSES[cls].guns[0], look = CLASS[cls], { gl, scene } = studio(canvas)
  await fetchModels([`soldier_${cls}`, weapon])
  const g = sculpt({ cls, paint: look.paint, face: 0, pose: look.pose }, modelOf(`soldier_${cls}`), modelOf(weapon), rimPaint(look.paint, { value: new THREE.Color(0xffd9a8).multiplyScalar(1.3) }))
  g.rotation.set(look.tip ?? 0, look.face, look.roll ?? 0, 'YXZ')
  scene.add(g)
  scene.updateMatrixWorld(true)
  gl.render(scene, frame(g, new THREE.Vector3(...look.from), 24, 0.04))
}

export async function gun(canvas: HTMLCanvasElement, id: GunName) {
  const { gl, scene } = studio(canvas, 3.6)
  await fetchModels([id])
  const g = new THREE.Mesh(flat(modelOf(id))!, rimPaint(0xffffff))
  g.castShadow = g.receiveShadow = true
  g.rotation.set(0, PI / 2 + 0.55, 0)
  const tilt = new THREE.Group().add(g)
  // What is held upright lies down for its picture.
  if (id.startsWith('bonk_')) g.rotation.set(0, id === 'bonk_engineer' || id === 'bonk_heavy' ? 0 : id === 'bonk_medic' ? 0.35 : PI + 0.45, 0)
  tilt.rotation.z = id.startsWith('bonk_') ? -1.25 : id === 'claws' ? 0 : 0.1
  scene.add(tilt)
  scene.updateMatrixWorld(true)
  gl.render(scene, frame(tilt, new THREE.Vector3(0, 0.28, 1), 24, 0.06))
}

const GADGET: Partial<Record<ClassId, [ModelName, number]>> = { trooper: ['party_bomb', 0.5], heavy: ['shield', PI + 0.5], engineer: ['turret', PI - 0.6], medic: ['heal_ring', 0.4] }
export async function ability(canvas: HTMLCanvasElement, cls: ClassId) {
  const { gl, scene } = studio(canvas, 3.6), g = new THREE.Group(), kind = GADGET[cls]
  if (kind) {
    await fetchModels([kind[0]])
    const m = new THREE.Mesh(flat(modelOf(kind[0]))!, rimPaint(PAINT.teal))
    m.castShadow = m.receiveShadow = true
    m.rotation.y = kind[1]
    g.add(m)
    // The healing field is only a ring on the ground: smaller, with what it does in the middle.
    if (cls === 'medic') {
      await fetchModels(['health'])
      const kit = new THREE.Mesh(flat(modelOf('health'))!, rimPaint(0xffffff)), size = new THREE.Box3().setFromObject(kit).getSize(new THREE.Vector3()).x, ring = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).x
      m.scale.set(1, 5, 1)
      kit.scale.setScalar((ring * 0.5) / size)
      kit.position.y = ring * 0.08
      kit.rotation.y = 0.5
      kit.castShadow = kit.receiveShadow = true
      g.add(kit)
    }
  } else {
    // The scout is off, and the sniper's decoy is the sniper.
    await fetchModels([`soldier_${cls}`])
    const dash = cls === 'scout', m = sculpt({ cls, paint: dash ? PAINT.teal : PAINT.cream, face: 0, weapon: null, run: dash ? 9 : 0, phase: 1, pose: dash ? { on_l: 0, on_r: 0, left: [-0.3, 0.45, 0.45], right: [0.3, 0.5, -0.5] } : { on_l: 0, on_r: 0, left: [-0.72, 0.46, 0], right: [0.72, 0.46, 0] } }, modelOf(`soldier_${cls}`), null, rimPaint(dash ? PAINT.teal : PAINT.cream))
    m.rotation.set(dash ? -0.3 : 0, dash ? PI / 2 + 0.5 : PI + 0.3, 0, 'YXZ')
    g.add(m)
  }
  scene.add(g)
  scene.updateMatrixWorld(true)
  gl.render(scene, frame(g, new THREE.Vector3(0, 0.42, 1), 24, 0.05))
}

// ---------- logo ----------

const outline = (points: [number, number][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, -y)))
const E: [number, number][] = [[4, 8], [79, 8], [77, 31], [34, 31], [33, 43], [69, 43], [67, 63], [32, 63], [31, 76], [79, 76], [77, 99], [4, 99]]
const LETTERS: { points: [number, number][]; at: [number, number, number]; turn: [number, number, number]; size: number; face: number; side: number }[] = [
  { points: [[4, 8], [38, 8], [52, 40], [68, 8], [102, 8], [67, 66], [67, 99], [35, 99], [35, 66]], at: [-212, 36, 0], turn: [0, 0.16, -0.07], size: 1.05, face: 0xf0e2c6, side: 0x1f5b57 },
  { points: E, at: [-103, 42, 4], turn: [0, 0.1, 0.02], size: 1.05, face: 0xf0e2c6, side: 0x1f5b57 },
  { points: E, at: [-12, 55, 10], turn: [0, 0.02, 0.09], size: 1.08, face: 0xf0e2c6, side: 0x1f5b57 },
  { points: [[0, 8], [92, 8], [90, 36], [61, 36], [61, 99], [30, 99], [30, 36], [0, 36]], at: [96, 98, 46], turn: [-0.1, -0.18, -0.3], size: 1.22, face: 0xd4503c, side: 0x7c2c20 },
]
/** Thick paint on wood: brush marks, and bare patches along the edges. */
function chipped(face: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'), n = (c.width = c.height = 512), g = c.getContext('2d')!
  g.fillStyle = `#${face.toString(16).padStart(6, '0')}`
  g.fillRect(0, 0, n, n)
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < 0.5 ? 'rgb(255 250 235 / .05)' : 'rgb(60 30 10 / .045)'; g.fillRect(rnd() * n, rnd() * n, 60 + rnd() * 160, 1 + rnd() * 3) }
  for (let i = 0; i < 26; i++) {
    const x = rnd() * n, y = rnd() * n, r = 1.5 + rnd() ** 4 * 11
    for (const [grow, colour] of [[1.3, 'rgb(40 24 14 / .28)'], [1, '#8d6240']] as const) {
      g.fillStyle = colour
      g.beginPath()
      for (let k = 0; k < 9; k++) { const a = (k / 9) * PI * 2, d = r * grow * (0.6 + 0.6 * Math.abs(Math.sin(k * 3.1 + i))); g.lineTo(x + Math.cos(a) * d * 2.6, y + Math.sin(a) * d * 0.7) }
      g.fill()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / 110, 1 / 110)
  t.anisotropy = 8
  return t
}
export async function logo(canvas: HTMLCanvasElement) {
  const { gl, scene, sun } = studio(canvas, 3), all = new THREE.Group()
  scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture
  gl.toneMapping = THREE.NeutralToneMapping
  gl.toneMappingExposure = 0.82
  scene.environmentIntensity = 0.4
  sun.position.set(-3, 5, 6)
  const ink = new THREE.MeshBasicMaterial({ color: 0x17261f, side: THREE.BackSide })
  for (const l of LETTERS) {
    const shape = outline(l.points), geo = new THREE.ExtrudeGeometry(shape, { depth: 30, bevelEnabled: true, bevelThickness: 7, bevelSize: 4.5, bevelSegments: 4, curveSegments: 4 }), letter = new THREE.Group()
    const skin = [new THREE.MeshStandardMaterial({ map: chipped(l.face), roughness: 0.55 }), new THREE.MeshStandardMaterial({ map: chipped(l.side), roughness: 0.6 })], m = new THREE.Mesh(geo, skin)
    m.castShadow = m.receiveShadow = true
    // A dark line round everything, so that it reads on any background.
    const line = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 34, bevelEnabled: true, bevelThickness: 10, bevelSize: 8, bevelSegments: 2 }), ink)
    line.position.z = -4
    letter.add(m, line)
    letter.position.set(...l.at)
    letter.rotation.set(...l.turn)
    letter.scale.setScalar(l.size)
    all.add(letter)
  }
  await fetchModels(['duck_shell'])
  const duck = new THREE.Mesh(flat(modelOf('duck_shell'))!, rimPaint(0xffffff)), box = new THREE.Box3().setFromObject(duck), k = 74 / (box.max.y - box.min.y)
  duck.scale.setScalar(k)
  duck.position.set(170, 80 - box.min.y * k, 78)
  duck.rotation.set(0.1, PI - 0.7, -0.3)
  duck.castShadow = true
  all.add(duck)
  all.scale.setScalar(0.01)
  scene.add(all)
  scene.updateMatrixWorld(true)
  gl.render(scene, frame(all, new THREE.Vector3(-0.06, -0.1, 1), 24, 0.05))
  // One dark line round the whole sign, duck included: its shadow in ink, drawn all the way round.
  const flatOut = (tint?: string) => { const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = canvas.width; c.height = canvas.height; g.drawImage(canvas, 0, 0); if (tint) { g.globalCompositeOperation = 'source-in'; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height) } return c }
  const shape = flatOut('#17261f'), top = document.createElement('canvas'), g = top.getContext('2d')!
  top.width = canvas.width
  top.height = canvas.height
  for (let r = 3; r <= 9; r += 3) for (let k = 0; k < 40; k++) g.drawImage(shape, Math.cos((k / 40) * PI * 2) * r, Math.sin((k / 40) * PI * 2) * r)
  g.drawImage(canvas, 0, 0)
  top.style.cssText = canvas.style.cssText
  canvas.replaceWith(top)
}
