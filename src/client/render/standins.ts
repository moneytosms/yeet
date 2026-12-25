// Box stand-ins, used only while a model file is missing.
import * as THREE from 'three'
import { PROPS } from '../../shared/props.ts'
import type { ClassId, MapId, PropId, WeaponId } from '../../shared/types.ts'

export type ModelName = PropId | `soldier_${ClassId}` | Exclude<WeaponId, 'bonk'> | `bonk_${ClassId}` | 'buggy' | 'rocket_shell' | 'duck_shell' | 'party_bomb'
  | 'foe_nipper' | 'foe_gunner' | 'foe_roller' | 'foe_flyer' | 'foe_nest' | 'foe_boss' | `hat_${MapId}` | 'generator' | 'duck_cart' | 'mission_key' | 'cork_shell' | 'egg_shell' | 'magma_shell'
  | 'turret' | 'shield' | 'heal_ring' | 'pad' | 'vent' | 'zip_post' | 'zip_handle' | 'hook' | 'health' | 'flag'

/** [centreX, bottomY, centreZ, width, height, depth, colour] */
type B = [number, number, number, number, number, number, number]

function group(name: string, pivot: [number, number, number], boxes: B[], team: B[] = []): THREE.Group {
  const g = new THREE.Group()
  g.name = name
  g.position.set(...pivot)
  for (const [list, mat] of [[boxes, ''], [team, 'team']] as const) for (const [x, y, z, w, h, d, c] of list) {
    // Box positions are in model space, so take the pivot off.
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c, name: mat }))
    m.position.set(x - pivot[0], y + h / 2 - pivot[1], z - pivot[2])
    g.add(m)
  }
  return g
}

const WOOD = 0x9a6b41, WOOD_D = 0x6e4a2e, LEAF = 0x4f8a3c, LEAF_L = 0x6da646, STONE = 0x8d8a82, STONE_D = 0x6f6c66
const DARK = 0x2c2f33, METAL = 0x5a6068, SKIN = 0xd9a06f, CLOTH = 0x4a5240, PLASTER = 0xe6dcc6, ROOF = 0xa9493a

function prop(id: PropId): B[] {
  const [w, h, d] = PROPS[id].size
  const solid = (c: number): B[] => PROPS[id].solid.map((s) => [...s, c] as B)
  switch (id) {
    case 'house_a': {
      const b = solid(PLASTER)
      b.push([0, 4.5, 0, 9.3, 0.25, 8.3, ROOF], [-2.9, 1.2, 4.02, 1.4, 1.3, 0.06, 0x35505c], [2.9, 1.2, 4.02, 1.4, 1.3, 0.06, 0x35505c])
      for (const x of [-4.35, 4.35]) for (const z of [-3.85, 3.85]) b.push([x, 0, z, 0.45, 4.2, 0.45, WOOD_D])
      return b
    }
    case 'house_b': {
      const b: B[] = [[0, 0, 0, 7, 6.5, 7, 0xd9c7a8], [0, 6.5, 0, 7.4, 0.4, 7.4, ROOF], [0, 6.9, 0, 5.4, 0.35, 7.4, ROOF], [0, 7.25, 0, 3, 0.25, 7.4, ROOF], [0, 0, 3.52, 1.6, 2.6, 0.08, WOOD_D]]
      for (const x of [-2, 2]) for (const y of [1, 4]) b.push([x, y, 3.53, 1.2, 1.3, 0.08, 0x35505c])
      return b
    }
    case 'tower': return [[0, 0, 0, 4.6, 10, 4.6, STONE], [0, 10, 0, 5, 0.4, 5, STONE_D], ...([-2.2, 2.2].flatMap((x) => [-2.2, 2.2].map((z) => [x, 10.4, z, 0.6, 1.4, 0.6, STONE_D] as B))), [0, 4, 2.32, 0.8, 1.4, 0.08, DARK], [0, 7.5, 2.32, 0.8, 1.4, 0.08, DARK], [0, 0, 2.32, 1.4, 2.4, 0.08, WOOD_D]]
    case 'warehouse': return [...solid(0x8b9a9e), [0, 6.1, 0, 8, 0.4, 16.2, 0x6c7b80]]
    case 'palm': {
      const b: B[] = []
      for (let i = 0; i < 9; i++) b.push([Math.sin(i * 0.17) * 0.35, i * 0.62, 0, 0.5 - i * 0.015, 0.65, 0.5 - i * 0.015, i % 2 ? WOOD : WOOD_D])
      const tx = Math.sin(8 * 0.17) * 0.35
      for (let k = 0; k < 6; k++) for (let j = 1; j < 6; j++) {
        const a = (k / 6) * Math.PI * 2
        b.push([tx + Math.cos(a) * j * 0.42, 5.7 - j * j * 0.055, Math.sin(a) * j * 0.42, 0.62, 0.16, 0.62, j % 2 ? LEAF : LEAF_L])
      }
      b.push([tx, 5.45, 0, 0.8, 0.5, 0.8, WOOD_D])
      return b
    }
    case 'pine': {
      const b: B[] = [[0, 0, 0, 0.6, 2.2, 0.6, WOOD_D]]
      for (let i = 0; i < 8; i++) {
        const s = 3.8 - i * 0.45
        b.push([0, 1.6 + i * 0.72, 0, s, 0.45, s, i % 2 ? 0x3d6b3a : 0x487a3e], [0, 2.05 + i * 0.72, 0, s * 0.65, 0.3, s * 0.65, 0x33592f])
      }
      return b
    }
    case 'bush': return [[0, 0, 0, 1.6, 0.7, 1.4, LEAF], [-0.3, 0.6, 0.1, 0.9, 0.5, 0.9, LEAF_L], [0.45, 0.45, -0.3, 0.7, 0.45, 0.7, LEAF]]
    case 'rock_a': case 'rock_b': return [[0, 0, 0, w * 0.9, h * 0.6, d * 0.85, STONE], [-w * 0.1, h * 0.55, 0, w * 0.6, h * 0.3, d * 0.6, 0x9c998f], [w * 0.25, 0, d * 0.2, w * 0.45, h * 0.4, d * 0.55, STONE_D]]
    case 'lamp': return [[0, 0, 0, 0.3, 4.4, 0.3, DARK], [0, 4.4, 0, 0.6, 0.45, 0.6, 0xffdfa0], [0, 4.85, 0, 0.8, 0.15, 0.8, DARK]]
    case 'crate': return [[0, 0, 0, w * 0.96, h * 0.96, d * 0.96, WOOD], ...([-0.64, 0.64].flatMap((x) => [-0.64, 0.64].map((z) => [x, 0, z, 0.14, 1.4, 0.14, WOOD_D] as B))), [0, 1.3, 0, 1.4, 0.1, 0.3, WOOD_D]]
    case 'barrel': return [[0, 0, 0, 0.8, 1.2, 0.8, 0xb4553a], [0, 0.25, 0, 0.86, 0.1, 0.86, METAL], [0, 0.85, 0, 0.86, 0.1, 0.86, METAL]]
    case 'container': {
      const b: B[] = [[0, 0, 0, w - 0.1, h - 0.05, d - 0.05, 0x3f7f7a]]
      for (let i = -5; i <= 5; i++) b.push([0, 0.1, i * 0.52, w, h - 0.25, 0.18, 0x35706b])
      return b
    }
    case 'sandbags': {
      const b: B[] = []
      for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) b.push([-1.12 + i * 0.74 + (r % 2 ? 0.16 : -0.02), r * 0.27, 0, 0.68, 0.26, 0.85 - r * 0.07, (i + r) % 2 ? 0xb3a178 : 0xa3926c])
      return b
    }
    case 'fence': return [[-1.9, 0, 0, 0.18, 1.1, 0.18, WOOD_D], [0, 0, 0, 0.18, 1.1, 0.18, WOOD_D], [1.9, 0, 0, 0.18, 1.1, 0.18, WOOD_D], [0, 0.4, 0, 4, 0.14, 0.1, WOOD], [0, 0.85, 0, 4, 0.14, 0.1, WOOD]]
    case 'wall': {
      const b: B[] = []
      for (let r = 0; r < 6; r++) for (let i = 0; i < 5; i++) b.push([-2.4 + i * 1.2, r * 0.4, 0, 1.17, 0.38, 0.6, (i * 3 + r) % 4 ? STONE : STONE_D])
      return b
    }
    case 'boat': return [[0, 0, 0, 3.6, 1.2, 8, 0xe8e2d0], [0, 1.2, 0, 3.8, 0.2, 8.6, ROOF], [0, 1.4, 1.8, 2.2, 1.6, 2.6, PLASTER], [0, 1.4, -1.5, 0.2, 3.6, 0.2, WOOD_D], [0, 0.1, -4.5, 2, 1.1, 1, 0xe8e2d0]]
    case 'dock': case 'bridge': {
      const top = id === 'dock' ? 0.5 : 0.6
      const b: B[] = []
      for (let z = -d / 2 + 0.35; z < d / 2; z += 0.7) b.push([0, top - 0.15, z, w, 0.15, 0.62, Math.round(z) % 2 ? WOOD : 0x8b603c])
      for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) for (let z = -d / 2 + 0.4; z < d / 2; z += 3.2) b.push([x, -2, z, 0.3, top + 2.3, 0.3, WOOD_D])
      return b
    }
    case 'ramp': return solid(0xa9835a)
    default: return solid([0xa9835a, 0x8d8a82, 0x9b6f55, 0x7d8a86][(id as string).length % 4])
  }
}

export function standIn(name: ModelName): THREE.Object3D {
  const root = new THREE.Group()
  const add = (n: string, pivot: [number, number, number], b: B[], team?: B[]) => root.add(group(n, pivot, b, team))
  if (name.startsWith('soldier')) {
    // On the joints of assets/models/classes.ts.
    add('body', [0, 0.731, 0], [], [[0, 0.75, 0, 0.56, 0.52, 0.36, 0xffffff]])
    add('head', [0, 1.294, 0], [[0, 1.29, 0, 0.42, 0.42, 0.4, SKIN]], [[0, 1.66, 0, 0.46, 0.17, 0.44, 0xffffff]])
    for (const [s, n] of [[-1, 'l'], [1, 'r']] as const) {
      add(`arm_${n}`, [s * 0.381, 1.21, 0], [], [[s * 0.381, 0.907, 0, 0.2, 0.36, 0.2, 0xffffff]])
      add(`fore_${n}`, [s * 0.381, 0.907, 0], [[s * 0.381, 0.62, 0, 0.16, 0.3, 0.16, CLOTH]])
      add(`hand_${n}`, [s * 0.381, 0.571, 0], [[s * 0.381, 0.49, 0, 0.16, 0.16, 0.18, SKIN]])
      add(`leg_${n}`, [s * 0.146, 0.731, 0], [[s * 0.146, 0.4, 0, 0.22, 0.36, 0.24, CLOTH]])
      add(`shin_${n}`, [s * 0.146, 0.403, 0], [[s * 0.146, 0.1, 0, 0.2, 0.32, 0.22, CLOTH]])
      add(`foot_${n}`, [s * 0.146, 0.112, 0], [[s * 0.146, 0, -0.04, 0.22, 0.13, 0.34, DARK]])
    }
  } else if (name === 'buggy') {
    const frame: B[] = [[0, 0.5, 0, 1.7, 0.3, 3.4, DARK], [0, 0.8, 1.45, 1.4, 0.4, 0.7, METAL], [-0.45, 0.8, 0.3, 0.5, 0.15, 0.5, 0x23262a], [0.45, 0.9, 0.75, 0.5, 0.15, 0.5, 0x23262a], [-0.45, 1.05, -0.35, 0.36, 0.08, 0.08, DARK], [-0.45, 0.8, -1.8, 0.3, 0.18, 0.08, 0xffe9b0], [0.45, 0.8, -1.8, 0.3, 0.18, 0.08, 0xffe9b0]]
    for (const x of [-0.85, 0.85]) frame.push([x, 0.8, -0.5, 0.1, 1.2, 0.1, METAL], [x, 0.8, 1.15, 0.1, 1.2, 0.1, METAL], [x, 1.95, 0.32, 0.1, 0.1, 1.75, METAL])
    frame.push([0, 1.95, -0.5, 1.8, 0.1, 0.1, METAL], [0, 1.95, 1.15, 1.8, 0.1, 0.1, METAL])
    add('chassis', [0, 0.5, 0], frame, [[0, 0.8, -1.25, 1.6, 0.35, 1.1, 0xffffff], [-0.85, 0.8, 0.3, 0.12, 0.35, 2, 0xffffff], [0.85, 0.8, 0.3, 0.12, 0.35, 2, 0xffffff]])
    for (const [n, x, z] of [['wheel_fl', -1, -1.25], ['wheel_fr', 1, -1.25], ['wheel_rl', -1, 1.25], ['wheel_rr', 1, 1.25]] as const) {
      add(n, [x, 0.45, z], [[x, 0.05, z, 0.4, 0.8, 0.6, 0x1f2124], [x, 0.15, z, 0.4, 0.6, 0.8, 0x1f2124], [x + Math.sign(x) * 0.2, 0.3, z, 0.04, 0.3, 0.3, 0xb8bcc0], [x + Math.sign(x) * 0.22, 0.4, z, 0.02, 0.1, 0.4, METAL]])
    }
    add('seat_0', [-0.45, 0.95, 0.3], [])
    add('seat_1', [0.45, 1.05, 0.75], [])
  } else if (name === 'rifle' || name === 'shotgun' || name === 'sniper' || name === 'rocket') {
    const g: Record<typeof name, [B[], number]> = {
      rifle: [[[0, -0.02, -0.14, 0.08, 0.13, 0.46, DARK], [0, 0.02, -0.52, 0.045, 0.05, 0.34, METAL], [0, -0.2, -0.22, 0.06, 0.2, 0.1, 0x4a4f55], [0, -0.04, 0.17, 0.07, 0.12, 0.2, WOOD_D], [0, -0.14, 0.02, 0.06, 0.14, 0.08, DARK], [0, 0.11, -0.1, 0.03, 0.05, 0.12, METAL]], -0.7],
      shotgun: [[[0, -0.02, -0.08, 0.09, 0.12, 0.34, WOOD_D], [0, 0.04, -0.45, 0.08, 0.07, 0.42, METAL], [0, -0.04, -0.46, 0.09, 0.08, 0.22, WOOD], [0, -0.07, 0.17, 0.07, 0.13, 0.22, WOOD], [0, -0.13, 0.03, 0.06, 0.12, 0.08, DARK]], -0.66],
      sniper: [[[0, -0.02, -0.14, 0.08, 0.11, 0.5, 0x4d5a42], [0, 0.015, -0.68, 0.04, 0.045, 0.6, DARK], [0, 0.12, -0.14, 0.07, 0.07, 0.34, DARK], [0, -0.06, 0.2, 0.07, 0.14, 0.24, 0x4d5a42], [0, -0.14, 0.02, 0.06, 0.13, 0.08, DARK], [0, -0.14, -0.2, 0.05, 0.12, 0.08, METAL]], -0.98],
      rocket: [[[0, 0, -0.14, 0.2, 0.2, 0.95, 0x56684a], [0, -0.01, -0.6, 0.25, 0.22, 0.1, DARK], [0, -0.01, 0.34, 0.25, 0.22, 0.1, DARK], [0, -0.16, 0.0, 0.07, 0.17, 0.09, DARK], [-0.12, 0.14, -0.2, 0.05, 0.09, 0.16, DARK]], -0.66],
    }
    const [boxes, mz] = g[name]
    add('gun', [0, 0, 0], boxes)
    add('muzzle', [0, 0.04, mz], [])
  } else if (name === 'claws' || name.startsWith('bonk_')) {
    add('gun', [0, 0, 0], [-0.06, 0, 0.06].map((x) => [x, 0, -0.2, 0.03, 0.05, 0.28, METAL] as B))
    add('muzzle', [0, 0.04, -0.4], [])
  } else if (name === 'rocket_shell') {
    add('shell', [0, 0, 0], [[0, -0.09, 0, 0.18, 0.18, 0.55, 0x56684a], [0, -0.06, -0.35, 0.12, 0.12, 0.16, 0xc9542f], [0, -0.15, 0.24, 0.04, 0.3, 0.14, DARK], [0, -0.02, 0.24, 0.3, 0.04, 0.14, DARK]])
  } else if (name === 'health') {
    add('kit', [0, 0, 0], [[0, 0, 0, 0.7, 0.45, 0.3, 0xe9e5da], [0, 0.45, 0, 0.3, 0.08, 0.1, DARK], [0, 0.17, 0, 0.36, 0.12, 0.34, 0xc8463a], [0, 0.05, 0, 0.12, 0.36, 0.34, 0xc8463a]])
  } else if (name === 'flag') {
    add('pole', [0, 0, 0], [[0, 0, 0, 0.12, 3, 0.12, WOOD_D], [0, 3, 0, 0.2, 0.2, 0.2, 0xd8d3c4], [0, 0, 0, 0.5, 0.15, 0.5, STONE]], [[0.55, 2.2, 0, 1, 0.7, 0.06, 0xffffff], [1.15, 2.35, 0, 0.2, 0.4, 0.06, 0xffffff]])
  } else if (name === 'duck_shell') {
    add('duck', [0, 0, 0], [[0, -0.2, 0.02, 0.36, 0.26, 0.46, 0xf2c94a], [0, 0.04, -0.14, 0.26, 0.24, 0.24, 0xf7d65c], [0, 0.1, -0.31, 0.16, 0.07, 0.12, 0xe8692f], [0, -0.04, 0.28, 0.2, 0.12, 0.12, 0xf7d65c], [-0.135, 0.16, -0.18, 0.02, 0.06, 0.06, DARK], [0.135, 0.16, -0.18, 0.02, 0.06, 0.06, DARK]])
  } else if (name.startsWith('foe_')) {
    const s = name === 'foe_boss' ? 7 : name === 'foe_roller' || name === 'foe_nest' ? 2 : 0.9
    add('body', [0, 0, 0], [[0, 0, 0, s * 0.8, s * 0.6, s, 0xf2c94a]], [])
    add('head', [0, s * 0.6, -s * 0.3], [[0, s * 0.6, -s * 0.3, s * 0.4, s * 0.4, s * 0.4, 0xf2c94a]], [])
  } else if (name.startsWith('hat_') || name === 'generator' || name === 'duck_cart' || name === 'mission_key' || name.endsWith('_shell')) {
    const s = name === 'generator' || name === 'duck_cart' ? 1.6 : 0.4
    add('body', [0, 0, 0], [[0, 0, 0, s, s, s, 0xe8603c]])
  } else if (name === 'party_bomb') {
    add('bomb', [0, 0, 0], [[0, -0.2, 0, 0.3, 0.4, 0.3, 0xe05a3f], [0, -0.14, 0, 0.4, 0.28, 0.4, 0xe05a3f], [0, -0.05, 0, 0.42, 0.1, 0.42, 0xf5ead2], [0, 0.2, 0, 0.1, 0.1, 0.1, DARK], [0.04, 0.29, 0, 0.04, 0.08, 0.04, 0xf3e3b8]])
  } else if (name === 'turret') {
    add('base', [0, 0, 0], [[0, 0, 0, 0.7, 0.1, 0.7, DARK], [0, 0.1, 0, 0.3, 0.42, 0.3, METAL]])
    add('head', [0, 0.52, 0], [[0, 0.52, 0.02, 0.44, 0.3, 0.46, 0x8b9a7a], [0, 0.62, -0.42, 0.1, 0.1, 0.44, DARK]], [[0, 0.82, 0.05, 0.3, 0.06, 0.3, 0xffffff]])
    add('muzzle', [0, 0.67, -0.66], [])
  } else if (name === 'shield') {
    add('shield', [0, 0, 0], [[0, 0.05, 0, 4.7, 2.45, 0.12, 0x9fd3d0], [0, 0, 0, 4.8, 0.14, 0.5, DARK], [-2.34, 0, 0, 0.12, 2.6, 0.2, METAL], [2.34, 0, 0, 0.12, 2.6, 0.2, METAL]], [[0, 2.48, 0, 4.8, 0.12, 0.2, 0xffffff]])
  } else if (name === 'heal_ring') {
    add('kit', [0, 0, 0], [[0, 0, 0, 0.5, 0.3, 0.5, 0xe9e5da], [0, 0.3, 0, 0.32, 0.03, 0.1, 0x3fae7a], [0, 0.3, 0, 0.1, 0.03, 0.32, 0x3fae7a]])
  } else if (name === 'pad') {
    add('pad', [0, 0, 0], [[0, 0, 0, 2.2, 0.1, 2.2, DARK], [0, 0.1, 0, 1.8, 0.08, 1.8, 0xe8603c], [0, 0.18, 0, 1, 0.03, 1, 0xf6ead4]])
  } else if (name === 'vent') {
    add('vent', [0, 0, 0], [[0, 0, 0, 2.2, 0.16, 2.2, DARK], ...[-0.7, -0.35, 0, 0.35, 0.7].map((x) => [x, 0.16, 0, 0.12, 0.05, 1.8, METAL] as B)])
  } else if (name === 'zip_post') {
    add('post', [0, 0, 0], [[0, 0, 0, 0.6, 0.15, 0.6, STONE_D], [0, 0.15, 0, 0.22, 2.9, 0.22, WOOD_D], [0, 2.95, 0, 0.36, 0.2, 0.36, 0xe8603c]])
  } else if (name === 'zip_handle') {
    // Hangs from the cable at y 0: a wheel, a stem and a bar.
    add('handle', [0, 0, 0], [[0, -0.06, 0, 0.12, 0.16, 0.24, METAL], [0, -0.2, 0, 0.05, 0.16, 0.05, DARK], [0, -0.26, 0, 0.42, 0.07, 0.07, 0xe8603c]])
  } else if (name === 'hook') {
    // Points along -Z.
    add('hook', [0, 0, 0], [[0, -0.03, 0, 0.06, 0.06, 0.24, METAL], [-0.08, -0.02, -0.1, 0.12, 0.04, 0.05, DARK], [0.08, -0.02, -0.1, 0.12, 0.04, 0.05, DARK], [0, -0.1, -0.1, 0.04, 0.2, 0.05, DARK]])
  } else {
    add(name, [0, 0, 0], prop(name as PropId))
  }
  return root
}
