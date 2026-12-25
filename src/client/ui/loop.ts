// One match being played: input at a steady 30 Hz, a picture every frame, events to renderer and sound.
// Pictures drive the clock: the time from one to the next is steady, a timer's is not. So what is drawn always lies between
// two ticks that are known. The timer only takes over when no pictures come, as in a hidden tab.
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
/** Without a picture for this long, ms, the timer keeps the match going. */
const QUIET = 150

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
  /** Time the timer has seen since the last picture, and how much of that was played. */
  let quiet = Infinity, played = 0
  const beat = { now: performance.now(), part: 1 }
  /** Just spawned: turn the camera the way the spawn point faces. */
  let turn = true
  let lastMap = ''
  let pilot: { yaw: number; pitch: number } | null = null
  /** Time of the pictures themselves: when one is shown, not when its script happened to run. */
  let shown = 0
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
  /** Sends one input for every tick that is due. */
  const advance = (ms: number) => {
    const { menu, hidden, loading } = state()
    // Solo stops the world while nobody is looking, paused, or loading a map.
    if (session.code === null && (menu || hidden || loading)) return
    owed = Math.min(owed + ms, STEP * CATCH_UP)
    // Rounding must not put a tick off to the next picture.
    for (; owed >= STEP - 0.01; owed -= STEP) {
      // What is seen when the input is read is the end of the last tick.
      beat.part = 1
      const view = session.view()
      const { yaw, pitch } = input.camera
      if (AUTO && !menu && !loading) {
        const i = (session as LocalSession).pilot()
        if (i) { pilot = i; input.camera.aiming = (i.buttons & Button.Aim) !== 0; if (view) input.mirror?.(view, session.selfId, i); session.sendInput(i); continue }
      }
      session.sendInput(view && !menu && !hidden && !loading ? input.sample(view, session.selfId, renderer) : { moveX: 0, moveZ: 0, yaw, pitch, buttons: 0 })
    }
    beat.part = Math.max(0, Math.min(1, owed / STEP))
  }
  return {
    /** Call often with the time passed, also when nothing is drawn. */
    pump(ms: number) {
      const before = quiet
      quiet += ms
      if (quiet <= QUIET) return
      // All of a pause that has just been noticed, after that as it comes.
      const due = before <= QUIET ? quiet : ms
      played += due
      advance(due)
    },
    frame(dt: number): { view: Snapshot; cam: CameraState } | null {
      const ms = dt * 1000, late = performance.now() - beat.now - ms
      // Keeps to the pictures' time and only leans towards the wall clock.
      beat.now += ms + (Math.abs(late) > 100 ? late : late * 0.03)
      session.beat = beat
      advance(Math.max(0, ms - played))
      shown += ms
      quiet = played = 0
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
        film.push([shown, from.x, from.y, from.z, dir.x, dir.y, dir.z, at.x, at.y, at.z, me.alive ? 1 : 0, car ? 1 : 0, me.hook ? 1 : 0])
      }
      audio.update(view, session.selfId, dt)
      return { view, cam }
    },
  }
}
