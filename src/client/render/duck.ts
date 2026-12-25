// Smooth, glossy giant rubber duck, parachute return canopy, and map-matched goals for Duck ball.
import * as THREE from 'three'
import type { Goal, MapDef, Snapshot, Vec3 } from '../../shared/types.ts'
import { TEAM_COLOURS } from './actors.ts'
import { release } from './world.ts'

const GOAL_DEPTH = 4
const PARACHUTE_COLORS = [0xf6eedd, 0xb0502f, 0xf6eedd, 0x3c7871]

/** Glossy vinyl duck rubber material (matches assets/palette.ts lemon + bill). */
function glossy(color: number, roughness = 0.16, clearcoat = 1.0, clearcoatRoughness = 0.1): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0.0, clearcoat, clearcoatRoughness })
}

/** Builds a smooth, proud, glossy rubber duck centered at origin (~4 m across, radius 2 m). Faces -Z. */
function buildDuckMesh(): THREE.Group {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const yellow = glossy(0xf5dc68, 0.16, 1.0, 0.09)
  const yellowDark = glossy(0xdab642, 0.22, 0.85, 0.14)
  const billMat = glossy(0xdd6a3f, 0.2, 0.95, 0.1)
  const eyeMat = glossy(0x1b1d1c, 0.05, 1.0, 0.04)
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xfaf6ec })
  const blushMat = glossy(0xeb9274, 0.3, 0.4, 0.2)

  // Main plump body (smooth LatheGeometry for iconic bath-duck silhouette).
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1.55, 28, 20), yellow)
  hull.scale.set(1.06, 0.8, 1.32)
  hull.position.set(0, -0.35, 0.08)
  hull.castShadow = true
  hull.receiveShadow = true
  body.add(hull)

  // Proud puffed-out breast curving forward.
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1.12, 22, 16), yellow)
  chest.scale.set(1.0, 0.9, 1.05)
  chest.position.set(0, -0.05, -1.05)
  chest.castShadow = true
  body.add(chest)

  // Smooth rounded bath-duck belly so it looks seamless from below (e.g. under the parachute).
  const keel = new THREE.Mesh(new THREE.SphereGeometry(1.42, 24, 14), yellowDark)
  keel.scale.set(0.98, 0.34, 1.18)
  keel.position.set(0, -1.08, 0.08)
  body.add(keel)

  // Upturned pointed tail.
  const tailGeo = new THREE.ConeGeometry(0.76, 1.45, 18)
  tailGeo.scale(1.05, 1.0, 0.8)
  const tail = new THREE.Mesh(tailGeo, yellow)
  tail.position.set(0, 0.25, 1.92)
  tail.rotation.set(Math.PI * 0.3, 0, 0)
  tail.castShadow = true
  body.add(tail)

  // Rounded neck joining body cleanly into the proud head.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.92, 0.82, 22), yellow)
  neck.position.set(0, 0.65, -0.78)
  neck.rotation.x = 0.08
  body.add(neck)

  // Big glossy head.
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.05, 28, 22), yellow)
  head.scale.set(1.03, 0.98, 1.06)
  head.position.set(0, 1.42, -0.82)
  head.castShadow = true
  body.add(head)

  // Cheek tufts for extra personality.
  for (const s of [-1, 1]) {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), blushMat)
    blush.scale.set(0.45, 0.62, 1.05)
    blush.position.set(s * 0.86, 1.24, -1.34)
    body.add(blush)
  }

  // Sculpted wide curved bill (upper + lower lip for proud smiling expression).
  const upperBill = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 14), billMat)
  upperBill.scale.set(1.22, 0.42, 1.25)
  upperBill.position.set(0, 1.24, -1.9)
  upperBill.rotation.x = 0.06
  upperBill.castShadow = true
  body.add(upperBill)

  const lowerBill = new THREE.Mesh(new THREE.SphereGeometry(0.46, 18, 12), billMat)
  lowerBill.scale.set(1.12, 0.3, 1.08)
  lowerBill.position.set(0, 1.03, -1.78)
  lowerBill.rotation.x = 0.22
  body.add(lowerBill)

  // Crisp glossy eyes with bright catchlights & proud determined eyebrows.
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), eyeMat)
    eye.position.set(s * 0.56, 1.66, -1.67)
    body.add(eye)

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), whiteMat)
    glint.position.set(s * 0.52, 1.74, -1.85)
    body.add(glint)

    const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), whiteMat)
    glint2.position.set(s * 0.61, 1.59, -1.85)
    body.add(glint2)

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 6, 10), yellowDark)
    brow.position.set(s * 0.52, 1.98, -1.68)
    brow.rotation.set(0.18, s * 0.25, s * -1.18)
    body.add(brow)
  }

  // Proud sculpted side wings tucked along the flanks.
  for (const s of [-1, 1]) {
    const wing = new THREE.Group()
    wing.position.set(s * 1.48, -0.05, 0.22)
    wing.rotation.set(-0.08, s * 0.14, s * -0.18)
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.88, 18, 14), yellow)
    pad.scale.set(0.32, 0.68, 1.38)
    pad.castShadow = true
    wing.add(pad)
    const ridge = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), yellowDark)
    ridge.scale.set(0.28, 0.42, 1.05)
    ridge.position.set(s * 0.08, -0.12, 0.35)
    wing.add(ridge)
    body.add(wing)
  }

  // Subtle proud top feather curl.
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 12), yellow)
  tuft.position.set(0, 2.45, -0.7)
  tuft.rotation.x = 0.52
  body.add(tuft)

  // Scale slightly so total width/diameter reads unmistakably as ~4 m across.
  body.scale.setScalar(1.06)
  return root
}

/** Builds the striped parachute canopy & ropes used when the duck floats back to center. */
function buildParachute(): THREE.Group {
  const g = new THREE.Group()
  const radius = 3.6
  const height = 5.4
  // 8-gore striped hemisphere dome.
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2
    const geo = new THREE.SphereGeometry(radius, 4, 8, a0, Math.PI / 4, 0, Math.PI * 0.52)
    const mat = new THREE.MeshLambertMaterial({ color: PARACHUTE_COLORS[i % PARACHUTE_COLORS.length], side: THREE.DoubleSide })
    const gore = new THREE.Mesh(geo, mat)
    gore.position.y = height
    gore.castShadow = true
    g.add(gore)
  }
  // Rope rim & suspension cords down to duck collar.
  const ropeMat = new THREE.MeshLambertMaterial({ color: 0xd9cbb0 })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const top = new THREE.Vector3(Math.cos(a) * radius * 0.98, height - 0.12, Math.sin(a) * radius * 0.98)
    const bot = new THREE.Vector3(Math.cos(a) * 1.1, 0.5, Math.sin(a) * 1.1)
    const len = top.distanceTo(bot)
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), ropeMat)
    line.position.copy(top).add(bot).multiplyScalar(0.5)
    line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bot).normalize())
    g.add(line)
  }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.08, 8, 24), new THREE.MeshStandardMaterial({ color: 0x3f4443, roughness: 0.45 }))
  collar.rotation.x = Math.PI / 2
  collar.position.y = 0.5
  g.add(collar)
  g.visible = false
  return g
}

/** Fine woven net material for the goal back, sides and roof. */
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

/** Frame material chosen to harmonize with each map's look. */
function frameMaterial(map: MapDef): THREE.MeshStandardMaterial {
  if (map.id === 'island') return new THREE.MeshStandardMaterial({ color: 0xb7a58b, roughness: 0.78 })
  if (map.id === 'volcano') return new THREE.MeshStandardMaterial({ color: 0x454140, roughness: 0.65, metalness: 0.35 })
  if (map.id === 'canyon') return new THREE.MeshStandardMaterial({ color: 0x865c40, roughness: 0.74 })
  // city
  return new THREE.MeshStandardMaterial({ color: 0x3b4244, roughness: 0.35, metalness: 0.6 })
}

interface GoalVisual {
  group: THREE.Group
  netMat: THREE.ShaderMaterial
  ripple: number
}

/** Builds a 12 x 6 x 4 m goal opening towards -Z (matching Goal.yaw). */
function buildGoal(map: MapDef, g: Goal, teamIndex: 1 | 2): GoalVisual {
  const group = new THREE.Group()
  group.position.set(g.pos.x, g.pos.y, g.pos.z)
  group.rotation.y = g.yaw

  const w = g.width, h = g.height, d = GOAL_DEPTH
  const halfW = w / 2
  const frameMat = frameMaterial(map)
  const teamCol = TEAM_COLOURS[teamIndex]
  const stripeMat = map.look.night
    ? new THREE.MeshBasicMaterial({ color: teamCol })
    : new THREE.MeshStandardMaterial({ color: teamCol, roughness: 0.42 })
  const baseMat = new THREE.MeshStandardMaterial({ color: map.id === 'canyon' ? 0xb27c62 : map.id === 'volcano' ? 0x524c48 : 0x5d635f, roughness: 0.72 })

  // Front goalposts & crossbar (round sturdy bevelled beams, opening faces -Z, back net at +Z).
  // Anchor legs 3.5 m below goal base so posts stay solidly planted on sloped terrain.
  const postR = 0.24
  const sink = 3.5
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(postR, postR * 1.15, h + sink, 14), frameMat)
    post.position.set(s * halfW, (h - sink) / 2, 0)
    post.castShadow = true
    group.add(post)

    // Team-coloured collar stripes along each front post so goals read unmistakably across the map.
    for (const sy of [1.2, 3.0, 4.8]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(postR * 1.08, postR * 1.08, 0.55, 14), stripeMat)
      band.position.set(s * halfW, sy, 0)
      group.add(band)
    }

    // Anchored footing plinth reaching deep into slopes so posts never appear to float.
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.85, sink + 0.35, 0.85), baseMat)
    foot.position.set(s * halfW, -sink / 2 - 0.1, 0)
    group.add(foot)

    // Back stanchions & diagonal braces.
    const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, h * 0.96 + sink, 10), frameMat)
    backPost.position.set(s * halfW, (h * 0.96 - sink) / 2, d)
    group.add(backPost)

    const sideBar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, d, 10), frameMat)
    sideBar.rotation.x = Math.PI / 2
    sideBar.position.set(s * halfW, h - 0.1, d / 2)
    group.add(sideBar)

    const groundBar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, d, 10), baseMat)
    groundBar.rotation.x = Math.PI / 2
    groundBar.position.set(s * halfW, 0.1, d / 2)
    group.add(groundBar)
  }

  // Top crossbar & bright team strip banner.
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(postR, postR, w + postR * 2, 14), frameMat)
  bar.rotation.z = Math.PI / 2
  bar.position.set(0, h, 0)
  bar.castShadow = true
  group.add(bar)

  const banner = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.42, 0.14), stripeMat)
  banner.position.set(0, h + 0.34, -0.05)
  group.add(banner)

  const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, w, 10), frameMat)
  backBar.rotation.z = Math.PI / 2
  backBar.position.set(0, h - 0.1, d)
  group.add(backBar)

  // Painted goal line strip flush with the ground.
  const line = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf6eedd, transparent: true, opacity: 0.85, depthWrite: false }))
  line.position.set(0, 0.08, 0)
  group.add(line)

  // Woven rope net on back, roof and both sides.
  const netMat = netMaterial(teamCol)
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 10, 6), netMat)
  backNet.position.set(0, h / 2, d)
  group.add(backNet)

  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 10, 4).rotateX(Math.PI / 2), netMat)
  topNet.position.set(0, h, d / 2)
  group.add(topNet)

  for (const s of [-1, 1]) {
    const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(d, h, 4, 6).rotateY(Math.PI / 2), netMat)
    sideNet.position.set(s * halfW, h / 2, d / 2)
    group.add(sideNet)
  }

  // City night lights on posts; pennant flags on daytime maps.
  if (!map.look.night) {
    for (const s of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.4, 8), frameMat)
      pole.position.set(s * halfW, h + 0.7, 0)
      group.add(pole)
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshBasicMaterial({ color: teamCol, side: THREE.DoubleSide }))
      flag.position.set(s * halfW + s * 0.55, h + 1.1, 0)
      group.add(flag)
    }
  } else {
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshBasicMaterial({ color: teamCol }))
      cap.position.set(s * halfW, h + 0.25, 0)
      group.add(cap)
    }
  }

  return { group, netMat, ripple: 0 }
}

/** Manages the giant rubber duck, its squash/stretch animation, parachute canopy, shadow and both goals. */
export class DuckView {
  private group = new THREE.Group()
  private duck = buildDuckMesh()
  private parachute = buildParachute()
  private shadow: THREE.Mesh
  private goals: [GoalVisual, GoalVisual] | null = null
  private goalsKey = ''
  private squash = 0
  private squashVel = 0
  private heading = 0
  private prevVel = new THREE.Vector3()
  private openChute = 0

  constructor(private scene: THREE.Scene, private map: MapDef) {
    this.duck.visible = false
    this.duck.add(this.parachute)
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(2.35, 24).rotateX(-Math.PI / 2),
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
    if (this.goals) {
      const idx = team === 2 ? 1 : 0
      this.goals[idx].ripple = 1.0
    }
  }

  private ensureGoals(goals: [Goal, Goal]) {
    const key = goals.map(g => `${g.pos.x.toFixed(1)},${g.pos.z.toFixed(1)},${g.yaw.toFixed(2)}`).join('|')
    if (key === this.goalsKey && this.goals) return
    if (this.goals) {
      for (const gv of this.goals) { gv.group.removeFromParent(); release(gv.group) }
    }
    this.goalsKey = key
    this.goals = [
      buildGoal(this.map, goals[0], 1),
      buildGoal(this.map, goals[1], 2),
    ]
    this.group.add(this.goals[0].group, this.goals[1].group)
  }

  update(view: Snapshot, time: number, dt: number, calm: boolean) {
    const ball = view.objective.ball
    if (!ball) {
      this.duck.visible = false
      this.shadow.visible = false
      if (this.goals) for (const gv of this.goals) gv.group.visible = false
      return
    }
    this.ensureGoals(ball.goals)
    for (const gv of this.goals!) {
      gv.group.visible = true
      gv.ripple = Math.max(0, gv.ripple - dt * 0.75)
      gv.netMat.uniforms.uRipple.value = gv.ripple
      gv.netMat.uniforms.uTime.value = time
    }

    this.duck.visible = true
    this.shadow.visible = true
    const { pos, vel, radius } = ball
    const ground = Math.max(this.map.heightAt(pos.x, pos.z), this.map.waterY)
    const heightAbove = Math.max(0, pos.y - radius - ground)

    // Detect sudden velocity changes for extra snappy squash feedback even if bounce packet lagged.
    const dv = Math.hypot(vel.x - this.prevVel.x, vel.y - this.prevVel.y, vel.z - this.prevVel.z)
    if (dv > 7) this.bounce(Math.min(1, dv / 24))
    this.prevVel.set(vel.x, vel.y, vel.z)

    // Spring squash & stretch (volume preserving).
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

    // Smoothly turn the proud duck to face its travel direction.
    const hSpeed = Math.hypot(vel.x, vel.z)
    if (hSpeed > 0.6) {
      const targetYaw = Math.atan2(-vel.x, -vel.z)
      const delta = Math.atan2(Math.sin(targetYaw - this.heading), Math.cos(targetYaw - this.heading))
      this.heading += delta * Math.min(1, dt * 8)
    }

    // Playful waddle when rolling, gentle bob when floating on water.
    const inWater = this.map.heightAt(pos.x, pos.z) < this.map.waterY && heightAbove < 0.8
    const waddle = calm ? 0 : inWater ? Math.sin(time * 2.8) * 0.06 : Math.sin(time * 10) * Math.min(0.14, hSpeed * 0.012)
    const pitch = calm ? 0 : THREE.MathUtils.clamp(vel.y * 0.025, -0.35, 0.35)

    this.duck.position.set(pos.x, pos.y + (1 - sy) * -0.8, pos.z)
    this.duck.rotation.set(pitch, this.heading, waddle, 'YXZ')
    this.duck.scale.set(sxz, sy, sxz)

    // Show parachute canopy while drifting steadily down from high up above the pitch center.
    const cx = (ball.goals[0].pos.x + ball.goals[1].pos.x) * 0.5
    const cz = (ball.goals[0].pos.z + ball.goals[1].pos.z) * 0.5
    const parachuting = heightAbove > 2.2 && vel.y < -3.5 && vel.y > -7.8 && hSpeed < 2.5 && Math.hypot(pos.x - cx, pos.z - cz) < 4
    const targetOpen = parachuting ? 1 : 0
    this.openChute += (targetOpen - this.openChute) * Math.min(1, dt * 9)
    this.parachute.visible = this.openChute > 0.04
    this.parachute.scale.setScalar(this.openChute)
    if (this.parachute.visible) {
      this.parachute.rotation.z = Math.sin(time * 2.6) * 0.08
    }

    // Soft contact shadow directly underneath the duck for crisp height readability.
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
