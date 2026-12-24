import { expect, test, vi } from 'vitest'
import type { Session } from '../src/client/session.ts'
import { createLoop, type LoopState } from '../src/client/ui/loop.ts'
import type { GameEvent, Snapshot } from '../src/shared/types.ts'

function setup(code: string | null) {
  const state: LoopState = { menu: false, hidden: false, loading: false }
  const sent: { moveZ: number; yaw: number }[] = []
  let emit: (ev: GameEvent[]) => void = () => {}
  const view = { mapId: 'island', players: [] } as unknown as Snapshot
  const session = { selfId: 7, code, view: () => view, sendInput: (i) => void sent.push(i), onEvents: (cb) => void (emit = cb) } as Partial<Session> as Session
  const renderer = { frame: vi.fn(), events: vi.fn() }
  const audio = { update: vi.fn(), events: vi.fn() }
  const input = { camera: { mode: 'third' as const, yaw: 1, pitch: 0, aiming: false }, frame: vi.fn(), sample: () => ({ moveX: 0, moveZ: 1, yaw: 1, pitch: 0, buttons: 0 }) }
  const seen: GameEvent[][] = []
  const loop = createLoop({ renderer, audio, input } as never, session, () => state, (ev) => seen.push(ev))
  return { loop, state, sent, input, renderer, audio, seen, emit: (ev: GameEvent[]) => emit(ev) }
}
const second = (loop: { pump(ms: number): void }, step = 7) => { for (let t = 0; t < 1000; t += step) loop.pump(Math.min(step, 1000 - t)) }

test('sends 30 inputs a second however unevenly it is pumped', () => {
  for (const step of [7, 16.7, 33.4, 50]) {
    const { loop, sent } = setup(null)
    second(loop, step)
    expect(sent.length).toBeGreaterThanOrEqual(30)
    expect(sent.length).toBeLessThanOrEqual(31)
  }
})

test('does not send a burst after a stall', () => {
  const { loop, sent } = setup('ABCDE')
  loop.pump(5000)
  expect(sent.length).toBeLessThanOrEqual(5)
})

test('solo stops in a menu or a hidden tab; online stands still', () => {
  for (const key of ['menu', 'hidden'] as const) {
    const solo = setup(null), online = setup('ABCDE')
    solo.state[key] = online.state[key] = true
    second(solo.loop)
    second(online.loop)
    expect(solo.sent).toHaveLength(0)
    expect(online.sent.length).toBeGreaterThanOrEqual(30)
    expect(online.sent[0]).toMatchObject({ moveZ: 0, yaw: 1 })
  }
})

test('draws each frame and passes events to renderer, sound and display', () => {
  const s = setup(null)
  s.loop.frame(0.016)
  expect(s.renderer.frame).toHaveBeenCalledWith(expect.anything(), 7, expect.objectContaining({ yaw: 1 }), 0.016)
  expect(s.audio.update).toHaveBeenCalled()
  const ev: GameEvent[] = [{ t: 'jump', by: 7 }]
  s.emit(ev)
  expect(s.renderer.events).toHaveBeenCalledWith(ev, 7)
  expect(s.audio.events).toHaveBeenCalledWith(ev, 7, { pos: { x: 0, y: 0, z: 0 }, yaw: 1 })
  expect(s.input.frame).toHaveBeenCalledTimes(1)
  s.state.menu = true
  s.loop.frame(0.016)
  expect(s.input.frame).toHaveBeenCalledTimes(1)
  expect(s.seen).toEqual([ev])
})

test('holds input and rendering while a new map is loading', () => {
  const solo = setup(null), online = setup('ABCDE')
  solo.state.loading = online.state.loading = true
  second(solo.loop)
  second(online.loop)
  expect(solo.sent).toHaveLength(0)
  expect(online.sent[0]).toMatchObject({ moveZ: 0 })
  solo.loop.frame(0.016)
  expect(solo.input.frame).not.toHaveBeenCalled()
  expect(solo.renderer.frame).not.toHaveBeenCalled()
})
