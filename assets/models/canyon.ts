// Models made for the canyon map, each with its distant versions.
import type { Part } from '../glb.ts'
import type { Made } from '../smooth.ts'
import { BITS } from './canyon/bits.ts'
import { MINE } from './canyon/mine.ts'
import { ROCKS } from './canyon/rocks.ts'
import { TOWN } from './canyon/town.ts'

const ALL: Record<string, Made> = { ...ROCKS, ...MINE, ...TOWN, ...BITS }
export const MODELS: Record<string, () => Part> = Object.fromEntries(Object.entries(ALL).map(([id, m]) => [id, m.full]))
export const FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = Object.fromEntries(Object.entries(ALL).map(([id, { lod1, lod2 }]) => [id, { lod1, lod2 }]))
export const COVER: Record<string, number> = {}
