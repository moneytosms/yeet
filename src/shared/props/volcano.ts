// Props made for the volcano map.
import type { PropDef } from './def.ts'

export const VOLCANO_PROPS = {} satisfies Record<string, PropDef>

export type VolcanoPropId = keyof typeof VOLCANO_PROPS
