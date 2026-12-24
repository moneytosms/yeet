// ?ui=menu|room|play|results|pause (&touch=1): each screen with made-up data over a plain background.
import '../ui.css'
import type { Player, Snapshot } from '../../shared/types.ts'
import { add, h } from './dom.ts'
import { createHud } from './hud.ts'
import { DEFAULT_SETTINGS, inviteLink } from './logic.ts'
import { pausePanel, roomPanel, settingsPanel, startScreen } from './menu.ts'

const params = new URLSearchParams(location.search)
const which = params.get('ui')
const touch = params.has('touch')
const root = document.getElementById('ui')!
document.documentElement.classList.add('preview')
document.body.classList.toggle('is-touch', touch)
const none = () => {}

const names = ['Ana', 'Marlow', 'Pike', 'Sable', 'Juno', 'Brisk', 'Tamsin', 'Orrin']
const players: Player[] = names.map((name, i) => ({
  id: i + 1, name, bot: i > 2, team: i % 2 ? 2 : 1, cls: 'trooper', hook: null, zip: null, hookWait: 0, abilityWait: 0, pos: { x: i * 3, y: 0, z: -i * 4 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0,
  grounded: true, sliding: false, hp: i ? 100 : 64, alive: true, weapon: 'rifle', ammo: { rifle: 18 }, reloading: false,
  vehicle: null, seat: 0, kills: 12 - i, deaths: 3 + i, score: 12 - i, lastSeq: 0,
}))
const view: Snapshot = {
  tick: 1, mapId: 'island', gadgets: [], chaos: null, mode: (params.get('mode') as Snapshot['mode']) ?? 'tdm', phase: which === 'results' ? 'results' : 'playing', timeLeft: which === 'results' ? 7 : 224,
  teamScores: [0, 31, 27], winner: which === 'results' ? { team: 1 } : null, players, projectiles: [], pickups: [],
  vehicles: [{ id: 1, pos: { x: 2, y: 0, z: 0 }, yaw: 0, vel: { x: 0, y: 0, z: 0 }, hp: 250, alive: true, seats: [null, null] }],
  objective: params.get('mode') === 'ctf'
    ? { flags: [{ pos: { x: -40, y: 0, z: -10 }, carrier: null, home: true }, { pos: { x: 40, y: 0, z: 20 }, carrier: 3, home: false }] }
    : { hill: { pos: { x: 30, y: 0, z: -40 }, radius: 8, team: 2, contested: false } },
}

if (which === 'menu' || which === 'settings') {
  const start = startScreen({ name: 'Ana', mode: 'ffa', invite: params.get('room'), error: params.get('error') ?? '', rejoin: null, onSolo: none, onCreate: none, onJoin: none, onSettings: none })
  add(root, start.el)
  if (which === 'settings') {
    start.el.hidden = true
    add(root, settingsPanel(DEFAULT_SETTINGS, none, none))
  }
} else {
  let now = 0
  const hud = createHud({ touch, onPause: none, onScores: () => hud.toggle(), now: () => now })
  add(root, hud.el)
  hud.update(view, 1, { mode: 'third', yaw: 0, pitch: 0, aiming: false }, 48, innerHeight)
  if (which === 'play') {
    const pos = { x: 0, y: 0, z: 0 }
    hud.events([
      { t: 'kill', by: 4, to: 5, weapon: 'shotgun' },
      { t: 'kill', by: 1, to: 6, weapon: 'rifle' },
      { t: 'kill', by: null, to: 8, weapon: 'fall' },
      { t: 'hit', by: 1, to: 4, dmg: 27, head: true, pos },
      { t: 'hit', by: 4, to: 1, dmg: 17, head: false, pos },
      { t: 'objective', text: 'Teal holds the hill', team: 2 },
    ], 1)
    players[0].reloading = true
    hud.update(view, 1, { mode: 'third', yaw: 0, pitch: 0, aiming: false }, 48, innerHeight)
    now = 100
    hud.update(view, 1, { mode: 'third', yaw: 0, pitch: 0, aiming: false }, 48, innerHeight)
    // Stand-ins for the input module's stick and buttons, to check that nothing covers them.
    if (touch && params.has('zones')) add(root,
      h('div', { style: 'position:fixed;left:16px;bottom:16px;width:150px;height:150px;border:2px dashed #fff;border-radius:50%' }),
      h('div', { style: 'position:fixed;right:16px;bottom:16px;width:190px;height:170px;border:2px dashed #fff' }))
  }
  if (params.has('board')) hud.toggle(), hud.update(view, 1, { mode: 'third', yaw: 0, pitch: 0, aiming: false }, 48, innerHeight)
  if (which === 'pause') add(root, pausePanel({ solo: false, onResume: none, onInvite: none, onSettings: none, onLeave: none }))
  if (which === 'room') {
    const room = roomPanel({ code: 'KTRMW', link: inviteLink(location.origin, 'KTRMW'), mode: view.mode, share: touch, onMode: none, onPlay: none, onLeave: none })
    room.update(view.mode, players, 1, true)
    add(root, room.el)
  }
}
add(root, h('div', { class: 'rotate' }, 'Turn your phone sideways'))
