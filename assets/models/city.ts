// Models made for the city map: full detail, hand-made distant versions, and how full a coarse cell must be to stay solid.
import { ROOFS } from './city/roofs.ts'
import { STOREYS } from './city/storeys.ts'
import { THINGS } from './city/things.ts'
import type { City } from './city/kit.ts'

export const MODELS: City['MODELS'] = { ...STOREYS.MODELS, ...ROOFS.MODELS, ...THINGS.MODELS }
export const FAR: City['FAR'] = { ...STOREYS.FAR, ...ROOFS.FAR, ...THINGS.FAR }
export const COVER: Record<string, number> = {}
