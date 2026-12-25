// Hand-made distant versions. At a few dozen triangles a silhouette has to be chosen, not sampled.
import * as canyon from './canyon.ts'
import * as city from './city.ts'
import * as volcano from './volcano.ts'
import { CLASS_FAR } from './classes.ts'
import { TOYS_FAR } from './toys.ts'
import { ISLAND_MODELS } from './island.ts'
import { FURNITURE_MODELS } from './rooms.ts'
import type { Part } from '../glb.ts'
import { blend, type Block } from '../solids.ts'
import type { Mat } from '../voxel.ts'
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

// ---------- guns, in the voxel units of guns.ts: from z, length, bottom, height, width ----------

const gun = (name: string, w: number, grip: [number, number], bore: number, list: [number, number, number, number, number, Mat, string?][]): Part => ({
  name, solids: { unit: 0.02, origin: [w / 2, grip[0], grip[1]], blocks: list.map(([z, l, y, h, t, m, skip]) => [(w - t) / 2, y, z, t, h, l, m, skip]) },
  children: [{ name: 'muzzle', at: [0, (bore - grip[0]) * 0.02, -grip[1] * 0.02] }],
})
const rifle = () => gun('rifle', 8, [4, 39], 11, [[0, 13, 9.7, 2.6, 2.6, p.steel, 'Z'], [12, 15, 8, 6, 5, p.tealGun], [27, 13, 7, 7.5, 4, p.gunmetal], [28, 7, 14.5, 5.5, 3.5, p.gunmetal, 'y'], [25, 5, -2, 9, 2, p.gunmetal, 'Y'], [41, 9, 5, 7.5, 3, p.woodGrip, 'z']])
const smg = () => gun('smg', 10, [5, 24], 11, [[0, 12, 8.5, 5, 5, blend([p.cream2, p.orange], [3, 1])], [12, 16, 7.5, 6.5, 5, p.coralGun], [13, 15, 15, 7, 6, p.tank], [14, 4, -4, 11, 2, p.gunmetal, 'Y'], [23, 5, 1, 7, 2, p.woodGrip, 'Y'], [28, 12, 5, 8, 1.4, p.steel, 'z']])
const lmg = () => gun('lmg', 14, [5, 44], 13, [[0, 9, 11.4, 3.2, 3.2, p.steel, 'Z'], [9, 17, 10, 6, 6, p.gunmetal], [26, 18, 9, 10, 6, p.oliveGun], [23, 15, -2, 10, 12, blend([p.coralGun, p.cream2], [2, 1])], [22, 14, 19, 3, 2, p.woodGrip], [44, 18, 5, 9, 4, p.woodGrip, 'z']])
const burst = () => gun('burst', 10, [5, 25], 11, [[0, 10, 9, 5.6, 5.6, p.steel, 'Z'], [9, 38, 7.4, 8.6, 6, blend([p.cream2, p.sageGun], [3, 1])], [14, 18, 17.3, 4.6, 4.4, p.gunmetal], [33, 7, -1, 8, 4, p.sageGun, 'Y'], [25, 5, 1, 7, 3, p.woodGrip, 'Y']])
const pistol = () => gun('pistol', 8, [4, 18], 12, [[0, 5, 9, 8, 6, p.tealGun], [5, 18, 8.4, 8, 4, p.gunmetal, 'z'], [16, 6, 0, 8.4, 4, p.woodGrip, 'Y']])
const shotgun = () => gun('shotgun', 10, [5, 38], 12, [[0, 26, 10, 4, 6, p.gunmetal, 'Z'], [3, 2, 9, 6, 8, p.coralGun], [8, 12, 6, 5, 6, p.woodGrip], [26, 13, 7.4, 8, 6, blend([p.gunmetal, p.redPaint], [6, 1])], [39, 9, 3.5, 8, 4, p.woodGrip, 'z']])
const sniper = () => gun('sniper', 12, [4, 53], 11, [[0, 28, 9.8, 2.6, 2.6, p.gunmetal, 'Z'], [26, 29, 7.4, 6.4, 4, p.greenGun], [22, 9, 14.6, 10, 10, blend([p.gunmetal, p.coralGun], [6, 1])], [31, 28, 17, 5, 5, p.gunmetal, 'z'], [55, 17, 5, 9, 4, p.greenGun, 'z']])
const rocket = () => gun('rocket', 14, [5, 31], 14, [[-6, 8, 11.6, 4.8, 4.8, p.redPaint, 'Z'], [2, 51, 10.4, 7.4, 7.4, p.oliveGun], [26, 12, 9.6, 9, 9, p.woodGrip], [53, 7, 8.4, 11.4, 11.4, blend([p.iron, p.rust], [2, 1]), ''], [30, 4, 3, 7, 2, p.woodGrip, 'Y']])
const duck = () => gun('duck', 18, [5, 39], 14, [[0, 23, 8.2, 11.6, 11.6, blend([p.cream2, p.tealGun], [6, 1])], [-1, 1, 10.5, 7.4, 7.4, p.lemon, 'Z'], [23, 11, 6, 16, 16, p.steel], [34, 9, 9, 9, 6, p.gunmetal, 'z'], [36, 4, 18, 6, 6, p.chrome, 'y'], [43, 13, 5, 10, 4, p.woodGrip, 'z']])
const blower = () => gun('blower', 18, [2, 41], 13, [[0, 9, 9, 8, 12.6, blend([p.rubber, p.orange], [4, 1])], [9, 21, 9.2, 7.8, 7.8, p.rubber, 'zZ'], [29, 20, 5.4, 15.4, 15.4, blend([p.orangeGun, p.cream2], [6, 1])], [29, 18, 23.6, 2.6, 3, p.rubber], [40, 5, -2, 8, 4, p.woodGrip, 'Y']])
const duckling = () => ({ ...gun('duck_shell', 16, [9, 12], 9, [[3, 19, 0.4, 9.4, 13, p.lemon], [2.6, 9, 10, 9.6, 8.6, p.lemon, 'y'], [0, 3, 13, 2, 4, p.bill, 'Z'], [19, 4, 9, 4, 5, p.lemon, 'y']].map((b) => { const [z, l, y, h, w, m, k] = b as [number, number, number, number, number, Mat, string?]; const u = 1.1; return [12 + (z - 12) * u, l * u, 9 + (y - 9) * u, h * u, w * u, m, k] })), children: [{ name: 'muzzle', at: [0, 0, -12 * 0.022] as [number, number, number] }] })
const shell = () => gun('rocket_shell', 12, [6, 16], 6, [[0, 5, 4.5, 3, 3, p.redPaint, 'Z'], [5, 6, 3, 6, 6, p.redPaint], [11, 20, 4, 4, 4, blend([p.oliveGun, p.iron], [4, 1]), 'z'], [22, 7, 5.5, 1, 11, p.redPaint, 'z'], [22, 7, 0.5, 11, 1, p.redPaint, 'z']])

// ---------- buggy, in the voxel units of gear.ts ----------

function buggy(): Part {
  const U = 0.0625, origin: [number, number, number] = [16, 0, 30.5]
  const wheel = (name: string, x: number, z: number): Part => {
    const o = x > 0 ? 5.6 : -0.1
    return { name, at: [x * U, 7 * U, z * U], solids: { unit: U, origin: [3, 7, 7], blocks: [[0, 0.2, 2.6, 6, 13.6, 8.8, p.rubber], [0, 2.6, 0.2, 6, 8.8, 13.6, p.rubber], [o, 3.4, 3.4, 0.5, 7.2, 7.2, blend([p.rim, p.steel], [2, 1]), x > 0 ? 'xyYzZ' : 'XyYzZ']] } }
  }
  const paint = p.bodyPaint
  return {
    name: 'buggy', children: [
      {
        name: 'chassis', solids: {
          unit: U, origin, blocks: [
            [6, 5, 3, 20, 3, 51, p.iron], [9, 8, 3, 14, 4.5, 10, paint, 'y'], [9, 8, 13, 14, 6, 9, paint, 'y'], [12.5, 12.4, 3, 6.5, 0.3, 10, p.coralPaint, 'yxXZ'], [12, 14, 13, 8, 2.6, 7, p.coralPaint, 'y'],
            [1, 13, 5, 7, 2.6, 14, paint], [24, 13, 5, 7, 2.6, 14, paint], [1, 13, 41, 7, 3, 14, paint], [24, 13, 41, 7, 3, 14, paint], [5, 7, 20, 3, 5, 21, paint, 'y'], [24, 7, 20, 3, 5, 21, paint, 'y'],
            [6, 5, 0, 20, 2, 2, p.steel], [7, 8, 2.8, 4, 4, 1, p.warmGlass, 'Z'], [21, 8, 2.8, 4, 4, 1, p.warmGlass, 'Z'],
            [7, 8, 29, 7, 11, 7, blend([p.leather, p.redPaint], [4, 1]), 'y'], [18, 8, 29, 7, 11, 7, blend([p.leather, p.redPaint], [4, 1]), 'y'],
            [5, 7, 38, 2, 16, 2, p.steel, 'y'], [25, 7, 38, 2, 16, 2, p.steel, 'y'], [5, 22, 38, 22, 3.5, 2, blend([p.steel, p.iron, p.warmGlass], [2, 1, 1])], [5, 19.8, 20, 22, 1.2, 1, p.steel],
            [10, 7, 41, 12, 8, 12, blend([p.iron, p.steel])], [11, 7, 55, 10, 11, 4, p.rubber, 'z'], [28, 7, 30, 3, 7, 5, p.greenPaint], [1, 7, 24, 4, 4, 13, p.canvas],
          ],
        },
      },
      wheel('wheel_fl', -13, -18.5), wheel('wheel_fr', 13, -18.5), wheel('wheel_rl', -13, 17.5), wheel('wheel_rr', 13, 17.5),
      { name: 'seat_0', at: [-5.5 * U, 9 * U, 1.5 * U] }, { name: 'seat_1', at: [5.5 * U, 9 * U, 1.5 * U] },
    ],
  }
}

export const FAR: Record<string, Partial<Record<Level, () => Part>>> = {
  ...CLASS_FAR, ...TOYS_FAR, ...volcano.FAR, ...canyon.FAR, ...Object.fromEntries(Object.entries(FURNITURE_MODELS).map(([n, d]) => [n, d.far])), ...city.FAR,
  ...Object.fromEntries(Object.entries(ISLAND_MODELS).map(([n, d]) => [n, d.far])),
  soldier: { lod1: () => soldier('lod1'), lod2: () => soldier('lod2') }, buggy: { lod2: buggy },
  rifle: { lod2: rifle }, shotgun: { lod2: shotgun }, sniper: { lod2: sniper }, rocket: { lod2: rocket }, rocket_shell: { lod2: shell }, smg: { lod2: smg }, lmg: { lod2: lmg }, burst: { lod2: burst }, pistol: { lod2: pistol }, duck: { lod2: duck }, blower: { lod2: blower }, duck_shell: { lod2: duckling },
}
