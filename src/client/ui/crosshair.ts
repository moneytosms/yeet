// What sits round the middle of the screen while shooting: crosshair, hit marker, damage numbers, and where you were hit from.
import { FOES, WEAPONS } from '../../shared/constants.ts'
import type { GameEvent, Snapshot, Vec3, WeaponId } from '../../shared/types.ts'
import type { CameraState, GameRenderer } from '../render/api.ts'
import { h, text } from './dom.ts'
import { bearing } from './logic.ts'
import './crosshair.css'

type Kind = 'body' | 'head' | 'kill'
const RANK: Record<Kind, number> = { body: 0, head: 1, kill: 2 }
/** Milliseconds each marker stays, and hits on one target this close together share a number. */
const MARK_MS: Record<Kind, number> = { body: 130, head: 170, kill: 300 }, STACK_MS = 900, NUMBER_MS = 650, HURT_MS = 1000
/** Guns whose rounds spread out show it as a ring; the ones aimed through a scope only need a dot from the hip. */
const SHAPE: Partial<Record<WeaponId, 'round' | 'dot'>> = { shotgun: 'round', blower: 'round', sniper: 'dot', claws: 'dot', bonk: 'dot' }
const LOAD_R = 17, LOAD = 2 * Math.PI * LOAD_R

function drawing(cls: string, view: string, inner: string) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  el.setAttribute('viewBox', view)
  el.setAttribute('class', cls)
  el.innerHTML = inner
  return el
}
/** A crescent at the top of a ring, thin at both ends. */
const ARC = '<path d="M-52 -80A95.4 95.4 0 0 1 52 -80A106 106 0 0 0 -52 -80Z" fill="#e2492a"/>'

export function createCrosshair() {
  const ring = drawing('xh-ring', '-50 -50 100 100', '<circle r="40" pathLength="160"/>')
  const lines = ['v', 'v', 'h', 'h'].map((c) => h('i', { class: c })), dot = h('i')
  const cross = h('div', { class: 'xh-cross' }, ...lines, dot, ring)
  const load = drawing('xh-load', '-20 -20 40 40', `<circle r="${LOAD_R}"/><circle r="${LOAD_R}"/>`), fill = load.lastElementChild!
  const hit = h('div', { class: 'xh-hit' }, ...Array.from({ length: 4 }, () => h('i')))
  const numbers = Array.from({ length: 6 }, () => ({ el: h('b', { class: 'xh-num' }), id: NaN, sum: 0, at: -1e9, kind: 'body' as Kind, pos: { x: 0, y: 0, z: 0 } }))
  const hurts = Array.from({ length: 3 }, () => ({ el: drawing('xh-from', '-130 -130 260 260', ARC), by: NaN, at: -1e9, pos: { x: 0, y: 0, z: 0 } }))
  const el = h('div', { class: 'xh' }, ...hurts.map((a) => a.el), cross, load, hit, ...numbers.map((n) => n.el))
  let view: Snapshot | null = null, hitAt = -1e9, hitKind: Kind = 'body', gap = 6

  const mark = (kind: Kind, t: number) => {
    // A body hit does not wipe out the mark of a kill.
    if (t - hitAt < MARK_MS[hitKind] * 0.6 && RANK[kind] < RANK[hitKind]) return
    hitKind = kind
    hitAt = t
    hit.className = `xh-hit ${kind}`
  }
  const count = (id: number, dmg: number, kind: Kind, pos: Vec3, t: number) => {
    const open = numbers.find((n) => n.id === id && t - n.at < STACK_MS), n = open ?? numbers.reduce((a, b) => (b.at < a.at ? b : a))
    if (!open) { n.id = id; n.sum = 0; n.kind = 'body' }
    n.sum += dmg
    if (RANK[kind] >= RANK[n.kind]) n.kind = kind
    n.at = t
    n.pos = pos
    text(n.el, String(Math.round(n.sum)))
    n.el.className = `xh-num ${n.kind}`
  }

  return {
    el,
    events(ev: GameEvent[], self: number) {
      const t = performance.now()
      for (const e of ev) {
        if ((e.t === 'hit' || e.t === 'foehit') && e.by === self && !(e.t === 'hit' && e.to === self)) {
          const kind = e.head ? 'head' : 'body'
          mark(kind, t)
          // Foes and players count their ids separately.
          count(e.t === 'hit' ? e.to : -1 - e.to, e.dmg, kind, e.pos, t)
        } else if (e.t === 'kill' && e.by === self && e.to !== self) {
          mark('kill', t)
          const n = numbers.find((n) => n.id === e.to && t - n.at < STACK_MS)
          if (n) { n.kind = 'kill'; n.el.className = 'xh-num kill' }
        } else if (e.t === 'foedown' && e.by === self) mark('kill', t)
        if (e.t === 'hit' && e.to === self && e.by !== self) {
          const a = hurts.find((a) => a.by === e.by) ?? hurts.reduce((a, b) => (b.at < a.at ? b : a)), from = view?.players.find((p) => p.id === e.by)?.pos
          if (from) { a.by = e.by; a.at = t; a.pos = { ...from } }
        }
      }
    },
    update(s: Snapshot, selfId: number, cam: CameraState, aim: { spread: number; on: boolean }, renderer: GameRenderer) {
      view = s
      const t = performance.now(), me = s.players.find((p) => p.id === selfId), up = !!me?.alive && s.phase === 'playing'
      const sighted = !!me && cam.mode === 'first' && cam.aiming && !me.reloading && !!WEAPONS[me.weapon].zoom
      const shown = up && cam.mode !== 'top' && !cam.scoped && !cam.build && !(me.vehicle !== null && me.seat === 0)
      cross.style.opacity = shown && !sighted ? (me.reloading ? '.45' : '1') : '0'
      if (shown) {
        const shape = SHAPE[me.weapon]
        cross.className = `xh-cross ${shape ?? ''}${aim.on ? ' on' : ''}`
        // How big that spread is through this lens.
        const { from, dir } = renderer.aim(), flat = Math.hypot(dir.x, dir.z) || 1, k = Math.tan(aim.spread)
        const lift = { x: from.x + dir.x - dir.x / flat * dir.y * k, y: from.y + dir.y + flat * k, z: from.z + dir.z - dir.z / flat * dir.y * k }
        const a = renderer.project?.({ x: from.x + dir.x, y: from.y + dir.y, z: from.z + dir.z }), b = renderer.project?.(lift)
        const want = a && b ? Math.abs(b.y - a.y) : 6
        // Opens at once, closes softly.
        gap = want > gap ? want : gap + (want - gap) * 0.3
        const out = Math.max(4, gap) + 4.5
        ;[[0, -out], [0, out], [-out, 0], [out, 0]].forEach(([x, y], i) => { lines[i].style.transform = `translate(${x!.toFixed(1)}px, ${y!.toFixed(1)}px)` })
        if (shape === 'round') ring.style.transform = `scale(${(Math.max(10, gap) / 40).toFixed(3)})`
      }
      const def = me && WEAPONS[me.weapon], left = me ? (me.ammo[me.weapon] ?? 0) / def!.mag : 1, low = left <= 0.25 && !def?.melee
      load.style.opacity = up && !cam.build && cam.mode !== 'top' && (me.reloading || (low && shown && !sighted)) ? '1' : '0'
      if (me) {
        fill.setAttribute('stroke-dasharray', `${((me.reloading ? me.reload : left) * LOAD).toFixed(1)} 200`)
        ;(fill as SVGElement).style.stroke = me.reloading ? '' : '#ff8d6b'
      }

      const age = (t - hitAt) / MARK_MS[hitKind]
      hit.style.opacity = age < 1 ? String(Math.min(1, 2.2 * (1 - age))) : '0'
      // Snaps in and settles; a kill springs outwards.
      if (age < 1) hit.style.transform = `scale(${(hitKind === 'kill' ? 0.8 + 0.45 * (1 - (1 - age) ** 3) : 1.25 - 0.3 * Math.min(1, age * 3)).toFixed(3)})`
      for (const n of numbers) {
        const old = (t - n.at) / NUMBER_MS
        if (old >= 1) { if (n.el.style.opacity !== '0') n.el.style.opacity = '0'; continue }
        const who = n.id >= 0 ? s.players.find((p) => p.id === n.id) : undefined, foe = n.id < 0 ? s.foes.find((f) => f.id === -1 - n.id) : undefined
        if (who?.alive) n.pos = { x: who.pos.x, y: who.pos.y + 2, z: who.pos.z }
        else if (foe) n.pos = { x: foe.pos.x, y: foe.pos.y + FOES[foe.kind].height + 0.2, z: foe.pos.z }
        const at = renderer.project?.(n.pos)
        n.el.style.opacity = at && !at.behind ? String(Math.min(1, 2.5 * (1 - old))) : '0'
        if (at) n.el.style.transform = `translate(${(at.x + 12).toFixed(1)}px, ${(at.y - 12 - old * 14).toFixed(1)}px) scale(${(1 + 0.35 * Math.max(0, 1 - old * 7)).toFixed(3)})`
      }
      for (const a of hurts) {
        const old = (t - a.at) / HURT_MS
        a.el.style.opacity = up && old < 1 ? String((0.9 * (1 - old * old)).toFixed(2)) : '0'
        if (me && old < 1) a.el.style.transform = `rotate(${bearing(me.pos, cam.yaw, a.pos).toFixed(3)}rad) scale(${(1 - 0.06 * Math.max(0, 1 - old * 8)).toFixed(3)})`
      }
    },
  }
}
