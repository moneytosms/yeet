// Start screen, room lobby, class picker, loading screen, pause menu and tabbed settings.
import './menu.css'
import { renderSVG } from 'uqr'
import { BUILD_MODES, CLASSES, GAME_NAME, MAX_PLAYERS, MODES } from '../../shared/constants.ts'
import { MAPS, READY, type MapPick } from '../../shared/maps.ts'
import { NAME_MAX } from '../../shared/protocol.ts'
import type { BotSkill, ClassId, MapId, ModeId, Player, Rules } from '../../shared/types.ts'
import { ACTIONS, RESERVED, bindings, boundKey, keyLabel, type ActionId, type ControlSettings, type Keys } from '../input/keys.ts'
import { touchLayout, type TouchButton } from '../input/logic.ts'
import type { Settings } from './deps.ts'
import { h, text } from './dom.ts'
import {
  CLASS_IDS,
  DEFAULT_RULES,
  MAP_PICKS,
  MAP_THUMBS,
  MODE_IDS,
  MODE_LINES,
  WEAPON_NAMES,
  abilityWaitText,
  classMarks,
  classStatWord,
  cleanName,
  mapPickLabel,
  parseCode,
  randomName,
  stepMapPick,
  stepMode,
} from './logic.ts'

const BASE = () => import.meta.env.BASE_URL ?? '/'
const mapSrc = (id: MapId) => `${BASE()}${MAP_THUMBS[id] ?? `maps/${id}.webp`}`
const portraitSrc = (cls: ClassId) => `${BASE()}portraits/${cls}.webp`

export const button = (label: string, onclick: () => void, cls = '') =>
  h('button', { type: 'button', class: `btn ${cls}`, onclick }, label)

function icon(svgBody: string, cls = 'm-ico', viewBox = '0 0 24 24'): HTMLElement {
  const el = h('span', { class: cls, 'aria-hidden': 'true' })
  el.innerHTML = `<svg viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${svgBody}</svg>`
  return el
}

const ICONS = {
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none"/>',
  shuffle: '<path d="M16 4h4v4M4 20L20 4M20 16v4h-4M4 4l6 6M14 14l6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M5 12l5 5 9-9"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M7 4l13 8-13 8V4z" fill="currentColor" stroke="none"/>',
  friends: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.2"/><path d="M15.5 19c.2-2.2 1.8-3.8 4-3.8 1.2 0 2.2.4 2.5 1"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="1"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/>',
  qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 19h2"/>',
}

/** Bold drawn geometric icons for all nine modes. */
const MODE_ICONS: Record<ModeId, string> = {
  ffa: '<circle cx="12" cy="12" r="5" fill="currentColor" opacity=".2"/><circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  tdm: '<path d="M4 5h6v7c0 4-3 6-3 6s-3-2-3-6V5z" fill="currentColor" opacity=".25"/><path d="M14 5h6v7c0 4-3 6-3 6s-3-2-3-6V5z"/><path d="M4 5h6v7c0 4-3 6-3 6s-3-2-3-6V5z"/>',
  koth: '<path d="M3 19l5-10 4 5 4-5 5 10H3z" fill="currentColor" opacity=".22"/><path d="M3 19l5-10 4 5 4-5 5 10H3z"/><path d="M8 6l2-3 2 2 2-2 2 3"/>',
  ctf: '<path d="M6 21V4"/><path d="M6 4h12l-3 4.5L18 13H6V4z" fill="currentColor" opacity=".25"/><path d="M6 4h12l-3 4.5L18 13H6"/>',
  zone: '<circle cx="12" cy="12" r="9" stroke-dasharray="4 3"/><circle cx="12" cy="12" r="4" fill="currentColor" opacity=".25"/><circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  gungame: '<rect x="3" y="15" width="4" height="5" fill="currentColor" opacity=".3"/><rect x="10" y="10" width="4" height="10" fill="currentColor" opacity=".3"/><rect x="17" y="4" width="4" height="16" fill="currentColor"/><path d="M3 20h18"/>',
  infection: '<path d="M5 4l5 16M12 3l1 18M19 4l-4 16" stroke-width="2.6"/><circle cx="12" cy="12" r="8" stroke-dasharray="2 4"/>',
  duckball: '<path d="M5 14c0 3 2.5 5 7 5s7-2 7-5v-2H5v2z" fill="currentColor" opacity=".28"/><path d="M5 14c0 3 2.5 5 7 5s7-2 7-5v-2H5v2z"/><circle cx="14" cy="8" r="3.5"/><path d="M17.5 8.5L21 9.5l-3.5 1.5"/>',
  missions: '<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M8 10l2 2 4-4M8 15h8"/>',
}

/** Add horizontal touch/pointer swipe stepping to a strip element. */
function attachSwipe(el: HTMLElement, onStep: (by: -1 | 1) => void) {
  let sx = 0
  let sy = 0
  let active = false
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return
    sx = e.clientX
    sy = e.clientY
    active = true
  }, { passive: true })
  el.addEventListener('pointerup', (e) => {
    if (!active || e.pointerType !== 'touch') return
    active = false
    const dx = e.clientX - sx
    const dy = e.clientY - sy
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) onStep(dx < 0 ? 1 : -1)
  }, { passive: true })
  el.addEventListener('pointercancel', () => { active = false }, { passive: true })
}

/** Map picture card strip: four real 16:9 photos plus Shuffle collage. Zero description text. */
function mapCardStrip(initial: MapPick, onPick: (m: MapPick) => void, compact = false) {
  let pick = initial
  let locked = false
  const buttons = new Map<MapPick, HTMLButtonElement>()

  const pickOne = (next: MapPick, focus = false) => {
    if (locked) return
    pick = next
    sync()
    if (focus) buttons.get(next)?.focus()
    onPick(next)
  }

  const cards = MAP_PICKS.map((id) => {
    const media = id === 'shuffle'
      ? h('div', { class: 'm-map-mosaic', 'aria-hidden': 'true' },
          ...READY.map((rid) => h('img', { src: mapSrc(rid), alt: '', loading: 'lazy', decoding: 'async' })))
      : h('img', { class: 'm-map-img', src: mapSrc(id), alt: '', loading: 'lazy', decoding: 'async' })

    const btn = h('button', {
      type: 'button',
      class: 'm-map-card',
      'data-map': id,
      'aria-pressed': String(id === pick),
      onclick: () => pickOne(id),
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); pickOne(stepMapPick(id, 1), true) }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); pickOne(stepMapPick(id, -1), true) }
        else if (e.key === 'Home') { e.preventDefault(); pickOne(MAP_PICKS[0], true) }
        else if (e.key === 'End') { e.preventDefault(); pickOne(MAP_PICKS[MAP_PICKS.length - 1], true) }
      },
    },
    media,
    id === 'shuffle' ? h('span', { class: 'm-shuffle-glyph', 'aria-hidden': 'true' }, icon(ICONS.shuffle, 'm-ico')) : null,
    h('span', { class: 'm-map-label' }, mapPickLabel(id)),
    h('span', { class: 'm-stamp', 'aria-hidden': 'true' }, icon(ICONS.check, 'm-ico')))
    buttons.set(id, btn)
    return btn
  })

  const el = h('div', {
    class: `m-map-strip${compact ? ' is-compact' : ''}`,
    role: 'group',
    'aria-label': 'Choose a map',
  }, ...cards)

  attachSwipe(el, (by) => pickOne(stepMapPick(pick, by)))

  const sync = () => {
    for (const [id, btn] of buttons) {
      const on = id === pick
      btn.classList.toggle('active', on)
      btn.setAttribute('aria-pressed', String(on))
      btn.disabled = locked
      btn.setAttribute('aria-disabled', String(locked))
    }
    el.classList.toggle('is-locked', locked)
  }
  sync()

  return {
    el,
    show(m: MapPick) { if (pick === m) return; pick = m; sync() },
    lock(next: boolean) { if (locked === next) return; locked = next; sync() },
  }
}

/** Mode card strip: drawn SVG icon, name, and <=6-word line. Ready to hold all nine modes. */
function modeCardStrip(initial: ModeId, onPick: (m: ModeId) => void, compact = false) {
  let mode = initial
  let locked = false
  const buttons = new Map<ModeId, HTMLButtonElement>()

  const pickOne = (next: ModeId, focus = false) => {
    if (locked) return
    mode = next
    sync()
    if (focus) buttons.get(next)?.focus()
    onPick(next)
  }

  const cards = MODE_IDS.map((id) => {
    const def = MODES[id]
    const btn = h('button', {
      type: 'button',
      class: 'm-mode-card',
      'data-mode': id,
      'aria-pressed': String(id === mode),
      onclick: () => pickOne(id),
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); pickOne(stepMode(id, 1), true) }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); pickOne(stepMode(id, -1), true) }
        else if (e.key === 'Home') { e.preventDefault(); pickOne(MODE_IDS[0], true) }
        else if (e.key === 'End') { e.preventDefault(); pickOne(MODE_IDS[MODE_IDS.length - 1], true) }
      },
    },
    h('span', { class: 'm-mode-ico' }, icon(MODE_ICONS[id], 'm-ico')),
    h('span', { class: 'm-mode-text' },
      h('strong', {}, def.name),
      h('small', {}, MODE_LINES[id])))
    buttons.set(id, btn)
    return btn
  })

  const el = h('div', {
    class: `m-mode-strip${compact ? ' is-compact' : ''}`,
    role: 'group',
    'aria-label': 'Choose a mode',
    'data-count': String(MODE_IDS.length),
  }, ...cards)

  attachSwipe(el, (by) => pickOne(stepMode(mode, by)))

  const sync = () => {
    for (const [id, btn] of buttons) {
      const on = id === mode
      btn.classList.toggle('active', on)
      btn.setAttribute('aria-pressed', String(on))
      btn.disabled = locked
      btn.setAttribute('aria-disabled', String(locked))
    }
    el.classList.toggle('is-locked', locked)
  }
  sync()

  return {
    el,
    show(m: ModeId) { if (mode === m) return; mode = m; sync() },
    lock(next: boolean) { if (locked === next) return; locked = next; sync() },
  }
}

/** Shared rule switches: Bot level (easy/normal/hard) and Building allowed (off/on). */
function rulesBar(initial: Rules, mode: ModeId, onChange: (r: Rules) => void, compact = false) {
  let rules: Rules = { ...initial }
  let locked = false
  const skillOpts: [BotSkill, string][] = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]
  const skillBtns = skillOpts.map(([val, label]) =>
    h('button', {
      type: 'button',
      'data-skill': val,
      onclick: () => { if (!locked) { rules = { ...rules, skill: val }; sync(); onChange(rules) } },
    }, label))

  const buildBtn = h('button', {
    type: 'button',
    class: 'm-switch',
    onclick: () => { if (!locked) { rules = { ...rules, build: !rules.build }; sync(); onChange(rules) } },
  }, h('span', { class: 'm-switch-track' }, h('b')), h('em', {}, 'Off'))
  const buildText = buildBtn.querySelector('em')!

  const el = h('div', { class: `m-rules${compact ? ' is-compact' : ''}` },
    h('div', { class: 'm-rule-group' },
      h('span', { class: 'm-rule-lbl' }, 'Bots'),
      h('div', { class: 'm-mini-seg', role: 'group', 'aria-label': 'Bot level' }, ...skillBtns)),
    h('div', { class: 'm-rule-group' },
      h('span', { class: 'm-rule-lbl' }, 'Building'),
      buildBtn))
  const buildGroup = buildBtn.parentElement!

  const sync = () => {
    skillBtns.forEach((b, i) => {
      const on = skillOpts[i][0] === rules.skill
      b.setAttribute('aria-pressed', String(on))
      b.disabled = locked
    })
    buildGroup.hidden = !BUILD_MODES.includes(mode)
    buildBtn.setAttribute('aria-pressed', String(rules.build))
    buildBtn.classList.toggle('on', rules.build)
    buildBtn.disabled = locked
    text(buildText, rules.build ? 'On' : 'Off')
    el.classList.toggle('is-locked', locked)
  }
  sync()

  return {
    el,
    show(next: Rules) {
      if (rules.build === next.build && rules.skill === next.skill && rules.players === next.players && rules.length === next.length) return
      rules = { ...next }
      sync()
    },
    showMode(m: ModeId) { if (mode === m) return; mode = m; sync() },
    lock(next: boolean) { if (locked === next) return; locked = next; sync() },
    get value() { return rules },
  }
}

/** Short painted fill bar for class health/speed. */
function statBar(label: string, ratio: number, word: string) {
  const pct = Math.max(12, Math.min(100, Math.round(ratio * 100)))
  const fill = h('i')
  fill.style.width = `${pct}%`
  return h('div', { class: 'm-bar-row', 'aria-label': `${label}: ${word}` },
    h('span', { class: 'm-bar-lbl' }, label),
    h('div', { class: 'm-bar-track' }, fill),
    h('em', { class: 'm-bar-word' }, word))
}

/** Split GAME_NAME cleanly into two display lines when it has multiple words. */
function titleLockup() {
  const words = GAME_NAME.trim().split(/\s+/).filter(Boolean)
  const mid = Math.ceil(words.length / 2)
  const top = words.length > 1 ? words.slice(0, mid).join(' ') : words[0] ?? 'Game'
  const bot = words.length > 1 ? words.slice(mid).join(' ') : ''
  return h('div', { class: 'm-title-lockup' },
    h('h1', { class: 'm-title' },
      h('span', { class: 'm-t-top' }, top),
      bot ? h('span', { class: 'm-t-bot' }, bot) : null))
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

/** Tiny waddling duck perched on the dock edge — click to bonk it. */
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
      text(pop, DUCK_QUIPS[(hits - 1) % DUCK_QUIPS.length])
      text(count, `×${hits}`)
      count.hidden = false
      pop.classList.remove('show')
      void pop.offsetWidth
      pop.classList.add('show')
      if (reduced) return
      respawning = true
      track.classList.add('hit')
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
  const track = h('div', { class: 'duck-track m-duck-track' }, walker, count)
  return track
}

// ---------------------------------------------------------------------------
// Class picker
// ---------------------------------------------------------------------------

export interface ClassOptions {
  current: ClassId
  /** True before first spawn; false when changing mid-match. */
  firstSpawn?: boolean
  onPick(cls: ClassId): void
  onBack?(): void
}

export function classPanel(o: ClassOptions) {
  const cards = CLASS_IDS.map((id, idx) => {
    const def = CLASSES[id]
    const active = id === o.current
    const portrait = h('img', {
      class: 'm-cc-portrait',
      src: portraitSrc(id),
      alt: '',
      width: 146,
      height: 168,
      decoding: 'async',
    }) as HTMLImageElement
    portrait.addEventListener('error', () => { portrait.hidden = true })

    // Normalized short fill bars (health 85..135, speed 0.85..1.16)
    const hpRatio = (def.hp - 70) / (135 - 70)
    const speedRatio = (def.speed - 0.78) / (1.16 - 0.78)
    const marks = classMarks(id)
    void marks

    return h('button', {
      type: 'button',
      class: `m-class-card${active ? ' active' : ''}`,
      'aria-pressed': String(active),
      'data-cls': id,
      onclick: () => o.onPick(id),
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); cards[(idx + 1) % cards.length].focus() }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); cards[(idx + cards.length - 1) % cards.length].focus() }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cards[(idx + 3) % cards.length].focus() }
      },
    },
    portrait,
    h('span', { class: 'm-cc-num', 'aria-hidden': 'true' }, String(idx + 1)),
    h('div', { class: 'm-cc-body' },
      h('strong', { class: 'm-cc-name' }, def.name),
      h('p', { class: 'm-cc-guns' }, `${WEAPON_NAMES[def.guns[0]]}  +  ${WEAPON_NAMES[def.guns[1]]}`),
      h('p', { class: 'm-cc-ability' },
        h('span', {}, def.ability),
        h('em', {}, abilityWaitText(id))),
      h('p', { class: 'm-cc-line' }, def.line),
      h('div', { class: 'm-cc-bars' },
        statBar('Health', hpRatio, classStatWord('health', id)),
        statBar('Speed', speedRatio, classStatWord('speed', id)))))
  })

  const section = h('section', { class: 'screen sheet m-class-sheet' },
    h('div', { class: 'slab m-class-slab' },
      h('div', { class: 'm-sheet-head' },
        h('div', {},
          h('h2', {}, o.firstSpawn ? 'Pick your class' : 'Switch class'),
          h('p', { class: 'm-sub' }, o.firstSpawn ? 'One tap drops you in.' : 'Applies at your next spawn.')),
        o.onBack ? button('Back', o.onBack, 'quiet') : null),
      h('div', { class: 'm-class-grid' }, ...cards)))

  // Allow 1-6 hotkeys right on the class screen.
  section.addEventListener('keydown', (e) => {
    if (/^[1-6]$/.test(e.key)) { e.preventDefault(); o.onPick(CLASS_IDS[Number(e.key) - 1]) }
  })
  return section
}

// ---------------------------------------------------------------------------
// Map loading screen
// ---------------------------------------------------------------------------

export function loadingScreen(mapId: MapId) {
  const info = MAPS[mapId]
  const img = h('img', { class: 'm-load-img', src: mapSrc(mapId), alt: '', decoding: 'async' }) as HTMLImageElement
  img.addEventListener('error', () => { img.hidden = true })
  const title = h('h2', {}, info.name)
  const line = h('p', {}, info.line)
  const fill = h('b')
  const el = h('section', { class: 'screen m-map-load', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'slab m-load-card' },
      h('div', { class: 'm-load-media' }, img, h('span', { class: 'm-load-kicker' }, 'Dropping into')),
      h('div', { class: 'm-load-body' },
        title,
        line,
        h('div', { class: 'm-load-bar' }, fill))))
  return {
    el,
    set(nextMap: MapId, done: number) {
      const m = MAPS[nextMap]
      img.hidden = false
      img.src = mapSrc(nextMap)
      text(title, m.name)
      text(line, m.line)
      fill.style.width = `${Math.round(Math.max(0.05, Math.min(1, done)) * 100)}%`
    },
  }
}

// ---------------------------------------------------------------------------
// Play / start screen
// ---------------------------------------------------------------------------

export interface StartOptions {
  name: string
  mode: ModeId
  map: MapPick
  rules?: Rules
  touch?: boolean
  /** Set when the page was opened from an invite link. */
  invite: string | null
  error: string
  /** Set after a dropped connection. */
  rejoin: string | null
  onMapChange?(map: MapPick): void
  onModeChange?(mode: ModeId): void
  onRulesChange?(rules: Rules): void
  onSolo(name: string, mode: ModeId, map: MapPick, rules: Rules): void
  onCreate(name: string, mode: ModeId, map: MapPick, rules: Rules): void
  onJoin(name: string, code: string): void
  onSettings(): void
  /** Offer the short playable intro once on first visit (never during invite links). */
  intro?: boolean
  onIntro?(): void
  onIntroDismiss?(): void
}

export function startScreen(o: StartOptions) {
  let mode = o.mode
  let map = o.map
  let rules: Rules = { ...(o.rules ?? DEFAULT_RULES) }
  let friendsOpen = false
  let optionsOpen = false

  const error = h('p', { class: 'm-error', role: 'alert' }, o.error)
  const previewBg = h('img', {
    class: 'm-preview-bg',
    src: mapSrc(map === 'shuffle' ? 'island' : map),
    alt: '',
    decoding: 'async',
  }) as HTMLImageElement
  previewBg.addEventListener('error', () => { previewBg.hidden = true })

  const startName = o.name.trim() ? o.name : randomName()
  const nameInput = h('input', {
    class: 'm-name-input',
    value: startName,
    maxlength: NAME_MAX,
    placeholder: 'Your name',
    'aria-label': 'Your name',
    autocomplete: 'nickname',
    spellcheck: 'false',
  }) as HTMLInputElement

  const rerollBtn = h('button', {
    type: 'button',
    class: 'm-icon-btn',
    'aria-label': 'Random name',
    title: 'Random name',
    onclick: () => {
      nameInput.value = randomName()
      nameInput.select()
    },
  }, icon(ICONS.dice, 'm-ico'))

  const named = (go: (name: string) => void) => () => {
    let n = cleanName(nameInput.value)
    if (!n) {
      n = randomName()
      nameInput.value = n
    }
    go(n)
  }

  const mapStrip = mapCardStrip(map, (m) => {
    map = m
    if (m !== 'shuffle') {
      previewBg.hidden = false
      previewBg.src = mapSrc(m)
    }
    o.onMapChange?.(m)
  })

  const modeStrip = modeCardStrip(mode, (m) => {
    mode = m
    rulesControl.showMode(m)
    o.onModeChange?.(m)
  })

  // Solo rules popover (Options button on top bar)
  const rulesControl = rulesBar(rules, mode, (r) => {
    rules = r
    o.onRulesChange?.(r)
  })
  const optionsPop = h('div', { class: 'slab m-options-pop', role: 'dialog', 'aria-label': 'Solo options' },
    h('div', { class: 'm-pop-head' },
      h('strong', {}, 'Match options'),
      h('button', { type: 'button', class: 'm-icon-btn', 'aria-label': 'Close options', onclick: () => setOptions(false) }, icon(ICONS.close, 'm-ico'))),
    rulesControl.el)
  optionsPop.hidden = true

  const optionsBtn = h('button', {
    type: 'button',
    class: 'btn m-top-btn',
    'aria-label': 'Options',
    title: 'Options',
    'aria-expanded': 'false',
    onclick: () => setOptions(!optionsOpen),
  }, icon(ICONS.sliders, 'm-ico'), h('span', {}, 'Options'))

  const setOptions = (open: boolean) => {
    optionsOpen = open
    optionsPop.hidden = !open
    optionsBtn.setAttribute('aria-expanded', String(open))
    if (open) setFriends(false)
  }

  // Friends sheet (Play with friends -> Create room or join with code)
  const codeInput = h('input', {
    class: 'text m-code-input',
    placeholder: '5-letter code',
    'aria-label': 'Room code',
    maxlength: 200,
    autocapitalize: 'characters',
    autocomplete: 'off',
    spellcheck: 'false',
  }) as HTMLInputElement
  const friendsError = h('p', { class: 'm-error', role: 'alert' })

  const joinAction = named((n) => {
    const c = parseCode(codeInput.value)
    if (c) {
      text(friendsError, '')
      return o.onJoin(n, c)
    }
    text(friendsError, 'Enter a 5-letter room code.')
    codeInput.focus()
  })

  const friendsModal = h('div', { class: 'm-modal-wrap' },
    h('div', { class: 'slab m-friends-card', role: 'dialog', 'aria-label': 'Play with friends' },
      h('div', { class: 'm-pop-head' },
        h('h2', {}, 'Play with friends'),
        h('button', { type: 'button', class: 'm-icon-btn', 'aria-label': 'Close', onclick: () => setFriends(false) }, icon(ICONS.close, 'm-ico'))),
      h('p', { class: 'm-sub' }, `Creates a private room on ${mapPickLabel(map)} · ${MODES[mode].name}.`),
      button('Create room', named((n) => o.onCreate(n, mode, map, rules)), 'primary m-full'),
      h('div', { class: 'm-divider' }, h('span', {}, 'or join with a code')),
      h('form', { class: 'm-join-form', onsubmit: (e: Event) => { e.preventDefault(); joinAction() } },
        codeInput,
        h('button', { type: 'submit', class: 'btn second' }, 'Join')),
      friendsError))
  const friendsSub = friendsModal.querySelector('.m-sub')!
  friendsModal.hidden = true

  const setFriends = (open: boolean) => {
    friendsOpen = open
    if (open) {
      text(friendsSub, `Creates a room on ${mapPickLabel(map)} · ${MODES[mode].name}.`)
      text(friendsError, '')
      setOptions(false)
    }
    friendsModal.hidden = !open
    if (open) codeInput.focus()
  }

  // Close friends sheet when clicking backdrop
  friendsModal.addEventListener('click', (e) => {
    if (e.target === friendsModal) setFriends(false)
  })

  const topBar = h('header', { class: 'm-top-bar' },
    titleLockup(),
    h('div', { class: 'm-top-right' },
      h('div', { class: 'm-name-chip' }, nameInput, rerollBtn),
      !o.invite ? optionsBtn : null,
      h('button', { type: 'button', class: 'btn m-top-btn', 'aria-label': 'Settings', title: 'Settings', onclick: o.onSettings }, icon(ICONS.gear, 'm-ico'), h('span', {}, 'Settings'))))

  let introOffer: HTMLElement | null = null
  if (o.intro && !o.invite) {
    introOffer = h('div', { class: 'm-intro-offer', role: 'region', 'aria-label': 'Playable intro' },
      h('div', { class: 'm-intro-copy' },
        h('strong', {}, 'New here?'),
        h('span', {}, 'About 75 seconds. Nobody shoots.')),
      h('div', { class: 'm-intro-btns' },
        h('button', { type: 'button', class: 'btn primary m-intro-go', onclick: () => { if (introOffer) introOffer.hidden = true; o.onIntro?.() } }, 'Show me the ropes'),
        h('button', { type: 'button', class: 'btn quiet m-intro-skip', onclick: () => { if (introOffer) introOffer.hidden = true; o.onIntroDismiss?.() } }, 'Straight to play')))
  }

  const playNowBtn = h('button', {
    type: 'button',
    class: 'btn primary m-cta-play',
    onclick: named((n) => { if (introOffer && !introOffer.hidden) { introOffer.hidden = true; o.onIntroDismiss?.() } o.onSolo(n, mode, map, rules) }),
  }, icon(ICONS.play, 'm-ico'), h('span', {}, 'Play now'))

  const friendsBtn = h('button', {
    type: 'button',
    class: 'btn second m-cta-friends',
    onclick: () => { if (introOffer && !introOffer.hidden) { introOffer.hidden = true; o.onIntroDismiss?.() } setFriends(true) },
  }, icon(ICONS.friends, 'm-ico'), h('span', {}, 'Play with friends'))

  const body = o.invite
    ? h('div', { class: 'm-invite-dock' },
        h('div', { class: 'slab m-invite-card' },
          h('span', { class: 'm-invite-kicker' }, 'Room invite'),
          h('div', { class: 'm-invite-code' }, o.invite),
          h('div', { class: 'm-invite-actions' },
            button('Join game', named((n) => o.onJoin(n, o.invite!)), 'primary'),
            button('Play solo', named((n) => o.onSolo(n, mode, map, rules)), 'quiet')),
          error))
    : h('div', { class: 'm-dock-wrap' },
        menuDuck(),
        h('div', { class: 'slab m-dock' },
          h('div', { class: 'm-dock-maps' }, mapStrip.el),
          h('div', { class: 'm-dock-bottom' },
            modeStrip.el,
            h('div', { class: 'm-cta-group' }, playNowBtn, friendsBtn)),
          error))

  const rejoinBar = o.rejoin
    ? button(`Rejoin room ${o.rejoin}`, named((n) => o.onJoin(n, o.rejoin!)), 'second m-rejoin')
    : null

  const el = h('section', { class: 'screen m-start' },
    previewBg,
    topBar,
    rejoinBar,
    introOffer,
    optionsPop,
    body,
    friendsModal)

  // Enter starts solo when nothing else owns the keyboard; Escape closes popovers.
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (friendsOpen) { e.stopPropagation(); setFriends(false) }
      else if (optionsOpen) { e.stopPropagation(); setOptions(false) }
    } else if (e.key === 'Enter') {
      const target = e.target as HTMLElement
      if (friendsOpen || target.tagName === 'BUTTON' || target === codeInput) return
      if (o.invite) named((n) => o.onJoin(n, o.invite!))()
      else named((n) => o.onSolo(n, mode, map, rules))()
    }
  })

  return {
    el,
    openFriends: () => setFriends(true),
    error: (message: string) => {
      text(error, message)
      if (friendsOpen) text(friendsError, message)
    },
    busy(on: boolean) {
      el.classList.toggle('busy', on)
      if (on) { text(error, ''); text(friendsError, '') }
    },
  }
}

// ---------------------------------------------------------------------------
// Room screen
// ---------------------------------------------------------------------------

export interface RoomOptions {
  code: string
  link: string
  mode: ModeId
  map: MapPick
  rules?: Rules
  share: boolean
  onMode(mode: ModeId): void
  onMap(map: MapPick): void
  onRules?(rules: Rules): void
  onPlay(): void
  onLeave(): void
}

export function roomPanel(o: RoomOptions) {
  let qrOpen = false
  const copy = h('button', {
    type: 'button',
    class: 'btn second m-room-btn',
    onclick: () => {
      const done = () => text(copyLabel, 'Copied!')
      const byHand = () => {
        const tmp = h('input', { value: o.link, style: 'position:fixed;opacity:0' }) as HTMLInputElement
        document.body.appendChild(tmp)
        tmp.select()
        try { document.execCommand('copy'); done() } catch { /* noop */ }
        tmp.remove()
      }
      navigator.clipboard ? navigator.clipboard.writeText(o.link).then(done, byHand) : byHand()
    },
  }, icon(ICONS.copy, 'm-ico'), h('span', {}, 'Copy invite'))
  const copyLabel = copy.querySelector('span')!

  const qrSvg = h('div', { class: 'm-qr-box', role: 'img', 'aria-label': 'QR code of the invite link' })
  qrSvg.innerHTML = renderSVG(o.link, { border: 2, blackColor: '#17261f', whiteColor: '#f6eedd' })
  const qrPop = h('div', { class: 'slab m-qr-pop' }, qrSvg, h('p', { class: 'm-sub' }, o.code))
  qrPop.hidden = true
  const qrBtn = h('button', {
    type: 'button',
    class: 'btn m-room-btn m-qr-toggle',
    'aria-expanded': 'false',
    onclick: () => {
      qrOpen = !qrOpen
      qrPop.hidden = !qrOpen
      qrBtn.setAttribute('aria-expanded', String(qrOpen))
    },
  }, icon(ICONS.qr, 'm-ico'), h('span', {}, 'QR'))

  const maps = mapCardStrip(o.map, o.onMap, true)
  const rulesControl = rulesBar(o.rules ?? DEFAULT_RULES, o.mode, (r) => o.onRules?.(r), true)
  const modes = modeCardStrip(o.mode, (m) => { rulesControl.showMode(m); o.onMode(m) }, true)

  const whoGrid = h('ul', { class: 'm-who-grid', 'aria-label': 'Players in room' })
  const countEl = h('span', { class: 'm-room-count' }, `0 / ${MAX_PLAYERS}`)
  const hostBadge = h('span', { class: 'm-host-badge' }, icon(ICONS.lock, 'm-ico'), h('span', {}, 'Host picks'))

  let shownKey = ''
  const el = h('section', { class: 'screen sheet m-room-sheet' },
    h('div', { class: 'slab m-room' },
      h('div', { class: 'm-room-head' },
        h('div', { class: 'm-room-id' },
          h('span', { class: 'm-room-kicker' }, 'Room'),
          h('b', { class: 'm-room-code' }, o.code)),
        h('div', { class: 'm-room-invite' },
          copy,
          o.share ? h('button', {
            type: 'button',
            class: 'btn m-room-btn',
            onclick: () => { navigator.share({ title: GAME_NAME, url: o.link }).catch(() => {}) },
          }, icon(ICONS.share, 'm-ico'), h('span', {}, 'Share')) : null,
          qrBtn),
        rulesControl.el,
        hostBadge),
      h('div', { class: 'm-room-body' },
        h('div', { class: 'm-room-picks' },
          maps.el,
          modes.el),
        h('aside', { class: 'm-room-players' },
          h('div', { class: 'm-players-head' }, h('h3', {}, 'Players'), countEl),
          whoGrid)),
      h('div', { class: 'm-room-foot' },
        button('Leave', o.onLeave, 'quiet'),
        button('Play', o.onPlay, 'primary m-room-play')),
      qrPop))

  return {
    el,
    update(mode: ModeId, map: MapPick, players: Player[], selfId: number, host: boolean, rules?: Rules) {
      maps.show(map)
      modes.show(mode)
      rulesControl.showMode(mode)
      maps.lock(!host)
      modes.lock(!host)
      rulesControl.lock(!host)
      if (rules) rulesControl.show(rules)
      hostBadge.hidden = host

      const people = players.filter((p) => !p.bot)
      const key = people.map((p) => `${p.id}:${p.name}:${p.cls}`).join('|')
      if (key === shownKey) return
      shownKey = key
      text(countEl, `${people.length} / ${MAX_PLAYERS}`)

      const slots: HTMLElement[] = people.map((p) => {
        const img = h('img', { src: portraitSrc(p.cls), alt: '', width: 44, height: 48, decoding: 'async' }) as HTMLImageElement
        img.addEventListener('error', () => { img.hidden = true })
        return h('li', { class: `m-player-slot${p.id === selfId ? ' is-me' : ''}` },
          h('span', { class: 'm-slot-pic' }, img),
          h('span', { class: 'm-slot-info' },
            h('strong', {}, p.name),
            h('small', {}, p.id === selfId ? `${CLASSES[p.cls].name} · you` : CLASSES[p.cls].name)))
      })
      for (let i = people.length; i < MAX_PLAYERS; i++) {
        slots.push(h('li', { class: 'm-player-slot is-empty', 'aria-hidden': 'true' },
          h('span', { class: 'm-slot-empty-dot' }),
          h('span', { class: 'm-slot-info' }, h('small', {}, 'Bot fills'))))
      }
      whoGrid.replaceChildren(...slots)
    },
  }
}

// ---------------------------------------------------------------------------
// Pause menu
// ---------------------------------------------------------------------------

export interface PauseOptions {
  solo: boolean
  cls: ClassId
  onResume(): void
  onClass(): void
  onInvite(): void
  onSettings(): void
  onPractice?(): void
  onLeave(): void
}

export function pausePanel(o: PauseOptions) {
  const clsPic = h('img', { src: portraitSrc(o.cls), alt: '', class: 'm-pause-pic', decoding: 'async' }) as HTMLImageElement
  clsPic.addEventListener('error', () => { clsPic.hidden = true })

  return h('section', { class: 'screen sheet m-pause-sheet' },
    h('div', { class: 'slab m-pause' },
      h('h2', {}, o.solo ? 'Paused' : 'Menu'),
      button('Resume', o.onResume, 'primary'),
      h('button', { type: 'button', class: 'btn second m-pause-cls', onclick: o.onClass },
        clsPic,
        h('span', {}, `Change class · ${CLASSES[o.cls].name}`)),
      !o.solo ? button('Invite', o.onInvite) : null,
      o.onPractice ? button('Practice', o.onPractice) : null,
      button('Settings', o.onSettings),
      button('Leave', o.onLeave, 'quiet')))
}

// ---------------------------------------------------------------------------
// Settings (tabbed, declarative row list, interactive key remapper, live touch layout)
// ---------------------------------------------------------------------------

export type SettingsTab = 'controls' | 'video' | 'sound'
export type ControlsSubTab = 'keys' | 'touch'

/** Declarative row schema so controls/video/sound fields can be added in one line. */
type SliderKey = 'sensitivity' | 'aimSensitivity' | 'assist' | 'buttonSize' | 'buttonOpacity' | 'volume'
type BoolKey = 'leftHanded' | 'vibrate' | 'gyro'
export type SettingRow =
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'slider'; key: SliderKey; label: string; min: number; max: number; step: number; format: (v: number) => string }
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'choice'; key: 'quality'; label: string; options: [Settings['quality'], string][] }
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'choice'; key: 'camera'; label: string; options: [Settings['camera'], string][] }
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'choice'; key: 'aimMode'; label: string; options: [ControlSettings['aimMode'], string][] }
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'bool'; key: BoolKey; label: string; offLabel: string; onLabel: string }

const SETTING_ROWS: SettingRow[] = [
  // Controls — Keys & Aim (default on laptop)
  { tab: 'controls', sub: 'keys', kind: 'slider', key: 'sensitivity', label: 'Look speed', min: 0.2, max: 3, step: 0.05, format: (v) => v.toFixed(2) },
  { tab: 'controls', sub: 'keys', kind: 'choice', key: 'aimMode', label: 'Aim mode', options: [['hold', 'Hold'], ['toggle', 'Toggle']] },
  { tab: 'controls', sub: 'keys', kind: 'slider', key: 'aimSensitivity', label: 'Aim speed', min: 0.2, max: 3, step: 0.05, format: (v) => v.toFixed(2) },
  { tab: 'controls', sub: 'keys', kind: 'slider', key: 'assist', label: 'Aim assist', min: 0, max: 1.5, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
  // Controls — Touch (default on phone)
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'sensitivity', label: 'Look speed', min: 0.2, max: 3, step: 0.05, format: (v) => v.toFixed(2) },
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'aimSensitivity', label: 'Aim speed', min: 0.2, max: 3, step: 0.05, format: (v) => v.toFixed(2) },
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'assist', label: 'Aim assist', min: 0, max: 1.5, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'buttonSize', label: 'Button size', min: 0.85, max: 1.3, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'buttonOpacity', label: 'Opacity', min: 0.35, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
  { tab: 'controls', sub: 'touch', kind: 'bool', key: 'leftHanded', label: 'Handedness', offLabel: 'Right', onLabel: 'Left' },
  { tab: 'controls', sub: 'touch', kind: 'bool', key: 'vibrate', label: 'Vibrate', offLabel: 'Off', onLabel: 'On' },
  { tab: 'controls', sub: 'touch', kind: 'bool', key: 'gyro', label: 'Gyro aim', offLabel: 'Off', onLabel: 'On' },
  // Video
  { tab: 'video', kind: 'choice', key: 'quality', label: 'Quality', options: [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] },
  { tab: 'video', kind: 'choice', key: 'camera', label: 'Camera', options: [['third', 'Third person'], ['first', 'First person'], ['top', 'Top down']] },
  // Sound
  { tab: 'sound', kind: 'slider', key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
]

const ACTION_GROUPS: { title: string; ids: ActionId[] }[] = [
  { title: 'Movement', ids: ['forward', 'back', 'left', 'right', 'jump', 'sprint', 'slide'] },
  { title: 'Action', ids: ['fire', 'aim', 'reload', 'hook', 'ability', 'use', 'build'] },
  { title: 'Guns & view', ids: ['gun1', 'gun2', 'gun3', 'camera', 'shoulder'] },
]

const TOUCH_LABELS: Record<TouchButton, string> = {
  fire: 'FIRE',
  grapple: 'HOOK',
  ability: 'SKILL',
  aim: 'SCOPE',
  jump: 'JUMP',
  slide: 'SLIDE',
  reload: 'RLD',
  use: 'USE',
  weapon: 'GUN',
  build: 'BUILD',
}

/** Real 844x390 phone layout diagram driven directly by input/logic.ts touchLayout(). */
function touchDiagram(s: Settings): HTMLElement {
  const W = 844
  const H = 390
  const { scale, buttons } = touchLayout(H, s.buttonSize)
  const opacity = s.buttonOpacity
  const lefty = s.leftHanded
  const fillFor = (name: TouchButton) => name === 'fire' ? '#b0502f' : name === 'aim' ? '#3c7871' : '#1f3b2f'

  const circles = (Object.entries(buttons) as [TouchButton, { x: number; y: number; size: number }][]).map(([name, at]) => {
    const cx = lefty ? at.x : W - at.x
    const cy = H - at.y
    const r = at.size / 2
    const fs = name === 'fire' ? 18 : r >= 29 ? 13 : 12
    return `<g opacity="${opacity.toFixed(2)}">
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fillFor(name)}" stroke="#17261f" stroke-width="3"/>
      <text x="${cx.toFixed(1)}" y="${(cy + fs * 0.35).toFixed(1)}" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="${fs}" fill="#f6eedd">${TOUCH_LABELS[name]}</text>
    </g>`
  }).join('')

  // Camera button sits at top corner (12 px inset + 62 px from top, 48x48) per touch.ts.
  const camX = lefty ? 36 : W - 36
  const camY = 86
  const stickX = lefty ? W - 156 : 156
  const stickY = 266
  const stickR = 66 * scale

  const wrap = h('div', { class: 'm-diagram m-touch-diagram', 'aria-label': 'Live phone touch layout' })
  wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-hidden="true">
    <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="20" fill="#e5d7bd" stroke="#17261f" stroke-width="5"/>
    <text x="${lefty ? 260 : W - 260}" y="44" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="16" fill="#5b4b38" letter-spacing="1">DRAG TO LOOK</text>
    <g opacity="${opacity.toFixed(2)}">
      <circle cx="${stickX}" cy="${stickY}" r="${stickR.toFixed(1)}" fill="#17261f" fill-opacity=".16" stroke="#17261f" stroke-width="3" stroke-dasharray="8 6"/>
      <circle cx="${stickX}" cy="${stickY}" r="27" fill="#f6eedd" stroke="#17261f" stroke-width="3"/>
      <circle cx="${stickX}" cy="${(stickY - stickR * 1.38).toFixed(1)}" r="15" fill="#17261f" fill-opacity=".28" stroke="#17261f" stroke-width="2.5"/>
      <text x="${stickX}" y="${(stickY + stickR + 22).toFixed(1)}" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="16" fill="#5b4b38">MOVE</text>
      <circle cx="${camX}" cy="${camY}" r="24" fill="#3c7871" stroke="#17261f" stroke-width="3"/>
      <text x="${camX}" y="${camY + 4.5}" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="12" fill="#f6eedd">CAM</text>
    </g>
    ${circles}
  </svg>`
  return wrap
}

/** Find who stole an action's intended key when boundKey returns null. */
function clashOwner(keys: Keys, id: ActionId): string | null {
  const wanted = keys[id] ?? ACTIONS.find((a) => a.id === id)!.key
  const owner = bindings(keys).get(wanted)
  if (!owner || owner === id) return null
  return ACTIONS.find((a) => a.id === owner)?.label ?? owner
}

/** Interactive key remapper backed directly by src/client/input/keys.ts. */
function keyEditor(getKeys: () => Keys, onUpdate: (keys: Keys) => void) {
  let listening: ActionId | null = null
  let notice = ''
  let noticeTone: 'plain' | 'bad' = 'plain'
  const statusEl = h('p', { class: 'm-key-status', role: 'status', 'aria-live': 'polite' })
  const gridHost = h('div', { class: 'm-key-groups' })

  const stopListening = () => {
    if (listening === null) return
    listening = null
    removeEventListener('keydown', onCapture, true)
  }

  const onCapture = (e: KeyboardEvent) => {
    if (!root.isConnected) { stopListening(); return }
    if (!listening) return
    e.preventDefault()
    e.stopPropagation()
    const target = listening
    if (e.code === 'Escape') {
      notice = 'Cancelled.'
      noticeTone = 'plain'
      stopListening()
      render()
      return
    }
    if (RESERVED.includes(e.code)) {
      notice = `${keyLabel(e.code)} is reserved by the game. Pick another key.`
      noticeTone = 'bad'
      render()
      return
    }
    const def = ACTIONS.find((a) => a.id === target)!
    const next: Keys = { ...getKeys() }
    if (e.code === def.key) delete next[target]
    else next[target] = e.code
    notice = `${def.label} bound to ${keyLabel(e.code)}.`
    noticeTone = 'plain'
    stopListening()
    onUpdate(next)
    render()
  }

  const startListening = (id: ActionId) => {
    if (listening === id) {
      stopListening()
      notice = ''
      render()
      return
    }
    stopListening()
    listening = id
    const def = ACTIONS.find((a) => a.id === id)!
    notice = `Press a key for ${def.label} (Esc cancels).`
    noticeTone = 'plain'
    addEventListener('keydown', onCapture, true)
    render()
  }

  const resetBtn = h('button', {
    type: 'button',
    class: 'btn quiet m-key-reset',
    onclick: () => {
      stopListening()
      notice = 'Keys reset to defaults.'
      noticeTone = 'plain'
      onUpdate({})
      render()
    },
  }, 'Reset keys')

  const reservedChips = h('div', { class: 'm-reserved' },
    h('span', { class: 'm-rule-lbl' }, 'Fixed'),
    ...RESERVED.map((code) => {
      const hint = code === 'Escape' ? 'Pause' : code === 'Tab' ? 'Scores' : 'Map'
      return h('span', { class: 'm-fixed-chip' }, h('kbd', {}, keyLabel(code)), ` ${hint}`)
    }),
    h('span', { class: 'm-fixed-chip' }, h('kbd', {}, 'LMB'), ' Fire'),
    h('span', { class: 'm-fixed-chip' }, h('kbd', {}, 'RMB'), ' Aim'),
    h('span', { class: 'm-fixed-chip' }, h('kbd', {}, 'Wheel'), ' Guns'))

  const root = h('div', { class: 'm-key-editor' },
    h('div', { class: 'm-key-head' }, statusEl, resetBtn),
    gridHost,
    reservedChips)

  const render = () => {
    const keys = getKeys()
    const clashes: string[] = []
    const groups = ACTION_GROUPS.map((g) => {
      const tiles = g.ids.map((id) => {
        const def = ACTIONS.find((a) => a.id === id)!
        const bound = boundKey(keys, id)
        const taker = bound === null ? clashOwner(keys, id) : null
        const active = listening === id
        const custom = keys[id] !== undefined
        if (taker) clashes.push(`${def.label} (taken by ${taker})`)
        const keyText = active ? 'Press…' : keyLabel(bound)
        return h('button', {
          type: 'button',
          class: `m-key-tile${active ? ' is-listening' : ''}${taker ? ' is-clash' : ''}${custom ? ' is-custom' : ''}`,
          'data-action': id,
          title: taker ? `${def.label}: taken by ${taker}` : `${def.label}: click to rebind`,
          onclick: () => startListening(id),
        },
        h('kbd', { class: 'm-cap' }, keyText),
        h('span', { class: 'm-key-lbl' }, def.label),
        taker ? h('em', { class: 'm-clash-tag' }, `→ ${taker}`) : null)
      })
      return h('div', { class: 'm-key-group' },
        h('span', { class: 'm-rule-lbl' }, g.title),
        h('div', { class: 'm-key-row' }, ...tiles))
    })
    gridHost.replaceChildren(...groups)

    if (notice) {
      const clashSuffix = !listening && clashes.length ? ` Clash: ${clashes[0]}${clashes.length > 1 ? ` +${clashes.length - 1}` : ''} unbound.` : ''
      text(statusEl, `${notice}${clashSuffix}`)
      statusEl.classList.toggle('is-bad', noticeTone === 'bad' || (noticeTone === 'plain' && clashes.length > 0 && !listening))
    } else if (clashes.length) {
      text(statusEl, `Clash: ${clashes[0]}${clashes.length > 1 ? ` +${clashes.length - 1} more` : ''}. Click to rebind.`)
      statusEl.classList.add('is-bad')
    } else {
      text(statusEl, 'Click an action, then press a key.')
      statusEl.classList.remove('is-bad')
    }
  }
  render()

  return { el: root, cleanup: stopListening }
}

export function settingsPanel(
  s: Settings,
  change: (s: Settings) => void,
  done: () => void,
  opts: { touch?: boolean; onPractice?: () => void } = {},
) {
  const isTouch = opts.touch ?? (typeof document !== 'undefined' && document.body.classList.contains('is-touch'))
  let tab: SettingsTab = 'controls'
  let sub: ControlsSubTab = isTouch ? 'touch' : 'keys'
  let cleanupKeys: (() => void) | null = null

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    s = { ...s, [k]: v }
    change(s)
    if (tab === 'controls' && sub === 'touch' && (k === 'buttonSize' || k === 'buttonOpacity' || k === 'leftHanded')) {
      renderPreview()
    }
  }

  const tabs: [SettingsTab, string][] = [['controls', 'Controls'], ['video', 'Video'], ['sound', 'Sound']]
  const tabBtns = tabs.map(([id, label]) =>
    h('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(id === tab),
      class: `m-tab${id === tab ? ' active' : ''}`,
      onclick: () => { tab = id; render() },
    }, label))

  const subHost = h('div', { class: 'm-subtabs', role: 'tablist', 'aria-label': 'Controls sections' })
  const rowsHost = h('div', { class: 'm-set-rows' })
  const extraHost = h('div', { class: 'm-set-extra' })
  const body = h('div', { class: 'm-set-body' }, rowsHost, extraHost)

  const renderPreview = () => {
    extraHost.replaceChildren(
      h('div', { class: 'm-preview-head' },
        h('span', { class: 'm-rule-lbl' }, 'Live phone preview'),
        h('em', { class: 'm-preview-note' }, `${Math.round(s.buttonSize * 100)}% · ${Math.round(s.buttonOpacity * 100)}% opacity`)),
      touchDiagram(s))
  }

  const buildRow = (row: SettingRow): HTMLElement => {
    if (row.kind === 'slider') {
      const out = h('output', {}, row.format(s[row.key]))
      const input = h('input', {
        type: 'range',
        min: row.min,
        max: row.max,
        step: row.step,
        value: s[row.key],
        'aria-label': row.label,
        oninput: () => {
          const val = +input.value
          set(row.key, val)
          text(out, row.format(val))
        },
      })
      return h('label', { class: 'm-set-row' }, h('span', {}, row.label), input, out)
    }
    if (row.kind === 'bool') {
      const opts2: [boolean, string][] = [[false, row.offLabel], [true, row.onLabel]]
      const btns = opts2.map(([val, label]) =>
        h('button', {
          type: 'button',
          'aria-pressed': String(s[row.key] === val),
          onclick: () => {
            btns.forEach((b, i) => b.setAttribute('aria-pressed', String(opts2[i][0] === val)))
            set(row.key, val)
          },
        }, label))
      return h('div', { class: 'm-set-row' }, h('span', {}, row.label), h('div', { class: 'm-seg' }, ...btns))
    }
    const btns = row.options.map(([val, label]) =>
      h('button', {
        type: 'button',
        'aria-pressed': String(s[row.key] === val),
        onclick: () => {
          btns.forEach((b, i) => b.setAttribute('aria-pressed', String(row.options[i][0] === val)))
          set(row.key, val as never)
        },
      }, label))
    return h('div', { class: 'm-set-row' }, h('span', {}, row.label), h('div', { class: 'm-seg' }, ...btns))
  }

  const render = () => {
    cleanupKeys?.()
    cleanupKeys = null

    tabBtns.forEach((b, i) => {
      const on = tabs[i][0] === tab
      b.classList.toggle('active', on)
      b.setAttribute('aria-selected', String(on))
    })

    const isCtrl = tab === 'controls'
    subHost.hidden = !isCtrl
    if (isCtrl) {
      const subItems: [ControlsSubTab, string][] = isTouch ? [['touch', 'Touch'], ['keys', 'Keys & Aim']] : [['keys', 'Keys & Aim'], ['touch', 'Touch']]
      subHost.replaceChildren(...subItems.map(([id, label]) =>
        h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(id === sub),
          class: `m-subtab${id === sub ? ' active' : ''}`,
          onclick: () => { sub = id; render() },
        }, label)))
    }

    const filtered = SETTING_ROWS.filter((r) => r.tab === tab && (!isCtrl || r.sub === sub))
    rowsHost.replaceChildren(...filtered.map(buildRow))

    extraHost.hidden = !isCtrl
    body.classList.toggle('has-extra', isCtrl)
    body.classList.toggle('is-keys', isCtrl && sub === 'keys')
    body.classList.toggle('is-touch-sub', isCtrl && sub === 'touch')

    if (isCtrl && sub === 'keys') {
      const ed = keyEditor(() => s.keys, (nextKeys) => set('keys', nextKeys))
      cleanupKeys = ed.cleanup
      extraHost.replaceChildren(ed.el)
    } else if (isCtrl && sub === 'touch') {
      renderPreview()
    }
  }
  render()

  const finish = () => {
    cleanupKeys?.()
    cleanupKeys = null
    done()
  }

  return h('section', { class: 'screen sheet m-set-sheet' },
    h('div', { class: 'slab m-settings' },
      h('div', { class: 'm-set-head' },
        h('div', { class: 'm-set-title' }, h('h2', {}, 'Settings'), subHost),
        h('div', { class: 'm-tabs', role: 'tablist', 'aria-label': 'Settings sections' }, ...tabBtns)),
      body,
      h('div', { class: 'm-set-foot' },
        opts.onPractice ? button('Practice', () => { finish(); opts.onPractice!() }, 'quiet') : null,
        button('Done', finish, 'primary'))))
}
