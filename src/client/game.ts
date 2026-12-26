// Menus, display and game loop. main.ts calls startGame once with the renderer, input and sound.
import './ui.css'
import './ui/v2.css'
import './ui/intro.css'
import { WEAPONS } from '../shared/constants.ts'
import { Layer } from '../shared/build.ts'
import { getMap, type MapPick } from '../shared/maps.ts'
import type { ClassId, MapId, ModeId, Rules } from '../shared/types.ts'
import { aimDistance, eyeOf } from './input/logic.ts'
import { createIntroController, INTRO_AFTER_KEY, INTRO_STORAGE_KEY, IntroSession, parseIntroState, type IntroController, type IntroState } from './intro.ts'
import type { Session } from './session.ts'
import { LocalSession } from './net/local.ts'
import { createRoom, NetSession } from './net/net.ts'
import { currentHost, inApp, startHost } from './net/host.ts'
import { connectLan, lanEnded, lanInvite } from './ui/lan.ts'
import type { GameDeps, Sessions, Settings } from './ui/deps.ts'
import { add, h } from './ui/dom.ts'
import { createBuildBar } from './ui/build.ts'
import { createCrosshair } from './ui/crosshair.ts'
import { createHud } from './ui/hud.ts'
import { CLASS_IDS, cleanName, explain, inviteLink, parseClass, parseCode, parseMapPick, parseMode, parseRules, parseSettings, randomName, serverAddress } from './ui/logic.ts'
import { drawLobby } from './lobby/stage.ts'
import { createLoop } from './ui/loop.ts'
import { loadingScreen } from './ui/loading.ts'
import { classPanel, pausePanel, roomPanel, settingsPanel, startScreen } from './ui/menu.ts'

export type { GameAudio, GameDeps, GameInput, Quality, Settings } from './ui/deps.ts'

const online: Sessions = {
  solo: (name, mode, map, cls, rules) => new LocalSession({ name, mode, map, cls, rules }),
  create: (mode, server, map, rules) => createRoom(mode, server, map, rules),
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
  const home = serverAddress(inApp() ? import.meta.env.VITE_SERVER : undefined, location.origin)
  /** False in public builds: solo and same Wi-Fi only. */
  const hasServer = import.meta.env.VITE_SOLO ? false : !inApp() || !!import.meta.env.VITE_SERVER
  /** Where the current or last room is: home, or a device on this Wi-Fi. */
  let server = home
  const touch = params.has('touch') || matchMedia('(pointer: coarse)').matches
  document.body.classList.toggle('is-touch', touch)

  let settings = parseSettings(read(local, 'prefs'))
  // First person became the usual view in 1.1: everyone starts there once.
  if (read(local, 'eyes') !== '1') { write(local, 'eyes', '1'); if (settings.camera === 'third') settings.camera = 'first' }
  let name = read(local, 'name') ?? ''
  if (!name) { name = randomName(); write(local, 'name', name) }
  let mode: ModeId = parseMode(read(local, 'mode'))
  let mapPick: MapPick = parseMapPick(read(local, 'map'))
  let rules: Rules = parseRules(read(local, 'rules'))
  let chosenClass: ClassId = parseClass(read(local, 'cls'))
  let usedGrapple = read(local, 'hint:grapple') === '1'
  let usedAbility = read(local, 'hint:ability') === '1'
  let introState: IntroState = parseIntroState(read(local, INTRO_STORAGE_KEY))
  let offerAfterInvite = read(tab, INTRO_AFTER_KEY) === '1'
  const setIntroState = (s: IntroState) => { introState = s; write(local, INTRO_STORAGE_KEY, s) }
  const setOfferAfterInvite = (on: boolean) => { offerAfterInvite = on; write(tab, INTRO_AFTER_KEY, on ? '1' : null) }

  interface Match {
    session: Session & { token?: string }
    loop: ReturnType<typeof createLoop>
    hud: ReturnType<typeof createHud>
    build: ReturnType<typeof createBuildBar>
    cross: ReturnType<typeof createCrosshair>
    intro: IntroController | null
    /** Null until this match has asked for its map, because the menu shows another one. */
    loadedMap: MapId | null
    loadingMap: MapId | null
    loadGen: number
    loadEl: ReturnType<typeof loadingScreen> | null
  }
  let match: Match | null = null
  let overlay: 'none' | 'room' | 'pause' | 'settings' | 'classes' = 'none'
  let panel: HTMLElement | null = null
  let room: ReturnType<typeof roomPanel> | null = null
  let start: ReturnType<typeof startScreen> | null = null
  let backdrop: Session | null = null
  let backdropMap: MapId = 'island'
  let backdropGen = 0
  let orbit = 0
  /** Down and waiting: the mouse is free to pick a class. */
  let down = false

  const apply = (s: Settings) => {
    settings = s
    write(local, 'prefs', JSON.stringify(s))
    input.sensitivity = s.sensitivity
    input.camera.mode = s.camera
    input.leftHanded = s.leftHanded
    input.configure?.(s)
    match?.hud.setKeys(s.keys)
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
    room?.dispose()
    panel?.remove()
    overlay = next
    panel = el
    room = null
    if (el) add(root, el)
    setActive(!!match && next === 'none' && !match.loadingMap)
  }
  /** While a menu or map loader is up the touch controls are hidden and the mouse is free. */
  function setActive(active: boolean) {
    root.classList.toggle('idle', !active)
    if (!active && document.pointerLockElement) document.exitPointerLock()
  }
  const resume = () => open('none', null)

  function pickClass(cls: ClassId) {
    chosenClass = cls
    write(local, 'cls', cls)
    if (!match) return
    match.session.setClass(cls)
    match.hud.setPendingClass(cls)
  }

  function showClasses(firstSpawn: boolean, back?: () => void) {
    if (!match) return
    open('classes', classPanel({
      current: chosenClass,
      firstSpawn,
      onPick: (cls) => {
        pickClass(cls)
        resume()
      },
      onBack: back,
    }))
  }

  function showPause() {
    if (!match) return
    open('pause', pausePanel({
      solo: match.session.code === null,
      cls: chosenClass,
      onResume: resume,
      onClass: () => showClasses(false, showPause),
      onInvite: showRoom,
      onPractice: match.intro ? undefined : () => startIntro(),
      onSettings: () => showSettings(showPause),
      onLeave: () => leave(),
    }))
  }

  function showRoom(askClassOnPlay = false) {
    const session = match!.session
    const code = session.code!, host = currentHost()
    const next = roomPanel({
      code,
      link: inviteLink(host?.addresses[0] ? `http://${host.addresses[0]}` : server, code),
      mode: session.view()?.mode ?? mode,
      map: session.mapPick,
      share: touch && 'share' in navigator,
      onMode: (m) => session.setMode(m),
      onMap: (m) => {
        mapPick = m
        write(local, 'map', m)
        session.setMap(m)
      },
      rules: session.rules,
      onRules: (r) => session.setRules(r),
      onPlay: () => askClassOnPlay ? showClasses(true, () => showRoom(true)) : resume(),
      onLeave: () => leave(),
    })
    if (host) lanInvite(next.el, host, askClassOnPlay)
    open('room', next.el)
    room = next
  }

  function showSettings(back: () => void) {
    open('settings', settingsPanel(settings, apply, back, { touch, onPractice: () => startIntro() }))
  }

  function swapBackdrop(pick: MapPick) {
    const target: MapId = pick === 'shuffle' ? backdropMap : pick
    if (match || (backdrop && target === backdropMap)) return
    backdropMap = target
    const gen = ++backdropGen
    try {
      backdrop?.close()
      backdrop = sessions.solo('', mode, target, chosenClass, rules)
      void renderer.setMap(getMap(target)).catch((e) => {
        if (gen === backdropGen) console.error('Backdrop swap failed:', e)
      })
    } catch (e) { console.error(e) }
  }

  function showMenu(error = '', rejoin: string | null = null, openFriends = false) {
    open('none', null)
    start?.dispose()
    start?.el.remove()
    const inviteCode = rejoin || !hasServer ? null : parseCode(new URLSearchParams(location.search).get('room') ?? '')
    if (inviteCode && introState === 'unseen') setOfferAfterInvite(true)
    const shouldOfferIntro = !inviteCode && introState === 'unseen' && (offerAfterInvite || !rejoin)
    start = startScreen({
      name, mode, map: mapPick, cls: chosenClass, rules, touch, error, rejoin,
      backdropReady: true,
      invite: inviteCode,
      intro: shouldOfferIntro,
      onIntro: () => { setOfferAfterInvite(false); startIntro() },
      onIntroDismiss: () => { setOfferAfterInvite(false); if (introState === 'unseen') setIntroState('skipped') },
      online: hasServer,
      onMapChange: (mp) => { mapPick = mp; write(local, 'map', mp); swapBackdrop(mp) },
      onModeChange: (m) => { mode = m; write(local, 'mode', m) },
      onClassChange: (c) => { chosenClass = c; write(local, 'cls', c) },
      onRulesChange: (r) => { rules = r; write(local, 'rules', JSON.stringify(r)) },
      onSettings: () => {
        start!.setPaused(true)
        start!.el.hidden = true
        showSettings(() => { open('none', null); start!.el.hidden = false; start!.setPaused(false) })
      },
      onSolo: (n, m, mp, r) => {
        remember(n, m, mp, r)
        setUrl(null)
        try {
          const session = sessions.solo(n, m, mp, chosenClass, r)
          play(session, false)
        } catch (e) { console.error(e); start!.error('The match could not start.') }
      },
      onCreate: (n, m, mp, r) => {
        remember(n, m, mp, r)
        void enter(async () => sessions.create(m, home, mp, r), true)
      },
      onJoin: (n, code) => {
        remember(n, mode, mapPick, rules)
        void enter(async () => code, false, code === rejoin ? server : home)
      },
    })
    add(root, start.el)
    if (openFriends) start.openFriends()
    // The chosen map drifting past behind the menu.
    const initial: MapId = mapPick === 'shuffle' ? 'island' : mapPick
    if (!backdrop) {
      backdropMap = initial
      try {
        backdrop = sessions.solo('', mode, initial, chosenClass, rules)
        if (initial !== 'island') void renderer.setMap(getMap(initial)).catch((e) => console.error(e))
      } catch (e) { console.error(e) }
    } else if (initial !== backdropMap) {
      swapBackdrop(initial)
    }
  }

  connectLan({
    onHost: () => {
      remember(typedName(), mode, mapPick, rules)
      void enter(async () => {
        const host = await startHost({ name, mode, map: mapPick, rules })
        server = host.server
        return host.code
      }, true, null)
    },
    onJoin: (at, code) => {
      // A page cannot leave its secure address for a plain one, so a browser goes there instead.
      if (!inApp()) return location.assign(at)
      remember(typedName(), mode, mapPick, rules)
      void enter(async () => code ?? sessions.create(mode, at), false, at)
    },
  })
  const typedName = () => cleanName(start!.el.querySelector<HTMLInputElement>('[aria-label="Your name"]')?.value ?? '') || name

  function remember(n: string, m: ModeId, mp: MapPick, r: Rules) {
    name = n
    mode = m
    mapPick = mp
    rules = r
    write(local, 'name', n)
    write(local, 'mode', m)
    write(local, 'map', mp)
    write(local, 'rules', JSON.stringify(r))
  }

  /** The token kept for this tab, if it is for this room: it gives back the same player. */
  function kept(code: string): string | undefined {
    const [saved, token] = read(tab, 'seat')?.split(' ') ?? []
    return saved === code ? token : undefined
  }

  /** `at` is where the room is, or null when finding it sets that. */
  async function enter(find: () => Promise<string>, invite: boolean, at: string | null = home) {
    const from = start!
    if (from.el.classList.contains('busy')) return
    from.busy(true)
    try {
      const code = await find()
      if (at) server = at
      const token = kept(code)
      const session = await sessions.join({ code, name, token, server, cls: chosenClass })
      // They started something else while we were connecting.
      if (start !== from) { currentHost()?.stop(); return session.close() }
      write(tab, 'seat', `${code} ${session.token ?? ''}`)
      setUrl(server === home ? code : null)
      play(session, false)
      // A rejoin goes straight back in; a fresh join picks room or kit.
      if (invite || !token) showRoom(true)
      else resume()
    } catch (e) {
      currentHost()?.stop()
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

  function swapMap(m: Match, mapId: MapId) {
    if (m.loadingMap === mapId) return
    const gen = ++m.loadGen
    m.loadingMap = mapId
    setActive(false)
    if (!m.loadEl) {
      m.loadEl = loadingScreen(mapId)
      add(root, m.loadEl.el)
    }
    m.loadEl.set(mapId, 0.05)
    const nextMap = m.session instanceof IntroSession ? m.session.map : getMap(mapId)
    void renderer.setMap(nextMap, (done) => {
      if (match !== m || m.loadGen !== gen) return
      m.loadEl?.set(mapId, done)
    }).then(() => {
      if (match !== m || m.loadGen !== gen) return
      m.loadedMap = mapId
      m.loadingMap = null
      m.loadEl?.el.remove()
      m.loadEl = null
      input.setMap?.(nextMap)
      m.hud.resetMatch()
      setActive(overlay === 'none')
    }).catch((err) => {
      console.error('Failed to switch map:', err)
      if (match !== m || m.loadGen !== gen) return
      m.loadingMap = null
      m.loadEl?.el.remove()
      m.loadEl = null
      setActive(overlay === 'none')
    })
  }

  function startIntro() {
    close()
    setOfferAfterInvite(false)
    if (introState === 'unseen') setIntroState('left')
    setUrl(null)
    const session = new IntroSession({ name: name || 'Rookie', baseMap: getMap('island'), cls: 'trooper' })
    play(session, false)
    const current = match!
    const intro = createIntroController({
      root,
      session,
      touch,
      getKeys: () => settings.keys,
      getDevice: () => input.device ?? (touch ? 'touch' : 'mouse'),
      project: renderer.project ? (pos) => renderer.project!(pos) : undefined,
      setAimCamera: (yaw, pitch) => { input.camera.yaw = yaw; input.camera.pitch = pitch },
      onExit: (state, next) => {
        if (state === 'done') setIntroState('done')
        else if (introState !== 'done') setIntroState(state)
        close()
        if (next === 'play') {
          try {
            play(sessions.solo(name, mode, 'island', chosenClass, rules), true)
          } catch (e) { console.error(e); showMenu('The match could not start.') }
        } else if (next === 'friends') {
          showMenu('', null, true)
        } else {
          showMenu()
        }
      },
    })
    current.intro = intro
  }

  function play(session: Session & { token?: string }, askClass: boolean) {
    backdrop?.close()
    backdrop = null
    start?.dispose()
    start?.el.remove()
    start = null
    const hud = createHud({
      touch,
      keys: settings.keys,
      device: input.device,
      hints: { grapple: usedGrapple, ability: usedAbility },
      onHintUsed: (kind) => {
        if (kind === 'grapple') { usedGrapple = true; write(local, 'hint:grapple', '1') }
        else { usedAbility = true; write(local, 'hint:ability', '1') }
      },
      onPause: showPause,
      onScores: () => hud.toggle(),
      onPlayAgain: session.host ? () => { const v = session.view(); if (v?.phase === 'results') session.setMode(v.mode) } : undefined,
      onPickClass: pickClass,
      onPickSlot: (n) => input.slot?.(n),
    })
    const cross = createCrosshair()
    const loop = createLoop(
      { renderer, input, audio },
      session,
      () => ({ menu: overlay !== 'none' || !!match?.intro?.finished, hidden: document.hidden, loading: !!match?.loadingMap }),
      (ev) => {
        hud.events(ev, session.selfId)
        cross.events(ev, session.selfId)
        match?.intro?.events(ev, session.selfId)
      },
    )
    match = { session, loop, hud, build: createBuildBar(touch), cross, intro: null, loadedMap: null, loadingMap: null, loadGen: 0, loadEl: null }
    session.onClose((reason) => {
      if (match?.session !== session) return
      const code = session.code
      close()
      showMenu(explain(reason), code)
      if (code && /^http:\/\/\d/.test(server)) add(root, lanEnded(explain(reason)))
    })
    add(hud.el, match.build.el, cross.el)
    add(root, hud.el)
    if (askClass) showClasses(true)
    else setActive(true)
    audio.ui('start')
  }

  function close() {
    if (match?.intro && !match.intro.finished && introState !== 'done') setIntroState('left')
    match?.intro?.dispose()
    match?.loadEl?.el.remove()
    match?.session.close()
    currentHost()?.stop()
    match?.hud.el.remove()
    match = null
    down = false
    open('none', null)
  }

  function leave() {
    const hosting = !!currentHost()
    const code = match?.session.code && !hosting ? match.session.code : null
    close()
    if (!code) write(tab, 'seat', null)
    setUrl(null)
    showMenu('', code)
  }

  addEventListener('keydown', (e) => {
    if (!match) return
    if (e.code === 'Tab' && overlay === 'none' && !match.loadingMap) {
      e.preventDefault()
      match.hud.hold(true)
    } else if (down && overlay === 'none' && /^Digit[1-6]$/.test(e.code)) {
      pickClass(CLASS_IDS[Number(e.code[5]) - 1])
    } else if (e.code === 'Escape' && !e.repeat) {
      if (match.loadingMap) return
      overlay === 'none' ? showPause() : resume()
    }
  })
  addEventListener('keyup', (e) => { if (e.code === 'Tab') match?.hud.hold(false) })
  addEventListener('blur', () => match?.hud.hold(false))
  // While the pointer is locked the browser keeps Escape to itself and only unlocks.
  document.addEventListener('pointerlockchange', () => { // The top-down camera frees the pointer on purpose.
    // A click beside the class buttons must not take the mouse away again.
    if (document.pointerLockElement && down) return document.exitPointerLock()
    if (!document.pointerLockElement && !down && match && !match.loadingMap && overlay === 'none' && !match.intro?.finished && input.camera.mode !== 'top') showPause()
  })
  input.onPause = () => { if (match && !match.loadingMap) overlay === 'none' ? showPause() : resume() }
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
  /** The map with what is built on it, for the distance in the scope. */
  const stood = new Layer()
  const draw = (t: number) => {
    requestAnimationFrame(draw)
    const dt = Math.min(0.1, Math.max(0, (t - drawn) / 1000))
    drawn = t
    if (!match) {
      const view = backdrop?.view()
      orbit += dt * 0.06
      if (view && !drawLobby(renderer, backdropMap, dt)) renderer.orbit(view, orbit, dt)
      return
    }
    const frame = match.loop.frame(dt)
    if (!frame) return
    const { view, cam } = frame
    const { session, hud } = match

    if (view.mapId !== match.loadedMap && match.loadingMap !== view.mapId) {
      swapMap(match, view.mapId)
    }
    if (match.loadingMap) return

    // Keep the chosen room map orbiting live in 3D behind the living room screen!
    if (overlay === 'room') {
      orbit += dt * 0.06
      renderer.orbit(view, orbit, dt)
    }

    // Live distance readout when scoped.
    const me = view.players.find((p) => p.id === session.selfId)
    const wasDown = down
    down = !!me && !me.alive && view.phase === 'playing'
    if (down && document.pointerLockElement) document.exitPointerLock()
    if (wasDown && !down && me?.alive && overlay === 'none') input.capture?.()
    if (me?.alive && cam.scoped) {
      const { from, dir } = renderer.aim()
      const dist = aimDistance(from, dir, eyeOf(me), view.players, me, stood.of(getMap(view.mapId), view.pieces), WEAPONS[me.weapon].range)
      hud.setScopeDistance(dist)
    } else {
      hud.setScopeDistance(null)
    }

    if (input.device) hud.setDevice(input.device)
    if (input.cross) match.cross.update(view, session.selfId, cam, input.cross, renderer)
    match.build.update(view, session.selfId, cam, settings.keys, input.device)
    const introOn = !!match.intro
    hud.update(view, session.selfId, cam, session.ping(), innerHeight, !touch && !down && input.device !== 'pad' && !document.pointerLockElement && overlay === 'none' && !match.intro?.finished)
    if (introOn && match.intro?.stepId === 'pickup_aim') input.usable = true
    else input.usable = hud.usable
    match.intro?.update(view, cam, dt)
    room?.update(view.mode, session.mapPick, view.players, session.selfId, session.host, session.rules)
    // The camera can also be switched from the keyboard: keep the choice.
    if (cam.mode !== settings.camera && overlay === 'none') { settings = { ...settings, camera: cam.mode }; write(local, 'prefs', JSON.stringify(settings)) }
  }
  requestAnimationFrame(draw)

  add(root, h('div', { class: 'rotate' }, 'Turn your phone sideways'))
  const invited = parseCode(params.get('room') ?? '')
  showMenu()
  // A reload in the middle of a match goes straight back to it.
  if (invited && name && kept(invited)) void enter(async () => invited, false)
}
