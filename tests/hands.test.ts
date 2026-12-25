// Reloading, spare rounds and the bonk.
import { expect, test } from 'vitest'
import { damage } from '../src/shared/combat.ts'
import { CLASSES, DT, RELOAD, SWING, TICK_RATE, WEAPONS } from '../src/shared/constants.ts'
import { setClass, step, type World } from '../src/shared/sim.ts'
import { Button, type ClassId, type GameEvent, type Player } from '../src/shared/types.ts'
import { input, only, put, setup } from './helpers.ts'

/** Runs some seconds with these buttons held, and gathers what happened. */
function hold(w: World, p: Player, seconds: number, buttons = 0, more: Parameters<typeof input>[0] = {}): GameEvent[] {
  const ev: GameEvent[] = []
  for (let n = 0; n < Math.round(seconds * TICK_RATE); n++) ev.push(...step(w, new Map([[p.id, input({ yaw: p.yaw, pitch: p.pitch, viewTick: w.tick, ...more, buttons })]])))
  return ev
}
const tap = (w: World, p: Player, buttons: number) => [...hold(w, p, DT, buttons), ...hold(w, p, DT)]
const ready = (n = 1, cls?: ClassId) => { const { w, p } = setup(n); if (cls) setClass(w, p[0].id, cls, true); put(p[0], 0, 0, 30); return { w, p, me: p[0] } }

test('R reloads whenever the magazine is not full, also on the run, and the rounds count when it is in', () => {
  const { w, me } = ready(), { reload, spare } = WEAPONS.rifle
  me.ammo.rifle = 12
  const on = { moveZ: 1 }
  hold(w, me, DT, Button.Reload | Button.Sprint | Button.Jump, on)
  expect(me.reloading).toBe(true)
  hold(w, me, reload * RELOAD.in - 0.1, Button.Sprint, on)
  expect([me.ammo.rifle, me.spare.rifle]).toEqual([12, spare])
  hold(w, me, 0.15, Button.Sprint, on)
  expect([me.ammo.rifle, me.spare.rifle]).toEqual([30, spare - 18])
  hold(w, me, reload * (RELOAD.topped - RELOAD.in), Button.Sprint, on)
  expect(me.reloading).toBe(false)
  hold(w, me, DT, Button.Reload)
  expect(me.reloading).toBe(false)
})

test('an empty gun reloads by itself and takes longer than one topped up', () => {
  const time = (left: number) => {
    const { w, me } = ready()
    me.ammo.rifle = left
    hold(w, me, DT, Button.Reload)
    let n = 0
    while (me.reloading && n < 200) { hold(w, me, DT); n++ }
    return n * DT
  }
  expect(time(5)).toBeLessThan(time(0) - 0.2)
  const { w, me } = ready()
  me.ammo.rifle = 0
  hold(w, me, 0.1)
  expect(me.reloading).toBe(true)
})

test('shooting, another gun and a bonk stop a reload before any round has moved', () => {
  for (const b of [Button.Fire, Button.Slot2, Button.Melee]) {
    const { w, me } = ready()
    me.ammo.rifle = 12
    tap(w, me, Button.Reload)
    hold(w, me, 0.4)
    hold(w, me, DT, b)
    expect(me.reloading).toBe(false)
    expect(me.spare.rifle).toBe(WEAPONS.rifle.spare)
  }
})

test('shells go in one at a time and a shot is there after each', () => {
  const { w, me } = ready()
  me.ammo = { shotgun: 1 }; me.spare = { shotgun: 9 }; me.weapon = 'shotgun'; me.guns = ['shotgun']
  const shell = WEAPONS.shotgun.reload / WEAPONS.shotgun.mag
  tap(w, me, Button.Reload)
  hold(w, me, shell * 2)
  expect([me.ammo.shotgun, me.spare.shotgun]).toEqual([3, 7])
  expect(only(hold(w, me, DT, Button.Fire), 'shot')).toHaveLength(1)
  expect([me.ammo.shotgun, me.reloading]).toEqual([2, false])
})

test('a reload asked for while a new gun comes up, or in a swing, is not lost', () => {
  for (const [first, gun] of [[Button.Slot2, 'pistol'], [Button.Melee, 'rifle']] as const) {
    const { w, me } = ready()
    me.ammo.rifle = 5; me.ammo.pistol = 5
    hold(w, me, DT, first)
    hold(w, me, DT, Button.Reload)
    expect(me.reloading).toBe(false)
    hold(w, me, 0.7)
    expect([me.weapon, me.reloading]).toEqual([gun, true])
  }
})

test('without a round left it clicks, and a kill, a health pack or a respawn helps', () => {
  const { w, p: [me, foe] } = ready(2)
  put(foe, 40, 5, 0)
  me.ammo.rifle = me.spare.rifle = 0
  expect(only(hold(w, me, 0.5, Button.Fire), 'shot')).toHaveLength(0)
  expect(me.reloading).toBe(false)
  damage(w, w.pending, foe, me, 999, 'rifle')
  expect(me.spare.rifle).toBe(WEAPONS.rifle.mag)
  me.ammo.rifle = me.spare.rifle = 0
  const pack = w.pickups.find(k => k.kind === 'health') ?? (w.pickups.push({ id: 900, kind: 'health', pos: { x: 0, y: 0, z: 0 }, available: true }), w.pickups.at(-1)!)
  pack.available = true; pack.pos = { ...me.pos }
  hold(w, me, DT)
  expect(me.spare.rifle).toBe(WEAPONS.rifle.mag)
  damage(w, w.pending, me, null, 999, 'fall')
  hold(w, me, 8)
  expect(me.spare).toEqual({ rifle: WEAPONS.rifle.spare, pistol: WEAPONS.pistol.spare })
})

test('a power weapon is thrown away with its last round', () => {
  const { w, me } = ready()
  me.ammo.rocket = 1; me.spare.rocket = 0; me.weapon = 'rocket'; me.guns = ['rifle', 'pistol', 'rocket']
  hold(w, me, DT, Button.Fire)
  expect(me.weapon).toBe('rocket')
  hold(w, me, 1)
  expect([me.weapon, me.guns]).toEqual(['rifle', ['rifle', 'pistol']])
})

test('modes with free rounds never count them', () => {
  for (const mode of ['gungame', 'duckball', 'missions'] as const) expect(setup(2, mode).p[0].spare).toEqual({})
})

/** Somebody a little in front, facing the attacker or away. */
function duel(cls: ClassId, facing: 'front' | 'back', gap = 1.6) {
  const { w, p: [me, foe] } = ready(2)
  setClass(w, foe.id, cls, true)
  put(me, 0, 0, 30); put(foe, 0, 0, 30 - gap)
  me.yaw = me.pitch = 0; foe.yaw = facing === 'front' ? Math.PI : 0
  const held = w.secrets.get(foe.id)!
  held.input = { ...held.input, yaw: foe.yaw }
  w.tracks.players.clear()
  return { w, me, foe }
}

test('every class falls to two bonks from the front and one from behind', () => {
  for (const cls of Object.keys(CLASSES) as ClassId[]) {
    const a = duel(cls, 'front')
    const ev = hold(a.w, a.me, SWING.seconds, Button.Melee)
    expect(only(ev, 'swing')).toHaveLength(1)
    expect(only(ev, 'bonk')[0]?.on).toBe('body')
    expect(a.foe.alive).toBe(true)
    expect(a.foe.hp).toBeLessThanOrEqual(WEAPONS.bonk.damage)
    expect(Math.hypot(a.foe.pos.z - 28.4, a.foe.pos.x)).toBeGreaterThan(1)
    const b = duel(cls, 'back')
    expect(only(hold(b.w, b.me, SWING.seconds, Button.Melee), 'kill')[0]).toMatchObject({ by: b.me.id, weapon: 'bonk' })
  }
})

test('a bonk takes its time, keeps the gun in hand and does not go through walls or far', () => {
  const { w, me, foe } = duel('trooper', 'front')
  const early = hold(w, me, SWING.lands - 0.05, Button.Melee)
  expect(only(early, 'bonk')).toHaveLength(0)
  expect(only(hold(w, me, 0.2, Button.Fire), 'shot')).toHaveLength(0)
  expect(me.weapon).toBe('rifle')
  expect(foe.hp).toBeLessThan(CLASSES.trooper.hp)
  const far = duel('trooper', 'front', 3.4)
  hold(far.w, far.me, SWING.seconds, Button.Melee)
  expect(far.foe.hp).toBe(CLASSES.trooper.hp)
  const wall = duel('trooper', 'front')
  wall.w.map = { ...wall.w.map, boxes: [...wall.w.map.boxes, { min: { x: -3, y: 0, z: 29.1 }, max: { x: 3, y: 4, z: 29.3 } }] }
  expect(only(hold(wall.w, wall.me, SWING.seconds, Button.Melee), 'bonk')[0]?.on).toBe('thing')
  expect(wall.foe.hp).toBe(CLASSES.trooper.hp)
})

test('held in the last slot it swings with Fire, runs faster, and Next goes back to the guns', () => {
  const { w, me } = ready()
  hold(w, me, 0.3, Button.Slot4)
  expect(me.weapon).toBe('bonk')
  expect(only(hold(w, me, SWING.seconds * 2, Button.Fire), 'swing').length).toBeGreaterThanOrEqual(2)
  const pace = () => { hold(w, me, 0.5, Button.Sprint, { moveZ: 1 }); return Math.hypot(me.vel.x, me.vel.z) }
  const quick = pace()
  hold(w, me, DT, Button.Next)
  expect(me.weapon).toBe('rifle')
  expect(quick / pace()).toBeCloseTo(1.15, 1)
})

test('claws have no use for it', () => {
  const { w, me } = ready()
  me.ammo = { claws: 1 }; me.spare = {}; me.weapon = 'claws'
  expect(only(hold(w, me, 0.6, Button.Melee | Button.Slot4), 'swing')).toHaveLength(0)
  expect(me.weapon).toBe('claws')
})
