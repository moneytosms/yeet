import { expect, test } from 'vitest'
import { CARRY, DROP, TICK_RATE, WEAPONS } from '../src/shared/constants.ts'
import { damage } from '../src/shared/combat.ts'
import { pickupInReach, switched } from '../src/shared/guns.ts'
import { Button, type Player, type WeaponId } from '../src/shared/types.ts'
import { only, put, run, setup } from './helpers.ts'

const press = (a: Player, buttons: number): [Player, { buttons: number }][] => [[a, { buttons }]]
/** Carries these, full. */
const carry = (p: Player, ...guns: WeaponId[]) => { p.ammo = Object.fromEntries(guns.map(g => [g, WEAPONS[g].mag])); p.guns = guns; p.weapon = guns[0] }

test('slots go straight to a gun, Next and Prev step round', () => {
  const guns: WeaponId[] = ['rifle', 'pistol', 'sniper']
  expect(switched(guns, 'rifle', Button.Slot2)).toBe('pistol')
  expect(switched(guns, 'rifle', Button.Slot3)).toBe('sniper')
  expect(switched(guns, 'sniper', Button.Slot1)).toBe('rifle')
  expect(switched(guns.slice(0, 2), 'rifle', Button.Slot3)).toBe('rifle')
  expect(switched(guns, 'sniper', Button.Next)).toBe('rifle')
  expect(switched(guns, 'rifle', Button.Prev)).toBe('sniper')
  expect(switched(guns, 'rifle', 0)).toBe('rifle')
})

test('switching takes a quarter of a second and stops a reload', () => {
  const { w, p: [a] } = setup(1)
  a.ammo.rifle = 3
  run(w, 5, press(a, Button.Reload))
  expect(a.reloading).toBe(true)
  expect(a.reload).toBeGreaterThan(0)
  run(w, 1, press(a, Button.Slot2))
  expect(a).toMatchObject({ weapon: 'pistol', reloading: false, reload: 0 })
  let ticks = 1
  while (!only(run(w, 1, [[a, { buttons: ticks++ % 2 ? Button.Fire : 0 }]]), 'shot').length) expect(ticks).toBeLessThan(20)
  expect(ticks / TICK_RATE).toBeGreaterThan(0.2)
  expect(ticks / TICK_RATE).toBeLessThan(0.36)
})

test('a third gun is taken by walking over it, a fourth is swapped with Use', () => {
  const { w, p: [a] } = setup(1)
  put(a, -60, 0, 0)
  run(w, 1)
  expect(a.guns).toEqual(['rifle', 'pistol', 'shotgun'])
  a.ammo.shotgun = 2
  w.pickups.push({ id: 90, kind: 'sniper', pos: { x: -55, y: 0, z: 0 }, available: true })
  put(a, -55, 0, 0)
  run(w, 2)
  expect(a.ammo.sniper).toBeUndefined()
  expect(pickupInReach(w, a)).toMatchObject({ kind: 'sniper' })
  const ev = run(w, 1, press(a, Button.Use))
  expect(only(ev, 'pickup')).toHaveLength(1)
  expect(a.guns).toEqual(['rifle', 'pistol', 'sniper'])
  expect(a).toMatchObject({ weapon: 'sniper', ammo: { sniper: 5 }, vehicle: null })
  // The old one lies there as it was, and can be taken back.
  expect(pickupInReach(w, a)).toMatchObject({ kind: 'shotgun', rounds: 2 })
  run(w, 1, press(a, 0)); run(w, 1, press(a, Button.Use))
  expect(a.ammo).toEqual({ rifle: 30, pistol: 12, shotgun: 2 })
})

test('a gun found in the middle of a fight does not change the one in hand', () => {
  const { w, p: [a] } = setup(1)
  put(a, -60, 0, 0)
  run(w, 1, press(a, Button.Aim))
  expect(a.weapon).toBe('rifle')
  expect(a.guns).toHaveLength(CARRY)
})

test('the fallen drop the gun in their hand with what is left in it', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, 0, 6, 30); carry(a, 'lmg', 'pistol'); a.ammo.lmg = 17
  damage(w, w.pending, a, b, 999, 'rifle')
  const lying = w.pickups.at(-1)!
  expect(lying).toMatchObject({ kind: 'lmg', rounds: 17, available: true })
  expect(lying.pos.y).toBeCloseTo(0, 1)
  put(b, 0, 0, 30)
  run(w, 1)
  expect(b.ammo.lmg).toBe(17)
  expect(w.pickups).not.toContain(lying)
})

test('at most eight guns lie about, each for fifteen seconds', () => {
  const { w, p: [a, b] } = setup(2), own = w.pickups.length
  put(b, 40, 5, 0)
  for (let n = 0; n < 11; n++) { put(a, -20 + n * 3, 0, 40); a.alive = true; a.hp = 1; damage(w, w.pending, a, b, 99, 'rifle') }
  expect(w.pickups.length).toBe(own + DROP.most)
  expect(w.pickups.find(k => k.until !== undefined)!.pos.x).toBeCloseTo(-11)
  expect(new Set(w.pickups.map(k => k.id)).size).toBe(w.pickups.length)
  put(a, 0, 0, -40)
  run(w, DROP.seconds * TICK_RATE + 1)
  expect(w.pickups.length).toBe(own)
})

test('rounds for a gun you carry top it up', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, 0, 0, 30); a.ammo.rifle = 8; a.spare.rifle = 0
  damage(w, w.pending, a, b, 999, 'rifle')
  put(b, 0, 0, 30); b.ammo.rifle = 5
  run(w, 1)
  expect(b.ammo.rifle).toBe(13)
  expect(b.guns).toHaveLength(2)
})

test('a death during the rockets event drops their own gun, one at sea drops nothing', () => {
  const { w, p: [a, b] } = setup(2), own = w.pickups.length
  put(a, 0, 0, 30)
  w.secrets.get(a.id)!.kit = { weapon: 'rifle', ammo: { rifle: 9 }, spare: { rifle: 40 } }
  a.weapon = 'rocket'; a.ammo = { rocket: 2 }
  damage(w, w.pending, a, b, 999, 'rocket')
  expect(w.pickups.at(-1)).toMatchObject({ kind: 'rifle', rounds: 9, spare: 40 })
  put(b, 0, 0, 75)
  damage(w, w.pending, b, null, 999, 'fall')
  expect(w.pickups).toHaveLength(own + 1)
})
