import * as THREE from 'three'
import { Layer } from '../../shared/build.ts'
import { direction, rayWorld } from '../input/logic.ts'
import type { GameEvent, MapDef, Player, Snapshot, Vec3, WeaponId } from '../../shared/types.ts'
import type { CameraState, CreateRenderer, GameRenderer } from './api.ts'
import { Actors, kinds, type Frame } from './actors.ts'
import { CameraRig } from './camera.ts'
import { Effects } from './effects.ts'
import { FoeCrowd } from './foes.ts'
import { Gadgets } from './gadgets.ts'
import { Items, type Detail } from './items.ts'
import { Library, missionModels, modelsFor, type Models } from './models.ts'
import { Near } from './near.ts'
import { createPace } from './pace.ts'
import { Occluders } from './occlude.ts'
import { Pieces } from './pieces.ts'
import { CASTER_LAYER, Pool } from './pool.ts'
import { Post } from './post.ts'
import { Quality } from './quality.ts'
import { Routes } from './routes.ts'
import { SHADE } from './shade.ts'
import { surfaceAt } from './surface.ts'
import { ViewModel } from './viewmodel.ts'
import { grade, moodOf, World } from './world.ts'

/** How far each way to die throws the body, in metres a second. Blasts already throw their victims themselves. */
const BLOW: Record<Extract<GameEvent, { t: 'kill' }>['weapon'], number> = {
  rifle: 6, smg: 5, shotgun: 15, lmg: 7, burst: 7, sniper: 19, pistol: 6, rocket: 6, duck: 6, blower: 12, buggy: 15, bomb: 6, turret: 5, zone: 3, fall: 0, lava: 0, claws: 12, bonk: 16, foe: 10, ball: 16,
}
/** How big each gun's flash is. The silenced one hardly has any. */
const FLASH: Record<WeaponId, number> = { rifle: 0.5, smg: 0.3, lmg: 0.62, burst: 0.46, shotgun: 0.95, sniper: 0.9, pistol: 0.42, rocket: 1.1, duck: 0.6, blower: 0, claws: 0, bonk: 0 }
/** Radius of the spent case each gun throws. */
const CASE: Partial<Record<WeaponId, number>> = { rifle: 0.012, smg: 0.01, lmg: 0.013, burst: 0.012, shotgun: 0.022, sniper: 0.018, pistol: 0.01 }
/** Guns whose shots are not a line through the air. */
const NO_TRACER: WeaponId[] = ['rocket', 'duck', 'blower']

/** Guns that leave smoke behind. */
const WISPS: WeaponId[] = ['shotgun', 'sniper', 'rocket', 'duck']

/** Pieces of 24 wind-up ducks, what is left of others, and the boss. */
const CROWD = 300

/** Everything that belongs to one map. */
interface Place { map: MapDef; world: World; items: Items; routes: Routes; pool: Pool; near: Near; walls: Occluders; pieces: Pieces; layer: Layer; /** The map with what players built on it. */ solid: MapDef }

export const createRenderer: CreateRenderer = async (canvas, first, progress): Promise<GameRenderer> => {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  gl.toneMapping = THREE.CustomToneMapping
  gl.toneMappingExposure = 1.02
  gl.shadowMap.enabled = true
  gl.shadowMap.type = THREE.PCFShadowMap
  gl.info.autoReset = false

  const scene = new THREE.Scene()
  const fx = new Effects(scene)
  const actors = new Actors(scene), gadgets = new Gadgets(), foes = new FoeCrowd(), viewModel = new ViewModel(gl)
  const library = new Library()
  const rig = new CameraRig()
  rig.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const phone = matchMedia('(pointer: coarse)').matches
  /** Only while the level asks for it: its pictures take a lot of memory. */
  let post: Post | null = null
  const quality = new Quality(phone ? 1 : 2, phone ? 1 : 2)
  const detail: Detail = { fov: 65, lodScale: 1, shadows: 0, smallest: 0, budget: 0, used: 0, overview: false }
  const frustum = new THREE.Frustum(), eyes = new THREE.Matrix4()
  let place: Place | null = null
  let time = 0, smooth = 1 / 60, last = 0, building = 0
  let hidden = false, overview = false, warming = false
  let seen: Snapshot | null = null
  /** Who to watch while waiting to respawn. */
  let killer: number | null = null
  /** Seconds you have been out, and who is followed from behind once it is clear that you are not about to be back. */
  let out = 0, watched: Player | undefined
  const eyesOn: CameraState = { mode: 'third', yaw: 0, pitch: 0, aiming: false }
  /** From behind whoever did it, or else a friend or whoever is nearest, for as long as they last. */
  function follow(view: Snapshot, self: Player, dt: number) {
    const far = (p: Player) => Math.hypot(p.pos.x - self.pos.x, p.pos.z - self.pos.z) + (self.team && p.team === self.team ? 0 : 1000), was = watched?.id
    const alive = view.players.filter((p) => p.alive)
    watched = alive.find((p) => p.id === was) ?? alive.find((p) => p.id === killer) ?? alive.sort((a, b) => far(a) - far(b))[0]
    if (!watched) return false
    const turn = watched.yaw - eyesOn.yaw, k = watched.id === was ? 1 - Math.exp(-6 * dt) : 1
    eyesOn.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k
    eyesOn.pitch += (watched.pitch * 0.6 - 0.08 - eyesOn.pitch) * k
    rig.update(view, watched, eyesOn, dt)
    return true
  }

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
    if (l.name === 'high' && Post.works(gl)) post ??= new Post(gl)
    else { post?.dispose(); post = null }
    fx.soft(!!post)
    resize()
    if (!place) return
    const { world, map } = place
    // The menu view sees the whole island at once: shadows reach further, fine detail is pointless.
    world.setShadows(l.shadowSize, l.shadowReach)
    // From the menu's height nothing is near: coarse ground, lod2 models and blobs.
    world.tiers = overview ? { near: 0, mid: l.name === 'low' || map.radius > 120 ? 0 : Infinity, far: Infinity } : l
    world.tufts = overview ? 0 : l.tufts
    world.setGrass(overview ? 0 : l.grass, l.name === 'high')
    SHADE.uFine.value = l.name === 'high' ? 1 : 0
    world.haze(overview)
    world.refresh()
    detail.overview = overview
    detail.lodScale = l.lodScale
    detail.shadows = overview || !l.shadowSize ? 0 : l.shadowReach
    detail.smallest = overview ? 0 : l.smallest
    detail.budget = l.triangles
  }
  apply()

  const use = (p: Place, m: Models) => {
    actors.load(m)
    viewModel.load(m)
    gadgets.load(m)
    if (m.foe_boss) foes.load(m, p.map)
    p.routes.load(m)
    p.pool.load(kinds(m), (kind) => kind.startsWith('soldier_'))
    p.items.fit(p.pool)
  }
  const clear = () => {
    if (!place) return
    place.world.dispose()
    place.items.dispose()
    place.routes.dispose()
    place.pool.dispose()
    place.pieces.dispose()
    place = null
    armed = null
    fx.wipe()
  }

  /** Full models still on their way for the map in play. */
  let ready: Promise<void> = Promise.resolve()
  let queue: Promise<void> = Promise.resolve(), wanted: MapDef | null = null
  const swap = async (map: MapDef, tell: (done: number) => void) => {
    // Overtaken by a newer choice, or already there.
    if (wanted !== map || place?.map === map) { tell(1); return }
    // The old world goes first, so two never have to fit in memory. The last picture stays up meanwhile.
    clear()
    const { models, full } = await library.load(modelsFor(map), (done) => tell(done * 0.7))
    // On their way while the ground is built.
    const rest = full()
    const pace = createPace()
    const world = await World.create(gl, scene, map, models, pace, (done) => tell(0.7 + done * 0.28))
    // Room for every prop, plus 8 players and as many decoys in pieces with two guns, buggies, pickups, gadgets and what flies.
    const pool = new Pool(scene, map.props.length + 16 * 18 + map.vehicleSpawns.length * 5 + map.pickups.length + map.pads.length + map.vents.length + map.ziplines.length * 2 + 68 + CROWD)
    const next: Place = { map, world, pool, items: new Items(scene, map), routes: new Routes(scene, map), near: new Near(map, 40), walls: new Occluders(map), pieces: new Pieces(scene, map), layer: new Layer(), solid: map }
    // Usually all here by now. Swapping them in during play costs a slow frame, so wait a little, but not on a slow line.
    const whole = await Promise.race([rest, new Promise<null>((done) => setTimeout(done, 1000, null))])
    use(next, whole ?? models)
    world.sun.shadow.camera.layers.enable(CASTER_LAYER)
    gl.toneMappingExposure = grade(map).exposure
    actors.setMap(map)
    rig.setMap(map)
    viewModel.setLook(moodOf(map))
    asMade = parts.map((l) => l.intensity)
    building = pace.spent
    place = next
    last = 0
    apply()
    warming = true
    try { await warm(next) } finally { warming = false }
    last = 0
    tell(1)
    ready = whole ? Promise.resolve() : rest.then((m) => { if (place === next && !armed) use(next, m) })
  }
  /** The map whose ducks are here or on their way. */
  let armed: MapDef | null = null
  /** Fetches the ducks when a mission starts, so nobody else has to. */
  const arm = (p: Place) => {
    armed = p.map
    ready = library.load([...modelsFor(p.map), ...missionModels(p.map)], () => {}).then(({ full }) => full()).then((m) => { if (place === p) use(p, m) })
  }
  /** Compiles every shader and sends everything to the graphics card, behind the loading screen. */
  const warm = async ({ map, world, routes, items, pool, near, walls, pieces }: Place) => {
    const { camera, focus } = rig, at = map.spawns[0]
    if (!at) return
    focus.set(at.pos.x, at.pos.y, at.pos.z)
    camera.position.set(at.pos.x, at.pos.y + 2, at.pos.z)
    camera.rotation.set(0, at.yaw, 0)
    camera.updateMatrixWorld()
    pool.cut(camera, focus, 1)
    world.cut(true)
    const holed = gl.compileAsync(scene, camera)
    pool.cut(camera, focus, 0)
    world.cut(false)
    await Promise.all([holed, gl.compileAsync(scene, camera), gl.compileAsync(viewModel.scene, viewModel.camera)])
    near.follow(focus.x, focus.z)
    frustum.setFromProjectionMatrix(eyes.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const view: Snapshot = { tick: 0, mapId: map.id, mode: 'ffa', phase: 'playing', timeLeft: 0, teamScores: [0, 0, 0], winner: null, players: [], vehicles: [], projectiles: [], pickups: [], gadgets: [], foes: [], build: false, length: 'normal', pieces: [], chaos: null, objective: {} }
    const f: Frame = { view, selfId: -1, cam: { mode: 'third', yaw: at.yaw, pitch: 0, aiming: false }, time, dt: 0, camera, frustum, focus, detail, pool, fx, near, walls, calm: true, hidden: false, shown: 1, subject: focus }
    pool.begin()
    routes.update(f)
    items.update(f)
    pool.warm(new THREE.Matrix4().setPosition(at.pos.x, at.pos.y, at.pos.z))
    pool.end()
    pieces.warm(at.pos)
    fx.update(0, camera)
    world.update(camera, frustum, walls, focus, 1, 0, 0)
    gl.info.reset()
    // Once cut open and once whole.
    world.cut(true)
    paint()
    world.cut(false)
    paint()
    gl.autoClear = false
    gl.clearDepth()
    gl.render(viewModel.scene, viewModel.camera)
    // The graphics card is still taking all that in. Wait for it here, or the first seconds of the match stand still.
    const ctx = gl.getContext() as WebGL2RenderingContext, done = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0)!, from = performance.now()
    ctx.flush()
    while (ctx.clientWaitSync(done, 0, 0) === ctx.TIMEOUT_EXPIRED && performance.now() - from < 6000) await new Promise((ok) => setTimeout(ok, 30))
    ctx.deleteSync(done)
  }
  /** Draws the world, with the passes the level has. */
  const paint = () => {
    if (post) return post.render(scene, rig.camera, fx.clouds)
    gl.autoClear = true
    gl.render(scene, rig.camera)
  }
  /** The gun is lit like whoever holds it. */
  const hand = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 0), parts = viewModel.scene.children.filter((o): o is THREE.Light => o instanceof THREE.Light && !(o instanceof THREE.PointLight))
  viewModel.scene.add(hand)
  let held = { sky: 1, sun: 1, lamp: new THREE.Color() }, asMade: number[] = []
  const lightGun = (world: World, dt: number) => {
    const now = world.lightAt(rig.camera.position), k = 1 - Math.exp(-7 * dt), top = Math.max(...asMade)
    held.sky += (now.sky - held.sky) * k
    held.sun += (now.sun - held.sun) * k
    held.lamp.lerp(now.lamp, k)
    parts.forEach((l, i) => { l.intensity = asMade[i] * (asMade[i] === top && l instanceof THREE.DirectionalLight ? 0.12 + 0.88 * held.sun : 0.3 + 0.7 * held.sky) })
    viewModel.scene.environmentIntensity = 0.9 * (0.3 + 0.7 * held.sky)
    hand.color.copy(held.lamp)
    hand.groundColor.copy(held.lamp).multiplyScalar(0.5)
    hand.intensity = 0.7
  }
  const setMap = (map: MapDef, tell: (done: number) => void = () => {}) => {
    wanted = map
    queue = queue.catch(() => {}).then(() => swap(map, tell))
    return queue
  }

  const draw = (view: Snapshot, selfId: number, cam: CameraState, dt: number, angle: number | null) => {
    if (!place || warming) return
    // Measured from the clock: the caller may clamp or fix dt.
    const now = performance.now()
    if (last) {
      const real = (now - last) / 1000
      smooth += (Math.min(real, 0.25) - smooth) * 0.05
      if (quality.sample(real)) apply()
    }
    last = now
    if (view.mode === 'missions' && armed !== place.map) arm(place)
    time += dt
    seen = view
    if (overview !== (angle !== null)) { overview = angle !== null; apply() }
    const { world, items, routes, pool, near, walls } = place, { camera, focus } = rig
    const solid = place.layer.of(place.map, view.pieces)
    if (solid !== place.solid) {
      place.solid = solid
      near.set(solid)
      rig.setSolids(solid)
      actors.setSolids(solid)
    }
    const self = view.players.find((p) => p.id === selfId)
    if (self?.alive) { killer = null; watched = undefined }
    out = self && !self.alive ? out + dt : 0
    if (angle !== null) rig.overview(angle)
    else if (self && !(out > 4.5 && follow(view, self, dt))) rig.update(view, self, cam, dt, view.players.find((p) => p.id === killer), actors.bodyOf(selfId))
    const walking = !!self && self.alive && self.vehicle === null
    hidden = walking && (cam.mode === 'first' || rig.scoped)
    near.follow(focus.x, focus.z)
    detail.fov = camera.fov
    detail.used = gl.info.render.triangles
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    frustum.setFromProjectionMatrix(eyes.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    walls.look(camera.position, frustum)
    const f: Frame = { view, selfId, cam, time, dt, camera, frustum, focus, detail, pool, fx, near, walls, calm: rig.reduceMotion, hidden, shown: rig.shown, subject: rig.subject }
    fx.calm = rig.reduceMotion
    pool.cut(camera, rig.subject, rig.cut)
    world.cut(rig.cut > 0)
    pool.begin()
    actors.update(f)
    gadgets.update(f)
    foes.update(f)
    routes.update(f)
    items.update(f)
    pool.end()
    place.pieces.update(view.pieces, angle === null ? cam.build?.plan ?? null : null, dt, camera.position, detail.lodScale >= 1, fx)
    const gun = hidden && !rig.scoped
    if (gun) { viewModel.update(self!, cam, dt, rayWorld(camera.position, direction(cam.yaw, cam.pitch), near.map, 1.2)); lightGun(world, dt) }
    fx.update(dt, camera)
    world.update(camera, frustum, walls, focus, rig.zoom, dt, detail.used / detail.budget)
    gl.info.reset()
    if (post) post.bloom = place.map.look.night ? 0.34 : 0.16
    paint()
    if (gun) {
      gl.autoClear = false
      gl.clearDepth()
      gl.render(viewModel.scene, viewModel.camera)
    }
  }

  const shot = new THREE.Vector3(), side = new THREE.Vector3()
  /** Where shots seem to come from while the gun is out of sight: just under the eye. */
  const below = () => new THREE.Vector3(0.05, -0.22, -0.5).applyMatrix4(rig.camera.matrixWorld)
  /** Throws a spent case out to the right of a gun near enough to see. */
  const eject = (from: Vec3, to: Vec3 | undefined, weapon: WeaponId) => {
    if (quality.level.name === 'low' || !CASE[weapon] || !to || rig.camera.position.distanceTo(shot.copy(from as THREE.Vector3)) > 30) return
    shot.set(to.x - from.x, to.y - from.y, to.z - from.z).normalize()
    side.set(-shot.z, 0, shot.x).normalize()
    fx.casing(shot.multiplyScalar(-0.45).add(from as THREE.Vector3), side, weapon === 'shotgun', CASE[weapon]!)
  }

  /** Sends a killed player's body flying, away from whoever did it. */
  const topple = (e: Extract<GameEvent, { t: 'kill' }>) => {
    const to = seen?.players.find((p) => p.id === e.to), by = e.by === e.to ? undefined : seen?.players.find((p) => p.id === e.by)
    if (!to) return
    const blow = new THREE.Vector3()
    if (by && BLOW[e.weapon]) {
      blow.set(to.pos.x - by.pos.x, 0, to.pos.z - by.pos.z).normalize().multiplyScalar(BLOW[e.weapon])
      blow.y = 2.5 + BLOW[e.weapon] * 0.42
    } else if (e.weapon === 'lava') {
      // Up like a cork, smoking.
      blow.set((Math.random() - 0.5) * 3, 15, (Math.random() - 0.5) * 3)
      for (let i = 0; i < 14; i++) fx.ember(to.pos)
    }
    if (!(hidden && rig.camera.position.distanceTo(shot.set(to.pos.x, to.pos.y + 1.6, to.pos.z)) < 1)) fx.down(to.pos)
    actors.strike(e.to, blow)
  }
  const wallops = () => seen?.chaos?.kind === 'bumper'

  await setMap(first, progress)

  return {
    setMap,
    get ready() { return ready },
    get reduceMotion() { return rig.reduceMotion },
    set reduceMotion(on) { rig.reduceMotion = on },
    frame(view, selfId, cam, dt) { draw(view, selfId, cam, dt, null) },
    orbit(view, angle, dt) { draw(view, -1, { mode: 'third', yaw: angle, pitch: 0, aiming: false }, dt, angle) },
    setQuality(name) { quality.set(name); apply() },
    events(ev, selfId) {
      foes.events(ev, fx)
      for (const e of ev) {
        if (e.t === 'shot') {
          const turret = gadgets.kick(e.from, seen)
          // In first person the flash is part of the view model.
          const own = !turret && e.by === selfId && hidden
          const from = turret ? e.from : own ? (rig.scoped ? below() : viewModel.muzzle(rig.camera)) : actors.muzzleOf(e.by) ?? e.from
          if (!own && FLASH[e.weapon]) fx.muzzle(from, FLASH[e.weapon])
          if (!turret) actors.kick(e.by)
          if (!turret && e.by === selfId) viewModel.kick()
          if (WISPS.includes(e.weapon) && e.to[0]) fx.wisp(from, shot.set(e.to[0].x - e.from.x, e.to[0].y - e.from.y, e.to[0].z - e.from.z).normalize())
          if (!turret) eject(from, e.to[0], e.weapon)
          if (!NO_TRACER.includes(e.weapon)) for (const to of e.to) {
            fx.tracer(from, to)
            const s = place && surfaceAt(place.map, to, seen?.vehicles)
            if (s) fx.impact(to, s, e.weapon === 'sniper' ? 0.13 : e.weapon === 'shotgun' ? 0.07 : 0.09)
          }
        } else if (e.t === 'hit') {
          fx.hit(e.pos, e.head)
          actors.flinch(e.to)
          // Your own knocks would fill the screen in first person.
          if (wallops() && !(e.to === selfId && hidden)) fx.wallop(e.pos, 0.8)
        }
        else if (e.t === 'swing') { actors.swing(e.by); if (e.by === selfId) viewModel.swing() }
        else if (e.t === 'bonk') {
          // Stars for a head, sparks for a wall.
          if (e.on === 'thing') { const s = place && surfaceAt(place.map, e.pos, seen?.vehicles); if (s) fx.impact(e.pos, s, 0.16); fx.hit(e.pos, false) }
          else fx.wallop(e.pos, e.on === 'back' ? 1.4 : 0.9)
          if (e.by === selfId) rig.shake = Math.max(rig.shake, 0.25)
        }
        else if (e.t === 'hook') fx.bite(e.pos)
        else if (e.t === 'pad') { fx.dust(e.pos, 10); fx.gust(e.pos, { x: 0, y: 1, z: 0 }) }
        else if (e.t === 'ability') fx.ability(e.cls, e.pos)
        else if (e.t === 'gone') e.kind === 'bomb' ? fx.confetti({ x: e.pos.x, y: e.pos.y + 0.5, z: e.pos.z }) : fx.poof(e.pos, e.kind === 'decoy' ? 0xf7e9c8 : undefined, e.kind === 'decoy' ? 30 : 16)
        else if (e.t === 'shove') { fx.gust(e.pos, e.dir); if (wallops()) fx.wallop(e.pos, 1.2) }
        else if (e.t === 'bounce') {
          place?.items.duck.bounce(e.power)
          if (e.power > 0.6) {
            const d = rig.camera.position.distanceTo(new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z))
            rig.shake = Math.max(rig.shake, Math.max(0, (1 - d / 26) * e.power * 0.45))
          }
        } else if (e.t === 'goal') {
          place?.items.duck.goal(e.team)
          fx.confetti({ x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z }, 220)
          rig.shake = Math.max(rig.shake, 0.7)
        }
        else if (e.t === 'kill') topple(e)
        if (e.t === 'kill' && e.to === selfId) killer = e.by === selfId ? null : e.by
        if (e.t === 'boom') {
          fx.boom(e.pos)
          const d = rig.camera.position.distanceTo(new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z))
          rig.shake = Math.max(rig.shake, Math.max(0, 1 - d / 30))
        } else if (e.t === 'foedown' && e.kind === 'boss') rig.shake = 1
        else if (e.t === 'pickup') fx.sparkle(e.pos, e.kind === 'health' ? 0xff8c74 : 0x7fe6d4)
      }
    },
    pick(x, y) {
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(x, y), rig.camera)
      const { origin: o, direction: d } = ray.ray
      if (!place) return null
      const t = rayWorld(o, d, place.solid, 400)
      return t >= 400 ? null : { x: o.x + d.x * t, z: o.z + d.z * t }
    },
    aim() {
      const d = rig.camera.getWorldDirection(new THREE.Vector3())
      const p = rig.camera.position
      return { from: { x: p.x, y: p.y, z: p.z }, dir: { x: d.x, y: d.y, z: d.z } }
    },
    project(pos) {
      const v = new THREE.Vector3(pos.x, pos.y, pos.z).project(rig.camera)
      const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, behind: v.z > 1 }
    },
    resize,
    stats: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, fps: Math.round(1 / smooth), quality: quality.level.name, build: Math.round(building), memory: gl.info.memory.geometries }),
    dispose() {
      clear()
      post?.dispose()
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
