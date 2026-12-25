// ?ui=menu|classes|room|play|scope|loading|results|pause|settings (&touch=1&chaos=moon&scope=sniper&respawn=1&hints=1&lefty=1&board=1): each screen with made-up data.
import '../ui.css'
import './v2.css'
import { CLASSES, HOOK } from '../../shared/constants.ts'
import type { ChaosKind, ClassId, MapId, Player, Snapshot, WeaponId } from '../../shared/types.ts'
import { TouchControls } from '../input/touch.ts'
import { add, h } from './dom.ts'
import { createHud } from './hud.ts'
import { DEFAULT_RULES, DEFAULT_SETTINGS, inviteLink, parseClass, parseMapPick, parseMode, parseRules } from './logic.ts'
import { loadingScreen } from './loading.ts'
import { classPanel, pausePanel, roomPanel, settingsPanel, startScreen } from './menu.ts'

declare global { interface Window { __ready?: boolean } }

const params = new URLSearchParams(location.search)
const which = params.get('ui')
const touch = params.has('touch')
const root = document.getElementById('ui')!
document.documentElement.classList.add('preview')
document.body.classList.toggle('is-touch', touch)
const none = () => {}

const mapId = (params.get('map') as MapId) || 'volcano'
const mapPick = parseMapPick(params.get('mapPick') ?? mapId)
const cls: ClassId = parseClass(params.get('cls') ?? 'engineer')
const chaosKind = (params.get('chaos') as ChaosKind | null)
const scopeWeapon = (params.get('scope') as WeaponId | null) ?? (which === 'scope' ? 'sniper' : null)
const isRespawn = params.has('respawn')
const showHints = params.has('hints')
const lefty = params.has('lefty')
const chaosAgeParam = params.get('chaosAge')
const showSpeed = params.has('speed')

const names = ['Ana', 'Marlow', 'Pike', 'Sable', 'Juno', 'Brisk', 'Tamsin', 'Orrin']
const players: Player[] = names.map((name, i) => ({
  spare: { rifle: 90, smg: 144, pistol: 36, shotgun: 14 },
  id: i + 1, name, bot: i > 2, team: i % 2 ? 2 : 1,
  cls: (['engineer', 'scout', 'sniper', 'heavy', 'trooper', 'medic', 'scout', 'trooper'] as ClassId[])[i],
  hook: null, zip: null,
  hookWait: i === 0 ? (showHints ? 0 : 1.4) : 0,
  abilityWait: i === 0 ? (showHints ? 0 : 6.2) : 0,
  pos: { x: i * 4, y: i === 2 ? 14 : i === 4 ? -9 : 0, z: -i * 6 },
  vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0,
  grounded: true, sliding: false, hp: i ? 100 : 72, alive: !(isRespawn && i === 0),
  weapon: i === 0 && scopeWeapon ? scopeWeapon : i === 0 ? 'shotgun' : 'rifle',
  ammo: { rifle: 18, shotgun: 4, sniper: 5, burst: 21, pistol: 12 },
  guns: ['rifle', 'pistol', i === 0 ? 'shotgun' : 'sniper'],
  reloading: false, reload: 0,
  vehicle: null, seat: 0, kills: 12 - i, deaths: 3 + i, score: 12 - i, lastSeq: 0,
}))

const view: Snapshot = {
  tick: 1,
  mapId,
  gadgets: which === 'play' && !isRespawn
    ? [{ id: 10, kind: 'turret', owner: 1, team: 1, pos: { x: 2, y: 0, z: -4 }, yaw: 0, hp: 58, left: 14 }]
    : [],
  chaos: chaosKind ? { kind: chaosKind, left: 13 } : null,
  mode: (params.get('mode') as Snapshot['mode']) ?? 'tdm',
  phase: which === 'results' ? 'results' : 'playing',
  timeLeft: which === 'results' ? 7 : params.has('start') ? 360 : 224,
  teamScores: [0, 31, 27],
  winner: which !== 'results' ? null : params.get('mode') === 'ffa' ? { player: params.has('lost') ? 2 : 1 } : { team: params.has('lost') ? 2 : 1 },
  players,
  projectiles: [],
  pickups: [],
  foes: [], build: false, length: 'normal', pieces: [],
  vehicles: [{ id: 1, pos: { x: 2, y: 0, z: 0 }, yaw: 0, vel: { x: 0, y: 0, z: 0 }, hp: 250, alive: true, seats: [null, null] }],
  objective: params.get('mode') === 'ctf'
    ? { flags: [{ pos: { x: -40, y: 11, z: -10 }, carrier: null, home: true }, { pos: { x: 40, y: -7, z: 20 }, carrier: 3, home: false }] }
    : { hill: { pos: { x: 30, y: 12, z: -40 }, radius: 8, team: 2, contested: false } },
}

if (which === 'menu' || which === 'settings') {
  const start = startScreen({
    name: 'Ana', mode: parseMode(params.get('mode')), map: mapPick, cls,
    rules: parseRules(params.get('rules')) ?? DEFAULT_RULES,
    touch,
    backdropReady: false,
    invite: params.get('room'), error: params.get('error') ?? '', rejoin: null,
    intro: params.has('intro'),
    onSolo: none, onCreate: none, onJoin: none, onSettings: none,
  })
  add(root, start.el)
  if (params.has('friends')) start.openFriends()
  if (which === 'settings') {
    start.el.hidden = true
    add(root, settingsPanel(DEFAULT_SETTINGS, none, none))
  }
} else if (which === 'classes') {
  add(root, classPanel({ current: cls, firstSpawn: !params.has('mid'), onPick: none, onBack: params.has('mid') ? none : undefined }))
} else if (which === 'loading') {
  const load = loadingScreen(mapId)
  load.set(mapId, 0.62)
  add(root, load.el)
} else {
  let now = 0
  const hud = createHud({
    touch,
    hints: { grapple: !showHints, ability: !showHints },
    onPause: none,
    onScores: () => hud.toggle(),
    onPickClass: none,
    onPlayAgain: none,
    now: () => now,
  })
  add(root, hud.el)

  const cam = { mode: 'third' as const, yaw: 0, pitch: 0, aiming: !!scopeWeapon, scoped: !!scopeWeapon }
  if (scopeWeapon) hud.setScopeDistance(146)
  if (chaosAgeParam !== null) hud.setChaosAge(Number(chaosAgeParam) * 1000)
  if (showSpeed) hud.setSpeedStreaks(0.92)
  if (which === 'results') {
    hud.setAwards([
      { id: 'ducks', title: 'Duck magnet', playerId: 2, playerName: 'Marlow', stat: '7 hits', line: 'Mostly ducks to the face' },
      { id: 'air', title: 'Frequent flyer', playerId: 1, playerName: 'Ana', stat: '48 s airborne', line: 'Rarely touched the floor' },
      { id: 'longest', title: 'Long distance', playerId: 3, playerName: 'Pike', stat: '118 m', line: 'Sent by registered post' },
    ])
  }
  hud.update(view, 1, cam, 48, innerHeight)
  if (isRespawn) hud.events([{ t: 'kill', by: 4, to: 1, weapon: (params.get('by') as WeaponId | null) ?? 'duck' }], 1)

  if (which === 'play' || which === 'scope') {
    const pos = { x: 0, y: 0, z: 0 }
    if (!scopeWeapon && !isRespawn) {
      hud.events([
        { t: 'kill', by: 4, to: 5, weapon: 'duck' },
        { t: 'kill', by: 1, to: 6, weapon: 'turret' },
        { t: 'kill', by: null, to: 8, weapon: 'lava' },
        { t: 'hit', by: 1, to: 4, dmg: 27, head: true, pos },
        { t: 'hit', by: 4, to: 1, dmg: 17, head: false, pos },
      ], 1)
    }
    hud.update(view, 1, cam, 48, innerHeight)
    now = params.has('start') ? 35 : 1200
    hud.update(view, 1, cam, 48, innerHeight)

    if (touch && !isRespawn) {
      const pad = new TouchControls(root, { look: none, tap: none, camera: none })
      pad.lefty = lefty
      pad.updateCooldowns({
        hookWait: players[0].hookWait,
        hookMax: HOOK.cooldown,
        abilityWait: players[0].abilityWait,
        abilityMax: CLASSES[players[0].cls].cooldown,
      })
    }
  }
  if (params.has('board')) { hud.toggle(); hud.update(view, 1, cam, 48, innerHeight) }
  if (which === 'pause') add(root, pausePanel({ solo: false, cls, onResume: none, onClass: none, onInvite: none, onSettings: none, onLeave: none }))
  if (which === 'room') {
    const room = roomPanel({ code: 'KTRMW', link: inviteLink(location.origin, 'KTRMW'), mode: view.mode, map: mapPick, rules: DEFAULT_RULES, share: touch, onMode: none, onMap: none, onPlay: none, onLeave: none })
    room.update(view.mode, mapPick, players.slice(0, 4), 1, !params.has('guest'), DEFAULT_RULES)
    add(root, room.el)
  }
}

add(root, h('div', { class: 'rotate' }, 'Turn your phone sideways'))
window.__ready = true
