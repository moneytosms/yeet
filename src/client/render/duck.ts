// Smooth, glossy giant rubber duck, parachute canopy, instanced inflatable arena barrier, and map-matched goals.
// Kept strictly within <= 12 draw calls total by merging static geometries with vertex colours and instancing barriers.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BARRIER_HEIGHT, CORNER_RADIUS, GOAL_DEPTH, PITCH_LENGTH, PITCH_WIDTH, pitchForward, pitchRight } from '../../shared/pitches.ts'
import type { Goal, MapDef, Snapshot, Vec3 } from '../../shared/types.ts'
import { TEAM_COLOURS } from './actors.ts'
import { release } from './world.ts'

const PARACHUTE_COLORS = [0xf6eedd, 0xb0502f, 0xf6eedd, 0x3c7871]

/** Converts a geometry into a non-indexed, vertex-coloured, transformed clone ready for merging. */
function paintPart(
  geo: THREE.BufferGeometry,
  color: number | THREE.Color,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  geo.dispose()
  if (!g.attributes.normal) g.computeVertexNormals()
  // Strip attributes that could differ between primitive types.
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
  }
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale),
  )
  g.applyMatrix4(m)
  const c = color instanceof THREE.Color ? color : new THREE.Color(color)
  const count = g.attributes.position.count
  const cols = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r
    cols[i * 3 + 1] = c.g
    cols[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  return g
}

/** Merges transformed vertex-coloured geometries cleanly and frees the sources. */
function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  if (!merged) throw new Error('Failed to merge Duck ball geometry')
  return merged
}

/** 1 draw call: smooth glossy giant rubber duck (~4 m across, radius 2 m), faces -Z. */
function buildDuckMesh(): THREE.Mesh {
  const yellow = 0xf5dc68
  const yellowDark = 0xdab642
  const bill = 0xdd6a3f
  const eye = 0x1b1d1c
  const white = 0xfaf6ec
  const blush = 0xeb9274
  const parts: THREE.BufferGeometry[] = [
    // Plump bath-duck body + proud puffed breast + smooth rounded belly.
    paintPart(new THREE.SphereGeometry(1.55, 24, 18), yellow, [0, -0.35, 0.08], [0, 0, 0], [1.06, 0.8, 1.32]),
    paintPart(new THREE.SphereGeometry(1.12, 20, 14), yellow, [0, -0.05, -1.05], [0, 0, 0], [1.0, 0.9, 1.05]),
    paintPart(new THREE.SphereGeometry(1.42, 20, 12), yellowDark, [0, -1.08, 0.08], [0, 0, 0], [0.98, 0.34, 1.18]),
    // Upturned pointed tail.
    paintPart(new THREE.ConeGeometry(0.76, 1.45, 16), yellow, [0, 0.25, 1.92], [Math.PI * 0.3, 0, 0], [1.05, 1.0, 0.8]),
    // Rounded neck & big glossy head.
    paintPart(new THREE.CylinderGeometry(0.74, 0.92, 0.82, 20), yellow, [0, 0.65, -0.78], [0.08, 0, 0]),
    paintPart(new THREE.SphereGeometry(1.05, 24, 18), yellow, [0, 1.42, -0.82], [0, 0, 0], [1.03, 0.98, 1.06]),
    // Sculpted wide curved bill (upper + lower lip).
    paintPart(new THREE.SphereGeometry(0.56, 18, 12), bill, [0, 1.24, -1.9], [0.06, 0, 0], [1.22, 0.42, 1.25]),
    paintPart(new THREE.SphereGeometry(0.46, 16, 10), bill, [0, 1.03, -1.78], [0.22, 0, 0], [1.12, 0.3, 1.08]),
    // Proud head feather curl.
    paintPart(new THREE.ConeGeometry(0.22, 0.55, 10), yellow, [0, 2.45, -0.7], [0.52, 0, 0]),
  ]
  for (const s of [-1, 1]) {
    // Cheek blush ovals.
    parts.push(paintPart(new THREE.SphereGeometry(0.22, 10, 8), blush, [s * 0.86, 1.24, -1.34], [0, 0, 0], [0.45, 0.62, 1.05]))
    // Crisp glossy eyes with bright catchlights & proud determined eyebrows.
    parts.push(paintPart(new THREE.SphereGeometry(0.21, 14, 10), eye, [s * 0.56, 1.66, -1.67]))
    parts.push(paintPart(new THREE.SphereGeometry(0.072, 8, 6), white, [s * 0.52, 1.74, -1.85]))
    parts.push(paintPart(new THREE.SphereGeometry(0.036, 6, 6), white, [s * 0.61, 1.59, -1.85]))
    parts.push(paintPart(new THREE.CapsuleGeometry(0.075, 0.34, 6, 8), yellowDark, [s * 0.52, 1.98, -1.68], [0.18, s * 0.25, s * -1.18]))
    // Sculpted side wings tucked along the flanks.
    parts.push(paintPart(new THREE.SphereGeometry(0.88, 16, 12), yellow, [s * 1.48, -0.05, 0.22], [-0.08, s * 0.14, s * -0.18], [0.32, 0.68, 1.38]))
    parts.push(paintPart(new THREE.SphereGeometry(0.55, 12, 8), yellowDark, [s * 1.56, -0.17, 0.57], [-0.08, s * 0.14, s * -0.18], [0.28, 0.42, 1.05]))
  }
  const geo = mergeParts(parts)
  geo.scale(1.06, 1.06, 1.06)
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.16,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.09,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/** 1 draw call: striped parachute canopy, ropes and collar ring. */
function buildParachute(): THREE.Mesh {
  const radius = 3.6, height = 5.4
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2
    parts.push(paintPart(new THREE.SphereGeometry(radius, 4, 7, a0, Math.PI / 4, 0, Math.PI * 0.52), PARACHUTE_COLORS[i % PARACHUTE_COLORS.length], [0, height, 0]))
    const top = new THREE.Vector3(Math.cos(a0) * radius * 0.98, height - 0.12, Math.sin(a0) * radius * 0.98)
    const bot = new THREE.Vector3(Math.cos(a0) * 1.1, 0.5, Math.sin(a0) * 1.1)
    const len = top.distanceTo(bot)
    const mid = top.clone().add(bot).multiplyScalar(0.5)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bot).normalize())
    const e = new THREE.Euler().setFromQuaternion(q)
    parts.push(paintPart(new THREE.CylinderGeometry(0.035, 0.035, len, 5), 0xd9cbb0, [mid.x, mid.y, mid.z], [e.x, e.y, e.z]))
  }
  parts.push(paintPart(new THREE.TorusGeometry(1.12, 0.08, 6, 20), 0x3f4443, [0, 0.5, 0], [Math.PI / 2, 0, 0]))
  const mesh = new THREE.Mesh(mergeParts(parts), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  mesh.visible = false
  return mesh
}

/** Fine woven net material for one goal (ripples when scored upon). */
function netMaterial(tint: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: tint.clone().lerp(new THREE.Color(0xf6eedd), 0.72) }, uRipple: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `
      uniform float uRipple, uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float bulge = sin(uv.x * 3.14159) * sin(uv.y * 3.14159);
        p.z -= bulge * (0.15 + uRipple * 0.95 * sin(uTime * 18.0 + uv.x * 7.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 g = abs(fract(vUv * vec2(18.0, 9.0) - 0.5) - 0.5) / fwidth(vUv * vec2(18.0, 9.0));
        float line = 1.0 - min(min(g.x, g.y), 1.0);
        float border = max(smoothstep(0.03, 0.0, vUv.x), smoothstep(0.97, 1.0, vUv.x));
        border = max(border, max(smoothstep(0.04, 0.0, vUv.y), smoothstep(0.96, 1.0, vUv.y)));
        float alpha = clamp(line * 0.62 + border * 0.55, 0.0, 0.85);
        if (alpha < 0.06) discard;
        gl_FragColor = vec4(uColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

/** Colour harmonizing each goal frame with its map's look. */
function frameColour(map: MapDef): number {
  if (map.id === 'island') return 0xb7a58b
  if (map.id === 'volcano') return 0x454140
  if (map.id === 'canyon') return 0x865c40
  return 0x3b4244
}

/** Transforms a local geometry from goal space into world space. */
function toGoalWorld(g: Goal, geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(g.pos.x, g.pos.y, g.pos.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), g.yaw),
    new THREE.Vector3(1, 1, 1),
  )
  geo.applyMatrix4(m)
  return geo
}

/** Builds BOTH goals using only 5 draw calls total (frames, stripes/flags, goal lines, 2 nets). */
function buildGoalsBatch(map: MapDef, goals: [Goal, Goal]) {
  const frameCol = frameColour(map)
  const baseCol = map.id === 'canyon' ? 0xb27c62 : map.id === 'volcano' ? 0x524c48 : 0x5d635f
  const frameParts: THREE.BufferGeometry[] = []
  const stripeParts: THREE.BufferGeometry[] = []
  const lineParts: THREE.BufferGeometry[] = []
  const nets: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; ripple: number }[] = []

  const sink = 3.5, postR = 0.25, d = GOAL_DEPTH
  goals.forEach((g, idx) => {
    const teamCol = TEAM_COLOURS[idx + 1]
    const w = g.width, h = g.height, halfW = w / 2

    const gFrames: THREE.BufferGeometry[] = []
    const gStripes: THREE.BufferGeometry[] = []
    for (const s of [-1, 1]) {
      gFrames.push(paintPart(new THREE.CylinderGeometry(postR, postR * 1.15, h + sink, 12), frameCol, [s * halfW, (h - sink) / 2, 0]))
      gFrames.push(paintPart(new THREE.BoxGeometry(0.85, sink + 0.35, 0.85), baseCol, [s * halfW, -sink / 2 - 0.1, 0]))
      gFrames.push(paintPart(new THREE.CylinderGeometry(0.14, 0.16, h * 0.96 + sink, 8), frameCol, [s * halfW, (h * 0.96 - sink) / 2, d]))
      gFrames.push(paintPart(new THREE.CylinderGeometry(0.14, 0.14, d, 8), frameCol, [s * halfW, h - 0.1, d / 2], [Math.PI / 2, 0, 0]))
      gFrames.push(paintPart(new THREE.CylinderGeometry(0.12, 0.12, d, 8), baseCol, [s * halfW, 0.1, d / 2], [Math.PI / 2, 0, 0]))
      for (const sy of [1.4, 3.5, 5.6]) {
        gStripes.push(paintPart(new THREE.CylinderGeometry(postR * 1.12, postR * 1.12, 0.62, 12), teamCol, [s * halfW, sy, 0]))
      }
      if (!map.look.night) {
        gFrames.push(paintPart(new THREE.CylinderGeometry(0.05, 0.06, 1.4, 6), frameCol, [s * halfW, h + 0.7, 0]))
        gStripes.push(paintPart(new THREE.BoxGeometry(1.15, 0.56, 0.08), teamCol, [s * halfW + s * 0.55, h + 1.15, 0]))
      } else {
        gStripes.push(paintPart(new THREE.SphereGeometry(0.3, 10, 8), teamCol, [s * halfW, h + 0.25, 0]))
      }
    }
    gFrames.push(paintPart(new THREE.CylinderGeometry(postR, postR, w + postR * 2, 12), frameCol, [0, h, 0], [0, 0, Math.PI / 2]))
    gFrames.push(paintPart(new THREE.CylinderGeometry(0.14, 0.14, w, 8), frameCol, [0, h - 0.1, d], [0, 0, Math.PI / 2]))
    gStripes.push(paintPart(new THREE.BoxGeometry(w - 0.4, 0.48, 0.16), teamCol, [0, h + 0.36, -0.05]))

    frameParts.push(...gFrames.map(part => toGoalWorld(g, part)))
    stripeParts.push(...gStripes.map(part => toGoalWorld(g, part)))
    lineParts.push(toGoalWorld(g, paintPart(new THREE.PlaneGeometry(w, 0.48), 0xf6eedd, [0, 0.09, 0], [-Math.PI / 2, 0, 0])))

    // One merged rippling net per goal.
    const nMat = netMaterial(teamCol)
    const netGeo = mergeGeometries([
      new THREE.PlaneGeometry(w, h, 8, 5).translate(0, h / 2, d),
      new THREE.PlaneGeometry(w, d, 8, 3).rotateX(Math.PI / 2).translate(0, h, d / 2),
      new THREE.PlaneGeometry(d, h, 3, 5).rotateY(Math.PI / 2).translate(-halfW, h / 2, d / 2),
      new THREE.PlaneGeometry(d, h, 3, 5).rotateY(Math.PI / 2).translate(halfW, h / 2, d / 2),
    ], false)!
    toGoalWorld(g, netGeo)
    const netMesh = new THREE.Mesh(netGeo, nMat)
    nets.push({ mesh: netMesh, mat: nMat, ripple: 0 })
  })

  const framesMesh = new THREE.Mesh(
    mergeParts(frameParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: map.id === 'city' ? 0.38 : 0.74, metalness: map.id === 'city' ? 0.5 : map.id === 'volcano' ? 0.3 : 0 }),
  )
  framesMesh.castShadow = true
  const stripesMesh = new THREE.Mesh(
    mergeParts(stripeParts),
    map.look.night
      ? new THREE.MeshBasicMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }),
  )
  const linesMesh = new THREE.Mesh(
    mergeParts(lineParts),
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }),
  )
  return { group: new THREE.Group().add(framesMesh, stripesMesh, linesMesh, ...nets.map(n => n.mesh)), nets }
}

/** 1 draw call: instanced 1.2 m tall inflatable barrier around the rounded-corner pitch, open at both goal mouths. */
function buildBarrier(map: MapDef, goals: [Goal, Goal]): THREE.InstancedMesh {
  const cx = (goals[0].pos.x + goals[1].pos.x) * 0.5
  const cz = (goals[0].pos.z + goals[1].pos.z) * 0.5
  // goals[0] faces back onto pitch; pitch yaw points from goals[1] towards goals[0].
  const yaw = goals[1].yaw
  const f = pitchForward(yaw), r = pitchRight(yaw)
  const length = Math.hypot(goals[0].pos.x - goals[1].pos.x, goals[0].pos.z - goals[1].pos.z) || PITCH_LENGTH
  const hx = length / 2, hz = PITCH_WIDTH / 2
  const cr = Math.min(CORNER_RADIUS, hx * 0.4, hz * 0.4)
  const halfGW = goals[0].width / 2

  const pts: { x: number; z: number; tx: number; tz: number; u: number }[] = []
  const push = (u: number, v: number, tu: number, tv: number) => {
    pts.push({
      x: cx + f.x * u + r.x * v,
      z: cz + f.z * u + r.z * v,
      tx: f.x * tu + r.x * tv,
      tz: f.z * tu + r.z * tv,
      u,
    })
  }
  const seg = 2.6
  // Straight sidelines.
  const sideN = Math.max(4, Math.round(((hx - cr) * 2) / seg))
  for (const s of [-1, 1]) {
    for (let i = 0; i < sideN; i++) {
      const u = -(hx - cr) + ((i + 0.5) / sideN) * (hx - cr) * 2
      push(u, s * hz, 1, 0)
    }
  }
  // Straight endlines beside each goal mouth.
  const endSpan = hz - cr - halfGW
  if (endSpan > 0.6) {
    const endN = Math.max(2, Math.round(endSpan / seg))
    for (const su of [-1, 1]) {
      for (const sv of [-1, 1]) {
        for (let i = 0; i < endN; i++) {
          const v = sv * (halfGW + ((i + 0.5) / endN) * endSpan)
          push(su * hx, v, 0, 1)
        }
      }
    }
  }
  // Rounded corner quarter-circles.
  const arcLen = (Math.PI / 2) * cr
  const arcN = Math.max(5, Math.round(arcLen / seg))
  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) {
      for (let i = 0; i < arcN; i++) {
        const a = ((i + 0.5) / arcN) * (Math.PI / 2)
        const u = su * (hx - cr + Math.cos(a) * cr)
        const v = sv * (hz - cr + Math.sin(a) * cr)
        push(u, v, -su * Math.sin(a), sv * Math.cos(a))
      }
    }
  }

  // Smooth inflatable cushion silhouette (capsule laid horizontally at 1.2 m total height).
  const cushionGeo = new THREE.CapsuleGeometry(BARRIER_HEIGHT * 0.46, 2.0, 4, 8)
  cushionGeo.rotateZ(Math.PI / 2)
  cushionGeo.translate(0, BARRIER_HEIGHT * 0.52, 0)
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.0 })
  const mesh = new THREE.InstancedMesh(cushionGeo, mat, pts.length)
  mesh.castShadow = false
  mesh.receiveShadow = true
  const dummy = new THREE.Object3D()
  const cream = new THREE.Color(0xf6eedd)
  const t1 = TEAM_COLOURS[1]
  const t2 = TEAM_COLOURS[2]
  pts.forEach((pt, i) => {
    const y = Math.max(map.heightAt(pt.x, pt.z), map.waterY)
    dummy.position.set(pt.x, y, pt.z)
    dummy.rotation.set(0, Math.atan2(-pt.tz, pt.tx), 0)
    dummy.scale.set(1.05, 1, 1)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    mesh.setColorAt(i, i % 2 === 0 ? cream : pt.u >= 0 ? t1 : t2)
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.instanceColor!.needsUpdate = true
  return mesh
}

/** Manages the giant rubber duck, parachute, instanced inflatable perimeter barrier, shadow and both goals (<= 9 draw calls). */
export class DuckView {
  private group = new THREE.Group()
  private duck = buildDuckMesh()
  private parachute = buildParachute()
  private shadow: THREE.Mesh
  private arena: THREE.Group | null = null
  private nets: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; ripple: number }[] = []
  private arenaKey = ''
  private squash = 0
  private squashVel = 0
  private heading = 0
  private prevVel = new THREE.Vector3()
  private openChute = 0

  constructor(scene: THREE.Scene, private map: MapDef) {
    this.duck.visible = false
    this.duck.add(this.parachute)
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(2.35, 22).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x17261f, transparent: true, opacity: 0.32, depthWrite: false }),
    )
    this.shadow.visible = false
    this.group.add(this.duck, this.shadow)
    scene.add(this.group)
  }

  /** Trigger a rubbery squash on bounce. */
  bounce(power: number) {
    this.squash = Math.min(this.squash, -Math.min(0.46, 0.14 + power * 0.34))
    this.squashVel = -power * 1.4
  }

  /** Shake the scored-upon goal net when a goal lands. */
  goal(team: number) {
    this.squash = -0.5
    this.squashVel = 0
    const n = this.nets[team === 2 ? 1 : 0]
    if (n) n.ripple = 1.0
  }

  private ensureArena(goals: [Goal, Goal]) {
    const key = goals.map(g => `${g.pos.x.toFixed(1)},${g.pos.z.toFixed(1)},${g.yaw.toFixed(2)},${g.width},${g.height}`).join('|')
    if (key === this.arenaKey && this.arena) return
    if (this.arena) { this.arena.removeFromParent(); release(this.arena) }
    this.arenaKey = key
    const batch = buildGoalsBatch(this.map, goals)
    const barrier = buildBarrier(this.map, goals)
    this.arena = new THREE.Group()
    this.arena.add(batch.group, barrier)
    this.nets = batch.nets
    this.group.add(this.arena)
  }

  update(view: Snapshot, time: number, dt: number, calm: boolean) {
    const ball = view.objective.ball
    if (!ball) {
      this.duck.visible = false
      this.shadow.visible = false
      if (this.arena) this.arena.visible = false
      return
    }
    this.ensureArena(ball.goals)
    this.arena!.visible = true
    for (const n of this.nets) {
      n.ripple = Math.max(0, n.ripple - dt * 0.75)
      n.mat.uniforms.uRipple.value = n.ripple
      n.mat.uniforms.uTime.value = time
    }

    this.duck.visible = true
    this.shadow.visible = true
    const { pos, vel, radius } = ball
    const ground = Math.max(this.map.heightAt(pos.x, pos.z), this.map.waterY)
    const heightAbove = Math.max(0, pos.y - radius - ground)

    const dv = Math.hypot(vel.x - this.prevVel.x, vel.y - this.prevVel.y, vel.z - this.prevVel.z)
    if (dv > 7) this.bounce(Math.min(1, dv / 24))
    this.prevVel.set(vel.x, vel.y, vel.z)

    if (!calm) {
      const h = Math.min(dt, 0.033)
      this.squashVel += (-this.squash * 340 - this.squashVel * 12) * h
      this.squash = THREE.MathUtils.clamp(this.squash + this.squashVel * h, -0.48, 0.36)
    } else {
      this.squash = 0
      this.squashVel = 0
    }
    const sy = 1 + this.squash
    const sxz = 1 / Math.sqrt(Math.max(0.4, sy))

    const hSpeed = Math.hypot(vel.x, vel.z)
    if (hSpeed > 0.6) {
      const targetYaw = Math.atan2(-vel.x, -vel.z)
      const delta = Math.atan2(Math.sin(targetYaw - this.heading), Math.cos(targetYaw - this.heading))
      this.heading += delta * Math.min(1, dt * 8)
    }

    const inWater = this.map.heightAt(pos.x, pos.z) < this.map.waterY && heightAbove < 0.8
    const waddle = calm ? 0 : inWater ? Math.sin(time * 2.8) * 0.06 : Math.sin(time * 10) * Math.min(0.14, hSpeed * 0.012)
    const pitch = calm ? 0 : THREE.MathUtils.clamp(vel.y * 0.025, -0.35, 0.35)

    this.duck.position.set(pos.x, pos.y + (1 - sy) * -0.8, pos.z)
    this.duck.rotation.set(pitch, this.heading, waddle, 'YXZ')
    this.duck.scale.set(sxz, sy, sxz)

    const cx = (ball.goals[0].pos.x + ball.goals[1].pos.x) * 0.5
    const cz = (ball.goals[0].pos.z + ball.goals[1].pos.z) * 0.5
    const parachuting = heightAbove > 2.2 && vel.y < -3.5 && vel.y > -10.5 && hSpeed < 2.5 && Math.hypot(pos.x - cx, pos.z - cz) < 4
    const targetOpen = parachuting ? 1 : 0
    this.openChute += (targetOpen - this.openChute) * Math.min(1, dt * 9)
    this.parachute.visible = this.openChute > 0.04
    this.parachute.scale.setScalar(this.openChute)
    if (this.parachute.visible) this.parachute.rotation.z = Math.sin(time * 2.6) * 0.08

    this.shadow.position.set(pos.x, ground + 0.09, pos.z)
    const shScale = Math.max(0.45, 1 - heightAbove * 0.03)
    this.shadow.scale.setScalar(shScale)
    ;(this.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.1, 0.35 - heightAbove * 0.012)
  }

  dispose() {
    this.group.removeFromParent()
    release(this.group)
  }
}

export function ballCenter(g: [Goal, Goal]): Vec3 {
  return { x: (g[0].pos.x + g[1].pos.x) * 0.5, y: Math.max(g[0].pos.y, g[1].pos.y), z: (g[0].pos.z + g[1].pos.z) * 0.5 }
}
