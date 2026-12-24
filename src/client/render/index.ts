import * as THREE from 'three'
import { rayWorld } from '../input/logic.ts'
import type { Snapshot, Vec3, WeaponId } from '../../shared/types.ts'
import type { CameraState, CreateRenderer, GameRenderer } from './api.ts'
import { Actors, kinds, ViewModel } from './actors.ts'
import { CameraRig } from './camera.ts'
import { Effects } from './effects.ts'
import { Items, type Detail } from './items.ts'
import { loadModels, type Models } from './models.ts'
import { CASTER_LAYER, Pool } from './pool.ts'
import { Quality } from './quality.ts'
import { World } from './world.ts'

/** How far each gun throws the view up, in radians. */
const KICK: Record<WeaponId, number> = { rifle: 0.007, shotgun: 0.035, sniper: 0.055, rocket: 0.045, smg: 0.005, lmg: 0.007, burst: 0.009, pistol: 0.012, duck: 0.03, blower: 0.04 }

export const createRenderer: CreateRenderer = async (canvas, map, progress): Promise<GameRenderer> => {
  const { models, full } = await loadModels(progress)
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  gl.toneMapping = THREE.NeutralToneMapping
  gl.toneMappingExposure = 1.02
  gl.shadowMap.enabled = true
  gl.shadowMap.type = THREE.PCFShadowMap
  gl.info.autoReset = false

  const scene = new THREE.Scene()
  const world = new World(scene, map)
  const fx = new Effects(scene)
  const actors = new Actors(scene, models, map)
  const items = new Items(scene, map)
  const viewModel = new ViewModel(models)
  // Room for every prop, plus 8 players in pieces, buggies, pickups, flags and rockets.
  const pool = new Pool(scene, map.props.length + 8 * 9 + map.vehicleSpawns.length * 5 + map.pickups.length + 40)
  const use = (m: Models) => {
    actors.load(m)
    viewModel.load(m)
    pool.load(kinds(m), (kind) => kind.startsWith('soldier:'))
  }
  use(models)
  world.sun.shadow.camera.layers.enable(CASTER_LAYER)
  const rig = new CameraRig(map)
  rig.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const phone = matchMedia('(pointer: coarse)').matches
  const quality = new Quality(phone ? 1 : 2, phone ? 1 : 2)
  const detail: Detail = { fov: 65, lodScale: 1, shadows: 0, distance: 200 }
  let time = 0, smooth = 1 / 60, last = 0
  let firstPerson = false, overview = false
  /** Who to watch while waiting to respawn. */
  let killer: number | null = null

  const resize = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight
    gl.setPixelRatio(Math.min(devicePixelRatio, quality.level.pixelRatio))
    gl.setSize(w, h, false)
    rig.camera.aspect = w / h
    rig.camera.updateProjectionMatrix()
    viewModel.resize(w / h)
  }
  const apply = () => {
    const l = quality.level
    // The menu view sees the whole island at once: shadows reach further, fine detail is pointless.
    world.setShadows(l.shadowSize, l.shadowReach)
    // From the menu's height nothing is near: coarse ground, lod2 models and blobs.
    world.tiers = overview ? { near: 0, mid: l.name === 'low' ? 0 : Infinity, fine: false } : l
    world.tufts = overview ? 0 : l.tufts
    world.haze(overview)
    world.refresh()
    detail.lodScale = l.lodScale
    detail.shadows = overview || !l.shadowSize ? 0 : l.shadowReach
    detail.distance = overview ? Infinity : l.props
    resize()
  }
  apply()

  const draw = (view: Snapshot, selfId: number, cam: CameraState, dt: number, angle: number | null) => {
    // Measured from the clock: the caller may clamp or fix dt.
    const now = performance.now()
    if (last) {
      const real = (now - last) / 1000
      smooth += (Math.min(real, 0.25) - smooth) * 0.05
      if (quality.sample(real)) apply()
    }
    last = now
    time += dt
    if (overview !== (angle !== null)) { overview = angle !== null; apply() }
    const self = view.players.find((p) => p.id === selfId)
    firstPerson = !!self && cam.mode === 'first' && self.alive && self.vehicle === null
    if (self?.alive) killer = null
    if (angle !== null) rig.overview(angle)
    else if (self) rig.update(view, self, cam, dt, view.players.find((p) => p.id === killer))
    detail.fov = rig.camera.fov
    pool.begin()
    actors.update(view, selfId, cam, time, dt, fx, rig.camera, rig.focus, detail, pool)
    items.update(view, rig.camera, rig.focus, detail, pool, time, dt, fx)
    pool.end()
    if (firstPerson) viewModel.update(self!, cam, dt)
    fx.update(dt, rig.camera)
    world.update(rig.camera, rig.focus, dt)
    gl.info.reset()
    gl.autoClear = true
    gl.render(scene, rig.camera)
    if (firstPerson) {
      gl.autoClear = false
      gl.clearDepth()
      gl.render(viewModel.scene, viewModel.camera)
    }
  }

  const ready = full().then(use)

  const shot = new THREE.Vector3(), side = new THREE.Vector3()
  /** Throws a spent case out to the right of a gun near enough to see. */
  const eject = (from: Vec3, to: Vec3 | undefined, weapon: WeaponId) => {
    if (quality.level.name === 'low' || weapon === 'rocket' || !to || rig.camera.position.distanceTo(shot.copy(from as THREE.Vector3)) > 30) return
    shot.set(to.x - from.x, to.y - from.y, to.z - from.z).normalize()
    side.set(-shot.z, 0, shot.x).normalize()
    fx.casing(shot.multiplyScalar(-0.45).add(from as THREE.Vector3), side, weapon === 'shotgun')
  }

  return {
    // Until worlds can be swapped, the first one stays.
    async setMap() {},
    ready,
    get reduceMotion() { return rig.reduceMotion },
    set reduceMotion(on) { rig.reduceMotion = on },
    frame(view, selfId, cam, dt) { draw(view, selfId, cam, dt, null) },
    orbit(view, angle, dt) { draw(view, -1, { mode: 'third', yaw: angle, pitch: 0, aiming: false }, dt, angle) },
    setQuality(name) { quality.set(name); apply() },
    events(ev, selfId) {
      for (const e of ev) {
        if (e.t === 'shot') {
          // In first person the flash is part of the view model.
          const own = e.by === selfId && firstPerson
          const from = own ? viewModel.muzzle(rig.camera) : actors.muzzleOf(e.by) ?? e.from
          if (!own) fx.muzzle(from, e.weapon !== 'rifle')
          actors.kick(e.by)
          if (e.by === selfId) {
            viewModel.kick()
            rig.recoil += KICK[e.weapon]
          }
          eject(from, e.to[0], e.weapon)
          if (e.weapon !== 'rocket') for (const to of e.to) {
            fx.tracer(from, to)
            fx.impact(to)
          }
        } else if (e.t === 'hit') {
          fx.hit(e.pos, e.head)
          actors.flinch(e.to)
        }
        else if (e.t === 'kill' && e.to === selfId) killer = e.by === selfId ? null : e.by
        else if (e.t === 'boom') {
          fx.boom(e.pos)
          const d = rig.camera.position.distanceTo(new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z))
          rig.shake = Math.max(rig.shake, Math.max(0, 1 - d / 30))
        } else if (e.t === 'pickup') fx.sparkle(e.pos, e.kind === 'health' ? 0xff8c74 : 0x7fe6d4)
      }
    },
    pick(x, y) {
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(x, y), rig.camera)
      const { origin: o, direction: d } = ray.ray
      const t = rayWorld(o, d, map, 400)
      return t >= 400 ? null : { x: o.x + d.x * t, z: o.z + d.z * t }
    },
    aim() {
      const d = rig.camera.getWorldDirection(new THREE.Vector3())
      const p = rig.camera.position
      return { from: { x: p.x, y: p.y, z: p.z }, dir: { x: d.x, y: d.y, z: d.z } }
    },
    resize,
    stats: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, fps: Math.round(1 / smooth), quality: quality.level.name }),
    dispose() {
      for (const s of [scene, viewModel.scene]) s.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.geometry.dispose()
        for (const mat of [m.material].flat()) mat.dispose()
      })
      gl.dispose()
    },
  }
}
