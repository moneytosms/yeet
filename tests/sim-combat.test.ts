import { expect, test } from 'vitest'
import { BUGGY, CLASSES, RESPAWN_SECONDS, TICK_RATE, WEAPONS } from '../src/shared/constants.ts'
import { GADGETS } from '../src/shared/gadgets.ts'
import { addPlayer, canSee, removePlayer, setClass } from '../src/shared/sim.ts'
import { Button, type ClassId, type ModeId, type Player, type WeaponId } from '../src/shared/types.ts'
import { TEST_MAP, aimAt, only, put, run, setup } from './helpers.ts'

const shoot = (a: Player, b: Player, height = 1) => ({ ...aimAt(a, b, height), buttons: Button.Fire | Button.Aim })
const give = (p: Player, k: keyof typeof WEAPONS) => { p.weapon = k; p.ammo[k] = WEAPONS[k].mag }

test('rifle does body and head damage from eye height', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, 0, 0, 10); put(b, 0, 0, 0)
  const ev = run(w, 1, [[a, shoot(a, b)]])
  expect(only(ev, 'shot')[0].from).toEqual({ x: 0, y: 1.6, z: 10 })
  expect(only(ev, 'hit')[0]).toMatchObject({ by: a.id, to: b.id, dmg: 14, head: false })
  expect(b.hp).toBe(86)
  run(w, 10)
  expect(only(run(w, 1, [[a, shoot(a, b, 1.65)]]), 'hit')[0]).toMatchObject({ dmg: 22, head: true })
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
  expect(a.weapon).toBe('rifle')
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
  expect(b.hp).toBe(86)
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

/** Seconds a perfect aim needs, from the first shot to the kill. */
function timeToKill(weapon: WeaponId, distance: number, hp = 100) {
  const { w, p: [a, b] } = setup(2)
  put(a, -30, 0, 40); put(b, -30, 0, 40 - distance); give(a, weapon); b.hp = hp
  let first = 0
  for (let n = 0; n < 300; n++) {
    const ev = run(w, 1, [[a, WEAPONS[weapon].auto || n % 2 === 0 ? shoot(a, b) : {}]])
    if (!first && only(ev, 'shot').length) first = w.tick
    if (only(ev, 'kill').length) return (w.tick - first) / TICK_RATE
  }
  return Infinity
}

test('automatic guns kill in about a second at their best range', () => {
  const table = (['rifle', 'smg', 'lmg', 'burst', 'pistol', 'shotgun', 'sniper'] as const).map(k => [k, timeToKill(k, 8)] as const)
  console.log('body shots, seconds to kill: ' + table.map(([k, s]) => `${k} ${s.toFixed(2)}`).join(', '))
  for (const [k, s] of table) {
    if (!WEAPONS[k].auto) continue
    expect(s, k).toBeGreaterThan(0.65)
    expect(s, k).toBeLessThan(1.2)
  }
})

test('guns fade with distance, the sniper rifle does not', () => {
  const hit = (weapon: WeaponId, distance: number) => {
    const { w, p: [a, b] } = setup(2)
    put(a, -30, 0, 55); put(b, -30, 0, 55 - distance); give(a, weapon)
    for (let n = 0; n < 200; n++) { b.hp = 100; const h = only(run(w, 1, [[a, n % 3 ? {} : shoot(a, b)]]), 'hit')[0]; if (h) return h.dmg }
    return 0
  }
  expect(hit('smg', 10)).toBe(WEAPONS.smg.damage)
  expect(hit('smg', 56)).toBeLessThan(6)
  expect(hit('sniper', 100)).toBe(WEAPONS.sniper.damage)
})

test('the sniper rifle is only accurate through the scope', () => {
  const hits = (buttons: number) => {
    let n = 0
    for (let seed = 1; seed <= 20; seed++) {
      const { w, p: [a, b] } = setup(2, 'ffa', seed)
      put(a, -30, 0, 50); put(b, -30, 0, 0); give(a, 'sniper')
      n += only(run(w, 1, [[a, { ...aimAt(a, b), buttons }]]), 'hit').length
    }
    return n
  }
  expect(hits(Button.Fire | Button.Aim)).toBe(20)
  expect(hits(Button.Fire)).toBeLessThan(6)
})

test('burst fires three rounds per pull and always finishes', () => {
  const { w, p: [a] } = setup(1)
  put(a, 0, 0, 10); give(a, 'burst')
  const ev = run(w, 1, [[a, { buttons: Button.Fire }]])
  ev.push(...run(w, 30, [[a, {}]]))
  expect(only(ev, 'shot')).toHaveLength(3)
  expect(a.ammo.burst).toBe(24)
  // Held: 3 rounds every 0.42 s, so 21 in 7 pulls.
  expect(only(run(w, 88, [[a, { buttons: Button.Fire }]]), 'shot').length).toBe(21)
})

test('ducks bounce up to three times, turn towards people and go off', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, -30, 0, 50); put(b, -60, 0, -60); give(a, 'duck')
  const ev = run(w, 1, [[a, { buttons: Button.Fire }]])
  let bounces = 0, up = true
  for (let n = 0; n < 200 && w.projectiles.length; n++) {
    ev.push(...run(w, 1))
    const duck = w.projectiles[0]
    if (duck) { expect(duck.kind).toBe('duck'); if (duck.vel.y > 0 && !up) bounces++; up = duck.vel.y > 0 }
  }
  expect(bounces).toBe(3)
  expect(only(ev, 'boom')).toHaveLength(1)
  // Someone 4 m to the side of the first bounce gets a visit.
  const s = setup(2)
  put(s.p[0], -30, 0, 50); put(s.p[1], -26, 0, 30); give(s.p[0], 'duck')
  run(s.w, 1, [[s.p[0], { buttons: Button.Fire }]])
  run(s.w, 90)
  expect(s.p[1].hp).toBeLessThan(60)
})

test('ducks skip on water and bounce off walls', () => {
  const { w, p: [a] } = setup(1)
  put(a, -30, 0, 58, Math.PI); give(a, 'duck')
  const ev = run(w, 1, [[a, { yaw: Math.PI, pitch: -0.3, buttons: Button.Fire }]])
  let low = 9
  while (w.projectiles.length) { ev.push(...run(w, 1)); low = Math.min(low, w.projectiles[0]?.pos.y ?? 9) }
  expect(low).toBeGreaterThan(-1.2)
  const s = setup(1)
  put(s.p[0], 0, 0, -5); give(s.p[0], 'duck')
  run(s.w, 1, [[s.p[0], { buttons: Button.Fire }]])
  run(s.w, 12)
  expect(s.w.projectiles[0].vel.z).toBeGreaterThan(0)
})

test('the air cannon shoves enemies, buggies and rockets, and lifts its owner off the floor', () => {
  const { w, p: [a, b, c] } = setup(3)
  put(a, -30, 0, 40); put(b, -30, 0, 34); put(c, -30, 0, 46); give(a, 'blower')
  const ev = run(w, 1, [[a, { buttons: Button.Fire }]])
  expect(only(ev, 'shove')).toHaveLength(1)
  expect(only(ev, 'hit')).toHaveLength(0)
  run(w, 45)
  expect(b.pos.z).toBeLessThan(24)
  expect([b.hp, c.pos.z]).toEqual([100, 46])
  const v = w.vehicles[0]
  put(a, v.pos.x, 0, v.pos.z + 6)
  run(w, 1, [[a, { buttons: Button.Fire }]])
  run(w, 10)
  expect(v.pos.z).toBeLessThan(17)
  // A rocket on its way in goes back and now belongs to a.
  put(a, -30, 0, 40); put(b, 60, 14, 0); put(c, -30, 0, 10); give(c, 'rocket')
  run(w, 30, [[a, {}]])
  run(w, 1, [[c, { yaw: Math.PI, buttons: Button.Fire }], [a, {}]])
  run(w, 18, [[a, {}]])
  run(w, 1, [[a, { buttons: Button.Fire }]])
  expect(w.projectiles[0]).toMatchObject({ owner: a.id })
  expect(w.projectiles[0].vel.z).toBeLessThan(-30)
  w.projectiles = []
  put(a, -30, 0, 40)
  run(w, 30, [[a, {}]])
  let top = 0
  for (let n = 0; n < 60; n++) { run(w, 1, [[a, { pitch: -1.5, buttons: n ? 0 : Button.Fire }]]); top = Math.max(top, a.pos.y) }
  expect(top).toBeGreaterThan(3)
  expect(a.hp).toBe(100)
})

test('being blown into the sea is the blower\'s kill', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, -30, 0, 56, Math.PI); put(b, -30, 0, 60, Math.PI); give(a, 'blower'); b.hp = 10
  const ev = run(w, 1, [[a, { yaw: Math.PI, buttons: Button.Fire }]])
  ev.push(...run(w, 100))
  expect(only(ev, 'kill')).toEqual([{ t: 'kill', by: a.id, to: b.id, weapon: 'fall' }])
  expect(a.kills).toBe(1)
})

test('explosions throw people far', () => {
  const { w, p: [a, b] } = setup(2)
  put(a, -30, 0, 50); put(b, -30, 0, 20); b.hp = 1000; give(a, 'rocket')
  run(w, 1, [[a, { ...aimAt(a, b, 0.3), buttons: Button.Fire | Button.Aim }]])
  let top = 0
  for (let n = 0; n < 75; n++) { run(w, 1); top = Math.max(top, b.pos.y) }
  console.log(`rocket: thrown ${(20 - b.pos.z).toFixed(1)} m away and ${top.toFixed(1)} m up`)
  expect(top).toBeGreaterThan(2)
  expect(20 - b.pos.z).toBeGreaterThan(8)
})

// Abilities and gadgets.

const ABILITY = { buttons: Button.Ability }
function as(cls: ClassId, count = 2, mode: ModeId = 'ffa') {
  const s = setup(count, mode)
  s.p[0].cls = cls
  put(s.p[0], -30, 0, 40)
  s.p.slice(1).forEach((q, n) => put(q, 60, 14, -60 + n * 5))
  return s
}

test('party bomb throws everyone, thrower and friends too, and barely hurts', () => {
  const { w, p: [a, b, c] } = as('trooper', 3, 'tdm')
  expect([a.team, b.team, c.team]).toEqual([1, 2, 1])
  put(b, -31, 0, 39); put(c, -29, 0, 41)
  const ev = run(w, 1, [[a, { ...ABILITY, pitch: -1.5 }]])
  expect(only(ev, 'ability')).toEqual([{ t: 'ability', by: a.id, cls: 'trooper', pos: { x: -30, y: 0, z: 40 } }])
  expect(w.projectiles[0].kind).toBe('bomb')
  let fuse = 0, tops = [0, 0, 0]
  for (let n = 0; n < 70; n++) {
    ev.push(...run(w, 1))
    if (w.gadgets[0]?.kind === 'bomb') fuse++
    tops = [a, b, c].map((p, k) => Math.max(tops[k], p.pos.y))
  }
  console.log(`party bomb: thrown ${tops.map(t => t.toFixed(1)).join(', ')} m up`)
  expect(fuse).toBeGreaterThan(14)
  for (const t of tops) expect(t).toBeGreaterThan(4)
  expect([a.hp, c.hp]).toEqual([100, 100])
  expect(b.hp).toBeGreaterThan(85)
  expect(b.hp).toBeLessThan(100)
  expect(only(ev, 'gone')).toMatchObject([{ kind: 'bomb' }])
  expect(only(ev, 'shove')).toHaveLength(1)
  // Cooling down.
  expect(a.abilityWait).toBeGreaterThan(9)
  expect(only(run(w, 1, [[a, ABILITY]]), 'ability')).toHaveLength(0)
  run(w, CLASSES.trooper.cooldown * TICK_RATE, [[a, {}]])
  expect(a.abilityWait).toBe(0)
  expect(only(run(w, 1, [[a, ABILITY]]), 'ability')).toHaveLength(1)
})

test('decoy runs off, and pops in the face of whoever shoots it', () => {
  const { w, p: [a, b] } = as('sniper')
  run(w, 1, [[a, ABILITY]])
  run(w, 45)
  const g = w.gadgets[0]
  expect(g).toMatchObject({ kind: 'decoy', owner: a.id })
  expect(g.pos.z).toBeLessThan(29)
  put(b, -30, 0, g.pos.z - 20)
  const ev = run(w, 1, [[b, { ...aimAt(b, { ...a, pos: g.pos }), buttons: Button.Fire | Button.Aim }]])
  expect(w.gadgets).toHaveLength(0)
  expect(only(ev, 'gone')).toMatchObject([{ kind: 'decoy' }])
  expect(b.vel.z).toBeLessThan(-10)
  expect(b.vel.y).toBeGreaterThan(5)
  // Runs into the wall at z -10, turns and carries on. Its owner's bullets go through.
  a.abilityWait = 0
  put(a, 0, 0, -4)
  run(w, 1, [[a, {}]])
  run(w, 1, [[a, ABILITY]])
  run(w, 5)
  run(w, 1, [[a, { buttons: Button.Fire }]])
  expect(w.gadgets).toHaveLength(1)
  run(w, 60)
  expect(Math.hypot(w.gadgets[0].pos.x, w.gadgets[0].pos.z + 9)).toBeGreaterThan(3)
  run(w, 8 * TICK_RATE)
  expect(w.gadgets).toHaveLength(0)
})

test('shield wall stops enemy bullets, rockets and blasts, lets friends through, and breaks', () => {
  const { w, p: [a, b, c] } = as('heavy', 3, 'tdm')
  run(w, 1, [[a, ABILITY]])
  expect(w.gadgets[0]).toMatchObject({ kind: 'shield', owner: a.id, team: 1, pos: { x: -30, y: 0, z: 38 } })
  put(b, -30, 0, 25)
  expect(only(run(w, 5, [[b, shoot(b, a)]]), 'hit')).toHaveLength(0)
  expect(w.gadgets[0].hp).toBeLessThan(GADGETS.shield.hp)
  give(b, 'rocket')
  run(w, 20, [[b, {}]])
  run(w, 1, [[b, shoot(b, a)]])
  const ev = run(w, 20)
  expect(only(ev, 'boom')).toHaveLength(1)
  expect(a.hp).toBe(100)
  expect(a.pos.z).toBe(40)
  put(c, -30, 0, 42)
  expect(only(run(w, 1, [[c, shoot(c, b)]]), 'hit')).toHaveLength(1)
  // Nobody is stopped from walking through.
  run(w, 45, [[a, { moveZ: 1 }]])
  expect(a.pos.z).toBeLessThan(35)
  put(a, 60, 14, -60)
  w.gadgets[0].hp = 5
  b.hp = 100; give(b, 'rifle')
  run(w, 20, [[b, {}]])
  put(b, -30, 0, 25)
  expect(only(run(w, 1, [[b, { ...shoot(b, c), yaw: Math.PI }]]), 'gone')).toMatchObject([{ kind: 'shield' }])
})

test('turret shoots enemies in range and sight only, and can be destroyed', () => {
  const { w, p: [a, b, c] } = as('engineer', 3, 'tdm')
  run(w, 1, [[a, ABILITY]])
  put(a, 60, 14, -60)
  put(b, -30, 0, 60 - 60 + 5); put(c, -30, 0, 32)
  expect(only(run(w, 60), 'hit')).toHaveLength(0)
  put(b, -30, 0, 25)
  const ev = run(w, 60)
  expect(only(ev, 'hit').length).toBeGreaterThan(3)
  expect(only(ev, 'hit').every(h => h.by === a.id && h.to === b.id)).toBe(true)
  b.hp = 1
  expect(only(run(w, 30), 'kill')[0]).toMatchObject({ by: a.id, weapon: 'turret' })
  run(w, 100)
  put(b, -30, 0, 25); b.hp = 1000; put(c, 60, 14, -50)
  const fight = run(w, 60, [[b, { ...aimAt(b, { ...a, pos: w.gadgets[0].pos }, 0.6), buttons: Button.Fire | Button.Aim }]])
  expect(only(fight, 'gone')).toMatchObject([{ kind: 'turret' }])
})

test('a wall hides people from the turret', () => {
  const { w, p: [a, b] } = as('engineer')
  put(a, 0, 0, -3)
  run(w, 1, [[a, ABILITY]])
  put(a, 60, 14, -60); put(b, 0, 0, -14)
  expect(only(run(w, 60), 'shot')).toHaveLength(0)
})

test('healing ring heals the team up to full, nobody else', () => {
  const { w, p: [a, b, c] } = as('medic', 3, 'tdm')
  put(b, -31, 0, 40); put(c, -29, 0, 40); c.cls = 'heavy'
  a.hp = b.hp = c.hp = 50
  run(w, 1, [[a, ABILITY]])
  run(w, 60)
  expect(b.hp).toBe(50)
  expect(a.hp).toBeGreaterThan(70)
  run(w, 5 * TICK_RATE)
  expect([a.hp, b.hp, c.hp]).toEqual([100, 50, 130])
})

test('one gadget each, and it leaves with its owner', () => {
  const { w, p: [a] } = as('heavy')
  run(w, 1, [[a, ABILITY]])
  a.abilityWait = 0
  run(w, 1, [[a, {}]])
  expect(only(run(w, 1, [[a, ABILITY]]), 'gone')).toHaveLength(1)
  expect(w.gadgets).toHaveLength(1)
  removePlayer(w, a.id)
  expect(w.gadgets).toHaveLength(0)
  expect(only(run(w, 1), 'gone')).toMatchObject([{ kind: 'shield' }])
})

test('a buggy blown up by a rocket flies', () => {
  const { w, p: [a] } = setup(1)
  const v = w.vehicles[0]
  put(a, v.pos.x, 0, v.pos.z + 12); give(a, 'rocket')
  run(w, 1, [[a, { pitch: -0.1, buttons: Button.Fire | Button.Aim }]])
  let top = 0
  for (let n = 0; n < 40; n++) { run(w, 1); top = Math.max(top, v.pos.y) }
  expect(top).toBeGreaterThan(0.8)
  expect(v.hp).toBeLessThan(BUGGY.hp)
})

test('class health and guns apply at once while unused, else at the next spawn, and stay', () => {
  const { w, p: [a] } = setup(1)
  a.hp = 50
  setClass(w, a.id, 'medic')
  expect(a).toMatchObject({ cls: 'medic', hp: 50, weapon: 'burst' })
  setClass(w, a.id, 'trooper')
  a.ammo.rifle = 29
  addPlayer(w, { name: 'Scout', bot: false, cls: 'scout' })
  expect(w.players[1]).toMatchObject({ cls: 'scout', hp: 95, weapon: 'smg' })
  setClass(w, a.id, 'heavy')
  expect(a.cls).toBe('trooper')
  for (let n = 0; n < 2; n++) {
    a.hp = 0; a.alive = false
    run(w, 1)
    expect(a).toMatchObject({ cls: 'heavy', hp: 130, weapon: 'lmg', ammo: { lmg: 80, pistol: 12 } })
  }
})
