import type { MapDef } from './types.ts'
/** Placeholder land. The map ticket replaces this. */
export const ISLAND: MapDef = {
  radius: 90, waterY: -1, heightAt: () => 0, props: [], boxes: [],
  spawns: [{ pos: { x: 0, y: 0, z: 10 }, yaw: 0, team: 0 }], vehicleSpawns: [], pickups: [], hills: [],
  flags: [{ x: -40, y: 0, z: 0 }, { x: 40, y: 0, z: 0 }],
}
