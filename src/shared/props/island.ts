// Props of the first island, also used by the other maps.
import type { PropDef } from './def.ts'
import { ROOM_PROPS } from './plan.ts'

export const ISLAND_PROPS = {
  ...ROOM_PROPS,
  // Walk-in ground floor with a door gap in front, and a flat walkable roof.
  house_a: { size: [9, 5, 8], stand: true, solid: [[0, 0, -3.8, 9, 4, 0.4], [-4.3, 0, 0, 0.4, 4, 8], [4.3, 0, 0, 0.4, 4, 8], [-2.9, 0, 3.8, 3.2, 4, 0.4], [2.9, 0, 3.8, 3.2, 4, 0.4], [0, 2.8, 3.8, 2.6, 1.2, 0.4], [0, 4, 0, 9, 0.5, 8]] },
  house_b: { size: [7, 7.5, 7], stand: true, solid: [[0, 0, 0, 7, 6.5, 7]] },
  tower: { size: [5, 12, 5], stand: true, solid: [[0, 0, 0, 5, 10, 5]] },
  // Open at both ends, so buggies can drive through.
  warehouse: { size: [12, 6.5, 16], stand: true, solid: [[-5.75, 0, 0, 0.5, 6, 16], [5.75, 0, 0, 0.5, 6, 16], [0, 5.5, 0, 12, 0.6, 16]] },
  dock: { size: [4, 1, 14], stand: true, solid: [[0, 0, 0, 4, 0.5, 14]] },
  boat: { size: [4, 5, 10], stand: true, solid: [[0, 0, 0, 3.6, 1.4, 9]] },
  container: { size: [2.6, 2.6, 6], stand: true, solid: [[0, 0, 0, 2.6, 2.6, 6]] },
  crate: { size: [1.4, 1.4, 1.4], stand: true, solid: [[0, 0, 0, 1.4, 1.4, 1.4]] },
  barrel: { size: [0.9, 1.2, 0.9], stand: true, solid: [[0, 0, 0, 0.8, 1.2, 0.8]] },
  wall: { size: [6, 2.4, 0.6], stand: true, solid: [[0, 0, 0, 6, 2.4, 0.6]] },
  fence: { size: [4, 1.1, 0.2], stand: true, solid: [[0, 0, 0, 4, 1.1, 0.2]] },
  sandbags: { size: [3, 1.1, 1], stand: true, solid: [[0, 0, 0, 3, 1.1, 0.9]] },
  palm: { size: [5, 7, 5], stand: false, solid: [[0, 0, 0, 0.6, 5.5, 0.6]] },
  pine: { size: [4, 7.5, 4], stand: false, solid: [[0, 0, 0, 0.7, 5, 0.7]] },
  bush: { size: [1.8, 1.2, 1.8], stand: false, solid: [] },
  rock_a: { size: [3.4, 2.4, 3], stand: true, solid: [[0, 0, 0, 3, 2, 2.6]] },
  rock_b: { size: [1.8, 1.2, 1.6], stand: true, solid: [[0, 0, 0, 1.6, 1, 1.4]] },
  lamp: { size: [0.8, 5, 0.8], stand: false, solid: [[0, 0, 0, 0.3, 4.6, 0.3]] },
  bridge: { size: [5, 1.6, 14], stand: true, solid: [[0, 0, 0, 5, 0.6, 14]] },
  // Five steps rising towards -Z, low enough to walk or drive up.
  ramp: { size: [4, 2.5, 6], stand: true, solid: [[0, 0, 2.4, 4, 0.5, 1.2], [0, 0, 1.2, 4, 1, 1.2], [0, 0, 0, 4, 1.5, 1.2], [0, 0, -1.2, 4, 2, 1.2], [0, 0, -2.4, 4, 2.5, 1.2]] },
} satisfies Record<string, PropDef>

export type IslandPropId = keyof typeof ISLAND_PROPS
