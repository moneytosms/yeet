import { boxes, props } from './map/layout.ts'
import { BUGGIES, FLAGS, HILLS, PICKUPS, SPAWNS } from './map/spots.ts'
import { heightAt, RADIUS, WATER_Y } from './map/terrain.ts'
import type { MapDef, MapLook, Vec3 } from './types.ts'

import { roadAt } from './map/roads.ts'

export { roadAt }

/** Ground, or the top of whatever stands on it when the ground here is covered or under water. */
function floorAt(x: number, z: number): Vec3 {
  const land = heightAt(x, z)
  const top = land > WATER_Y ? land : Math.max(land, ...boxes.filter(b => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z).map(b => b.max.y))
  return { x, y: top, z }
}
const facing = ([x, z, tx, tz]: [number, number, number, number]) => ({ pos: floorAt(x, z), yaw: Math.atan2(x - tx, z - tz) })

const places: { name: string; pos: Vec3; radius: number }[] = ([
  ['Harbour Town', -63, 8, 24], ['Container Yard', 63, 8, 25], ['Lookout Hill', 0, -10, 18], ['Boat Beach', 2, 74, 24],
  ['Pine Woods', -39, -46, 24], ['Jump Ridge', 40, -49, 20], ['North Pass', 0, -64, 13], ['Crossroads', 0, 36, 15],
] as [string, number, number, number][]).map(([name, x, z, radius]) => ({ name, pos: { x, y: heightAt(x, z), z }, radius }))

const look: MapLook = {
  skyTop: 0x5fa8c8, skyLow: 0xf3d9bd, haze: 0xe9d6c2, hazeFrom: 70, hazeTo: 260,
  sun: { x: 0.62, y: 0.55, z: 0.42 }, sunColour: 0xffe2b8, sunPower: 2.6, ambientSky: 0xbfdcea, ambientGround: 0x8a7a5a, ambientPower: 1.2,
  ground: [0x7cab45, 0x9cbb52, 0x669444], shore: 0xdcc394, road: 0xc29d72, cliff: [0x86603f, 0x8c857a],
  waterDeep: 0x1f6f86, waterShallow: 0x5cc7b8, tufts: 1, night: false, air: 'none',
}

export const ISLAND: MapDef = {
  id: 'island', look, places, ziplines: [], pads: [], vents: [], lava: [],
  radius: RADIUS, waterY: WATER_Y, heightAt, roadAt, props, boxes,
  spawns: SPAWNS.map(({ at, team }) => ({ ...facing(at), team })),
  vehicleSpawns: BUGGIES.map(facing),
  pickups: PICKUPS.map(([kind, x, z]) => ({ kind, pos: floorAt(x, z) })),
  hills: HILLS.map(([x, z, radius]) => ({ pos: floorAt(x, z), radius })),
  flags: [floorAt(...FLAGS[0]), floorAt(...FLAGS[1])],
}
