// Where bots go in the newer modes. Fighting, health and getting about are the brain's business; a plan only says
// which place matters now. Asked twice a second or so.
import type { World } from '../sim.ts'
import type { ModeId, Player, Vec3 } from '../types.ts'

/** Null leaves it to the brain, which hunts and roams. `seconds` is how long to stick with it. */
export type Plan = (w: World, p: Player) => { at: Vec3; seconds: number } | null
export const PLANS: Partial<Record<ModeId, Plan>> = {}
