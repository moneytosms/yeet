// Neon Heights: a small harbour city at night, just after the rain. Rooftops first, streets later.
import type { MapDef, Vec3 } from '../types.ts'
import { LAMPS, boxes, props } from './city/layout.ts'
import { look, roadAt } from './city/look.ts'
import { PADS, VENTS, ZIPLINES } from './city/moves.ts'
import { BUGGIES, FLAGS, HILLS, PICKUPS, PLACES, SPAWNS, type Spot } from './city/spots.ts'
import { heightAt, RADIUS, WATER_Y } from './city/terrain.ts'

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
const facing = ([x, y, z, tx, tz]: Spot) => ({ pos: at(x, y, z), yaw: Math.atan2(x - tx, z - tz) })

export const build = (): MapDef => ({
  id: 'city', look, ziplines: ZIPLINES, pads: PADS, vents: VENTS, lava: [],
  places: PLACES.map(([name, x, y, z, radius]) => ({ name, pos: at(x, y, z), radius })),
  radius: RADIUS, waterY: WATER_Y, heightAt, roadAt: (x, z) => roadAt(x, z, LAMPS), props, boxes,
  spawns: SPAWNS.map(({ at, team }) => ({ ...facing(at), team })),
  vehicleSpawns: BUGGIES.map(facing),
  pickups: PICKUPS.map(([kind, x, y, z]) => ({ kind, pos: at(x, y, z) })),
  hills: HILLS.map(([x, y, z, radius]) => ({ pos: at(x, y, z), radius })),
  flags: [at(...FLAGS[0]), at(...FLAGS[1])],
})
