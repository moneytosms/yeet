// Touch: a stick that follows the thumb on the left, drag to look on the right, and action buttons with cooldown rings.
import { Button, type PieceKind } from '../../shared/types.ts'
import { dragGain, stick, touchLayout, type BuildButton, type TouchButton } from './logic.ts'

const RADIUS = 66
const RING_R = 28
const RING_C = 2 * Math.PI * RING_R

const svg = (d: string) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
const cdRing = () =>
  `<svg class="cd" viewBox="0 0 64 64" aria-hidden="true"><circle class="cd-track" cx="32" cy="32" r="${RING_R}"/><circle class="cd-fill" cx="32" cy="32" r="${RING_R}" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="0"/></svg><em class="cd-num" hidden></em>`

const ICONS = {
  fire: svg('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'),
  jump: svg('<path d="M6 12l6-6 6 6M6 18l6-6 6 6"/>'),
  aim: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 1v7M12 16v7M1 12h7M16 12h7"/>'),
  reload: svg('<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 3v5h-5"/>'),
  melee: svg('<circle cx="15" cy="8" r="5.5"/><path d="M11 12l-8 9M3 3l2.5 2.5M2 9h3M8 2v3"/>'),
  use: svg('<path d="M9 12V5a1.5 1.5 0 0 1 3 0v6-2a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6c-3 0-4-1.5-7-7a1.5 1.5 0 0 1 2.6-1.4z"/>'),
  weapon: svg('<path d="M3 8h18v4h-8l-2 2H9l-1 4H4l1.5-6H3z"/>'),
  slide: svg('<path d="M6 6l6 6-6 6M13 6l6 6-6 6"/>'),
  grapple: svg('<path d="M5 19L16 8"/><path d="M11 7h6v6"/><circle cx="5" cy="19" r="2"/>'),
  ability: svg('<path d="M12 3l2.6 5.5L20 11l-5.4 2.5L12 19l-2.6-5.5L4 11l5.4-2.5z"/>'),
  camera: svg('<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  build: svg('<path d="M4 9l5-5h6l3 3-4 1-2 2-3-3-2 2z"/><path d="M11 10l8 8-2.5 2.5L8.5 12.5"/>'),
  wall: svg('<path d="M3 5h18v14H3zM3 9.7h18M3 14.3h18M9 5v4.7M15 9.7v4.6M9 14.3V19"/>'),
  floor: svg('<path d="M12 6l10 6-10 6L2 12zM7 9l10 6M17 9L7 15"/>'),
  ramp: svg('<path d="M2 19h20V6zM12 12.5V19"/>'),
  turn: svg('<path d="M5 12a7 7 0 0 1 12.5-4.3"/><path d="M18 3v5h-5"/><path d="M19 12a7 7 0 0 1-12.5 4.3"/><path d="M6 21v-5h5"/>'),
}
const PIECES: Name[] = ['wall', 'floor', 'ramp']
/** Out of the way while building. */
const GUNNERY: Name[] = ['fire', 'aim', 'reload', 'use', 'weapon', 'ability', 'melee']
type Name = keyof typeof ICONS

const LABELS: Partial<Record<Name, string>> = {
  aim: 'Scope',
  grapple: 'Hook',
  ability: 'Skill',
  use: 'Use',
  melee: 'Bonk',
  build: 'Build', wall: 'Wall', floor: 'Floor', ramp: 'Ramp',
}

const CSS = `
.touch{position:fixed;inset:0;z-index:3;touch-action:none;user-select:none;-webkit-user-select:none;pointer-events:auto;color:#f6eedd;font-family:'Shoulders',sans-serif}
.touch button{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0;border-radius:50%;border:2px solid #17261f;background:rgb(23 38 31 / .68);color:#f6eedd;touch-action:none;box-shadow:0 3px 0 rgb(23 38 31 / .55)}
.touch button[data-b=fire]{background:rgb(176 80 47 / .88);border-color:#17261f}
.touch button[data-b=grapple],.touch button[data-b=ability]{background:rgb(31 59 47 / .86);border-width:0;box-shadow:0 3px 0 rgb(23 38 31 / .6),0 0 0 2px #17261f}
.touch button[data-b=grapple].cooling,.touch button[data-b=ability].cooling{background:rgb(23 38 31 / .62)}
.touch button.on,#ui .touch button.on{background:#f6eedd;color:#17261f}
.touch button[hidden]{display:none}
.touch button[data-b=wall],.touch button[data-b=floor],.touch button[data-b=ramp]{background:rgb(60 120 113 / .9)}
.touch.building [data-b=build]{background:#b0502f}
.touch button,.touch i{opacity:var(--o,1)}
.touch.pad button{opacity:.15}
.touch [data-b=camera]{right:calc(12px + env(safe-area-inset-right));top:calc(70px + env(safe-area-inset-top));width:48px;height:48px}
.touch button[data-b=fire].on{background:#d9542c;color:#f6eedd}
.touch button .ico{width:50%;height:50%;pointer-events:none;flex:none}
.touch button[data-b=fire] .ico{width:54%;height:54%}
.touch button[data-b=grapple] .ico,.touch button[data-b=ability] .ico{width:40%;height:40%}
.touch button.has-lbl .ico{width:38%;height:38%}
.touch button .lbl{font-size:12px;font-weight:800;line-height:1;letter-spacing:.04em;text-transform:uppercase;pointer-events:none}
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
.touch i.knob{width:54px;height:54px;background:rgb(246 238 221 / .82);border:2px solid #17261f}
.touch i.knob.locked{background:#d9542c}
.touch i.lock{width:34px;height:34px;border:2px solid rgb(246 238 221 / .7);background:rgb(23 38 31 / .5)}
.touch i.lock::after{content:'';position:absolute;left:11px;top:12px;width:9px;height:9px;border:solid #f6eedd;border-width:3px 0 0 3px;transform:rotate(45deg)}
.touch i.lock.locked{background:#d9542c;border-color:#17261f}
.touch.lefty [data-b=camera]{left:calc(12px + env(safe-area-inset-left));right:auto}
`

const BITS = {
  fire: Button.Fire, jump: Button.Jump, slide: Button.Slide, reload: Button.Reload,
  use: Button.Use, weapon: Button.Next, grapple: Button.Grapple, ability: Button.Ability, melee: Button.Melee,
}

/** What the build buttons do. */
export interface BuildTouch { toggle(): void; pick(kind: PieceKind): void; put(): void; turn(): void }

interface Finger { kind: 'move' | 'look' | 'button'; name?: Name; x: number; y: number; startX: number; startY: number
  /** When it last moved, and how fast, in pixels a millisecond. Null until its first move, which browsers save up and send as one jump. */
  at: number; speed: number | null }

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
  private lock = document.createElement('i')
  private buttons = new Map<Name, HTMLButtonElement>()
  private radius = RADIUS
  private size = 1
  /** Running on by itself after a push past the top of the stick. */
  private locked = false
  private off = new AbortController()
  private fingers = new Map<number, Finger>()
  private cdNodes = new Map<'grapple' | 'ability', { btn: HTMLButtonElement; fill: SVGCircleElement; num: HTMLElement; lbl: HTMLElement }>()

  constructor(parent: HTMLElement, private on: { look(dx: number, dy: number): void; tap(button: number): void; camera(): void; used?(): void; build?: BuildTouch }) {
    this.root.className = 'touch'
    this.ring.className = 'ring'
    this.knob.className = 'knob'
    this.lock.className = 'lock'
    const style = document.createElement('style')
    style.textContent = CSS
    for (const el of [style, this.ring, this.knob, this.lock]) this.root.appendChild(el)
    for (const name of Object.keys(ICONS) as Name[]) {
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.b = name
      b.ariaLabel = name
      if (PIECES.includes(name) || name === 'turn' || name === 'build') b.hidden = true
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
      this.buttons.set(name, b)
    }
    this.root.addEventListener('pointerdown', (e) => this.down(e))
    // On the window: a finger still comes up if the controls were hidden under it.
    const signal = this.off.signal
    addEventListener('pointermove', (e) => this.drag(e), { signal })
    for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => this.up(e), { signal })
    addEventListener('resize', () => this.arrange(), { signal })
    this.root.addEventListener('contextmenu', (e) => e.preventDefault())
    parent.appendChild(this.root)
    this.arrange()
  }

  style(size: number, opacity: number) {
    this.size = size
    this.root.style.setProperty('--o', String(opacity))
    this.arrange()
  }

  private arrange() {
    const { scale, buttons, pieces } = touchLayout(innerHeight, this.size)
    this.radius = RADIUS * scale
    this.ring.style.width = this.ring.style.height = `${this.radius * 2}px`
    const lefty = this.lefty, side = lefty ? 'left' : 'right', other = lefty ? 'right' : 'left'
    const arcW = Math.ceil(Math.max(...[...Object.values(buttons), ...Object.values(pieces)].map((b) => b.x + b.size / 2)))
    this.root.parentElement?.style.setProperty('--touch-arc-w', `${arcW}px`)
    for (const [name, at] of [...Object.entries(buttons), ...Object.entries(pieces)]) {
      const css = this.buttons.get(name as TouchButton | BuildButton)!.style
      css[side] = `calc(${(at.x - at.size / 2).toFixed(1)}px + env(safe-area-inset-${side}))`
      css[other] = 'auto'
      css.bottom = `calc(${(at.y - at.size / 2).toFixed(1)}px + env(safe-area-inset-bottom))`
      css.width = css.height = `${at.size.toFixed(1)}px`
    }
  }

  /** Down: the sight comes off and a locked run ends. */
  calm() {
    this.aiming = false
    this.buttons.get('aim' as Name)!.classList.remove('on')
    if (this.locked) this.unlock()
  }

  /** Lets go of everything: focus left, or the player went down. */
  release() {
    for (const id of [...this.fingers.keys()]) this.up({ pointerId: id } as PointerEvent)
    this.calm()
    this.unlock()
    for (const b of this.buttons.values()) b.classList.remove('on')
  }

  /** False hides the Use button; unknown leaves it up. */
  set usable(on: boolean | undefined) { this.canUse = on !== false; this.arm() }
  private canUse = true
  private mode: 'none' | 'guns' | 'building' = 'none'
  /** 'none' where nobody can build, 'guns' with the hammer to reach for, 'building' with the pieces out. */
  set building(mode: 'none' | 'guns' | 'building') { if (mode !== this.mode) { this.mode = mode; this.arm() } }
  private arm() {
    const on = this.mode === 'building', show = (name: Name, up: boolean) => {
      const b = this.buttons.get(name)!
      if (b.hidden === !up) return
      b.hidden = !up
      // A finger on a button that goes away lets go of it.
      if (!up) for (const [id, f] of [...this.fingers]) if (f.name === name) { this.lift(name); this.fingers.set(id, { ...f, kind: 'look', name: undefined }) }
    }
    this.root.classList.toggle('building', on)
    for (const name of GUNNERY) show(name, !on && (name !== 'use' || this.canUse))
    for (const name of [...PIECES, 'turn'] as Name[]) show(name, on)
    show('build', this.mode !== 'none')
  }
  /** Fades the buttons while a gamepad is in hand. */
  set faded(on: boolean) { this.root.classList.toggle('pad', on) }

  /** Buttons and look on the left, stick on the right. */
  set lefty(on: boolean) { this.root.classList.toggle('lefty', on); this.arrange() }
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

  private unlock() {
    this.locked = false
    this.move = { x: 0, y: 0, sprint: false }
    this.showStick(false)
  }

  private showStick(on: boolean) {
    for (const el of [this.ring, this.knob, this.lock]) el.style.display = on ? 'block' : 'none'
    this.knob.classList.remove('locked')
    this.lock.classList.remove('locked')
  }

  private place(el: HTMLElement, x: number, y: number) {
    el.style.left = `${x}px`
    el.style.top = `${y}px`
  }

  private down(e: PointerEvent) {
    e.preventDefault()
    this.on.used?.()
    const button = (e.target as HTMLElement).closest('button')
    const name = button?.dataset.b as Name | undefined
    const kind = name ? 'button' : (e.clientX < innerWidth / 2) !== this.lefty ? 'move' : 'look'
    this.fingers.set(e.pointerId, { kind, name, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, at: e.timeStamp, speed: null })
    if (kind === 'move') {
      this.unlock()
      this.showStick(true)
      this.place(this.ring, e.clientX, e.clientY)
      this.place(this.knob, e.clientX, e.clientY)
      this.place(this.lock, e.clientX, e.clientY - this.radius * 1.65)
    }
    if (!name) return
    if (name === 'camera') this.on.camera()
    else if (name === 'build') this.on.build?.toggle()
    else if (name === 'turn') this.on.build?.turn()
    // The piece shows while the thumb is down, and drags like the view: letting go puts it up.
    else if (PIECES.includes(name)) { button!.classList.add('on'); this.on.build?.pick(name as PieceKind) }
    else if (name === 'aim') { this.aiming = !this.aiming; button!.classList.toggle('on', this.aiming); this.on.tap(0) }
    else {
      button!.classList.add('on')
      const bit = BITS[name as keyof typeof BITS]
      this.on.tap(bit)
      if (name !== 'reload' && name !== 'weapon' && name !== 'melee') this.held |= bit
    }
  }

  private drag(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId)
    if (!f) return
    const dx = e.clientX - f.x, dy = e.clientY - f.y
    f.x = e.clientX
    f.y = e.clientY
    if (f.kind === 'move') {
      const r = this.radius
      let ox = f.x - f.startX, oy = f.y - f.startY
      // The base comes after a thumb that runs far past it.
      const far = Math.hypot(ox, oy), most = r * 1.9
      if (far > most) {
        f.startX += ox * (1 - most / far)
        f.startY += oy * (1 - most / far)
        ox = f.x - f.startX
        oy = f.y - f.startY
        this.place(this.ring, f.startX, f.startY)
        this.place(this.lock, f.startX, f.startY - r * 1.65)
      }
      // Well past the top locks the run; pulling back under the centre undoes it.
      if (oy < -r * 1.5 && Math.abs(ox) < -oy * 0.6) this.locked = true
      else if (oy > 0) this.locked = false
      this.move = this.locked && oy < -r * 0.5 ? { x: 0, y: 1, sprint: true } : stick(ox, oy, r)
      this.knob.classList.toggle('locked', this.locked)
      this.lock.classList.toggle('locked', this.locked)
      const k = Math.min(1, r / (Math.hypot(ox, oy) || 1))
      this.place(this.knob, f.startX + ox * k, f.startY + oy * k)
    } else if (f.kind === 'look' || f.name === 'fire' || f.name === 'aim' || PIECES.includes(f.name!)) {
      // Dragging off the fire or scope button still turns, so one thumb aims and shoots.
      const ms = Math.max(1, e.timeStamp - f.at)
      f.at = e.timeStamp
      if (f.speed === null) f.speed = 0
      else {
        f.speed += (Math.hypot(dx, dy) / ms - f.speed) * (1 - Math.exp(-ms / 30))
        const gain = dragGain(f.speed)
        this.on.look(dx * gain, dy * gain)
      }
      const ox = f.x - f.startX, oy = f.y - f.startY
      if (Math.hypot(ox, oy) > 18) this.aimDir = { x: ox, y: oy }
    }
  }

  private up(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId)
    if (!f) return
    this.fingers.delete(e.pointerId)
    if (f.kind === 'move') {
      if (this.locked) {
        // Lifted while locked: keep running, with the lock left on screen to show it.
        this.move = { x: 0, y: 1, sprint: true }
        this.ring.style.display = this.knob.style.display = 'none'
      } else this.unlock()
    } else if (f.name && f.name !== 'aim' && f.name !== 'camera') {
      // Another finger may still be on the same button.
      if ([...this.fingers.values()].some((o) => o.name === f.name)) return
      this.lift(f.name)
      if (PIECES.includes(f.name) && e.type === 'pointerup') this.on.build?.put()
    }
  }

  private lift(name: Name) {
    this.buttons.get(name)!.classList.remove('on')
    this.held &= ~(BITS[name as keyof typeof BITS] ?? 0)
  }

  dispose() {
    this.off.abort()
    this.root.parentElement?.style.removeProperty('--touch-arc-w')
    this.root.remove()
  }
}
