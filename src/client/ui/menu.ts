// Start screen, room panel, class picker, map loading screen, pause and settings.
import { renderSVG } from 'uqr'
import { CLASSES, MAX_PLAYERS, MODES } from '../../shared/constants.ts'
import { MAPS, type MapPick } from '../../shared/maps.ts'
import { NAME_MAX } from '../../shared/protocol.ts'
import type { ClassId, MapId, ModeId, Player } from '../../shared/types.ts'
import type { Settings } from './deps.ts'
import { h, text } from './dom.ts'
import { CLASS_IDS, MAP_THUMBS, WEAPON_NAMES, abilityWaitText, classMarks, classStatWord, cleanName, mapPickLabel, mapPickLine, parseCode, stepMapPick, stepMode } from './logic.ts'

export const button = (label: string, onclick: () => void, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, label)

/** A row of choices where one is picked. */
function choice<T extends string>(label: string, options: [T, string][], value: T, pick: (v: T) => void) {
  const buttons = options.map(([v, name]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === v)))
    pick(v)
  } }, name))
  return h('div', { class: 'field' }, h('span', {}, label), h('div', { class: 'seg' }, ...buttons))
}

function modePicker(mode: ModeId, pick: (m: ModeId) => void) {
  const name = h('output', {}, MODES[mode].name)
  const set = (m: ModeId) => { mode = m; text(name, MODES[m].name); pick(m) }
  const el = h('div', { class: 'stepper' },
    h('button', { type: 'button', 'aria-label': 'Previous mode', onclick: () => set(stepMode(mode, -1)) }, '‹'),
    name,
    h('button', { type: 'button', 'aria-label': 'Next mode', onclick: () => set(stepMode(mode, 1)) }, '›'))
  return { el, show(m: ModeId) { mode = m; text(name, MODES[m].name) } }
}

/** Picture slot ready for future /maps/<id>.webp assets without issuing 404s today. */
function mapThumb(initial: MapPick) {
  const img = h('img', { class: 'map-thumb-img', alt: '', decoding: 'async' }) as HTMLImageElement
  const tag = h('span', { class: 'map-thumb-tag' })
  const el = h('div', { class: 'map-thumb', 'aria-hidden': 'true' },
    h('i', { class: 'map-thumb-hill a' }),
    h('i', { class: 'map-thumb-hill b' }),
    h('i', { class: 'map-thumb-water' }),
    img,
    tag)

  const show = (pick: MapPick) => {
    el.dataset.map = pick
    const src = pick === 'shuffle' ? undefined : MAP_THUMBS[pick]
    if (src) {
      img.hidden = false
      if (img.getAttribute('src') !== src) img.src = src
      text(tag, '')
      tag.hidden = true
    } else {
      img.hidden = true
      img.removeAttribute('src')
      tag.hidden = false
      text(tag, pick === 'shuffle' ? 'All four maps' : 'Preview soon')
    }
  }
  img.addEventListener('error', () => {
    img.hidden = true
    tag.hidden = false
    text(tag, 'Preview soon')
  })
  show(initial)
  return { el, show }
}

function mapPicker(pick: MapPick, onPick: (m: MapPick) => void) {
  const name = h('output', {}, mapPickLabel(pick))
  const line = h('p', { class: 'pick-line' }, mapPickLine(pick))
  const thumb = mapThumb(pick)
  const set = (m: MapPick) => {
    pick = m
    text(name, mapPickLabel(m))
    text(line, mapPickLine(m))
    thumb.show(m)
    onPick(m)
  }
  const stepper = h('div', { class: 'stepper map-stepper' },
    h('button', { type: 'button', 'aria-label': 'Previous map', onclick: () => set(stepMapPick(pick, -1)) }, '‹'),
    name,
    h('button', { type: 'button', 'aria-label': 'Next map', onclick: () => set(stepMapPick(pick, 1)) }, '›'))
  const el = h('div', { class: 'picker-wrap' }, stepper, line)
  return {
    el,
    thumb: thumb.el,
    show(m: MapPick) {
      pick = m
      text(name, mapPickLabel(m))
      text(line, mapPickLine(m))
      thumb.show(m)
    },
    lock(locked: boolean) { stepper.classList.toggle('locked', locked) },
  }
}

function statBar(label: string, n: number, word: string) {
  return h('div', { class: 'pip-row', 'aria-label': `${label}: ${word}` },
    h('span', { class: 'pip-lbl' }, label),
    h('div', { class: 'pips' }, ...[1, 2, 3, 4, 5].map((i) => h('i', { class: i <= n ? 'on' : '' }))),
    h('em', { class: 'pip-word' }, word))
}

const DUCK_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true">
  <rect x="6" y="18" width="18" height="9" fill="#d9a13b"/>
  <rect x="4" y="16" width="5" height="6" fill="#c4892a"/>
  <rect x="8" y="20" width="12" height="5" fill="#c4892a"/>
  <rect x="10" y="19" width="8" height="4" fill="#e6b95c"/>
  <rect x="18" y="8" width="9" height="10" fill="#e6b95c"/>
  <rect x="19" y="7" width="7" height="2" fill="#f2cf7e"/>
  <rect x="26" y="12" width="5" height="3" fill="#b0502f"/>
  <rect x="26" y="14" width="4" height="1" fill="#8d391e"/>
  <rect x="23" y="10" width="2" height="2" fill="#17261f"/>
  <rect x="23" y="10" width="1" height="1" fill="#f6eedd"/>
  <rect x="11" y="27" width="3" height="2" fill="#b0502f"/>
  <rect x="19" y="27" width="3" height="2" fill="#b0502f"/>
  <rect x="6" y="17" width="1" height="1" fill="#17261f"/>
  <rect x="19" y="7" width="7" height="1" fill="#17261f"/>
  <rect x="11" y="29" width="3" height="1" fill="#17261f"/>
  <rect x="19" y="29" width="3" height="1" fill="#17261f"/>
</svg>`

const DUCK_QUIPS = ['QUACK', 'BONK', 'HONK', 'NOPE', 'OUCH']

/** A tiny voxel duck that waddles along the top edge of the menu card and can be shot. */
function menuDuck() {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  let hits = 0
  let respawning = false
  let timer = 0
  const pop = h('span', { class: 'duck-pop', 'aria-live': 'polite' })
  const count = h('span', { class: 'duck-score' })
  count.hidden = true

  const btn = h('button', {
    type: 'button',
    class: 'menu-duck',
    'aria-label': 'Shoot the duck',
    onclick: () => {
      if (respawning) return
      hits++
      const word = DUCK_QUIPS[(hits - 1) % DUCK_QUIPS.length]
      text(pop, word)
      text(count, `×${hits}`)
      count.hidden = false
      if (reduced) {
        pop.classList.remove('show')
        void pop.offsetWidth
        pop.classList.add('show')
        return
      }
      respawning = true
      track.classList.add('hit')
      pop.classList.remove('show')
      void pop.offsetWidth
      pop.classList.add('show')
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        respawning = false
        track.classList.remove('hit')
        track.classList.toggle('flipped')
      }, 1900)
    },
  }) as HTMLButtonElement
  btn.innerHTML = DUCK_SVG

  const walker = h('div', { class: 'duck-walker' }, pop, btn)
  const track = h('div', { class: 'duck-track' }, walker, count)
  return track
}

export interface ClassOptions {
  current: ClassId
  /** True before first spawn; false when changing mid-match. */
  firstSpawn?: boolean
  onPick(cls: ClassId): void
  onBack?(): void
}

export function classPanel(o: ClassOptions) {
  const base = import.meta.env.BASE_URL ?? '/'
  const cards = CLASS_IDS.map((id) => {
    const def = CLASSES[id]
    const marks = classMarks(id)
    const active = id === o.current
    const portrait = h('img', {
      class: 'cc-portrait',
      src: `${base}portraits/${id}.webp`,
      alt: '',
      width: 140,
      height: 160,
      decoding: 'async',
    }) as HTMLImageElement
    portrait.addEventListener('error', () => { portrait.hidden = true })

    const card = h('button', {
      type: 'button',
      class: `class-card${active ? ' active' : ''}`,
      'aria-pressed': String(active),
      onclick: () => o.onPick(id),
    },
    portrait,
    h('div', { class: 'cc-body' },
      h('div', { class: 'cc-head' },
        h('strong', {}, def.name)),
      h('p', { class: 'cc-ability-row' },
        h('span', { class: 'cc-ability' }, def.ability),
        h('em', { class: 'cc-wait' }, abilityWaitText(id))),
      h('p', { class: 'cc-line' }, def.line),
      h('p', { class: 'cc-guns' }, `${WEAPON_NAMES[def.guns[0]]}  /  ${WEAPON_NAMES[def.guns[1]]}`),
      h('div', { class: 'cc-stats' },
        statBar('Health', marks.hp, classStatWord('health', id)),
        statBar('Speed', marks.speed, classStatWord('speed', id)))))
    return card
  })
  return h('section', { class: 'screen sheet class-sheet' },
    h('div', { class: 'slab class-slab' },
      h('div', { class: 'class-head' },
        h('div', {},
          h('h2', {}, o.firstSpawn ? 'Pick your kit' : 'Switch kit'),
          h('p', { class: 'note' }, o.firstSpawn ? 'One tap picks and drops you in.' : 'One tap picks. Applies at your next spawn.')),
        o.onBack ? button('Back', o.onBack, 'quiet') : null),
      h('div', { class: 'class-grid' }, ...cards)))
}

export function loadingScreen(mapId: MapId) {
  const info = MAPS[mapId]
  const title = h('h2', {}, info.name)
  const line = h('p', {}, info.line)
  const fill = h('b')
  const el = h('section', { class: 'screen map-load', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'slab map-load-card' },
      h('span', { class: 'map-load-kicker' }, 'Heading to'),
      title,
      line,
      h('div', { class: 'map-load-bar' }, fill)))
  return {
    el,
    set(nextMap: MapId, done: number) {
      const m = MAPS[nextMap]
      text(title, m.name)
      text(line, m.line)
      fill.style.width = `${Math.round(Math.max(0.05, Math.min(1, done)) * 100)}%`
    },
  }
}

export interface StartOptions {
  name: string
  mode: ModeId
  map: MapPick
  /** Set when the page was opened from an invite link. */
  invite: string | null
  error: string
  /** Set after a dropped connection. */
  rejoin: string | null
  onSolo(name: string, mode: ModeId, map: MapPick): void
  onCreate(name: string, mode: ModeId, map: MapPick): void
  onJoin(name: string, code: string): void
  onSettings(): void
}

export function startScreen(o: StartOptions) {
  let mode = o.mode
  let map = o.map
  const error = h('p', { class: 'error', role: 'alert' }, o.error)
  const name = h('input', { class: 'text', value: o.name, maxlength: NAME_MAX, placeholder: 'Your name', 'aria-label': 'Your name', autocomplete: 'nickname', spellcheck: 'false' })
  const code = h('input', { class: 'text code', placeholder: 'Code', 'aria-label': 'Room code', maxlength: 200, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false' })
  const named = (go: (name: string) => void) => () => {
    const n = cleanName(name.value)
    if (n) return go(n)
    text(error, 'Pick a name first.')
    name.focus()
  }
  const join = named((n) => {
    const c = parseCode(code.value)
    if (c) return o.onJoin(n, c)
    text(error, 'A room code is 5 letters.')
    code.focus()
  })
  const modes = modePicker(mode, (m) => { mode = m })
  const maps = mapPicker(map, (m) => { map = m })
  const actions = o.invite
    ? [
        h('p', { class: 'invite' }, 'Invited to room ', h('b', {}, o.invite)),
        button('Join game', named((n) => o.onJoin(n, o.invite!)), 'primary'),
        button('Play solo instead', named((n) => o.onSolo(n, mode, map))),
      ]
    : [
        h('div', { class: 'pick-stack' },
          maps.thumb,
          h('div', { class: 'pick-pair' },
            h('div', { class: 'pick-cell' }, h('label', { class: 'pick-lbl' }, 'Mode'), modes.el),
            h('div', { class: 'pick-cell' }, h('label', { class: 'pick-lbl' }, 'Map'), maps.el))),
        h('div', { class: 'row' },
          button('Play solo', named((n) => o.onSolo(n, mode, map)), 'primary'),
          button('Create room', named((n) => o.onCreate(n, mode, map)), 'second')),
        h('form', { class: 'join', onsubmit: (e: Event) => { e.preventDefault(); join() } }, code, h('button', { class: 'btn' }, 'Join')),
      ]
  if (o.invite) name.addEventListener('keydown', (e) => { if (e.key === 'Enter') named((n) => o.onJoin(n, o.invite!))() })

  const slabWrap = h('div', { class: 'start-slab-wrap' },
    menuDuck(),
    h('div', { class: 'slab' },
      name, ...actions, error,
      o.rejoin && button(`Rejoin room ${o.rejoin}`, named((n) => o.onJoin(n, o.rejoin!)))))

  const title = h('div', { class: 'title-lockup' },
    h('span', { class: 'title-kicker' }, 'Six kits · No fall damage'),
    h('h1', {},
      h('span', { class: 't-top' }, 'Island'),
      h('span', { class: 't-bot' }, 'shooter')))

  const el = h('section', { class: 'screen start' },
    title,
    slabWrap,
    button('Settings', o.onSettings, 'corner'))
  return { el, error: (message: string) => text(error, message), busy(on: boolean) { el.classList.toggle('busy', on); if (on) text(error, '') } }
}

export interface RoomOptions {
  code: string
  link: string
  mode: ModeId
  map: MapPick
  share: boolean
  onMode(mode: ModeId): void
  onMap(map: MapPick): void
  onPlay(): void
  onLeave(): void
}

export function roomPanel(o: RoomOptions) {
  const copy = button('Copy link', () => {
    const done = () => text(copy, 'Link copied')
    const byHand = () => { link.focus(); link.select() }
    navigator.clipboard ? navigator.clipboard.writeText(o.link).then(done, byHand) : byHand()
  }, 'second')
  const link = h('input', { class: 'text link', readonly: true, value: o.link, 'aria-label': 'Invite link', onfocus: () => link.select() })
  const qr = h('div', { class: 'qr', role: 'img', 'aria-label': 'QR code of the invite link' })
  qr.innerHTML = renderSVG(o.link, { border: 2, blackColor: '#17261f', whiteColor: '#f6eedd' })
  const modes = modePicker(o.mode, o.onMode)
  const maps = mapPicker(o.map, o.onMap)
  const who = h('ul', { class: 'who' })
  const count = h('h3', {}, 'Here now')
  const hostNote = h('p', { class: 'note' }, 'The host picks the mode and map.')
  let shown = ''
  const el = h('section', { class: 'screen sheet' },
    h('div', { class: 'slab room' },
      h('div', { class: 'col' },
        h('h2', {}, 'Room ', h('b', { class: 'roomcode' }, o.code)),
        link,
        h('div', { class: 'row' }, copy, o.share && button('Share', () => { navigator.share({ title: 'Island shooter', url: o.link }).catch(() => {}) })),
        h('div', { class: 'pick-stack' },
          maps.thumb,
          h('div', { class: 'pick-pair' },
            h('div', { class: 'pick-cell' }, h('label', { class: 'pick-lbl' }, 'Mode'), modes.el),
            h('div', { class: 'pick-cell' }, h('label', { class: 'pick-lbl' }, 'Map'), maps.el))),
        hostNote),
      h('div', { class: 'col side' }, qr, count, who),
      h('div', { class: 'row foot' }, button('Leave', o.onLeave, 'quiet'), button('Play', o.onPlay, 'primary'))))
  return {
    el,
    update(mode: ModeId, map: MapPick, players: Player[], selfId: number, host: boolean) {
      modes.show(mode)
      maps.show(map)
      modes.el.classList.toggle('locked', !host)
      maps.lock(!host)
      hostNote.hidden = host
      const people = players.filter((p) => !p.bot)
      const key = people.map((p) => `${p.id}:${p.name}`).join()
      if (key === shown) return
      shown = key
      text(count, `Here now: ${people.length} of ${MAX_PLAYERS}`)
      who.replaceChildren(...people.map((p) => h('li', {}, p.id === selfId ? `${p.name} (you)` : p.name)))
    },
  }
}

export interface PauseOptions {
  solo: boolean
  cls: ClassId
  onResume(): void
  onClass(): void
  onInvite(): void
  onSettings(): void
  onLeave(): void
}

export function pausePanel(o: PauseOptions) {
  return h('section', { class: 'screen sheet' },
    h('div', { class: 'slab narrow' },
      h('h2', {}, o.solo ? 'Paused' : 'Menu'),
      button('Resume', o.onResume, 'primary'),
      button(`Switch kit (${CLASSES[o.cls].name})`, o.onClass, 'second'),
      !o.solo && button('Invite friends', o.onInvite),
      button('Settings', o.onSettings),
      button('Leave match', o.onLeave, 'quiet')))
}

export function settingsPanel(s: Settings, change: (s: Settings) => void, done: () => void) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => { s = { ...s, [k]: v }; change(s) }
  const slider = (label: string, key: 'sensitivity' | 'volume', min: number, max: number, show: (v: number) => string) => {
    const out = h('output', {}, show(s[key]))
    const input = h('input', { type: 'range', min, max, step: 0.05, value: s[key], 'aria-label': label, oninput: () => { set(key, +input.value); text(out, show(+input.value)) } })
    return h('label', { class: 'field' }, h('span', {}, label), input, out)
  }
  return h('section', { class: 'screen sheet' },
    h('div', { class: 'slab settings' },
      h('h2', {}, 'Settings'),
      slider('Sensitivity', 'sensitivity', 0.2, 3, (v) => v.toFixed(2)),
      slider('Volume', 'volume', 0, 1, (v) => `${Math.round(v * 100)}%`),
      choice('Quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], s.quality, (v) => set('quality', v)),
      choice('Camera', [['third', 'Third person'], ['first', 'First person'], ['top', 'Top down']], s.camera, (v) => set('camera', v)),
      choice('Touch layout', [['right', 'Right-handed'], ['left', 'Left-handed']], s.leftHanded ? 'left' : 'right', (v) => set('leftHanded', v === 'left')),
      button('Done', done, 'primary')))
}
