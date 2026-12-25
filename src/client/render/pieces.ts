// What players build, drawn as party stage scenery: framed flats, decks and ramps in the map's own materials, with the
// builder's colour on the bunting. One batch draws them all, a second mesh and its outline are the ghost of the next one.
import * as THREE from 'three'
import { cracks, FLOOR, type Plan } from '../../shared/build.ts'
import { BUILD } from '../../shared/constants.ts'
import type { MapDef, MapId, Piece, PieceKind, Vec3 } from '../../shared/types.ts'
import { colourOf } from './actors.ts'
import type { Effects } from './effects.ts'
import { paintMaterial } from './pool.ts'

const G = BUILD.grid, H = G / 2
/** Beyond this the simple shapes do, m: on high, and below it. Cracks are always worth seeing. */
const FAR = 20, FAR_CRACKED = 12, FAR_LOW = 7
const KINDS: PieceKind[] = ['wall', 'floor', 'ramp']

/** Frame, two boards, and what the cracks show. All from the map's own buildings. */
const SETS: Record<MapId, [number, number, number, number]> = {
  island: [0x8a6a4b, 0xf1e6d0, 0xe3d2b3, 0x4a3727],
  volcano: [0x3f4443, 0x8b8279, 0x776f67, 0x1f1c1a],
  canyon: [0x7b5540, 0xd9b08a, 0xc99a72, 0x4f3122],
  city: [0x4c5452, 0xb9bbb1, 0xa3a69d, 0x262a29],
}
const BULB = 0xffdf9e

interface Paint { team?: boolean; glow?: boolean; bevel?: number; at?: THREE.Matrix4 }
/** Collects flat-shaded faces. */
class Shape {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private mask: number[] = []
  /** A flat outline, wound so that it looks away from `inside`. */
  face(points: THREE.Vector3[], colour: number, inside: THREE.Vector3 | null, { team, glow }: Paint = {}) {
    const n = new THREE.Vector3().subVectors(points[1], points[0]).cross(new THREE.Vector3().subVectors(points[2], points[0])).normalize()
    if (inside && n.dot(new THREE.Vector3().subVectors(points[0], inside)) < 0) { points = [...points].reverse(); n.negate() }
    const c = new THREE.Color(colour)
    for (let i = 1; i < points.length - 1; i++) for (const p of [points[0], points[i], points[i + 1]]) {
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.mask.push(team ? 1 : 0, glow ? 1 : 0)
    }
  }
  /** A block with its edges taken off. */
  block(x: number, y: number, z: number, w: number, h: number, d: number, colour: number, paint: Paint = {}) {
    const half = [w / 2, h / 2, d / 2], b = paint.bevel ?? 0, mid = new THREE.Vector3(x, y, z), S = [-1, 1]
    const v = (c: number[]) => { const p = new THREE.Vector3(x + c[0], y + c[1], z + c[2]); return paint.at ? p.applyMatrix4(paint.at) : p }
    if (paint.at) mid.applyMatrix4(paint.at)
    for (let a = 0; a < 3; a++) {
      const i = (a + 1) % 3, j = (a + 2) % 3
      const at = (on: number[]) => { const c = [0, 0, 0]; c[a] = on[0]; c[i] = on[1]; c[j] = on[2]; return v(c) }
      for (const s of S) {
        this.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => at([s * half[a], p * (half[i] - b), q * (half[j] - b)])), colour, mid, paint)
        if (!b) continue
        // The edge between this face and the next axis.
        for (const t of S) this.face([[1, -1, 0], [1, 1, 0], [0, 1, 1], [0, -1, 1]].map(([on, q, over]) => at([s * (half[a] - (on ? 0 : b)), t * (half[i] - (over ? 0 : b)), q * (half[j] - b)])), colour, mid, paint)
      }
    }
    if (b) for (const s of S) for (const t of S) for (const u of S)
      this.face([v([s * half[0], t * (half[1] - b), u * (half[2] - b)]), v([s * (half[0] - b), t * half[1], u * (half[2] - b)]), v([s * (half[0] - b), t * (half[1] - b), u * half[2]])], colour, mid, paint)
  }
  /** Jagged cracks running out from a point, on the plane `at` puts z = 0 on. */
  crack(seed: number, x: number, y: number, size: number, colour: number, at: THREE.Matrix4) {
    let r = seed * 7919 + 13
    const rand = () => (r = (r * 48271) % 2147483647) / 2147483647
    const rays = 6 + (seed % 2)
    for (let k = 0; k < rays; k++) {
      let a = (k / rays) * Math.PI * 2 + rand(), px = x, py = y, wide = 0.021 * size
      for (let s = 0; s < 3; s++) {
        const len = (0.2 + rand() * 0.25) * size, nx = px + Math.cos(a) * len, ny = py + Math.sin(a) * len, next = s === 2 ? 0.003 : wide * 0.6, ox = -Math.sin(a), oy = Math.cos(a)
        const inside = (v: number, most: number) => Math.max(-most, Math.min(most, v))
        const p = (u: number, w: number) => new THREE.Vector3(inside(u, 1.3), inside(w, 1.3), 0).applyMatrix4(at)
        const back = new THREE.Vector3(0, 0, -1).applyMatrix4(at)
        this.face([p(px - ox * wide, py - oy * wide), p(px + ox * wide, py + oy * wide), p(nx + ox * next, ny + oy * next), p(nx - ox * next, ny - oy * next)], colour, back)
        px = nx; py = ny; wide = next; a += (rand() - 0.5) * 1.5
      }
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('mask', new THREE.Uint8BufferAttribute(this.mask, 2))
    g.setIndex(Array.from({ length: n }, (_, i) => i))
    return g
  }
}

const move = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))
/** Knocks a board out of line, more the worse the damage. */
const askew = (n: number, stage: number) => (stage < 2 ? 0 : (stage - 1) * 0.022 * (n % 2 ? 1 : -1) * (n % 3 ? 1 : 1.7))
/** Places for the three stages of cracks, across and up. */
const SPOTS = [[-0.45, 0.35, 1.5], [0.6, -0.5, 1.7], [0.35, 0.75, 1.6]]

/** `stage` 0 to 3 is how broken it is; `far` leaves out what cannot be seen from there. */
function build(kind: PieceKind, stage: number, far: boolean, [frame, a, b, dark]: [number, number, number, number]): THREE.BufferGeometry {
  const s = new Shape(), bevel = far ? 0 : 0.03, boards = far ? 1 : 5
  const crack = (planes: THREE.Matrix4[]) => { for (let n = 0; n < stage; n++) planes.forEach((m, k) => s.crack(n * 3 + k + 1, SPOTS[n][0] * (k ? -1 : 1), SPOTS[n][1], SPOTS[n][2], dark, m)) }
  if (kind === 'wall') {
    for (const x of [-1.39, 1.39]) s.block(x, H, 0, 0.22, G, 0.3, frame, { bevel })
    s.block(0, G - 0.12, 0, 2.6, 0.22, 0.26, frame, { bevel })
    s.block(0, 0.12, 0, 2.6, 0.22, 0.26, frame)
    const w = 2.58 / boards
    for (let n = 0; n < boards; n++) s.block(0, 0, 0, w - 0.012, 2.58, 0.15, n % 2 ? a : b, { bevel: far ? 0 : 0.018, at: move(-1.29 + w * (n + 0.5), H, 0, 0, 0, askew(n, stage)) })
    s.block(0, H, 0, 2.58, 2.58, 0.05, dark)
    // Bunting in the builder's colour under the top rail, on both sides, and bulbs along the rail.
    for (const z of [-0.1, 0.1]) {
      if (far) s.block(0, 2.58, z, 2.5, 0.26, 0.02, 0xffffff, { team: true })
      else for (let n = 0; n < 6; n++) {
        const x = -1.25 + n * 0.5, back = new THREE.Vector3(x + 0.2, 2.6, 0)
        s.face([new THREE.Vector3(x - 0.02, 2.78, z), new THREE.Vector3(x + 0.52 - 0.02, 2.78, z), new THREE.Vector3(x + 0.24, 2.32, z * 1.25)], n % 2 ? 0xffffff : 0xd8d2c6, back, { team: true })
      }
    }
    if (!far) for (const z of [-0.14, 0.14]) for (let n = 0; n < 5; n++) s.block(0, 0, 0, 0.1, 0.1, 0.06, BULB, { glow: true, at: move(-1.04 + n * 0.52, G - 0.12, z, 0, 0, Math.PI / 4) })
    crack([move(0, H, 0.081), move(0, H, -0.081, 0, Math.PI)])
  } else if (kind === 'floor') {
    const w = 2.8 / boards
    for (let n = 0; n < boards; n++) s.block(0, 0, 0, w - 0.012, 0.12, 2.8, n % 2 ? a : b, { bevel: far ? 0 : 0.018, at: move(-1.4 + w * (n + 0.5), FLOOR - 0.06, 0, 0, askew(n, stage) * 0.7) })
    // A coloured lip all round, and bearers underneath.
    for (const d of [-1.45, 1.45]) {
      s.block(d, FLOOR / 2, 0, 0.1, FLOOR, G, 0xffffff, { team: true, bevel })
      s.block(0, FLOOR / 2, d, 2.8, FLOOR, 0.1, 0xffffff, { team: true, bevel })
    }
    if (!far) for (const z of [-0.8, 0.8]) s.block(0, 0.04, z, 2.8, 0.08, 0.2, frame)
    crack([move(0, FLOOR + 0.004, 0, -Math.PI / 2), move(0, 0.074, 0, Math.PI / 2)])
  } else {
    // From the toe at z = 1.5 up to the back at z = -1.5; the feet of a walker are on this line.
    const long = Math.hypot(2.825, 2.825), slope = move(0, 0.175 + 2.825 / 2, H - 2.825 / 2, Math.PI / 4), w = 2.7 / boards
    for (let n = 0; n < boards; n++) s.block(0, 0, 0, w - 0.012, 0.12, long, n % 2 ? a : b, { bevel: far ? 0 : 0.018, at: slope.clone().multiply(move(-1.35 + w * (n + 0.5), -0.06, 0, 0, askew(n, stage) * 0.25)) })
    s.block(0, 0, 0, 2.7, 0.02, long, dark, { at: slope.clone().multiply(move(0, -0.13, 0)) })
    s.block(0, 2.94, -1.42, 2.7, 0.12, 0.17, frame, { bevel })
    for (const x of [-1.42, 1.42]) {
      s.block(x, -0.05, 0, 0.16, 0.24, long + 0.1, 0xffffff, { team: true, bevel, at: slope })
      // Closed sides, a little further in.
      const side = (z: number, y: number) => new THREE.Vector3(x * 0.96, y, z)
      s.face([side(1.5, 0), side(1.5, 0.12), side(-1.3, 2.9), side(-1.5, 2.9), side(-1.5, 0)], b, new THREE.Vector3())
      s.block(x, H, -1.4, 0.16, G, 0.2, frame, { bevel })
      if (!far) s.block(x, 0.08, 0, 0.14, 0.16, 2.9, frame)
    }
    s.face([new THREE.Vector3(-1.4, 0, -1.47), new THREE.Vector3(1.4, 0, -1.47), new THREE.Vector3(1.4, 2.95, -1.47), new THREE.Vector3(-1.4, 2.95, -1.47)], a, new THREE.Vector3())
    // Cleats to run up.
    if (!far) for (let n = 0; n < 4; n++) s.block(0, 0.015, -1.4 + n * 0.93, 2.2, 0.05, 0.09, frame, { at: slope })
    crack([slope.clone().multiply(move(0, 0.004, 0, -Math.PI / 2)), move(0, H, -1.475, 0, Math.PI)])
  }
  return s.geometry()
}

/** The plain outline of a piece, for the ghost. */
function outline(kind: PieceKind): THREE.BufferGeometry {
  if (kind === 'wall') return new THREE.BoxGeometry(G, G, 0.3).translate(0, H, 0)
  if (kind === 'floor') return new THREE.BoxGeometry(G, FLOOR, G).translate(0, FLOOR / 2, 0)
  const side = new THREE.Shape([[-H, 0], [H, 0], [H, 0.175], [-H + 0.175, G], [-H, G]].map(([z, y]) => new THREE.Vector2(-z, y)))
  return new THREE.ExtrudeGeometry(side, { depth: G, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-H, 0, 0)
}

const YES = new THREE.Color(0x58e08a), NO = new THREE.Color(0xff5038)
const UP = new THREE.Vector3(0, 1, 0)
/** Overshoots, then settles: 0 to 1 over a third of a second. */
const spring = (t: number) => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(t * 11) * (1 - t))
const POP = 0.34, FALL = 0.75

interface Shown { piece: Piece; age: number; stage: number; jolt: number }
interface Falling { piece: Piece; stage: number; age: number; turn: number }
/** The same piece before and after the server has given it its number. */
const keyOf = (p: Piece) => `${p.kind}${p.rot}${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)}`

export class Pieces {
  private batch: THREE.BatchedMesh
  private ids = new Map<string, number>()
  private room = BUILD.total + 24
  private used = 0
  private shown = new Map<string, Shown>()
  private falling: Falling[] = []
  private started = false
  private boards: number
  private shapes = new Map<PieceKind, { solid: THREE.BufferGeometry; lines: THREE.BufferGeometry }>()
  private ghost: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private rim: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>
  private aimed = ''
  private time = 0

  constructor(scene: THREE.Scene, map: MapDef) {
    const set = SETS[map.id], geos = new Map<string, THREE.BufferGeometry>()
    this.boards = set[2]
    for (const k of KINDS) {
      for (let n = 0; n < 4; n++) geos.set(k + n, build(k, n, false, set))
      geos.set(k + 'far', build(k, 0, true, set))
      const solid = outline(k)
      this.shapes.set(k, { solid, lines: new THREE.EdgesGeometry(solid, 20) })
    }
    let size = 0
    for (const g of geos.values()) size += g.index!.count
    this.batch = new THREE.BatchedMesh(this.room, size, size, paintMaterial())
    for (const [key, g] of geos) { this.ids.set(key, this.batch.addGeometry(g)); g.dispose() }
    for (let i = 0; i < this.room; i++) {
      this.batch.addInstance(0)
      this.batch.setVisibleAt(i, false)
      this.batch.setColorAt(i, new THREE.Color(1, 1, 1))
    }
    // The bounding sphere of the whole batch would have to follow every change.
    this.batch.frustumCulled = false
    this.batch.sortObjects = false
    this.batch.castShadow = this.batch.receiveShadow = true
    const { solid, lines } = this.shapes.get('wall')!
    this.ghost = new THREE.Mesh(solid, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false, fog: false }))
    this.rim = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.95, toneMapped: false, fog: false }))
    for (const m of [this.ghost, this.rim]) { m.renderOrder = 10; m.visible = false }
    this.batch.visible = false
    scene.add(this.batch, this.ghost, this.rim)
  }

  private put(kind: PieceKind, look: string, matrix: THREE.Matrix4, colour: THREE.Color) {
    if (this.used >= this.room) return
    const i = this.used++
    this.batch.setGeometryIdAt(i, this.ids.get(kind + look)!)
    this.batch.setMatrixAt(i, matrix)
    this.batch.setColorAt(i, colour)
    this.batch.setVisibleAt(i, true)
  }

  /** `plan` is where the next piece would go. */
  update(pieces: Piece[], plan: Plan | null, dt: number, eye: Vec3, fine: boolean, fx: Effects) {
    this.time += dt
    const before = this.used, now = new Set<string>(), m = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3()
    let puffs = 0
    this.used = 0
    for (const p of pieces) {
      const key = keyOf(p), stage = cracks(p.hp)
      now.add(key)
      let s = this.shown.get(key)
      if (!s) {
        // Whatever stood before we came does not jump.
        this.shown.set(key, (s = { piece: p, age: this.started ? 0 : POP, stage, jolt: 0 }))
        if (this.started && puffs++ < 4) {
          fx.land({ x: p.pos.x, y: p.pos.y, z: p.pos.z }, 0.6)
          fx.show({ shape: 'ring', at: new THREE.Vector3(p.pos.x, p.pos.y + 0.08, p.pos.z), colour: 0xfff3cf, alpha: 0.7, thick: 0.1, flat: true }, 1.2, 4.2, 0.26)
        }
      }
      if (stage > s.stage) { s.jolt = 1; if (puffs++ < 4) fx.poof({ x: p.pos.x, y: p.pos.y + 0.6, z: p.pos.z }, this.boards, 5) }
      s.piece = p
      s.stage = stage
      s.age += dt
      s.jolt = Math.max(0, s.jolt - dt * 5)
      const up = spring(s.age / POP), wide = 0.86 + 0.14 * up
      at.set(p.pos.x, p.pos.y, p.pos.z)
      const away = at.distanceTo(eye as THREE.Vector3)
      turn.setFromAxisAngle(UP, (p.rot * Math.PI) / 2 + Math.sin(this.time * 70) * 0.025 * s.jolt)
      this.put(p.kind, away > (fine ? FAR : stage ? FAR_CRACKED : FAR_LOW) ? 'far' : String(stage), m.compose(at, turn, size.set(wide, Math.max(0.05, up), wide)), colourOf({ id: p.owner, team: p.team }))
    }
    for (const [key, s] of this.shown) {
      if (now.has(key)) continue
      this.shown.delete(key)
      if (this.falling.length < 24) this.falling.push({ piece: s.piece, stage: Math.max(2, s.stage), age: 0, turn: (s.piece.pos.x + s.piece.pos.z) % 2 > 0.5 ? 1 : -1 })
      if (puffs++ < 5) {
        const { x, y, z } = s.piece.pos
        fx.poof({ x, y, z }, this.boards, 14)
        fx.bite({ x, y: y + 1, z })
      }
    }
    // Falls over, sinks and is gone.
    this.falling = this.falling.filter((f) => (f.age += dt) < FALL)
    for (const f of this.falling) {
      const { pos, rot, kind, owner, team } = f.piece, t = f.age / FALL
      at.set(pos.x, pos.y - 2.2 * t * t, pos.z)
      turn.setFromAxisAngle(UP, (rot * Math.PI) / 2).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(f.turn * t * t * 1.5, 0, f.turn * t * 0.25)))
      this.put(kind, String(f.stage), m.compose(at, turn, size.setScalar(1 - t * t * t)), colourOf({ id: owner, team }))
    }
    for (let i = this.used; i < before; i++) this.batch.setVisibleAt(i, false)
    this.batch.visible = this.used > 0
    this.started = true
    this.aim(plan, dt)
  }

  private aim(plan: Plan | null, dt: number) {
    // Where one stands already there is nothing to show.
    const on = !!plan && plan.why !== 'Already built'
    this.ghost.visible = this.rim.visible = on
    if (!on) { this.aimed = ''; return }
    const { solid, lines } = this.shapes.get(plan.kind)!, { x, y, z } = plan.pos, fresh = this.aimed !== plan.kind
    this.ghost.geometry = solid
    this.rim.geometry = lines
    this.aimed = plan.kind
    this.ghost.position.lerp(new THREE.Vector3(x, y, z), fresh ? 1 : 1 - Math.exp(-32 * dt))
    this.ghost.rotation.y = (plan.rot * Math.PI) / 2
    // A hair bigger, so it does not flicker against what it touches.
    this.ghost.scale.setScalar(1.004)
    this.ghost.material.opacity = 0.27 + Math.sin(this.time * 6) * 0.05
    this.rim.position.copy(this.ghost.position)
    this.rim.rotation.copy(this.ghost.rotation)
    for (const mat of [this.ghost.material, this.rim.material]) mat.color.copy(plan.why ? NO : YES)
  }

  /** Has the graphics card see every part once, behind the loading screen. */
  warm(p: Vec3) {
    const at = new THREE.Matrix4().setPosition(p.x, p.y, p.z)
    this.used = 0
    for (const k of KINDS) this.put(k, '0', at, YES)
    this.batch.visible = this.ghost.visible = this.rim.visible = true
    this.ghost.position.set(p.x, p.y, p.z)
  }

  dispose() {
    for (const o of [this.batch, this.ghost, this.rim]) { o.removeFromParent(); (o.material as THREE.Material).dispose() }
    this.batch.dispose()
    for (const s of this.shapes.values()) { s.solid.dispose(); s.lines.dispose() }
  }
}
