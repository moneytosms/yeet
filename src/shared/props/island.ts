// Props of the first island, also used by the other maps.
import type { Part, PropDef } from './def.ts'
import { ISLAND_PLANS } from './island-plans.ts'
import { pieces, planDef, round, ROOM_PROPS } from './plan.ts'

const WAREHOUSE_GAPS = [{ at: -5, w: 2.4, sill: 1.2, top: 2.9 }, { at: 0, w: 2.4 }, { at: 5, w: 2.4, sill: 1.2, top: 2.9 }]

export const ISLAND_PROPS = {
  ...ROOM_PROPS,
  ...Object.fromEntries(Object.entries(ISLAND_PLANS).map(([id, plan]) => [id, planDef(plan)])) as Record<keyof typeof ISLAND_PLANS, PropDef>,
  // Boarded up, on every map.
  house_b: { size: [7, 7.5, 7], stand: true, solid: [[0, 0, 0, 7, 6.5, 7], [2, 6.5, -2, 0.9, 1, 0.9]] },
  // Open at both ends, so buggies can drive through.
  warehouse: { size: [12, 6.5, 16], stand: true, solid: [...([-1, 1] as const).flatMap(s => pieces({ x: 5.75 * s, from: -8, to: 8, h: 5.5, t: 0.5, out: s, gaps: WAREHOUSE_GAPS })), [0, 5.5, 0, 12, 0.6, 16], [0, 4.4, 7.8, 11, 1.1, 0.4], [0, 4.4, -7.8, 11, 1.1, 0.4]] },
  dock: { size: [4, 0.6, 14], stand: true, solid: [[0, 0, 0, 4, 0.5, 14], ...[-6.8, 0, 6.8].flatMap(z => [-1.8, 1.8].map(x => [x, -1.6, z, 0.4, 2.1, 0.4] as Part))] },
  boat: { size: [4, 5, 10], stand: true, solid: [[0, 0, -0.2, 3.6, 1.4, 4.9], [0, 0, -3.4, 3.1, 1.4, 2], [0, 0, 2.7, 2.7, 0.5, 1.1], [0, 0.5, 2.7, 3.1, 0.9, 1.1], [0, 0, 3.6, 1.7, 0.7, 1], [0, 0.7, 3.6, 2.3, 0.7, 1], [0, 0.3, 4.3, 1.1, 1.1, 0.7], [0, 1.4, -2.4, 2.2, 1.7, 2.4], [0, 3.1, -2.4, 0.2, 1.8, 0.2]] },
  container: { size: [2.6, 2.6, 6], stand: true, solid: [[0, 0, 0, 2.6, 2.6, 6]] },
  crate: { size: [1.4, 1.4, 1.4], stand: true, solid: [[0, 0, 0, 1.4, 1.4, 1.4]] },
  barrel: { size: [0.9, 1.2, 0.9], stand: true, solid: [[0, 0, 0, 0.8, 1.2, 0.8]] },
  wall: { size: [6, 2.4, 0.6], stand: true, solid: [[0, 0, 0, 6, 2.4, 0.6]] },
  fence: { size: [4, 1.1, 0.2], stand: true, solid: [[0, 0, 0, 4, 1.1, 0.2]] },
  sandbags: { size: [3, 1.1, 1], stand: true, solid: [[0, 0, 0, 3, 1.1, 0.9]] },
  palm: { size: [5, 7, 5], stand: false, solid: [[0.12, 0, 0, 0.55, 5.5, 0.5]], soft: [[0, 4, 0, 5, 3, 5]] },
  pine: { size: [4, 7.5, 4], stand: false, solid: [[0, 0, 0, 0.5, 3.5, 0.5]], soft: [[0, 1, 0, 4, 6.5, 4]] },
  bush: { size: [1.8, 1.2, 1.8], stand: false, solid: [], soft: [[0, 0, 0, 1.8, 1.2, 1.8]] },
  rock_a: { size: [3.4, 2.4, 3], stand: true, solid: [[0, 0, 0, 3.1, 1.7, 2.2], [0, 0, 0, 2.3, 1.7, 2.8], [0, 0, 0, 2.7, 2.2, 1.9], [0, 0, 0, 1.9, 2.2, 2.3]] },
  rock_b: { size: [1.8, 1.2, 1.6], stand: true, solid: [[0, 0, 0, 1.6, 1, 1.4]] },
  lamp: { size: [1.2, 5, 0.8], stand: false, solid: [[-0.3, 0, 0, 0.3, 4.6, 0.3], [0.1, 4.1, 0, 0.9, 0.65, 0.5]] },
  bridge: { size: [5, 1.4, 14], stand: true, solid: [[0, 0, 0, 5, 0.6, 14], [-2.4, 0.6, 0, 0.2, 0.75, 14], [2.4, 0.6, 0, 0.2, 0.75, 14]] },
  // The square's pride: nobody has ever caught it.
  fountain: { size: [7, 7.5, 7], stand: true, solid: [...round(0, 0, 0, 3.5, 0.75), ...round(0, 0.7, 0, 1.1, 2), ...round(0, 2.6, 0, 1.2, 2.3), [0, 4.8, 0, 1.5, 1, 1.4], [0, 5.8, 0, 0.8, 0.7, 0.8], [0, 6.5, 0.1, 2.1, 0.6, 0.4]] },
  // Sails turn in nobody's favour. The gallery is a good perch.
  windmill: { size: [9, 13, 9], stand: true, solid: [...round(0, 0, 0, 2.7, 1.8), ...round(0, 1.8, 0, 2.5, 2.2), ...round(0, 4, 0, 3.4, 0.4), ...round(0, 4.4, 0, 2.15, 4), ...round(0, 8.4, 0, 2.25, 1), ...round(0, 9.4, 0, 1.95, 0.5), ...round(0, 9.9, 0, 1.3, 0.6), [0, 8.5, 2.3, 0.6, 0.6, 1.4]], soft: [[0, 4.4, 2.8, 9, 9, 0.8]] },
  // Five steps rising towards -Z, low enough to walk or drive up.
  ramp: { size: [4, 2.5, 6], stand: true, solid: [[0, 0, 2.4, 4, 0.5, 1.2], [0, 0, 1.2, 4, 1, 1.2], [0, 0, 0, 4, 1.5, 1.2], [0, 0, -1.2, 4, 2, 1.2], [0, 0, -2.4, 4, 2.5, 1.2]] },
} satisfies Record<string, PropDef>

export type IslandPropId = keyof typeof ISLAND_PROPS
