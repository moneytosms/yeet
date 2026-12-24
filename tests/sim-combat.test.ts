import { expect, test } from 'vitest'
import { RESPAWN_SECONDS, TICK_RATE, WEAPONS } from '../src/shared/constants.ts'
import { canSee } from '../src/shared/sim.ts'
import { Button, type Player } from '../src/shared/types.ts'
import { TEST_MAP, aimAt, only, put, run, setup } from './helpers.ts'

const shoot = (a: Player, b: Player, height = 1) => ({ ...aimAt(a, b, height), buttons: Button.Fire | Button.Aim })
const give = (p: Player, k: keyof typeof WEAPONS) => { p.weapon = k; p.ammo[k] = WEAPONS[k].mag }

test('rifle does body and head damage from eye height', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, 0, 0, 10); put(b, 0, 0, 0)
  const ev = run(w, 1, [[a, shoot(a, b)]])
  expect(only(ev, 'shot')[0].from).toEqual({ x: 0, y: 1.6, z: 10 })
  expect(only(ev, 'hit')[0]).toMatchObject({ by: a.id, to: b.id, dmg: 17, head: false })
  expect(b.hp).toBe(83)
  run(w, 10)
  expect(only(run(w, 1, [[a, shoot(a, b, 1.65)]]), 'hit')[0]).toMatchObject({ dmg: 27, head: true })
})

test('boxes and terrain block shots and sight', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, 0, 0, -5); put(b, 0, 0, -15)
  expect(only(run(w, 10, [[a, shoot(a, b)]]), 'hit')).toHaveLength(0)
  expect(canSee(TEST_MAP, { x: 0, y: 1, z: -5 }, { x: 0, y: 1, z: -15 })).toBe(false)
  expect(canSee(TEST_MAP, { x: 0, y: 4, z: -5 }, { x: 0, y: 4, z: -15 })).toBe(true)
  // Through the hill.
  expect(canSee(TEST_MAP, { x: 10, y: 1, z: 0 }, { x: 40, y: 1, z: 0 })).toBe(false)
  put(a, 10, 0, 0); put(b, 33, 5, 0)
  b.pos.y = 5
  expect(canSee(TEST_MAP, { x: 10, y: 1.6, z: 0 }, { x: 33, y: 5.2, z: 0 })).toBe(false)
})

test('rate of fire, magazine and automatic reload', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, 10)
  const fire = { buttons: Button.Fire }
  const shots = only(run(w, 60, [[a, fire]]), 'shot').length
  expect(shots).toBeGreaterThanOrEqual(18)
  expect(shots).toBeLessThanOrEqual(19)
  const ev = run(w, 60, [[a, fire]])
  expect(only(ev, 'reload')).toHaveLength(1)
  expect(a.reloading).toBe(true)
  run(w, 45)
  expect(a.reloading).toBe(false)
  expect(a.ammo.rifle).toBe(30)
})

test('semi-automatic guns fire once per press, and packet loss is not a press', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, 10); give(a, 'sniper')
  const fire = { buttons: Button.Fire }
  let ev = run(w, 60, [[a, fire]])
  run(w, 1)
  ev = ev.concat(run(w, 60, [[a, fire]]))
  expect(only(ev, 'shot')).toHaveLength(1)
  run(w, 1, [[a, {}]])
  expect(only(run(w, 1, [[a, fire]]), 'shot')).toHaveLength(1)
})

test('shotgun fires pellets and reports one hit per target', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, 0, 0, 3); put(b, 0, 0, 0); give(a, 'shotgun')
  const ev = run(w, 1, [[a, shoot(a, b)]])
  expect(only(ev, 'shot')[0].to).toHaveLength(9)
  expect(only(ev, 'hit')).toHaveLength(1)
  expect(b.hp).toBeLessThan(50)
})

test('Next cycles owned weapons, and pickups give and return', () => {
  const { w, p: [a] } = setup(1)
  put(a, -60, 0, 0)
  expect(only(run(w, 1), 'pickup')[0]).toMatchObject({ kind: 'shotgun', by: a.id })
  expect(a.weapon).toBe('shotgun')
  expect(w.pickups[0].available).toBe(false)
  run(w, 1, [[a, { buttons: Button.Next }]])
  expect(a.weapon).toBe('pistol')
  put(a, -60, 0, 10)
  run(w, 1)
  expect(w.pickups[1].available).toBe(true)
  a.hp = 30
  run(w, 1)
  expect(a.hp).toBe(80)
  run(w, 20 * TICK_RATE)
  expect(w.pickups.every(k => k.available || k.kind === 'health')).toBe(true)
})

test('shots rewind to what the shooter saw, but no further than the limit', () => {
  const scene = (lag: number) => {
    const { w, p: [a, b] } = setup(2)
    put(a, 0, 0, 40); put(b, -3, 0, 30)
    const seen: number[] = []
    for (let n = 0; n < 20; n++) { run(w, 1, [[b, { moveX: 1, buttons: 0 }]]); seen[w.tick] = b.pos.x }
    const tick = w.tick - lag, yaw = Math.atan2(-seen[Math.floor(tick)], 10)
    return only(run(w, 1, [[a, { yaw, pitch: -0.06, buttons: Button.Fire | Button.Aim, viewTick: tick }], [b, { moveX: 1 }]]), 'hit').length
  }
  expect(scene(5)).toBe(1)
  expect(scene(5.5)).toBe(1)
  expect(scene(14)).toBe(0)
})

test('rockets splash, push, and walls shield', () => {
  const { w, p: [a, b, c] } = setup(3)
  put(a, 3, 0, 0); put(b, 1.5, 0, -8); put(c, 1.5, 0, -12); give(a, 'rocket')
  // At the wall beside b; c stands behind it.
  const ev = run(w, 1, [[a, { yaw: 0, pitch: -0.05, buttons: Button.Fire | Button.Aim }]])
  expect(w.projectiles).toHaveLength(1)
  ev.push(...run(w, 12))
  expect(only(ev, 'boom')).toHaveLength(1)
  expect(w.projectiles).toHaveLength(0)
  expect(b.hp).toBeLessThan(80)
  expect(c.hp).toBe(100)
  // Rocket jump.
  put(a, 0, 0, 10); a.hp = 100
  run(w, 30, [[a, {}]])
  let top = 0
  for (let n = 0; n < 40; n++) { run(w, 1, [[a, { pitch: -1.5, buttons: n ? 0 : Button.Fire }]]); top = Math.max(top, a.pos.y) }
  expect(top).toBeGreaterThan(2)
  expect(a.hp).toBeGreaterThan(40)
  expect(a.hp).toBeLessThan(100)
})

test('teammates cannot hurt each other and do not block', () => {
  const { w, p: [a, b, c] } = setup(3, 'tdm')
  expect([a.team, b.team, c.team]).toEqual([1, 2, 1])
  put(a, 0, 0, 10); put(c, 0, 0, 5); put(b, 0, 0, 0)
  run(w, 1, [[a, shoot(a, b)]])
  expect(c.hp).toBe(100)
  expect(b.hp).toBe(83)
})

test('death scores, then respawns away from enemies with a fresh rifle', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, -35, 0, -35); put(b, -35, 0, -38)
  b.hp = 10; give(b, 'sniper')
  const ev = run(w, 1, [[a, shoot(a, b)]])
  expect(only(ev, 'kill')[0]).toMatchObject({ by: a.id, to: b.id, weapon: 'rifle' })
  expect([a.kills, a.score, b.deaths, b.alive]).toEqual([1, 1, 1, false])
  run(w, RESPAWN_SECONDS * TICK_RATE - 1)
  expect(b.alive).toBe(false)
  expect(only(run(w, 1), 'spawn')).toEqual([{ t: 'spawn', id: b.id }])
  expect(b).toMatchObject({ alive: true, hp: 100, weapon: 'rifle', ammo: { rifle: 30 } })
  expect(b.pos.z).toBe(45)
})
