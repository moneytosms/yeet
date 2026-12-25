// Carrying guns: which one is in hand, what lies on the ground, and taking, swapping and dropping it.
import { equip } from './combat.ts'
import { CARRY, CLASSES, DROP, PICKUP_SECONDS, TICK_RATE, WEAPONS } from './constants.ts'
import { RULES } from './modes/index.ts'
import type { LivePickup, World } from './sim.ts'
import { rayWorld } from './space.ts'
import { Button, type GameEvent, type Pickup, type Player, type Snapshot, type WeaponId } from './types.ts'

export const SWITCH_SECONDS = 0.25
const HEAL = 50
/** Metres over the ground, and up or down. */
const REACH = 1.4, TALL = 1.8
/** Ids of dropped guns run round above those of the map's own pickups. */
const FIRST_DROP = 1000, DROP_IDS = 60000
const DOWN = { x: 0, y: -1, z: 0 }

/** The gun in hand after these buttons went down. Slots nobody fills change nothing. */
export function switched(guns: readonly WeaponId[], weapon: WeaponId, pressed: number): WeaponId {
  const slot = pressed & Button.Slot1 ? 0 : pressed & Button.Slot2 ? 1 : pressed & Button.Slot3 ? 2 : -1
  if (slot >= 0) return guns[slot] ?? weapon
  const step = (pressed & Button.Next ? 1 : 0) - (pressed & Button.Prev ? 1 : 0)
  return step && guns.length ? guns[(guns.indexOf(weapon) + step + guns.length) % guns.length] : weapon
}

const near = (p: Player, k: Pickup) => Math.hypot(p.pos.x - k.pos.x, p.pos.z - k.pos.z) < REACH && Math.abs(p.pos.y - k.pos.y) < TALL
/** On foot, and not holding a rocket launcher only for the length of an event. */
const free = (w: Pick<Snapshot, 'chaos'>, p: Player) => p.alive && p.vehicle === null && w.chaos?.kind !== 'rockets'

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
function lay(w: World, p: Player, kind: WeaponId, rounds: number) {
  if (kind === 'claws' || w.phase !== 'playing' || RULES[w.mode].gunPickups === false) return
  const from = { x: p.pos.x, y: p.pos.y + 0.5, z: p.pos.z }, pos = { ...from, y: from.y - rayWorld(w.map, from, DOWN, 200) }
  if (pos.y < w.map.waterY || w.map.lava.some(l => pos.y <= l.pos.y + 0.05 && Math.hypot(pos.x - l.pos.x, pos.z - l.pos.z) < l.radius)) return
  const lying = w.pickups.filter(k => k.until !== undefined)
  if (lying.length >= DROP.most) w.pickups.splice(w.pickups.indexOf(lying[0]), 1)
  w.pickups.push({ id: FIRST_DROP + w.nextDrop++ % DROP_IDS, kind, pos, available: true, rounds, until: w.tick + DROP.seconds * TICK_RATE })
}

/** The gun in hand falls where its owner did. During the rockets event that is their own gun, not the launcher. */
export function dropGun(w: World, p: Player) {
  const { weapon, ammo } = w.secrets.get(p.id)!.kit ?? p
  if (ammo[weapon] !== undefined) lay(w, p, weapon, ammo[weapon])
}

function take(w: World, ev: GameEvent[], p: Player, k: LivePickup) {
  if (k.until === undefined) {
    k.available = false
    w.pickupBack.set(k.id, w.tick + PICKUP_SECONDS * TICK_RATE)
  } else w.pickups.splice(w.pickups.indexOf(k), 1)
  ev.push({ t: 'pickup', by: p.id, kind: k.kind, pos: { ...k.pos } })
}

/** The Use button beside a gun: takes it and leaves the third one in its place. False when there is none. */
export function swapGun(w: World, ev: GameEvent[], p: Player): boolean {
  const k = pickupInReach(w, p)
  if (!k || k.kind === 'health') return false
  const old = p.guns[CARRY - 1], rounds = p.ammo[old] ?? 0
  take(w, ev, p, k)
  delete p.ammo[old]
  p.ammo[k.kind] = k.rounds ?? WEAPONS[k.kind].mag
  p.guns = Object.keys(p.ammo) as WeaponId[]
  equip(p, w.secrets.get(p.id)!, k.kind)
  lay(w, p, old, rounds)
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
      const p = w.players.find(p => p.alive && p.vehicle === null && near(p, k) && p.hp < CLASSES[p.cls].hp)
      if (!p) continue
      p.hp = Math.min(CLASSES[p.cls].hp, p.hp + HEAL)
      take(w, ev, p, k)
      continue
    }
    const { mag } = WEAPONS[kind], rounds = k.rounds ?? mag
    // A gun you already have gives its rounds. A new one needs a free slot.
    const p = w.players.find(p => free(w, p) && near(p, k) && (p.ammo[kind] === undefined ? Object.keys(p.ammo).length < CARRY : rounds > 0 && p.ammo[kind] < mag))
    if (!p) continue
    const s = w.secrets.get(p.id)!, had = p.ammo[kind]
    p.ammo[kind] = Math.min(mag, (had ?? 0) + rounds)
    if (had !== undefined) { if (p.weapon === kind && p.ammo[kind] === mag) p.reloading = false }
    // Nobody wants their gun changed in the middle of a fight.
    else if (!(s.input.buttons & (Button.Fire | Button.Aim))) equip(p, s, kind)
    take(w, ev, p, k)
  }
}
