import { describe, expect, test } from 'vitest'
import { bindings, boundKey, CONTROL_DEFAULTS, keyLabel, parseControls } from '../src/client/input/keys.ts'
import { aimSlow, gyroAim, Taps, touchLayout, Wheel } from '../src/client/input/logic.ts'
import { PAD, readPad, shape } from '../src/client/input/pad.ts'
import { ISLAND } from '../src/shared/map.ts'
import { Button, type MapDef, type Player } from '../src/shared/types.ts'

describe('keys', () => {
  test('a chosen key wins over another action and the spare keys stay', () => {
    const b = bindings({ jump: 'KeyW' })
    expect(b.get('KeyW')).toBe('jump')
    expect(b.get('ArrowUp')).toBe('forward')
    expect(b.get('ShiftRight')).toBe('sprint')
    expect(boundKey({ jump: 'KeyW' }, 'forward')).toBeNull()
    expect(boundKey({}, 'aim')).toBe('KeyZ')
    expect(keyLabel('Digit2')).toBe('2')
    expect(keyLabel('ShiftLeft')).toBe('Shift')
  })
  test('stored settings survive rubbish and reserved keys', () => {
    expect(parseControls(null)).toEqual(CONTROL_DEFAULTS)
    expect(parseControls({ buttonSize: 9, assist: -1, aimMode: 'x', gyro: 'yes', keys: { jump: 'Tab', hook: 'KeyG', nope: 'KeyH' } }))
      .toEqual({ ...CONTROL_DEFAULTS, buttonSize: 1.3, assist: 0, keys: { hook: 'KeyG' } })
  })
})

describe('taps', () => {
  test('a tap between ticks is sent once, and a second one straight after is seen as new', () => {
    const t = new Taps()
    t.press(Button.Fire, 0)
    expect(t.take(0, 10)).toBe(Button.Fire)
    t.press(Button.Fire, 20)
    expect(t.take(0, 43)).toBe(0)
    expect(t.take(0, 76)).toBe(Button.Fire)
    expect(t.take(0, 110)).toBe(0)
  })
  test('held stays held, and taps made under a menu are dropped', () => {
    const t = new Taps()
    t.press(Button.Jump, 0)
    expect(t.take(Button.Jump, 10)).toBe(Button.Jump)
    expect(t.take(Button.Jump, 43)).toBe(Button.Jump)
    t.press(Button.Reload, 100)
    expect(t.take(0, 5000)).toBe(0)
  })
})

describe('wheel', () => {
  test('a trackpad swipe with its momentum is one step, either way', () => {
    const w = new Wheel()
    let next = 0, prev = 0
    for (let i = 0; i < 40; i++) if (w.step(30 - i / 2, i * 16) === 1) next++
    for (let i = 0; i < 40; i++) if (w.step(-6, 2000 + i * 16) === -1) prev++
    expect([next, prev]).toEqual([1, 1])
  })
  test('separate notches each step, and turning back steps at once', () => {
    const w = new Wheel()
    expect([w.step(100, 0), w.step(100, 400), w.step(-100, 450)]).toEqual([1, 1, -1])
  })
})

describe('gamepad', () => {
  const gp = (down: number[], axes = [0, 0, 0, 0]) => ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) })
  test('sticks have a round dead zone and a curve that reaches full', () => {
    expect(shape(0.1, 0.05)).toEqual({ x: 0, y: 0 })
    expect(shape(1, 0, 1.8).x).toBeCloseTo(1)
    expect(shape(0.55, 0, 1.8).x).toBeLessThan(0.4)
  })
  test('buttons land on the right actions and up on the stick is forward', () => {
    const s = readPad(gp([PAD.rt, PAD.lt, PAD.a, PAD.x], [0, -1, 0, 0]))
    expect(s.held).toBe(Button.Fire | Button.Jump | Button.Use | Button.Reload)
    expect(s.aim).toBe(true)
    expect(s.move.y).toBeCloseTo(1)
    expect(readPad(gp([PAD.lb, PAD.rb, PAD.y, PAD.left])).held).toBe(Button.Grapple | Button.Ability | Button.Next | Button.Slot1)
  })
})

describe('gyro', () => {
  // A phone in landscape, held upright in front of you: beta 0, gamma -90.
  test('turning the phone left raises yaw, tipping it back raises pitch', () => {
    const a = gyroAim(0, 0, -90), left = gyroAim(10, 0, -90), up = gyroAim(0, 0, -100)
    expect(left.yaw - a.yaw).toBeCloseTo(10 * Math.PI / 180)
    expect(a.pitch).toBeCloseTo(0)
    expect(up.pitch).toBeCloseTo(10 * Math.PI / 180)
  })
})

describe('aim slowdown', () => {
  const map: MapDef = { ...ISLAND, boxes: [], heightAt: () => -5, waterY: -10 }
  const p = (id: number, z: number) => ({ id, team: 0, alive: true, sliding: false, pos: { x: 0, y: 0, z } }) as Player
  test('only over a visible enemy', () => {
    const self = p(1, 0), foe = p(2, -10), aim = Math.atan2(1.15 - 1.6, 10)
    expect(aimSlow(0, aim, [self, foe], self, map)).toBeLessThan(1)
    expect(aimSlow(0.3, aim, [self, foe], self, map)).toBe(1)
    const wall = { min: { x: -3, y: -1, z: -6 }, max: { x: 3, y: 4, z: -5 } }
    expect(aimSlow(0, aim, [self, foe], self, { ...map, boxes: [wall] })).toBe(1)
    expect(aimSlow(0, aim, [self, foe], self, map, 0)).toBe(1)
  })
})

describe('touch layout', () => {
  test.each([[667, 375], [740, 360], [844, 390], [932, 430]])('at %ix%i nothing overlaps, is small or leaves its half', (w, h) => {
    for (const size of [0.85, 1, 1.3]) {
      const list = Object.values(touchLayout(h, size).buttons)
      // The camera button, 62 px down from the top corner.
      list.push({ x: 36, y: h - 86, size: 48 })
      for (const [i, a] of list.entries()) {
        expect(a.size).toBeGreaterThanOrEqual(48)
        expect(a.x - a.size / 2).toBeGreaterThanOrEqual(8)
        expect(a.x + a.size / 2).toBeLessThanOrEqual(w / 2)
        expect(a.y - a.size / 2).toBeGreaterThanOrEqual(0)
        expect(a.y + a.size / 2).toBeLessThanOrEqual(h)
        for (const b of list.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual((a.size + b.size) / 2)
      }
    }
  })
})
