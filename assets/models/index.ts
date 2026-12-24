import type { Part } from '../glb.ts'
import { houseA, houseB, tower, warehouse } from './buildings.ts'
import { boat, bridge, dock } from './shore.ts'
import { barrel, bush, container, crate, fence, lamp, palm, pine, ramp, rockA, rockB, sandbags, wall } from './props.ts'
import { soldier } from './soldier.ts'
import { rifle, rocket, rocketShell, shotgun, sniper } from './guns.ts'
import { buggy, flag, health } from './gear.ts'

export const MODELS: Record<string, () => Part> = {
  house_a: houseA, house_b: houseB, tower, warehouse, dock, boat, bridge, container, crate, barrel, wall, fence, sandbags,
  palm, pine, bush, rock_a: rockA, rock_b: rockB, lamp, ramp,
  soldier, rifle, shotgun, sniper, rocket, rocket_shell: rocketShell, buggy, health, flag,
}

/** Pickups and flags are few, so only the rest get distant versions. */
export const LOD = (name: string) => name !== 'health' && name !== 'flag'
/** How full a coarse cell must be to stay solid. Thin or leafy models need less. */
export const COVER: Record<string, number> = {
  palm: 0.22, pine: 0.35, bush: 0.4, fence: 0.3, lamp: 0.25, dock: 0.3, bridge: 0.3, rifle: 0.3, shotgun: 0.3, sniper: 0.25, rocket: 0.35, soldier: 0.4, buggy: 0.3,
}
