// What a bullet ran into: which way it faces, what it is made of and its colour, for marks, sparks, dust and splinters.
import { propBoxes } from '../../shared/props.ts'
import type { MapDef, Vec3, Vehicle } from '../../shared/types.ts'

export type Stuff = 'stone' | 'wood' | 'metal' | 'earth' | 'leaf'
export interface Surface { /** Null where no mark can stay. */ normal: Vec3 | null; stuff: Stuff; colour: number }

const COLOURS: Record<Exclude<Stuff, 'earth'>, number> = { stone: 0xd8ccb4, wood: 0xb98a58, metal: 0x9a9c98, leaf: 0x7a9a4a }
/** By words in a prop's name. The rest is plaster and stone. */
const NAMES: [RegExp, Stuff][] = [
  [/container|barrel|tank|lamp|car(?!t)|bus|taxi|loco|crane|gantry|jib|mast|rail|vending|dumpster|catwalk|escape|fridge|washers|lockers|_ac$|gondola/, 'metal'],
  [/crate|plank|bridge|dock|fence|cart|hut|barn|cottage|mine|table|desk|shelf|boat|ramp|pallet|trestle|outhouse|bar$|counter|stall|bunk|frame/, 'wood'],
  [/palm|pine$|bush|tree|cactus|fern|brush/, 'leaf'],
]
const NEAR = 0.06

/** Null for a shot that ended in the air, in water or in somebody. */
export function surfaceAt(map: MapDef, p: Vec3, vehicles: Vehicle[] = []): Surface | null {
  for (const { min, max } of map.boxes) {
    if (p.x < min.x - NEAR || p.x > max.x + NEAR || p.y < min.y - NEAR || p.y > max.y + NEAR || p.z < min.z - NEAR || p.z > max.z + NEAR) continue
    const faces: [number, Vec3][] = [[p.x - min.x, { x: -1, y: 0, z: 0 }], [max.x - p.x, { x: 1, y: 0, z: 0 }], [p.y - min.y, { x: 0, y: -1, z: 0 }], [max.y - p.y, { x: 0, y: 1, z: 0 }], [p.z - min.z, { x: 0, y: 0, z: -1 }], [max.z - p.z, { x: 0, y: 0, z: 1 }]]
    const [off, normal] = faces.sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]))[0]
    if (Math.abs(off) >= NEAR) return null
    const prop = map.props.find((q) => Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 40 && propBoxes(q).some((b) => b.min.x === min.x && b.min.y === min.y && b.min.z === min.z && b.max.x === max.x))
    const stuff = prop ? NAMES.find(([word]) => word.test(prop.model))?.[1] ?? 'stone' : 'wood'
    return { normal: stuff === 'leaf' ? null : normal, stuff, colour: COLOURS[stuff as 'stone'] }
  }
  if (vehicles.some((v) => v.alive && Math.hypot(v.pos.x - p.x, v.pos.y + 0.5 - p.y, v.pos.z - p.z) < 2.4)) return { normal: null, stuff: 'metal', colour: COLOURS.metal }
  const h = map.heightAt(p.x, p.z)
  if (h < map.waterY || Math.abs(p.y - h) > 0.15) return null
  const x = map.heightAt(p.x - 0.3, p.z) - map.heightAt(p.x + 0.3, p.z), z = map.heightAt(p.x, p.z - 0.3) - map.heightAt(p.x, p.z + 0.3), len = Math.hypot(x, 0.6, z)
  return { normal: { x: x / len, y: 0.6 / len, z: z / len }, stuff: 'earth', colour: (map.roadAt?.(p.x, p.z) ?? 0) > 0.5 ? map.look.road : map.look.ground[0] }
}
