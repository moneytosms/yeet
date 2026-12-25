// The start screen's scene: your hero standing inside the chosen map, with a little life around.
// It has no renderer of its own. The game's draws it, seen by a cameraman nobody sees: a player looking through a
// long lens. `drawLobby` takes the place of `renderer.orbit` while a LobbyStage is up; the stage's host is an empty
// box over the picture that takes the drags and taps.
import { CLASSES, PLAYER } from '../../shared/constants.ts'
import { getMap } from '../../shared/maps.ts'
import type { ClassId, GameEvent, Goal, MapId, Player, Snapshot, Vec3 } from '../../shared/types.ts'
import type { CameraState, GameRenderer } from '../render/api.ts'
import { floorBelow } from '../render/near.ts'

/** Where the hero stands, the height to look for the floor from, and the way the camera looks. */
export interface Spot {
  x: number; z: number; y: number; yaw: number
   /** Where the duck hops and where people are thrown from, in metres right of and behind the hero. */
  duck: [number, number]; yeet: [number, number]
}
export const SPOTS: Record<MapId, Spot> = {
  island: { x: 6, z: 84, y: 60, yaw: -0.1, duck: [1.7, 19], yeet: [-12, 30] },
  volcano: { x: -114, z: 28, y: 60, yaw: 0.1, duck: [-5.6, 24], yeet: [-12, 30] },
  canyon: { x: -20, z: 100, y: 60, yaw: -0.2, duck: [2.7, 17], yeet: [-12, 26] },
  city: { x: -61, z: -24, y: 7, yaw: -0.05, duck: [-5, 19], yeet: [-8, 34] },
}

/** Degrees the lens sees from top to bottom, its height over the hero's feet, metres from it to the hero, and where the hero stands across the picture, -1 to 1. */
const LENS = 33, LOW = 0.85, FAR = 4.95, ASIDE = 0.42
const TAN = Math.tan((LENS * Math.PI) / 360)
/** What an aiming player must zoom to see that much. */
const ZOOM = Math.tan((65 * Math.PI) / 360) / TAN
/** Three quarters towards the camera, so that the whole gun shows. */
const PROUD = Math.PI + 0.42
const GRAVITY = 22, CAMERA = 1, DUCK = 1.6
/** The duck of duck ball comes with goals. These are out of sight. */
const GOALS = [0, 9].map((x): Goal => ({ pos: { x: 2000 + x, y: -500, z: 2000 }, yaw: 0, width: 1, height: 1 })) as [Goal, Goal]

export interface LobbyStageOptions {
  host: HTMLElement
  cls: ClassId
  mapId: MapId
  /** True while a picture of the hero has to stand in, because nothing draws the scene. */
  onFallback?(active: boolean): void
}

const player = (id: number, cls: ClassId, pos: Vec3, yaw: number): Player => ({
  spare: {},
  id, name: '', bot: id !== CAMERA, team: 1, cls, pos, vel: { x: 0, y: 0, z: 0 }, yaw, pitch: 0, grounded: true, sliding: false, hook: null, zip: null, hookWait: 0, abilityWait: 0,
  hp: 100, alive: true, weapon: CLASSES[cls].guns[0], guns: [...CLASSES[cls].guns], ammo: {}, reloading: false, reload: 0, vehicle: null, seat: 0, kills: 0, deaths: 0, score: 0, lastSeq: 0,
})
const teamOf = (cls: ClassId) => (cls === 'scout' || cls === 'medic' || cls === 'sniper' ? 2 : 1)

let onStage: LobbyStage | null = null
/** Draws the start screen's scene on this map. False when there is none, so that something else can be drawn. */
export function drawLobby(renderer: GameRenderer, mapId: MapId, dt: number): boolean {
  return onStage?.draw(renderer, mapId, dt) ?? false
}

export class LobbyStage {
  private cls: ClassId
  private paused = false
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private preview = document.documentElement.classList.contains('preview')
  private view: Snapshot | null = null
  private cam: CameraState = { mode: 'third', yaw: 0, pitch: 0, aiming: true, zoom: ZOOM }
  private hero!: Player
  private floor = 0
  private ids = 10
  private time = 0
  /** Turned by hand, and how fast it still turns. */
  private turn = 0
  private spin = 0
  private grip: { id: number; x: number; moved: boolean } | null = null
  private hop = false
  private flourish = 5
  private thrown: { p: Player; age: number }[] = []
  private nextYeet = 2.6
  private waiting: GameEvent[] = []
  private drawn = false
  /** How far the duck is through its hop, 0 to 1. */
  private beat = 0

  constructor(private o: LobbyStageOptions) {
    this.cls = o.cls
    o.onFallback?.(true)
    if (this.preview) return
    o.host.style.touchAction = 'pan-y'
    o.host.addEventListener('pointerdown', this.down)
    addEventListener('pointermove', this.move)
    addEventListener('pointerup', this.up)
    addEventListener('pointercancel', this.up)
    onStage = this
  }

  private down = (e: PointerEvent) => {
    if (this.paused || (e.target as HTMLElement).closest('button, input, select, a')) return
    this.grip = { id: e.pointerId, x: e.clientX, moved: false }
    this.spin = 0
  }
  private move = (e: PointerEvent) => {
    if (e.pointerId !== this.grip?.id) return
    const dx = e.clientX - this.grip.x
    this.grip.x = e.clientX
    if (Math.abs(dx) > 2) this.grip.moved = true
    this.turn += dx * 0.011
    this.spin = dx * 0.4
  }
  private up = (e: PointerEvent) => {
    if (e.pointerId !== this.grip?.id) return
    if (!this.grip.moved && !this.reduced) this.hop = true
    this.grip = null
  }

  setPaused(paused: boolean) { this.paused = paused }
  /** The scene follows the map that is drawn, so there is nothing to do until that one is here. */
  setMap(_mapId: MapId) {}
  setClass(cls: ClassId) {
    if (cls === this.cls) return
    this.cls = cls
    if (!this.view) return
    const old = this.hero, spot = SPOTS[this.view.mapId]
    this.enter(!this.reduced)
    if (this.reduced) { this.view.players = this.view.players.filter((p) => p !== old); return }
    // Out goes the old one, over the horizon, away from the menu.
    const right = { x: Math.cos(spot.yaw), z: -Math.sin(spot.yaw) }
    Object.assign(old, { alive: false, grounded: false, deaths: ++this.ids, vel: { x: right.x * 9 - Math.sin(spot.yaw) * 5, y: 9, z: right.z * 9 - Math.cos(spot.yaw) * 5 } })
    this.thrown.push({ p: old, age: 0 })
    // Confetti behind, so that the new one is seen coming.
    this.waiting.push({ t: 'gone', kind: 'bomb', pos: this.at(0.5, 3.5) })
  }

  /** The hero of the chosen class, dropped in from above or simply there. */
  private enter(fall: boolean) {
    const { x, z, yaw } = SPOTS[this.view!.mapId]
    this.hero = player(++this.ids, this.cls, { x, y: this.floor + (fall ? 3 : 0), z }, yaw + PROUD)
    this.hero.team = teamOf(this.cls)
    this.hero.grounded = !fall
    if (fall) this.hero.vel.y = -5
    this.turn = this.spin = 0
    this.flourish = 5
    // Friends have no line round them.
    for (const p of this.view!.players) p.team = this.hero.team
    this.view!.players.push(this.hero)
  }

  private begin(mapId: MapId) {
    const map = getMap(mapId), s = SPOTS[mapId]
    this.floor = floorBelow(map, s.x, s.y, s.z)
    this.thrown = []
    this.view = {
      tick: 0, mapId, mode: 'ffa', phase: 'playing', timeLeft: 300, teamScores: [0, 0, 0], winner: null, players: [player(CAMERA, 'trooper', { x: s.x, y: this.floor, z: s.z }, s.yaw)],
      vehicles: [],
      projectiles: [], pickups: [], gadgets: [], foes: [], build: false, length: 'normal', pieces: [], chaos: null, objective: {},
    }
    this.enter(false)
  }

  /** On the ground, metres right of and behind the hero. */
  private at(right: number, back: number): Vec3 {
    const { mapId } = this.view ?? { mapId: this.o.mapId }, s = SPOTS[mapId], x = s.x + Math.cos(s.yaw) * right - Math.sin(s.yaw) * back, z = s.z - Math.sin(s.yaw) * right - Math.cos(s.yaw) * back
    return { x, y: floorBelow(getMap(mapId), x, this.floor + 3, z), z }
  }

  draw(renderer: GameRenderer, mapId: MapId, dt: number): boolean {
    if (this.paused && this.drawn && this.view?.mapId === mapId) dt = 0
    if (this.view?.mapId !== mapId) { this.o.mapId = mapId; this.view = null; this.begin(mapId) }
    const view = this.view!, spot = SPOTS[mapId], step = Math.min(dt, 0.05)
    this.time += step
    view.tick = Math.floor(this.time * 30)
    this.act(step)
    if (!this.reduced) { this.duck(view, spot, step); this.yeet(view, spot, step) }

    // The camera turns away from the hero as far as puts it at the right of any shape of screen.
    // On short landscape phones, step back slightly and lift the feet so hat and boots clear the name box and nameplate for all six classes.
    const phone = innerHeight <= 520
    const far = phone ? 6.8 : FAR, low = phone ? 1.05 : LOW, feet = phone ? 0.60 : 0.66
    const wide = Math.max(1.2, innerWidth / innerHeight), away = Math.atan(ASIDE * wide * TAN), eye = view.players[0]
    const drift = this.reduced ? 0 : Math.sin(this.time * 0.22) * 0.05, yaw = spot.yaw + drift
    eye.pos = { x: spot.x + Math.sin(yaw) * far, y: this.floor + low - PLAYER.eye, z: spot.z + Math.cos(yaw) * far }
    eye.yaw = this.cam.yaw = yaw + away
    this.cam.pitch = eye.pitch = Math.atan(feet * TAN) - Math.atan(low / far)
    renderer.events(this.waiting, CAMERA)
    this.waiting = []
    renderer.frame(view, CAMERA, this.cam, step)
    if (!this.drawn) { this.drawn = true; this.o.onFallback?.(false) }
    return true
  }

  private act(dt: number) {
    const { hero } = this, spot = SPOTS[this.view!.mapId]
    if (!this.grip) { this.turn += this.spin * dt; this.spin *= Math.exp(-4 * dt); if (Math.abs(this.spin) < 0.3) this.turn -= Math.sin(this.turn) * (1 - Math.exp(-1.2 * dt)) }
    if (this.hop && hero.grounded) { hero.vel.y = 7.5; hero.grounded = false }
    this.hop = false
    if (!hero.grounded) {
      hero.vel.y -= GRAVITY * dt
      hero.pos.y += hero.vel.y * dt
      if (hero.pos.y <= this.floor) { hero.pos.y = this.floor; hero.vel.y = 0; hero.grounded = true }
    }
    if (this.reduced) { hero.yaw = spot.yaw + PROUD + this.turn; return }
    // Looks about, and now and then does something with the gun.
    const t = this.time
    hero.yaw = spot.yaw + PROUD + this.turn + Math.sin(t * 0.6) * 0.1 + Math.sin(t * 0.23) * 0.1
    hero.pitch = 0.05 + Math.sin(t * 0.8) * 0.05
    this.flourish -= dt
    if (this.flourish < -1.7) this.flourish = 7 + Math.random() * 5
    hero.reloading = this.flourish < 0
    hero.reload = hero.reloading ? -this.flourish / 1.7 : 0
  }

  /** The giant duck, hopping on the spot and turning this way and that. */
  private duck(view: Snapshot, { duck: [right, back], yaw }: Spot, dt: number) {
    const top = 0.7, long = 1.15, was = this.beat, k = (this.beat = (this.beat + dt / long) % 1), pos = this.at(right + Math.sin(this.time * 0.31) * 0.5, back + Math.sin(this.time * 0.23) * 0.6), face = yaw + PROUD + Math.sin(this.time * 0.4) * 0.8
    pos.y += DUCK + 4 * top * k * (1 - k)
    if (k < was) this.waiting.push({ t: 'bounce', pos, power: 0.45 })
    view.objective = { ball: { pos, vel: { x: -Math.sin(face), y: (4 * top * (1 - 2 * k)) / long, z: -Math.cos(face) }, radius: DUCK, goals: GOALS } }
  }

  /** Every now and then somebody comes flying past, far behind. */
  private yeet(view: Snapshot, { yeet: [right, back], yaw }: Spot, dt: number) {
    if ((this.nextYeet -= dt) <= 0) {
      this.nextYeet = 6 + Math.random() * 6
      const pos = this.at(right, back), all = Object.keys(CLASSES) as ClassId[], cls = all[Math.floor(Math.random() * all.length)], p = player(++this.ids, cls, pos, Math.random() * 6)
      const across = 13 + Math.random() * 4, near = 3 - Math.random() * 6
      p.team = this.hero.team
      p.grounded = false
      p.vel = { x: Math.cos(yaw) * across + Math.sin(yaw) * near, y: 17, z: -Math.sin(yaw) * across + Math.cos(yaw) * near }
      view.players.push(p)
      this.thrown.push({ p, age: 0 })
      this.waiting.push({ t: 'boom', pos })
    }
    for (const f of this.thrown) {
      f.age += dt
      // The dead fall by themselves.
      if (!f.p.alive) continue
      f.p.vel.y -= 13 * dt
      f.p.pos = { x: f.p.pos.x + f.p.vel.x * dt, y: f.p.pos.y + f.p.vel.y * dt, z: f.p.pos.z + f.p.vel.z * dt }
      f.p.yaw += dt * 5
    }
    const over = this.thrown.filter((f) => f.age > (f.p.alive ? 3.2 : 2.2)).map((f) => f.p)
    if (!over.length) return
    this.thrown = this.thrown.filter((f) => !over.includes(f.p))
    view.players = view.players.filter((p) => !over.includes(p))
  }

  dispose() {
    this.o.host.removeEventListener('pointerdown', this.down)
    removeEventListener('pointermove', this.move)
    removeEventListener('pointerup', this.up)
    removeEventListener('pointercancel', this.up)
    if (onStage === this) onStage = null
  }
}
