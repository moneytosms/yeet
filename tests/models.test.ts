import { readFileSync, statSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, test } from 'vitest'
import { PROPS } from '../src/shared/props.ts'
import { CANYON_PROPS } from '../src/shared/props/canyon.ts'
import { CITY_PROPS } from '../src/shared/props/city.ts'
import { ISLAND_PROPS } from '../src/shared/props/island.ts'
import { VOLCANO_PROPS } from '../src/shared/props/volcano.ts'
import type { PropId } from '../src/shared/types.ts'

interface Gltf {
  nodes: { name: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[]
  meshes?: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[]
  accessors: { count: number; min?: number[]; max?: number[] }[]
  materials: { name: string }[]
  scenes: { nodes: number[] }[]
  images?: unknown[]
}
const path = (name: string) => `public/models/${name}.glb`

/** Reads the JSON chunk and adds up triangles and bounds through the node tree. */
function read(name: string) {
  const buf = gunzipSync(readFileSync(path(name))), g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString()) as Gltf
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], parent = new Map<string, string>(), pivots: Record<string, number[]> = {}
  let triangles = 0
  const visit = (i: number, at: number[], up: string) => {
    const n = g.nodes[i]!, t = at.map((v, k) => v + (n.translation?.[k] ?? 0))
    parent.set(n.name, up)
    pivots[n.name] = t.map((v) => Math.round(v * 1000) / 1000 || 0)
    expect(n.rotation, n.name).toBeUndefined()
    expect(n.scale, n.name).toBeUndefined()
    if (n.mesh !== undefined) for (const p of g.meshes![n.mesh]!.primitives) {
      const pos = g.accessors[p.attributes.POSITION!]!
      triangles += g.accessors[p.indices]!.count / 3
      expect(p.attributes.COLOR_0, `${name} vertex colours`).toBeDefined()
      for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k]!, t[k]! + pos.min![k]!); max[k] = Math.max(max[k]!, t[k]! + pos.max![k]!) }
    }
    n.children?.forEach((c) => visit(c, t, n.name))
  }
  g.scenes[0]!.nodes.forEach((i) => visit(i, [0, 0, 0], ''))
  expect(g.images, name).toBeUndefined()
  return { min, max, triangles, parent, pivots, materials: g.materials.map((m) => m.name) }
}

const PROP_IDS = Object.keys(PROPS) as PropId[]
const CLASSES = ['trooper', 'scout', 'sniper', 'heavy', 'engineer', 'medic'].map((n) => `soldier_${n}`)
const NEW_GUNS = ['smg', 'lmg', 'burst', 'pistol', 'duck', 'blower', 'claws', 'duck_shell']
const GUNS = ['rifle', 'shotgun', 'sniper', 'rocket', 'rocket_shell', ...NEW_GUNS]
const TOYS = ['party_bomb', 'turret', 'shield', 'heal_ring', 'hook', 'pad', 'vent', 'zip_post', 'zip_handle']
const MAPS: Record<string, string[]> = { volcano: Object.keys(VOLCANO_PROPS), canyon: Object.keys(CANYON_PROPS), city: Object.keys(CITY_PROPS) }
const MAP_PROPS = Object.values(MAPS).flat()
/** Drawn smooth, from collision plans: few triangles to start with, so distant versions keep a larger share. */
const SMOOTH = [...Object.keys(CITY_PROPS), ...Object.keys(ISLAND_PROPS), 'buggy']
const OLD = [...PROP_IDS.filter((n) => !MAP_PROPS.includes(n)), 'rifle', 'shotgun', 'sniper', 'rocket', 'rocket_shell', 'buggy', 'health', 'flag']
const NEW = [...CLASSES, ...NEW_GUNS, ...TOYS]
const ALL = [...new Set([...OLD, ...NEW, ...MAP_PROPS])]
const FAR = ALL.filter((n) => n !== 'flag' && n !== 'heal_ring')
// Big set pieces get more than the 2,000 of small props.
const BUDGET: Record<string, number> = {
  ...Object.fromEntries(CLASSES.map((n) => [n, 8000])), ...Object.fromEntries(GUNS.map((n) => [n, 1500])), turret: 2800, shield: 3500, vent: 3000, pad: 2500, zip_post: 2500, buggy: 9000, villa: 4500, tower: 3500, house_a: 3200, house_c: 3200,
  pine: 1300, palm: 1300, rock_a: 1200, crate: 1200, fence: 1200, wall: 1350, container: 1700, bush: 800, rock_b: 700,
}
/** Soft overhang allowed past the footprint: awnings, eaves, steps and pots. */
const OVERHANG: Partial<Record<PropId, number>> = { city_shop: 0.85, city_diner: 0.85, city_wash: 0.85, city_garage: 0.85, city_ball: 0.05 }

test.each(ALL)('%s stays in its triangle budget', (name) => {
  expect(read(name).triangles).toBeLessThanOrEqual(BUDGET[name] ?? (MAP_PROPS.includes(name) ? 12000 : 2000))
})

/** Bytes of some models with their distant versions. */
const bytes = (names: string[]) => names.flatMap((n) => (FAR.includes(n) ? [n, `${n}.lod1`, `${n}.lod2`] : [n])).reduce((a, n) => a + statSync(path(n)).size, 0)
test('the island models stay under 6 MB', () => expect(bytes(OLD)).toBeLessThan(6 * 1024 * 1024))
// A player downloads one map's own models at a time.
test.each(Object.keys(MAPS))('the %s models stay under 4 MB', (map) => expect(bytes(MAPS[map]!)).toBeLessThan(4 * 1024 * 1024))
test('classes, new guns and gadgets stay under 3 MB', () => expect(bytes(NEW)).toBeLessThan(3 * 1024 * 1024))

// Small models need a few more than 4% to keep their shape, hence the floor of 100.
test.each(FAR.flatMap((n) => [[n, 'lod1', 0.23], [n, 'lod2', 0.055]] as const))('%s.%s is lighter and swaps in place', (name, level, share) => {
  const full = read(name), far = read(`${name}.${level}`)
  expect(far.triangles).toBeGreaterThan(0)
  expect(far.triangles).toBeLessThanOrEqual(CLASSES.includes(name) ? (level === 'lod1' ? 2800 : 520) : GUNS.includes(name) ? (level === 'lod1' ? 500 : 150) : SMOOTH.includes(name) ? Math.max(level === 'lod1' ? 450 : 250, full.triangles * (level === 'lod1' ? 0.66 : 0.25)) : Math.max(100, full.triangles * share))
  expect([...far.parent].sort()).toEqual([...full.parent].sort())
  expect(far.pivots).toEqual(full.pivots)
  expect(far.materials.includes('team')).toBe(full.materials.includes('team'))
  for (let k = 0; k < 3; k++) {
    // Thin trims such as aerials, ladders and rigging may go.
    const slack = Math.max(0.2, (full.max[k]! - full.min[k]!) * 0.08) + (SMOOTH.includes(name) ? 0.15 : 0) + (name === 'buggy' || name === 'vent' ? 0.5 : CLASSES.includes(name) ? 0.12 : 0)
    expect(Math.abs(far.min[k]! - full.min[k]!), `min ${k}`).toBeLessThan(slack)
    expect(Math.abs(far.max[k]! - full.max[k]!), `max ${k}`).toBeLessThan(slack)
  }
})

test.each(PROP_IDS)('%s matches its size and covers its solid parts', (name) => {
  const { min, max } = read(name), { size, solid } = PROPS[name], over = (OVERHANG[name] ?? 0) + 0.17
  for (const k of [0, 2]) {
    expect(min[k]!).toBeGreaterThanOrEqual(-size[k]! / 2 - over)
    expect(max[k]!).toBeLessThanOrEqual(size[k]! / 2 + over)
  }
  expect(max[1]!).toBeLessThanOrEqual(size[1] + (name.startsWith('room_') ? 0.35 : 0.13))
  expect(max[1]!).toBeGreaterThan(size[1] - 0.5)
  // Foundations, balconies and dock posts reach below.
  expect(min[1]!).toBeGreaterThan(Math.min(0, ...solid.map((p) => p[1])) - 0.13)
  for (const [x, , z, w, , d] of solid) {
    expect(min[0]!).toBeLessThanOrEqual(x - w / 2 + 0.13)
    expect(max[0]!).toBeGreaterThanOrEqual(x + w / 2 - 0.13)
    expect(min[2]!).toBeLessThanOrEqual(z - d / 2 + 0.13)
    expect(max[2]!).toBeGreaterThanOrEqual(z + d / 2 - 0.13)
  }
})

/** The joints pose.ts bends, in metres from the feet. */
const JOINTS: Record<string, [parent: string, x: number, y: number]> = {
  body: ['', 0, 0.731], head: ['body', 0, 1.294], top: ['head', NaN, NaN],
  arm_l: ['body', -0.381, 1.21], arm_r: ['body', 0.381, 1.21], fore_l: ['arm_l', -0.381, 0.907], fore_r: ['arm_r', 0.381, 0.907], hand_l: ['fore_l', -0.381, 0.571], hand_r: ['fore_r', 0.381, 0.571],
  leg_l: ['', -0.146, 0.731], leg_r: ['', 0.146, 0.731], shin_l: ['leg_l', -0.146, 0.403], shin_r: ['leg_r', 0.146, 0.403], foot_l: ['shin_l', -0.146, 0.112], foot_r: ['shin_r', 0.146, 0.112],
}
test.each(CLASSES)('%s has every joint a pose needs and wears team cloth', (name) => {
  const { min, max, parent, pivots, materials } = read(name)
  for (const [n, [up, x, y]] of Object.entries(JOINTS)) {
    expect(parent.get(n), n).toBe(up || name)
    if (n !== 'top') { expect(pivots[n]![0]!, n).toBeCloseTo(x, 2); expect(pivots[n]![1]!, n).toBeCloseTo(y, 2) }
  }
  expect(materials).toContain('team')
  expect(Math.abs(min[1]!)).toBeLessThan(0.05)
  expect(max[1]!).toBeLessThan(2.45)
  expect(Math.max(max[0]!, -min[0]!)).toBeLessThan(0.95)
})

test.each(GUNS)('%s has a muzzle and points to -Z', (name) => {
  const { min, max, parent } = read(name)
  expect(parent.has('muzzle')).toBe(true)
  if (!name.endsWith('_shell')) expect(-min[2]!).toBeGreaterThan(max[2]!)
})

test.each(GUNS.filter((n) => !n.endsWith('_shell')))('%s has a first-person version with its moving points', (name) => {
  const { triangles, parent } = read(`${name}.view`)
  expect(triangles).toBeLessThanOrEqual(7500)
  for (const n of ['muzzle', 'sight', 'hold']) expect(parent.has(n), n).toBe(true)
})

test('buggy has wheels and seats and fits its collision size', () => {
  const { min, max, parent } = read('buggy')
  for (const n of ['chassis', 'wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr', 'seat_0', 'seat_1']) expect(parent.has(n), n).toBe(true)
  expect(max[2]! - min[2]!).toBeCloseTo(3.8, 0)
  expect(max[0]! - min[0]!).toBeCloseTo(2, 0)
  expect(Math.abs(min[1]!)).toBeLessThan(0.05)
})

test('gadgets have the sizes and nodes the game places them by', () => {
  const turret = read('turret'), shield = read('shield')
  expect(turret.parent.get('base')).toBe('turret')
  expect(turret.parent.get('head')).toBe('turret')
  expect(turret.parent.get('muzzle')).toBe('head')
  expect(turret.materials).toContain('team')
  expect(shield.max[0]! - shield.min[0]!).toBeCloseTo(3.2, 1)
  expect(shield.max[1]! - shield.min[1]!).toBeCloseTo(2.2, 1)
  for (const n of ['heal_ring', 'pad', 'vent']) for (const k of [0, 2]) {
    expect(read(n).max[k]!, n).toBeCloseTo(1, 1)
    expect(read(n).min[k]!, n).toBeCloseTo(-1, 1)
  }
  expect(read('vent').parent.has('blades')).toBe(true)
  expect(read('zip_post').max[1]!).toBeGreaterThan(2.9)
  expect(read('zip_post').max[1]!).toBeLessThan(3.2)
})

test('flag cloth takes the team colour', () => expect(read('flag').materials).toContain('team'))
