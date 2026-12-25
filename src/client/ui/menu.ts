// Start screen, room lobby, class picker, loading screen, pause menu and tabbed settings.
import './menu.css'
import { renderSVG } from 'uqr'
import { CLASSES, GAME_NAME, MAX_PLAYERS, MODES } from '../../shared/constants.ts'
import { MAPS, READY, type MapPick } from '../../shared/maps.ts'
import { NAME_MAX } from '../../shared/protocol.ts'
import type { BotSkill, ClassId, MapId, ModeId, Player, Rules } from '../../shared/types.ts'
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

/** Turn on when players can really build. */
const BUILD_READY = false
/** Shared rule switches: Bot level (easy/normal/hard) and Building allowed (off/on). */
function rulesBar(initial: Rules, onChange: (r: Rules) => void, compact = false) {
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
    BUILD_READY && h('div', { class: 'm-rule-group' },
      h('span', { class: 'm-rule-lbl' }, 'Building'),
      buildBtn))

  const sync = () => {
    skillBtns.forEach((b, i) => {
      const on = skillOpts[i][0] === rules.skill
      b.setAttribute('aria-pressed', String(on))
      b.disabled = locked
    })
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
      if (rules.build === next.build && rules.skill === next.skill) return
      rules = { ...next }
      sync()
    },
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
    o.onModeChange?.(m)
  })

  // Solo rules popover (Options button on top bar)
  const rulesControl = rulesBar(rules, (r) => {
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
      h('button', { type: 'button', class: 'btn m-top-btn', onclick: o.onSettings }, icon(ICONS.gear, 'm-ico'), h('span', {}, 'Settings'))))

  const playNowBtn = h('button', {
    type: 'button',
    class: 'btn primary m-cta-play',
    onclick: named((n) => o.onSolo(n, mode, map, rules)),
  }, icon(ICONS.play, 'm-ico'), h('span', {}, 'Play now'))

  const friendsBtn = h('button', {
    type: 'button',
    class: 'btn second m-cta-friends',
    onclick: () => setFriends(true),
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
  const modes = modeCardStrip(o.mode, o.onMode, true)
  const rulesControl = rulesBar(o.rules ?? DEFAULT_RULES, (r) => o.onRules?.(r), true)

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
      button('Settings', o.onSettings),
      button('Leave', o.onLeave, 'quiet')))
}

// ---------------------------------------------------------------------------
// Settings (tabbed, declarative row list, laptop & phone control diagrams)
// ---------------------------------------------------------------------------

export type SettingsTab = 'controls' | 'video' | 'sound'

/** Declarative row schema so controls/video/sound fields can be added in one line. */
export type SettingRow =
  | { tab: SettingsTab; kind: 'slider'; key: 'sensitivity' | 'volume'; label: string; min: number; max: number; step: number; format: (v: number) => string }
  | { tab: SettingsTab; kind: 'choice'; key: 'quality'; label: string; options: [Settings['quality'], string][] }
  | { tab: SettingsTab; kind: 'choice'; key: 'camera'; label: string; options: [Settings['camera'], string][] }
  | { tab: SettingsTab; kind: 'bool'; key: 'leftHanded'; label: string; offLabel: string; onLabel: string }

const SETTING_ROWS: SettingRow[] = [
  { tab: 'controls', kind: 'slider', key: 'sensitivity', label: 'Sensitivity', min: 0.2, max: 3, step: 0.05, format: (v) => v.toFixed(2) },
  { tab: 'controls', kind: 'bool', key: 'leftHanded', label: 'Touch layout', offLabel: 'Right-handed', onLabel: 'Left-handed' },
  { tab: 'video', kind: 'choice', key: 'quality', label: 'Quality', options: [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] },
  { tab: 'video', kind: 'choice', key: 'camera', label: 'Camera', options: [['third', 'Third person'], ['first', 'First person'], ['top', 'Top down']] },
  { tab: 'sound', kind: 'slider', key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
]

function keyDiagram(): HTMLElement {
  const keys: [number, number, number, number, string, string?][] = [
    // Row 1: utility + weapon slots
    [10, 10, 32, 24, 'Q', 'terra'],
    [46, 10, 32, 24, 'W'],
    [82, 10, 32, 24, 'E', 'teal'],
    [118, 10, 32, 24, 'R'],
    [154, 10, 56, 24, '1 2 3'],
    [214, 10, 32, 24, 'M'],
    // Row 2: movement + interact
    [10, 40, 32, 24, 'A'],
    [46, 40, 32, 24, 'S'],
    [82, 40, 32, 24, 'D'],
    [118, 40, 32, 24, 'F'],
    [154, 40, 32, 24, 'C'],
    [190, 40, 32, 24, 'V'],
    [226, 40, 38, 24, 'TAB'],
    // Row 3: sprint + jump
    [10, 70, 68, 24, 'SHIFT'],
    [82, 70, 152, 24, 'SPACE'],
    // Mouse on right
    [276, 10, 36, 44, 'LMB', 'terra'],
    [316, 10, 36, 44, 'RMB', 'teal'],
    [276, 60, 76, 34, 'WHEEL'],
  ]
  const rects = keys.map(([x, y, w, hh, cap, tone]) => {
    const fill = tone === 'terra' ? '#b0502f' : tone === 'teal' ? '#3c7871' : '#f6eedd'
    const fg = tone ? '#f6eedd' : '#17261f'
    return `<g>
      <rect x="${x}" y="${y + 2}" width="${w}" height="${hh}" rx="3" fill="#17261f"/>
      <rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="3" fill="${fill}" stroke="#17261f" stroke-width="1.6"/>
      <text x="${x + w / 2}" y="${y + hh / 2 + 4}" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="11" fill="${fg}">${cap}</text>
    </g>`
  }).join('')
  const legend = [
    ['WASD', 'Move'], ['Space', 'Jump'], ['Shift', 'Sprint'], ['C', 'Slide'],
    ['LMB', 'Fire'], ['RMB', 'Aim'], ['E', 'Hook'], ['Q', 'Skill'],
    ['F', 'Use/Gun'], ['R', 'Reload'], ['1-3/Wheel', 'Guns'], ['V', 'Cam'],
    ['M', 'Map'], ['Tab', 'Scores'],
  ]
  const legendSvg = legend.map(([k, d], i) => {
    const col = i % 5
    const row = Math.floor(i / 5)
    const lx = 10 + col * 69
    const ly = 112 + row * 14
    return `<text x="${lx}" y="${ly}" font-family="Shoulders,sans-serif" font-size="9.5" fill="#17261f"><tspan font-weight="800">${k}</tspan><tspan fill="#5b4b38" font-weight="600"> ${d}</tspan></text>`
  }).join('')
  const wrap = h('div', { class: 'm-diagram', 'aria-label': 'Keyboard and mouse layout' })
  wrap.innerHTML = `<svg viewBox="0 0 362 150" role="img" aria-hidden="true">${rects}<line x1="10" y1="100" x2="352" y2="100" stroke="#17261f" stroke-opacity=".18" stroke-width="1.2"/>${legendSvg}</svg>`
  return wrap
}

function touchDiagram(leftHanded: boolean): HTMLElement {
  const mx = (x: number) => leftHanded ? 362 - x : x
  const btns: [number, number, number, string, string][] = [
    [mx(312), 78, 22, 'FIRE', '#b0502f'],
    [mx(308), 38, 15, 'HOOK', '#1f3b2f'],
    [mx(264), 38, 15, 'SKILL', '#1f3b2f'],
    [mx(264), 78, 13, 'AIM', '#3c7871'],
    [mx(310), 114, 12, 'JMP', '#1f3b2f'],
    [mx(276), 114, 11, 'RLD', '#1f3b2f'],
    [mx(244), 114, 11, 'SLD', '#1f3b2f'],
    [mx(228), 78, 11, 'USE', '#1f3b2f'],
    [mx(226), 46, 11, 'GUN', '#1f3b2f'],
    [mx(334), 18, 9.5, 'CAM', '#3c7871'],
  ]
  const stickX = mx(58)
  const circles = btns.map(([cx, cy, r, lbl, fill]) =>
    `<g><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="#17261f" stroke-width="1.8"/>
    <text x="${cx}" y="${cy + 3.2}" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="${r > 16 ? 9 : 7}" fill="#f6eedd">${lbl}</text></g>`).join('')
  const wrap = h('div', { class: 'm-diagram', 'aria-label': 'Phone touch layout' })
  wrap.innerHTML = `<svg viewBox="0 0 362 136" role="img" aria-hidden="true">
    <rect x="6" y="4" width="350" height="128" rx="8" fill="#e5d7bd" stroke="#17261f" stroke-width="2.2"/>
    <circle cx="${stickX}" cy="76" r="28" fill="#17261f" fill-opacity=".18" stroke="#17261f" stroke-width="1.8" stroke-dasharray="4 3"/>
    <circle cx="${stickX}" cy="76" r="12" fill="#f6eedd" stroke="#17261f" stroke-width="1.8"/>
    <text x="${stickX}" y="117" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="9" fill="#5b4b38">MOVE</text>
    <text x="${mx(168)}" y="24" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="600" font-size="9" fill="#5b4b38">DRAG TO LOOK</text>
    ${circles}
  </svg>`
  return wrap
}

export function settingsPanel(
  s: Settings,
  change: (s: Settings) => void,
  done: () => void,
  opts: { touch?: boolean } = {},
) {
  let tab: SettingsTab = 'controls'
  let showTouch = opts.touch ?? (typeof document !== 'undefined' && document.body.classList.contains('is-touch'))
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    s = { ...s, [k]: v }
    change(s)
    if (k === 'leftHanded') renderDiagram()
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

  const rowsHost = h('div', { class: 'm-set-rows' })
  const diagramHost = h('div', { class: 'm-set-diagram' })

  const renderDiagram = () => {
    const toggle = h('div', { class: 'm-diag-toggle' },
      h('span', { class: 'm-rule-lbl' }, 'Layout'),
      h('div', { class: 'm-mini-seg' },
        h('button', { type: 'button', 'aria-pressed': String(!showTouch), onclick: () => { showTouch = false; renderDiagram() } }, 'Laptop'),
        h('button', { type: 'button', 'aria-pressed': String(showTouch), onclick: () => { showTouch = true; renderDiagram() } }, 'Phone')))
    diagramHost.replaceChildren(toggle, showTouch ? touchDiagram(s.leftHanded) : keyDiagram())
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

  const body = h('div', { class: 'm-set-body' }, rowsHost, diagramHost)

  const render = () => {
    tabBtns.forEach((b, i) => {
      const on = tabs[i][0] === tab
      b.classList.toggle('active', on)
      b.setAttribute('aria-selected', String(on))
    })
    rowsHost.replaceChildren(...SETTING_ROWS.filter((r) => r.tab === tab).map(buildRow))
    diagramHost.hidden = tab !== 'controls'
    body.classList.toggle('has-diagram', tab === 'controls')
    if (tab === 'controls') renderDiagram()
  }
  render()

  return h('section', { class: 'screen sheet m-set-sheet' },
    h('div', { class: 'slab m-settings' },
      h('div', { class: 'm-set-head' },
        h('h2', {}, 'Settings'),
        h('div', { class: 'm-tabs', role: 'tablist', 'aria-label': 'Settings sections' }, ...tabBtns)),
      body,
      h('div', { class: 'm-set-foot' }, button('Done', done, 'primary'))))
}
