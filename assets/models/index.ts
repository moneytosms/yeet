import * as canyon from './canyon.ts'
import * as city from './city.ts'
import * as volcano from './volcano.ts'
import type { Part } from '../glb.ts'
import { FURNITURE_MODELS } from './rooms.ts'
import { ISLAND_MODELS } from './island.ts'
import { soldier } from './soldier.ts'
import { TOYS } from './toys.ts'
import { flag } from './gear.ts'

export const MODELS: Record<string, () => Part> = {
  ...Object.fromEntries(Object.entries(ISLAND_MODELS).map(([n, d]) => [n, d.full])),
  ...Object.fromEntries(Object.entries(FURNITURE_MODELS).map(([n, d]) => [n, d.full])),
  soldier, ...TOYS, flag,
  ...volcano.MODELS, ...canyon.MODELS, ...city.MODELS,
}

/** Flags and the heal ring are few, so only the rest get distant versions. */
export const LOD = (name: string) => name !== 'flag' && name !== 'heal_ring'
/** How full a coarse cell must be to stay solid. Thin or leafy models need less. */
export const COVER: Record<string, number> = {
  turret: 0.16, hook: 0.25, pad: 0.22, vent: 0.3, zip_post: 0.3, zip_handle: 0.2, shield: 0.3,
  ...volcano.COVER, ...canyon.COVER, ...city.COVER,
}
