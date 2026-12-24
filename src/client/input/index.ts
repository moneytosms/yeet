// Keyboard, mouse and touch, turned into one Input per tick.
import { CLASSES, HOOK } from '../../shared/constants.ts'
import { Button, type Input, type MapDef, type Snapshot } from '../../shared/types.ts'
import type { CameraMode, CameraState, GameRenderer } from '../render/api.ts'
import { aimAssist, aimPoint, eyeOf, lookAt, rebase, screenToYaw, weaponSwitchSteps } from './logic.ts'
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
  /** Follow map swaps so aim rays and assist match the new world. */
  setMap(map: MapDef): void
  /** Takes the mouse for looking around, where the browser allows it without a click. */
  capture(): void
  /** Call once per drawn frame, before the renderer. */
  frame(view: Snapshot, selfId: number, dt: number): void
  /** Call at 30 Hz. */
  sample(view: Snapshot, selfId: number, renderer: GameRenderer): Intent
  dispose(): void
}

const HELD: Record<string, number> = {
  Space: Button.Jump, ShiftLeft: Button.Sprint, ShiftRight: Button.Sprint, KeyC: Button.Slide,
  KeyR: Button.Reload, KeyE: Button.Grapple, KeyF: Button.Use, KeyQ: Button.Ability,
}
const DIGIT_SLOTS: Record<string, number> = {
  Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5, Digit6: 6, Digit7: 7, Digit8: 8, Digit9: 9,
}
const CAMERAS: CameraMode[] = ['third', 'first', 'top']
const PITCH = 1.45
/** Seconds without looking before a driver's camera swings back behind the buggy. */
const FOLLOW_AFTER = 1

export function createControls(canvas: HTMLCanvasElement, ui: HTMLElement, map: MapDef, opts: { touch?: boolean; mode?: CameraMode } = {}): Controls {
  const isTouch = opts.touch ?? matchMedia('(pointer: coarse)').matches
  const camera: CameraState = { mode: opts.mode ?? 'third', yaw: 0, pitch: -0.08, aiming: false }
  const keys = new Set<string>()
  /** Buttons tapped since the last sample, so short taps are not lost. */
  let tapped = 0
  let currentMap = map
  let mouseFire = false, mouseAim = false, mouseGrapple = false
  let pendingSlot: number | null = null
  let switchPulse = false
  let switchSteps = 0
  const cursor = { x: 0, y: 0.2 }
  let leftHanded = false
  let sensitivity = Number(localStorage.getItem('sensitivity')) || 1
  let idle = FOLLOW_AFTER
  const off = new AbortController()
  const signal = off.signal

  const look = (dx: number, dy: number, scale: number) => {
    idle = 0
    const k = scale * sensitivity * (camera.aiming ? 0.55 : 1)
    camera.yaw -= dx * k
    camera.pitch = Math.max(-PITCH, Math.min(PITCH, camera.pitch - dy * k))
  }
  const nextCamera = () => { camera.mode = CAMERAS[(CAMERAS.indexOf(camera.mode) + 1) % CAMERAS.length]; if (camera.mode === 'top') document.exitPointerLock?.() }

  // Refused while the browser's own unlock cool-down runs; the next click works.
  const capture = () => { if (!isTouch && camera.mode !== 'top') Promise.resolve(canvas.requestPointerLock()).catch(() => {}) }

  const pad = isTouch ? new TouchControls(ui, {
    look: (dx, dy) => { if (camera.mode !== 'top') look(dx, dy, 0.0052) },
    tap: (b) => { tapped |= b },
    camera: nextCamera,
  }) : null

  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    if (!e.repeat) {
      if (e.code === 'KeyV') nextCamera()
      if (DIGIT_SLOTS[e.code]) pendingSlot = DIGIT_SLOTS[e.code]
      tapped |= HELD[e.code] ?? 0
    }
    keys.add(e.code)
  }, { signal })
  addEventListener('keyup', (e) => keys.delete(e.code), { signal })
  addEventListener('blur', () => { keys.clear(); mouseFire = mouseAim = mouseGrapple = false; pendingSlot = null; switchSteps = 0; switchPulse = false }, { signal })
  if (!isTouch) {
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 3 || e.button === 4) { e.preventDefault(); mouseGrapple = true; tapped |= Button.Grapple; return }
      if (camera.mode !== 'top' && document.pointerLockElement !== canvas) {
        capture()
        return
      }
      if (e.button === 0) { mouseFire = true; tapped |= Button.Fire }
      if (e.button === 2) mouseAim = true
    }, { signal })
    addEventListener('mouseup', (e) => {
      if (e.button === 0) mouseFire = false
      if (e.button === 2) mouseAim = false
      if (e.button === 3 || e.button === 4) mouseGrapple = false
    }, { signal })
    addEventListener('auxclick', (e) => { if (e.button === 3 || e.button === 4) e.preventDefault() }, { signal })
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) look(e.movementX, e.movementY, 0.0023)
      const r = canvas.getBoundingClientRect()
      cursor.x = ((e.clientX - r.left) / r.width) * 2 - 1
      cursor.y = 1 - ((e.clientY - r.top) / r.height) * 2
    }, { signal })
    canvas.addEventListener('wheel', (e) => { if (e.deltaY) { pendingSlot = null; switchSteps = 0; tapped |= Button.Next } }, { signal, passive: true })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
  }

  const has = (...codes: string[]) => codes.some((c) => keys.has(c))

  return {
    camera,
    touch: isTouch,
    get leftHanded() { return leftHanded },
    set leftHanded(v) { leftHanded = v; if (pad) pad.lefty = v },
    get sensitivity() { return sensitivity },
    set sensitivity(v) { sensitivity = Math.max(0.2, Math.min(3, v)); localStorage.setItem('sensitivity', String(sensitivity)) },

    setMap(next) { currentMap = next },
    capture,

    frame(view, selfId, dt) {
      camera.aiming = mouseAim || (pad?.aiming ?? false)
      const self = view.players.find((p) => p.id === selfId)
      if (pad && self) {
        const clsDef = CLASSES[self.cls]
        pad.updateCooldowns({
          hookWait: self.hookWait,
          hookMax: HOOK.cooldown,
          abilityWait: self.abilityWait,
          abilityMax: clsDef.cooldown,
        })
      }
      idle += dt
      const car = self && self.seat === 0 ? view.vehicles.find((v) => v.id === self.vehicle) : undefined
      if (car && camera.mode !== 'top' && idle > FOLLOW_AFTER && Math.hypot(car.vel.x, car.vel.z) > 3) {
        camera.yaw += Math.atan2(Math.sin(car.yaw - camera.yaw), Math.cos(car.yaw - camera.yaw)) * (1 - Math.exp(-2.5 * dt))
      }
      if (pad && self?.alive && camera.mode !== 'top') Object.assign(camera, aimAssist(camera.yaw, camera.pitch, view.players, self, currentMap, dt))
    },

    sample(view, selfId, renderer) {
      const self = view.players.find((p) => p.id === selfId)
      let right = Number(has('KeyD', 'ArrowRight')) - Number(has('KeyA', 'ArrowLeft'))
      let up = Number(has('KeyW', 'ArrowUp')) - Number(has('KeyS', 'ArrowDown'))
      let buttons = tapped
      tapped = 0
      for (const k of keys) buttons |= HELD[k] ?? 0
      if (mouseFire) buttons |= Button.Fire
      if (mouseGrapple) buttons |= Button.Grapple
      if (pendingSlot !== null && self) {
        switchSteps = weaponSwitchSteps(self.weapon, self.ammo, pendingSlot)
        pendingSlot = null
        switchPulse = false
      }
      if (switchSteps > 0) {
        if (!switchPulse) { buttons |= Button.Next; switchSteps-- }
        switchPulse = !switchPulse
      } else {
        switchPulse = false
      }
      if (camera.aiming) buttons |= Button.Aim
      if (pad) {
        if (pad.move.x || pad.move.y) { right = pad.move.x; up = pad.move.y }
        if (pad.move.sprint) buttons |= Button.Sprint
        buttons |= pad.held
      }
      const len = Math.hypot(right, up)
      if (len > 1) { right /= len; up /= len }

      if (camera.mode === 'top') {
        if (self && !pad) {
          const at = renderer.pick(cursor.x, cursor.y)
          if (at) {
            const want = lookAt(eyeOf(self), { x: at.x, y: Math.max(currentMap.heightAt(at.x, at.z), currentMap.waterY) + 1.1, z: at.z })
            camera.yaw = want.yaw
            camera.pitch = want.pitch
          }
        } else if (self && pad) {
          if (pad.aimDir) camera.yaw = Math.atan2(-pad.aimDir.x, pad.aimDir.y)
          camera.pitch = 0
          Object.assign(camera, aimAssist(camera.yaw, 0, view.players, self, currentMap, 1 / 30))
        }
        // A driver steers with the keys as they are, whatever the camera.
        const m = self && self.vehicle !== null && self.seat === 0 ? { moveX: right, moveZ: up } : screenToYaw(right, up, camera.yaw)
        return { ...m, yaw: camera.yaw, pitch: camera.pitch, buttons }
      }

      let { yaw, pitch } = camera
      let move = { moveX: right, moveZ: up }
      // The third-person camera sits off the shoulder: point the player at what the crosshair covers.
      if (self && self.alive && camera.mode === 'third') {
        const { from, dir } = renderer.aim()
        const eye = eyeOf(self)
        const target = aimPoint(from, dir, eye, view.players, self, currentMap)
        if (Math.hypot(target.x - eye.x, target.z - eye.z) > 1.5) ({ yaw, pitch } = lookAt(eye, target))
        if (self.vehicle === null) move = rebase(right, up, camera.yaw, yaw)
      }
      return { ...move, yaw, pitch, buttons }
    },

    dispose() {
      off.abort()
      pad?.dispose()
    },
  }
}
