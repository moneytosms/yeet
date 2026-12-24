// Everything shown during a match: display, cooldowns, scope, chaos banner, single hint, feed + shouts, speed streaks, scoreboard and results.
import { CHAOS, CHAOS_NAMES, CLASSES, HOOK, MODES, RESPAWN_SECONDS, WEAPONS } from '../../shared/constants.ts'
import type { ClassId, GameEvent, Player, Snapshot } from '../../shared/types.ts'
import type { CameraState } from '../render/api.ts'
import { createAwardTracker, type Award } from './awards.ts'
import { createKillTracker } from './banter.ts'
import { add, h, text } from './dom.ts'
import { CHAOS_SLAM_MS, CLASS_IDS, GADGET_NAMES, WEAPON_NAMES, bearing, buggyHint, clock, crosshairGap, markers, pickHint, ranked, speedStreakIntensity, teamName, verdict } from './logic.ts'

const FEED_MS = 5500
const SHOUT_MS = 4000
const HIT_MS = 95
const HEAD_HIT_MS = 120
const CD_R = 16
const CD_C = 2 * Math.PI * CD_R

export interface HudOptions {
  touch: boolean
  /** Milliseconds. */
  now?: () => number
  onPause(): void
  onScores(): void
  onPickClass?(cls: ClassId): void
  hints?: { grapple: boolean; ability: boolean }
  onHintUsed?(kind: 'grapple' | 'ability'): void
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

function cdSlot(keycap: string, label: string, cls: string) {
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  ring.setAttribute('viewBox', '0 0 40 40')
  ring.setAttribute('class', 'cd-svg')
  ring.setAttribute('aria-hidden', 'true')
  const track = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  track.setAttribute('cx', '20'); track.setAttribute('cy', '20'); track.setAttribute('r', String(CD_R))
  track.setAttribute('class', 'cd-track')
  const fill = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  fill.setAttribute('cx', '20'); fill.setAttribute('cy', '20'); fill.setAttribute('r', String(CD_R))
  fill.setAttribute('class', 'cd-fill')
  fill.setAttribute('stroke-dasharray', CD_C.toFixed(2))
  fill.setAttribute('stroke-dashoffset', '0')
  ring.appendChild(track)
  ring.appendChild(fill)
  const keyEl = h('em', { class: 'cd-key' }, keycap)
  const numEl = h('b', { class: 'cd-sec' })
  const lblEl = h('span', { class: 'cd-lbl' }, label)
  const el = h('div', { class: `cd-slot ${cls}` },
    h('div', { class: 'cd-dial' }, ring, keyEl, numEl),
    lblEl)
  return {
    el,
    update(wait: number, max: number, nextLabel?: string) {
      const cooling = wait > 0.05 && max > 0
      el.classList.toggle('cooling', cooling)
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

export function createHud(o: HudOptions) {
  const now = o.now ?? (() => performance.now())
  const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const div = (cls: string, ...c: (Node | string)[]) => h('div', { class: cls }, ...c)

  const speedLines = buildSpeedLines()
  const timer = div('timer'), score = div('score'), ping = div('ping')
  const marks = div('marks'), banner = div('banner')
  const hint = div('hint')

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
  const top = div('top', topRow, score)

  // Scope overlay for guns with zoom.
  const scopeDist = h('b'), scopeZoom = h('em')
  const scope = div('scope',
    div('scope-ring',
      div('scope-cross-h'),
      div('scope-cross-v'),
      div('scope-mil-h', h('i'), h('i'), h('i'), h('i')),
      div('scope-mil-v', h('i'), h('i'), h('i'), h('i')),
      div('scope-dot'),
      div('scope-readout', scopeZoom, scopeDist)))

  const crosshair = div('crosshair', h('i'), h('i'), h('i'), h('i'))
  const hitmark = div('hitmark', h('i'), h('i'), h('i'), h('i'))
  const reloadFill = h('i'), reload = div('reload', reloadFill)
  const hurt = div('hurt')

  // Lower-left vitals cluster: class + health bar, ammo right beside it.
  const clsLabel = h('span', { class: 'cls-tag' })
  const hp = h('b'), hpFill = h('i'), health = div('health', clsLabel, div('hp-row', hp, div('bar', hpFill)))
  const rounds = h('b'), mag = h('small'), weapon = h('span'), ammo = div('ammo', weapon, div('ammo-row', rounds, mag))
  const vitals = div('vitals', health, div('vitals-sep', ''), ammo)

  // Desktop cooldown dials for Grapple and Ability above vitals.
  const hookSlot = cdSlot('E', 'Hook', 'hook')
  const abilitySlot = cdSlot('Q', 'Ability', 'ability')
  const cooldowns = div('cooldowns', hookSlot.el, abilitySlot.el)

  // Active gadget health bar for your own gadget(s).
  const gadgets = div('gadgets')

  // Respawn countdown + quick one-tap class chips.
  const downText = h('div', { class: 'down-text' })
  const respawnButtons = CLASS_IDS.map((id, n) =>
    h('button', {
      type: 'button',
      class: 'respawn-cls',
      onclick: () => { pendingClass = id; o.onPickClass?.(id); syncRespawnCls() },
    }, !o.touch && h('kbd', {}, String(n + 1)), CLASSES[id].name))
  const respawnPick = div('respawn-pick',
    h('span', { class: 'respawn-lbl' }, 'Next spawn kit'),
    div('respawn-row', ...respawnButtons))
  const down = div('down', downText, respawnPick)

  const board = div('board'), results = div('results')
  const tools = div('tools',
    h('button', { type: 'button', class: 'btn', onclick: o.onScores }, 'Scores'),
    h('button', { type: 'button', class: 'btn', onclick: o.onPause }, 'Menu'))

  const el = h('section', { class: 'hud' },
    speedLines, scope, hurt, top, ping, marks, chaosSlam, banner, feedWrap,
    crosshair, hitmark, reload, hint, cooldowns, gadgets, vitals, down, tools, board, results)

  const kills = createKillTracker(now)
  const awards = createAwardTracker()
  let usedGrapple = o.hints?.grapple ?? false
  let usedAbility = o.hints?.ability ?? false
  let pendingClass: ClassId | null = null
  let fixedAwards: Award[] | null = null
  let scopeDistance: number | null = null
  let forcedChaosAge: number | null = null
  let forcedSpeed: number | null = null
  let chaosKindShown: string | null = null
  let chaosStartedAt = -1e9

  let view: Snapshot | null = null
  let selfId = -1
  let lastFrame = now()
  let lastPhase: Snapshot['phase'] | null = null
  let held = false, toggled = false
  let boardAt = -1e9, resultsShown = false
  let kick = 0, hitAt = -1e9, hitHead = false, hurtAt = -1e9, hurtFrom: { x: number; z: number } | null = null
  let bannerAt = -1e9, shoutAt = -1e9, reloadAt: number | null = null, diedAt: number | null = null
  let markKey = ''
  let gadgetKey = ''
  let smoothSpeed = 0
  const lines: { el: HTMLElement; at: number }[] = []
  const name = (id: number) => id === selfId ? 'You' : view?.players.find((p) => p.id === id)?.name ?? 'Someone'
  const show = (e: HTMLElement, on: boolean) => { if (e.hidden === on) e.hidden = !on }
  for (const e of [board, results, down, reload, hint, chaosSlam, chaosDock, scope, shout, gadgets]) e.hidden = true

  function markUsed(kind: 'grapple' | 'ability') {
    if (kind === 'grapple' && !usedGrapple) { usedGrapple = true; o.onHintUsed?.('grapple') }
    if (kind === 'ability' && !usedAbility) { usedAbility = true; o.onHintUsed?.('ability') }
  }

  function syncRespawnCls(active?: ClassId) {
    const pick = pendingClass ?? active
    respawnButtons.forEach((btn, i) => {
      const id = CLASS_IDS[i]
      const on = id === pick
      btn.classList.toggle('active', on)
      btn.setAttribute('aria-pressed', String(on))
    })
  }

  function events(ev: GameEvent[], self: number) {
    selfId = self
    const t = now()
    awards.events(ev, view)
    const killLines = kills.feed(ev, view, name)
    let kIdx = 0
    for (const e of ev) {
      if (e.t === 'shot' && e.by === self) kick = Math.min(0.05, kick + 0.012)
      else if (e.t === 'hit' && e.by === self && e.to !== self) {
        if (e.head || t - hitAt > 90 || !hitHead) {
          hitHead = e.head
          hitmark.classList.toggle('head', e.head)
        }
        hitAt = t
      } else if (e.t === 'hook' && e.by === self) {
        markUsed('grapple')
      } else if (e.t === 'ability' && e.by === self) {
        markUsed('ability')
      } else if (e.t === 'chaos') {
        chaosKindShown = e.kind
        chaosStartedAt = t
      } else if (e.t === 'phase' && e.phase === 'playing') {
        awards.reset()
        kills.reset()
      }
      if (e.t === 'hit' && e.to === self) {
        hurtFrom = view?.players.find((p) => p.id === e.by)?.pos ?? null
        hurtAt = t
      } else if (e.t === 'kill') {
        const k = killLines[kIdx++]
        const mine = k.by === self || k.to === self
        const line = div(mine ? 'line me' : 'line',
          ...(k.by === null || k.by === k.to ? [] : [h('b', {}, name(k.by))]),
          h('span', {}, k.cause),
          h('b', {}, name(k.to)))
        add(feed, line)
        lines.push({ el: line, at: t })
        if (lines.length > 4) lines.shift()!.el.remove()
        if (k.shout && (mine || k.kind === 'duck' || k.kind === 'decoy' || k.kind === 'roof' || k.kind === 'bomb' || k.kind === 'long')) {
          text(shout, k.shout)
          shout.dataset.kind = k.kind ?? ''
          shoutAt = t
        }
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
    const dt = Math.min(0.25, Math.max(0, (t - lastFrame) / 1000))
    lastFrame = t

    if (lastPhase === 'results' && s.phase === 'playing') {
      awards.reset()
      kills.reset()
      fixedAwards = null
    }
    lastPhase = s.phase
    awards.sample(s, dt)

    const me = s.players.find((p) => p.id === self)
    if (me && pendingClass === me.cls) pendingClass = null
    if (me && me.hook !== null) markUsed('grapple')
    if (me && me.hookWait > 0.1) markUsed('grapple')
    if (me && me.abilityWait > 0.1) markUsed('ability')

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

    // Objective + off-height teammate markers with verticality arrow
    const list = me?.alive && playing ? markers(s, me.yaw === cam.yaw ? me : { ...me, yaw: cam.yaw }) : []
    const key = list.map((m) => `${m.label}|${m.team}|${m.dy >= 3 ? 'is-up' : m.dy <= -3 ? 'is-down' : ''}`).join(',')
    if (key !== markKey) {
      markKey = key
      marks.replaceChildren(...list.map((m) => {
        const elev = m.dy >= 3 ? 'is-up' : m.dy <= -3 ? 'is-down' : ''
        return div(`mark team${m.team}`, h('i', { class: 'dir' }), h('span', {}, m.label), h('b'), h('em', { class: `elev ${elev}` }))
      }))
    }
    list.forEach((m, i) => {
      const row = marks.children[i] as HTMLElement
      row.style.setProperty('--angle', `${m.angle}rad`)
      text(row.children[2]!, `${m.distance} m`)
      const elev = row.children[3] as HTMLElement
      if (Math.abs(m.dy) >= 3) {
        elev.hidden = false
        elev.className = `elev ${m.dy > 0 ? 'is-up' : 'is-down'}`
        text(elev, `${m.dy > 0 ? '+' : ''}${m.dy} m`)
      } else {
        elev.hidden = true
      }
    })

    const alive = !!me?.alive && playing
    const wDef = me ? WEAPONS[me.weapon] : null
    const scoped = alive && cam.mode !== 'top' && cam.aiming && !!(wDef?.zoom) && !(me!.vehicle !== null && me!.seat === 0)
    show(scope, scoped)
    el.classList.toggle('scoped', scoped)
    if (scoped && wDef?.zoom) {
      text(scopeZoom, `${wDef.zoom}x`)
      text(scopeDist, scopeDistance !== null ? (scopeDistance >= 319 ? '>320 m' : `${Math.round(scopeDistance)} m`) : '-- m')
    }

    // Speed streaks around the screen edges (off under reduced motion).
    const wantSpeed = !alive || scoped || reducedMotion ? 0 : (forcedSpeed !== null ? forcedSpeed : speedStreakIntensity(me))
    smoothSpeed = forcedSpeed !== null ? wantSpeed : smoothSpeed + (wantSpeed - smoothSpeed) * (1 - Math.exp(-10 * (dt || 0.016)))
    if (smoothSpeed < 0.02) smoothSpeed = 0
    speedLines.style.opacity = String(smoothSpeed.toFixed(2))
    speedLines.classList.toggle('active', smoothSpeed > 0.04)

    show(vitals, !!me?.alive)
    show(cooldowns, alive && !o.touch)
    show(crosshair, alive && !scoped && cam.mode !== 'top' && !(me!.vehicle !== null && me!.seat === 0))

    if (me) {
      const cDef = CLASSES[me.cls]
      text(clsLabel, pendingClass && pendingClass !== me.cls ? `${cDef.name} → ${CLASSES[pendingClass].name}` : cDef.name)
      text(hp, String(Math.ceil(me.hp)))
      hpFill.style.width = `${Math.max(0, Math.min(100, me.hp / cDef.hp * 100))}%`
      health.classList.toggle('low', me.hp <= cDef.hp * 0.35)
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
      hookSlot.update(me.hookWait, HOOK.cooldown)
      abilitySlot.update(me.abilityWait, cDef.cooldown, cDef.ability)
    }

    // Own gadget health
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

    // Crisp, quick, compact hit marker that never covers the target.
    const hitSpan = hitHead ? HEAD_HIT_MS : HIT_MS
    const hitAge = t - hitAt
    if (hitAge >= 0 && hitAge < hitSpan) {
      const k = 1 - hitAge / hitSpan
      hitmark.style.opacity = String((0.35 + k * 0.65).toFixed(2))
      hitmark.style.transform = `scale(${(0.88 + k * 0.22).toFixed(2)})`
    } else {
      hitmark.style.opacity = '0'
    }

    const hurting = Math.max(0, 1 - (t - hurtAt) / 700)
    hurt.style.opacity = String(hurting)
    if (hurting && me) {
      hurt.classList.toggle('all', !hurtFrom)
      if (hurtFrom) hurt.style.setProperty('--angle', `${bearing(me.pos, cam.yaw, hurtFrom)}rad`)
    }

    // At most ONE hint at a time: click-to-aim > buggy > grapple > ability.
    const buggy = me && playing ? buggyHint(s, me) : null
    const click = unlocked && playing && !!me?.alive && cam.mode !== 'top'
    const teach: 'grapple' | 'ability' | null = alive && !scoped && (!usedGrapple || !usedAbility)
      ? (!usedGrapple ? 'grapple' : 'ability')
      : null
    const hintText = me && playing && !scoped ? pickHint({ click, buggy, teach, cls: me.cls, touch: o.touch }) : null
    show(hint, hintText !== null)
    if (hintText !== null) text(hint, hintText)

    const dead = !!me && !me.alive && playing
    show(down, dead)
    if (!dead) diedAt = null
    else {
      diedAt ??= t
      text(downText, s.mode === 'zone' ? 'You are out until the next match' : `Back in ${Math.max(1, Math.ceil(RESPAWN_SECONDS - (t - diedAt) / 1000))}`)
      show(respawnPick, s.mode !== 'zone' && !!o.onPickClass)
      syncRespawnCls(me.cls)
    }

    const open = playing && (held || toggled)
    show(board, open)
    show(results, !playing)
    if ((open || !playing) && (t - boardAt > 250 || resultsShown === playing)) {
      boardAt = t
      resultsShown = !playing
      if (open) board.replaceChildren(h('h2', {}, modeName), table(s, self))
      else {
        const list = fixedAwards ?? awards.pick(s.players, 3)
        const awardCards = h('div', { class: 'awards' },
          ...list.map((a) => h('div', { class: `award${a.playerId === self ? ' me' : ''}` },
            h('span', { class: 'aw-title' }, a.title),
            h('strong', {}, a.playerName),
            h('em', {}, a.stat),
            h('small', {}, a.line))))
        results.replaceChildren(
          h('h2', {}, verdict(s, self)),
          awardCards,
          table(s, self),
          h('p', { class: 'next-match' }, `Next match in ${Math.max(0, Math.ceil(s.timeLeft))}`))
      }
    }
  }

  return {
    el, events, update,
    /** Held by Tab. */
    hold(on: boolean) { held = on; boardAt = -1e9 },
    /** Switched by the button. */
    toggle() { toggled = !toggled; boardAt = -1e9 },
    /** Distance under the crosshair for the scope readout. */
    setScopeDistance(dist: number | null) { scopeDistance = dist },
    /** Shows a queued class change until the next spawn applies it. */
    setPendingClass(cls: ClassId | null) { pendingClass = cls; syncRespawnCls() },
    /** Preview hook to show custom awards without waiting for a full match. */
    setAwards(list: Award[]) { fixedAwards = list; boardAt = -1e9 },
    /** Preview hook to inspect chaos slam (< 2000 ms) vs docked strip (>= 2000 ms). */
    setChaosAge(ms: number | null) { forcedChaosAge = ms },
    /** Preview hook to inspect edge speed streaks (0..1). */
    setSpeedStreaks(intensity: number | null) { forcedSpeed = intensity },
    /** Update first-time hint flags dynamically. */
    setHints(next: { grapple: boolean; ability: boolean }) { usedGrapple = next.grapple; usedAbility = next.ability },
    /** Reset match-scoped trackers (e.g. when changing maps). */
    resetMatch() { awards.reset(); kills.reset(); fixedAwards = null; markKey = ''; gadgetKey = ''; chaosKindShown = null; smoothSpeed = 0 },
  }
}
