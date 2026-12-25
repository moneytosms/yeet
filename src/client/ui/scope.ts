// The view through a real scope: each has its own reticle. The sniper's power changes with the wheel, or a tap on the readout.
import './scope.css'
import { SCOPE, SNIPER_ZOOMS, WEAPONS } from '../../shared/constants.ts'
import type { WeaponId } from '../../shared/types.ts'
import type { CameraState } from '../render/api.ts'

const line = (x1: number, y1: number, x2: number, y2: number, w = 0.25) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke-width="${w}"/>`
/** Drawn 200 across, the middle at 0,0. */
const RETICLES: Partial<Record<WeaponId, string>> = {
  // Heavy posts to find it by, hairlines to aim with, marks for lead and drop.
  sniper: [[1, 0], [-1, 0], [0, 1]].map(([x, y]) => line(x! * 46, y! * 46, x! * 99, y! * 99, 1.6) + line(x! * 2.4, y! * 2.4, x! * 46, y! * 46)).join('') + line(0, -2.4, 0, -99)
    + [1, 2, 3, 4].flatMap((i) => [line(i * 9, -1.6, i * 9, 1.6), line(-i * 9, -1.6, -i * 9, 1.6), line(-2.6 + i * 0.4, i * 9, 2.6 - i * 0.4, i * 9)]).join('') + '<circle r="0.75" class="lit"/>',
  // Broken ring and a lit arrowhead: quick to put on somebody running.
  burst: [0, 90, 180, 270].map((a) => `<path d="M13.6 -13.6A19.2 19.2 0 0 1 13.6 13.6" transform="rotate(${a}) scale(0.94)" stroke-width="0.9" stroke-dasharray="22 9"/>`).join('')
    + '<path d="M-4.4 5.4L0 0L4.4 5.4" class="arrow"/>' + line(0, 10, 0, 15, 0.6) + [18, 24, 30].map((y, i) => line(-3.4 + i * 0.7, y, 3.4 - i * 0.7, y, 0.45)).join('') + line(-99, 0, -30, 0, 0.9) + line(30, 0, 99, 0, 0.9),
}

export interface Scope { el: HTMLElement; /** Shows what the camera looks through. */ update(weapon: WeaponId | null, cam: CameraState, metres: number | null): void }
export function createScope(): Scope {
  const el = document.createElement('div')
  el.className = 'scope'
  el.hidden = true
  el.innerHTML = '<div class="scope-ring"><svg viewBox="-100 -100 200 200"></svg><button class="scope-readout" tabindex="-1"><em></em><b></b></button></div>'
  const svg = el.querySelector('svg')!, power = el.querySelector('em')!, range = el.querySelector('b')!
  let shown: WeaponId | null = null, pick = 1
  const turn = (by: number) => { pick = Math.max(0, Math.min(SNIPER_ZOOMS.length - 1, pick + by)) }
  let wait = 0
  // Before the game's own listener, which would change guns.
  addEventListener('wheel', (e) => {
    if (shown !== 'sniper' || !el.isConnected) return
    e.stopImmediatePropagation()
    e.preventDefault()
    if (e.timeStamp - wait < 130) return
    wait = e.timeStamp
    turn(e.deltaY < 0 ? 1 : -1)
  }, { capture: true, passive: false })
  el.querySelector('button')!.addEventListener('pointerdown', (e) => { e.stopPropagation(); pick = (pick + 1) % SNIPER_ZOOMS.length })
  return {
    el,
    update(weapon, cam, metres) {
      const zoom = weapon ? WEAPONS[weapon].zoom ?? 1 : 1, on = zoom >= SCOPE ? weapon : null
      cam.zoom = weapon === 'sniper' ? SNIPER_ZOOMS[pick] : undefined
      const open = on && cam.scoped ? on : null
      if (open !== shown) {
        shown = open
        el.hidden = !open
        if (open) { svg.innerHTML = RETICLES[open] ?? RETICLES.sniper!; el.dataset.gun = open }
      }
      if (!open) return
      const p = `${cam.zoom ?? zoom}x`, r = metres === null ? '-- m' : metres >= 319 ? '>320 m' : `${Math.round(metres)} m`
      if (power.textContent !== p) power.textContent = p
      if (range.textContent !== r) range.textContent = r
    },
  }
}
