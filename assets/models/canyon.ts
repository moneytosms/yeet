// Models made for the canyon map: full detail, hand-made distant versions, and how full a coarse cell must be to stay solid.
import type { Part } from '../glb.ts'
import { cactus, goatFar, goatMayor, sagebrush, sign, sageFar, signFar1, signFar2, throneFar, SIGNS, throne } from './canyon/bits.ts'
import { cart, cartSpill, frame, frameFar, loco, locoFar1, locoFar2, rail, railFar, ropeFar1, ropeFar2, ropeHalf, trestle, trestleFar1, trestleFar2 } from './canyon/mine.ts'
import { archFar1, archFar2, archHalf, boulder, cap, capFar, capHole, capShort, hoodoo } from './canyon/rocks.ts'
import * as town from './canyon/town.ts'

const pair = ([lod1, lod2]: readonly [() => Part, () => Part]) => ({ lod1, lod2 })
export const MODELS: Record<string, () => Part> = {
  mine_cap: cap, mine_cap_short: capShort, mine_cap_hole: capHole, mine_frame: frame, rail, cart, cart_spill: cartSpill, loco, rail_bridge: trestle, rope_half: ropeHalf, arch_half: archHalf,
  crane: town.crane, hotel_posh: town.hotelPosh, hotel_rust: town.hotelRust, shop_posh: town.shopPosh, shop_rust: town.shopRust, tank_posh: town.tankPosh, tank_rust: town.tankRust,
  outhouse: town.outhouse, well: town.well, goat_mayor: goatMayor, throne, cactus, sagebrush, boulder, hoodoo,
  ...Object.fromEntries(Object.keys(SIGNS).map((id) => [id, sign(id)])),
}
export const FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = {
  ...Object.fromEntries((['mine_cap', 'mine_cap_short', 'mine_cap_hole'] as const).map((id) => [id, { lod1: () => capFar(id), lod2: () => capFar(id) }])),
  mine_frame: { lod1: frameFar, lod2: frameFar }, rail: { lod1: railFar, lod2: railFar }, goat_mayor: { lod2: goatFar }, throne: { lod2: throneFar }, sagebrush: { lod2: sageFar },
  loco: pair([locoFar1, locoFar2]), rail_bridge: pair([trestleFar1, trestleFar2]), rope_half: pair([ropeFar1, ropeFar2]), arch_half: pair([archFar1, archFar2]), crane: pair(town.craneFars),
  hotel_posh: pair(town.hotelPoshFar), hotel_rust: pair(town.hotelRustFar), shop_posh: pair(town.shopPoshFar), shop_rust: pair(town.shopRustFar), tank_posh: pair(town.tankPoshFar), tank_rust: pair(town.tankRustFar),
  ...Object.fromEntries(Object.keys(SIGNS).map((id) => [id, { lod1: signFar1(id), lod2: signFar2(id) }])),
}
export const COVER: Record<string, number> = { mine_frame: 0.2, rail: 0.2, cart: 0.3, cart_spill: 0.3, cactus: 0.2, sagebrush: 0.25, outhouse: 0.2, well: 0.2, goat_mayor: 0.15, throne: 0.15, boulder: 0.4, hoodoo: 0.4 }
