import { boxes, props } from './map/layout.ts'
import { BUGGIES, FLAGS, HILLS, PICKUPS, SPAWNS } from './map/spots.ts'
import { heightAt, RADIUS, WATER_Y } from './map/terrain.ts'
import type { MapDef, Vec3 } from './types.ts'

import { roadAt } from './map/roads.ts'

export { roadAt }

/** Ground, or the top of whatever stands on it when the ground here is covered or under water. */
function floorAt(x: number, z: number): Vec3 {
  const land = heightAt(x, z)
  const top = land > WATER_Y ? land : Math.max(land, ...boxes.filter(b => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z).map(b => b.max.y))
  return { x, y: top, z }
}
const facing = ([x, z, tx, tz]: [number, number, number, number]) => ({ pos: floorAt(x, z), yaw: Math.atan2(x - tx, z - tz) })

export const PLACES: { name: string; pos: Vec3; radius: number }[] = ([
  ['Harbour Town', -63, 8, 24], ['Container Yard', 63, 8, 25], ['Lookout Hill', 0, -10, 18], ['Boat Beach', 2, 74, 24],
  ['Pine Woods', -39, -46, 24], ['Jump Ridge', 40, -49, 20], ['North Pass', 0, -64, 13], ['Crossroads', 0, 36, 15],
] as [string, number, number, number][]).map(([name, x, z, radius]) => ({ name, pos: { x, y: heightAt(x, z), z }, radius }))

export const ISLAND: MapDef = {
  radius: RADIUS, waterY: WATER_Y, heightAt, roadAt, props, boxes,
  spawns: SPAWNS.map(({ at, team }) => ({ ...facing(at), team })),
  vehicleSpawns: BUGGIES.map(facing),
  pickups: PICKUPS.map(([kind, x, z]) => ({ kind, pos: floorAt(x, z) })),
  hills: HILLS.map(([x, z, radius]) => ({ pos: floorAt(x, z), radius })),
  flags: [floorAt(...FLAGS[0]), floorAt(...FLAGS[1])],
}
