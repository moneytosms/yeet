// Keyboard, mouse, trackpad, touch, gyro and gamepad, turned into one Input per tick.
import { buttonsFor, canBuild, Layer, planPiece } from '../../shared/build.ts'
import { CLASSES, HOOK } from '../../shared/constants.ts'
import type { MovingPlayer } from '../../shared/sim.ts'
import { Button, type GameEvent, type Input, type MapDef, type PieceKind, type Player, type Snapshot } from '../../shared/types.ts'
import type { CameraMode, CameraState, GameRenderer } from '../render/api.ts'
import { Assist, helpBits, markOf } from './assist.ts'
import { bindings, CONTROL_DEFAULTS, type ActionId, type ControlSettings } from './keys.ts'
import { aimPoint, direction, eyeOf, gyroAim, lookAt, rebase, screenToYaw, Taps, Wheel } from './logic.ts'
import { PAD, padActive, padBits, readPad, type PadState } from './pad.ts'
import { Recoil } from './recoil.ts'
import { Shots } from './shots.ts'
import { TouchControls } from './touch.ts'

export type Intent = Omit<Input, 'seq' | 'viewTick'>
export interface Controls {
  /** Live camera state; pass it to the renderer each frame. */
  readonly camera: CameraState
  readonly touch: boolean
  /** Look sensitivity multiplier, saved on this device. */
  sensitivity: number
  /** Mirrors the touch layout. */
  leftHanded: boolean
  configure(s: ControlSettings): void
  /** What was used last. */
  readonly device: 'mouse' | 'touch' | 'pad'
  /** Switches to gun 1, 2, the picked-up one or the silly thing. */
  slot(n: 1 | 2 | 3 | 4): void
  /** False hides the touch Use button. */
  usable?: boolean
  /** Called for the gamepad's Start button. */
  onPause?: () => void
  /** Follow map swaps so aim rays and assist match the new world. */
  setMap(map: MapDef): void
  /** Takes the mouse for looking around, where the browser allows it without a click. */
  capture(): void
  /** Call once per drawn frame, before the renderer. */
  frame(view: Snapshot, selfId: number, dt: number): void
  /** Call at 30 Hz. */
  sample(view: Snapshot, selfId: number, renderer: GameRenderer): Intent
  /** The server's events without the shots of ours already shown. */
  heard(ev: GameEvent[], selfId: number): GameEvent[]
  /** Our own shots and reloads to show now, ahead of the server. */
  own(): GameEvent[]
  /** Runs our gun on an input that did not come from `sample`. */
  mirror(view: Snapshot, selfId: number, i: Intent): void
  /** For the crosshair: how far a round could stray, in radians, and whether an enemy is under it. */
  readonly cross: { spread: number; on: boolean }
  dispose(): void
}

/** Buttons that stay down with their key. */
const HELD: Partial<Record<ActionId, number>> = {
  jump: Button.Jump, sprint: Button.Sprint, slide: Button.Slide, fire: Button.Fire,
  reload: Button.Reload, hook: Button.Grapple, use: Button.Use, ability: Button.Ability, melee: Button.Melee,
}
/** Guns are one tick per press. */
const SLOTS = [Button.Slot1, Button.Slot2, Button.Slot3, Button.Slot4]
const GUNS: Partial<Record<ActionId, number>> = { gun1: Button.Slot1, gun2: Button.Slot2, gun3: Button.Slot3, gun4: Button.Slot4 }
const CAMERAS: CameraMode[] = ['third', 'first', 'top']
/** What the gun keys pick while building. */
const KINDS: Partial<Record<ActionId, PieceKind>> = { gun1: 'wall', gun2: 'floor', gun3: 'ramp' }
/** Seconds a press waits for the last piece to go up, and how long to hold it for a row of them. */
const PATIENCE = 0.25, REPEAT = 0.4
const PITCH = 1.45
/** Seconds without looking before a driver's camera swings back behind the buggy. */
const FOLLOW_AFTER = 1

export function createControls(canvas: HTMLCanvasElement, ui: HTMLElement, map: MapDef, opts: { touch?: boolean; mode?: CameraMode } = {}): Controls {
  const isTouch = opts.touch ?? matchMedia('(pointer: coarse)').matches
  const camera: CameraState = { mode: opts.mode ?? 'third', yaw: 0, pitch: -0.08, aiming: false, shoulder: 1 }
  const keys = new Set<string>()
  /** Buttons tapped since the last sample, so short taps are not lost. */
  const taps = new Taps()
  const tap = (bits: number) => taps.press(bits, performance.now())
  const wheel = new Wheel()
  let config: ControlSettings = CONTROL_DEFAULTS
  let bound = bindings(config.keys)
  /** The sight in toggle mode. */
  let aimOn = false
  let device: Controls['device'] = isTouch ? 'touch' : 'mouse'
  let pad: PadState | null = null
  let padWas = new Set<number>()
  let padSprint = false
  const assist = new Assist(), recoil = new Recoil()
  const shots = new Shots(() => currentMap, (gun) => { if (camera.mode !== 'top') recoil.shot(gun, (camera.aiming ? 0.75 : 1) * (device === 'mouse' ? 1 : 0.6)) })
  const cross = { spread: 0, on: false }
  /** What draws us, as of the last tick: it knows where the crosshair looks from. */
  let eyes: GameRenderer | null = null
  let usable: boolean | undefined
  /** The right of the pad's cross has no gun to give, or gave it already. */
  let lastPick = false
  /** The bare map, and the same with what stands on it. */
  let bareMap = map, currentMap = map
  const layer = new Layer()
  /** Whether hands are free to build right now. */
  let mayBuild = false
  let lastKind: PieceKind = 'wall'
  /** Seconds left in which a press may still place, and how long the button has been down. */
  let wanted = 0, holdFor = 0
  let mousePlace = false
  let mouseFire = false, mouseAim = false, mouseGrapple = false
  const cursor = { x: 0, y: 0.2 }
  let leftHanded = false
  let sensitivity = Number(localStorage.getItem('sensitivity')) || 1
  let idle = FOLLOW_AFTER
  const off = new AbortController()
  const signal = off.signal

  const move = (yaw: number, pitch: number) => {
    camera.yaw += yaw
    camera.pitch = Math.max(-PITCH, Math.min(PITCH, camera.pitch + pitch))
  }
  /** The player turns, by hand. */
  const turn = (yaw: number, pitch: number) => {
    if (!yaw && !pitch) return
    idle = 0
    assist.look()
    recoil.fight(yaw, pitch)
    move(yaw, pitch)
  }
  const speed = () => sensitivity * (camera.aiming ? 0.55 * config.aimSensitivity / (camera.scoped ? Math.max(1, (camera.zoom ?? 2) / 2) : 1) : 1) * assist.slow
  const look = (dx: number, dy: number, scale: number) => turn(-dx * scale * speed(), -dy * scale * speed())
  const nextCamera = () => {
    camera.mode = CAMERAS[(CAMERAS.indexOf(camera.mode) + 1) % CAMERAS.length]
    if (camera.mode === 'top') document.exitPointerLock?.()
    else capture()
  }
  const swapShoulder = () => { camera.shoulder = camera.shoulder === 1 ? -1 : 1 }
  const toggleAim = () => { if (config.aimMode === 'toggle') aimOn = !aimOn }

  const startBuild = (kind: PieceKind = lastKind) => {
    if (!mayBuild) return
    lastKind = kind
    camera.build = { kind, turn: camera.build?.turn ?? 0, plan: null }
    aimOn = mouseFire = false
    if (touch) touch.building = 'building'
  }
  const stopBuild = () => {
    camera.build = null
    wanted = 0
    mousePlace = false
    if (touch) touch.building = mayBuild ? 'guns' : 'none'
  }
  const toggleBuild = () => camera.build ? stopBuild() : startBuild()
  const turnPiece = () => { if (camera.build) camera.build.turn = (camera.build.turn + 1) & 3 }
  const put = () => { wanted = PATIENCE }

  // Raw mouse movement where there is such a thing. Refused while the browser's own unlock cool-down runs; the next click works.
  const capture = () => {
    if (isTouch || camera.mode === 'top' || document.pointerLockElement === canvas) return
    Promise.resolve(canvas.requestPointerLock({ unadjustedMovement: true }))
      .catch((e) => e?.name === 'NotSupportedError' ? canvas.requestPointerLock() : undefined)
      .catch(() => {})
  }

  const buzz = () => { if (config.vibrate) navigator.vibrate?.(12) }
  const touch = isTouch ? new TouchControls(ui, {
    look: (dx, dy) => { if (camera.mode !== 'top') look(dx, dy, 0.0052) },
    tap: (b) => { tap(b); buzz() },
    camera: () => { nextCamera(); buzz() },
    used: () => { device = 'touch'; if (config.gyro) askGyro() },
    build: { toggle: () => { toggleBuild(); buzz() }, pick: startBuild, put: () => { put(); buzz() }, turn: () => { turnPiece(); buzz() } },
  }) : null

  // Gyro: how the back of the phone turns, added to the look.
  let gyroWas: { yaw: number; pitch: number } | null = null
  let asked = false
  const askGyro = () => {
    const o = (globalThis as { DeviceOrientationEvent?: { requestPermission?(): Promise<string> } }).DeviceOrientationEvent
    if (asked || !o?.requestPermission) return
    asked = true
    // Refused without a tap: the next touch asks again.
    o.requestPermission().catch(() => { asked = false })
  }
  if (isTouch) addEventListener('deviceorientation', (e) => {
    if (!config.gyro || e.beta === null || camera.mode === 'top') { gyroWas = null; return }
    const now = gyroAim(e.alpha ?? 0, e.beta, e.gamma ?? 0)
    // Straight up or down there is no heading to compare.
    if (gyroWas && Math.abs(now.pitch) < 1.3) {
      const d = Math.atan2(Math.sin(now.yaw - gyroWas.yaw), Math.cos(now.yaw - gyroWas.yaw))
      if (Math.abs(d) < 0.5) turn(d, now.pitch - gyroWas.pitch)
    }
    gyroWas = now
  }, { signal })

  const release = () => {
    keys.clear()
    mouseFire = mouseAim = mouseGrapple = aimOn = mousePlace = false
    taps.clear()
    touch?.release()
  }

  addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement).tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey) return
    const action = bound.get(e.code)
    const locked = document.pointerLockElement === canvas
    // A button left focused by a click must not be pressed by Enter while playing.
    if (tag === 'BUTTON' && !locked && (e.code === 'Enter' || e.code === 'Space')) return
    if (e.code === 'Space' || e.code.startsWith('Arrow') || (locked && action)) e.preventDefault()
    if (action && !isTouch) device = 'mouse'
    if (!e.repeat && action) {
      if (action === 'camera') nextCamera()
      else if (action === 'shoulder') swapShoulder()
      else if (action === 'build') toggleBuild()
      else if (camera.build && KINDS[action]) startBuild(KINDS[action])
      else if (camera.build && action === 'fire') put()
      else if (camera.build && action === 'aim') turnPiece()
      else if (action === 'aim') toggleAim()
      else tap(GUNS[action] ?? HELD[action] ?? 0)
    }
    keys.add(e.code)
  }, { signal })
  addEventListener('keyup', (e) => {
    // macOS never reports keys let go while Command is down.
    if (e.key === 'Meta') keys.clear()
    else keys.delete(e.code)
  }, { signal })
  addEventListener('blur', release, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) release() }, { signal })
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) mouseFire = mouseAim = mouseGrapple = mousePlace = false }, { signal })
  if (!isTouch) {
    canvas.addEventListener('mousedown', (e) => {
      device = 'mouse'
      if (e.button === 3 || e.button === 4) { e.preventDefault(); mouseGrapple = true; tap(Button.Grapple); return }
      if (e.button === 1) { e.preventDefault(); if (document.pointerLockElement === canvas || camera.mode === 'top') { stopBuild(); tap(Button.Melee) } return }
      if (camera.mode !== 'top' && document.pointerLockElement !== canvas) {
        capture()
        return
      }
      if (camera.build) {
        if (e.button === 0) { mousePlace = true; put() }
        if (e.button === 2) turnPiece()
        return
      }
      if (e.button === 0) { mouseFire = true; tap(Button.Fire) }
      if (e.button === 2) { mouseAim = true; toggleAim() }
    }, { signal })
    addEventListener('mouseup', (e) => {
      if (e.button === 0) mouseFire = mousePlace = false
      if (e.button === 2) mouseAim = false
      if (e.button === 3 || e.button === 4) mouseGrapple = false
    }, { signal })
    addEventListener('auxclick', (e) => { if (e.button === 3 || e.button === 4) e.preventDefault() }, { signal })
    addEventListener('mousemove', (e) => {
      if (e.movementX || e.movementY) device = 'mouse'
      if (document.pointerLockElement === canvas) look(e.movementX, e.movementY, 0.0023)
      const r = canvas.getBoundingClientRect()
      cursor.x = ((e.clientX - r.left) / r.width) * 2 - 1
      cursor.y = 1 - ((e.clientY - r.top) / r.height) * 2
    }, { signal })
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault()
      const step = wheel.step(e.deltaY * (e.deltaMode ? 40 : 1), e.timeStamp)
      // Back to the gun in hand first.
      if (step && camera.build) stopBuild()
      else if (step) tap(step > 0 ? Button.Next : Button.Prev)
    }, { signal, passive: false })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
  }

  const gamepad = () => [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected) ?? null
  // Start has to work with a menu up, when nothing else is being read.
  let startWas = false
  let watching = 0
  const watch = () => {
    watching = requestAnimationFrame(watch)
    const start = gamepad()?.buttons[PAD.start]?.pressed ?? false
    if (start && !startWas) { device = 'pad'; controls.onPause?.() }
    startWas = start
  }

  /** Once per drawn frame while playing. */
  const readGamepad = (dt: number) => {
    const g = gamepad()
    pad = g ? readPad(g) : null
    if (!pad) { padWas.clear(); return }
    if (padActive(pad)) device = 'pad'
    const pressed = (i: number) => pad!.down.has(i) && !padWas.has(i)
    const edges = new Set([...pad.down].filter((i) => !padWas.has(i)))
    if (camera.build) {
      if (pressed(PAD.y)) stopBuild()
      if (pressed(PAD.left)) startBuild('wall')
      if (pressed(PAD.up)) startBuild('floor')
      if (pressed(PAD.right)) startBuild('ramp')
      if (pressed(PAD.rt)) put()
      if (pressed(PAD.lt)) turnPiece()
      for (const i of [PAD.y, PAD.left, PAD.up, PAD.right, PAD.rt]) edges.delete(i)
    }
    if (edges.size) tap(padBits(edges))
    // No third gun, or it is up already: right goes on to the silly thing.
    if (edges.has(PAD.right) && lastPick) tap(Button.Slot4)
    if (pressed(PAD.down)) mayBuild ? toggleBuild() : swapShoulder()
    if (pressed(PAD.back)) nextCamera()
    if (pressed(PAD.l3)) padSprint = true
    if (pad.move.y < 0.3) padSprint = false
    padWas = pad.down
    const { x, y } = pad.look
    if ((x || y) && camera.mode !== 'top') turn(-x * 3.4 * speed() * dt, -y * 2.3 * speed() * dt)
  }

  const holding = (action: ActionId) => { for (const k of keys) if (bound.get(k) === action) return true; return false }

  const controls: Controls = {
    camera,
    touch: isTouch,
    get device() { return device },
    get usable() { return usable },
    set usable(v) { usable = v; if (touch) touch.usable = v },
    get leftHanded() { return leftHanded },
    set leftHanded(v) { leftHanded = v; if (touch) touch.lefty = v },
    get sensitivity() { return sensitivity },
    set sensitivity(v) { sensitivity = Math.max(0.2, Math.min(3, v)); localStorage.setItem('sensitivity', String(sensitivity)) },

    configure(s) {
      // Turning gyro on is a tap, which is when iOS will ask.
      if (isTouch && s.gyro && !config.gyro) askGyro()
      if (s.aimMode !== config.aimMode) aimOn = false
      config = s
      bound = bindings(s.keys)
      touch?.style(s.buttonSize, s.buttonOpacity)
    },
    slot(n) { stopBuild(); tap(SLOTS[n - 1]); buzz() },

    setMap(next) { bareMap = currentMap = next },
    capture,

    frame(view, selfId, dt) {
      const self = view.players.find((p) => p.id === selfId)
      currentMap = layer.of(bareMap, view.pieces)
      lastPick = !!self && (self.guns.length < 3 || self.weapon === self.guns[2])
      mayBuild = !!self && canBuild({ ...view, map: currentMap }, self)
      if (camera.build && !mayBuild) stopBuild()
      if (touch) touch.building = camera.build ? 'building' : mayBuild ? 'guns' : 'none'
      readGamepad(dt)
      if (self && !self.alive) { aimOn = false; touch?.calm() }
      const aimKey = config.aimMode === 'hold' && (mouseAim || holding('aim'))
      camera.aiming = !camera.build && (aimOn || aimKey || (touch?.aiming ?? false) || (pad?.aim ?? false))
      if (touch) {
        touch.faded = device === 'pad'
        if (self) {
          const clsDef = CLASSES[self.cls]
          touch.updateCooldowns({
            hookWait: self.hookWait,
            hookMax: HOOK.cooldown,
            abilityWait: self.abilityWait,
            abilityMax: clsDef.cooldown,
          })
        }
      }
      idle += dt
      const car = self && self.seat === 0 ? view.vehicles.find((v) => v.id === self.vehicle) : undefined
      if (car && camera.mode !== 'top' && idle > FOLLOW_AFTER && Math.hypot(car.vel.x, car.vel.z) > 3) {
        camera.yaw += Math.atan2(Math.sin(car.yaw - camera.yaw), Math.cos(car.yaw - camera.yaw)) * (1 - Math.exp(-2.5 * dt))
      }
      const now = performance.now(), by = recoil.update(dt)
      if (!self) return
      const free = self.alive && !camera.build && camera.mode !== 'top', buttons = taps.peek(heldBits(), now)
      const from = camera.mode === 'third' && eyes ? eyes.aim().from : eyeOf(self)
      const help = assist.update({ from, yaw: camera.yaw, pitch: camera.pitch, players: view.players, self, map: currentMap, dt, device, setting: free ? config.assist : 0, firing: (buttons & Button.Fire) !== 0, aiming: camera.aiming })
      if (self.alive) move(by.yaw + help.yaw, by.pitch + help.pitch)
      if (free) shots.ahead(view, self, buttons, () => pointed(view, self), now)
      shots.dress(self)
      cross.spread = shots.spread(self, camera.aiming, now)
      cross.on = free && assist.on
    },

    cross,
    heard(ev, selfId) { for (const e of ev) assist.heard(e, selfId); return shots.heard(ev, selfId) },
    own: () => shots.take(),
    mirror(view, selfId, i) { const self = view.players.find((p) => p.id === selfId); if (self) shots.tick(view, self, i, performance.now()) },

    sample(view, selfId, renderer) {
      eyes = renderer
      const i = shooting(view, selfId, renderer), { build } = camera, self: MovingPlayer | undefined = view.players.find((p) => p.id === selfId)
      i.buttons |= helpBits(device, assist.share(config.assist))
      if (self && !build) shots.tick(view, self, i, performance.now())
      if (!build || !self) return i
      i.buttons &= ~(Button.Fire | Button.Aim)
      const site = { ...view, map: currentMap }
      build.plan = planPiece(site, self, i.yaw, i.pitch, build.kind, build.turn)
      const down = mousePlace || holding('fire') || (pad?.down.has(PAD.rt) ?? false)
      holdFor = down ? holdFor + 1 / 30 : 0
      wanted -= 1 / 30
      if ((wanted > 0 || holdFor > REPEAT) && (self.move?.buildWait ?? 0) <= 1) {
        i.buttons |= buttonsFor(build.kind, build.turn)
        wanted = 0
      }
      shots.tick(view, self, i, performance.now())
      return i
    },

    dispose() {
      cancelAnimationFrame(watching)
      off.abort()
      touch?.dispose()
    },
  }
  /** What is held down right now, on anything. */
  const heldBits = () => {
    let held = touch?.held ?? 0
    for (const k of keys) held |= HELD[bound.get(k)!] ?? 0
    if (mouseFire) held |= Button.Fire
    if (mouseGrapple) held |= Button.Grapple
    // Use, reload and the guns act on the press alone.
    if (pad) held |= pad.held & ~(Button.Next | SLOTS[0] | SLOTS[1] | SLOTS[2])
    if (camera.aiming) held |= Button.Aim
    return held
  }
  /** Where the player's own eye has to look to hit what the crosshair covers. */
  const pointed = (view: Snapshot, self: Player) => {
    const { yaw, pitch } = camera
    // The third-person camera sits off the shoulder: point the player at what the crosshair covers.
    if (!self.alive || camera.mode !== 'third' || !eyes) return { yaw, pitch }
    const { from } = eyes.aim(), eye = eyeOf(self), target = aimPoint(from, direction(yaw, pitch), eye, view.players, self, currentMap)
    return Math.hypot(target.x - eye.x, target.z - eye.z) > 1.5 ? lookAt(eye, target) : { yaw, pitch }
  }

  const shooting = (view: Snapshot, selfId: number, renderer: GameRenderer): Intent => {
    const self = view.players.find((p) => p.id === selfId)
    let right = Number(holding('right')) - Number(holding('left'))
    let up = Number(holding('forward')) - Number(holding('back'))
    let held = heldBits()
    if (touch) {
      if (touch.move.x || touch.move.y) { right = touch.move.x; up = touch.move.y }
      if (touch.move.sprint) held |= Button.Sprint
    }
    if (pad) {
      if (pad.move.x || pad.move.y) { right = pad.move.x; up = pad.move.y }
      if (padSprint) held |= Button.Sprint
    }
    // A shot already shown goes out with this input, whatever the finger did since.
    const owed = shots.owed
    if (owed) held |= Button.Fire
    const buttons = taps.take(held, performance.now())
    const len = Math.hypot(right, up)
    if (len > 1) { right /= len; up /= len }

    if (camera.mode === 'top') {
      const stickAim = device === 'touch' ? touch?.aimDir ?? null : device === 'pad' && pad && (pad.look.x || pad.look.y) ? pad.look : null
      if (self && device === 'mouse') {
        const at = renderer.pick(cursor.x, cursor.y)
        if (at) {
          const want = lookAt(eyeOf(self), { x: at.x, y: Math.max(currentMap.heightAt(at.x, at.z), currentMap.waterY) + 1.1, z: at.z })
          camera.yaw = want.yaw
          camera.pitch = want.pitch
        }
      } else if (self) {
        if (stickAim) camera.yaw = Math.atan2(-stickAim.x, -stickAim.y)
        camera.pitch = 0
        const m = config.assist > 0 ? markOf(eyeOf(self), camera.yaw, 0, view.players, self, currentMap) : null
        if (m) { camera.yaw += m.dy; camera.pitch = m.dp }
      }
      // A driver steers with the keys as they are, whatever the camera.
      const m = self && self.vehicle !== null && self.seat === 0 ? { moveX: right, moveZ: up } : screenToYaw(right, up, camera.yaw)
      return { ...m, yaw: camera.yaw, pitch: camera.pitch, buttons }
    }

    const { yaw, pitch } = owed ?? (self ? pointed(view, self) : camera)
    // Off the shoulder, forward is still where the camera looks.
    const move = self && self.vehicle === null ? rebase(right, up, camera.yaw, yaw) : { moveX: right, moveZ: up }
    return { ...move, yaw, pitch, buttons }
  }
  watch()
  return controls
}
