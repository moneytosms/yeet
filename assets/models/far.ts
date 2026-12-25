// Hand-made distant versions. At a few dozen triangles a silhouette has to be chosen, not sampled.
import * as canyon from './canyon.ts'
import * as city from './city.ts'
import * as volcano from './volcano.ts'
import { TOYS_FAR } from './toys.ts'
import { ISLAND_MODELS } from './island.ts'
import { FURNITURE_MODELS } from './rooms.ts'
import type { Part } from '../glb.ts'
import { blend, type Block } from '../solids.ts'
import * as p from '../palette.ts'

type Level = 'lod1' | 'lod2'

// ---------- soldier, in the voxel units and pivots of soldier.ts ----------

const V = 1.8 / 32
function soldier(level: Level): Part {
  const near = level === 'lod1', at = (x: number, y: number, z: number): [number, number, number] => [x * V, y * V, z * V]
  const part = (name: string, pos: [number, number, number], origin: [number, number, number], blocks: Block[], children: Part[] = []): Part => ({ name, at: pos, solids: { unit: V, origin, blocks }, children })
  const leg = (s: 1 | -1): Part => {
    const x = s > 0 ? 1 : 0, out = s > 0 ? 5.6 : -0.6
    return part(s > 0 ? 'leg_r' : 'leg_l', at(s * 2.6, 13, 0), [3, 13, 4], near ? [
      [x, 5, 1, 5, 8.9, 6, p.trousers, 'Y'], [x - 0.15, 7, 0.85, 5.3, 1, 6.3, p.strap], [x - 0.15, 11, 0.85, 5.3, 1, 6.3, p.strap], [x + 0.8, 6, -0.4, 3.4, 3, 1.5, p.armour, 'Z'],
      [x, 1, 1, 5, 4, 6, p.leather, 'yY'], [x, 1, 0, 5, 2, 1, p.leather, 'yZ'], [x, 0, 0, 5, 1, 7, p.rubber], [out, 8, 2, 1, 4, 3.5, s > 0 ? p.leather : p.pouch],
    ] : [[x, 4.5, 1, 5, 9.4, 6, blend([p.trousers, p.armour, p.strap], [6, 1, 1]), 'yY'], [x, 0, 0, 5, 4.5, 7, blend([p.leather, p.rubber], [3, 1])]])
  }
  const arm = (s: 1 | -1): Part => {
    const x = s > 0 ? 0 : 1
    return part(s > 0 ? 'arm_r' : 'arm_l', at(s * 7.5, 9, 0), [2.5, 12, 2.5], near ? [
      [0, 5, 0, 5, 7.9, 5, p.team], [x, 3, 1, 4, 2, 3, p.skin, 'yY'], [x, 0, 0.4, 4, 3, 3.6, p.glove], [s > 0 ? 3.6 : -0.6, 9, -0.2, 2, 4.4, 5.4, p.armour], [1, 6, 4.6, 3, 2, 1.2, p.armour, 'z'],
    ] : [[0, 5, 0, 5, 8, 5, p.team, 'y'], [x, 0, 0.5, 4, 5, 4, blend([p.glove, p.skin], [2, 1]), 'Y']], s > 0 ? [{ name: 'hand', at: at(0, -10.5, -0.5) }] : [])
  }
  const head = part('head', at(0, 10, 0), [5, 0, 5], near ? [
    [1, 1, 1, 8, 5, 8, p.skin, 'Yy'], [0.8, 0.9, 0.3, 8.4, 2.1, 8.4, p.team], [2, 4, 0.8, 2, 1.7, 0.5, p.eye, 'Zy'], [6, 4, 0.8, 2, 1.7, 0.5, p.eye, 'Zy'], [4, 3, 0, 2, 1, 1, p.skin, 'Z'],
    [0.9, 2.9, 6, 8.2, 2, 3.2, p.hair, 'Y'], [0, 6, 0, 10, 3, 10, p.helmet], [1, 9, 1, 8, 1, 8, p.helmet, 'y'], [0, 4, 6, 10, 2, 4, p.helmet, 'Y'], [1, 6, -1, 8, 1, 1, p.helmet, 'Z'],
    [1, 7, -1, 8, 2, 1, p.rubber, 'Z'], [2, 7.2, -1.15, 2, 1.6, 0.2, p.lens, 'ZyYxX'], [6, 7.2, -1.15, 2, 1.6, 0.2, p.lens, 'ZyYxX'], [4, 9.6, 0.8, 2, 0.5, 8.4, p.team, 'y'], [-0.4, 2, 3, 10.8, 3, 3, p.iron],
  ] : [[1, 0, 1, 8, 2.9, 8, p.team, 'yY'], [1, 2.9, 1, 8, 2.6, 8, blend([p.skin, p.hair], [2, 1]), 'yY'], [0, 5.5, -0.5, 10, 4.3, 10.5, blend([p.helmet, p.rubber, p.lens], [8, 1, 1])]])
  const body = part('body', at(0, 13, 0), [5, 0, 4], near ? [
    [0, 0, 1, 10, 3, 6, p.trousers, 'Y'], [-0.1, 2, 0.9, 10.2, 1, 6.2, p.strap], [0, 3, 1, 10, 7, 6, p.team, 'y'], [1, 4, 0, 8, 5, 1, p.vest, 'Z'], [-0.1, 5, 0.9, 10.2, 2, 6.2, p.vest, 'yY'],
    [1, 3, -1, 2, 3, 1, p.pouch, 'Z'], [4, 3, -1, 2, 3, 1, p.pouch, 'Z'], [7, 3, -1, 2, 3, 1, p.pouch, 'Z'], [1, 9, 0, 8, 1.6, 8, p.scarf, 'y'], [2, 7, -0.7, 3, 3, 1, p.scarf, 'Z'],
    [1, 2, 7, 8, 7, 4.6, p.pack, 'zY'], [0, 9, 8, 10, 3, 3.2, p.linenRoll], [8, 9, 11, 1, 7, 1, p.iron, 'y'],
  ] : [[0, 0, 1, 10, 10.4, 6, blend([p.team]), 'yY'], [1, 2.5, 0, 8, 5, 1, blend([p.vest, p.pouch]), 'ZyY'], [1, 7.5, 0, 8, 2.4, 1, p.scarf, 'Z'], [1, 2, 7, 8, 9, 4, blend([p.pack, p.linenRoll], [2, 1]), 'z']], [head, arm(-1), arm(1)])
  return { name: 'soldier', children: [body, leg(-1), leg(1)] }
}

export const FAR: Record<string, Partial<Record<Level, () => Part>>> = {
  ...TOYS_FAR, ...volcano.FAR, ...canyon.FAR, ...Object.fromEntries(Object.entries(FURNITURE_MODELS).map(([n, d]) => [n, d.far])), ...city.FAR,
  ...Object.fromEntries(Object.entries(ISLAND_MODELS).map(([n, d]) => [n, d.far])),
  soldier: { lod1: () => soldier('lod1'), lod2: () => soldier('lod2') },
}
