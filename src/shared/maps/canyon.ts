// Twin Gulch: two cliff towns that cannot stand each other, and a long way down between them.
import type { Box, MapDef, MapLook, Prop, Vec3 } from '../types.ts'
import { layOut } from './canyon/layout.ts'
import { BUGGIES, FLAG, FREE_SPAWNS, HILLS, PADS, PICKUPS, PRIZES, TEAM_SPAWNS, VENTS, ZIPLINES } from './canyon/spots.ts'
import { bakeLand, RADIUS, roadAt, WATER_Y } from './canyon/terrain.ts'
import { PLAYER } from '../constants.ts'

const LOOK: MapLook = {
  skyTop: 0x6fb0b8, skyLow: 0xeee1c9, haze: 0xe6d6bd, hazeFrom: 80, hazeTo: 330,
  sun: { x: -0.42, y: 0.78, z: 0.46 }, sunColour: 0xfff5e4, sunPower: 3, ambientSky: 0xcfe0dc, ambientGround: 0xb99a7c, ambientPower: 1.35,
  ground: [0xd9c4a2, 0xe6d6b9, 0xc7ab88], shore: 0xe8dcc2, road: 0xb8957a, cliff: [0xb27c62, 0xe0c8aa],
  waterDeep: 0x3b8580, waterShallow: 0x9cc9ae, tufts: 0.2, night: false, air: 'dust',
}

const PLACES: [string, number, number, number, number][] = [
  ['Upper Crust', -52, 9, 21, 34], ['Rust Bottom', 52, -9, 21, 34],
  ['The Awkward Silence', 0, 1.6, 12, 14],
  ['Mine, All Mine', -47, 0, 11, 13], ['No, Mine', 47, 0, 11, 13],
  ['The Long Way Over', 0, -62, 30, 12], ['Shortcut (Longer)', 0, 62, 30, 12],
  ['Leap of Regret', -40, -90, 11, 22], ['Second Opinion', 40, 90, 11, 22],
  ['Desert Yacht Club', -109, 48, 9, 14], ['Lost Property', 109, -48, 9, 14],
  ['The Mayor\'s Office', -73, 32, 5, 7], ['The Throne Room', 73, -32, 5, 7],
]

type Land = (x: number, z: number) => number
/** The highest floor at or below `y`. */
function floorAt(heightAt: Land, boxes: Box[], x: number, z: number, y: number): Vec3 {
  let top = heightAt(x, z)
  for (const b of boxes) if (b.max.y <= y && b.max.y > top && x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z) top = b.max.y
  return { x, y: top, z }
}
/** The throw that rises `rise` metres and comes down at `to`. */
function throwTo(from: Vec3, to: Vec3, rise: number): Vec3 {
  const up = Math.sqrt(2 * PLAYER.gravity * rise), time = up / PLAYER.gravity + Math.sqrt(2 * Math.max(0.1, from.y + rise - to.y) / PLAYER.gravity)
  return { x: (to.x - from.x) / time, y: up, z: (to.z - from.z) / time }
}

export function build(): MapDef {
  const heightAt = bakeLand(), sides = [1, -1]
  // Decoration stays away from anywhere something has to stand.
  const keep = sides.flatMap(s => ([
    ...[...TEAM_SPAWNS, ...FREE_SPAWNS].map(p => [p[0], p[1], p[2], 1.4]), ...BUGGIES.map(p => [p[0], p[1], p[2], 3.4]), ...PICKUPS.map(p => [p[1], p[2], p[3], 1.4]),
    ...HILLS.map(p => [p[0], p[1], p[2], 2.5]), [...FLAG, 3], ...ZIPLINES.flatMap(z => z.map(p => [...p, 2])),
    ...PADS.flatMap(p => [[...p.at, 2.4], [...p.to, 3]]),
  ] as [number, number, number, number][]).map(([x, z, y, r]): [number, number, number, number] => [x * s, z * s, y, r]))
  const { props, boxes }: { props: Prop[]; boxes: Box[] } = layOut(heightAt, keep)

  const at = (x: number, z: number, y: number, s = 1) => floorAt(heightAt, boxes, x * s, z * s, y)
  const facing = ([x, z, y, tx, tz]: readonly [number, number, number, number, number], s: number) => ({ pos: at(x, z, y, s), yaw: Math.atan2((x - tx) * s, (z - tz) * s) })
  const cable = ([x, z, y]: [number, number, number], s: number) => { const p = at(x, z, y, s); return { ...p, y: p.y + 2.35 } }
  return {
    id: 'canyon', look: LOOK, radius: RADIUS, waterY: WATER_Y, heightAt, roadAt, props, boxes, lava: [],
    places: PLACES.map(([name, x, z, y, radius]) => ({ name, pos: at(x, z, y), radius })),
    ziplines: sides.flatMap(s => ZIPLINES.map(([a, b]) => ({ a: cable(a, s), b: cable(b, s) }))),
    pads: sides.flatMap(s => PADS.map(p => { const pos = at(...p.at, s); return { pos, radius: 1.3, vel: throwTo(pos, at(...p.to, s), p.rise) } })),
    vents: sides.flatMap(s => VENTS.map(([x, z, y, top]) => ({ pos: at(x, z, y, s), radius: 1.5, top }))),
    spawns: [
      ...sides.flatMap(s => TEAM_SPAWNS.map(p => ({ ...facing(p, s), team: (s > 0 ? 1 : 2) as 1 | 2 }))),
      ...sides.flatMap(s => FREE_SPAWNS.map(p => ({ ...facing(p, s), team: 0 as const }))),
    ],
    vehicleSpawns: sides.flatMap(s => BUGGIES.map(p => facing(p, s))),
    pickups: [...sides.flatMap(s => PICKUPS.map(([kind, x, z, y]) => ({ kind, pos: at(x, z, y, s) }))), ...PRIZES.map(([kind, x, z, y]) => ({ kind, pos: at(x, z, y) }))],
    hills: HILLS.map(([x, z, y, radius]) => ({ pos: at(x, z, y), radius })),
    flags: [at(...FLAG), at(...FLAG, -1)],
  }
}
