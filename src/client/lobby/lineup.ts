// Living 3D pedestal lineup for the room screen.
// Every human player stands on their own wooden box in their real class model + weapon;
// joining drops them spinning in, leaving YEETs them tumbling up and off-screen.
import * as THREE from 'three'
import { CLASSES } from '../../shared/constants.ts'
import type { ClassId, MapId, Player, WeaponId } from '../../shared/types.ts'
import { gunOf, Library, type GunName, type Model } from '../render/models.ts'
import { paintMaterial } from '../render/pool.ts'
import { applyClassIdle, applyLobbyLights, buildPedestal, buildSoldier, classTeamColor, CONFETTI_COLOURS, type BuiltSoldier } from './hero.ts'

interface SlotActor {
  id: number
  cls: ClassId
  team: number
  mat: THREE.MeshLambertMaterial
  teamColor: { value: THREE.Color }
  pedestal: THREE.Group
  slot: THREE.Group
  soldier: BuiltSoldier | null
  phase: number
  inAnim: number
  squash: number
  squashVel: number
  targetX: number
  targetZ: number
  curX: number
  curZ: number
  yaw: number
}

interface Outgoing {
  obj: THREE.Object3D
  pos: THREE.Vector3
  vel: THREE.Vector3
  spin: THREE.Vector3
  age: number
}

interface ConfettiPiece {
  mesh: THREE.Mesh
  vel: THREE.Vector3
  spin: THREE.Vector3
  life: number
  maxLife: number
}

export class RoomLineup {
  readonly canvas: HTMLCanvasElement
  private gl: THREE.WebGLRenderer | null = null
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(34, 2, 0.1, 60)
  private keyLight = new THREE.DirectionalLight(0xfff0d6, 2.25)
  private rimLight = new THREE.DirectionalLight(0x86c4b7, 1.2)
  private hemiLight = new THREE.HemisphereLight(0xfff4df, 0x526350, 1.48)
  private stageGroup = new THREE.Group()
  private fxGroup = new THREE.Group()
  private lib = new Library()
  private modelCache = new Map<string, Model>()
  private actors = new Map<number, SlotActor>()
  private outgoing: Outgoing[] = []
  private confetti: ConfettiPiece[] = []
  private puffGeo = new THREE.IcosahedronGeometry(0.16, 0)
  private confettiGeo = new THREE.PlaneGeometry(0.1, 0.06)
  private reduced = false
  private disposed = false
  private raf = 0
  private lastT = 0
  private time = 0
  private ro: ResizeObserver | null = null
  private host: HTMLElement
  private onFallback?: (active: boolean) => void
  readonly usingFallback: boolean

  constructor(opts: { host: HTMLElement; mapId: MapId; onFallback?(active: boolean): void }) {
    this.host = opts.host
    this.onFallback = opts.onFallback
    this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'y-lineup-canvas'
    this.canvas.setAttribute('aria-hidden', 'true')

    if (document.documentElement.classList.contains('preview')) {
      this.usingFallback = true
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
      this.usingFallback = false
    } catch {
      this.gl = null
      this.usingFallback = true
      this.onFallback?.(true)
      return
    }

    this.onFallback?.(false)
    this.host.appendChild(this.canvas)
    this.keyLight.position.set(4, 6, 6)
    this.rimLight.position.set(-4, 4, -5)
    this.scene.add(this.hemiLight, this.keyLight, this.rimLight, this.stageGroup, this.fxGroup)

    applyLobbyLights(opts.mapId, this.hemiLight, this.keyLight, this.rimLight)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(this.host)
    this.resize()

    this.lastT = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  setMap(mapId: MapId) {
    applyLobbyLights(mapId, this.hemiLight, this.keyLight, this.rimLight)
  }

  resize() {
    if (!this.gl || this.disposed) return
    const w = Math.max(200, Math.round(this.host.clientWidth || 800))
    const h = Math.max(120, Math.round(this.host.clientHeight || 280))
    this.gl.setSize(w, h, false)
    this.camera.aspect = w / h
    this.fitCamera(this.actors.size)
  }

  private fitCamera(count: number) {
    const n = Math.max(1, count)
    const spacing = n <= 3 ? 2.15 : n <= 5 ? 1.95 : 1.75
    const span = (n - 1) * spacing + 2.1
    const vFov = (this.camera.fov * Math.PI) / 180
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(1, this.camera.aspect))
    const distByW = (span / 2) / Math.tan(hFov / 2) * 1.16
    const distByH = 5.4
    const z = Math.max(distByH, distByW)
    this.camera.position.set(0, 1.48 + (z - 5.4) * 0.08, z)
    this.camera.lookAt(0, 0.85, 0)
    this.camera.updateProjectionMatrix()
  }

  /** Syncs the 3D pedestal row to the current human players. */
  syncPlayers(players: Player[]) {
    if (!this.gl || this.disposed) return
    const seen = new Set<number>()
    const n = players.length
    const spacing = n <= 3 ? 2.15 : n <= 5 ? 1.95 : 1.75

    // Remove leavers by YEETing them tumbling off-screen!
    for (const [id, actor] of this.actors) {
      if (players.some((p) => p.id === id)) continue
      this.actors.delete(id)
      this.yeetOut(actor)
      this.stageGroup.remove(actor.pedestal)
    }

    players.forEach((p, i) => {
      seen.add(p.id)
      const tx = (i - (n - 1) / 2) * spacing
      const tz = -Math.abs(i - (n - 1) / 2) * 0.24
      const yaw = Math.PI - (tx * 0.08)

      let a = this.actors.get(p.id)
      if (!a) {
        const teamColor = { value: classTeamColor(p.cls, p.team) }
        const mat = paintMaterial(teamColor)
        const pedestal = buildPedestal(0.88)
        const slot = new THREE.Group()
        slot.position.set(tx, 0, tz)
        pedestal.position.set(tx, 0, tz)
        this.stageGroup.add(pedestal, slot)
        a = {
          id: p.id, cls: p.cls, team: p.team, mat, teamColor, pedestal, slot,
          soldier: null, phase: p.id * 1.37, inAnim: this.reduced ? 1 : 0,
          squash: this.reduced ? 0 : 0.25, squashVel: -3.2,
          targetX: tx, targetZ: tz, curX: tx, curZ: tz, yaw,
        }
        this.actors.set(p.id, a)
        void this.populate(a, p.cls, true)
      } else {
        a.targetX = tx
        a.targetZ = tz
        a.yaw = yaw
        if (a.team !== p.team) {
          a.team = p.team
          a.teamColor.value.copy(classTeamColor(p.cls, p.team))
        }
        if (a.cls !== p.cls) {
          a.cls = p.cls
          a.teamColor.value.copy(classTeamColor(p.cls, p.team))
          void this.populate(a, p.cls, true)
        }
      }
    })

    this.fitCamera(this.actors.size)
  }

  private yeetOut(a: SlotActor) {
    if (!a.soldier) return
    const dir = a.curX >= 0 ? 1 : -1
    if (!this.reduced) {
      this.stageGroup.add(a.soldier.root)
      a.soldier.root.position.set(a.curX, 0, a.curZ)
      this.outgoing.push({
        obj: a.soldier.root,
        pos: new THREE.Vector3(a.curX, 0, a.curZ),
        vel: new THREE.Vector3(dir * 5.2, 6.2, -1.5),
        spin: new THREE.Vector3(dir * 4.5, dir * 10, -dir * 7),
        age: 0,
      })
      this.spawnBurst(a.curX, 0.85, a.curZ, 10)
    }
    this.stageGroup.remove(a.slot)
    a.mat.dispose()
  }

  private async getHeroPair(cls: ClassId, gunId: GunName): Promise<[Model | null, Model | null]> {
    const sKey = `soldier_${cls}` as const
    const cachedS = this.modelCache.get(sKey)
    const cachedG = this.modelCache.get(gunId)
    if (cachedS && cachedG) return [cachedS, cachedG]
    try {
      const need: (`soldier_${ClassId}` | GunName)[] = []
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
    } catch { return [cachedS ?? null, cachedG ?? null] }
  }

  private async populate(a: SlotActor, cls: ClassId, animate: boolean) {
    const gunId: WeaponId = CLASSES[cls].guns[0]
    const [sModel, gModel] = await this.getHeroPair(cls, gunOf(gunId, cls))
    if (this.disposed || !this.actors.has(a.id) || a.cls !== cls || !sModel) return
    if (a.soldier) {
      if (animate && !this.reduced) {
        const old = a.soldier.root
        this.stageGroup.add(old)
        old.position.set(a.curX, 0, a.curZ)
        this.outgoing.push({
          obj: old,
          pos: new THREE.Vector3(a.curX, 0, a.curZ),
          vel: new THREE.Vector3((Math.random() > 0.5 ? 1 : -1) * 4.5, 5.4, -1.2),
          spin: new THREE.Vector3(5, 9, -6),
          age: 0,
        })
      } else {
        a.slot.remove(a.soldier.root)
      }
    }
    const built = buildSoldier(sModel, gModel, a.mat)
    a.soldier = built
    a.slot.add(built.root)
    if (animate && !this.reduced) {
      a.inAnim = 0
      a.squash = 0.22
      a.squashVel = -3.4
      this.spawnBurst(a.targetX, 0.25, a.targetZ, 8)
    } else {
      a.inAnim = 1
    }
  }

  private spawnBurst(x: number, y: number, z: number, count: number) {
    for (let i = 0; i < count; i++) {
      const isPuff = i % 3 === 0
      const geo = isPuff ? this.puffGeo : this.confettiGeo
      const col = isPuff ? 0xf6eedd : CONFETTI_COLOURS[i % CONFETTI_COLOURS.length]
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }))
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5
      const spd = 1.1 + Math.random() * 2.1
      m.position.set(x, y, z)
      this.fxGroup.add(m)
      this.confetti.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.0 + Math.random() * 2.8, Math.sin(ang) * spd),
        spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
      })
    }
  }

  private tick = (now: number) => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.tick)
    if (document.hidden || !this.gl) { this.lastT = now; return }
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000))
    this.lastT = now
    this.time += dt

    const ease = 1 - Math.exp(-8 * dt)
    for (const a of this.actors.values()) {
      a.curX += (a.targetX - a.curX) * ease
      a.curZ += (a.targetZ - a.curZ) * ease
      a.pedestal.position.set(a.curX, 0, a.curZ)

      if (a.inAnim < 1) a.inAnim = Math.min(1, a.inAnim + dt * 2.6)
      const p = a.inAnim
      const eOut = 1 - Math.pow(1 - p, 3)
      const dropY = p < 1 ? (1 - eOut) * 3.8 : 0
      const spinIn = p < 1 ? (1 - eOut) * Math.PI * 2 : 0

      a.squashVel += (-a.squash * 190 - a.squashVel * 11) * dt
      a.squash += a.squashVel * dt
      const sy = Math.max(0.76, Math.min(1.24, 1 - a.squash))
      const sxz = 1 / Math.sqrt(sy)

      a.slot.position.set(a.curX, dropY, a.curZ)
      a.slot.rotation.set(0, a.yaw + spinIn, 0)
      a.slot.scale.set(sxz, sy, sxz)

      if (a.soldier) applyClassIdle(a.soldier, a.cls, this.time, a.phase, 0, a.squash)
    }

    for (let i = this.outgoing.length - 1; i >= 0; i--) {
      const o = this.outgoing[i]
      o.age += dt
      o.vel.y -= 10 * dt
      o.pos.addScaledVector(o.vel, dt)
      o.obj.position.copy(o.pos)
      o.obj.rotation.x += o.spin.x * dt
      o.obj.rotation.y += o.spin.y * dt
      o.obj.rotation.z += o.spin.z * dt
      if (o.age > 0.95) {
        this.stageGroup.remove(o.obj)
        this.outgoing.splice(i, 1)
      }
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i]
      c.life += dt
      c.vel.y -= 5.8 * dt
      c.mesh.position.addScaledVector(c.vel, dt)
      c.mesh.rotation.x += c.spin.x * dt
      c.mesh.rotation.y += c.spin.y * dt
      c.mesh.rotation.z += c.spin.z * dt
      c.mesh.scale.setScalar(Math.max(0, 1 - c.life / c.maxLife))
      if (c.life >= c.maxLife) {
        this.fxGroup.remove(c.mesh)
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

    for (const c of this.confetti) {
      this.fxGroup.remove(c.mesh)
      ;(c.mesh.material as THREE.Material).dispose()
    }
    this.confetti = []
    this.outgoing = []
    this.puffGeo.dispose()
    this.confettiGeo.dispose()

    for (const a of this.actors.values()) a.mat.dispose()
    this.actors.clear()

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
