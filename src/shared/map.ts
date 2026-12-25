import { boxes, props } from './map/layout.ts'
import { BUGGIES, FLAGS, HILLS, PICKUPS, SPAWNS } from './map/spots.ts'
import { heightAt, RADIUS, WATER_Y } from './map/terrain.ts'
import { PLAYER } from './constants.ts'
import type { MapDef, MapLook, Vec3 } from './types.ts'

import { roadAt } from './map/roads.ts'

export { roadAt }

/** Ground, or the top of whatever stands on it when the ground here is covered or under water. */
function floorAt(x: number, z: number): Vec3 {
  const land = heightAt(x, z)
  // Indoors there is a floor a little above the grass.
  const top = Math.max(land, ...boxes.filter(b => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && (land <= WATER_Y || b.max.y < land + 0.5)).map(b => b.max.y))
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

/** Cables from the lookout deck to the roofs of the town, the yard and the farm. */
const deck = heightAt(0, -14) + 10, HANG = 2.15
const top = (x: number, z: number) => Math.max(...boxes.filter(b => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z).map(b => b.max.y))
const ZIPLINES: MapDef['ziplines'] = ([[-2.8, -14, -63, -8.5], [2.6, -11.9, 60, -5], [-0.8, -11.2, 8.5, 45.5]] as const)
  .map(([x, z, i, j]) => ({ a: { x, y: deck + HANG, z }, b: { x: i, y: top(i, j) + HANG, z: j } }))
/** Springs that throw you up Lookout Hill, one from each side. */
const PADS: MapDef['pads'] = ([[-38, 4, -13, -9], [38, 4, 13, -9], [-4, -52, -5, -21], [-4, 50, -4, 3]] as const).map(([x, z, i, j]) => {
  const from = { x, y: heightAt(x, z), z }, to = heightAt(i, j), apex = Math.max(from.y, to) + 7, g = PLAYER.gravity, up = Math.sqrt(2 * g * (apex - from.y)), time = up / g + Math.sqrt(2 * (apex - to) / g)
  return { pos: from, radius: 1.3, vel: { x: (i - x) / time, y: up, z: (j - z) / time } }
})

export const ISLAND: MapDef = {
  id: 'island', look, places, ziplines: ZIPLINES, pads: PADS, vents: [], lava: [],
  radius: RADIUS, waterY: WATER_Y, heightAt, roadAt, props, boxes,
  spawns: SPAWNS.map(({ at, team }) => ({ ...facing(at), team })),
  vehicleSpawns: BUGGIES.map(facing),
  pickups: PICKUPS.map(([kind, x, z]) => ({ kind, pos: floorAt(x, z) })),
  hills: HILLS.map(([x, z, radius]) => ({ pos: floorAt(x, z), radius })),
  flags: [floorAt(...FLAGS[0]), floorAt(...FLAGS[1])],
}
