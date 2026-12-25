// The gun and gloved hands in first person: a finer model than the world's, with moving pieces.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { PLAYER, RELOAD, SWING, WEAPONS } from '../../shared/constants.ts'
import { reloadSeconds, SWITCH_SECONDS } from '../../shared/trigger.ts'
import type { ClassId, MapLook, Player, WeaponId } from '../../shared/types.ts'
import { colourOf } from './actors.ts'
import type { CameraState } from './api.ts'
import { FLASH_SECONDS, flashCard } from './gunfire.ts'
import { flat, gunOf, GUNS, joint, type GunName, type Models } from './models.ts'
import { GLOW } from './pool.ts'
import { bounce, sunTint } from './world.ts'
import { unpack } from './unpack.ts'

/** Metal and gloss per vertex, and which vertices take the class's glove colour. */
const PIECES = ['bolt', 'mag', 'right', 'left'] as const, POINTS = ['muzzle', 'sight', 'hold'] as const
type Point = (typeof POINTS)[number]
interface Gun { group: THREE.Group; pieces: Partial<Record<(typeof PIECES)[number], THREE.Object3D>>; rest: Map<THREE.Object3D, THREE.Vector3>; at: Record<Point, THREE.Vector3>; fine: boolean }

/**
 * Where the grip sits from the hip, how far the sight is from the eye when raised, how far the bolt kicks back, size of the flash.
 * Each shot throws the gun `back` (metres), `rise` and `roll` (radians); `stiff` is how fast it comes home.
 */
interface Feel { hip: [number, number, number]; relief: number; bolt: number; flash: number; back: number; rise: number; roll: number; stiff: number }
const FEEL: Record<WeaponId, Feel> = {
  rifle: { hip: [0.2, -0.235, -0.5], relief: 0.15, bolt: 0.05, flash: 0.34, back: 0.026, rise: 0.03, roll: 0.02, stiff: 26 },
  smg: { hip: [0.19, -0.225, -0.5], relief: 0.14, bolt: 0.035, flash: 0.22, back: 0.016, rise: 0.016, roll: 0.026, stiff: 34 },
  lmg: { hip: [0.215, -0.26, -0.5], relief: 0.15, bolt: 0.04, flash: 0.42, back: 0.032, rise: 0.022, roll: 0.03, stiff: 21 },
  burst: { hip: [0.2, -0.25, -0.52], relief: 0.22, bolt: 0.045, flash: 0.32, back: 0.022, rise: 0.026, roll: 0.012, stiff: 30 },
  shotgun: { hip: [0.2, -0.235, -0.5], relief: 0.28, bolt: 0.1, flash: 0.6, back: 0.085, rise: 0.15, roll: 0.05, stiff: 15 },
  sniper: { hip: [0.21, -0.26, -0.5], relief: 0.12, bolt: 0.08, flash: 0.55, back: 0.1, rise: 0.13, roll: 0.03, stiff: 13 },
  pistol: { hip: [0.17, -0.2, -0.6], relief: 0.44, bolt: 0.035, flash: 0.3, back: 0.035, rise: 0.12, roll: 0.03, stiff: 25 },
  rocket: { hip: [0.22, -0.27, -0.5], relief: 0.28, bolt: 0, flash: 0.7, back: 0.1, rise: 0.12, roll: 0.05, stiff: 13 },
  duck: { hip: [0.21, -0.26, -0.5], relief: 0.32, bolt: 0, flash: 0.45, back: 0.08, rise: 0.12, roll: 0.06, stiff: 15 },
  blower: { hip: [0.22, -0.3, -0.56], relief: 0.32, bolt: 0, flash: 0, back: 0.09, rise: 0.1, roll: 0.06, stiff: 14 },
  claws: { hip: [0.22, -0.22, -0.52], relief: 0.4, bolt: 0, flash: 0, back: 0, rise: 0, roll: 0, stiff: 20 },
  bonk: { hip: [0.24, -0.3, -0.56], relief: 0.4, bolt: 0, flash: 0, back: 0, rise: 0, roll: 0, stiff: 20 },
}
/** Seconds to raise the sight. */
const RAISE = 0.15

/** A value that swings back home, a little past it: `soft` 1 stops dead, less bounces. */
class Spring {
  at = 0
  private speed = 0
  constructor(private soft = 0.62) {}
  /** Throws it so that it gets about this far out. */
  hit(far: number, stiff: number) { this.speed += far * stiff * 1.9 }
  update(home: number, stiff: number, dt: number) {
    // Small steps: a slow picture must not make it explode.
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n
    for (let i = 0; i < n; i++) {
      this.speed += ((home - this.at) * stiff * stiff - this.speed * 2 * this.soft * stiff) * h
      this.at += this.speed * h
    }
    return this.at
  }
}
const GLOVES: Record<ClassId, number> = { trooper: 0x5d6148, scout: 0xa8683f, sniper: 0x54663f, heavy: 0x5b544c, engineer: 0xb5603c, medic: 0xd9d2c0 }
const DOTS: WeaponId[] = ['rifle', 'lmg']

/** One geometry with position, normal, colour, mask (team, glow) and finish (roughness, metal, glove). */
function bake(parts: THREE.Mesh[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], mask: number[] = [], fin: number[] = [], idx: number[] = []
  const v = new THREE.Vector3()
  for (const m of parts) {
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, mat = m.material as THREE.MeshStandardMaterial, base = pos.length / 3
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i))
      v.fromBufferAttribute(N, i).normalize()
      nor.push(v.x, v.y, v.z)
      col.push(C.getX(i), C.getY(i), C.getZ(i))
      mask.push(mat.name === 'team' ? 1 : 0, mat.name.startsWith('glow') ? 1 : 0)
      fin.push(mat.roughness, mat.metalness, mat.name === 'glove' ? 1 : 0)
    }
    for (let i = 0; i < g.index!.count; i++) idx.push(base + g.index!.getX(i))
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  out.setAttribute('mask', new THREE.Uint8BufferAttribute(mask, 2))
  out.setAttribute('finish', new THREE.Float32BufferAttribute(fin, 3))
  out.setIndex(idx)
  return out
}

/** Real metal and gloss, lit by the sky as well as the sun. */
function finishMaterial(team: { value: THREE.Color }, glove: { value: THREE.Color }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTeam: team, uGlove: glove, uGlow: GLOW })
    s.vertexShader = 'attribute vec2 mask;\nattribute vec3 finish;\nvarying vec3 vFinish;\nuniform vec3 uTeam;\nuniform vec3 uGlove;\n' + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      vFinish = vec3( finish.xy, mask.y );
      vColor.rgb = mix( vColor.rgb * mix( vec3( 1.0 ), uTeam, mask.x ), uGlove, finish.z );`)
    s.fragmentShader = 'varying vec3 vFinish;\nuniform float uGlow;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vFinish.z * uGlow;')
  }
  return m
}

/** What metal mirrors: sky above, ground below, a window of sun. */
function surroundings(look: MapLook): THREE.Scene {
  const s = new THREE.Scene(), ball = new THREE.SphereGeometry(5, 24, 16), P = ball.attributes.position, col: number[] = []
  const sky = new THREE.Color(look.ambientSky), low = bounce(look), rim = sunTint(look).lerp(sky, 0.4), c = new THREE.Color()
  for (let i = 0; i < P.count; i++) {
    const h = P.getY(i) / 5
    c.copy(rim).lerp(h > 0 ? sky : low, Math.min(1, Math.abs(h) * 2.4)).multiplyScalar(h > 0 ? 1 : 0.55)
    col.push(c.r, c.g, c.b)
  }
  ball.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  s.add(new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
  const lamp = (x: number, y: number, z: number, w: number, h: number, power: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: sunTint(look).multiplyScalar(power), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  lamp(2.4, 3, 2, 1.6, 1.6, look.sunPower * 5)
  lamp(-3.4, 2.2, -0.5, 0.7, 3, look.sunPower * 2)
  return s
}

const loader = new GLTFLoader()
async function fetchFine(name: string): Promise<THREE.Object3D | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}models/${name}.view.glb`)
    if (!res.ok || res.headers.get('content-type')?.includes('html')) return null
    return (await loader.parseAsync(await unpack(res), '')).scene
  } catch (e) { console.warn(`first-person model ${name} failed to load`, e); return null }
}

const { clamp, lerp, smoothstep } = THREE.MathUtils
/** 0 to 1 and back to 0 between two times. */
const hump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI))

export class ViewModel {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.03, 10)
  private hold = new THREE.Group()
  private rig = new THREE.Group()
  private guns = new Map<GunName, Gun>()
  private asked = new Set<string>()
  private hands: Partial<Record<'right' | 'left', THREE.Object3D>> = {}
  private flash: THREE.Mesh
  private dot: THREE.Mesh
  private spill = new THREE.PointLight(0xffb060, 0, 2.2, 2)
  private lights = { sun: new THREE.DirectionalLight(), fill: new THREE.DirectionalLight(), sky: new THREE.HemisphereLight() }
  private team = { value: new THREE.Color() }
  private glove = { value: new THREE.Color() }
  private material = finishMaterial(this.team, this.glove)
  private env: THREE.WebGLRenderTarget | null = null
  private weapon: WeaponId = 'rifle'
  private shown: GunName = 'rifle'
  /** Recoil, the weight of the gun behind a turning view, and the body under it. */
  private back = new Spring()
  private rise = new Spring()
  private roll = new Spring(0.45)
  private swayX = new Spring(0.7)
  private swayY = new Spring(0.7)
  private dip = new Spring(0.55)
  private lean = new Spring(0.8)
  private wall = new Spring(1)
  private pace = 0
  private falling = 0
  private tilt = 0
  private breath = 0
  private bob = 0
  private ads = 0
  private run = 0
  private reach = 0
  private flashLeft = 0
  /** Seconds since the last shot, and since the gun in hand changed. */
  private since = 9
  private drawn = Infinity
  private shots = 0
  private turn = 0
  /** Reload progress on this machine's own clock, so that it runs smoothly between snapshots. */
  private load01 = 0
  /** This reload began with an empty gun. */
  private empty = false
  /** Seconds since a swing began. */
  private swung = 9
  private last = { yaw: 0, pitch: 0 }

  constructor(private gl: THREE.WebGLRenderer) {
    const { sun, fill, sky } = this.lights
    fill.position.set(-0.5, 0.2, 0.7)
    sun.position.set(0.6, 0.8, 0.4)
    const card = flashCard()
    this.flash = new THREE.Mesh(card.geo, card.mat)
    this.flash.visible = false
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.0011, 16), new THREE.MeshBasicMaterial({ color: 0xff3a22, toneMapped: false, depthTest: false, transparent: true }))
    this.dot.renderOrder = 5
    this.scene.add(fill, sun, sky, this.hold)
    this.hold.add(this.rig, this.flash, this.dot, this.spill)
  }

  setLook(look: MapLook) {
    const { sun, fill, sky } = this.lights
    sun.color.copy(sunTint(look))
    sun.intensity = look.sunPower * 0.95
    fill.color.set(look.ambientSky)
    fill.intensity = look.ambientPower * 0.5
    sky.color.set(look.ambientSky)
    sky.groundColor.copy(bounce(look))
    sky.intensity = look.ambientPower * 1.2
    const pmrem = new THREE.PMREMGenerator(this.gl), around = surroundings(look)
    this.env?.dispose()
    this.env = pmrem.fromScene(around, 0.03)
    pmrem.dispose()
    around.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose() } })
    this.scene.environment = this.env.texture
    this.scene.environmentIntensity = 0.9
  }

  /** The world's guns stand in until the finer ones arrive, which are fetched when first carried. */
  load(models: Models) {
    for (const id of GUNS) {
      if (this.guns.get(id)?.fine) continue
      const geo = flat(models[id][0])!.clone(), group = new THREE.Group(), n = geo.attributes.position.count
      geo.setAttribute('finish', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [0.6, 0.2, 0][i % 3]), 3))
      group.add(new THREE.Mesh(geo, this.material))
      const muzzle = joint(models[id][0], 'muzzle').pivot.clone()
      this.put(id, { group, pieces: {}, rest: new Map(), at: { muzzle, sight: new THREE.Vector3(0, 0.13, 0), hold: new THREE.Vector3(0, 0.05, -0.25) }, fine: false })
    }
    this.fetch('hands')
  }

  private put(id: GunName, gun: Gun) {
    const old = this.guns.get(id)
    if (old) { this.rig.remove(old.group); old.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) }
    gun.group.visible = false
    this.guns.set(id, gun)
    this.rig.add(gun.group)
  }

  private async fetch(name: GunName | 'hands') {
    if (this.asked.has(name)) return
    this.asked.add(name)
    const scene = await fetchFine(name)
    if (!scene) return
    scene.updateMatrixWorld(true)
    const group = new THREE.Group(), pieces: Gun['pieces'] = {}, rest: Gun['rest'] = new Map(), at = {} as Gun['at']
    for (const p of POINTS) at[p] = scene.getObjectByName(p)?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3()
    const meshes = new Map<string, THREE.Mesh[]>()
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const owner = PIECES.find((n) => o.name === n || o.parent?.name === n) ?? ''
      meshes.set(owner, [...(meshes.get(owner) ?? []), o])
    })
    for (const [owner, list] of meshes) {
      const mesh = new THREE.Mesh(bake(list), this.material)
      if (owner) {
        scene.getObjectByName(owner)!.getWorldPosition(mesh.position)
        pieces[owner as 'bolt'] = mesh
        rest.set(mesh, mesh.position.clone())
      }
      mesh.frustumCulled = false
      group.add(mesh)
    }
    if (name === 'hands') {
      this.hands = { right: pieces.right, left: pieces.left }
      this.rig.add(pieces.right!, pieces.left!)
    } else this.put(name, { group, pieces, rest, at, fine: true })
  }

  kick() {
    const { back, rise, roll, stiff } = FEEL[this.weapon], steady = this.ads > 0.5 ? 0.45 : 1
    this.back.hit(back * (steady + 0.25), stiff)
    this.rise.hit(rise * steady, stiff)
    this.roll.hit(roll * steady * (this.shots % 2 ? 1 : -0.7), stiff)
    this.since = 0
    this.shots++
    this.flashLeft = FLASH_SECONDS
    this.flash.rotation.z = Math.random() * Math.PI * 2
  }

  swing() { this.swung = 0 }

  /** Where the drawn muzzle appears in the world, for tracers. */
  muzzle(main: THREE.PerspectiveCamera): THREE.Vector3 {
    this.hold.updateMatrix()
    const p = this.guns.get(this.shown)!.at.muzzle.clone().applyMatrix4(this.hold.matrix)
    // The gun is drawn with a different lens than the world.
    const k = Math.tan(THREE.MathUtils.degToRad(main.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    p.x *= k
    p.y *= k
    return p.applyMatrix4(main.matrixWorld)
  }

  /** `room` is how far it is to whatever stands in front, up to a metre or so. */
  update(p: Player, cam: CameraState, dt: number, room: number) {
    for (const id of [...p.guns, p.weapon, 'bonk' as const]) this.fetch(gunOf(id, p.cls))
    this.swung += dt
    this.drawn += dt
    if (this.drawn === Infinity) this.weapon = p.weapon
    if (p.weapon !== this.weapon) {
      // Down goes the old one; the new one comes up.
      if (this.drawn >= SWITCH_SECONDS) this.drawn = 0
      if (this.drawn > SWITCH_SECONDS * 0.4) { this.weapon = p.weapon; this.shots = 0; this.since = 9; this.load01 = 0 }
    }
    if (this.drawn === Infinity) this.drawn = 9
    const bonking = this.swung < SWING.seconds
    // The gun comes up again as the swing ends.
    if (bonking && this.weapon !== 'bonk' && this.swung > SWING.seconds - 0.13) { this.swung = 9; this.drawn = SWITCH_SECONDS * 0.4 }
    const id: WeaponId = this.swung < SWING.seconds ? 'bonk' : this.weapon, gun = this.guns.get(this.shown = gunOf(id, p.cls))!, feel = FEEL[id], def = WEAPONS[id]
    for (const [k, g] of this.guns) g.group.visible = k === this.shown
    this.team.value.copy(colourOf(p))
    this.glove.value.set(GLOVES[p.cls])
    this.since += dt
    const speed = p.grounded && !p.sliding ? Math.hypot(p.vel.x, p.vel.z) : 0
    const roped = p.hook || p.zip !== null, melee = !!def.melee
    this.bob += dt * (2.4 + speed * 1.15) * (speed > 0.5 ? 1 : 0)
    const toward = (now: number, on: boolean, rate: number) => now + ((on ? 1 : 0) - now) * (1 - Math.exp(-rate * dt))
    this.reach = toward(this.reach, !!roped, 20)
    this.run = toward(this.run, speed > PLAYER.walk + 0.6 && !cam.aiming && !p.reloading && this.since > 0.3, this.since < 0.1 ? 40 : 9)
    const step = dt / RAISE
    this.ads = clamp(this.ads + (cam.aiming && !p.reloading && !melee ? step : -step), 0, 1)
    const ads = smoothstep(this.ads, 0, 1)
    if (p.reloading && p.weapon === id) {
      if (!this.load01) this.empty = !p.ammo[id]
      this.load01 = Math.min(1, this.load01 + dt / (reloadSeconds(id, this.empty) || 1))
      if (Math.abs(this.load01 - p.reload) > 0.2) this.load01 = p.reload
    } else this.load01 = 0
    // With rounds left there is no bolt to pull: the same moves, stopped before it. Shells go in one by one.
    const t = def.shells ? 0 : this.load01 * (this.empty ? 1 : RELOAD.topped)

    const l = this.last, turnX = Math.atan2(Math.sin(cam.yaw - l.yaw), Math.cos(cam.yaw - l.yaw)), turnY = cam.pitch - l.pitch, per = 1 / Math.max(dt, 1 / 240)
    l.yaw = cam.yaw
    l.pitch = cam.pitch
    // The gun trails a little behind the view as it turns, leans into a strafe and drops as the feet land.
    const sx = this.swayX.update(clamp(turnX * per * 0.011, -0.055, 0.055), 13, dt), sy = this.swayY.update(clamp(-turnY * per * 0.011, -0.045, 0.045), 13, dt)
    const aside = p.vel.x * Math.cos(cam.yaw) - p.vel.z * Math.sin(cam.yaw)
    const lean = this.lean.update(clamp(aside / PLAYER.walk, -1.3, 1.3), 10, dt)
    if (p.grounded && this.falling < -4) this.dip.hit(Math.min(0.07, -this.falling * 0.0045), 15)
    this.falling = p.grounded ? 0 : p.vel.y
    const dip = this.dip.update(p.grounded || roped ? 0 : clamp(p.vel.y * 0.0028, -0.03, 0.03), 15, dt)
    this.pace += (Math.min(1.25, speed / PLAYER.walk) - this.pace) * (1 - Math.exp(-9 * dt))
    const back = this.back.update(0, feel.stiff, dt), rise = this.rise.update(0, feel.stiff, dt), roll = this.roll.update(0, feel.stiff, dt)

    this.pieces(gun, id, t, dt, p)
    // Dropped fast, and up again a touch too far.
    const out = this.drawn / SWITCH_SECONDS, come = (out - 0.4) / 0.6, swap = out >= 1 ? 0 : out < 0.4 ? (out / 0.4) ** 2 : (1 - come) ** 2 * (1 - 1.6 * come)
    const s = gun.at.sight, swing = id === 'claws' ? hump(this.since, 0, 0.32) : 0, run = this.run * (1 - ads)
    const last01 = this.empty ? 0.86 : 0.68
    this.tilt += ((def.shells ? (p.reloading ? 0.8 : 0) : t ? smoothstep(t, 0, 0.12) * (1 - smoothstep(t, last01, last01 + 0.14)) : 0) - this.tilt) * (1 - Math.exp(-24 * dt))
    // Reloading in three beats: out it comes, in with a slap, and the bolt.
    const load = this.tilt, slap = hump(t, 0.62, 0.74), rack = this.empty ? hump(t, 0.78, 0.92) : 0
    const near = this.wall.update(clamp((0.95 - room) / 0.55, 0, 1) * (1 - ads * 0.6), 14, dt)
    const free = 1 - ads * 0.85, step2 = this.pace * (1 - ads * 0.88) * (1 + run * 0.7), bx = Math.sin(this.bob), by = Math.cos(this.bob * 2), idle = Math.sin(this.breath += dt * 1.5) * 0.0016 * free
    // Narrow screens have less room beside the middle.
    const narrow = Math.min(1, 0.45 + this.camera.aspect * 0.32)
    // A little under life size at the hip, so it leaves the picture to the fight.
    this.hold.scale.setScalar(lerp(0.86, 1, ads))
    this.hold.position.set(
      lerp(feel.hip[0] * narrow, -s.x, ads) + bx * 0.0075 * step2 + sx * free - lean * 0.006 * free - swing * 0.22 - run * 0.03 - near * 0.03,
      lerp(feel.hip[1], -s.y, ads) + by * 0.005 * step2 + sy * free + idle - dip * free - swap * 0.3 + load * 0.05 + slap * 0.022 - run * 0.05 + swing * 0.06 - near * 0.075,
      lerp(feel.hip[2], -feel.relief - s.z, ads) + back + rack * 0.02 - swing * 0.24 + near * 0.13,
    )
    this.hold.rotation.set(
      rise - swap * 0.75 + load * 0.2 + slap * 0.07 - rack * 0.05 - run * 0.2 - swing * 0.75 + (sy * 0.9 - dip * 0.8 + by * 0.006 * step2) * free - near * 0.62,
      (0.05 + load * 0.16 + run * 0.34 + sx * 1.3 + near * 0.35) * (1 - ads) + swing * 0.7,
      (-load * 0.42 - slap * 0.08 + run * 0.16 + bx * 0.016 * step2 - lean * 0.05 + sx * 0.8) * (1 - ads) + roll + swing * 0.5,
      'YXZ',
    )
    if (id === 'bonk' && bonking) {
      // Back over the shoulder, across the picture, and home.
      const w = this.swung, up = smoothstep(w, 0, 0.09) * (1 - smoothstep(w, 0.1, SWING.lands)), over = smoothstep(w, 0.1, SWING.lands) * (1 - smoothstep(w, 0.26, 0.5))
      this.hold.position.add(new THREE.Vector3(up * 0.08 - over * 0.13, up * 0.12 - over * 0.02, up * 0.08 - over * 0.22))
      this.hold.rotation.x += up * 0.5 - over * 0.3
      this.hold.rotation.y += over * 0.2
      this.hold.rotation.z += -up * 0.5 + over * 0.62
    }
    this.camera.fov = 58 - ads * 6
    this.camera.updateProjectionMatrix()
    this.left(gun, id, t, p)

    const m = gun.at.muzzle
    // Just ahead of the barrel, so the burst is not cut in half by it.
    this.flash.position.set(m.x, m.y, m.z - 0.02)
    this.flash.scale.setScalar(feel.flash * (1 - ads * 0.45) * (0.6 + 0.4 * Math.max(0, this.flashLeft) / FLASH_SECONDS))
    this.spill.position.set(m.x, m.y + 0.1, m.z + 0.05)
    const lit = this.flashLeft > 0 && feel.flash > 0
    this.flash.visible = lit
    this.spill.intensity = lit ? 2.5 : 0
    this.flashLeft -= dt
    this.dot.visible = DOTS.includes(id) && gun.fine && ads > 0.5
    this.dot.position.set(s.x, s.y, s.z - 0.01)
  }

  /** Bolts, pumps, drums, fans and magazines. */
  private pieces(gun: Gun, id: WeaponId, t: number, dt: number, p: Player) {
    const { bolt, mag } = gun.pieces, feel = FEEL[id], def = WEAPONS[id]
    if (bolt) {
      const home = gun.rest.get(bolt)!
      bolt.position.copy(home)
      if (id === 'blower') { this.turn += dt * (4 + 60 * Math.exp(-3 * this.since)); bolt.rotation.z = this.turn }
      else if (id === 'sniper') {
        // Lift, pull, push, down.
        const c = this.since
        bolt.rotation.z = smoothstep(c, 0.3, 0.42) * (1 - smoothstep(c, 0.85, 0.97)) * 1.05
        bolt.position.z += feel.bolt * smoothstep(c, 0.42, 0.58) * (1 - smoothstep(c, 0.68, 0.85))
      } else if (id === 'shotgun') bolt.position.z += feel.bolt * hump(this.since, 0.16, 0.56)
      else {
        const empty = id === 'pistol' && (p.ammo.pistol ?? 1) === 0 && t < 0.86 ? 1 : 0
        bolt.position.z += feel.bolt * Math.max(empty, hump(this.since, -0.012, Math.min(0.1, def.interval * 0.9)), this.empty ? hump(t, 0.76, 0.92) : 0)
      }
    }
    if (!mag) return
    const home = gun.rest.get(mag)!
    mag.position.copy(home)
    if (id === 'duck') {
      const want = this.shots * (Math.PI / 3) + t * Math.PI * 4
      this.turn += (want - this.turn) * (1 - Math.exp(-14 * dt))
      mag.rotation.z = this.turn
      return
    }
    if (id === 'rocket') { mag.visible = t > 0.35 || (p.ammo.rocket ?? 1) > 0; mag.position.z -= (1 - smoothstep(t || 1, 0.4, 0.72)) * 0.42; return }
    // Out, down and gone; then a fresh one the same way back.
    const away = t ? smoothstep(t, 0.16, 0.34) * (1 - smoothstep(t, 0.48, 0.68)) : 0
    mag.position.y -= away * 0.34
    mag.position.x -= away * 0.1
    mag.rotation.z = -away * 0.5
    mag.visible = !(t > 0.38 && t < 0.46)
  }

  /** The left hand holds the gun, fetches the magazine, works the pump, or is up at a rope. */
  private left(gun: Gun, id: WeaponId, t: number, p: Player) {
    const { left, right } = this.hands
    if (!left || !right) return
    right.visible = true
    const at = gun.at.hold.clone(), { mag, bolt } = gun.pieces, tilt = new THREE.Euler()
    if (id === 'pistol') { at.set(-0.012, -0.035, 0); tilt.set(0, 0, -0.2) }
    if (id === 'shotgun' && bolt) at.z += bolt.position.z - gun.rest.get(bolt)!.z
    if (id === 'shotgun' && p.reloading) {
      // Shell after shell into the port below.
      const push = Math.sin(this.load01 * Math.PI)
      at.set(-0.02, -0.03 - (1 - push) * 0.13, -0.1)
    }
    if (t) {
      const go = smoothstep(t, 0.03, 0.16) * (1 - smoothstep(t, 0.7, 0.8))
      if (id === 'rocket' && mag) at.lerp(new THREE.Vector3(-0.03, 0.05, mag.position.z + 0.02), go)
      else if (mag && id !== 'duck') at.lerp(mag.position.clone().add(new THREE.Vector3(-0.01, id === 'pistol' ? -0.05 : -0.16, 0)), go)
      const slap = this.empty ? hump(t, 0.72, 0.94) : 0
      if (bolt) at.lerp(new THREE.Vector3(-0.05, 0.06, bolt.position.z), slap)
    }
    if (this.reach > 0.01) {
      // Out in front and up, where the rope or the bar is. In view space, whatever the gun does.
      const up = new THREE.Vector3(-0.2, p.zip === null ? 0.02 : 0.16, -0.5)
      this.hold.updateMatrix()
      at.lerp(up.applyMatrix4(this.hold.matrix.clone().invert()), this.reach)
      tilt.x += this.reach * 0.6
    }
    left.position.copy(at)
    left.rotation.copy(tilt)
    left.visible = (id !== 'claws' && id !== 'bonk') || this.reach > 0.05
  }

  resize(aspect: number) {
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }
}
