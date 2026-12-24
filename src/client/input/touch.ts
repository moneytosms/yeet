// Touch: floating stick on the left, drag to look on the right, and action buttons.
import { Button } from '../../shared/types.ts'
import { stick } from './logic.ts'

const RADIUS = 56
const svg = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
const ICONS = {
  fire: svg('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'),
  jump: svg('<path d="M6 12l6-6 6 6M6 18l6-6 6 6"/>'),
  aim: svg('<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/>'),
  reload: svg('<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 3v5h-5"/>'),
  use: svg('<path d="M9 12V5a1.5 1.5 0 0 1 3 0v6-2a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6c-3 0-4-1.5-7-7a1.5 1.5 0 0 1 2.6-1.4z"/>'),
  weapon: svg('<path d="M3 8h18v4h-8l-2 2H9l-1 4H4l1.5-6H3z"/>'),
  slide: svg('<path d="M6 6l6 6-6 6M13 6l6 6-6 6"/>'),
  camera: svg('<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
}
type Name = keyof typeof ICONS

/** [distance from the button side, distance from the bottom, size]; the camera button hangs from the top. */
const PLACE: Record<Name, [number, number, number]> = {
  fire: [26, 74, 82], jump: [38, 12, 56], aim: [124, 88, 56], reload: [108, 20, 56], slide: [182, 34, 56],
  use: [40, 170, 48], weapon: [102, 162, 48], camera: [14, 56, 48],
}
const PLACES = Object.entries(PLACE).map(([name, [x, y, size]]) => ['right', 'left'].map((side) =>
  `.touch${side === 'left' ? '.lefty' : ''} [data-b=${name}]{${side === 'left' ? 'right:auto;' : ''}${side}:calc(${x}px + env(safe-area-inset-${side}));${name === 'camera' ? 'top' : 'bottom'}:${y}px;width:${size}px;height:${size}px}`).join('')).join('')

const CSS = `
.touch{position:fixed;inset:0;touch-action:none;user-select:none;-webkit-user-select:none;pointer-events:auto;color:#f7f3e8}
.touch button{position:absolute;display:grid;place-items:center;padding:0;border-radius:50%;border:1.5px solid rgba(247,243,232,.45);background:rgba(24,30,30,.38);color:inherit;touch-action:none}
.touch button.on{background:rgba(247,243,232,.85);color:#1c2222}
.touch svg{width:56%;height:56%;pointer-events:none}
.touch i{position:absolute;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);display:none}
.touch i.ring{width:${RADIUS * 2}px;height:${RADIUS * 2}px;border:1.5px solid rgba(247,243,232,.45);background:rgba(24,30,30,.2)}
.touch i.knob{width:48px;height:48px;background:rgba(247,243,232,.7)}
${PLACES}
`

interface Finger { kind: 'move' | 'look' | 'button'; name?: Name; x: number; y: number; startX: number; startY: number }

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

  constructor(parent: HTMLElement, private on: { look(dx: number, dy: number): void; tap(button: number): void; camera(): void }) {
    this.root.className = 'touch'
    this.ring.className = 'ring'
    this.knob.className = 'knob'
    const style = document.createElement('style')
    style.textContent = CSS
    for (const el of [style, this.ring, this.knob]) this.root.appendChild(el)
    for (const name of Object.keys(ICONS) as Name[]) {
      const b = document.createElement('button')
      b.dataset.b = name
      b.ariaLabel = name
      b.innerHTML = ICONS[name]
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
      const bit = { fire: Button.Fire, jump: Button.Jump, slide: Button.Slide, reload: Button.Reload, use: Button.Use, weapon: Button.Next }[name]
      this.on.tap(bit)
      if (name === 'fire' || name === 'jump' || name === 'slide' || name === 'use') this.held |= bit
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
      const bit = { fire: Button.Fire, jump: Button.Jump, slide: Button.Slide, use: Button.Use }[f.name as 'fire']
      if (bit) this.held &= ~bit
    }
  }

  dispose() { this.root.remove() }
}
