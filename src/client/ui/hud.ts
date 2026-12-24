// Everything shown during a match: the display, the scoreboard and the results.
import { MODES, PLAYER, RESPAWN_SECONDS, WEAPONS } from '../../shared/constants.ts'
import type { GameEvent, Player, Snapshot } from '../../shared/types.ts'
import type { CameraState } from '../render/api.ts'
import { add, h, text } from './dom.ts'
import { bearing, buggyHint, clock, crosshairGap, markers, ranked, teamName, verdict } from './logic.ts'

const WEAPON_NAMES = { rifle: 'Rifle', shotgun: 'Shotgun', sniper: 'Sniper', rocket: 'Rocket launcher', smg: 'SMG', lmg: 'Machine gun', burst: 'Burst rifle', pistol: 'Pistol', duck: 'Duck launcher', blower: 'Air cannon' }
const CAUSES = { ...WEAPON_NAMES, rocket: 'Rocket', buggy: 'Buggy', zone: 'Zone', fall: 'Sea', lava: 'Lava', bomb: 'Party bomb', turret: 'Turret' }
const FEED_MS = 5000

export interface HudOptions {
  touch: boolean
  /** Milliseconds. */
  now?: () => number
  onPause(): void
  onScores(): void
}

function table(s: Snapshot, selfId: number) {
  const teams = MODES[s.mode].teams
  const rows = (players: Player[]) => ranked(players).map((p) => h('tr', { class: p.id === selfId ? 'me' : '' },
    h('th', { scope: 'row' }, p.name, p.bot && h('small', {}, ' bot')),
    h('td', {}, String(p.score)), h('td', {}, String(p.kills)), h('td', {}, String(p.deaths))))
  const one = (title: string, players: Player[], cls: string) => h('table', { class: cls },
    h('thead', {}, h('tr', {}, h('th', {}, title), h('td', {}, 'Score'), h('td', {}, 'Kills'), h('td', {}, 'Deaths'))),
    h('tbody', {}, ...rows(players)))
  return h('div', { class: 'tables' }, ...(teams
    ? ([1, 2] as const).map((t) => one(`${teamName(t)} ${s.teamScores[t]}`, s.players.filter((p) => p.team === t), `team${t}`))
    : [one('Player', s.players, '')]))
}

export function createHud(o: HudOptions) {
  const now = o.now ?? (() => performance.now())
  const div = (cls: string, ...c: (Node | string)[]) => h('div', { class: cls }, ...c)

  const timer = div('timer'), score = div('score'), ping = div('ping')
  const marks = div('marks'), banner = div('banner'), feed = div('feed'), hint = div('hint')
  const crosshair = div('crosshair', h('i'), h('i'), h('i'), h('i'))
  const hitmark = div('hitmark', h('i'), h('i'), h('i'), h('i'))
  const reloadFill = h('i'), reload = div('reload', reloadFill)
  const hurt = div('hurt')
  const hp = h('b'), hpFill = h('i'), health = div('health', hp, div('bar', hpFill))
  const rounds = h('b'), mag = h('small'), weapon = h('span'), ammo = div('ammo', rounds, mag, weapon)
  const down = div('down'), board = div('board'), results = div('results')
  const tools = div('tools',
    h('button', { type: 'button', class: 'btn', onclick: o.onScores }, 'Scores'),
    h('button', { type: 'button', class: 'btn', onclick: o.onPause }, 'Menu'))
  const el = h('section', { class: 'hud' },
    hurt, div('top', score, timer), ping, marks, banner, feed, crosshair, hitmark, reload, hint, health, ammo, down, tools, board, results)

  let view: Snapshot | null = null
  let selfId = -1
  let held = false, toggled = false
  let boardAt = -1e9, resultsShown = false
  let kick = 0, hitAt = -1e9, hurtAt = -1e9, hurtFrom: { x: number; z: number } | null = null
  let bannerAt = -1e9, reloadAt: number | null = null, diedAt: number | null = null
  let markKey = ''
  const lines: { el: HTMLElement; at: number }[] = []
  const name = (id: number) => id === selfId ? 'You' : view?.players.find((p) => p.id === id)?.name ?? 'Someone'
  const show = (e: HTMLElement, on: boolean) => { if (e.hidden === on) e.hidden = !on }
  for (const e of [board, results, down, reload, hint]) e.hidden = true

  function events(ev: GameEvent[], self: number) {
    selfId = self
    const t = now()
    for (const e of ev) {
      if (e.t === 'shot' && e.by === self) kick = Math.min(0.05, kick + 0.012)
      else if (e.t === 'hit' && e.by === self && e.to !== self) {
        // A headshot is not overwritten by a body hit from the same blast.
        if (e.head || t - hitAt > 120 || !hitmark.classList.contains('head')) hitmark.classList.toggle('head', e.head)
        hitAt = t
      }
      if (e.t === 'hit' && e.to === self) {
        hurtFrom = view?.players.find((p) => p.id === e.by)?.pos ?? null
        hurtAt = t
      } else if (e.t === 'kill') {
        const line = div(e.by === self || e.to === self ? 'line me' : 'line',
          ...(e.by === null || e.by === e.to ? [] : [h('b', {}, name(e.by))]),
          h('span', {}, CAUSES[e.weapon]), h('b', {}, name(e.to)))
        add(feed, line)
        lines.push({ el: line, at: t })
        if (lines.length > 4) lines.shift()!.el.remove()
        if (e.to === self) diedAt = t
      } else if (e.t === 'objective') {
        text(banner, e.text)
        banner.dataset.team = String(e.team)
        bannerAt = t
      }
    }
  }

  function update(s: Snapshot, self: number, cam: CameraState, pingMs: number, height: number, unlocked = false) {
    view = s
    selfId = self
    const t = now()
    const me = s.players.find((p) => p.id === self)
    const playing = s.phase === 'playing'
    el.classList.toggle('over', !playing)

    text(timer, clock(s.timeLeft))
    const { teams, target, name: modeName } = MODES[s.mode]
    if (teams) {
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

    while (lines.length && t - lines[0].at > FEED_MS) lines.shift()!.el.remove()
    show(banner, t - bannerAt < 3000)

    const list = me?.alive && playing ? markers(s, me.yaw === cam.yaw ? me : { ...me, yaw: cam.yaw }) : []
    const key = list.map((m) => `${m.label}${m.team}`).join()
    if (key !== markKey) {
      markKey = key
      marks.replaceChildren(...list.map((m) => div(`mark team${m.team}`, h('i'), h('span', {}, m.label), h('b'))))
    }
    list.forEach((m, i) => {
      const row = marks.children[i] as HTMLElement
      row.style.setProperty('--angle', `${m.angle}rad`)
      text(row.lastElementChild!, `${m.distance} m`)
    })

    const alive = !!me?.alive && playing
    show(health, !!me?.alive)
    show(ammo, !!me?.alive)
    show(crosshair, alive && cam.mode !== 'top' && !(me!.vehicle !== null && me!.seat === 0))
    if (me) {
      text(hp, String(Math.ceil(me.hp)))
      hpFill.style.width = `${me.hp / PLAYER.hp * 100}%`
      health.classList.toggle('low', me.hp <= 35)
      const def = WEAPONS[me.weapon], left = me.ammo[me.weapon] ?? 0
      text(rounds, String(left))
      text(mag, `/ ${def.mag}`)
      text(weapon, me.reloading ? 'Reloading' : left === 0 ? 'Empty' : WEAPON_NAMES[me.weapon])
      ammo.classList.toggle('low', left <= def.mag * 0.2)
      reloadAt = me.reloading ? reloadAt ?? t : null
      show(reload, reloadAt !== null && alive)
      if (reloadAt !== null) reloadFill.style.width = `${Math.min(1, (t - reloadAt) / (def.reload * 1000)) * 100}%`
      kick *= 0.9
      crosshair.style.setProperty('--gap', `${crosshairGap(me.weapon, cam.aiming, kick, height)}px`)
    }

    hitmark.style.opacity = t - hitAt < 180 ? '1' : '0'
    const hurting = Math.max(0, 1 - (t - hurtAt) / 900)
    hurt.style.opacity = String(hurting)
    if (hurting && me) {
      hurt.classList.toggle('all', !hurtFrom)
      if (hurtFrom) hurt.style.setProperty('--angle', `${bearing(me.pos, cam.yaw, hurtFrom)}rad`)
    }

    const buggy = me && playing ? buggyHint(s, me) : null
    const click = unlocked && playing && !!me?.alive && cam.mode !== 'top'
    show(hint, click || buggy !== null)
    if (click) text(hint, 'Click to aim')
    else if (buggy) text(hint, `${o.touch ? 'Tap Use' : 'Press E'} to ${buggy === 'exit' ? 'get out' : 'get in the buggy'}`)

    const dead = !!me && !me.alive && playing
    show(down, dead)
    if (!dead) diedAt = null
    else {
      diedAt ??= t
      text(down, s.mode === 'zone' ? 'You are out until the next match' : `Back in ${Math.max(1, Math.ceil(RESPAWN_SECONDS - (t - diedAt) / 1000))}`)
    }

    const open = playing && (held || toggled)
    show(board, open)
    show(results, !playing)
    // The tables are rebuilt a few times a second, not every frame.
    if ((open || !playing) && (t - boardAt > 250 || resultsShown === playing)) {
      boardAt = t
      resultsShown = !playing
      if (open) board.replaceChildren(h('h2', {}, modeName), table(s, self))
      else results.replaceChildren(h('h2', {}, verdict(s, self)), table(s, self), h('p', {}, `Next match in ${Math.max(0, Math.ceil(s.timeLeft))}`))
    }
  }

  return {
    el, events, update,
    /** Held by Tab. */
    hold(on: boolean) { held = on; boardAt = -1e9 },
    /** Switched by the button. */
    toggle() { toggled = !toggled; boardAt = -1e9 },
  }
}
