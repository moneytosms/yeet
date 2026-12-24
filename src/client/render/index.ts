import * as THREE from 'three'
import { rayWorld } from '../input/logic.ts'
import type { CreateRenderer, GameRenderer } from './api.ts'
import { Actors, ViewModel } from './actors.ts'
import { CameraRig } from './camera.ts'
import { Effects } from './effects.ts'
import { Items } from './items.ts'
import { loadModels } from './models.ts'
import { Quality } from './quality.ts'
import { World } from './world.ts'

export const createRenderer: CreateRenderer = async (canvas, map): Promise<GameRenderer> => {
  const models = await loadModels()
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
  const items = new Items(scene, models, map)
  const viewModel = new ViewModel(models)
  const rig = new CameraRig(map)
  const quality = new Quality(matchMedia('(pointer: coarse)').matches ? 1 : 2)
  let time = 0, smooth = 1 / 60, last = 0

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
    world.setShadows(l.shadowSize, l.shadowReach)
    world.detail = l.terrain
    world.tuftsOn = l.tufts
    world.refresh()
    items.distance = l.props
    resize()
  }
  apply()

  return {
    frame(view, selfId, cam, dt) {
      // Measured from the clock: the caller may clamp or fix dt.
      const now = performance.now()
      if (last) {
        const real = (now - last) / 1000
        smooth += (Math.min(real, 0.25) - smooth) * 0.05
        if (quality.sample(real)) apply()
      }
      last = now
      time += dt
      const self = view.players.find((p) => p.id === selfId) ?? view.players[0]
      if (self) rig.update(view, self, cam, dt)
      actors.begin()
      actors.update(view, selfId, cam, time, dt, fx)
      items.update(view, rig.camera, actors.gunBatches, time, dt, fx)
      actors.end()
      fx.update(dt)
      world.update(rig.camera, rig.focus, dt)
      gl.info.reset()
      gl.autoClear = true
      gl.render(scene, rig.camera)
      if (self && cam.mode === 'first' && self.alive && self.vehicle === null) {
        viewModel.update(self, cam, dt)
        gl.autoClear = false
        gl.clearDepth()
        gl.render(viewModel.scene, viewModel.camera)
      }
    },
    events(ev, selfId) {
      for (const e of ev) {
        if (e.t === 'shot') {
          const from = actors.muzzleOf(e.by) ?? e.from
          const dir = new THREE.Vector3()
          if (e.to[0]) dir.set(e.to[0].x - from.x, e.to[0].y - from.y, e.to[0].z - from.z).normalize()
          fx.muzzle(from, dir, e.weapon !== 'rifle')
          actors.kick(e.by)
          if (e.by === selfId) {
            viewModel.kick()
            rig.recoil += e.weapon === 'rifle' ? 0.006 : 0.028
            rig.shake = Math.max(rig.shake, e.weapon === 'rifle' ? 0.08 : 0.4)
          }
          if (e.weapon !== 'rocket') for (const to of e.to) {
            fx.tracer(from, to)
            fx.impact(to)
          }
        } else if (e.t === 'hit') fx.hit(e.pos, e.head)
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
    stats: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, fps: Math.round(1 / smooth) }),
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
