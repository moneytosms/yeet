import { expect, test } from 'vitest'
import { Assist, helpBits, type Device } from '../src/client/input/assist.ts'
import { HELP } from '../src/shared/constants.ts'
import { Button, type Player } from '../src/shared/types.ts'
import { TEST_MAP, aimAt, only, put, run, setup } from './helpers.ts'
import { Shooter, type SKILL } from './shooter.ts'

/** Share of shots that hit somebody who runs left and right, at three distances. */
function rate(skill: keyof typeof SKILL, help: number, device: Device) {
  let shots = 0, hits = 0
  for (const far of [10, 20, 32]) for (let seed = 1; seed <= 20; seed++) {
    const { w, p: [a, b] } = setup(2, 'ffa', seed)
    put(a, -30, 0, -60, Math.PI); put(b, -30, 0, -60 + far)
    const me = new Shooter(a, b, skill, help, { rng: seed * 7919 }, device), foe = new Shooter(b, a, 'medium', 0, { rng: seed * 104729 })
    for (let n = 0; n < 300; n++) {
      a.ammo.rifle = 30; b.hp = a.hp = 100
      const ev = run(w, 1, [[a, me.input(w)], [b, { ...foe.input(w), buttons: 0 }]])
      me.heard(ev)
      shots += only(ev, 'shot').length; hits += only(ev, 'hit').length
    }
  }
  return hits / shots
}

test('help lifts a weak player far more than a good one', () => {
  const gain = (s: keyof typeof SKILL, d: Device) => { const off = rate(s, 0, d), on = rate(s, 1, d); return { off, on, more: on / off - 1 } }
  const mouse = { weak: gain('weak', 'mouse'), medium: gain('medium', 'mouse'), good: gain('good', 'mouse') }
  const touch = { weak: gain('weak', 'touch'), good: gain('good', 'touch') }
  if (process.env.SHOW) console.log(JSON.stringify({ mouse, touch }, (_, v) => typeof v === 'number' ? +v.toFixed(3) : v))
  expect(mouse.weak.more).toBeGreaterThan(0.3)
  expect(mouse.weak.more).toBeLessThan(0.5)
  expect(mouse.good.more).toBeLessThan(0.1)
  expect(touch.weak.more).toBeGreaterThan(0.4)
  expect(touch.weak.more).toBeLessThan(0.55)
  expect(touch.good.more).toBeLessThan(0.1)
  expect(helpBits('mouse', 0)).toBe(0)
})

test.each(['mouse', 'touch', 'pad'] as const)('a resting crosshair beside or on somebody standing stays put: %s', (device) => {
  const { p: [a, b] } = setup(2)
  put(a, -30, 0, -60); put(b, -30, 0, -45)
  for (const off of [0, 0.01, 0.03, 0.05]) for (const firing of [false, true]) {
    const at = aimAt(a, b), help = new Assist()
    for (let n = 0; n < 120; n++) {
      const by = help.update({ from: { x: -30, y: 1.6, z: -60 }, yaw: at.yaw + off, pitch: at.pitch, players: [a, b], self: a, map: TEST_MAP, dt: 1 / 60, device, setting: 1, firing, aiming: false })
      expect(Math.hypot(by.yaw, by.pitch)).toBe(0)
    }
  }
})

test('somebody running past does not drag along a crosshair nobody touches', () => {
  const { p: [a, b] } = setup(2), help = new Assist()
  put(a, -30, 0, -60)
  let moved = 0
  for (let n = 0; n < 120; n++) {
    put(b, -34 + n / 15, 0, -45)
    moved += Math.abs(help.update({ from: { x: -30, y: 1.6, z: -60 }, yaw: Math.PI, pitch: 0, players: [a, b], self: a, map: TEST_MAP, dt: 1 / 60, device: 'touch', setting: 1, firing: true, aiming: false }).yaw)
  }
  expect(moved).toBe(0)
})

/** One rifle shot that goes `past` metres beside a body 20 m away. */
function beside(past: number, buttons: number, o: { bot?: boolean; wall?: boolean } = {}) {
  const { w, p: [a, b] } = setup(2), z = o.wall ? -20 : -45
  put(a, o.wall ? 0 : -30, 0, z + 20); put(b, o.wall ? 0 : -30, 0, z)
  if (o.bot) a.bot = true
  // The body is a box 0.8 m wide or so: aim from its middle outwards until a shot without help misses.
  const at: Pick<Player, 'pos'> = { pos: { ...b.pos, x: b.pos.x + past } }
  return only(run(w, 1, [[a, { ...aimAt(a, at as Player, 1.62), buttons: Button.Fire | Button.Aim | buttons }]]), 'hit')
}
test('a near miss is a body hit for people, never for bots or through walls', () => {
  const mouse = helpBits('mouse', 1), touch = helpBits('touch', 1)
  let edge = 0
  while (beside(edge, 0).length) edge += 0.01
  expect(beside(edge + 0.06, mouse)).toMatchObject([{ head: false, dmg: 14 }])
  expect(beside(edge + 0.16, mouse)).toHaveLength(0)
  expect(beside(edge + 0.16, touch)).toHaveLength(1)
  expect(beside(edge + HELP.most + 0.05, touch)).toHaveLength(0)
  expect(beside(edge + 0.06, touch, { bot: true })).toHaveLength(0)
  expect(beside(edge + 0.06, touch, { wall: true })).toHaveLength(0)
})
