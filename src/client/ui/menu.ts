// Living YEET lobby: start screen, room screen, friends sheet (+ LAN slot),
// class picker, loading screen, pause menu and tabbed settings.
import './menu.css'
import { renderSVG } from 'uqr'
import { BUILD_MODES, CLASSES, GAME_NAME, LENGTH_MODES, MAX_PLAYERS, MODES } from '../../shared/constants.ts'
import { MAPS, READY, type MapPick } from '../../shared/maps.ts'
import { NAME_MAX } from '../../shared/protocol.ts'
import type { BotSkill, ClassId, MapId, MatchLength, ModeId, Player, Rules } from '../../shared/types.ts'
import { ACTIONS, RESERVED, bindings, boundKey, keyLabel, type ActionId, type ControlSettings, type Keys } from '../input/keys.ts'
import { touchLayout, type TouchButton } from '../input/logic.ts'
import { LobbyStage } from '../lobby/stage.ts'
import { RoomLineup } from '../lobby/lineup.ts'
import type { Settings } from './deps.ts'
import { h, text } from './dom.ts'
import { yeetLogo } from './logo.ts'
import { MODE_ART, MODE_BG } from './mode-art.ts'
import {
  CLASS_IDS,
  DEFAULT_RULES,
  MAP_PICKS,
  MAP_PREVIEWS,
  MAP_THUMBS,
  MODE_IDS,
  MODE_LINES,
  WEAPON_NAMES,
  abilityWaitText,
  classStatWord,
  cleanName,
  lengthSummary,
  mapPickLabel,
  parseCode,
  playersSummary,
  randomName,
  rulesSummary,
  stepMapPick,
  stepMode,
} from './logic.ts'

const BASE = () => import.meta.env.BASE_URL ?? '/'
const mapSrc = (id: MapId) => `${BASE()}${MAP_THUMBS[id] ?? `maps/${id}.webp`}`
const mapPreviewStyle = (id: MapId) => `background-image:url("${MAP_PREVIEWS[id]}");background-size:cover;background-position:center`
const portraitSrc = (cls: ClassId) => `${BASE()}portraits/${cls}.webp`

export const button = (label: string, onclick: () => void, cls = '') =>
  h('button', { type: 'button', class: `btn ${cls}`, onclick }, label)

function icon(svgBody: string, cls = 'm-ico', viewBox = '0 0 24 24'): HTMLElement {
  const el = h('span', { class: cls, 'aria-hidden': 'true' })
  el.innerHTML = `<svg viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${svgBody}</svg>`
  return el
}

const ICONS = {
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M2.5 12h3M18.5 12h3M5.2 18.8l2.1-2.1M16.7 7.3l2.1-2.1"/>',
  dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="8.8" cy="8.8" r="1.4" fill="currentColor" stroke="none"/><circle cx="15.2" cy="8.8" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="8.8" cy="15.2" r="1.4" fill="currentColor" stroke="none"/><circle cx="15.2" cy="15.2" r="1.4" fill="currentColor" stroke="none"/>',
  shuffle: '<path d="M16 4h4v4M4 20L20 4M20 16v4h-4M4 4l6 6M14 14l6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M4.5 12.5l5 5 10-10"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M6.5 3.8l13.2 8.2-13.2 8.2V3.8z" fill="currentColor" stroke="none"/>',
  friends: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.2"/><path d="M15.5 19c.2-2.2 1.8-3.8 4-3.8 1.2 0 2.2.4 2.5 1"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="1.5"/><path d="M5 15V5a1.5 1.5 0 0 1 1.5-1.5h10"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4M5 13v6a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6"/>',
  qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 19h2"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.7"/><path d="M4 4v4.7h4.7"/>',
  minus: '<path d="M6 12h12"/>',
  plus: '<path d="M12 6v12M6 12h12"/>',
}

/** Optional LAN discovery panel loader. Safe when ./lan.ts has not landed yet. */
const LAN_MODULES = import.meta.glob('./lan.ts')

async function mountLanSlot(slot: HTMLElement, divider: HTMLElement) {
  const loader = LAN_MODULES['./lan.ts']
  if (!loader) {
    slot.hidden = true
    divider.hidden = true
    return
  }
  try {
    const mod = await loader() as { lanPanel?: () => unknown }
    if (typeof mod?.lanPanel !== 'function') {
      slot.hidden = true
      divider.hidden = true
      return
    }
    const result = await mod.lanPanel()
    const el = result instanceof HTMLElement
      ? result
      : result && typeof result === 'object' && 'el' in result && (result as { el: unknown }).el instanceof HTMLElement
        ? (result as { el: HTMLElement }).el
        : null
    if (el) {
      slot.replaceChildren(el)
      slot.hidden = false
      divider.hidden = false
    } else {
      slot.hidden = true
      divider.hidden = true
    }
  } catch {
    slot.hidden = true
    divider.hidden = true
  }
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
          ...READY.map((rid) => h('img', { src: mapSrc(rid), style: mapPreviewStyle(rid), alt: '', loading: 'lazy', decoding: 'async' })))
      : h('img', { class: 'm-map-img', src: mapSrc(id), style: mapPreviewStyle(id), alt: '', loading: 'lazy', decoding: 'async' })

    const btn = h('button', {
      type: 'button',
      class: 'm-map-card',
      'data-map': id,
      style: id === 'shuffle' ? undefined : mapPreviewStyle(id),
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

/** Mode picture card grid: custom illustrated SVG pictures in one shared palette. */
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
    const art = h('span', { class: 'm-mode-art', 'aria-hidden': 'true' })
    art.style.background = MODE_BG[id]
    art.innerHTML = MODE_ART[id]
    const btn = h('button', {
      type: 'button',
      class: 'm-mode-card',
      'data-mode': id,
      'aria-pressed': String(id === mode),
      title: `${def.name} — ${MODE_LINES[id]}`,
      onclick: () => pickOne(id),
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); pickOne(stepMode(id, 1), true) }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); pickOne(stepMode(id, -1), true) }
        else if (e.key === 'ArrowDown') { e.preventDefault(); pickOne(stepMode(id, 3), true) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); pickOne(stepMode(id, -3), true) }
        else if (e.key === 'Home') { e.preventDefault(); pickOne(MODE_IDS[0], true) }
        else if (e.key === 'End') { e.preventDefault(); pickOne(MODE_IDS[MODE_IDS.length - 1], true) }
      },
    },
    art,
    h('span', { class: 'm-mode-cap' },
      h('strong', {}, def.name)))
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

/** Full match rules editor: players (1-8), length (short/normal/long), bot skill, build, and plain Reset.
 *  Hides controls that do not apply to the active mode or player count. */
function rulesPanel(
  initial: Rules,
  initialMode: ModeId,
  onChange: (r: Rules) => void,
  opts: { compact?: boolean; humans?: number } = {},
) {
  let rules: Rules = { ...initial }
  let mode: ModeId = initialMode
  let humans = opts.humans ?? 1
  let locked = false

  const emit = (next: Rules) => {
    rules = next
    sync()
    onChange(rules)
  }

  // Players 1..8 stepper
  const minusBtn = h('button', {
    type: 'button',
    class: 'y-step-btn',
    'aria-label': 'Fewer players',
    onclick: () => { if (!locked && rules.players > 1) emit({ ...rules, players: rules.players - 1 }) },
  }, icon(ICONS.minus, 'm-ico'))
  const countVal = h('output', { class: 'y-step-val', 'aria-live': 'polite' }, String(rules.players))
  const plusBtn = h('button', {
    type: 'button',
    class: 'y-step-btn',
    'aria-label': 'More players',
    onclick: () => { if (!locked && rules.players < MAX_PLAYERS) emit({ ...rules, players: rules.players + 1 }) },
  }, icon(ICONS.plus, 'm-ico'))
  const playersNote = h('span', { class: 'y-rule-note' })
  const playersGroup = h('div', { class: 'y-rule-card' },
    h('div', { class: 'y-rule-top' }, h('span', { class: 'm-rule-lbl' }, 'Players'), playersNote),
    h('div', { class: 'y-stepper', role: 'group', 'aria-label': 'Players and bots' }, minusBtn, countVal, plusBtn))

  // Match length (only for LENGTH_MODES)
  const lenOpts: [MatchLength, string][] = [['short', 'Short'], ['normal', 'Normal'], ['long', 'Long']]
  const lenBtns = lenOpts.map(([val, label]) =>
    h('button', {
      type: 'button',
      'data-length': val,
      onclick: () => { if (!locked) emit({ ...rules, length: val }) },
    }, label))
  const lenNote = h('span', { class: 'y-rule-note' })
  const lenGroup = h('div', { class: 'y-rule-card' },
    h('div', { class: 'y-rule-top' }, h('span', { class: 'm-rule-lbl' }, 'Length'), lenNote),
    h('div', { class: 'm-mini-seg', role: 'group', 'aria-label': 'Match length' }, ...lenBtns))

  // Bot skill (hidden when players === 1 and no bots fill)
  const skillOpts: [BotSkill, string][] = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]
  const skillBtns = skillOpts.map(([val, label]) =>
    h('button', {
      type: 'button',
      'data-skill': val,
      onclick: () => { if (!locked) emit({ ...rules, skill: val }) },
    }, label))
  const skillGroup = h('div', { class: 'y-rule-card' },
    h('div', { class: 'y-rule-top' }, h('span', { class: 'm-rule-lbl' }, 'Bot skill')),
    h('div', { class: 'm-mini-seg', role: 'group', 'aria-label': 'Bot skill' }, ...skillBtns))

  // Building (only for BUILD_MODES)
  const buildBtn = h('button', {
    type: 'button',
    class: 'm-switch',
    onclick: () => { if (!locked) emit({ ...rules, build: !rules.build }) },
  }, h('span', { class: 'm-switch-track' }, h('b')), h('em', {}, 'Off'))
  const buildText = buildBtn.querySelector('em')!
  const buildGroup = h('div', { class: 'y-rule-card y-rule-build' },
    h('div', { class: 'y-rule-top' }, h('span', { class: 'm-rule-lbl' }, 'Building')),
    buildBtn)

  const resetBtn = h('button', {
    type: 'button',
    class: 'y-reset-btn',
    onclick: () => { if (!locked) emit({ ...DEFAULT_RULES }) },
  }, icon(ICONS.reset, 'm-ico'), h('span', {}, 'Reset'))

  const el = h('div', { class: `y-rules${opts.compact ? ' is-compact' : ''}` },
    playersGroup,
    lenGroup,
    skillGroup,
    buildGroup,
    resetBtn)

  const sync = () => {
    const hasLength = LENGTH_MODES.includes(mode)
    const hasBuild = BUILD_MODES.includes(mode)
    const botsFill = rules.players > humans

    text(countVal, String(rules.players))
    text(playersNote, playersSummary(rules.players, humans))
    minusBtn.disabled = locked || rules.players <= 1
    plusBtn.disabled = locked || rules.players >= MAX_PLAYERS

    lenGroup.hidden = !hasLength
    if (hasLength) {
      text(lenNote, lengthSummary(mode, rules.length))
      lenBtns.forEach((b, i) => {
        b.setAttribute('aria-pressed', String(lenOpts[i][0] === rules.length))
        b.disabled = locked
      })
    }

    skillGroup.hidden = !botsFill && rules.players <= 1
    skillBtns.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(skillOpts[i][0] === rules.skill))
      b.disabled = locked
    })

    buildGroup.hidden = !hasBuild
    buildBtn.setAttribute('aria-pressed', String(rules.build))
    buildBtn.classList.toggle('on', rules.build)
    buildBtn.disabled = locked
    text(buildText, rules.build ? 'On' : 'Off')

    const isDefault = rules.build === DEFAULT_RULES.build
      && rules.skill === DEFAULT_RULES.skill
      && rules.players === DEFAULT_RULES.players
      && rules.length === DEFAULT_RULES.length
    resetBtn.disabled = locked || isDefault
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
    showHumans(n: number) { if (humans === n) return; humans = n; sync() },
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

// ---------------------------------------------------------------------------
// Class picker (in-match / pre-spawn sheet, styled to match the lobby)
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

    const hpRatio = (def.hp - 70) / (135 - 70)
    const speedRatio = (def.speed - 0.78) / (1.16 - 0.78)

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
  const img = h('img', { class: 'm-load-img', src: mapSrc(mapId), style: mapPreviewStyle(mapId), alt: '', decoding: 'async' }) as HTMLImageElement
  img.addEventListener('error', () => { img.hidden = true })
  const title = h('h2', {}, info.name)
  const line = h('p', {}, info.line)
  const fill = h('b')
  const el = h('section', { class: 'screen m-map-load', role: 'status', 'aria-live': 'polite', style: mapPreviewStyle(mapId) },
    img,
    h('div', { class: 'm-load-shade', 'aria-hidden': 'true' }),
    h('div', { class: 'm-load-content' },
      h('span', { class: 'm-load-kicker' }, 'DROPPING INTO'),
      title,
      line,
      h('div', { class: 'm-load-bar' }, fill)))
  return {
    el,
    set(nextMap: MapId, done: number) {
      const m = MAPS[nextMap]
      el.style.backgroundImage = `url("${MAP_PREVIEWS[nextMap]}")`
      img.hidden = false
      img.style.backgroundImage = `url("${MAP_PREVIEWS[nextMap]}")`
      img.src = mapSrc(nextMap)
      text(title, m.name)
      text(line, m.line)
      fill.style.width = `${Math.round(Math.max(0.05, Math.min(1, done)) * 100)}%`
    },
  }
}

// ---------------------------------------------------------------------------
// Play / living 3D start screen
// ---------------------------------------------------------------------------

export interface StartOptions {
  name: string
  mode: ModeId
  map: MapPick
  cls?: ClassId
  rules?: Rules
  touch?: boolean
  /** True while the main 3D map renderer is still loading in the background. */
  backdropReady?: boolean
  /** Set when the page was opened from an invite link. */
  invite: string | null
  error: string
  /** Set after a dropped connection. */
  rejoin: string | null
  onMapChange?(map: MapPick): void
  onModeChange?(mode: ModeId): void
  onClassChange?(cls: ClassId): void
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

type MobileTab = 'map' | 'mode' | 'rules'

export function startScreen(o: StartOptions) {
  let mode = o.mode
  let map = o.map
  let cls: ClassId = o.cls ?? 'trooper'
  let rules: Rules = { ...(o.rules ?? DEFAULT_RULES) }
  let friendsOpen = false
  let mobileTab: MobileTab = 'map'
  let liveBackdrop = o.backdropReady ?? !document.documentElement.classList.contains('preview')

  const error = h('p', { class: 'm-error', role: 'alert' }, o.error)

  // Instant picture backdrop shown immediately before the live 3D map fades in.
  const initialMapId: MapId = map === 'shuffle' ? 'island' : map
  const previewBg = h('img', {
    class: 'm-preview-bg',
    src: mapSrc(initialMapId),
    style: mapPreviewStyle(initialMapId),
    alt: '',
    decoding: 'async',
  }) as HTMLImageElement
  previewBg.addEventListener('error', () => { previewBg.hidden = true })

  // Diagonal wipe slash when switching maps.
  const mapWipe = h('div', { class: 'y-map-wipe', 'aria-hidden': 'true' })
  const triggerMapWipe = (nextMap: MapPick) => {
    const accent = nextMap === 'volcano' ? '#d95f45' : nextMap === 'city' ? '#3c7871' : nextMap === 'canyon' ? '#c8714c' : '#4f7142'
    mapWipe.style.setProperty('--wipe-col', accent)
    mapWipe.classList.remove('is-go')
    void mapWipe.offsetWidth
    mapWipe.classList.add('is-go')
  }

  // Player name chip in top bar.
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

  // Match summary pill displayed right beneath PLAY / FRIENDS.
  const summaryEl = h('p', { class: 'y-match-summary', 'aria-live': 'polite' }, rulesSummary(mode, rules))
  const refreshSummary = () => text(summaryEl, `${mapPickLabel(map)} · ${rulesSummary(mode, rules)}`)

  // Map picker strip
  const mapStrip = mapCardStrip(map, (m) => {
    const changed = m !== map
    map = m
    if (m !== 'shuffle') {
      previewBg.hidden = false
      previewBg.style.backgroundImage = `url("${MAP_PREVIEWS[m]}")`
      previewBg.src = mapSrc(m)
      stage.setMap(m)
    }
    if (changed) triggerMapWipe(m)
    refreshSummary()
    o.onMapChange?.(m)
  })

  // Mode picker grid with custom illustrated SVGs
  const modeStrip = modeCardStrip(mode, (m) => {
    mode = m
    rulesControl.showMode(m)
    refreshSummary()
    o.onModeChange?.(m)
  })

  // Full inline Rules controls
  const rulesControl = rulesPanel(rules, mode, (r) => {
    rules = r
    refreshSummary()
    o.onRulesChange?.(r)
  })

  // Hero 3D stage (foreground character standing right over the live 3D map).
  const fallbackImg = h('img', {
    class: 'y-hero-fallback',
    src: portraitSrc(cls),
    alt: `${CLASSES[cls].name} character`,
    decoding: 'async',
  }) as HTMLImageElement
  fallbackImg.addEventListener('error', () => { fallbackImg.hidden = true })

  const heroCanvasHost = h('div', {
    class: 'y-hero-canvas-host',
    role: 'img',
    'aria-label': `Selected class: ${CLASSES[cls].name}. Drag to spin.`,
  }, fallbackImg)

  const stage = new LobbyStage({
    host: heroCanvasHost,
    cls,
    mapId: initialMapId,
    onFallback: (active) => {
      heroCanvasHost.classList.toggle('is-fallback', active)
    },
  })

  const heroNameEl = h('strong', { class: 'y-hero-name' }, CLASSES[cls].name)
  const heroLoadoutEl = h('span', { class: 'y-hero-loadout' },
    `${WEAPON_NAMES[CLASSES[cls].guns[0]]} · ${CLASSES[cls].ability}`)

  const classThumbs = new Map<ClassId, HTMLButtonElement>()
  const pickLobbyClass = (next: ClassId) => {
    if (next === cls) return
    cls = next
    heroCanvasHost.setAttribute('aria-label', `Selected class: ${CLASSES[cls].name}. Drag to spin.`)
    text(heroNameEl, CLASSES[cls].name)
    text(heroLoadoutEl, `${WEAPON_NAMES[CLASSES[cls].guns[0]]} · ${CLASSES[cls].ability}`)
    for (const [id, btn] of classThumbs) {
      const on = id === cls
      btn.classList.toggle('active', on)
      btn.setAttribute('aria-pressed', String(on))
    }
    // Animate CSS portrait fallback too for preview mode / slow devices.
    fallbackImg.classList.remove('is-yeet-in')
    void fallbackImg.offsetWidth
    fallbackImg.src = portraitSrc(cls)
    fallbackImg.alt = `${CLASSES[cls].name} character`
    fallbackImg.classList.add('is-yeet-in')
    stage.setClass(cls)
    o.onClassChange?.(cls)
  }

  const stepClass = (by: -1 | 1) => {
    const idx = CLASS_IDS.indexOf(cls)
    pickLobbyClass(CLASS_IDS[(idx + by + CLASS_IDS.length) % CLASS_IDS.length])
  }

  const classRow = h('div', { class: 'y-class-dock', role: 'group', 'aria-label': 'Choose your class' },
    ...CLASS_IDS.map((id) => {
      const pic = h('img', { src: portraitSrc(id), alt: '', width: 48, height: 54, decoding: 'async' }) as HTMLImageElement
      pic.addEventListener('error', () => { pic.hidden = true })
      const b = h('button', {
        type: 'button',
        class: `y-class-chip${id === cls ? ' active' : ''}`,
        'data-cls': id,
        'aria-pressed': String(id === cls),
        'aria-label': `${CLASSES[id].name}: ${CLASSES[id].ability}`,
        title: `${CLASSES[id].name} — ${CLASSES[id].ability}`,
        onclick: () => pickLobbyClass(id),
      }, pic, h('span', { class: 'y-chip-name' }, CLASSES[id].name))
      classThumbs.set(id, b)
      return b
    }))

  const heroPanel = h('aside', { class: 'y-hero-stage' },
    heroCanvasHost,
    h('div', { class: 'y-hero-meta' },
      h('button', {
        type: 'button',
        class: 'y-hero-arrow',
        'aria-label': 'Previous class',
        onclick: () => stepClass(-1),
      }, icon(ICONS.left, 'm-ico')),
      h('div', { class: 'y-hero-title' }, heroNameEl, heroLoadoutEl),
      h('button', {
        type: 'button',
        class: 'y-hero-arrow',
        'aria-label': 'Next class',
        onclick: () => stepClass(1),
      }, icon(ICONS.right, 'm-ico'))),
    classRow)

  // Friends sheet (Create room, Join by code, QR note, and <div data-slot="lan">).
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
  const lanDivider = h('div', { class: 'm-divider', hidden: true }, h('span', {}, 'NEARBY'))
  const lanSlot = h('div', { class: 'y-lan-slot', 'data-slot': 'lan', hidden: true })
  void mountLanSlot(lanSlot, lanDivider)

  const joinAction = named((n) => {
    const c = parseCode(codeInput.value)
    if (c) {
      text(friendsError, '')
      return o.onJoin(n, c)
    }
    text(friendsError, 'Room codes are 5 letters, never I, L, O or Q.')
    codeInput.focus()
  })

  const friendsModal = h('div', { class: 'm-modal-wrap' },
    h('div', { class: 'slab m-friends-card', role: 'dialog', 'aria-label': 'Play with friends' },
      h('div', { class: 'm-pop-head' },
        h('h2', {}, 'Play with friends'),
        h('button', { type: 'button', class: 'm-icon-btn', 'aria-label': 'Close', onclick: () => setFriends(false) }, icon(ICONS.close, 'm-ico'))),
      h('p', { class: 'm-sub y-friends-sub' }, ''),
      button('Create room', named((n) => o.onCreate(n, mode, map, rules)), 'primary m-full'),
      h('p', { class: 'y-friends-note' }, 'Rooms give you a shareable link, 5-letter code and QR code.'),
      h('div', { class: 'm-divider' }, h('span', {}, 'or join with a code')),
      h('form', { class: 'm-join-form', onsubmit: (e: Event) => { e.preventDefault(); joinAction() } },
        codeInput,
        h('button', { type: 'submit', class: 'btn second' }, 'Join')),
      friendsError,
      lanDivider,
      lanSlot))
  const friendsSub = friendsModal.querySelector('.y-friends-sub')!
  friendsModal.hidden = true

  const setFriends = (open: boolean) => {
    friendsOpen = open
    if (open) {
      text(friendsSub, `${mapPickLabel(map)} · ${MODES[mode].name} · ${rulesSummary(mode, rules)}`)
      text(friendsError, '')
    }
    friendsModal.hidden = !open
    if (open && !o.touch) codeInput.focus()
  }

  friendsModal.addEventListener('click', (e) => {
    if (e.target === friendsModal) setFriends(false)
  })

  // Top bar: custom animated YEET logo left, identity + settings right.
  const topBar = h('header', { class: 'y-top-bar' },
    yeetLogo(),
    h('div', { class: 'y-top-right' },
      h('div', { class: 'm-name-chip' }, nameInput, rerollBtn),
      h('button', {
        type: 'button',
        class: 'btn m-top-btn',
        'aria-label': 'Settings',
        title: 'Settings',
        onclick: o.onSettings,
      }, icon(ICONS.gear, 'm-ico'), h('span', {}, 'Settings'))))

  // Bold eye-catching intro offer for first-time players (sits cleanly over open sky, never blocks map center).
  let introOffer: HTMLElement | null = null
  if (o.intro && !o.invite) {
    introOffer = h('div', { class: 'y-intro-callout', role: 'region', 'aria-label': 'Playable intro' },
      h('div', { class: 'y-intro-text' },
        h('strong', {}, 'NEW HERE?'),
        h('span', {}, '75-SECOND PRACTICE · NO SHOOTING')),
      h('button', {
        type: 'button',
        class: 'y-intro-go',
        onclick: () => { if (introOffer) introOffer.hidden = true; o.onIntro?.() },
      }, 'START INTRO'),
      h('button', {
        type: 'button',
        class: 'y-intro-skip',
        'aria-label': 'Dismiss intro',
        onclick: () => { if (introOffer) introOffer.hidden = true; o.onIntroDismiss?.() },
      }, icon(ICONS.close, 'm-ico')))
  }

  // Primary Play + Friends action bar (Play is always the biggest thing on screen!).
  const playNowBtn = h('button', {
    type: 'button',
    class: 'btn primary y-cta-play',
    onclick: named((n) => {
      if (introOffer && !introOffer.hidden) { introOffer.hidden = true; o.onIntroDismiss?.() }
      o.onSolo(n, mode, map, rules)
    }),
  }, icon(ICONS.play, 'm-ico'), h('span', {}, 'PLAY'))

  const friendsBtn = h('button', {
    type: 'button',
    class: 'btn second y-cta-friends',
    onclick: () => {
      if (introOffer && !introOffer.hidden) { introOffer.hidden = true; o.onIntroDismiss?.() }
      setFriends(true)
    },
  }, icon(ICONS.friends, 'm-ico'), h('span', {}, 'Friends'))

  // Mobile-only compact tab switcher so 667x375 stays super crisp while keeping everything clickable.
  const tabDefs: [MobileTab, string][] = [['map', 'Map'], ['mode', 'Mode'], ['rules', 'Rules']]
  const secMap = h('div', { class: 'y-cfg-sec', 'data-sec': 'map' },
    h('span', { class: 'y-sec-lbl' }, 'Map'),
    mapStrip.el)
  const secMode = h('div', { class: 'y-cfg-sec', 'data-sec': 'mode' },
    h('span', { class: 'y-sec-lbl' }, 'Mode'),
    modeStrip.el)
  const secRules = h('div', { class: 'y-cfg-sec', 'data-sec': 'rules' },
    h('span', { class: 'y-sec-lbl' }, 'Rules'),
    rulesControl.el)

  const mobileTabBtns = tabDefs.map(([id, label]) =>
    h('button', {
      type: 'button',
      class: 'y-mob-tab',
      'data-mtab': id,
      'aria-pressed': String(id === mobileTab),
      onclick: () => { mobileTab = id; syncMobileTabs() },
    }, label))

  const mobileTabsBar = h('div', { class: 'y-mob-tabs', role: 'group', 'aria-label': 'Lobby options' }, ...mobileTabBtns)
  const syncMobileTabs = () => {
    rail.setAttribute('data-mtab', mobileTab)
    mobileTabBtns.forEach((b, i) => {
      const on = tabDefs[i][0] === mobileTab
      b.classList.toggle('active', on)
      b.setAttribute('aria-pressed', String(on))
    })
  }

  const rail = h('div', { class: 'y-rail', 'data-mtab': mobileTab },
    h('div', { class: 'y-play-bar' },
      h('div', { class: 'y-cta-row' }, playNowBtn, friendsBtn),
      summaryEl,
      error),
    mobileTabsBar,
    h('div', { class: 'y-cfg-stack' }, secMap, secMode, secRules))
  syncMobileTabs()

  const rejoinBar = o.rejoin
    ? button(`Rejoin ${o.rejoin}`, named((n) => o.onJoin(n, o.rejoin!)), 'second y-rejoin')
    : null

  const inviteCard = o.invite
    ? h('div', { class: 'y-invite-col' },
        h('div', { class: 'slab m-invite-card' },
          h('span', { class: 'm-invite-kicker' }, 'Room invite'),
          h('div', { class: 'm-invite-code' }, o.invite),
          h('div', { class: 'm-invite-actions' },
            button('Join game', named((n) => o.onJoin(n, o.invite!)), 'primary'),
            button('Play solo', named((n) => o.onSolo(n, mode, map, rules)), 'quiet')),
          error))
    : null

  const mainGrid = h('div', { class: `y-lobby-grid${o.invite ? ' is-invite' : ''}` },
    o.invite ? inviteCard! : rail,
    heroPanel)

  const el = h('section', { class: `screen y-start${liveBackdrop ? ' has-3d' : ''}` },
    previewBg,
    mapWipe,
    topBar,
    introOffer,
    rejoinBar,
    mainGrid,
    friendsModal)

  refreshSummary()

  // Keyboard shortcuts: Enter plays, Escape closes friends modal.
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (friendsOpen) { e.stopPropagation(); setFriends(false) }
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
    setBackdropReady(ready: boolean) {
      liveBackdrop = ready
      el.classList.toggle('has-3d', ready)
    },
    setPaused(paused: boolean) {
      stage.setPaused(paused)
    },
    error: (message: string) => {
      text(error, message)
      if (friendsOpen) text(friendsError, message)
    },
    busy(on: boolean) {
      el.classList.toggle('busy', on)
      if (on) { text(error, ''); text(friendsError, '') }
    },
    dispose() {
      stage.dispose()
    },
  }
}

// ---------------------------------------------------------------------------
// Room screen (same full rules + map/mode pictures + player roster + QR)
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
  let curMode = o.mode
  let curMap: MapPick = o.map
  let curRules: Rules = { ...(o.rules ?? DEFAULT_RULES) }
  const initialMapId: MapId = curMap === 'shuffle' ? 'island' : curMap

  // Picture fallback shown only in ?ui=room preview mode / before live 3D map orbits behind.
  const previewBg = h('img', {
    class: 'm-preview-bg',
    src: mapSrc(initialMapId),
    style: mapPreviewStyle(initialMapId),
    alt: '',
    decoding: 'async',
  }) as HTMLImageElement
  previewBg.addEventListener('error', () => { previewBg.hidden = true })

  const copy = h('button', {
    type: 'button',
    class: 'btn second m-room-btn',
    onclick: () => {
      const done = () => text(copyLabel, 'COPIED!')
      const byHand = () => {
        const tmp = h('input', { value: o.link, style: 'position:fixed;opacity:0' }) as HTMLInputElement
        document.body.appendChild(tmp)
        tmp.select()
        try { document.execCommand('copy'); done() } catch { /* noop */ }
        tmp.remove()
      }
      navigator.clipboard ? navigator.clipboard.writeText(o.link).then(done, byHand) : byHand()
    },
  }, icon(ICONS.copy, 'm-ico'), h('span', {}, 'COPY INVITE'))
  const copyLabel = copy.querySelector('span')!

  const qrSvg = h('div', { class: 'm-qr-box', role: 'img', 'aria-label': 'QR code of the invite link' })
  qrSvg.innerHTML = renderSVG(o.link, { border: 2, blackColor: '#17261f', whiteColor: '#f6eedd' })
  const qrPop = h('div', { class: 'slab m-qr-pop' },
    h('span', { class: 'm-qr-kicker' }, 'SCAN TO JOIN'),
    qrSvg,
    h('b', { class: 'm-qr-code' }, o.code))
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

  const summaryEl = h('span', { class: 'y-room-summary' }, rulesSummary(curMode, curRules))

  const maps = mapCardStrip(curMap, (m) => {
    curMap = m
    if (m !== 'shuffle') {
      previewBg.hidden = false
      previewBg.style.backgroundImage = `url("${MAP_PREVIEWS[m]}")`
      previewBg.src = mapSrc(m)
      lineup.setMap(m)
    }
    o.onMap(m)
  }, true)
  const rulesControl = rulesPanel(curRules, curMode, (r) => {
    curRules = r
    text(summaryEl, rulesSummary(curMode, curRules))
    o.onRules?.(r)
  }, { compact: true })
  const modes = modeCardStrip(curMode, (m) => {
    curMode = m
    rulesControl.showMode(m)
    text(summaryEl, rulesSummary(curMode, curRules))
    o.onMode(m)
  }, true)

  const countEl = h('span', { class: 'm-room-count' }, `0 / ${curRules.players}`)
  const hostBadge = h('span', { class: 'm-host-badge' }, icon(ICONS.lock, 'm-ico'), h('span', {}, 'HOST PICKS'))

  // Living 3D pedestal lineup across the open sky above the bottom dock!
  const lineupLabels = h('ul', { class: 'y-lineup-labels', 'aria-label': 'Players in room' })
  const lineupHost = h('div', { class: 'y-lineup-stage' }, lineupLabels)
  const lineup = new RoomLineup({
    host: lineupHost,
    mapId: initialMapId,
    onFallback: (active) => lineupHost.classList.toggle('is-fallback', active),
  })

  // Room mobile tab switcher so 667x375 / 844x390 keep lineup + code + PLAY clearly visible!
  let roomTab: MobileTab = 'map'
  const rTabDefs: [MobileTab, string][] = [['map', 'MAP'], ['mode', 'MODE'], ['rules', 'RULES']]
  const rSecMap = h('div', { class: 'y-rcfg-sec', 'data-rsec': 'map' }, maps.el)
  const rSecMode = h('div', { class: 'y-rcfg-sec', 'data-rsec': 'mode' }, modes.el)
  const rSecRules = h('div', { class: 'y-rcfg-sec', 'data-rsec': 'rules' }, rulesControl.el)
  const rTabBtns = rTabDefs.map(([id, label]) =>
    h('button', {
      type: 'button',
      class: 'y-mob-tab',
      'data-rtab': id,
      'aria-pressed': String(id === roomTab),
      onclick: () => { roomTab = id; syncRoomTabs() },
    }, label))
  const rTabsBar = h('div', { class: 'y-room-mtabs', role: 'group', 'aria-label': 'Room options' }, ...rTabBtns)
  const dock = h('div', { class: 'y-room-dock', 'data-rtab': roomTab },
    rTabsBar,
    h('div', { class: 'y-room-cfg' }, rSecMap, rSecMode, rSecRules),
    h('div', { class: 'y-room-actions' },
      button('LEAVE', o.onLeave, 'quiet y-room-leave'),
      button('PLAY', o.onPlay, 'primary y-room-play')))
  const syncRoomTabs = () => {
    dock.setAttribute('data-rtab', roomTab)
    rTabBtns.forEach((b, i) => {
      const on = rTabDefs[i][0] === roomTab
      b.classList.toggle('active', on)
      b.setAttribute('aria-pressed', String(on))
    })
  }
  syncRoomTabs()

  let shownKey = ''
  const el = h('section', { class: 'screen sheet y-room-screen' },
    previewBg,
    h('header', { class: 'y-room-top' },
      h('div', { class: 'y-room-id-card' },
        h('span', { class: 'm-room-kicker' }, 'ROOM'),
        h('b', { class: 'y-room-code' }, o.code)),
      h('div', { class: 'm-room-invite' },
        copy,
        o.share ? h('button', {
          type: 'button',
          class: 'btn m-room-btn',
          onclick: () => { navigator.share({ title: GAME_NAME, url: o.link }).catch(() => {}) },
        }, icon(ICONS.share, 'm-ico'), h('span', {}, 'SHARE')) : null,
        qrBtn),
      h('div', { class: 'y-room-status' },
        countEl,
        summaryEl,
        hostBadge)),
    lineupHost,
    dock,
    qrPop)

  return {
    el,
    update(mode: ModeId, map: MapPick, players: Player[], selfId: number, host: boolean, rules?: Rules) {
      curMode = mode
      if (map !== curMap) {
        curMap = map
        if (map !== 'shuffle') {
          previewBg.hidden = false
          previewBg.style.backgroundImage = `url("${MAP_PREVIEWS[map]}")`
          previewBg.src = mapSrc(map)
          lineup.setMap(map)
        }
      }
      if (rules) curRules = rules
      maps.show(map)
      modes.show(mode)
      rulesControl.showMode(mode)
      maps.lock(!host)
      modes.lock(!host)
      rulesControl.lock(!host)
      if (rules) rulesControl.show(rules)
      hostBadge.hidden = host

      const people = players.filter((p) => !p.bot)
      rulesControl.showHumans(Math.max(1, people.length))
      text(summaryEl, rulesSummary(curMode, curRules, Math.max(1, people.length)))

      const key = `${curRules.players}|` + people.map((p) => `${p.id}:${p.name}:${p.cls}:${p.team}`).join('|')
      if (key === shownKey) return
      shownKey = key
      const total = Math.max(people.length, curRules.players)
      text(countEl, `${people.length} / ${total} IN ROOM`)

      lineup.syncPlayers(people)

      const cards: HTMLElement[] = people.map((p) => {
        const pic = lineup.usingFallback
          ? h('span', { class: 'y-lp-portrait' }, (() => {
              const img = h('img', { src: portraitSrc(p.cls), alt: '', decoding: 'async' }) as HTMLImageElement
              img.addEventListener('error', () => { img.hidden = true })
              return img
            })())
          : null
        return h('li', { class: `y-lp-item${p.id === selfId ? ' is-me' : ''}` },
          pic,
          h('div', { class: 'y-lp-tag' },
            h('strong', {}, p.name),
            h('small', {}, p.id === selfId ? `${CLASSES[p.cls].name} · YOU` : CLASSES[p.cls].name)))
      })
      const botCount = Math.max(0, curRules.players - people.length)
      if (botCount > 0) {
        cards.push(h('li', { class: 'y-lp-item is-bots', 'aria-hidden': 'true' },
          h('div', { class: 'y-lp-tag is-bots-tag' },
            h('strong', {}, `+${botCount} ${botCount === 1 ? 'BOT' : 'BOTS'}`),
            h('small', {}, 'AUTO-FILL'))))
      }
      lineupLabels.replaceChildren(...cards)
    },
    dispose() {
      lineup.dispose()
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
        h('span', {}, `Class · ${CLASSES[o.cls].name}`)),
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

type SliderKey = 'sensitivity' | 'aimSensitivity' | 'assist' | 'buttonSize' | 'buttonOpacity' | 'volume'
type BoolKey = 'leftHanded' | 'vibrate' | 'gyro'
export type SettingRow =
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'slider'; key: SliderKey; label: string; min: number; max: number; step: number; format: (v: number) => string }
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'choice'; key: 'quality'; label: string; options: [Settings['quality'], string][] }
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'choice'; key: 'camera'; label: string; options: [Settings['camera'], string][] }
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'choice'; key: 'aimMode'; label: string; options: [ControlSettings['aimMode'], string][] }
  | { tab: SettingsTab; sub?: ControlsSubTab; kind: 'bool'; key: BoolKey; label: string; offLabel: string; onLabel: string }

const SETTING_ROWS: SettingRow[] = [
  { tab: 'controls', sub: 'keys', kind: 'slider', key: 'sensitivity', label: 'Look speed', min: 0.2, max: 3, step: 0.05, format: (v) => v.toFixed(2) },
  { tab: 'controls', sub: 'keys', kind: 'choice', key: 'aimMode', label: 'Aim mode', options: [['hold', 'Hold'], ['toggle', 'Toggle']] },
  { tab: 'controls', sub: 'keys', kind: 'slider', key: 'aimSensitivity', label: 'Aim speed', min: 0.2, max: 3, step: 0.05, format: (v) => v.toFixed(2) },
  { tab: 'controls', sub: 'keys', kind: 'slider', key: 'assist', label: 'Aim assist', min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'sensitivity', label: 'Look speed', min: 0.2, max: 3, step: 0.05, format: (v) => v.toFixed(2) },
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'aimSensitivity', label: 'Aim speed', min: 0.2, max: 3, step: 0.05, format: (v) => v.toFixed(2) },
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'assist', label: 'Aim assist', min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'buttonSize', label: 'Button size', min: 0.85, max: 1.3, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
  { tab: 'controls', sub: 'touch', kind: 'slider', key: 'buttonOpacity', label: 'Opacity', min: 0.35, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
  { tab: 'controls', sub: 'touch', kind: 'bool', key: 'leftHanded', label: 'Handedness', offLabel: 'Right', onLabel: 'Left' },
  { tab: 'controls', sub: 'touch', kind: 'bool', key: 'vibrate', label: 'Vibrate', offLabel: 'Off', onLabel: 'On' },
  { tab: 'controls', sub: 'touch', kind: 'bool', key: 'gyro', label: 'Gyro aim', offLabel: 'Off', onLabel: 'On' },
  { tab: 'video', kind: 'choice', key: 'quality', label: 'Quality', options: [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] },
  { tab: 'video', kind: 'choice', key: 'camera', label: 'Camera', options: [['third', 'Third person'], ['first', 'First person'], ['top', 'Top down']] },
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
    const r = Math.max(at.size / 2, name === 'fire' ? 32 : 25)
    const label = TOUCH_LABELS[name]
    const fs = name === 'fire' ? 22 : label.length >= 5 ? 16 : 17
    const textLen = label.length >= 5 ? ` textLength="${(r * 1.68).toFixed(1)}" lengthAdjust="spacingAndGlyphs"` : ''
    return `<g opacity="${opacity.toFixed(2)}">
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fillFor(name)}" stroke="#17261f" stroke-width="3"/>
      <text x="${cx.toFixed(1)}" y="${(cy + fs * 0.35).toFixed(1)}" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="${fs}" fill="#f6eedd"${textLen}>${label}</text>
    </g>`
  }).join('')

  const camX = lefty ? 42 : W - 42
  const camY = 82
  const stickX = lefty ? W - 156 : 156
  const stickY = 260
  const stickR = 66 * scale

  const wrap = h('div', { class: 'm-diagram m-touch-diagram', 'aria-label': 'Live phone touch layout' })
  wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-hidden="true">
    <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="20" fill="#e5d7bd" stroke="#17261f" stroke-width="5"/>
    <text x="${lefty ? 260 : W - 260}" y="46" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="19" fill="#5b4b38" letter-spacing="1">DRAG TO LOOK</text>
    <g opacity="${opacity.toFixed(2)}">
      <circle cx="${stickX}" cy="${stickY}" r="${stickR.toFixed(1)}" fill="#17261f" fill-opacity=".16" stroke="#17261f" stroke-width="3" stroke-dasharray="8 6"/>
      <circle cx="${stickX}" cy="${stickY}" r="27" fill="#f6eedd" stroke="#17261f" stroke-width="3"/>
      <circle cx="${stickX}" cy="${(stickY - stickR * 1.38).toFixed(1)}" r="15" fill="#17261f" fill-opacity=".28" stroke="#17261f" stroke-width="2.5"/>
      <text x="${stickX}" y="${(stickY + stickR + 26).toFixed(1)}" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="19" fill="#5b4b38">MOVE</text>
      <circle cx="${camX}" cy="${camY}" r="27" fill="#3c7871" stroke="#17261f" stroke-width="3"/>
      <text x="${camX}" y="${camY + 6}" text-anchor="middle" font-family="Shoulders,sans-serif" font-weight="800" font-size="16" fill="#f6eedd">CAM</text>
    </g>
    ${circles}
  </svg>`
  return wrap
}

function clashOwner(keys: Keys, id: ActionId): string | null {
  const wanted = keys[id] ?? ACTIONS.find((a) => a.id === id)!.key
  const owner = bindings(keys).get(wanted)
  if (!owner || owner === id) return null
  return ACTIONS.find((a) => a.id === owner)?.label ?? owner
}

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
        const keyText = active ? 'Press...' : keyLabel(bound)
        return h('button', {
          type: 'button',
          class: `m-key-tile${active ? ' is-listening' : ''}${taker ? ' is-clash' : ''}${custom ? ' is-custom' : ''}`,
          'data-action': id,
          title: taker ? `${def.label}: taken by ${taker}` : `${def.label}: click to rebind`,
          onclick: () => startListening(id),
        },
        h('kbd', { class: 'm-cap' }, keyText),
        h('span', { class: 'm-key-lbl' }, def.label),
        taker ? h('em', { class: 'm-clash-tag' }, `-> ${taker}`) : null)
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
