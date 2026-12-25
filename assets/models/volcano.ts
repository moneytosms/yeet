// Models made for the volcano map, each with its distant versions.
import type { Part } from '../glb.ts'
import type { Made } from '../smooth.ts'
import { BEACH } from './volcano/beach.ts'
import { PLANTS } from './volcano/plants.ts'
import { ROCK } from './volcano/rock.ts'
import { RUINS } from './volcano/ruins.ts'
import { WORKS } from './volcano/works.ts'

const ALL: Record<string, Made> = { ...ROCK, ...WORKS, ...RUINS, ...BEACH, ...PLANTS }
export const MODELS: Record<string, () => Part> = Object.fromEntries(Object.entries(ALL).map(([id, m]) => [id, m.full]))
export const FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = Object.fromEntries(Object.entries(ALL).map(([id, { lod1, lod2 }]) => [id, { lod1, lod2 }]))
export const COVER: Record<string, number> = {}
