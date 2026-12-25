// Gamepad, read as the standard layout the browser reports.
import { Button } from '../../shared/types.ts'

const DEAD = 0.14

/** A stick with a round dead zone. curve above 1 gives finer control near the middle. */
export function shape(x: number, y: number, curve = 1): { x: number; y: number } {
  const len = Math.hypot(x, y)
  if (len <= DEAD) return { x: 0, y: 0 }
  const k = Math.min(1, (len - DEAD) / (0.95 - DEAD)) ** curve / len
  return { x: x * k, y: y * k }
}

/** Button indices of the standard layout. */
export const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const

const BITS: [number, number][] = [
  [PAD.a, Button.Jump], [PAD.b, Button.Slide], [PAD.x, Button.Use | Button.Reload], [PAD.y, Button.Next],
  [PAD.lb, Button.Grapple], [PAD.rb, Button.Ability], [PAD.rt, Button.Fire],
  [PAD.left, Button.Slot1], [PAD.up, Button.Slot2], [PAD.right, Button.Slot3], [PAD.r3, Button.Melee],
]

/** The Buttons a set of pressed pad buttons stands for. */
export const padBits = (down: ReadonlySet<number>) => BITS.reduce((all, [i, bit]) => down.has(i) ? all | bit : all, 0)

export interface PadLike { axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] }
export interface PadState {
  /** Right and forward, -1..1. */
  move: { x: number; y: number }
  /** Right and down, -1..1, curved. */
  look: { x: number; y: number }
  held: number
  aim: boolean
  /** Indices of the buttons that are down. */
  down: Set<number>
}

export function readPad(gp: PadLike): PadState {
  const down = new Set<number>()
  gp.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.35) down.add(i) })
  const move = shape(gp.axes[0] ?? 0, gp.axes[1] ?? 0)
  return {
    move: { x: move.x, y: 0 - move.y },
    look: shape(gp.axes[2] ?? 0, gp.axes[3] ?? 0, 1.8),
    held: padBits(down),
    aim: down.has(PAD.lt),
    down,
  }
}

export const padActive = (s: PadState) => s.down.size > 0 || Math.hypot(s.move.x, s.move.y) > 0.2 || Math.hypot(s.look.x, s.look.y) > 0.05
