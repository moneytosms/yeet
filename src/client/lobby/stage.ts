// Living 3D hero stage for the YEET start screen.
// Uses shared hero builder so guns sit authentically in both hands with per-class idle habits.
import * as THREE from 'three'
import { CLASSES } from '../../shared/constants.ts'
import type { ClassId, MapId, WeaponId } from '../../shared/types.ts'
import { Library, flat, type Model } from '../render/models.ts'
import { paintMaterial } from '../render/pool.ts'
import { applyClassIdle, applyLobbyLights, buildPedestal, buildSoldier, classTeamColor, CONFETTI_COLOURS, type BuiltSoldier } from './hero.ts'

interface ConfettiPiece {
  mesh: THREE.Mesh
  vel: THREE.Vector3
  spin: THREE.Vector3
  life: number
  maxLife: number
}

interface FlyingProp {
  obj: THREE.Object3D
  pos: THREE.Vector3
  vel: THREE.Vector3
  spin: THREE.Vector3
  gravity: number
  bounces: number
  kind: 'duck' | 'bomb'
  age: number
  maxAge: number
}

// Yaw 0 faces -Z (away from camera at +Z). Turn toward player in a proud 3/4 stance!
const DEFAULT_YAW = Math.PI - 0.42

export interface LobbyStageOptions {
  host: HTMLElement
  cls: ClassId
  mapId: MapId
  onFallback?(active: boolean): void
}

export class LobbyStage {
  readonly canvas: HTMLCanvasElement
  private gl: THREE.WebGLRenderer | null = null
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40)
  private keyLight = new THREE.DirectionalLight(0xfff0d6, 2.25)
  private rimLight = new THREE.DirectionalLight(0x86c4b7, 1.2)
  private hemiLight = new THREE.HemisphereLight(0xfff4df, 0x526350, 1.48)
  private pedestal = buildPedestal(1)
  private heroSlot = new THREE.Group()
  private propsGroup = new THREE.Group()
  private lib = new Library()
  private modelCache = new Map<string, Model>()
  private mat: THREE.MeshLambertMaterial
  private teamColor = { value: new THREE.Color(0xd4503c) }
  private current: BuiltSoldier | null = null
  private outgoing: { obj: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; spin: THREE.Vector3; age: number } | null = null
  private currentClass: ClassId
  private currentMap: MapId
  private loadingToken = 0
  private reduced = false
  private disposed = false
  private paused = false
  private raf = 0
  private lastT = 0
  private time = 0

  private yaw = DEFAULT_YAW
  private targetYaw = DEFAULT_YAW
  private yawVel = 0
  private dragging = false
  private dragMoved = false
  private lastX = 0
  private pointerId = -1

  private inAnim = 1
  private hopT = 0
  private hopY = 0
  private hopSpin = 0
  private squash = 0
  private squashVel = 0

  private nextAntic = 4.2
  private anticCount = 0
  private flying: FlyingProp[] = []
  private confetti: ConfettiPiece[] = []
  private puffGeo = new THREE.IcosahedronGeometry(0.18, 0)
  private confettiGeo = new THREE.PlaneGeometry(0.11, 0.065)
  private propModels: { duck?: THREE.BufferGeometry; bomb?: THREE.BufferGeometry } = {}
  private propLoading = false

  private ro: ResizeObserver | null = null
  private host: HTMLElement
  private onFallback?: (active: boolean) => void

  constructor(opts: LobbyStageOptions) {
    this.host = opts.host
    this.currentClass = opts.cls
    this.currentMap = opts.mapId
    this.onFallback = opts.onFallback
    this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.teamColor.value.copy(classTeamColor(this.currentClass))

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'y-stage-canvas'
    this.canvas.setAttribute('aria-hidden', 'true')
    this.mat = paintMaterial(this.teamColor)

    if (document.documentElement.classList.contains('preview')) {
      this.onFallback?.(true)
      return
    }

    try {
      const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
      this.gl = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true,
        powerPreference: phone ? 'low-power' : 'default',
      })
      this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
      this.gl.toneMapping = THREE.ACESFilmicToneMapping
      this.gl.toneMappingExposure = 1.05
      this.gl.outputColorSpace = THREE.SRGBColorSpace
    } catch {
      this.gl = null
      this.onFallback?.(true)
      return
    }

    // Keep the portrait fallback visible until loadHero() delivers the 3D soldier model.
    this.onFallback?.(true)
    this.host.appendChild(this.canvas)

    this.keyLight.position.set(3.2, 4.8, 4.2)
    this.rimLight.position.set(-3.6, 2.8, -3.2)
    this.scene.add(this.hemiLight, this.keyLight, this.rimLight, this.pedestal, this.heroSlot, this.propsGroup)

    this.camera.position.set(0, 1.5, 5.2)
    this.camera.lookAt(0, 0.96, 0)

    applyLobbyLights(this.currentMap, this.hemiLight, this.keyLight, this.rimLight)
    this.bindEvents()
    this.resize()

    void this.loadHero(this.currentClass, false)
    if (!this.reduced) {
      this.nextAntic = 4.2
      window.setTimeout(() => { if (!this.disposed) void this.ensureProps() }, 900)
    }

    this.lastT = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  private bindEvents() {
    this.host.addEventListener('pointerdown', this.onDown)
    window.addEventListener('pointermove', this.onMove)
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onUp)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(this.host)
  }

  private onDown = (e: PointerEvent) => {
    if (this.disposed || this.paused) return
    if ((e.target as HTMLElement)?.closest('button, input, select, a')) return
    this.dragging = true
    this.dragMoved = false
    this.lastX = e.clientX
    this.pointerId = e.pointerId
    this.yawVel = 0
  }

  private onMove = (e: PointerEvent) => {
    if (!this.dragging || e.pointerId !== this.pointerId) return
    const dx = e.clientX - this.lastX
    this.lastX = e.clientX
    if (Math.abs(dx) > 2) this.dragMoved = true
    const delta = dx * 0.011
    this.targetYaw += delta
    this.yawVel = delta * 36
  }

  private onUp = (e: PointerEvent) => {
    if (!this.dragging || e.pointerId !== this.pointerId) return
    this.dragging = false
    if (!this.dragMoved && !this.reduced) {
      this.hopT = 0.001
      this.squashVel = -4.5
      this.spawnPuff(0, 0.25, 0, 5)
    }
  }

  resize() {
    if (!this.gl || this.disposed) return
    const w = Math.max(120, Math.round(this.host.clientWidth || 360))
    const h = Math.max(120, Math.round(this.host.clientHeight || 420))
    this.gl.setSize(w, h, false)
    this.camera.aspect = w / h
    const shortRatio = w / h
    const z = shortRatio > 1.25 ? 5.65 : shortRatio < 0.72 ? 5.85 : 5.15
    this.camera.position.set(0, 1.48, z)
    this.camera.lookAt(0, 0.96, 0)
    this.camera.updateProjectionMatrix()
  }

  setPaused(paused: boolean) {
    this.paused = paused
    if (!paused) this.lastT = performance.now()
  }

  setMap(mapId: MapId) {
    this.currentMap = mapId
    applyLobbyLights(mapId, this.hemiLight, this.keyLight, this.rimLight)
    if (this.current && !this.reduced) {
      this.hopT = 0.001
      this.squashVel = -3.8
    }
  }

  setClass(cls: ClassId) {
    if (cls === this.currentClass) return
    this.currentClass = cls
    this.teamColor.value.copy(classTeamColor(cls))
    if (!this.gl) return
    void this.loadHero(cls, true)
  }

  private async getHeroPair(cls: ClassId, gunId: WeaponId): Promise<[Model | null, Model | null]> {
    const sKey = `soldier_${cls}` as const
    const cachedS = this.modelCache.get(sKey)
    const cachedG = this.modelCache.get(gunId)
    if (cachedS && cachedG) return [cachedS, cachedG]
    try {
      const need: (`soldier_${ClassId}` | WeaponId)[] = []
      if (!cachedS) need.push(sKey)
      if (!cachedG) need.push(gunId)
      const { models, full } = await this.lib.load(need, () => {})
      if (models[sKey]?.[0]) this.modelCache.set(sKey, models[sKey][0])
      if (models[gunId]?.[0]) this.modelCache.set(gunId, models[gunId][0])
      void full().then((all) => {
        if (this.disposed) return
        if (all[sKey]?.[0]) this.modelCache.set(sKey, all[sKey][0])
        if (all[gunId]?.[0]) this.modelCache.set(gunId, all[gunId][0])
      }).catch(() => {})
      return [this.modelCache.get(sKey) ?? null, this.modelCache.get(gunId) ?? null]
    } catch {
      return [cachedS ?? null, cachedG ?? null]
    }
  }

  private async ensureProps() {
    if (this.propLoading || (this.propModels.duck && this.propModels.bomb)) return
    this.propLoading = true
    try {
      const { models } = await this.lib.load(['duck_shell', 'party_bomb'], () => {})
      if (this.disposed) return
      const duckGeo = models.duck_shell ? flat(models.duck_shell[0]) : null
      const bombGeo = models.party_bomb ? flat(models.party_bomb[0]) : null
      if (duckGeo) this.propModels.duck = duckGeo
      if (bombGeo) this.propModels.bomb = bombGeo
    } catch { /* fallback geometric props used */ }
  }

  private async loadHero(cls: ClassId, animate: boolean) {
    const token = ++this.loadingToken
    const gunId: WeaponId = CLASSES[cls].guns[0]
    const [sModel, gModel] = await this.getHeroPair(cls, gunId)
    if (this.disposed || token !== this.loadingToken || !sModel) {
      if (!sModel && !this.current && !this.disposed) this.onFallback?.(true)
      return
    }
    this.onFallback?.(false)

    if (this.current) {
      if (animate && !this.reduced) {
        if (this.outgoing) this.scene.remove(this.outgoing.obj)
        const dir = this.anticCount % 2 === 0 ? 1 : -1
        this.anticCount++
        this.scene.add(this.current.root)
        this.outgoing = {
          obj: this.current.root,
          pos: new THREE.Vector3(0, 0, 0),
          vel: new THREE.Vector3(dir * 6.8, 5.4, -1.6),
          spin: new THREE.Vector3(dir * 4.2, dir * 11, -dir * 7.5),
          age: 0,
        }
        this.spawnPuff(0, 0.9, 0, 7)
        this.spawnConfetti(0, 1.1, 0, 12)
      } else {
        this.heroSlot.remove(this.current.root)
      }
    }

    const built = buildSoldier(sModel, gModel, this.mat)
    this.current = built
    this.heroSlot.add(built.root)
    this.teamColor.value.copy(classTeamColor(cls))

    // Reset yaw nicely towards camera on swap so gun showcase reads immediately.
    if (animate) this.targetYaw = DEFAULT_YAW

    if (animate && !this.reduced) {
      this.inAnim = 0
      this.squash = 0.24
      this.squashVel = -3.6
      this.spawnPuff(0, 0.15, 0, 6)
    } else {
      this.inAnim = 1
    }
  }

  private spawnPuff(x: number, y: number, z: number, count: number) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? 0xf6eedd : 0xe9d8bb }))
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6
      const spd = 1.4 + Math.random() * 2.1
      m.position.set(x + Math.cos(a) * 0.18, y + (Math.random() - 0.3) * 0.25, z + Math.sin(a) * 0.18)
      m.scale.setScalar(0.55 + Math.random() * 0.55)
      this.propsGroup.add(m)
      this.confetti.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * spd, 1.1 + Math.random() * 1.8, Math.sin(a) * spd),
        spin: new THREE.Vector3(Math.random() * 4, Math.random() * 4, Math.random() * 4),
        life: 0,
        maxLife: 0.48 + Math.random() * 0.25,
      })
    }
  }

  private spawnConfetti(x: number, y: number, z: number, count: number) {
    for (let i = 0; i < count; i++) {
      const col = CONFETTI_COLOURS[i % CONFETTI_COLOURS.length]
      const m = new THREE.Mesh(this.confettiGeo, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }))
      const a = Math.random() * Math.PI * 2
      const spd = 1.5 + Math.random() * 2.8
      m.position.set(x, y, z)
      this.propsGroup.add(m)
      this.confetti.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * spd, 2.4 + Math.random() * 3.2, Math.sin(a) * spd),
        spin: new THREE.Vector3(Math.random() * 11, Math.random() * 11, Math.random() * 11),
        life: 0,
        maxLife: 0.9 + Math.random() * 0.5,
      })
    }
  }

  private makeFallbackDuck(): THREE.Group {
    const g = new THREE.Group()
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xf7e07f })
    const billMat = new THREE.MeshLambertMaterial({ color: 0xdd6a3f })
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), bodyMat)
    body.scale.set(0.95, 0.78, 1.15)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), bodyMat)
    head.position.set(0, 0.26, -0.18)
    const bill = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 8), billMat)
    bill.rotation.x = -Math.PI / 2
    bill.position.set(0, 0.24, -0.37)
    g.add(body, head, bill)
    return g
  }

  private makeFallbackBomb(): THREE.Group {
    const g = new THREE.Group()
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshLambertMaterial({ color: 0xd95f45 }))
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 6, 16), new THREE.MeshLambertMaterial({ color: 0xf6eedd }))
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6), new THREE.MeshLambertMaterial({ color: 0x17261f }))
    fuse.position.y = 0.26
    g.add(shell, band, fuse)
    return g
  }

  private triggerAntic() {
    this.anticCount++
    const pick = this.anticCount % 4
    if (pick === 0) {
      this.hopT = 0.001
      this.squashVel = -4.2
      this.spawnPuff(0, 0.18, 0, 4)
      return
    }
    if (pick === 1 || pick === 3) {
      const obj = this.propModels.duck ? new THREE.Mesh(this.propModels.duck, this.mat) : this.makeFallbackDuck()
      obj.scale.setScalar(pick === 1 ? 1.55 : 1.35)
      this.propsGroup.add(obj)
      if (pick === 1) {
        const fromLeft = this.anticCount % 8 < 4
        this.flying.push({
          obj,
          pos: new THREE.Vector3(fromLeft ? -2.4 : 2.4, 2.5, -0.8),
          vel: new THREE.Vector3(fromLeft ? 3.2 : -3.2, 0.6, 0.1),
          spin: new THREE.Vector3(4.5, 6.2, fromLeft ? -5.8 : 5.8),
          gravity: 4.8,
          bounces: 0,
          kind: 'duck',
          age: 0,
          maxAge: 2.3,
        })
      } else {
        this.flying.push({
          obj,
          pos: new THREE.Vector3((Math.random() > 0.5 ? 1 : -1) * 1.15, -0.4, -1.2),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.9, 6.6, 0.2),
          spin: new THREE.Vector3(7.4, 4.1, 6.2),
          gravity: 7.2,
          bounces: 0,
          kind: 'duck',
          age: 0,
          maxAge: 2.2,
        })
        this.spawnPuff(0, 0.2, -1.1, 5)
      }
      return
    }
    const bomb = this.propModels.bomb ? new THREE.Mesh(this.propModels.bomb, this.mat) : this.makeFallbackBomb()
    bomb.scale.setScalar(1.3)
    this.propsGroup.add(bomb)
    this.flying.push({
      obj: bomb,
      pos: new THREE.Vector3(-2.1, 1.5, 0.7),
      vel: new THREE.Vector3(2.9, 1.2, -0.15),
      spin: new THREE.Vector3(4.2, 2.5, -6.5),
      gravity: 9.8,
      bounces: 2,
      kind: 'bomb',
      age: 0,
      maxAge: 1.45,
    })
  }

  private tick = (now: number) => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.tick)
    if (this.paused || document.hidden || !this.gl) {
      this.lastT = now
      return
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000))
    this.lastT = now
    this.time += dt

    if (!this.dragging) {
      this.targetYaw += this.yawVel * dt
      this.yawVel *= Math.exp(-5.5 * dt)
      if (!this.reduced) this.targetYaw += Math.sin(this.time * 0.42) * 0.06 * dt
    }
    this.yaw += (this.targetYaw - this.yaw) * (1 - Math.exp(-12 * dt))

    if (this.inAnim < 1) this.inAnim = Math.min(1, this.inAnim + dt * 2.9)
    const p = this.inAnim
    const easeOut = 1 - Math.pow(1 - p, 3)
    const dropY = p < 1 ? (1 - easeOut) * 3.4 : 0
    const spinIn = p < 1 ? (1 - easeOut) * Math.PI * 2.0 : 0

    if (this.hopT > 0) {
      this.hopT += dt * 2.1
      if (this.hopT >= 1) {
        this.hopT = 0
        this.hopY = 0
        this.hopSpin = 0
        this.squashVel = 4.6
      } else {
        this.hopY = Math.sin(this.hopT * Math.PI) * 0.72
        this.hopSpin = this.hopT * Math.PI * 2
      }
    }

    this.squashVel += (-this.squash * 190 - this.squashVel * 11) * dt
    this.squash += this.squashVel * dt
    const sy = Math.max(0.76, Math.min(1.24, 1 - this.squash))
    const sxz = 1 / Math.sqrt(sy)

    this.heroSlot.position.set(0, dropY + this.hopY, 0)
    this.heroSlot.rotation.set(0, this.yaw + spinIn + this.hopSpin, 0)
    this.heroSlot.scale.set(sxz, sy, sxz)

    if (this.current) applyClassIdle(this.current, this.currentClass, this.time, 0, this.hopY, this.squash)

    if (this.outgoing) {
      const o = this.outgoing
      o.age += dt
      o.vel.y -= 9.8 * dt
      o.pos.addScaledVector(o.vel, dt)
      o.obj.position.copy(o.pos)
      o.obj.rotation.x += o.spin.x * dt
      o.obj.rotation.y += o.spin.y * dt
      o.obj.rotation.z += o.spin.z * dt
      if (o.age > 0.9) {
        this.scene.remove(o.obj)
        this.outgoing = null
      }
    }

    if (!this.reduced && !this.dragging) {
      this.nextAntic -= dt
      if (this.nextAntic <= 0) {
        this.triggerAntic()
        this.nextAntic = 6.2 + Math.random() * 4.5
      }
    }

    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]
      f.age += dt
      f.vel.y -= f.gravity * dt
      f.pos.addScaledVector(f.vel, dt)
      if (f.kind === 'bomb' && f.pos.y < 0.24 && f.bounces > 0 && f.vel.y < 0) {
        f.pos.y = 0.24
        f.vel.y = Math.abs(f.vel.y) * 0.62
        f.bounces--
        this.spawnPuff(f.pos.x, 0.1, f.pos.z, 3)
      }
      f.obj.position.copy(f.pos)
      f.obj.rotation.x += f.spin.x * dt
      f.obj.rotation.y += f.spin.y * dt
      f.obj.rotation.z += f.spin.z * dt
      if (f.age >= f.maxAge) {
        if (f.kind === 'bomb') {
          this.spawnConfetti(f.pos.x, f.pos.y + 0.15, f.pos.z, 18)
          this.spawnPuff(f.pos.x, f.pos.y + 0.1, f.pos.z, 5)
        }
        this.propsGroup.remove(f.obj)
        this.flying.splice(i, 1)
      }
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i]
      c.life += dt
      c.vel.y -= 5.4 * dt
      c.mesh.position.addScaledVector(c.vel, dt)
      c.mesh.rotation.x += c.spin.x * dt
      c.mesh.rotation.y += c.spin.y * dt
      c.mesh.rotation.z += c.spin.z * dt
      c.mesh.scale.setScalar(Math.max(0, 1 - c.life / c.maxLife))
      if (c.life >= c.maxLife) {
        this.propsGroup.remove(c.mesh)
        ;(c.mesh.material as THREE.Material).dispose()
        this.confetti.splice(i, 1)
      }
    }

    this.gl.render(this.scene, this.camera)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.ro?.disconnect()
    this.host.removeEventListener('pointerdown', this.onDown)
    window.removeEventListener('pointermove', this.onMove)
    window.removeEventListener('pointerup', this.onUp)
    window.removeEventListener('pointercancel', this.onUp)

    for (const c of this.confetti) {
      this.propsGroup.remove(c.mesh)
      ;(c.mesh.material as THREE.Material).dispose()
    }
    this.confetti = []
    this.flying = []
    this.puffGeo.dispose()
    this.confettiGeo.dispose()
    this.mat.dispose()

    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry?.dispose?.()
        for (const mt of [m.material].flat()) mt?.dispose?.()
      }
    })
    this.modelCache.clear()

    if (this.gl) {
      const ctx = this.gl.getContext()
      this.gl.dispose()
      ctx?.getExtension('WEBGL_lose_context')?.loseContext()
      this.canvas.remove()
      this.gl = null
    }
  }
}
