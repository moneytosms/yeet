import { expect, test } from 'vitest'
import { Taps } from '../src/client/input/logic.ts'
import { Shots } from '../src/client/input/shots.ts'
import { DT, WEAPONS } from '../src/shared/constants.ts'
import { snapshot, step } from '../src/shared/sim.ts'
import { Button, type GameEvent, type Input, type WeaponId } from '../src/shared/types.ts'
import { input, only, put, setup, TEST_MAP } from './helpers.ts'

type Shot = Extract<GameEvent, { t: 'shot' }>

/** Plays at 60 pictures a second against a server `lag` ticks away each way. `finger` says when the trigger is down. */
function play(weapon: WeaponId, lag: number, seconds: number, finger: (t: number) => { fire: boolean; tap?: number }, endless = false) {
  const { w, p: [me] } = setup(1)
  put(me, 0, 0, 40)
  for (const gun of [weapon, 'pistol'] as const) { me.ammo[gun] = WEAPONS[gun].mag; me.spare[gun] = WEAPONS[gun].spare }
  if (endless) me.spare = {}
  me.guns = Object.keys(me.ammo) as WeaponId[]; me.weapon = weapon
  const shots = new Shots(() => TEST_MAP, () => {}), taps = new Taps()
  const up: Input[] = [], down: { s: ReturnType<typeof snapshot>; ev: GameEvent[] }[] = []
  let view = structuredClone(snapshot(w)), was = false, seq = 0, next = 0
  const mine: { at: number; e: Shot }[] = [], theirs: Shot[] = [], stray: GameEvent[] = [], asked: number[] = []
  const pick = () => structuredClone(view), self = (v: typeof view) => v.players[0]
  for (let frame = 0; frame < seconds * 60; frame++) {
    const now = 1000 + frame * 1000 / 60, t = frame / 60, { fire, tap } = finger(t), aim = { yaw: 0.3 + Math.sin(t) * 0.4, pitch: 0.02 }
    if (fire && !was) { taps.press(Button.Fire, now); asked.push(now) }
    if (tap) taps.press(tap, now)
    was = fire
    const held = fire ? Button.Fire : 0, seen = pick()
    if (now >= next) {
      next = Math.max(next + DT * 1000, now)
      const owed = shots.owed, i = input({ ...(owed ?? aim), seq: ++seq, buttons: taps.take(held | (owed ? Button.Fire : 0), now) })
      shots.tick(seen, self(seen), i, now)
      up.push(i)
      const got = up.length > lag ? up.shift()! : null, ev = step(w, new Map(got ? [[me.id, got]] : []))
      theirs.push(...only(ev, 'shot'))
      down.push({ s: structuredClone(snapshot(w)), ev })
      if (down.length > lag) { const d = down.shift()!; view = d.s; stray.push(...only(shots.heard(d.ev, me.id), 'shot')) }
    }
    const v = pick()
    shots.ahead(v, self(v), taps.peek(held, now), () => aim, now)
    shots.dress(self(v))
    for (const e of shots.take()) if (e.t === 'shot') mine.push({ at: now, e })
    expect(self(v).ammo[self(v).weapon]).toBeGreaterThanOrEqual(0)
  }
  return { mine, theirs, stray, asked, left: self(pick()).ammo, truth: me.ammo, spare: self(pick()).spare, held: me.spare }
}

test.each([['rifle', 0], ['rifle', 3], ['smg', 5], ['pistol', 3], ['burst', 3], ['shotgun', 3], ['sniper', 6], ['lmg', 3]] as const)('%s, %i ticks away: every shot is shown once, where it really goes', (gun, lag) => {
  for (const endless of [false, true]) {
  // Bursts and clicks of odd lengths, then quiet for the last second so that everything is answered.
  const { mine, theirs, stray } = play(gun, lag, 14, (t) => ({ fire: t > 0.3 && t < 12.5 && (t * 1.7) % 1 < 0.55 }), endless)
  expect(theirs.length).toBeGreaterThan(5)
  expect(stray).toHaveLength(0)
  expect(mine).toHaveLength(theirs.length)
  mine.forEach(({ e }, n) => {
    const a = e.to[0], b = theirs[n].to[0]
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.02)
  })
  }
})

test('a click is seen in the frame it was made, whatever the lag', () => {
  const { mine, asked } = play('pistol', 6, 8, (t) => ({ fire: t > 0.31 && t % 0.7 < 0.05 }))
  expect(asked.length).toBeGreaterThan(8)
  for (const at of asked) expect(mine.some((m) => m.at === at)).toBe(true)
})

test('a click just before the gun is ready is kept', () => {
  // Twice as fast as the pistol can go for one extra shot.
  const { mine } = play('pistol', 3, 3, (t) => ({ fire: (t > 0.5 && t < 0.53) || (t > 0.6 && t < 0.63) }))
  expect(mine).toHaveLength(2)
  expect((mine[1].at - mine[0].at) / 1000).toBeLessThan(WEAPONS.pistol.interval + 0.04)
})

test('switching and emptying the magazine stay in step with the server', () => {
  const { mine, theirs, stray, truth, left, spare, held } = play('smg', 4, 12, (t) => ({ fire: t > 0.2 && t < 10 && t % 5 < 4, tap: Math.abs(t - 4.5) < 0.005 ? Button.Next : Math.abs(t - 7) < 0.005 ? Button.Next : 0 }))
  expect(stray).toHaveLength(0)
  expect(mine).toHaveLength(theirs.length)
  expect(left).toEqual(truth)
  expect(spare).toEqual(held)
})

test('reloads and swings are told once and stay in step', () => {
  const { w, p: [me] } = setup(1), lag = 4
  put(me, 0, 0, 40); me.ammo.rifle = 11
  const shots = new Shots(() => TEST_MAP, () => {}), up: Input[] = [], down: { s: ReturnType<typeof snapshot>; ev: GameEvent[] }[] = []
  let view = structuredClone(snapshot(w))
  const mine: string[] = [], theirs: string[] = [], stray: GameEvent[] = [], told = (e: GameEvent) => e.t === 'reload' || e.t === 'swing'
  for (let n = 0; n < 240; n++) {
    const now = 1000 + n * DT * 1000, press = n === 5 ? Button.Reload : n === 20 ? Button.Melee : n === 24 ? Button.Reload : n === 120 ? Button.Melee : n > 150 && n < 170 ? Button.Fire : 0
    const i = input({ seq: n + 1, buttons: press }), v = structuredClone(view)
    shots.tick(v, v.players[0], i, now)
    mine.push(...shots.take().filter(told).map((e) => e.t))
    up.push(i)
    const got = up.length > lag ? up.shift()! : null, ev = step(w, new Map(got ? [[me.id, got]] : []))
    theirs.push(...ev.filter(told).map((e) => e.t))
    down.push({ s: structuredClone(snapshot(w)), ev })
    if (down.length > lag) { const d = down.shift()!; view = d.s; stray.push(...shots.heard(d.ev, me.id).filter(told)) }
  }
  expect(theirs).toEqual(['reload', 'swing', 'reload', 'swing'])
  expect(mine).toEqual(theirs)
  expect(stray).toHaveLength(0)
  const v = structuredClone(view)
  shots.dress(v.players[0])
  expect([v.players[0].ammo, v.players[0].spare]).toEqual([me.ammo, me.spare])
})
