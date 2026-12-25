// Living 3D hero stage for the YEET start & room screens.
// Renders only the chosen class model + primary gun on a compact transparent canvas,
// supports drag-to-spin, YEET throw class swaps, and periodic silly idle antics.
// Disposed completely when a match starts so gameplay pays zero memory or frame cost.
import * as THREE from 'three'
import { CLASSES } from '../../shared/constants.ts'
import { getMap } from '../../shared/maps.ts'
import type { ClassId, MapId, Player, WeaponId } from '../../shared/types.ts'
import { TEAM_COLOURS } from '../render/actors.ts'
import { Library, flat, type Model } from '../render/models.ts'
import { GLOW, paintMaterial } from '../render/pool.ts'
import { pose, type Angles, type Motion } from '../render/pose.ts'

type Part = 'body' | 'head' | 'arm_l' | 'arm_r' | 'hand' | 'leg_l' | 'leg_r' | 'shin_l' | 'shin_r'

interface BuiltSoldier {
  root: THREE.Group
  joints: Partial<Record<Part, THREE.Group>>
  weaponPivot: THREE.Group
  model: Model
  gun: THREE.Object3D | null
}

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

// Yaw 0 faces -Z (away from camera at +Z), so rotate ~PI to face the player in a heroic 3/4 stance!
const DEFAULT_YAW = Math.PI - 0.34
const CONFETTI_COLOURS = [0xd95f45, 0x3c7871, 0xf6eedd, 0xf7e07f, 0x64864d, 0xb0502f]

function makePuffGeo() {
  return new THREE.IcosahedronGeometry(0.18, 0)
}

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
  private keyLight = new THREE.DirectionalLight(0xfff0d6, 2.2)
  private rimLight = new THREE.DirectionalLight(0x86c4b7, 1.15)
  private hemiLight = new THREE.HemisphereLight(0xfff4df, 0x4c614c, 1.45)
  private pedestal = new THREE.Group()
  private heroSlot = new THREE.Group()
  private propsGroup = new THREE.Group()
  private lib = new Library()
  private modelCache = new Map<string, Model>()
  private mat: THREE.MeshLambertMaterial
  private teamColor = { value: TEAM_COLOURS[1].clone() }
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

  // Drag-to-spin state with gentle inertia.
  private yaw = DEFAULT_YAW
  private targetYaw = DEFAULT_YAW
  private yawVel = 0
  private dragging = false
  private dragMoved = false
  private lastX = 0
  private pointerId = -1

  // Class swap bounce-in & tap-hop springs.
  private inAnim = 1
  private hopT = 0
  private hopY = 0
  private hopSpin = 0
  private squash = 0
  private squashVel = 0

  // Idle chaos antics.
  private nextAntic = 4.5
  private anticCount = 0
  private flying: FlyingProp[] = []
  private confetti: ConfettiPiece[] = []
  private puffGeo = makePuffGeo()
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

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'y-stage-canvas'
    this.canvas.setAttribute('aria-hidden', 'true')
    this.mat = paintMaterial(this.teamColor)

    const preview = document.documentElement.classList.contains('preview')
    if (preview) {
      this.onFallback?.(true)
      return
    }

    try {
      const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
      this.gl = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: !phone,
        powerPreference: phone ? 'low-power' : 'default',
      })
      this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.25 : 1.75))
      this.gl.toneMapping = THREE.ACESFilmicToneMapping
      this.gl.toneMappingExposure = 1.05
      this.gl.outputColorSpace = THREE.SRGBColorSpace
    } catch {
      this.gl = null
      this.onFallback?.(true)
      return
    }

    this.onFallback?.(false)
    this.host.appendChild(this.canvas)
    GLOW.value = 0.25

    // Lighting rig: warm front-3/4 key, cool teal back-rim, soft sky/ground hemisphere.
    this.keyLight.position.set(3.2, 4.8, 4.2)
    this.rimLight.position.set(-3.6, 2.8, -3.2)
    this.scene.add(this.hemiLight, this.keyLight, this.rimLight)

    // Bevelled painted pedestal matching the palette (no voxels, crisp low-poly solid).
    this.buildPedestal()
    this.scene.add(this.pedestal, this.heroSlot, this.propsGroup)

    // Camera frames the full soldier AND full circular pedestal cleanly with generous breathing room.
    this.camera.position.set(0, 1.52, 5.25)
    this.camera.lookAt(0, 0.94, 0)

    this.applyMapLook(this.currentMap)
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

  private buildPedestal() {
    const rimMat = new THREE.MeshLambertMaterial({ color: 0x17261f })
    const topMat = new THREE.MeshLambertMaterial({ color: 0xe9d8bb })
    const ringMat = new THREE.MeshLambertMaterial({ color: 0xb0502f })
    const trimMat = new THREE.MeshLambertMaterial({ color: 0x3c7871 })

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.02, 0.13, 28), rimMat)
    base.position.y = -0.13

    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.9, 0.08, 28), ringMat)
    lip.position.y = -0.05

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.82, 0.05, 28), topMat)
    deck.position.y = -0.01

    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.026, 6, 36), trimMat)
    arc.rotation.x = Math.PI / 2
    arc.position.y = 0.012

    // Soft flat contact shadow disc right under the boots.
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x17261f, transparent: true, opacity: 0.28, depthWrite: false })
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.56, 24), shadowMat)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.018

    this.pedestal.add(base, lip, deck, arc, shadow)
  }

  private applyMapLook(mapId: MapId) {
    try {
      const look = getMap(mapId).look
      if (look.night) {
        this.hemiLight.color.setHex(0xdff0ec)
        this.hemiLight.groundColor.setHex(0x283635)
        this.hemiLight.intensity = 1.65
        this.keyLight.color.setHex(0xffebd0)
        this.keyLight.intensity = 2.35
        this.rimLight.color.setHex(0x74cfc2)
        this.rimLight.intensity = 1.45
        GLOW.value = 0.85
      } else {
        this.hemiLight.color.setHex(0xfff4df)
        this.hemiLight.groundColor.setHex(0x526350)
        this.hemiLight.intensity = 1.45
        this.keyLight.color.setHex(look.sunColour).lerp(new THREE.Color(0xfff0d6), 0.55)
        this.keyLight.intensity = 2.2
        this.rimLight.color.setHex(0x86c4b7)
        this.rimLight.intensity = 1.15
        GLOW.value = 0.25
      }
    } catch { /* map not built yet */ }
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
      // Cheeky little hop-spin when clicked!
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
    // Pull back on wide/short viewports so full hat tip AND full pedestal bottom never crop!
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
    this.applyMapLook(mapId)
    if (this.current && !this.reduced) {
      // Tiny celebratory jump when switching maps!
      this.hopT = 0.001
      this.squashVel = -3.8
    }
  }

  setClass(cls: ClassId) {
    if (cls === this.currentClass) return
    this.currentClass = cls
    this.teamColor.value.copy(TEAM_COLOURS[cls === 'scout' || cls === 'medic' || cls === 'sniper' ? 2 : 1])
    if (!this.gl) return
    void this.loadHero(cls, true)
  }

  private async getModel(name: `soldier_${ClassId}` | WeaponId | 'duck_shell' | 'party_bomb'): Promise<Model | null> {
    const cached = this.modelCache.get(name)
    if (cached) return cached
    try {
      const { models, full } = await this.lib.load([name], () => {})
      const light = models[name]?.[0]
      if (light) this.modelCache.set(name, light)
      // Upgrade to full detail in background without blocking.
      void full().then((all) => {
        const hi = all[name]?.[0]
        if (hi && !this.disposed) this.modelCache.set(name, hi)
      }).catch(() => {})
      return light ?? null
    } catch {
      return null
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
    } catch { /* fallback geometric duck/bomb still works */ }
  }

  private buildSoldier(model: Model, gunModel: Model | null): BuiltSoldier {
    const root = new THREE.Group()
    const byName = new Map<string, THREE.Group>()
    const joints: Partial<Record<Part, THREE.Group>> = {}

    // Base mesh on root joint if any
    const rootJoint = model.find((j) => j.name === '')
    if (rootJoint?.geo) root.add(new THREE.Mesh(rootJoint.geo, this.mat))

    for (const j of model) {
      if (!j.name) continue
      const g = new THREE.Group()
      g.name = j.name
      const parentJoint = model.find((p) => p.name === j.parent)
      if (parentJoint) {
        g.position.copy(j.pivot).sub(parentJoint.pivot)
      } else {
        g.position.copy(j.pivot)
      }
      if (j.geo) g.add(new THREE.Mesh(j.geo, this.mat))
      byName.set(j.name, g)
      joints[j.name as Part] = g
      const parentObj = j.parent ? byName.get(j.parent) : root
      ;(parentObj ?? root).add(g)
    }

    const weaponPivot = new THREE.Group()
    let gun: THREE.Object3D | null = null
    const gunGeo = gunModel ? flat(gunModel) : null
    if (gunGeo) {
      gun = new THREE.Mesh(gunGeo, this.mat)
      weaponPivot.add(gun)
    }
    const hand = joints.hand ?? joints.arm_r ?? root
    hand.add(weaponPivot)

    return { root, joints, weaponPivot, model, gun }
  }

  private async loadHero(cls: ClassId, animate: boolean) {
    const token = ++this.loadingToken
    const gunId: WeaponId = CLASSES[cls].guns[0]
    const [sModel, gModel] = await Promise.all([
      this.getModel(`soldier_${cls}`),
      this.getModel(gunId),
    ])
    if (this.disposed || token !== this.loadingToken || !sModel) {
      if (!sModel && !this.current && !this.disposed) this.onFallback?.(true)
      return
    }
    this.onFallback?.(false)

    // YEET the outgoing hero spinning off-stage!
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

    const built = this.buildSoldier(sModel, gModel)
    this.current = built
    this.heroSlot.add(built.root)

    // Give each class a bright unmistakable team accent so switching feels dramatic.
    this.teamColor.value.copy(TEAM_COLOURS[cls === 'scout' || cls === 'medic' || cls === 'sniper' ? 2 : 1])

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
      // Hero does a cheeky hop-spin!
      this.hopT = 0.001
      this.squashVel = -4.2
      this.spawnPuff(0, 0.18, 0, 4)
      return
    }
    if (pick === 1 || pick === 3) {
      // Giant rubber duck tumbles past diagonally OR gets launched straight up behind!
      const obj = this.propModels.duck
        ? new THREE.Mesh(this.propModels.duck, this.mat)
        : this.makeFallbackDuck()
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
        // Launched straight up from behind the hero!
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
    // Party bomb bounces across the floor and pops confetti!
    const bomb = this.propModels.bomb
      ? new THREE.Mesh(this.propModels.bomb, this.mat)
      : this.makeFallbackBomb()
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

  private applyPose(s: BuiltSoldier, t: number) {
    const fakePlayer: Player = {
      id: 1, name: '', bot: false, team: 1, cls: this.currentClass,
      pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 },
      yaw: 0, pitch: Math.sin(t * 1.1) * 0.04,
      grounded: this.hopY <= 0.02, sliding: false,
      hook: null, zip: null, hookWait: 0, abilityWait: 0,
      hp: 100, alive: true, weapon: CLASSES[this.currentClass].guns[0],
      guns: [...CLASSES[this.currentClass].guns], ammo: {},
      reloading: false, reload: 0, vehicle: null, seat: 0,
      kills: 0, deaths: 0, score: 0, lastSeq: 0,
    }
    const motion: Motion = {
      phase: 0, recoil: 0, flinch: 0,
      airborne: this.hopY > 0.02 ? 0.35 : 0,
      ride: 0, land: Math.max(0, this.squash * 0.8),
    }
    const P = pose(fakePlayer, motion, 0, Math.sin(t * 0.9) * 0.03, false, t)
    const setAngles = (part: Part, a: Angles) => {
      const g = s.joints[part]
      if (g) g.rotation.set(a[0], a[1], a[2], 'XYZ')
    }
    // Use the game's own authentic two-handed weapon grip from pose.ts so arms & shoulders match in-game!
    setAngles('body', [P.body[0] * 0.5 + Math.sin(t * 1.9) * 0.015, P.body[1] * 0.65 + Math.sin(t * 0.7) * 0.04, P.body[2]])
    setAngles('head', [P.head[0] * 0.5 + Math.sin(t * 1.4) * 0.035, -P.body[1] * 0.55 + Math.sin(t * 0.55) * 0.16, Math.sin(t * 0.8) * 0.025])
    setAngles('arm_l', P.arm_l)
    setAngles('arm_r', P.arm_r)
    setAngles('leg_l', P.leg_l)
    setAngles('leg_r', P.leg_r)
    setAngles('shin_l', [-P.knee_l, 0, 0])
    setAngles('shin_r', [-P.knee_r, 0, 0])

    if (s.gun) {
      // Align rifle squarely with the two-handed grip from pose.ts (counter arm_r's pitch).
      s.weaponPivot.rotation.set(-P.arm_r[0] + P.gunPitch, P.gunYaw, -P.arm_r[2], 'YXZ')
    }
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

    // Smooth drag-to-spin with inertia.
    if (!this.dragging) {
      this.targetYaw += this.yawVel * dt
      this.yawVel *= Math.exp(-5.5 * dt)
      if (!this.reduced) {
        // Very gentle idle sway when resting.
        this.targetYaw += Math.sin(this.time * 0.45) * 0.08 * dt
      }
    }
    this.yaw += (this.targetYaw - this.yaw) * (1 - Math.exp(-12 * dt))

    // Class swap fly-in animation.
    if (this.inAnim < 1) {
      this.inAnim = Math.min(1, this.inAnim + dt * 2.9)
    }
    const p = this.inAnim
    const easeOutBack = 1 - Math.pow(1 - p, 3)
    const dropY = p < 1 ? (1 - easeOutBack) * 3.4 : 0
    const spinIn = p < 1 ? (1 - easeOutBack) * Math.PI * 2.0 : 0

    // Click/idle hop-spin.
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

    // Squash & stretch landing spring.
    this.squashVel += (-this.squash * 190 - this.squashVel * 11) * dt
    this.squash += this.squashVel * dt
    const sy = Math.max(0.76, Math.min(1.24, 1 - this.squash))
    const sxz = 1 / Math.sqrt(sy)

    this.heroSlot.position.set(0, dropY + this.hopY, 0)
    this.heroSlot.rotation.set(0, this.yaw + spinIn + this.hopSpin, 0)
    this.heroSlot.scale.set(sxz, sy, sxz)

    if (this.current) this.applyPose(this.current, this.time)

    // Outgoing YEETed hero.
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

    // Idle chaos timer.
    if (!this.reduced && !this.dragging) {
      this.nextAntic -= dt
      if (this.nextAntic <= 0) {
        this.triggerAntic()
        this.nextAntic = 6.2 + Math.random() * 4.5
      }
    }

    // Update flying ducks & bouncing party bombs.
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

    // Update confetti & puff particles.
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i]
      c.life += dt
      c.vel.y -= 5.4 * dt
      c.mesh.position.addScaledVector(c.vel, dt)
      c.mesh.rotation.x += c.spin.x * dt
      c.mesh.rotation.y += c.spin.y * dt
      c.mesh.rotation.z += c.spin.z * dt
      const left = Math.max(0, 1 - c.life / c.maxLife)
      c.mesh.scale.setScalar(left)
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
      // Force GPU context release immediately so gameplay has full memory headroom.
      ctx?.getExtension('WEBGL_lose_context')?.loseContext()
      this.canvas.remove()
      this.gl = null
    }
  }
}
