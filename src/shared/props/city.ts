// Props made for the city map.
import type { PropDef } from './def.ts'

export const CITY_PROPS = {} satisfies Record<string, PropDef>

export type CityPropId = keyof typeof CITY_PROPS
