// What big walls hide. A convex wall hides a box completely when it hides all eight corners, so nothing visible is ever left out.
import * as THREE from 'three'
import type { Box, MapDef, Vec3 } from '../../shared/types.ts'

/** Walls looked at per frame, the least face that makes one worth it in square metres, and how far off they count. */
const MOST = 16, FACE = 7, REACH = 90
/** Models are a little slimmer than their solids here and there. */
const SLACK = 0.12

const facing = ({ min, max }: Box, x: number, y: number, z: number) => {
  const w = max.x - min.x, h = max.y - min.y, d = max.z - min.z
  // Only the faces turned to the eye hide anything.
  return (x < min.x || x > max.x ? h * d : 0) + (y < min.y || y > max.y ? w * d : 0) + (z < min.z || z > max.z ? w * h : 0)
}

export class Occluders {
  private big: Box[]
  private now: Box[] = []
  private eye: Vec3 = { x: 0, y: 0, z: 0 }
  private turn = 0
  constructor(map: MapDef) {
    this.big = map.boxes.filter(({ min, max }) => {
      const s = [max.x - min.x, max.y - min.y, max.z - min.z].sort((a, b) => b - a)
      return s[0] * s[1] >= FACE && s[1] > 1.4
    }).map(({ min, max }) => {
      // Pulled in from its rims, but never to nothing.
      const cut = (a: number, b: number) => Math.min(SLACK, (b - a) * 0.4), x = cut(min.x, max.x), y = cut(min.y, max.y), z = cut(min.z, max.z)
      return { min: { x: min.x + x, y: min.y + y, z: min.z + z }, max: { x: max.x - x, y: max.y - y, z: max.z - z } }
    })
  }

  /** Call once a frame, before asking. */
  look(eye: Vec3, frustum: THREE.Frustum) {
    this.eye = { x: eye.x, y: eye.y, z: eye.z }
    // Which walls matter changes slowly; what they hide is worked out afresh every frame.
    if (this.turn++ % 5) return
    const box = new THREE.Box3(), rank: { b: Box; score: number }[] = []
    for (const b of this.big) {
      const dx = Math.max(b.min.x - eye.x, 0, eye.x - b.max.x), dy = Math.max(b.min.y - eye.y, 0, eye.y - b.max.y), dz = Math.max(b.min.z - eye.z, 0, eye.z - b.max.z), far = Math.hypot(dx, dy, dz)
      if (far > REACH || far < 1e-3) continue
      box.min.set(b.min.x, b.min.y, b.min.z)
      box.max.set(b.max.x, b.max.y, b.max.z)
      if (frustum.intersectsBox(box)) rank.push({ b, score: facing(b, eye.x, eye.y, eye.z) / (far * far + 9) })
    }
    this.now = rank.sort((a, b) => b.score - a.score).slice(0, MOST).map((r) => r.b)
  }

  hides({ min, max }: THREE.Box3): boolean {
    next: for (const b of this.now) {
      for (let k = 0; k < 8; k++) if (!this.covers(b, k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z)) continue next
      return true
    }
    return false
  }

  /** Whether the line from the eye to this point goes in and out of the wall. */
  private covers({ min, max }: Box, x: number, y: number, z: number): boolean {
    const { eye } = this
    let from = 0, to = 1
    for (let k = 0; k < 3; k++) {
      const e = k ? k > 1 ? eye.z : eye.y : eye.x, lo = k ? k > 1 ? min.z : min.y : min.x, hi = k ? k > 1 ? max.z : max.y : max.x, d = (k ? k > 1 ? z : y : x) - e
      if (Math.abs(d) < 1e-9) { if (e < lo || e > hi) return false; continue }
      const a = (lo - e) / d, b = (hi - e) / d
      from = Math.max(from, Math.min(a, b))
      to = Math.min(to, Math.max(a, b))
      if (from > to) return false
    }
    // From inside a wall everything would seem hidden.
    return from > 0
  }
}
