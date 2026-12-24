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
