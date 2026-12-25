import * as canyon from './canyon.ts'
import * as city from './city.ts'
import * as volcano from './volcano.ts'
import type { Part } from '../glb.ts'
import { FURNITURE_MODELS } from './rooms.ts'
import { houseA, houseB, tower, warehouse } from './buildings.ts'
import { boat, bridge, dock } from './shore.ts'
import { barrel, bush, container, crate, fence, lamp, palm, pine, ramp, rockA, rockB, sandbags, wall } from './props.ts'
import { soldier } from './soldier.ts'
import { CLASSES } from './classes.ts'
import { TOYS } from './toys.ts'
import { blower, burst, duck, duckShell, lmg, pistol, rifle, rocket, rocketShell, shotgun, smg, sniper } from './guns.ts'
import { buggy, flag, health } from './gear.ts'

export const MODELS: Record<string, () => Part> = {
  house_a: houseA, house_b: houseB, tower, warehouse, dock, boat, bridge, container, crate, barrel, wall, fence, sandbags,
  palm, pine, bush, rock_a: rockA, rock_b: rockB, lamp, ramp,
  ...Object.fromEntries(Object.entries(FURNITURE_MODELS).map(([n, d]) => [n, d.full])),
  soldier, ...CLASSES, rifle, shotgun, sniper, rocket, rocket_shell: rocketShell, smg, lmg, burst, pistol, duck, blower, duck_shell: duckShell, ...TOYS, buggy, health, flag,
  ...volcano.MODELS, ...canyon.MODELS, ...city.MODELS,
}

/** Pickups, flags and the heal ring are few, so only the rest get distant versions. */
export const LOD = (name: string) => name !== 'health' && name !== 'flag' && name !== 'heal_ring'
/** How full a coarse cell must be to stay solid. Thin or leafy models need less. */
export const COVER: Record<string, number> = {
  turret: 0.16, hook: 0.25, pad: 0.22, vent: 0.3, zip_post: 0.3, zip_handle: 0.2, shield: 0.3,
  soldier_trooper: 0.3, soldier_scout: 0.3, soldier_medic: 0.25, soldier_engineer: 0.3,
  palm: 0.25, pine: 0.35, lamp: 0.25, dock: 0.25, bridge: 0.18, wall: 0.25, boat: 0.3, rifle: 0.2, shotgun: 0.25, sniper: 0.2, rocket: 0.35, smg: 0.25, lmg: 0.25, burst: 0.25, pistol: 0.25, duck: 0.3, blower: 0.3, buggy: 0.2, sandbags: 0.25,
  ...volcano.COVER, ...canyon.COVER, ...city.COVER,
}
/** Triangles for lod1 where a fifth of the full model is not what is wanted. */
export const TARGET: Record<string, number> = Object.fromEntries(Object.keys(CLASSES).map((n) => [n, 1180]))
