// Carrying guns: which one is in hand, what lies on the ground, and taking, swapping and dropping it.
import { equip } from './combat.ts'
import { CARRY, CLASSES, DROP, PICKUP_SECONDS, TICK_RATE, WEAPONS } from './constants.ts'
import { RULES } from './modes/index.ts'
import type { LivePickup, World } from './sim.ts'
import { rayWorld } from './space.ts'
import { Button, type GameEvent, type Pickup, type Player, type Snapshot, type WeaponId } from './types.ts'

export { SWITCH_SECONDS, switched } from './trigger.ts'
const HEAL = 50
/** Metres over the ground, and up or down. */
const REACH = 1.4, TALL = 1.8
/** Ids of dropped guns run round above those of the map's own pickups. */
const FIRST_DROP = 1000, DROP_IDS = 60000
const DOWN = { x: 0, y: -1, z: 0 }

const near = (p: Player, k: Pickup) => Math.hypot(p.pos.x - k.pos.x, p.pos.z - k.pos.z) < REACH && Math.abs(p.pos.y - k.pos.y) < TALL
/** On foot, and not holding a rocket launcher only for the length of an event. */
const free = (w: Pick<Snapshot, 'chaos'>, p: Player) => p.alive && p.vehicle === null && w.chaos?.kind !== 'rockets'

/** Adds rounds to what is carried for a gun and then to its magazine, and returns how many had room. Guns that never run out take none. */
export function addRounds(p: Player, gun: WeaponId, rounds: number, top = false): number {
  const { mag, spare } = WEAPONS[gun], has = p.spare[gun], held = p.ammo[gun] ?? 0
  const kept = has === undefined ? 0 : Math.max(0, Math.min(rounds, spare - has)), put = top ? Math.max(0, Math.min(rounds - kept, mag - held)) : 0
  if (has !== undefined) p.spare[gun] = has + kept
  if (put) p.ammo[gun] = held + put
  return kept + put
}
/** Down to a magazine or less in the pocket for a gun they carry. */
export const lowOn = (p: Pick<Player, 'spare'>, gun: WeaponId) => (p.spare[gun] ?? Infinity) <= Math.min(WEAPONS[gun].mag, WEAPONS[gun].spare / 2)

/** The gun that Use would swap for the one in the third slot: the closest at your feet. It comes before getting into a buggy. */
export function pickupInReach(view: Pick<Snapshot, 'pickups' | 'chaos'>, self: Player): Pickup | null {
  if (!free(view, self) || self.guns.length < CARRY) return null
  let best: Pickup | null = null, top = Infinity
  for (const k of view.pickups) {
    if (!k.available || k.kind === 'health' || self.guns.includes(k.kind) || !near(self, k)) continue
    const d = Math.hypot(k.pos.x - self.pos.x, k.pos.z - self.pos.z)
    if (d < top) { top = d; best = k }
  }
  return best
}

/** Leaves a gun on the floor below a player. Nothing is left in the sea, in lava, or where the mode has no guns lying about. */
function lay(w: World, p: Player, kind: WeaponId, rounds: number, spare: number) {
  if (kind === 'claws' || kind === 'bonk' || rounds + spare <= 0 || w.phase !== 'playing' || RULES[w.mode].gunPickups === false) return
  const from = { x: p.pos.x, y: p.pos.y + 0.5, z: p.pos.z }, pos = { ...from, y: from.y - rayWorld(w.map, from, DOWN, 200) }
  if (pos.y < w.map.waterY || w.map.lava.some(l => pos.y <= l.pos.y + 0.05 && Math.hypot(pos.x - l.pos.x, pos.z - l.pos.z) < l.radius)) return
  const lying = w.pickups.filter(k => k.until !== undefined)
  if (lying.length >= DROP.most) w.pickups.splice(w.pickups.indexOf(lying[0]), 1)
  w.pickups.push({ id: FIRST_DROP + w.nextDrop++ % DROP_IDS, kind, pos, available: true, rounds, spare, until: w.tick + DROP.seconds * TICK_RATE })
}

/** The gun in hand falls where its owner did. During the rockets event that is their own gun, not the launcher. */
export function dropGun(w: World, p: Player) {
  const { weapon, ammo, spare } = w.secrets.get(p.id)!.kit ?? p, gun = ammo[weapon] === undefined ? (Object.keys(ammo) as WeaponId[])[0] : weapon
  if (gun) lay(w, p, gun, ammo[gun]!, spare[gun] ?? 0)
}

function take(w: World, ev: GameEvent[], p: Player, k: LivePickup) {
  if (k.until === undefined) {
    k.available = false
    w.pickupBack.set(k.id, w.tick + PICKUP_SECONDS * TICK_RATE)
  } else w.pickups.splice(w.pickups.indexOf(k), 1)
  ev.push({ t: 'pickup', by: p.id, kind: k.kind, pos: { ...k.pos } })
}

/** A new gun, with the rounds that lay beside it. The map's own come with all of theirs. */
function gain(p: Player, gun: WeaponId, k: LivePickup) {
  p.ammo[gun] = k.rounds ?? WEAPONS[gun].mag
  p.spare[gun] = k.rounds === undefined ? WEAPONS[gun].spare : k.spare ?? 0
}

/** The Use button beside a gun: takes it and leaves the third one in its place. False when there is none. */
export function swapGun(w: World, ev: GameEvent[], p: Player): boolean {
  const k = pickupInReach(w, p)
  if (!k || k.kind === 'health') return false
  const old = p.guns[CARRY - 1], rounds = p.ammo[old] ?? 0, spare = p.spare[old] ?? 0
  take(w, ev, p, k)
  delete p.ammo[old]
  delete p.spare[old]
  gain(p, k.kind, k)
  p.guns = Object.keys(p.ammo) as WeaponId[]
  equip(p, w.secrets.get(p.id)!, k.kind)
  lay(w, p, old, rounds, spare)
  return true
}

/** Things on the ground come back, go away, and are taken by whoever walks over them and has a use for them. */
export function stepPickups(w: World, ev: GameEvent[]) {
  for (const k of [...w.pickups]) {
    if (k.until !== undefined && w.tick >= k.until) { w.pickups.splice(w.pickups.indexOf(k), 1); continue }
    if (k.kind !== 'health' && RULES[w.mode].gunPickups === false) continue
    if (!k.available) { if (w.tick >= (w.pickupBack.get(k.id) ?? 0)) k.available = true; else continue }
    const kind = k.kind
    if (kind === 'health') {
      const p = w.players.find(p => p.alive && p.vehicle === null && near(p, k) && (p.hp < CLASSES[p.cls].hp || p.guns.some(g => lowOn(p, g))))
      if (!p) continue
      for (const g of p.guns) addRounds(p, g, WEAPONS[g].mag)
      p.hp = Math.min(CLASSES[p.cls].hp, p.hp + HEAL)
      take(w, ev, p, k)
      continue
    }
    const { mag, spare } = WEAPONS[kind], rounds = k.rounds === undefined ? mag + spare : k.rounds + (k.spare ?? 0)
    const room = (p: Player) => p.ammo[kind]! < mag || (p.spare[kind] ?? spare) < spare
    // A gun you already have gives its rounds. A new one needs a free slot.
    const p = w.players.find(p => free(w, p) && near(p, k) && (p.ammo[kind] === undefined ? Object.keys(p.ammo).length < CARRY : rounds > 0 && room(p)))
    if (!p) continue
    const s = w.secrets.get(p.id)!
    if (p.ammo[kind] !== undefined) {
      addRounds(p, kind, rounds, true)
      if (p.weapon === kind && p.ammo[kind] === mag) p.reloading = false
    } else {
      gain(p, kind, k)
      // Nobody wants their gun changed in the middle of a fight.
      if (!(s.input.buttons & (Button.Fire | Button.Aim))) equip(p, s, kind)
    }
    take(w, ev, p, k)
  }
}
