// One match being played: input at a steady 30 Hz, a picture every frame, events to renderer and sound.
import { TICK_RATE } from '../../shared/constants.ts'
import { getMap } from '../../shared/maps.ts'
import { Button, type GameEvent, type Snapshot } from '../../shared/types.ts'
import type { LocalSession } from '../net/local.ts'
import type { CameraState } from '../render/api.ts'
import type { Session } from '../session.ts'
import type { GameDeps } from './deps.ts'

const STEP = 1000 / TICK_RATE
/** Development only: `?auto=1` lets a bot play for you, and every picture's camera is written down for tools/film.mjs. */
const AUTO = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('auto') === '1'
/** After a stall, do not send a burst of old intent. */
const CATCH_UP = 5

export interface LoopState {
  /** A menu is in the way: stand still. */
  menu: boolean
  /** The page cannot be seen. */
  hidden: boolean
  /** A new map is loading: hold input until it finishes. */
  loading?: boolean
}

export function createLoop(deps: Pick<GameDeps, 'renderer' | 'input' | 'audio'>, session: Session, state: () => LoopState, onEvents: (ev: GameEvent[]) => void = () => {}) {
  const { renderer, input, audio } = deps
  let owed = 0
  /** Just spawned: turn the camera the way the spawn point faces. */
  let turn = true
  let lastMap = ''
  let pilot: { yaw: number; pitch: number } | null = null
  const film: number[][] = AUTO ? (window as unknown as { __film: number[][] }).__film = [] : []
  const tell = (ev: GameEvent[]) => {
    if (ev.some((e) => e.t === 'spawn' && e.id === session.selfId)) turn = true
    renderer.events(ev, session.selfId)
    const me = session.view()?.players.find((p) => p.id === session.selfId)
    audio.events(ev, session.selfId, { pos: me?.pos ?? { x: 0, y: 0, z: 0 }, yaw: input.camera.yaw })
    onEvents(ev)
  }
  // Our own shots were shown when we fired them.
  session.onEvents((ev) => tell(input.heard?.(ev, session.selfId) ?? ev))
  return {
    /** Call often with the time passed; sends one input for every tick that is due. */
    pump(ms: number) {
      const { menu, hidden, loading } = state()
      // Solo stops the world while nobody is looking, paused, or loading a map.
      if (session.code === null && (menu || hidden || loading)) { owed = 0; return }
      owed = Math.min(owed + ms, STEP * CATCH_UP)
      // A little slack, so that timer jitter does not skip a tick.
      for (; owed >= STEP - 0.5; owed -= STEP) {
        const view = session.view()
        const { yaw, pitch } = input.camera
        if (AUTO && !menu && !loading) {
          const i = (session as LocalSession).pilot()
          if (i) { pilot = i; input.camera.aiming = (i.buttons & Button.Aim) !== 0; if (view) input.mirror?.(view, session.selfId, i); session.sendInput(i); continue }
        }
        session.sendInput(view && !menu && !hidden && !loading ? input.sample(view, session.selfId, renderer) : { moveX: 0, moveZ: 0, yaw, pitch, buttons: 0 })
      }
    },
    frame(dt: number): { view: Snapshot; cam: CameraState } | null {
      const view = session.view()
      if (!view) return null
      if (view.mapId !== lastMap) {
        lastMap = view.mapId
        turn = true
      }
      const { menu, loading } = state()
      const me = view.players.find((p) => p.id === session.selfId)
      if (turn && me?.alive) {
        turn = false
        const spawns = getMap(view.mapId).spawns
        const away = (s: { pos: { x: number; z: number } }) => Math.hypot(s.pos.x - me.pos.x, s.pos.z - me.pos.z)
        if (spawns.length) input.camera.yaw = spawns.reduce((a, b) => (away(b) < away(a) ? b : a)).yaw
        input.camera.pitch = -0.08
      }
      if (!menu && !loading) {
        input.frame(view, session.selfId, dt)
        const own = input.own?.()
        if (own?.length) tell(own)
      }
      const cam = input.camera
      if (pilot) {
        const k = 1 - Math.exp(-14 * dt)
        cam.yaw += Math.atan2(Math.sin(pilot.yaw - cam.yaw), Math.cos(pilot.yaw - cam.yaw)) * k
        cam.pitch += (pilot.pitch - cam.pitch) * k
        cam.aiming = me?.alive === true && cam.aiming
      }
      if (!loading) renderer.frame(view, session.selfId, cam, dt)
      if (AUTO && me && !loading) {
        const { from, dir } = renderer.aim(), car = view.vehicles.find((v) => v.id === me.vehicle), at = car?.pos ?? me.pos
        film.push([performance.now(), from.x, from.y, from.z, dir.x, dir.y, dir.z, at.x, at.y, at.z, me.alive ? 1 : 0, car ? 1 : 0, me.hook ? 1 : 0])
      }
      audio.update(view, session.selfId, dt)
      return { view, cam }
    },
  }
}
