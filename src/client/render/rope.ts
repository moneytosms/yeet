// Grapple ropes: shot out from the hand, wobbling, then pulled tight, and reeled in on release.
import * as THREE from 'three'
import type { Vec3 } from '../../shared/types.ts'
import type { Level } from './lod.ts'
import type { Pool } from './pool.ts'

const ROPES = 10, PARTS = 22, OUT = 0.11, BACK = 0.16, WOBBLE = 0.42
const FORWARD = new THREE.Vector3(0, 0, -1)

interface Rope { hook: THREE.Vector3; out: number; back: number; age: number }

export class Ropes {
  private ropes = new Map<number, Rope>()
  private mesh: THREE.InstancedMesh
  private n = 0
  private o = new THREE.Object3D()
  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshLambertMaterial({ color: 0xe9c48f, emissive: 0x4a3018 })
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, ROPES * PARTS)
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }
  begin() { this.n = 0 }

  /** Draws the rope of one player from the hand. hook is null once it has let go. */
  update(id: number, hand: THREE.Vector3, hook: Vec3 | null, camera: THREE.Camera, dt: number, pool: Pool, level: Level) {
    let r = this.ropes.get(id)
    if (hook) {
      // A new throw, also when the last one is still being reeled in.
      if (!r || r.back > 0 || r.hook.distanceToSquared(hook as THREE.Vector3) > 0.25) this.ropes.set(id, (r = { hook: new THREE.Vector3(), out: 0, back: 0, age: 0 }))
      r.hook.set(hook.x, hook.y, hook.z)
      r.out = Math.min(1, r.out + dt / OUT)
      r.age += dt
    } else if (r) {
      r.back += dt / BACK
      if (r.back >= 1) { this.ropes.delete(id); return }
    }
    if (!r) return
    const reach = r.out * (1 - r.back), tip = hand.clone().lerp(r.hook, reach)
    const dir = tip.clone().sub(hand), len = dir.length()
    if (len < 0.05) return
    dir.divideScalar(len)
    const side = new THREE.Vector3(-dir.z, 0, dir.x)
    if (side.lengthSq() < 0.01) side.set(1, 0, 0)
    side.normalize()
    const up = new THREE.Vector3().crossVectors(side, dir)
    const loose = Math.max(0, 1 - r.age / WOBBLE) ** 1.5 + r.back * 0.7, amp = Math.min(0.9, len * 0.06) * loose
    const at = (t: number, out: THREE.Vector3) => {
      const swell = Math.sin(t * Math.PI) * amp, turn = t * len * 1.1 - r.age * 38
      return out.copy(hand).lerp(tip, t).addScaledVector(side, Math.sin(turn) * swell).addScaledVector(up, Math.cos(turn * 0.8) * swell)
    }
    const parts = loose > 0 ? PARTS : 3, a = at(0, new THREE.Vector3()), b = new THREE.Vector3(), { o } = this
    for (let i = 0; i < parts && this.n < ROPES * PARTS; i++) {
      at((i + 1) / parts, b)
      o.position.copy(a).lerp(b, 0.5)
      o.lookAt(b)
      // Never thinner than a pixel or two, however far away.
      const thick = Math.max(0.045, camera.position.distanceTo(o.position) * 0.0022)
      o.scale.set(thick, thick, a.distanceTo(b) * 1.02)
      o.updateMatrix()
      this.mesh.setMatrixAt(this.n++, o.matrix)
      a.copy(b)
    }
    // Its claws, not its eye, sit where it bit.
    o.position.copy(tip).addScaledVector(dir, -0.6)
    o.quaternion.setFromUnitVectors(FORWARD, dir)
    o.scale.setScalar(1.3)
    o.updateMatrix()
    pool.add('hook', level, o.matrix)
  }

  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    this.mesh.instanceMatrix.needsUpdate = true
  }
  clear() { this.ropes.clear() }
}
