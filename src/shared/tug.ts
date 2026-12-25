// What the hook pulls over: a found gun or first aid flies to whoever caught it, an enemy is thrown towards them.
import { DT, TICK_RATE } from './constants.ts'
import { floorUnder, letGo } from './movement.ts'
import type { World } from './sim.ts'
import type { Pickup, Player, Vec3 } from './types.ts'

/** Metres a second, and seconds it waits at your feet before going home. */
const FLY = 30, WAIT = 8
interface Pulled extends Pickup { pulled?: { by: number; home: Vec3; until: number } }

/** Call when `movePlayer` reports Moved.Tug: `id` is what the hook caught, a pickup or minus a player. */
export function startTug(w: World, p: Player, id: number): void {
  if (id > 0) {
    const k = w.pickups.find(k => k.id === id) as Pulled | undefined
    if (k) k.pulled = { by: p.id, home: k.pulled?.home ?? { ...k.pos }, until: w.tick + WAIT * TICK_RATE }
    return
  }
  const q = w.players.find(q => q.id === -id)
  if (!q) return
  // They meet halfway: movePlayer throws the other one.
  const x = p.pos.x - q.pos.x, z = p.pos.z - q.pos.z, d = Math.max(0.01, Math.hypot(x, z))
  letGo(q)
  q.vel = { x: x / d * 11, y: Math.max(q.vel.y, 6), z: z / d * 11 }
  q.grounded = q.sliding = false
}

/** Call before pickups are handed out. */
export function stepTugs(w: World): void {
  for (const k of w.pickups as Pulled[]) {
    const t = k.pulled
    if (!t) continue
    const p = w.players.find(p => p.id === t.by && p.alive)
    if (!k.available || w.tick > t.until || (!p && t.by >= 0)) { k.pos = t.home; k.pulled = undefined; continue }
    // Once here it lies where it fell.
    if (!p) continue
    const x = p.pos.x - k.pos.x, y = p.pos.y - k.pos.y, z = p.pos.z - k.pos.z, d = Math.hypot(x, y, z)
    if (d < 0.9) { t.by = -1; k.pos = { x: k.pos.x, y: floorUnder(w.map, k.pos.x, p.pos.y, k.pos.z), z: k.pos.z } }
    else { const go = Math.min(1, FLY * DT / d); k.pos = { x: k.pos.x + x * go, y: k.pos.y + y * go, z: k.pos.z + z * go } }
  }
}
