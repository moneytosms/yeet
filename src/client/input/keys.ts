// Remappable keys and the settings that belong to the controls. No page needed.

/** Every action a key can be bound to, in the order a settings panel lists them. */
export const ACTIONS = [
  { id: 'forward', label: 'Forward', key: 'KeyW' },
  { id: 'back', label: 'Back', key: 'KeyS' },
  { id: 'left', label: 'Left', key: 'KeyA' },
  { id: 'right', label: 'Right', key: 'KeyD' },
  { id: 'jump', label: 'Jump', key: 'Space' },
  { id: 'sprint', label: 'Sprint', key: 'ShiftLeft' },
  { id: 'slide', label: 'Slide', key: 'KeyC' },
  { id: 'fire', label: 'Fire', key: 'Enter' },
  { id: 'aim', label: 'Aim', key: 'KeyZ' },
  { id: 'reload', label: 'Reload', key: 'KeyR' },
  { id: 'melee', label: 'Bonk', key: 'KeyT' },
  { id: 'hook', label: 'Hook', key: 'KeyE' },
  { id: 'ability', label: 'Ability', key: 'KeyQ' },
  { id: 'use', label: 'Use', key: 'KeyF' },
  { id: 'gun1', label: 'First gun', key: 'Digit1' },
  { id: 'gun2', label: 'Second gun', key: 'Digit2' },
  { id: 'gun3', label: 'Picked-up gun', key: 'Digit3' },
  { id: 'gun4', label: 'Bonk in hand', key: 'Digit4' },
  { id: 'build', label: 'Build', key: 'KeyB' },
  { id: 'camera', label: 'Camera', key: 'KeyV' },
  { id: 'shoulder', label: 'Swap shoulder', key: 'KeyX' },
] as const
export type ActionId = typeof ACTIONS[number]['id']
export type Keys = Partial<Record<ActionId, string>>

/** Keys the game keeps for itself: they cannot be bound. */
export const RESERVED = ['Escape', 'Tab', 'KeyM']
/** Second keys that always work unless something else has been put on them. */
const ALSO: Record<string, ActionId> = { ShiftRight: 'sprint', ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right' }

/** Key code to action. A chosen key beats another action's usual one. */
export function bindings(keys: Keys): Map<string, ActionId> {
  const out = new Map<string, ActionId>(Object.entries(ALSO))
  for (const a of ACTIONS) if (!keys[a.id]) out.set(a.key, a.id)
  for (const a of ACTIONS) { const own = keys[a.id]; if (own) out.set(own, a.id) }
  return out
}

/** The key that does an action now, or null if another action has taken it. */
export function boundKey(keys: Keys, id: ActionId): string | null {
  const code = keys[id] ?? ACTIONS.find((a) => a.id === id)!.key
  return bindings(keys).get(code) === id ? code : null
}

const NAMES: Record<string, string> = {
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl',
  AltLeft: 'Alt', AltRight: 'Right Alt', Enter: 'Enter', CapsLock: 'Caps', Backquote: '`',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
}
/** What to print on a key. */
export const keyLabel = (code: string | null) => code === null ? '-' : NAMES[code] ?? code.replace(/^(Key|Digit|Numpad)/, '')

export interface ControlSettings {
  /** 'toggle': right click or the aim key switches the sight on and off. */
  aimMode: 'hold' | 'toggle'
  /** Look speed while aiming, on top of the ordinary one. */
  aimSensitivity: number
  keys: Keys
  /** Touch buttons. */
  buttonSize: number
  buttonOpacity: number
  vibrate: boolean
  gyro: boolean
  /** Aim assist on touch and gamepad, 0 to 1.5. */
  assist: number
}

export const CONTROL_DEFAULTS: ControlSettings = {
  // A trackpad cannot hold a two-finger click and click again.
  aimMode: typeof navigator !== 'undefined' && navigator.platform?.startsWith('Mac') ? 'toggle' : 'hold',
  aimSensitivity: 1, keys: {}, buttonSize: 1, buttonOpacity: 1, vibrate: true, gyro: false, assist: 1,
}

export function parseControls(raw: unknown): ControlSettings {
  const v = (raw ?? {}) as Partial<ControlSettings>
  const d = CONTROL_DEFAULTS
  const num = (n: unknown, min: number, max: number, or: number) => typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : or
  const keys: Keys = {}
  for (const a of ACTIONS) {
    const code = v.keys?.[a.id]
    if (typeof code === 'string' && code && code !== a.key && !RESERVED.includes(code)) keys[a.id] = code
  }
  return {
    aimMode: v.aimMode === 'hold' || v.aimMode === 'toggle' ? v.aimMode : d.aimMode,
    aimSensitivity: num(v.aimSensitivity, 0.2, 3, d.aimSensitivity),
    keys,
    buttonSize: num(v.buttonSize, 0.85, 1.3, d.buttonSize),
    buttonOpacity: num(v.buttonOpacity, 0.35, 1, d.buttonOpacity),
    vibrate: v.vibrate !== false,
    gyro: v.gyro === true,
    assist: num(v.assist, 0, 1.5, d.assist),
  }
}
