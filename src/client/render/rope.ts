// Grapple ropes: shot out from the hand, wobbling, then hanging slack or pulled tight, and reeled in on release.
// Also the mark on whatever the next throw would grab.
import * as THREE from 'three'
import { hookTarget } from '../../shared/anchor.ts'
import type { MapDef, Player, Snapshot, Vec3 } from '../../shared/types.ts'
import type { Level } from './lod.ts'
import type { Pool } from './pool.ts'

const ROPES = 10, PARTS = 22, OUT = 0.1, BACK = 0.16, WOBBLE = 0.38
const FORWARD = new THREE.Vector3(0, 0, -1)
const MARK = { swing: 0xfff1d6, zip: 0xfff1d6, tug: 0xf2a65a }

/** `load` is 0 for slack and 1 for tight. */
interface Rope { hook: THREE.Vector3; out: number; back: number; age: number; load: number }

export class Ropes {
  private ropes = new Map<number, Rope>()
  private mesh: THREE.InstancedMesh
  private n = 0
  private o = new THREE.Object3D()
  /** A ring where a swing would hang, a diamond where a zip would land. */
  private ring: THREE.Mesh
  private diamond: THREE.Mesh
  private aim: { at: THREE.Vector3; kind: keyof typeof MARK } | null = null
  private looks = 0
  private shown = 0
  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshLambertMaterial({ color: 0xe9c48f, emissive: 0x4a3018 })
    const strand = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true).rotateX(Math.PI / 2)
    this.mesh = new THREE.InstancedMesh(strand, mat, ROPES * PARTS)
    this.mesh.frustumCulled = false
    const mark = (sides: number, inner: number) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(inner, 1, sides), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }))
      m.renderOrder = 20
      m.visible = false
      return m
    }
    this.ring = mark(28, 0.72)
    this.diamond = mark(4, 0.6)
    scene.add(this.mesh, this.ring, this.diamond)
  }
  begin() { this.n = 0 }

  /** Marks what the hook would grab for this player, or nothing when it is not ready. */
  mark(p: Player | undefined, view: Snapshot, map: MapDef, yaw: number, pitch: number, camera: THREE.Camera, dt: number, on: boolean) {
    const ready = on && !!p && p.alive && p.vehicle === null && !p.hook && p.hookWait <= 0.05 && view.phase === 'playing'
    if (!ready) this.aim = null
    else if (this.looks++ % 4 === 0) {
      const t = hookTarget(map, { ...p!, yaw, pitch }, view)
      if (!t) this.aim = null
      else if (this.aim) { this.aim.kind = t.kind; this.aim.at.copy(t.pos as THREE.Vector3) }
      else { this.aim = { kind: t.kind, at: new THREE.Vector3(t.pos.x, t.pos.y, t.pos.z) }; this.shown = 0 }
    }
    this.ring.visible = this.diamond.visible = false
    if (!this.aim) return
    this.shown = Math.min(1, this.shown + dt * 7)
    const m = this.aim.kind === 'swing' ? this.ring : this.diamond, mat = m.material as THREE.MeshBasicMaterial
    m.visible = true
    m.position.copy(this.aim.at)
    m.quaternion.copy(camera.quaternion)
    // The same size on the screen at any distance, closing in as it appears.
    m.scale.setScalar(camera.position.distanceTo(m.position) * 0.02 / camera.projectionMatrix.elements[5] * (2 - this.shown))
    mat.color.setHex(MARK[this.aim.kind])
    mat.opacity = this.shown * 0.9
  }

  /** Draws the rope of one player from the hand. hook is null once it has let go. `speed` is how fast its owner flies. */
  update(id: number, hand: THREE.Vector3, hook: Vec3 | null, camera: THREE.Camera, dt: number, pool: Pool, level: Level, speed = 0) {
    let r = this.ropes.get(id)
    if (hook) {
      // A new throw, also when the last one is still being reeled in. What is pulled over moves less than this in a frame.
      if (!r || r.back > 0 || r.hook.distanceToSquared(hook as THREE.Vector3) > 2.5) this.ropes.set(id, (r = { hook: new THREE.Vector3(), out: 0, back: 0, age: 0, load: 0 }))
      r.hook.set(hook.x, hook.y, hook.z)
      r.out = Math.min(1, r.out + dt / OUT)
      r.age += dt
      r.load += (Math.min(1, speed / 13) - r.load) * (1 - Math.exp(-9 * dt))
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
    // Hangs a little until it is loaded, then hums.
    const sag = len * 0.045 * (1 - r.load) * r.out, hum = r.load * 0.014 * Math.sin(r.age * 90)
    const at = (t: number, out: THREE.Vector3) => {
      const belly = Math.sin(t * Math.PI), swell = belly * amp, turn = t * len * 1.1 - r.age * 38
      out.copy(hand).lerp(tip, t).addScaledVector(side, Math.sin(turn) * swell + belly * hum).addScaledVector(up, Math.cos(turn * 0.8) * swell)
      out.y -= belly * sag
      return out
    }
    const parts = loose > 0 ? PARTS : 10, a = at(0, new THREE.Vector3()), b = new THREE.Vector3(), { o } = this
    for (let i = 0; i < parts && this.n < ROPES * PARTS; i++) {
      at((i + 1) / parts, b)
      o.position.copy(a).lerp(b, 0.5)
      o.lookAt(b)
      // Slim beside the eye, and never thinner than a pixel or two, however far away.
      const away = camera.position.distanceTo(o.position), thick = Math.max(Math.min(0.05, 0.01 + away * 0.014), away * 0.0024)
      o.scale.set(thick, thick, a.distanceTo(b) * 1.03)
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
  clear() { this.ropes.clear(); this.aim = null }
}
