// Hand-made distant versions. At a few dozen triangles a silhouette has to be chosen, not sampled.
import * as canyon from './canyon.ts'
import * as city from './city.ts'
import * as volcano from './volcano.ts'
import { TOYS_FAR } from './toys.ts'
import { ISLAND_MODELS } from './island.ts'
import { FURNITURE_MODELS } from './rooms.ts'
import type { Part } from '../glb.ts'

type Level = 'lod1' | 'lod2'

export const FAR: Record<string, Partial<Record<Level, () => Part>>> = {
  ...TOYS_FAR, ...volcano.FAR, ...canyon.FAR, ...Object.fromEntries(Object.entries(FURNITURE_MODELS).map(([n, d]) => [n, d.far])), ...city.FAR,
  ...Object.fromEntries(Object.entries(ISLAND_MODELS).map(([n, d]) => [n, d.far])),
}
