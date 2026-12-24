// Night after rain: green-black sky, sodium light, and ground dark enough for the signs to do the talking.
import type { MapLook } from '../../types.ts'
import { heightAt } from './terrain.ts'

export const look: MapLook = {
  skyTop: 0x0b1512, skyLow: 0x2b372f, haze: 0x212e27, hazeFrom: 60, hazeTo: 300,
  sun: { x: -0.45, y: 0.72, z: 0.5 }, sunColour: 0xffd9a8, sunPower: 1.7, ambientSky: 0xc3cdbd, ambientGround: 0x8d8570, ambientPower: 1.6,
  ground: [0x545a54, 0x60645c, 0x484e49], shore: 0x5a564a, road: 0xb98a4e, cliff: [0x4c5049, 0x5f6259],
  waterDeep: 0x0d1f1b, waterShallow: 0x2f5a4c, tufts: 0, night: true, air: 'rain',
}

/** Puddles of lamp light, smeared towards the middle of the street the way wet asphalt does it. */
export function roadAt(x: number, z: number, lamps: { x: number; z: number }[]): number {
  let glow = 0
  for (const l of lamps) {
    const dx = Math.abs(x - l.x), dz = Math.abs(z - l.z)
    if (dx > 9 || dz > 9) continue
    glow = Math.max(glow, 1 - Math.hypot(dx, dz) / 7, 0.8 - Math.min(dx, dz) / 1.6 - Math.max(dx, dz) / 13)
  }
  const y = heightAt(x, z)
  return y < 0.5 ? 0 : Math.max(0, Math.min(1, glow))
}
