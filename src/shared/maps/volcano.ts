// Mount Grumble: beach villages at the foot, ruins on the terraces, a lava lake in the crater and tunnels right through.
import { ZIP } from '../constants.ts'
import type { MapDef, MapLook, Vec3 } from '../types.ts'
import { layOut } from './volcano/layout.ts'
import { BUGGIES, FLAGS, HILLS, PADS, PICKUPS, SPAWNS, VENTS, ZIPS, type Spot } from './volcano/spots.ts'
import { heightAt, LAVA, POOLS, polar, RADIUS, roadAt, WATER_Y } from './volcano/terrain.ts'

const GRAVITY = 23
/** A cable ends this far above the feet of whoever grabs it, so they hang just clear of the step. */
const GRAB = ZIP.hang + 0.2

// Late sun through thin ash: ember light on black sand and deep green.
const look: MapLook = {
  skyTop: 0x5f7f86, skyLow: 0xf0b088, haze: 0xd9a586, hazeFrom: 70, hazeTo: 340,
  sun: { x: -0.74, y: 0.4, z: 0.54 }, sunColour: 0xffc08a, sunPower: 3, ambientSky: 0xc9b9b0, ambientGround: 0x6a4436, ambientPower: 1.25,
  ground: [0x47663a, 0x5b7540, 0x375438], shore: 0x4a4240, road: 0x75594c, cliff: [0x5c443c, 0x3f3735],
  waterDeep: 0x1c5058, waterShallow: 0x4f9a90, tufts: 0.8, night: false, air: 'ash',
}

const PLACES: [string, number, number, number, number?][] = [
  ['Ashby-under-Lava', 134, 0, 24], ['Lower Grumbleton', -134, 0, 24], ['The Simmering Arms', 0, 131, 22], ['Plan B Beach', 0, -131, 24],
  ['Temple of the Loud God', 0, -92, 18, 17], ['No Refunds Cable Car', 0, 67, 15, 32], ['Institute of Poking It', 0, 0, 14, 27], ['The Big Hot Tub', 24, -14, 20, 8],
  ['Heartburn Passage', 96, -1.6, 14, 5], ['The Digestive Tract', -96, 1.6, 14, 5], ['Bald Spot Rim', ...polar(17, 47), 14, 46], ['The Long Regret', ...polar(55, 90), 12],
  ['Duck of Destiny', 65, -7, 8, 6], ['Staff Sauna', -68, 6.6, 8, 6],
]

export function build(): MapDef {
  const { props, boxes } = layOut()
  /** Ground, or the floor nearest to `up`. */
  const floorAt = ({ x, z, up }: Spot): Vec3 => {
    const land = heightAt(x, z), tops = boxes.filter(b => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z).map(b => b.max.y)
    // Launch steps count as ground, and docks stand in for the sea.
    const y = up !== undefined ? [land, ...tops].reduce((a, b) => Math.abs(b - up) < Math.abs(a - up) ? b : a) : Math.max(land, ...tops.filter(t => t < land + 1.2 || land < WATER_Y))
    return { x, y, z }
  }
  const raise = (v: Vec3, by: number): Vec3 => ({ ...v, y: v.y + by })
  const facing = (x: number, z: number, tx: number, tz: number) => ({ pos: floorAt({ x, z }), yaw: Math.atan2(x - tx, z - tz) })
  return {
    id: 'volcano', look, radius: RADIUS, waterY: WATER_Y, heightAt, roadAt, props, boxes,
    places: PLACES.map(([name, x, z, radius, up]) => ({ name, pos: floorAt({ x, z, up }), radius })),
    ziplines: ZIPS.map(({ a, b }) => ({ a: raise(floorAt(a), GRAB), b: raise(floorAt(b), GRAB) })),
    pads: PADS.map(({ from, to, over, radius }) => {
      const a = floorAt(from), b = floorAt(to), top = Math.max(a.y, b.y) + over
      const up = Math.sqrt(2 * GRAVITY * (top - a.y)), time = up / GRAVITY + Math.sqrt(2 * (top - b.y) / GRAVITY)
      return { pos: a, radius, vel: { x: (b.x - a.x) / time, y: up, z: (b.z - a.z) / time } }
    }),
    vents: VENTS.map(([at, radius, top]) => ({ pos: floorAt(at), radius, top })),
    lava: [
      { pos: { x: LAVA.x, y: LAVA.y, z: LAVA.z }, radius: LAVA.radius },
      ...POOLS.flatMap(({ u, r, y, radius }) => [u, u + 180].map(deg => { const [x, z] = polar(deg, r); return { pos: { x, y, z }, radius } })),
    ],
    spawns: SPAWNS.map(([x, z, tx, tz, team]) => ({ ...facing(x, z, tx, tz), team })),
    vehicleSpawns: BUGGIES.map(b => facing(...b)),
    pickups: PICKUPS.map(([kind, at]) => ({ kind, pos: floorAt(at) })),
    hills: HILLS.map(([at, radius]) => ({ pos: floorAt(at), radius })),
    flags: [floorAt(FLAGS[0]), floorAt(FLAGS[1])],
  }
}
