// Start screen, room panel, pause and settings.
import { renderSVG } from 'uqr'
import { MODES, MAX_PLAYERS } from '../../shared/constants.ts'
import { NAME_MAX } from '../../shared/protocol.ts'
import type { ModeId, Player } from '../../shared/types.ts'
import type { Settings } from './deps.ts'
import { h, text } from './dom.ts'
import { cleanName, parseCode, stepMode } from './logic.ts'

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

export interface StartOptions {
  name: string
  mode: ModeId
  /** Set when the page was opened from an invite link. */
  invite: string | null
  error: string
  /** Set after a dropped connection. */
  rejoin: string | null
  onSolo(name: string, mode: ModeId): void
  onCreate(name: string, mode: ModeId): void
  onJoin(name: string, code: string): void
  onSettings(): void
}

export function startScreen(o: StartOptions) {
  let mode = o.mode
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
  const actions = o.invite
    ? [
        h('p', { class: 'invite' }, 'You are invited to room ', h('b', {}, o.invite)),
        button('Join game', named((n) => o.onJoin(n, o.invite!)), 'primary'),
        button('Play solo instead', named((n) => o.onSolo(n, mode))),
      ]
    : [
        modePicker(mode, (m) => { mode = m }).el,
        button('Play solo', named((n) => o.onSolo(n, mode)), 'primary'),
        button('Create room', named((n) => o.onCreate(n, mode)), 'second'),
        h('form', { class: 'join', onsubmit: (e: Event) => { e.preventDefault(); join() } }, code, h('button', { class: 'btn' }, 'Join')),
      ]
  if (o.invite) name.addEventListener('keydown', (e) => { if (e.key === 'Enter') named((n) => o.onJoin(n, o.invite!))() })
  const el = h('section', { class: 'screen start' },
    h('h1', {}, 'Island', h('br'), 'shooter'),
    h('div', { class: 'slab' },
      name, ...actions, error,
      o.rejoin && button(`Rejoin room ${o.rejoin}`, named((n) => o.onJoin(n, o.rejoin!)))),
    button('Settings', o.onSettings, 'corner'))
  return { el, error: (message: string) => text(error, message), busy(on: boolean) { el.classList.toggle('busy', on); if (on) text(error, '') } }
}

export interface RoomOptions {
  code: string
  link: string
  mode: ModeId
  share: boolean
  onMode(mode: ModeId): void
  onPlay(): void
  onLeave(): void
}

export function roomPanel(o: RoomOptions) {
  const copy = button('Copy link', () => {
    const done = () => text(copy, 'Link copied')
    // Without clipboard access, leave the link selected for copying by hand.
    const byHand = () => { link.focus(); link.select() }
    navigator.clipboard ? navigator.clipboard.writeText(o.link).then(done, byHand) : byHand()
  }, 'second')
  const link = h('input', { class: 'text link', readonly: true, value: o.link, 'aria-label': 'Invite link', onfocus: () => link.select() })
  const qr = h('div', { class: 'qr', role: 'img', 'aria-label': 'QR code of the invite link' })
  qr.innerHTML = renderSVG(o.link, { border: 2, blackColor: '#17261f', whiteColor: '#f6eedd' })
  const picker = modePicker(o.mode, o.onMode)
  const who = h('ul', { class: 'who' })
  const count = h('h3', {}, 'Here now')
  const hostNote = h('p', { class: 'note' }, 'The host picks the mode.')
  let shown = ''
  const el = h('section', { class: 'screen sheet' },
    h('div', { class: 'slab room' },
      h('div', { class: 'col' },
        h('h2', {}, 'Room ', h('b', { class: 'roomcode' }, o.code)),
        link,
        h('div', { class: 'row' }, copy, o.share && button('Share', () => { navigator.share({ title: 'Island shooter', url: o.link }).catch(() => {}) })),
        picker.el, hostNote),
      h('div', { class: 'col side' }, qr, count, who),
      h('div', { class: 'row foot' }, button('Leave', o.onLeave, 'quiet'), button('Play', o.onPlay, 'primary'))))
  return {
    el,
    update(mode: ModeId, players: Player[], selfId: number, host: boolean) {
      picker.show(mode)
      picker.el.classList.toggle('locked', !host)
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
  onResume(): void
  onInvite(): void
  onSettings(): void
  onLeave(): void
}

export function pausePanel(o: PauseOptions) {
  return h('section', { class: 'screen sheet' },
    h('div', { class: 'slab narrow' },
      h('h2', {}, o.solo ? 'Paused' : 'Menu'),
      button('Resume', o.onResume, 'primary'),
      !o.solo && button('Invite friends', o.onInvite, 'second'),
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
