// One match being played: input at a steady 30 Hz, a picture every frame, events to renderer and sound.
import { TICK_RATE } from '../../shared/constants.ts'
import { getMap } from '../../shared/maps.ts'
import type { GameEvent, Snapshot } from '../../shared/types.ts'
import type { CameraState } from '../render/api.ts'
import type { Session } from '../session.ts'
import type { GameDeps } from './deps.ts'

const STEP = 1000 / TICK_RATE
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
  session.onEvents((ev) => {
    if (ev.some((e) => e.t === 'spawn' && e.id === session.selfId)) turn = true
    renderer.events(ev, session.selfId)
    const me = session.view()?.players.find((p) => p.id === session.selfId)
    audio.events(ev, session.selfId, { pos: me?.pos ?? { x: 0, y: 0, z: 0 }, yaw: input.camera.yaw })
    onEvents(ev)
  })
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
      if (!menu && !loading) input.frame(view, session.selfId, dt)
      const cam = input.camera
      if (!loading) renderer.frame(view, session.selfId, cam, dt)
      audio.update(view, session.selfId, dt)
      return { view, cam }
    },
  }
}
