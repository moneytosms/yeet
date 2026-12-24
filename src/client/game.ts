// Menus, display and game loop. main.ts calls startGame once with the renderer, input and sound.
import './ui.css'
import type { ModeId } from '../shared/types.ts'
import type { Session } from './session.ts'
import { LocalSession } from './net/local.ts'
import { createRoom, NetSession } from './net/net.ts'
import type { GameDeps, Sessions, Settings } from './ui/deps.ts'
import { add, h } from './ui/dom.ts'
import { createHud } from './ui/hud.ts'
import { explain, inviteLink, parseCode, parseSettings, serverAddress } from './ui/logic.ts'
import { createLoop } from './ui/loop.ts'
import { pausePanel, roomPanel, settingsPanel, startScreen } from './ui/menu.ts'

export type { GameAudio, GameDeps, GameInput, Quality, Settings } from './ui/deps.ts'

const online: Sessions = {
  solo: (name, mode) => new LocalSession({ name, mode }),
  create: createRoom,
  join: (o) => NetSession.connect(o),
}

/** Storage can be refused (private browsing): the game still works, it just forgets. */
function read(store: () => Storage, key: string): string | null {
  try { return store().getItem(key) } catch { return null }
}
function write(store: () => Storage, key: string, value: string | null) {
  try { value === null ? store().removeItem(key) : store().setItem(key, value) } catch { /* forget */ }
}
const local = () => localStorage, tab = () => sessionStorage

export function startGame({ renderer, input, audio, sessions = online }: GameDeps): void {
  const params = new URLSearchParams(location.search)
  // The preview page draws the screens with made-up data instead.
  if (params.has('ui')) return

  const root = document.getElementById('ui')!
  const server = serverAddress(import.meta.env.VITE_SERVER, location.origin)
  const touch = params.has('touch') || matchMedia('(pointer: coarse)').matches
  document.body.classList.toggle('is-touch', touch)

  let settings = parseSettings(read(local, 'settings'))
  let name = read(local, 'name') ?? ''
  let mode: ModeId = 'ffa'

  interface Match { session: Session & { token?: string }; loop: ReturnType<typeof createLoop>; hud: ReturnType<typeof createHud> }
  let match: Match | null = null
  let overlay: 'none' | 'room' | 'pause' | 'settings' = 'none'
  let panel: HTMLElement | null = null
  let room: ReturnType<typeof roomPanel> | null = null
  let start: ReturnType<typeof startScreen> | null = null
  let backdrop: Session | null = null
  let orbit = 0

  const apply = (s: Settings) => {
    settings = s
    write(local, 'settings', JSON.stringify(s))
    input.sensitivity = s.sensitivity
    input.camera.mode = s.camera
    input.leftHanded = s.leftHanded
    audio.setVolume(s.volume)
    audio.setMuted(s.volume === 0)
    renderer.setQuality?.(s.quality)
  }
  apply(settings)

  const setUrl = (code: string | null) => {
    const url = new URL(location.href)
    code ? url.searchParams.set('room', code) : url.searchParams.delete('room')
    history.replaceState(null, '', url)
  }

  function open(next: typeof overlay, el: HTMLElement | null) {
    panel?.remove()
    overlay = next
    panel = el
    room = null
    if (el) add(root, el)
    setActive(!!match && next === 'none')
  }
  /** While a menu is up the touch controls are hidden and the mouse is free. */
  function setActive(active: boolean) {
    root.classList.toggle('idle', !active)
    if (!active && document.pointerLockElement) document.exitPointerLock()
  }
  const resume = () => open('none', null)

  function showPause() {
    if (!match) return
    open('pause', pausePanel({
      solo: match.session.code === null, onResume: resume, onLeave: () => leave(),
      onInvite: showRoom, onSettings: () => showSettings(showPause),
    }))
  }

  function showRoom() {
    const session = match!.session
    const code = session.code!
    const next = roomPanel({
      code, link: inviteLink(server, code), mode: session.view()?.mode ?? mode, share: touch && 'share' in navigator,
      onMode: (m) => session.setMode(m), onPlay: resume, onLeave: () => leave(),
    })
    open('room', next.el)
    room = next
  }

  function showSettings(back: () => void) {
    open('settings', settingsPanel(settings, apply, back))
  }

  function showMenu(error = '', rejoin: string | null = null) {
    open('none', null)
    start?.el.remove()
    start = startScreen({
      name, mode, error, rejoin,
      invite: rejoin ? null : parseCode(new URLSearchParams(location.search).get('room') ?? ''),
      onSettings: () => {
        start!.el.hidden = true
        showSettings(() => { open('none', null); start!.el.hidden = false })
      },
      onSolo: (n, m) => {
        remember(n, m)
        setUrl(null)
        try { play(sessions.solo(n, m)) } catch (e) { console.error(e); start!.error('The match could not start.') }
      },
      onCreate: (n, m) => {
        remember(n, m)
        void enter(async () => sessions.create(m, server), true)
      },
      onJoin: (n, code) => {
        remember(n, mode)
        void enter(async () => code, false)
      },
    })
    add(root, start.el)
    // The island drifting past behind the menu.
    try { backdrop ??= sessions.solo('', mode) } catch (e) { console.error(e) }
  }

  function remember(n: string, m: ModeId) {
    name = n
    mode = m
    write(local, 'name', n)
  }

  /** The token kept for this tab, if it is for this room: it gives back the same player. */
  function kept(code: string): string | undefined {
    const [saved, token] = read(tab, 'seat')?.split(' ') ?? []
    return saved === code ? token : undefined
  }

  async function enter(find: () => Promise<string>, invite: boolean) {
    const from = start!
    if (from.el.classList.contains('busy')) return
    from.busy(true)
    try {
      const code = await find()
      const token = kept(code)
      const session = await sessions.join({ code, name, token, server })
      // They started something else while we were connecting.
      if (start !== from) return session.close()
      write(tab, 'seat', `${code} ${session.token ?? ''}`)
      setUrl(code)
      play(session)
      // A rejoin goes straight back in.
      if (invite || !token) showRoom()
    } catch (e) {
      if (start !== from) return
      const reason = e instanceof Error ? e.message : String(e)
      // A dead invite link: offer the ordinary start screen, with its code field.
      if (/no room/i.test(reason) && new URLSearchParams(location.search).has('room')) {
        setUrl(null)
        return showMenu(explain(reason))
      }
      from.busy(false)
      from.error(explain(reason))
    }
  }

  function play(session: Session & { token?: string }) {
    backdrop?.close()
    backdrop = null
    start?.el.remove()
    start = null
    const hud = createHud({ touch, onPause: showPause, onScores: () => hud.toggle() })
    const loop = createLoop({ renderer, input, audio }, session, () => ({ menu: overlay !== 'none', hidden: document.hidden }), (ev) => hud.events(ev, session.selfId))
    match = { session, loop, hud }
    session.onClose((reason) => {
      if (match?.session !== session) return
      const code = session.code
      close()
      showMenu(explain(reason), code)
    })
    add(root, hud.el)
    setActive(true)
    audio.ui('start')
  }

  function close() {
    match?.session.close()
    match?.hud.el.remove()
    match = null
    open('none', null)
  }

  function leave() {
    close()
    write(tab, 'seat', null)
    setUrl(null)
    showMenu()
  }

  addEventListener('keydown', (e) => {
    if (!match) return
    if (e.code === 'Tab' && overlay === 'none') {
      e.preventDefault()
      match.hud.hold(true)
    } else if (e.code === 'Escape' && !e.repeat) overlay === 'none' ? showPause() : resume()
  })
  addEventListener('keyup', (e) => { if (e.code === 'Tab') match?.hud.hold(false) })
  addEventListener('blur', () => match?.hud.hold(false))
  // While the pointer is locked the browser keeps Escape to itself and only unlocks.
  document.addEventListener('pointerlockchange', () => { // The top-down camera frees the pointer on purpose.
    if (!document.pointerLockElement && match && overlay === 'none' && input.camera.mode !== 'top') showPause() })
  const unlock = () => audio.unlock()
  addEventListener('pointerdown', unlock)
  addEventListener('keydown', unlock)
  root.addEventListener('click', (e) => { if ((e.target as Element).closest('button') && !(e.target as Element).closest('.touch')) audio.ui('click') })
  addEventListener('resize', () => renderer.resize())

  let pumped = performance.now()
  setInterval(() => {
    const t = performance.now()
    match?.loop.pump(t - pumped)
    if (backdrop && !document.hidden) backdrop.sendInput({ moveX: 0, moveZ: 0, yaw: orbit, pitch: 0, buttons: 0 })
    pumped = t
  }, 1000 / 30)

  let drawn = performance.now()
  const draw = (t: number) => {
    requestAnimationFrame(draw)
    const dt = Math.min(0.1, Math.max(0, (t - drawn) / 1000))
    drawn = t
    if (!match) {
      const view = backdrop?.view()
      orbit += dt * 0.06
      if (view) renderer.frame(view, backdrop!.selfId, { mode: 'third', yaw: orbit, pitch: -0.15, aiming: false }, dt)
      return
    }
    const frame = match.loop.frame(dt)
    if (!frame) return
    const { view, cam } = frame
    const { session, hud } = match
    hud.update(view, session.selfId, cam, session.ping(), innerHeight, !touch && !document.pointerLockElement && overlay === 'none')
    room?.update(view.mode, view.players, session.selfId, session.host)
    // The camera can also be switched from the keyboard: keep the choice.
    if (cam.mode !== settings.camera && overlay === 'none') { settings = { ...settings, camera: cam.mode }; write(local, 'settings', JSON.stringify(settings)) }
  }
  requestAnimationFrame(draw)

  add(root, h('div', { class: 'rotate' }, 'Turn your phone sideways'))
  const invited = parseCode(params.get('room') ?? '')
  showMenu()
  // A reload in the middle of a match goes straight back to it.
  if (invited && name && kept(invited)) void enter(async () => invited, false)
}
