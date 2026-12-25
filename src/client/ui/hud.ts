// Everything shown during a match: minimap, ammo + gun slots, key strip, cooldowns, hook marker,
// scope, chaos banner, feed + shouts, speed streaks, death screen with portraits, scoreboard and results.
import { CHAOS, CHAOS_NAMES, CLASSES, HOOK, RESPAWN_SECONDS, WEAPONS, goalOf, MODES } from '../../shared/constants.ts'
import { getMap } from '../../shared/maps.ts'
import { RULES } from '../../shared/modes/index.ts'
import { FINAL_STEP, GUN_ORDER } from '../../shared/modes/gungame.ts'
import { INFECTED_TEAM, SURVIVOR_TEAM } from '../../shared/modes/infection.ts'
import type { ClassId, GameEvent, PickupKind, Player, Snapshot, WeaponId } from '../../shared/types.ts'
import { boundKey, keyLabel, type Keys } from '../input/keys.ts'
import { swings } from '../../shared/trigger.ts'
import type { CameraMode, CameraState } from '../render/api.ts'
import { artImg } from './art.ts'
import { createAwardTracker, type Award } from './awards.ts'
import { createKillTracker, type KillWeapon } from './banter.ts'
import { add, h, text } from './dom.ts'
import { pickupInReach } from '../../shared/guns.ts'
import { createScope } from './scope.ts'
import { CHAOS_SLAM_MS, CLASS_IDS, GADGET_NAMES, BONK_NAMES, WEAPON_NAMES, bearing, buggyHint, clock, markers, pickHint, ranked, speedStreakIntensity, teamName, verdict } from './logic.ts'
import { createMinimap } from './minimap.ts'
import { createMission } from './mission.ts'

const FEED_MS = 5500
const SHOUT_MS = 4000
const CD_R = 24
const CD_C = 2 * Math.PI * CD_R
const KEY_FADE_USES = 3
const USE_PICKUP_REACH = 4.6

type KeyId = 'aim' | 'melee' | 'hook' | 'ability' | 'use' | 'camera' | 'map'
const KEY_IDS: KeyId[] = ['aim', 'melee', 'hook', 'ability', 'use', 'camera', 'map']

const PICKUP_NAMES: Record<PickupKind, string> = { health: 'Health', ...WEAPON_NAMES }

const CAUSE_LABELS: Record<KillWeapon, string> = {
  rifle: 'Rifle', shotgun: 'Shotgun', sniper: 'Sniper', rocket: 'Rocket launcher',
  smg: 'SMG', lmg: 'Machine gun', burst: 'Burst rifle', pistol: 'Pistol',
  duck: 'Duck launcher', blower: 'Air cannon', buggy: 'Buggy', zone: 'The zone',
  fall: 'A long drop', lava: 'Lava', bomb: 'Party bomb', turret: 'Turret',
  claws: 'Claws', bonk: 'Bonk', foe: 'Wind-up ducks', ball: 'Giant duck',
}

function deathSummary(weapon: KillWeapon, by: number | null, self: number, view: Snapshot | null, nameOf: (id: number) => string): { killer: string; cause: string } {
  if (by !== null && by !== self) return { killer: nameOf(by), cause: CAUSE_LABELS[weapon] }
  if (weapon === 'fall') {
    const me = view?.players.find((p) => p.id === self)
    const waterY = view ? getMap(view.mapId).waterY : -1
    return { killer: me && me.pos.y <= waterY + 1.5 ? 'The sea' : 'A long drop', cause: '' }
  }
  if (weapon === 'lava') return { killer: 'Lava', cause: '' }
  if (weapon === 'zone') return { killer: 'The zone', cause: '' }
  if (by === self) {
    if (weapon === 'rocket') return { killer: 'Your own rocket', cause: '' }
    if (weapon === 'duck') return { killer: 'Your own duck', cause: '' }
    if (weapon === 'bomb') return { killer: 'Your own party bomb', cause: '' }
    if (weapon === 'buggy') return { killer: 'Your own buggy', cause: '' }
    return { killer: `Your own ${CAUSE_LABELS[weapon].toLowerCase()}`, cause: '' }
  }
  if (weapon === 'ball') return { killer: 'Giant duck', cause: '' }
  if (weapon === 'foe') return { killer: 'Wind-up ducks', cause: '' }
  if (weapon === 'buggy') return { killer: 'A buggy', cause: '' }
  if (weapon === 'bomb') return { killer: 'Party bomb', cause: '' }
  if (weapon === 'turret') return { killer: 'Turret', cause: '' }
  return { killer: CAUSE_LABELS[weapon], cause: '' }
}

/** Crisp side-profile silhouettes for all 11 weapons (viewBox 0 0 64 24). */
const GUN_PATHS: Record<WeaponId, string> = {
  rifle: '<path d="M4 11h14l2-2h26v2h14v2H48v2h-6v4h-3l-1-4h-8l-2 5h-4l1-5h-7l-4 3H4v-2l3-2-3-1z"/><rect x="28" y="6.5" width="7" height="2" rx=".5"/>',
  smg: '<path d="M12 9h28v3h10v2H40v2h-4l-1 5h-4l1-5h-5l-2 4h-4l1-4h-4l-6 2v-3l4-2v-4z"/>',
  shotgun: '<path d="M3 12h12l2-2h43v2.5H46v1.5H30l-2 1H18l-10 3H3v-2.5l5-1.5H3z"/><rect x="31" y="13.5" width="10" height="2.4" rx=".5"/>',
  lmg: '<path d="M3 10h14l2-2h22v2h19v2H45v3h-6v5H27v-5h-6l-2 4h-4l1-4h-5l-5 2H3v-2l4-1.5-4-1.5z"/><rect x="24" y="6" width="12" height="2.2" rx=".5"/>',
  burst: '<path d="M4 11h12l2-2.5h22l1 2.5h19v2H44v2h-4l-1 4h-3l1-4h-8l-2 4.5h-4l1-4.5h-6l-6 3H4v-2.5l4-1.5-4-1.5z"/><path d="M23 5.5h11v2.5H23z"/>',
  sniper: '<path d="M2 12h13l3-2h18v1h26v1.8H40v2H27l-2 4h-4l1-4h-6L7 18H2v-2.2l5-1.6-5-1.2z"/><path d="M22 6.5h16v2.2h-4v1.3h-2V8.7h-4v1.3h-2V8.7h-4z"/>',
  pistol: '<path d="M18 7h26v4.5h-5l-1 2.5H28l-2 6h-6l2-7.5-4-1V7z"/><rect x="24" y="5.2" width="12" height="1.8" rx=".4"/>',
  rocket: '<path d="M4 8.5h44l6-1.5v10l-6-1.5H4V8.5z"/><rect x="52" y="9" width="7" height="6" rx="2"/><rect x="18" y="15.5" width="4" height="5.5"/><rect x="33" y="15.5" width="4" height="4.5"/><rect x="2" y="7" width="3" height="10"/>',
  duck: '<path d="M5 10h24l3-3h18v3h8v4h-8v2H32l-2 4h-4l1-4h-6l-1 3H16l-1-3H5v-6z"/><circle cx="48" cy="11" r="3.4"/>',
  blower: '<path d="M5 10h26l20-4v12l-20-4H5v-4z"/><rect x="16" y="14" width="4" height="6"/><rect x="28" y="14" width="3.5" height="5"/><rect x="51" y="5" width="3" height="14" rx="1"/>',
  claws: '<path d="M12 18L30 5l-6 13zM24 19L46 4l-9 15zM38 19L57 7l-7 12z"/>',
  bonk: '<circle cx="46" cy="12" r="9"/><path d="M6 10.5h32v3H6z"/>',
}

function gunSvg(id: WeaponId): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  s.setAttribute('viewBox', '0 0 64 24')
  s.setAttribute('fill', 'currentColor')
  s.innerHTML = GUN_PATHS[id]
  return s
}

/** The gun as it looks in the game. */
function gunPic(id: WeaponId, cls: string, who: ClassId = 'trooper'): HTMLElement {
  const el = h('span', { class: `gun-pic ${cls}`, 'aria-hidden': 'true' })
  setGun(el, id, who)
  return el
}

/** `who` holds it: the silly thing is another one for each class. */
function setGun(el: HTMLElement, id: WeaponId, who: ClassId = 'trooper') {
  const name = id === 'bonk' ? `bonk_${who}` : id
  if (el.dataset.gun === name) return
  el.dataset.gun = name
  el.replaceChildren(artImg(`gun-${name}`, 'gun-img', () => gunSvg(id)))
}

/** Compact silhouettes for non-weapon kill causes (viewBox 0 0 24 24). */
const CAUSE_ICONS: Partial<Record<KillWeapon, string>> = {
  bomb: '<circle cx="12" cy="14" r="6.5"/><path d="M12 7.5V4.5M14.5 5l2-2M9.5 5l-2-2" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>',
  turret: '<rect x="6" y="7" width="12" height="6" rx="1.5"/><path d="M18 9h4v2h-4zM12 13v3M12 16l-5 5M12 16l5 5M12 16v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  buggy: '<path d="M4 13l2-5h11l3 5v4H4z"/><circle cx="8" cy="17.5" r="2.2"/><circle cx="16.5" cy="17.5" r="2.2"/>',
  zone: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="4 3"/><circle cx="12" cy="12" r="2.4"/>',
  fall: '<path d="M12 4v12M7 12l5 5 5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  lava: '<path d="M12 3c2 4 6 6.5 6 11a6 6 0 1 1-12 0c0-3 2-5.5 3.5-7 0 2 1 3 2 3.5-.3-2.5.5-5.5.5-7.5z"/>',
  ball: '<circle cx="12" cy="13" r="6.5"/><circle cx="17" cy="9" r="3.5"/><path d="M20 9.5l3 1-3 1z"/>',
  foe: '<circle cx="9" cy="12" r="4"/><circle cx="16.5" cy="13.5" r="3.2"/><path d="M19.5 13.5l2.5.7-2.5.8z"/>',
}

/** Never runs out. */
const ENDLESS = '<svg class="ammo-inf" viewBox="0 0 32 16" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" role="img" aria-label="Endless"><path d="M16 8c-3-4.6-5.6-5.6-8-5.6a5.6 5.6 0 0 0 0 11.2c2.4 0 5-1 8-5.6s5.6-5.6 8-5.6a5.6 5.6 0 0 1 0 11.2c-2.4 0-5-1-8-5.6z"/></svg>'
function endlessOr(el: HTMLElement, n: number | undefined) {
  const want = n === undefined ? 'inf' : String(n)
  if (el.dataset.n === want) return
  el.dataset.n = want
  if (n === undefined) el.innerHTML = ENDLESS
  else el.textContent = want
}

function killIcon(id: KillWeapon, cls = 'feed-ico', who?: ClassId): Node {
  if (id in GUN_PATHS) return gunPic(id as WeaponId, `${cls} is-gun`, who)
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  s.setAttribute('viewBox', '0 0 24 24')
  s.setAttribute('class', `${cls} is-sym`)
  s.innerHTML = CAUSE_ICONS[id] ?? CAUSE_ICONS.fall!
  s.setAttribute('aria-hidden', 'true')
  s.setAttribute('fill', 'currentColor')
  return s
}

const classArt = (id: ClassId, cls: string) => artImg(`class-${id}`, cls, `portraits/${id}.webp`)

function readKeyUses(): Record<KeyId, number> {
  const out: Record<KeyId, number> = { aim: 0, melee: 0, hook: 0, ability: 0, use: 0, camera: 0, map: 0 }
  try {
    const raw = JSON.parse(localStorage.getItem('hud:keys') ?? '{}')
    for (const k of KEY_IDS) {
      if (typeof raw?.[k] === 'number' && Number.isFinite(raw[k])) out[k] = Math.max(0, Math.min(KEY_FADE_USES, raw[k]))
    }
  } catch { /* ignore refused storage */ }
  return out
}

function writeKeyUses(uses: Record<KeyId, number>) {
  try { localStorage.setItem('hud:keys', JSON.stringify(uses)) } catch { /* ignore */ }
}

function readHintFlag(key: string): boolean {
  try { return localStorage.getItem(key) === '1' } catch { return false }
}

function writeHintFlag(key: string) {
  try { localStorage.setItem(key, '1') } catch { /* ignore */ }
}

export interface HudOptions {
  touch: boolean
  /** Milliseconds. */
  now?: () => number
  /** Active key bindings from settings.keys. */
  keys?: Keys
  /** Active input device, for keycap / gamepad labels. */
  device?: 'mouse' | 'touch' | 'pad'
  onPause(): void
  onScores(): void
  onPickClass?(cls: ClassId): void
  onPickSlot?(slot: 1 | 2 | 3 | 4): void
  /** Host only: start the next match now instead of waiting for it. */
  onPlayAgain?(): void
  hints?: { grapple: boolean; ability: boolean }
  onHintUsed?(kind: 'grapple' | 'ability'): void
}

/** Everyone, best first, each with a face: one column a team, or one list. */
function table(s: Snapshot, selfId: number) {
  // Ducks keep no score.
  const isMission = s.mode === 'missions'
  const teams = MODES[s.mode].teams && !isMission
  const scoreLabel = s.mode === 'gungame' ? 'Step' : 'Score'
  const title = (t: 1 | 2) => s.mode === 'infection'
    ? [h('span', {}, t === 1 ? 'Infected' : 'Survivors')]
    : [h('span', {}, teamName(t)), h('b', {}, String(s.teamScores[t]))]
  const rows = (players: Player[]) => ranked(players).map((p) => h('tr', { class: p.id === selfId ? 'me' : '' },
    h('th', { scope: 'row' }, h('span', { class: 'face' }, classArt(p.cls, 'face-img')), h('span', { class: 'who-name' }, p.name, p.bot && h('small', {}, ' bot'))),
    !isMission && h('td', { class: 'sc' }, String(p.score)), h('td', {}, String(p.kills)), h('td', {}, String(p.deaths))))
  const one = (head: Node[], players: Player[], cls: string) => h('table', { class: cls },
    h('thead', {}, h('tr', {}, h('th', {}, h('div', { class: 'th-title' }, ...head)), !isMission && h('td', {}, scoreLabel), h('td', {}, 'Kills'), h('td', {}, 'Deaths'))),
    h('tbody', {}, ...rows(players)))
  if (teams) return h('div', { class: 'tables' }, ...([1, 2] as const).map((t) => one(title(t), s.players.filter((p) => p.team === t), `team${t}`)))
  // One long list would not fit a phone: the second half stands beside the first.
  const all = ranked(s.players), half = all.length > 4 ? Math.ceil(all.length / 2) : all.length
  const head = () => [h('span', {}, isMission ? 'Friends' : 'Player')]
  return h('div', { class: 'tables' }, ...[all.slice(0, half), all.slice(half)].filter((c) => c.length).map((c) => one(head(), c, isMission ? 'team1' : 'solo')))
}

/** What there is to play for, said once as a match starts. */
function goalLine(s: Snapshot): string {
  const { target } = goalOf(s.mode, s.length)
  switch (s.mode) {
    case 'ffa': return `First to ${target}`
    case 'tdm': return `First team to ${target}`
    case 'koth': return 'Hold the hill'
    case 'ctf': return 'Take their flag, keep yours'
    case 'zone': return 'One life. Stay inside the ring'
    case 'gungame': return 'A new gun with every kill'
    case 'infection': return 'Do not get caught'
    case 'duckball': return 'Shove the duck home'
    default: return ''
  }
}

const statsKey = (s: Snapshot) => `${s.mode}|${s.teamScores}|${s.players.map((p) => `${p.id}.${p.cls}.${p.score}.${p.kills}.${p.deaths}`)}`

function cdSlot(keycap: string, label: string, cls: string) {
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  ring.setAttribute('viewBox', '0 0 60 60')
  ring.setAttribute('class', 'cd-svg')
  ring.setAttribute('aria-hidden', 'true')
  const track = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  track.setAttribute('cx', '30'); track.setAttribute('cy', '30'); track.setAttribute('r', String(CD_R))
  track.setAttribute('class', 'cd-track')
  const fill = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  fill.setAttribute('cx', '30'); fill.setAttribute('cy', '30'); fill.setAttribute('r', String(CD_R))
  fill.setAttribute('class', 'cd-fill')
  fill.setAttribute('stroke-dasharray', CD_C.toFixed(2))
  fill.setAttribute('stroke-dashoffset', '0')
  ring.appendChild(track)
  ring.appendChild(fill)
  const keyEl = h('em', { class: 'cd-key' }, keycap)
  const numEl = h('b', { class: 'cd-sec' })
  const lblEl = h('span', { class: 'cd-lbl' }, label)
  const art = h('span', { class: 'cd-art', 'aria-hidden': 'true' })
  const el = h('div', { class: `cd-slot ${cls}` },
    h('div', { class: 'cd-dial' }, art, ring, keyEl, numEl),
    lblEl)
  let shownArt = ''
  let wasCooling = false
  let pulseUntil = -1e9
  return {
    el,
    /** The ability as it looks, behind the key. */
    setArt(name: string) {
      if (name === shownArt) return
      shownArt = name
      el.classList.add('has-art')
      art.replaceChildren(artImg(name, 'cd-img', () => { el.classList.remove('has-art'); return document.createTextNode('') }))
    },
    setKey(k: string) {
      text(keyEl, k)
      keyEl.classList.toggle('wide', k.length >= 2)
    },
    update(wait: number, max: number, t: number, nextLabel?: string) {
      const cooling = wait > 0.05 && max > 0
      if (wasCooling && !cooling) pulseUntil = t + 420
      wasCooling = cooling
      el.classList.toggle('cooling', cooling)
      el.classList.toggle('just-ready', !cooling && t < pulseUntil)
      const frac = cooling ? Math.max(0, Math.min(1, 1 - wait / max)) : 1
      fill.setAttribute('stroke-dashoffset', (CD_C * (1 - frac)).toFixed(2))
      text(numEl, cooling ? (wait >= 1 ? String(Math.ceil(wait)) : wait.toFixed(1)) : '')
      numEl.hidden = !cooling
      keyEl.hidden = cooling
      if (nextLabel) text(lblEl, nextLabel)
    },
  }
}

function buildSpeedLines(): HTMLElement {
  const streaks = Array.from({ length: 20 }, (_, i) => {
    const side = i < 10 ? 'l' : 'r'
    const idx = i % 10
    const top = 6 + idx * 9.5 + (idx % 2) * 2
    const tilt = ((idx - 4.5) * 3.4) * (side === 'l' ? -1 : 1)
    const len = 56 + (idx % 3) * 24
    const delay = (idx * 0.036).toFixed(3)
    const el = h('i', { class: `sl sl-${side}` })
    el.style.top = `${top}%`
    el.style.setProperty('--tilt', `${tilt}deg`)
    el.style.setProperty('--len', `${len}px`)
    el.style.setProperty('--d', `${delay}s`)
    return el
  })
  return h('div', { class: 'speed-lines', 'aria-hidden': 'true' }, ...streaks)
}

function nearPickupHint(s: Snapshot, me: Player): { kind: PickupKind; dist: number } | null {
  if (!me.alive || me.vehicle !== null) return null
  let best: { kind: PickupKind; dist: number } | null = null
  for (const p of s.pickups) {
    if (!p.available) continue
    const d = Math.hypot(p.pos.x - me.pos.x, p.pos.y - me.pos.y, p.pos.z - me.pos.z)
    if (d <= USE_PICKUP_REACH && (!best || d < best.dist)) best = { kind: p.kind, dist: d }
  }
  return best
}

export function createHud(o: HudOptions) {
  const now = o.now ?? (() => performance.now())
  const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const div = (cls: string, ...c: (Node | string)[]) => h('div', { class: cls }, ...c)

  const speedLines = buildSpeedLines()
  const timer = div('timer'), score = div('score'), ping = div('ping')
  const marks = div('marks'), banner = div('banner')
  const hint = div('hint')
  const startName = h('strong'), startGoal = h('span')
  const roundStart = div('round-start', startName, startGoal)

  // Minimap (top-left on both devices, enlarges to half-screen north-up on M or tap).
  const keyUses = readKeyUses()
  const minimap = createMinimap({
    touch: o.touch,
    now,
    onToggle: () => bumpKey('map'),
  })

  // Shout lines ride with the kill feed so the centre aiming lane stays clean.
  const shout = div('shout')
  const feed = div('feed')
  const feedWrap = div('feed-wrap', feed, shout)

  // Chaos: large slam banner for 2 s, then docks into a slim strip right beside the timer.
  const chaosDockName = h('strong'), chaosDockTime = h('b'), chaosDockFill = h('i')
  const chaosDock = div('chaos-dock',
    div('chaos-dock-row', chaosDockName, chaosDockTime),
    div('chaos-dock-bar', chaosDockFill))

  const chaosSlamName = h('strong'), chaosSlamLine = h('span'), chaosSlamTime = h('b'), chaosSlamFill = h('i')
  const chaosSlam = div('chaos-slam',
    div('chaos-top', h('em', {}, 'Chaos'), chaosSlamTime),
    chaosSlamName,
    chaosSlamLine,
    div('chaos-bar', chaosSlamFill))

  const topRow = div('top-row', timer, chaosDock)
  const mission = createMission()
  const top = div('top', topRow, score, mission.el)

  // Duck ball: arrow towards the giant duck.
  const duckArrowDist = h('b', {}, '0 m')
  const duckArrow = div('duck-arrow', h('i', { class: 'da-ico' }), h('span', {}, 'Duck'), duckArrowDist)
  duckArrow.hidden = true

  // The view through a scope
  const scope = createScope()

  const lowHpVignette = div('low-hp-vignette')
  lowHpVignette.setAttribute('aria-hidden', 'true')

  // Hook target marker (where the grapple hook will bite when in reach).
  const hookTarget = div('hook-target',
    h('i', { class: 'ht-tl' }), h('i', { class: 'ht-tr' }),
    h('i', { class: 'ht-bl' }), h('i', { class: 'ht-br' }),
    h('b', { class: 'ht-dot' }))
  hookTarget.hidden = true

  // Lower-left: quiet health bar with draining damage trail + compact Hook & Ability dials beside it.
  const clsLabel = h('span', { class: 'cls-tag' })
  const hp = h('b'), hpGhost = h('i', { class: 'hp-ghost' }), hpFill = h('i', { class: 'hp-fill' })
  const hpBar = div('bar', hpGhost, hpFill)
  const face = h('span', { class: 'face vit-face', 'aria-hidden': 'true' })
  const health = div('health', clsLabel, div('hp-row', hp, hpBar))

  const hookSlot = cdSlot('E', 'Hook', 'hook')
  const abilitySlot = cdSlot('Q', 'Ability', 'ability')
  const cooldowns = div('cooldowns', hookSlot.el, abilitySlot.el)
  const vitals = div('vitals', face, health, cooldowns)

  // Bottom-right (desktop) / compact bar bottom-center (phone): weapon slots 1 2 3 + ammo block.
  const slotEls = ([0, 1, 2, 3] as const).map((idx) => {
    const pic = gunPic('rifle', 'slot-ico')
    const key = h('kbd', { class: 'slot-k' }, String(idx + 1))
    const btn = h('button', {
      type: 'button',
      class: 'w-slot',
      onclick: () => o.onPickSlot?.((idx + 1) as 1 | 2 | 3 | 4),
    }, !o.touch && key, pic)
    return { btn, pic, key }
  })
  const slotsWrap = div('w-slots', ...slotEls.map((s) => s.btn))

  const ammoGun = gunPic('rifle', 'ammo-ico')
  const weapon = h('span', { class: 'ammo-name' })
  const rBadge = h('kbd', { class: 'ammo-r' }, o.touch ? 'RELOAD' : 'R')
  const rounds = h('b', { class: 'ammo-cur' })
  const mag = h('small', { class: 'ammo-mag' })
  const noAmmo = div('ammo-none')
  const pipStrip = div('ammo-pips')
  const ammoReloadFill = h('i')
  const ammoReloadBar = div('ammo-rbar', ammoReloadFill)
  const ammoCard = div('ammo-card',
    div('ammo-top', ammoGun, weapon, rBadge),
    div('ammo-num-row', rounds, mag),
    noAmmo,
    pipStrip,
    ammoReloadBar)
  const ammoWrap = div('ammo-wrap', slotsWrap, ammoCard)

  // Slim key strip on laptop: follows remapped keys and gamepad buttons when device === 'pad'.
  const ksItems: Record<KeyId, { el: HTMLElement; kbd: HTMLElement; lbl: HTMLElement }> = {} as Record<KeyId, { el: HTMLElement; kbd: HTMLElement; lbl: HTMLElement }>
  const keyDefs: [KeyId, string, string][] = [
    ['aim', 'RMB', 'Aim'],
    ['melee', 'T', 'Bonk'],
    ['hook', 'E', 'Hook'],
    ['ability', 'Q', 'Ability'],
    ['use', 'F', 'Use'],
    ['camera', 'V', 'Camera'],
    ['map', 'M', 'Map'],
  ]
  const keyStrip = div('key-strip', ...keyDefs.map(([id, k, label]) => {
    const kbd = h('kbd', {}, k)
    const lbl = h('span', {}, label)
    const item = div('ks-it', kbd, lbl)
    ksItems[id] = { el: item, kbd, lbl }
    return item
  }))

  // Active gadget health bar for your own gadget(s).
  const gadgets = div('gadgets')

  // Death screen below middle: killer + weapon icon, circular back-in ring, and 6 one-tap class cards.
  const downWho = h('div', { class: 'down-who' })
  const downKiller = h('strong', { class: 'down-killer' })
  const downIconSlot = h('span', { class: 'down-wico' })
  const downCause = h('span', { class: 'down-cause' })
  const downShout = h('p', { class: 'down-shout' })
  add(downWho, downIconSlot, div('down-meta', h('em', { class: 'down-by' }, 'Taken out by'), downKiller, downCause, downShout))

  const DR_R = 20
  const DR_C = 2 * Math.PI * DR_R
  const downRingSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  downRingSvg.setAttribute('viewBox', '0 0 48 48')
  downRingSvg.setAttribute('class', 'dr-svg')
  downRingSvg.setAttribute('aria-hidden', 'true')
  const drTrack = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  drTrack.setAttribute('cx', '24'); drTrack.setAttribute('cy', '24'); drTrack.setAttribute('r', String(DR_R))
  drTrack.setAttribute('class', 'dr-track')
  const drFill = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  drFill.setAttribute('cx', '24'); drFill.setAttribute('cy', '24'); drFill.setAttribute('r', String(DR_R))
  drFill.setAttribute('class', 'dr-fill')
  drFill.setAttribute('stroke-dasharray', DR_C.toFixed(2))
  drFill.setAttribute('stroke-dashoffset', '0')
  downRingSvg.appendChild(drTrack)
  downRingSvg.appendChild(drFill)
  const downNum = h('b', { class: 'dr-num' }, '3')
  const downRing = div('down-ring', downRingSvg, downNum)
  const downText = h('div', { class: 'down-text' })

  const respawnTags: HTMLElement[] = []
  const respawnButtons = CLASS_IDS.map((id, n) => {
    const tag = h('em', { class: 'rc-tag', hidden: true })
    respawnTags.push(tag)
    return h('button', {
      type: 'button',
      class: 'respawn-cls',
      onclick: () => { pendingClass = id; o.onPickClass?.(id); syncRespawnCls(lastActiveClass) },
    },
    classArt(id, 'rc-img'),
    !o.touch && h('kbd', { class: 'rc-k' }, String(n + 1)),
    tag,
    h('span', { class: 'rc-name' }, CLASSES[id].name))
  })
  const respawnPick = div('respawn-pick',
    h('span', { class: 'respawn-lbl' }, 'Switch class'),
    div('respawn-row', ...respawnButtons))
  const down = div('down', div('down-head', downWho, div('down-timer', downRing, downText)), respawnPick)

  const board = div('board'), results = div('results')
  const tools = div('tools',
    h('button', { type: 'button', class: 'btn', onclick: o.onScores }, 'Scores'),
    h('button', { type: 'button', class: 'btn', onclick: o.onPause }, 'Menu'))

  const el = h('section', { class: 'hud' },
    roundStart, speedLines, scope.el, lowHpVignette, minimap.el, ping, top, marks, duckArrow, chaosSlam, banner, feedWrap,
    hookTarget, hint, gadgets, vitals, ammoWrap, keyStrip,
    down, tools, board, results)

  const kills = createKillTracker(now)
  let usable = false
  const awards = createAwardTracker()
  let usedGrapple = o.hints?.grapple ?? false
  let usedAbility = o.hints?.ability ?? false
  let usedCamera = readHintFlag('hud:hint:camera')
  let playElapsed = 0
  let teachAt = { grapple: -1, ability: -1, camera: -1 }
  let hpGhostPct = 100
  let hpGhostHold = 0
  let lastHpPct = 100
  let pendingClass: ClassId | null = null
  let fixedAwards: Award[] | null = null
  let scopeDistance: number | null = null
  let forcedChaosAge: number | null = null
  let forcedSpeed: number | null = null
  let chaosKindShown: string | null = null
  let chaosStartedAt = -1e9
  let paused = false
  let curKeys: Keys = o.keys ?? {}, bonkK = ''
  let curDevice: 'mouse' | 'touch' | 'pad' = o.device ?? (o.touch ? 'touch' : 'mouse')
  let lastActiveClass: ClassId | undefined
  let lastBindKey = ''

  let view: Snapshot | null = null
  let selfId = -1
  let lastFrame = now()
  let lastPhase: Snapshot['phase'] | null = null
  let lastCamMode: CameraMode | null = null
  let lastAiming = false
  let lastHookOn = false
  let lastAbilityCooling = false
  let lastVehicle: number | null = null
  let held = false, toggled = false
  let boardAt = -1e9
  let bannerAt = -1e9, shoutAt = -1e9, dryAt = -1e9, diedAt: number | null = null
  let lastDeath: { killer: string; cause: string; weapon: KillWeapon; cls?: ClassId; shout: string | null } | null = null
  let resultsEndLeft = 10
  let markKey = ''
  let boardKey = '', resultsKey = ''
  let startAt = -1e9, started = false
  const nextFill = h('i'), nextText = h('span')
  let lastMissionH = -1
  let gadgetKey = ''
  let pipMag = -1
  let pipLeft = -1
  let slotKey = ''
  let smoothSpeed = 0
  let hookTx: number | null = null
  let hookTy: number | null = null
  const lines: { el: HTMLElement; at: number }[] = []
  const name = (id: number) => id === selfId ? 'You' : view?.players.find((p) => p.id === id)?.name ?? 'Someone'
  const show = (e: HTMLElement, on: boolean) => { if (e.hidden === on) e.hidden = !on }
  for (const e of [roundStart, board, results, down, hint, chaosSlam, chaosDock, shout, gadgets, rBadge, ammoReloadBar, noAmmo]) e.hidden = true

  function bumpKey(id: KeyId) {
    if (keyUses[id] >= KEY_FADE_USES) return
    keyUses[id]++
    writeKeyUses(keyUses)
  }

  function markUsed(kind: 'grapple' | 'ability') {
    if (kind === 'grapple' && !usedGrapple) { usedGrapple = true; o.onHintUsed?.('grapple') }
    if (kind === 'ability' && !usedAbility) { usedAbility = true; o.onHintUsed?.('ability') }
  }

  // M toggles enlarged north-up minimap without pausing; cleaned up automatically if HUD leaves DOM.
  const onKeyDown = (e: KeyboardEvent) => {
    if (!el.isConnected) { removeEventListener('keydown', onKeyDown); return }
    if (e.code !== 'KeyM' || e.repeat) return
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return
    if (el.closest('.idle')) return
    minimap.toggle()
  }
  addEventListener('keydown', onKeyDown)

  function applyBindings() {
    const pad = curDevice === 'pad'
    const bindKey = `${curDevice}|${JSON.stringify(curKeys)}`
    if (bindKey === lastBindKey) return
    lastBindKey = bindKey
    const aimK = pad ? 'LT' : curKeys.aim ? keyLabel(boundKey(curKeys, 'aim')) : 'RMB'
    const hookK = pad ? 'LB' : keyLabel(boundKey(curKeys, 'hook'))
    const abK = pad ? 'RB' : keyLabel(boundKey(curKeys, 'ability'))
    const useK = pad ? 'X' : keyLabel(boundKey(curKeys, 'use'))
    const relK = pad ? 'X' : keyLabel(boundKey(curKeys, 'reload'))
    bonkK = o.touch && !pad ? 'Bonk' : pad ? 'R3' : keyLabel(boundKey(curKeys, 'melee'))
    const camK = keyLabel(boundKey(curKeys, 'camera'))
    text(ksItems.aim.kbd, aimK)
    text(ksItems.melee.kbd, bonkK)
    text(ksItems.hook.kbd, hookK)
    text(ksItems.ability.kbd, abK)
    text(ksItems.use.kbd, useK)
    text(ksItems.camera.kbd, camK)
    text(ksItems.map.kbd, 'M')
    hookSlot.setKey(hookK)
    abilitySlot.setKey(abK)
    text(rBadge, o.touch && !pad ? 'RELOAD' : relK)
    const slotLabels = pad
      ? ['◀', '▲', '▶', '▶']
      : [keyLabel(boundKey(curKeys, 'gun1')), keyLabel(boundKey(curKeys, 'gun2')), keyLabel(boundKey(curKeys, 'gun3')), keyLabel(boundKey(curKeys, 'gun4'))]
    slotEls.forEach((s, i) => text(s.key, slotLabels[i]))
  }
  applyBindings()

  function syncRespawnCls(active?: ClassId) {
    if (active) lastActiveClass = active
    const cur = active ?? lastActiveClass
    const queued = pendingClass && pendingClass !== cur ? pendingClass : null
    respawnButtons.forEach((btn, i) => {
      const id = CLASS_IDS[i]
      const isNow = id === cur
      const isNext = id === queued
      btn.classList.toggle('active', isNow)
      btn.classList.toggle('current', isNow)
      btn.classList.toggle('next', isNext)
      btn.setAttribute('aria-pressed', String(isNext || (isNow && !queued)))
      const tag = respawnTags[i]
      if (isNext) {
        tag.hidden = false
        tag.className = 'rc-tag is-next'
        text(tag, 'NEXT')
      } else if (isNow) {
        tag.hidden = false
        tag.className = 'rc-tag is-now'
        text(tag, 'NOW')
      } else {
        tag.hidden = true
      }
    })
  }

  function updatePips(left: number, magSize: number, melee: boolean) {
    if (melee) {
      pipStrip.hidden = true
      return
    }
    pipStrip.hidden = false
    const total = magSize <= 16 ? magSize : magSize <= 36 ? (o.touch ? 12 : magSize) : (o.touch ? 12 : 20)
    if (total !== pipMag) {
      pipMag = total
      pipLeft = -1
      pipStrip.classList.toggle('dense', total > 16)
      pipStrip.classList.toggle('shells', magSize <= 8)
      pipStrip.replaceChildren(...Array.from({ length: total }, () => h('i')))
    }
    const lit = Math.ceil((Math.max(0, left) / Math.max(1, magSize)) * total)
    if (lit !== pipLeft) {
      pipLeft = lit
      for (let i = 0; i < total; i++) {
        (pipStrip.children[i] as HTMLElement).classList.toggle('on', i < lit)
      }
    }
  }

  function events(ev: GameEvent[], self: number) {
    selfId = self
    const t = now()
    awards.events(ev, view)
    const killLines = kills.feed(ev, view, name)
    let kIdx = 0
    for (const e of ev) {
      if (e.t === 'hook' && e.by === self) {
        markUsed('grapple')
        bumpKey('hook')
      } else if (e.t === 'ability' && e.by === self) {
        markUsed('ability')
        bumpKey('ability')
      } else if (e.t === 'pickup' && e.by === self) {
        bumpKey('use')
      } else if (e.t === 'swing' && e.by === self) {
        bumpKey('melee')
      } else if (e.t === 'dry' && e.by === self) {
        dryAt = t
      } else if (e.t === 'chaos') {
        chaosKindShown = e.kind
        chaosStartedAt = t
      } else if (e.t === 'phase' && e.phase === 'playing') {
        awards.reset()
        kills.reset()
        started = false
      }
      if (e.t === 'kill') {
        const k = killLines[kIdx++]
        const mine = k.by === self || k.to === self
        const line = div(mine ? 'line me' : 'line',
          ...(k.by === null || k.by === k.to ? [] : [h('b', { class: 'k-by' }, name(k.by))]),
          killIcon(e.weapon, 'feed-ico', view?.players.find((p) => p.id === e.by)?.cls),
          h('b', { class: 'k-to' }, name(k.to)))
        add(feed, line)
        lines.push({ el: line, at: t })
        if (lines.length > (o.touch ? 2 : 4)) lines.shift()!.el.remove()
        if (k.shout && (mine || k.kind === 'duck' || k.kind === 'decoy' || k.kind === 'roof' || k.kind === 'bomb' || k.kind === 'long')) {
          text(shout, k.shout)
          shout.dataset.kind = k.kind ?? ''
          shoutAt = t
        }
        if (e.to === self) {
          diedAt = t
          const killerPlayer = k.by !== null && k.by !== self ? view?.players.find((p) => p.id === k.by) : undefined
          if (killerPlayer) minimap.setKiller(killerPlayer.pos)
          const sum = deathSummary(e.weapon, k.by, self, view, name)
          lastDeath = { ...sum, cause: e.weapon === 'bonk' && killerPlayer ? BONK_NAMES[killerPlayer.cls] : sum.cause, cls: killerPlayer?.cls, weapon: e.weapon, shout: k.shout }
        }
      } else if (e.t === 'objective') {
        // Nobody knows their team by number.
        const own = view?.players.find((p) => p.id === self)?.team
        text(banner, own ? e.text.replace(/^Team (\d)( flag)?/, (_, n, flag) => `${+n === own ? 'Your' : 'Their'} ${flag ? 'flag' : 'team'}`) : e.text)
        banner.dataset.team = String(e.team)
        bannerAt = t
      }
    }
  }

  function update(s: Snapshot, self: number, cam: CameraState, pingMs: number, height: number, unlocked = false) {
    view = s
    selfId = self
    const t = now()
    const dt = Math.min(0.25, Math.max(0, (t - lastFrame) / 1000))
    lastFrame = t

    if (lastPhase === 'results' && s.phase === 'playing') {
      awards.reset()
      kills.reset()
      minimap.reset()
      fixedAwards = null
    }
    lastPhase = s.phase
    awards.sample(s, dt)

    const me = s.players.find((p) => p.id === self)
    if (me && pendingClass === me.cls) pendingClass = null
    if (me) {
      if (me.hook !== null || me.hookWait > 0.1) markUsed('grapple')
      if (me.abilityWait > 0.1) markUsed('ability')
      // Count real edge-triggered uses for the key strip fade.
      const hookOn = me.hook !== null
      if (hookOn && !lastHookOn) bumpKey('hook')
      lastHookOn = hookOn
      const abCooling = me.abilityWait > 0.2
      if (abCooling && !lastAbilityCooling) bumpKey('ability')
      lastAbilityCooling = abCooling
      if (lastVehicle !== null && me.vehicle !== lastVehicle) bumpKey('use')
      lastVehicle = me.vehicle
    }
    if (lastCamMode !== null && cam.mode !== lastCamMode) {
      bumpKey('camera')
      if (!usedCamera) { usedCamera = true; writeHintFlag('hud:hint:camera') }
    }
    lastCamMode = cam.mode
    if (cam.aiming && !lastAiming) bumpKey('aim')
    lastAiming = cam.aiming

    const playing = s.phase === 'playing'
    if (playing && !paused && me?.alive) playElapsed += dt
    el.classList.toggle('over', !playing)
    el.classList.toggle('paused-keys', paused)
    el.classList.toggle('duckball', s.mode === 'duckball')
    el.classList.toggle('is-infection', s.mode === 'infection')
    el.classList.toggle('is-gungame', s.mode === 'gungame')

    mission.update(s)
    el.classList.toggle('is-mission', s.mode === 'missions')
    el.classList.toggle('has-boss', !!s.objective.mission?.boss)
    if (s.mode === 'missions' && playing) {
      const mh = Math.ceil(top.offsetHeight) + 6
      if (mh !== lastMissionH) { lastMissionH = mh; el.style.setProperty('--mission-h', `${mh}px`) }
    } else if (lastMissionH !== -1) {
      lastMissionH = -1
      el.style.removeProperty('--mission-h')
    }
    text(timer, clock(s.timeLeft))
    const { teams, name: modeName } = MODES[s.mode], { target } = goalOf(s.mode, s.length)
    el.dataset.map = s.mapId
    if (lastPhase === 'playing' && !started) {
      started = true
      // Only for a match that has just begun: not on joining one half way, and never in practice or a mission.
      const goal = goalLine(s)
      if (goal && Math.abs(s.timeLeft - goalOf(s.mode, s.length).seconds) < 2) {
        startAt = t
        text(startName, modeName)
        text(startGoal, goal)
      }
    }
    // Its two seconds begin once the map is up.
    if (startAt > -1e9 && el.parentElement?.querySelector(':scope > .load')) startAt = t
    show(roundStart, playing && t - startAt < 2400)

    if (s.mode === 'gungame') {
      const myStep = me?.score ?? 0
      const shown = Math.min(GUN_ORDER.length, myStep + 1)
      const nextGun = myStep < FINAL_STEP ? GUN_ORDER[myStep + 1] : null
      const leader = [...s.players].sort((a, b) => b.score - a.score || b.kills - a.kills || a.id - b.id)[0]
      const leadStep = leader ? Math.min(GUN_ORDER.length, leader.score + 1) : 1
      const leadName = !leader ? '' : leader.id === self ? 'You lead' : `${leader.name} ${leadStep}`
      const key = `gg|${myStep}|${nextGun ?? 'final'}|${leadName}|${leadStep}`
      if (score.dataset.key !== key) {
        score.dataset.key = key
        const nextEl = nextGun
          ? h('span', { class: 'gg-next' }, h('small', {}, 'NEXT'), gunPic(nextGun, 'gg-ico'))
          : h('span', { class: 'gg-next final' }, 'FINAL: SHOVE OR CLAWS')
        score.replaceChildren(
          h('span', { class: 'gg-step' }, `STEP ${shown}/${GUN_ORDER.length}`),
          nextEl,
          ...(leadName ? [h('span', { class: 'gg-lead' }, leadName)] : []),
        )
      }
    } else if (s.mode === 'infection') {
      const survLeft = s.teamScores[SURVIVOR_TEAM]
      const isInf = me?.team === INFECTED_TEAM
      const headStart = s.teamScores[INFECTED_TEAM] === 0 && s.timeLeft > (MODES.infection.seconds ?? 180) - 11
      const sideLabel = headStart ? 'HIDE' : isInf ? 'INFECTED' : 'SURVIVOR'
      const survText = survLeft === 1 ? '1 LAST SURVIVOR' : `${survLeft} LEFT`
      const key = `inf|${sideLabel}|${survLeft}|${headStart ? 1 : 0}`
      if (score.dataset.key !== key) {
        score.dataset.key = key
        score.replaceChildren(
          h('span', { class: isInf ? 'inf-side infected' : 'inf-side survivor' }, sideLabel),
          h('span', { class: survLeft === 1 ? 'inf-left last' : 'inf-left' }, survText),
        )
      }
    } else if (teams) {
      const key = `${s.teamScores[1]}|${s.teamScores[2]}|${me?.team}`
      if (score.dataset.key !== key) {
        score.dataset.key = key
        score.replaceChildren(...([1, 2] as const).map((n) => h('span', { class: `team${n}` }, `${me?.team === n ? 'You ' : ''}${s.teamScores[n]}`)), h('small', {}, `to ${target}`))
      }
    } else {
      delete score.dataset.key
      const best = Math.max(0, ...s.players.filter((p) => p.id !== self).map((p) => p.score))
      text(score, s.mode === 'zone' ? `${s.players.filter((p) => p.alive).length} left` : `You ${me?.score ?? 0}  Best ${best}  to ${target}`)
    }
    score.title = modeName
    text(ping, pingMs ? `${pingMs} ms` : '')

    // Minimap update (internally throttled to 15 Hz).
    show(minimap.el, playing)
    if (playing) minimap.update(s, me, cam.yaw)

    while (lines.length && t - lines[0].at > FEED_MS) lines.shift()!.el.remove()
    show(banner, playing && t - bannerAt < 3000)
    show(shout, playing && t - shoutAt < SHOUT_MS)

    // Chaos banner: slams in large for 2 s, then docks into a slim strip beside the timer.
    const activeChaos = playing ? s.chaos : null
    if (!activeChaos) {
      chaosKindShown = null
      show(chaosSlam, false)
      show(chaosDock, false)
      el.classList.remove('chaos-slamming')
    } else {
      if (chaosKindShown !== activeChaos.kind) {
        chaosKindShown = activeChaos.kind
        chaosStartedAt = t
      }
      const age = forcedChaosAge !== null ? forcedChaosAge : t - chaosStartedAt
      const slamming = age < CHAOS_SLAM_MS
      const info = CHAOS_NAMES[activeChaos.kind]
      const pct = `${Math.max(0, Math.min(1, activeChaos.left / CHAOS.seconds)) * 100}%`
      const sec = `${Math.max(0, Math.ceil(activeChaos.left))} s`

      show(chaosSlam, slamming)
      show(chaosDock, !slamming)
      el.classList.toggle('chaos-slamming', slamming)
      if (slamming) {
        text(chaosSlamName, info.name)
        text(chaosSlamLine, info.line)
        text(chaosSlamTime, sec)
        chaosSlamFill.style.width = pct
      } else {
        text(chaosDockName, info.name)
        text(chaosDockTime, sec)
        chaosDockFill.style.width = pct
      }
    }

    // Objective markers only; show a small up/down arrow when height differs by more than 5 m.
    const list = me?.alive && playing ? markers(s, me.yaw === cam.yaw ? me : { ...me, yaw: cam.yaw }) : []
    const key = list.map((m) => `${m.label}|${m.team}|${m.dy > 5 ? 'is-up' : m.dy < -5 ? 'is-down' : ''}`).join(',')
    if (key !== markKey) {
      markKey = key
      marks.replaceChildren(...list.map((m) => {
        const elev = m.dy > 5 ? 'is-up' : m.dy < -5 ? 'is-down' : ''
        return div(`mark team${m.team}`, h('i', { class: 'dir' }), h('span', {}, m.label), h('b'), h('em', { class: `elev ${elev}`, 'aria-hidden': 'true' }))
      }))
    }
    list.forEach((m, i) => {
      const row = marks.children[i] as HTMLElement
      row.style.setProperty('--angle', `${m.angle}rad`)
      text(row.children[2]!, `${m.distance} m`)
      const elev = row.children[3] as HTMLElement
      if (Math.abs(m.dy) > 5) {
        elev.hidden = false
        elev.className = `elev ${m.dy > 0 ? 'is-up' : 'is-down'}`
        elev.title = `${m.dy > 0 ? 'Above' : 'Below'} you`
      } else {
        elev.hidden = true
      }
    })

    // Duck ball arrow on a ring round the crosshair, clear of the map and every button, while the giant duck is outside the forward view cone.
    const ball = s.objective.ball
    if (playing && me?.alive && ball && cam.mode !== 'top') {
      const ang = bearing(me.pos, cam.yaw, ball.pos)
      const offScreen = Math.abs(ang) > 0.56
      show(duckArrow, offScreen)
      if (offScreen) {
        const dist = Math.round(Math.hypot(ball.pos.x - me.pos.x, ball.pos.z - me.pos.z))
        const sx = Math.sin(ang), cy = -Math.cos(ang)
        duckArrow.style.setProperty('--dx', sx.toFixed(3))
        duckArrow.style.setProperty('--dy', cy.toFixed(3))
        duckArrow.style.setProperty('--angle', `${ang.toFixed(3)}rad`)
        text(duckArrowDist, `${dist} m`)
      }
    } else {
      show(duckArrow, false)
    }

    const alive = !!me?.alive && playing
    scope.update(alive ? me!.weapon : null, cam, scopeDistance)
    const scoped = alive && !!cam.scoped
    el.classList.toggle('scoped', scoped)

    // Speed streaks around the screen edges (off under reduced motion).
    const wantSpeed = !alive || scoped || reducedMotion ? 0 : (forcedSpeed !== null ? forcedSpeed : speedStreakIntensity(me))
    smoothSpeed = forcedSpeed !== null ? wantSpeed : smoothSpeed + (wantSpeed - smoothSpeed) * (1 - Math.exp(-10 * (dt || 0.016)))
    if (smoothSpeed < 0.02) smoothSpeed = 0
    speedLines.style.opacity = String(smoothSpeed.toFixed(2))
    speedLines.classList.toggle('active', smoothSpeed > 0.04)

    show(vitals, !!me?.alive)
    show(ammoWrap, !!me?.alive)
    show(cooldowns, alive && !o.touch)

    // Hook target marker (where the hook will bite).
    const showHook = alive && !scoped && cam.mode !== 'top' && hookTx !== null && hookTy !== null
    show(hookTarget, showHook)
    if (showHook) {
      hookTarget.style.transform = `translate3d(${hookTx!.toFixed(1)}px, ${hookTy!.toFixed(1)}px, 0)`
    }

    const buggy = me && playing ? buggyHint(s, me) : null
    const pickup = me && playing && !buggy ? nearPickupHint(s, me) : null

    if (me) {
      const cDef = CLASSES[me.cls]
      if (face.dataset.cls !== me.cls) {
        face.dataset.cls = me.cls
        face.replaceChildren(classArt(me.cls, 'face-img'))
        abilitySlot.setArt(`ability-${me.cls}`)
      }
      text(clsLabel, pendingClass && pendingClass !== me.cls ? `${cDef.name} → ${CLASSES[pendingClass].name}` : cDef.name)
      text(hp, String(Math.ceil(me.hp)))
      const hpPct = Math.max(0, Math.min(100, (me.hp / cDef.hp) * 100))
      hpFill.style.width = `${hpPct.toFixed(1)}%`
      // Lost-health trailing drain bar: holds briefly on hit, then eases down smoothly.
      if (hpPct < lastHpPct - 0.5) {
        hpGhostHold = 0.24
      } else if (hpPct > lastHpPct) {
        hpGhostPct = Math.max(hpGhostPct, hpPct)
      }
      lastHpPct = hpPct
      if (hpGhostPct > hpPct) {
        if (hpGhostHold > 0) hpGhostHold -= dt
        else hpGhostPct += (hpPct - hpGhostPct) * (1 - Math.exp(-5.5 * (dt || 0.016)))
        if (hpGhostPct - hpPct < 0.4) hpGhostPct = hpPct
      } else {
        hpGhostPct = hpPct
      }
      hpGhost.style.width = `${hpGhostPct.toFixed(1)}%`
      health.classList.toggle('low', me.hp <= cDef.hp * 0.35)
      // Soft low-health edge vignette (no alarming red walls).
      const lowRatio = alive ? Math.max(0, Math.min(1, (0.42 - hpPct / 100) / 0.34)) : 0
      lowHpVignette.style.opacity = (lowRatio * 0.62).toFixed(2)
      lowHpVignette.classList.toggle('on', lowRatio > 0.02)

      const def = WEAPONS[me.weapon]
      const melee = !!def.melee
      const left = me.ammo[me.weapon] ?? 0
      const spare = me.spare[me.weapon], out = !melee && left === 0 && spare === 0
      const low = !melee && left < def.mag / 4
      const empty = !melee && left === 0 && !me.reloading

      const title = me.weapon === 'bonk' ? BONK_NAMES[me.cls] : WEAPON_NAMES[me.weapon]
      setGun(ammoGun, me.weapon, me.cls)
      endlessOr(rounds, melee ? undefined : left)
      show(mag, !melee)
      endlessOr(mag, spare)
      text(weapon, me.reloading ? 'Reloading' : out ? 'No ammo' : empty ? 'Empty' : title)
      ammoCard.classList.toggle('low', low)
      ammoCard.classList.toggle('empty', empty)
      ammoCard.classList.toggle('few', spare !== undefined && spare < def.mag)
      ammoCard.classList.toggle('dry', t - dryAt < 350)
      ammoCard.classList.toggle('reloading', me.reloading)
      show(rBadge, empty && !out && alive)
      text(noAmmo, `${bonkK} to bonk, or grab a health pack`)
      show(noAmmo, alive && (out || t - dryAt < 1800) && !me.reloading && spare === 0)
      updatePips(left, def.mag, melee)

      show(ammoReloadBar, me.reloading && alive)
      if (me.reloading) ammoReloadFill.style.width = `${me.reload * 100}%`

      // Slots 1, 2, 3 and the silly thing in the last.
      // A phone has room for three: a found gun and the silly thing share, as the bonk button is always there.
      const full = o.touch && me.guns.length > 2, armed = me.weapon === 'bonk'
      const slots: (WeaponId | undefined)[] = [me.guns[0], me.guns[1], full && armed ? undefined : me.guns[2], swings(me.guns) && (!full || armed) ? 'bonk' : undefined]
      const nextSlotKey = `${slots.join(',')}|${me.weapon}|${me.cls}`
      if (nextSlotKey !== slotKey) {
        slotKey = nextSlotKey
        slotEls.forEach((slotObj, i) => {
          const w = slots[i]
          slotObj.btn.hidden = !w
          if (!w) return
          setGun(slotObj.pic, w, me.cls)
          const active = w === me.weapon
          slotObj.btn.classList.toggle('active', active)
          slotObj.btn.setAttribute('aria-pressed', String(active))
          const called = w === 'bonk' ? BONK_NAMES[me.cls] : WEAPON_NAMES[w]
          slotObj.btn.title = called
          slotObj.btn.setAttribute('aria-label', `${called} (slot ${i + 1})`)
        })
      }

      hookSlot.update(me.hookWait, HOOK.cooldown, t)
      abilitySlot.update(me.abilityWait, cDef.cooldown, t, cDef.ability)

      // Key strip on laptop/pad: fades each action after 3 uses; contextual Use always shows when usable; all return in pause.
      applyBindings()
      usable = alive && (buggy === 'exit' || buggy === 'enter' || (!!pickup && pickup.kind !== 'health'))
      const showStrip = (!o.touch || curDevice === 'pad') && (alive || paused) && !scoped
      show(keyStrip, showStrip)
      if (showStrip) {
        text(ksItems.ability.lbl, cDef.ability)
        const fText = buggy === 'exit' ? 'Exit buggy' : buggy === 'enter' ? 'Drive buggy' : pickup ? (pickup.kind === 'health' ? 'Health' : `Pick up ${PICKUP_NAMES[pickup.kind]}`) : null
        text(ksItems.use.lbl, fText ?? 'Use')
        const padHide = curDevice === 'pad'
        let anyVisible = false
        for (const id of KEY_IDS) {
          const isContext = id === 'use' && fText !== null
          const faded = !paused && !isContext && keyUses[id] >= KEY_FADE_USES
          const hideUnusedF = id === 'use' && !paused && fText === null
          const hidePad = padHide && (id === 'camera' || id === 'map')
          const hidden = hideUnusedF || hidePad
          ksItems[id].el.hidden = hidden
          ksItems[id].el.classList.toggle('used', faded)
          ksItems[id].el.classList.toggle('hot', isContext)
          if (!hidden && !faded) anyVisible = true
        }
        keyStrip.classList.toggle('all-used', !anyVisible && !paused)
      }
    }

    // Own gadget health.
    const mine = playing && me ? s.gadgets.filter((g) => g.owner === self) : []
    show(gadgets, mine.length > 0)
    if (mine.length) {
      const gKey = mine.map((g) => `${g.id}:${g.kind}`).join(',')
      if (gKey !== gadgetKey) {
        gadgetKey = gKey
        gadgets.replaceChildren(...mine.map((g) => div('gadget',
          div('g-top', h('span', {}, GADGET_NAMES[g.kind]), h('em')),
          div('g-bar', h('i')))))
      }
      mine.forEach((g, i) => {
        const row = gadgets.children[i] as HTMLElement
        const maxHp = g.kind === 'shield' ? 200 : g.kind === 'turret' ? 80 : 60
        text(row.firstElementChild!.lastElementChild!, `${Math.max(0, Math.ceil(g.left))} s`)
        ;(row.lastElementChild!.firstElementChild as HTMLElement).style.width = `${Math.max(0, Math.min(100, g.hp / maxHp * 100))}%`
      })
    } else gadgetKey = ''

    // Single quiet hint: click-to-aim (desktop), buggy/swap prompt, or first-30s teach hints (hook, ability, camera).
    const click = unlocked && playing && !!me?.alive && cam.mode !== 'top'
    const swap = me && playing ? pickupInReach(view, me) : null
    let teach: 'grapple' | 'ability' | 'camera' | null = null
    if (playing && me?.alive && !paused && !scoped && !click && !buggy && (!swap || swap.kind === 'health')) {
      const wantTeach = (kind: 'grapple' | 'ability' | 'camera', startAt: number, used: boolean) => {
        if (used || playElapsed < startAt) return false
        if (teachAt[kind] < 0) teachAt[kind] = playElapsed
        return playElapsed - teachAt[kind] < 5.5
      }
      if (wantTeach('grapple', 2.5, usedGrapple)) teach = 'grapple'
      else if (wantTeach('ability', usedGrapple ? 9 : 11, usedAbility)) teach = 'ability'
      else if (wantTeach('camera', usedGrapple && usedAbility ? 17 : 20, usedCamera)) teach = 'camera'
    }
    const hintText = me && playing && !scoped
      ? pickHint({ click, buggy: o.touch ? buggy : null, teach, cls: me.cls, touch: o.touch })
        ?? (swap && swap.kind !== 'health' ? `${o.touch ? 'Tap Use' : 'Press F'} to swap for the ${WEAPON_NAMES[swap.kind].toLowerCase()}` : null)
      : null
    hint.classList.toggle('is-click', click && hintText === 'Click to aim')
    show(hint, hintText !== null)
    if (hintText !== null) text(hint, hintText)

    // Death screen below middle: killer + weapon icon + circular back-in ring + 6 one-tap class cards.
    const dead = !!me && !me.alive && playing
    show(down, dead)
    el.classList.toggle('is-dead', dead)
    if (!dead) {
      diedAt = null
    } else {
      diedAt ??= t
      const wait = RULES[s.mode].respawnSeconds ?? RESPAWN_SECONDS, leftSec = Math.max(0, wait - (t - diedAt) / 1000), noLives = s.mode === 'missions' && s.objective.mission?.lives === 0
      const showRing = s.mode !== 'zone' && !noLives
      show(downRing, showRing)
      if (showRing) {
        const frac = Math.max(0, Math.min(1, leftSec / Math.max(0.1, wait)))
        drFill.setAttribute('stroke-dashoffset', (DR_C * (1 - frac)).toFixed(2))
        text(downNum, String(Math.max(1, Math.ceil(leftSec))))
        text(downText, 'Back in')
      } else {
        text(downText, s.mode === 'zone' ? 'Out until next match' : 'No lives left. Win the stage and you are back')
      }

      show(downWho, !!lastDeath)
      if (lastDeath) {
        text(downKiller, lastDeath.killer)
        if (downIconSlot.dataset.weapon !== lastDeath.weapon) {
          downIconSlot.dataset.weapon = lastDeath.weapon
          downIconSlot.replaceChildren(killIcon(lastDeath.weapon, 'down-ico', lastDeath.cls))
        }
        text(downCause, lastDeath.cause)
        show(downCause, !!lastDeath.cause)
        show(downShout, !!lastDeath.shout)
        if (lastDeath.shout) text(downShout, lastDeath.shout)
      }
      show(respawnPick, s.mode !== 'zone' && !!o.onPickClass)
      syncRespawnCls(me.cls)
    }

    const open = playing && (held || toggled)
    show(board, open)
    show(results, !playing)
    if (!playing && s.timeLeft > resultsEndLeft) resultsEndLeft = Math.max(10, Math.ceil(s.timeLeft))
    if (!open) boardKey = ''
    if (playing) resultsKey = ''
    if (open && t - boardAt > 250) {
      boardAt = t
      const key = `${statsKey(s)}|${clock(s.timeLeft)}`
      if (key !== boardKey) {
        boardKey = key
        board.replaceChildren(div('board-head', h('h2', {}, modeName), h('b', {}, clock(s.timeLeft))), table(s, self))
      }
    }
    if (!playing) {
      // Built once, so the pictures do not reload and the entrance does not play again.
      if (resultsKey !== statsKey(s)) {
        resultsKey = statsKey(s)
        renderResults(s, self, modeName)
      }
      text(nextText, `Next match in ${Math.max(0, Math.ceil(s.timeLeft))}`)
      nextFill.style.transform = `scaleX(${Math.max(0, Math.min(1, s.timeLeft / Math.max(1, resultsEndLeft))).toFixed(3)})`
    }
  }

  function renderResults(s: Snapshot, self: number, modeName: string) {
    const next = div('next-match', div('next-wait', nextText, div('next-bar', nextFill)))
    const headline = s.mode === 'infection'
      ? (s.winner?.team === SURVIVOR_TEAM ? 'Survivors win' : s.winner?.team === INFECTED_TEAM ? 'Infected win' : 'Draw')
      : verdict(s, self)
    const me = s.players.find((p) => p.id === self)
    const won = !!s.winner && (s.winner.team !== undefined ? s.winner.team === me?.team : s.winner.player === self)
    const lost = !!s.winner && !won
    results.dataset.end = won ? 'win' : lost ? 'lose' : 'draw'
    // Two of yours at most, then the rest of the room, so there is still someone to laugh at.
    let shown = fixedAwards
    if (!shown) {
      const mine = awards.pick(s.players, 20).filter((a) => a.playerId === self && !a.id.startsWith('fb-')).slice(0, 2)
      shown = [...mine, ...awards.pick(s.players, 5).filter((a) => !mine.some((m) => m.id === a.id))].slice(0, 3)
    }
    // Podium: whoever won, or the winning side, then the best of the rest; drawn second | first | third.
    const top = (p: Player) => Number(s.winner?.team !== undefined ? p.team === s.winner.team : p.id === s.winner?.player)
    const order = ranked(s.players).sort((a, b) => top(b) - top(a))
    const steps = [order[1], order[0], order[2]].flatMap((p) => p ? [h('div', { class: `step place-${order.indexOf(p) + 1} team${MODES[s.mode].teams ? p.team : 0}${p.id === self ? ' me' : ''}` },
      classArt(p.cls, 'step-art'),
      h('div', { class: 'step-block' }, h('b', {}, String(order.indexOf(p) + 1)), h('strong', {}, p.name)))] : [])
    results.replaceChildren(
      artImg(lost ? 'lose' : 'win', 'res-bg', `maps/${s.mapId}.webp`),
      div('res-head',
        h('h2', {}, headline),
        h('span', { class: 'res-kicker' }, modeName)),
      div('podium', ...steps),
      div('res-side',
        div('awards', ...shown.map((a) => h('div', { class: `award${a.playerId === self ? ' me' : ''}` },
          h('span', { class: 'aw-title' }, a.title),
          h('strong', {}, a.playerId === self ? 'You' : a.playerName),
          h('em', {}, a.stat),
          h('small', {}, a.line)))),
        div('res-sheet', table(s, self))),
      next)
    if (o.onPlayAgain) add(next, h('button', { type: 'button', class: 'btn primary again', onclick: o.onPlayAgain }, 'Play again'))
  }

  return {
    el, events, update,
    /** Held by Tab. */
    hold(on: boolean) { held = on; boardAt = -1e9 },
    /** Switched by the button. */
    toggle() { toggled = !toggled; boardAt = -1e9 },
    /** Toggle or force enlarged north-up minimap. */
    toggleMap() { return minimap.toggle() },
    setMapLarge(on: boolean) { minimap.setLarge(on) },
    /** Screen-space pixel position where the grapple hook will bite, or null to hide. */
    setHookTarget(x: number | null, y: number | null) {
      if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) {
        hookTx = hookTy = null
      } else {
        hookTx = x
        hookTy = y
      }
    },
    /** Something here answers to the use button. */
    get usable() { return usable },
    /** Returns faded key hints while paused. */
    setPaused(on: boolean) { paused = on },
    /** Updates remapped key labels dynamically from settings.keys. */
    setKeys(keys: Keys) { curKeys = keys; applyBindings() },
    /** Switches displayed prompts between keyboard/mouse, touch and gamepad buttons. */
    setDevice(device: 'mouse' | 'touch' | 'pad') { curDevice = device; applyBindings() },
    /** Distance under the crosshair for the scope readout. */
    setScopeDistance(dist: number | null) { scopeDistance = dist },
    /** Shows a queued class change until the next spawn applies it. */
    setPendingClass(cls: ClassId | null) { pendingClass = cls; syncRespawnCls() },
    /** Preview hook to show custom awards without waiting for a full match. */
    setAwards(list: Award[]) { fixedAwards = list; resultsKey = '' },
    /** Preview hook to inspect chaos slam (< 2000 ms) vs docked strip (>= 2000 ms). */
    setChaosAge(ms: number | null) { forcedChaosAge = ms },
    /** Preview hook to inspect edge speed streaks (0..1). */
    setSpeedStreaks(intensity: number | null) { forcedSpeed = intensity },
    /** Update first-time hint flags dynamically. */
    setHints(next: { grapple: boolean; ability: boolean }) { usedGrapple = next.grapple; usedAbility = next.ability },
    /** Exposes last minimap canvas draw time in ms for profiling. */
    minimapDrawMs() { return minimap.lastDrawMs },
    /** Reset match-scoped trackers (e.g. when changing maps). */
    resetMatch() {
      awards.reset(); kills.reset(); minimap.reset()
      fixedAwards = null; lastDeath = null; markKey = ''; boardKey = ''; resultsKey = ''; started = false; startAt = -1e9; gadgetKey = ''; slotKey = ''; pipMag = -1; pipLeft = -1; chaosKindShown = null; smoothSpeed = 0
      hookTx = hookTy = null; playElapsed = 0; teachAt = { grapple: -1, ability: -1, camera: -1 }; hpGhostPct = 100; hpGhostHold = 0; lastHpPct = 100; resultsEndLeft = 10
    },
    dispose() { removeEventListener('keydown', onKeyDown) },
  }
}
