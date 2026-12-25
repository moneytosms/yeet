// What class abilities leave behind: bombs, turrets, shields and healing rings. Decoys are drawn with the soldiers.
import * as THREE from 'three'
import { HEAL_RING } from '../../shared/gadgets.ts'
import type { Vec3 } from '../../shared/types.ts'
import { colourOf, type Frame } from './actors.ts'
import { casterOf, levelOf } from './items.ts'
import type { Level } from './lod.ts'
import { joint, type Models } from './models.ts'

interface Seen { age: number; hp: number; jolt: number; recoil: number; drip: number; level?: Level }
const one = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0)

export class Gadgets {
  private seen = new Map<number, Seen>()
  /** Where the turret's head turns. */
  private head = new THREE.Vector3()

  load(models: Models) { this.head = joint(models.turret[0], 'head').pivot }

  /** A shot that started at a turret, not at its owner. */
  kick(from: Vec3, view: Frame['view'] | null): boolean {
    const g = view?.gadgets.find((g) => g.kind === 'turret' && Math.hypot(g.pos.x - from.x, g.pos.y + 0.9 - from.y, g.pos.z - from.z) < 1.3)
    const s = g && this.seen.get(g.id)
    if (s) s.recoil = 1
    return !!g
  }

  update({ view, selfId, camera, frustum, focus, detail, pool, time, dt, fx, calm }: Frame) {
    for (const g of view.gadgets) {
      if (g.kind === 'decoy') continue
      let s = this.seen.get(g.id)
      if (!s) this.seen.set(g.id, (s = { age: 0, hp: g.hp, jolt: 0, recoil: 0, drip: 0 }))
      s.age += dt
      if (g.hp < s.hp) s.jolt = 1
      s.hp = g.hp
      s.jolt *= Math.exp(-10 * dt)
      s.recoil *= Math.exp(-16 * dt)
      const at = new THREE.Vector3(g.pos.x, g.pos.y, g.pos.z)
      if (!frustum.intersectsSphere(new THREE.Sphere(at, 5))) continue
      s.level = levelOf(s.level, at.distanceTo(camera.position) - 1, detail)
      const owner = view.players.find((p) => p.id === g.owner), colour = colourOf({ id: g.owner, team: g.team || (owner?.team ?? 0) })
      const casts = at.distanceTo(focus) < detail.shadows, draw = { colour, shadow: casts ? casterOf(s.level) : 0 } as const
      // Pops up past its size and settles; blinks out at the end.
      const k = Math.min(1, s.age / 0.3), pop = calm ? 1 : 1 + Math.sin(k * Math.PI) * 0.28 * (1 - k) - (1 - k) ** 3
      const spin = new THREE.Quaternion().setFromAxisAngle(UP, g.yaw), m = new THREE.Matrix4()
      if (g.kind === 'bomb') {
        const hurry = 6 + 14 / (0.4 + g.left), beat = 1 + Math.max(0, Math.sin(time * hurry)) * 0.22
        pool.add('party_bomb', s.level, m.compose(at.setY(at.y + 0.22), spin, one.clone().multiplyScalar(beat * pop)), draw)
        if (Math.random() < dt * 40) fx.spark({ x: at.x, y: at.y + 0.38, z: at.z })
      } else if (g.kind === 'turret') {
        pool.add('turret:base', s.level, m.compose(at, new THREE.Quaternion(), one.clone().multiplyScalar(pop)), draw)
        const back = 0.09 * s.recoil, h = this.head
        const head = new THREE.Vector3(at.x + Math.sin(g.yaw) * back, at.y + h.y * pop, at.z + Math.cos(g.yaw) * back)
        pool.add('turret:head', s.level, m.compose(head, spin.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), s.jolt * 0.25)), one.clone().multiplyScalar(pop)), draw)
        if (g.left < 3 && Math.random() < dt * 8) fx.dust({ x: at.x, y: at.y + 0.9, z: at.z }, 1)
      } else if (g.kind === 'shield') {
        const shake = Math.sin(time * 70) * 0.05 * s.jolt
        // Your own side's wall is seen through: it stands right in front of your face.
        const ours = g.owner === selfId || (g.team !== 0 && g.team === view.players.find((p) => p.id === selfId)?.team)
        pool.add('shield', s.level, m.compose(at.setX(at.x + shake), spin, new THREE.Vector3(1.5, 1.18 * pop * (g.left < 1 ? 0.3 + g.left * 0.7 : 1), 1)), { ...draw, solid: ours ? 0.3 : 1 })
      } else {
        pool.add('heal_ring', s.level, m.compose(at, spin, new THREE.Vector3(HEAL_RING.radius * pop, 1.5, HEAL_RING.radius * pop)), draw)
        const reach = HEAL_RING.radius * 2 * pop, low = { at: at.clone().setY(at.y + 0.08), flat: true, colour: 0x63dca3 } as const
        fx.signs.add({ ...low, shape: 'ring', size: reach, thick: 0.03, alpha: 0.8 })
        fx.signs.add({ ...low, shape: 'glow', size: reach * 1.05, alpha: 0.42 })
        if (!calm) fx.signs.add({ ...low, shape: 'ring', size: reach * ((time * 0.6) % 1), thick: 0.05, alpha: 0.6 * (1 - ((time * 0.6) % 1)) })
        s.drip += dt * 9
        for (; s.drip > 1; s.drip--) {
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * HEAL_RING.radius
          fx.heal({ x: at.x + Math.cos(a) * r, y: at.y + 0.2, z: at.z + Math.sin(a) * r })
        }
      }
    }
    for (const id of this.seen.keys()) if (!view.gadgets.some((g) => g.id === id)) this.seen.delete(id)
  }
}
