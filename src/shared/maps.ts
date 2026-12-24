// Every map by id. A map is built the first time it is asked for, and kept.
import { ISLAND } from './map.ts'
import { build as canyon } from './maps/canyon.ts'
import { build as city } from './maps/city.ts'
import { build as volcano } from './maps/volcano.ts'
import type { MapDef, MapId } from './types.ts'

const BUILD: Record<MapId, () => MapDef> = { island: () => ISLAND, volcano, canyon, city }
export const MAPS: Record<MapId, { name: string; line: string }> = {
  island: { name: 'Harbour Isle', line: 'Docks, pines and one good hill' },
  volcano: { name: 'Mount Grumble', line: 'Climb the crater, mind the lava' },
  canyon: { name: 'Twin Gulch', line: 'Two cliff towns and a long way down' },
  city: { name: 'Neon Heights', line: 'Rooftops first, streets later' },
}
export const MAP_IDS = Object.keys(MAPS) as MapId[]
/** Maps fit to play. The others are still the first island under another name. */
export const READY: MapId[] = ['island', 'volcano', 'canyon']
/** 'shuffle' plays the ready ones in turn. */
export type MapPick = MapId | 'shuffle'

const built = new Map<MapId, MapDef>()
export function getMap(id: MapId): MapDef {
  let m = built.get(id)
  if (!m) built.set(id, m = BUILD[id]())
  return m
}
/** The map that follows this one. */
export const mapAfter = (id: MapId, pick: MapPick): MapId => pick === 'shuffle' ? READY[(READY.indexOf(id) + 1) % READY.length] : pick
