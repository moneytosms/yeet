// Touch: floating stick on the left, drag to look on the right, and action buttons with cooldown rings.
import { Button } from '../../shared/types.ts'
import { stick } from './logic.ts'

const RADIUS = 54
const RING_R = 28
const RING_C = 2 * Math.PI * RING_R

const svg = (d: string) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
const cdRing = () =>
  `<svg class="cd" viewBox="0 0 64 64" aria-hidden="true"><circle class="cd-track" cx="32" cy="32" r="${RING_R}"/><circle class="cd-fill" cx="32" cy="32" r="${RING_R}" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="0"/></svg><em class="cd-num" hidden></em>`

const ICONS = {
  fire: svg('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'),
  jump: svg('<path d="M6 12l6-6 6 6M6 18l6-6 6 6"/>'),
  aim: svg('<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/>'),
  reload: svg('<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 3v5h-5"/>'),
  use: svg('<path d="M9 12V5a1.5 1.5 0 0 1 3 0v6-2a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6c-3 0-4-1.5-7-7a1.5 1.5 0 0 1 2.6-1.4z"/>'),
  weapon: svg('<path d="M3 8h18v4h-8l-2 2H9l-1 4H4l1.5-6H3z"/>'),
  slide: svg('<path d="M6 6l6 6-6 6M13 6l6 6-6 6"/>'),
  grapple: svg('<path d="M5 19L16 8"/><path d="M11 7h6v6"/><circle cx="5" cy="19" r="2"/>'),
  ability: svg('<path d="M12 3l2.6 5.5L20 11l-5.4 2.5L12 19l-2.6-5.5L4 11l5.4-2.5z"/>'),
  camera: svg('<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
}
type Name = keyof typeof ICONS

const LABELS: Partial<Record<Name, string>> = {
  grapple: 'Hook',
  ability: 'Skill',
  use: 'Use',
}

/**
 * [distance from button side, distance from bottom (or top for camera), size].
 * Designed so every target >= 46 px, safe areas apply on all 4 edges,
 * Grapple (64 px) and Ability (64 px) sit in the thumb arc above Fire (80 px),
 * and nothing overlaps at 667x375 or 932x430.
 */
const PLACE: Record<Name, [number, number, number]> = {
  fire: [16, 66, 78],
  jump: [22, 8, 48],
  reload: [84, 8, 46],
  slide: [142, 8, 46],
  aim: [108, 72, 48],
  use: [168, 72, 46],
  grapple: [16, 156, 62],
  ability: [102, 150, 62],
  weapon: [176, 134, 46],
  camera: [12, 62, 46],
}

const PLACES = Object.entries(PLACE).map(([name, [x, y, size]]) =>
  ['right', 'left'].map((side) => {
    const vert = name === 'camera' ? `top:calc(${y}px + env(safe-area-inset-top));` : `bottom:calc(${y}px + env(safe-area-inset-bottom));`
    const horiz = side === 'left' ? `right:auto;left:calc(${x}px + env(safe-area-inset-left));` : `left:auto;right:calc(${x}px + env(safe-area-inset-right));`
    return `.touch${side === 'left' ? '.lefty' : ''} [data-b=${name}]{${horiz}${vert}width:${size}px;height:${size}px}`
  }).join('')).join('')

const CSS = `
.touch{position:fixed;inset:0;touch-action:none;user-select:none;-webkit-user-select:none;pointer-events:auto;color:#f6eedd;font-family:'Shoulders',sans-serif}
.touch button{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0;border-radius:50%;border:2px solid #17261f;background:rgb(23 38 31 / .68);color:#f6eedd;touch-action:none;box-shadow:0 3px 0 rgb(23 38 31 / .55)}
.touch button[data-b=fire]{background:rgb(176 80 47 / .88);border-color:#17261f}
.touch button[data-b=grapple],.touch button[data-b=ability]{background:rgb(31 59 47 / .86);border-width:0;box-shadow:0 3px 0 rgb(23 38 31 / .6),0 0 0 2px #17261f}
.touch button[data-b=grapple].cooling,.touch button[data-b=ability].cooling{background:rgb(23 38 31 / .62)}
.touch button.on{background:#f6eedd;color:#17261f}
.touch button[data-b=fire].on{background:#d9542c;color:#f6eedd}
.touch button .ico{width:50%;height:50%;pointer-events:none;flex:none}
.touch button[data-b=fire] .ico{width:54%;height:54%}
.touch button[data-b=grapple] .ico,.touch button[data-b=ability] .ico{width:40%;height:40%}
.touch button.has-lbl .ico{width:38%;height:38%}
.touch button .lbl{font-size:11px;font-weight:800;line-height:1;letter-spacing:.05em;text-transform:uppercase;pointer-events:none}
.touch button.cooling .ico,.touch button.cooling .lbl{visibility:hidden}
.touch svg.cd{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg);pointer-events:none}
.touch svg.cd circle{fill:none;stroke-width:5}
.touch svg.cd .cd-track{stroke:rgb(246 238 221 / .22)}
.touch svg.cd .cd-fill{stroke:#f6eedd}
.touch button[data-b=grapple]:not(.cooling) svg.cd .cd-fill{stroke:#efe3cc}
.touch button[data-b=ability]:not(.cooling) svg.cd .cd-fill{stroke:#e07a55}
.touch .cd-num{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;font-weight:800;font-size:22px;line-height:1;color:#f6eedd;pointer-events:none;text-shadow:0 2px 0 #17261f}
.touch .cd-num[hidden]{display:none}
.touch i{position:absolute;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);display:none}
.touch i.ring{width:${RADIUS * 2}px;height:${RADIUS * 2}px;border:2px solid rgb(246 238 221 / .55);background:rgb(23 38 31 / .25)}
.touch i.knob{width:46px;height:46px;background:rgb(246 238 221 / .82);border:2px solid #17261f}
.touch.lefty [data-b=camera]{left:calc(12px + env(safe-area-inset-left));right:auto}
${PLACES}
`

interface Finger { kind: 'move' | 'look' | 'button'; name?: Name; x: number; y: number; startX: number; startY: number }

export interface CooldownState {
  hookWait: number
  hookMax: number
  abilityWait: number
  abilityMax: number
  abilityLabel?: string
}

export class TouchControls {
  move = { x: 0, y: 0, sprint: false }
  /** Screen direction of the right-hand drag (right, down), for top-down aiming. */
  aimDir: { x: number; y: number } | null = null
  aiming = false
  held = 0
  private root = document.createElement('div')
  private ring = document.createElement('i')
  private knob = document.createElement('i')
  private fingers = new Map<number, Finger>()
  private cdNodes = new Map<'grapple' | 'ability', { btn: HTMLButtonElement; fill: SVGCircleElement; num: HTMLElement; lbl: HTMLElement }>()

  constructor(parent: HTMLElement, private on: { look(dx: number, dy: number): void; tap(button: number): void; camera(): void }) {
    this.root.className = 'touch'
    this.ring.className = 'ring'
    this.knob.className = 'knob'
    const style = document.createElement('style')
    style.textContent = CSS
    for (const el of [style, this.ring, this.knob]) this.root.appendChild(el)
    for (const name of Object.keys(ICONS) as Name[]) {
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.b = name
      b.ariaLabel = name
      const lbl = LABELS[name]
      if (lbl) b.classList.add('has-lbl')
      const extra = name === 'grapple' || name === 'ability' ? cdRing() : ''
      b.innerHTML = `${extra}${ICONS[name]}${lbl ? `<span class="lbl">${lbl}</span>` : ''}`
      if (name === 'grapple' || name === 'ability') {
        this.cdNodes.set(name, {
          btn: b,
          fill: b.querySelector('.cd-fill')!,
          num: b.querySelector('.cd-num')!,
          lbl: b.querySelector('.lbl')!,
        })
      }
      this.root.appendChild(b)
    }
    this.root.addEventListener('pointerdown', (e) => this.down(e))
    this.root.addEventListener('pointermove', (e) => this.drag(e))
    for (const t of ['pointerup', 'pointercancel'] as const) this.root.addEventListener(t, (e) => this.up(e))
    this.root.addEventListener('contextmenu', (e) => e.preventDefault())
    parent.appendChild(this.root)
  }

  /** Buttons and look on the left, stick on the right. */
  set lefty(on: boolean) { this.root.classList.toggle('lefty', on) }
  get lefty() { return this.root.classList.contains('lefty') }

  updateCooldowns(cd: CooldownState) {
    this.setRing('grapple', cd.hookWait, cd.hookMax)
    this.setRing('ability', cd.abilityWait, cd.abilityMax, cd.abilityLabel)
  }

  private setRing(name: 'grapple' | 'ability', wait: number, max: number, label?: string) {
    const node = this.cdNodes.get(name)
    if (!node) return
    const cooling = wait > 0.05 && max > 0
    node.btn.classList.toggle('cooling', cooling)
    const frac = cooling ? Math.max(0, Math.min(1, 1 - wait / max)) : 1
    node.fill.style.strokeDashoffset = (RING_C * (1 - frac)).toFixed(2)
    node.num.hidden = !cooling
    if (cooling) node.num.textContent = wait >= 1 ? String(Math.ceil(wait)) : wait.toFixed(1)
    if (label && node.lbl.textContent !== label) node.lbl.textContent = label
  }

  private down(e: PointerEvent) {
    e.preventDefault()
    this.root.setPointerCapture(e.pointerId)
    const button = (e.target as HTMLElement).closest('button')
    const name = button?.dataset.b as Name | undefined
    const kind = name ? 'button' : (e.clientX < innerWidth / 2) !== this.lefty ? 'move' : 'look'
    this.fingers.set(e.pointerId, { kind, name, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY })
    if (kind === 'move') {
      for (const el of [this.ring, this.knob]) { el.style.display = 'block'; el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px` }
    }
    if (!name) return
    if (name === 'camera') this.on.camera()
    else if (name === 'aim') { this.aiming = !this.aiming; button!.classList.toggle('on', this.aiming) }
    else {
      button!.classList.add('on')
      const bit = {
        fire: Button.Fire, jump: Button.Jump, slide: Button.Slide, reload: Button.Reload,
        use: Button.Use, weapon: Button.Next, grapple: Button.Grapple, ability: Button.Ability,
      }[name]
      this.on.tap(bit)
      if (name === 'fire' || name === 'jump' || name === 'slide' || name === 'use' || name === 'grapple' || name === 'ability') this.held |= bit
    }
  }

  private drag(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId)
    if (!f) return
    const dx = e.clientX - f.x, dy = e.clientY - f.y
    f.x = e.clientX
    f.y = e.clientY
    if (f.kind === 'move') {
      const ox = f.x - f.startX, oy = f.y - f.startY
      this.move = stick(ox, oy, RADIUS)
      const k = Math.min(1, RADIUS / (Math.hypot(ox, oy) || 1))
      this.knob.style.left = `${f.startX + ox * k}px`
      this.knob.style.top = `${f.startY + oy * k}px`
    } else if (f.kind === 'look' || f.name === 'fire') {
      // Dragging off the fire button still turns, so you can track while shooting.
      this.on.look(dx, dy)
      const ox = f.x - f.startX, oy = f.y - f.startY
      if (Math.hypot(ox, oy) > 18) this.aimDir = { x: ox, y: oy }
    }
  }

  private up(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId)
    if (!f) return
    this.fingers.delete(e.pointerId)
    if (f.kind === 'move') {
      this.move = { x: 0, y: 0, sprint: false }
      this.ring.style.display = this.knob.style.display = 'none'
    } else if (f.name && f.name !== 'aim') {
      this.root.querySelector(`[data-b=${f.name}]`)?.classList.remove('on')
      const bit = {
        fire: Button.Fire, jump: Button.Jump, slide: Button.Slide,
        use: Button.Use, grapple: Button.Grapple, ability: Button.Ability,
      }[f.name as 'fire']
      if (bit) this.held &= ~bit
    }
  }

  dispose() { this.root.remove() }
}
