// The build bar: what the next press puts up, how many pieces are left, and why a spot will not do.
import { buildingOpen, carried } from '../../shared/build.ts'
import { BUILD, PIECE_NAMES } from '../../shared/constants.ts'
import type { MovingPlayer } from '../../shared/sim.ts'
import type { PieceKind, Snapshot } from '../../shared/types.ts'
import { boundKey, keyLabel, type ActionId, type Keys } from '../input/keys.ts'
import type { CameraState } from '../render/api.ts'
import { h, text } from './dom.ts'
import './build.css'

const KINDS: PieceKind[] = ['wall', 'floor', 'ramp']
const ICON: Record<PieceKind, string> = {
  wall: 'M3 5h18v14H3zM3 9.7h18M3 14.3h18M9 5v4.7M15 9.7v4.6M9 14.3V19',
  floor: 'M12 6l10 6-10 6L2 12zM7 9l10 6M17 9L7 15',
  ramp: 'M2 19h20V6zM12 12.5V19',
}
const PAD_KEYS = ['◀', '▲', '▶'], GUNS: ActionId[] = ['gun1', 'gun2', 'gun3']

function icon(kind: PieceKind) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  path.setAttribute('d', ICON[kind])
  svg.appendChild(path)
  return svg
}

export function createBuildBar(touch: boolean) {
  const key = h('kbd', {}, 'B'), offer = h('div', { class: 'bb-offer' }, key, h('span', {}, 'Build'))
  const kinds = KINDS.map((k) => {
    const label = h('kbd', {})
    return { kind: k, label, el: h('div', { class: 'bb-kind' }, !touch && label, icon(k) as unknown as Node, h('span', {}, PIECE_NAMES[k])) }
  })
  const pips = Array.from({ length: BUILD.hold }, () => h('i', {})), left = h('b', {})
  const keys = h('span', { class: 'bb-keys' })
  const row = h('div', { class: 'bb-row' }, ...kinds.map((k) => k.el))
  const bar = h('div', { class: 'bb-bar' }, !touch && row, h('div', { class: 'bb-stock' }, left, h('div', { class: 'bb-pips' }, ...pips)), !touch && keys)
  const why = h('div', { class: 'bb-why', role: 'status' })
  const el = h('div', { class: `build-bar${touch ? ' is-touch' : ''}` }, why, bar, offer)
  return {
    el,
    update(view: Snapshot, selfId: number, cam: CameraState, bound: Keys, device: 'mouse' | 'touch' | 'pad' = 'mouse') {
      const me: MovingPlayer | undefined = view.players.find((p) => p.id === selfId), { build } = cam
      const open = buildingOpen(view) && !!me?.alive && me.vehicle === null && !(view.mode === 'infection' && me.team === 1)
      el.hidden = !open || !!cam.scoped
      if (el.hidden) return
      const pad = device === 'pad', name = (id: ActionId) => keyLabel(boundKey(bound, id))
      bar.hidden = !build
      offer.hidden = !!build || (touch && !pad)
      text(key, pad ? '▼' : name('build'))
      const n = carried(me!), reason = !build ? '' : n < 1 ? 'Out of pieces' : build.plan?.why && build.plan.why !== 'Already built' ? build.plan.why : ''
      why.hidden = !reason
      if (reason) text(why, reason)
      if (!build) return
      kinds.forEach((k, i) => { k.el.classList.toggle('on', k.kind === build.kind); text(k.label, pad ? PAD_KEYS[i] : name(GUNS[i])) })
      text(left, String(n))
      left.classList.toggle('none', n < 1)
      // The next one on its way fills up.
      const part = 1 - (((me!.move?.spent ?? 0) / (BUILD.every * 30)) % 1 || 1)
      pips.forEach((p, i) => p.style.setProperty('--fill', i < n ? '1' : i === n ? part.toFixed(2) : '0'))
      text(keys, pad ? 'RT place   LT turn   ▼ guns' : `LMB place   RMB turn   ${name('build')} guns`)
    },
  }
}
