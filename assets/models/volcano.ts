// Models made for the volcano map: full detail, hand-made distant versions, and how full a coarse cell must be to stay solid.
import type { Part } from '../glb.ts'
import { BEACH, BEACH_FAR } from './volcano/beach.ts'
import { PLANTS, PLANTS_FAR } from './volcano/plants.ts'
import { ROCK, ROCK_FAR } from './volcano/rock.ts'
import { RUINS, RUINS_FAR } from './volcano/ruins.ts'
import { WORKS, WORKS_FAR } from './volcano/works.ts'

export const MODELS: Record<string, () => Part> = { ...ROCK, ...WORKS, ...RUINS, ...BEACH, ...PLANTS }
export const FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = { ...ROCK_FAR, ...WORKS_FAR, ...RUINS_FAR, ...BEACH_FAR, ...PLANTS_FAR }
export const COVER: Record<string, number> = { catwalk: 0.12, torch: 0.2, sunbed: 0.2, mast: 0.2, fern: 0.15, dead_tree: 0.15, jungle_tree: 0.25, parasol: 0.25, stilt_hut: 0.3, hut: 0.3, tub: 0.25, warning: 0.25 }
