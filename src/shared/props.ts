// Size and solid parts of every prop. Models must match these, because collision uses them.
import type { Box, Prop, PropId } from './types.ts'
import type { PropDef } from './props/def.ts'
import { ISLAND_PROPS } from './props/island.ts'
import { VOLCANO_PROPS } from './props/volcano.ts'
import { CANYON_PROPS } from './props/canyon.ts'
import { CITY_PROPS } from './props/city.ts'

export type { PropDef }
export const PROPS: Record<PropId, PropDef> = { ...ISLAND_PROPS, ...VOLCANO_PROPS, ...CANYON_PROPS, ...CITY_PROPS }

export const propBoxes = (p: Prop): Box[] => partBoxes(p, PROPS[p.model].solid)
/** Parts of a prop where it stands on the map. */
export function partBoxes(p: Prop, parts: PropDef['solid']): Box[] {
  return parts.map(([cx, by, cz, w, h, d]) => {
    const [x, z] = p.rot === 0 ? [cx, cz] : p.rot === 1 ? [cz, -cx] : p.rot === 2 ? [-cx, -cz] : [-cz, cx]
    const [hw, hd] = p.rot % 2 ? [d / 2, w / 2] : [w / 2, d / 2]
    return {
      min: { x: p.pos.x + x - hw, y: p.pos.y + by, z: p.pos.z + z - hd },
      max: { x: p.pos.x + x + hw, y: p.pos.y + by + h, z: p.pos.z + z + hd },
    }
  })
}
