// Props within a triangle budget, pickups, things in flight and the mode objectives.
import * as THREE from 'three'
import { partBoxes, PROPS, type PropDef } from '../../shared/props.ts'
import type { Part } from '../../shared/props/def.ts'
import type { MapDef, Prop, PropId, Vec3 } from '../../shared/types.ts'
import { TEAM_COLOURS, type Frame } from './actors.ts'
import { DuckView } from './duck.ts'
import { apparent, pickLevel, type Level } from './lod.ts'
import { FADES } from './near.ts'
import type { Pool } from './pool.ts'
import { sunDirection } from './sky.ts'
import { release } from './world.ts'

const UP = new THREE.Vector3(0, 1, 0)

function band(colour: THREE.ColorRepresentation, stripes: boolean): THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial> {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { colour: { value: new THREE.Color(colour) }, uTime: { value: 0 }, uStripes: { value: stripes ? 1 : 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 colour; uniform float uTime, uStripes; varying vec2 vUv; varying vec3 vW;
      void main(){
        float fade = pow(max(1.0 - vUv.y, 0.0), uStripes > 0.5 ? 1.6 : 2.2);
        float a = fade * (uStripes > 0.5 ? 0.3 : 0.55) + smoothstep(uStripes > 0.5 ? 0.02 : 0.06, 0.0, vUv.y) * 0.45;
        if (uStripes > 0.5) {
          a += smoothstep(0.85, 1.0, sin((vW.y - uTime * 1.2) * 2.6)) * 0.16 * fade;
        }
        gl_FragColor = vec4(colour, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), mat)
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return mesh
}

/** What the camera and quality say about detail this frame. */
export interface Detail {
  fov: number
  /** Below 1 switches to coarser models sooner. */
  lodScale: number
  /** Real shadows are cast within this distance of the focus; 0 means blobs only. */
  shadows: number
  /** Props that look smaller than this are not drawn: radius over distance. */
  smallest: number
  /** Triangles the whole picture may use, and how many the last one used. */
  budget: number
  used: number
  /** The menu's view of the whole map. */
  overview: boolean
}

/** Full models cast with lod1, everything else with lod2. */
export function levelOf(current: Level | undefined, distance: number, d: Detail): Level {
  return pickLevel(current, apparent(distance, d.fov), d.lodScale)
}
export const casterOf = (level: Level): 1 | 2 => (level === 0 ? 1 : 2)

/** Their far versions lose the roofs' colour, so the menu keeps them a step finer. */
const BUILDINGS: string[] = ['house_a', 'house_b', 'tower', 'warehouse']

/** Where the soft shadow under a thing lies: a little wider than its foot, and leaning with the ground. */
function contact(map: MapDef, { x, y, z }: Vec3, w: number, d: number) {
  const h = map.heightAt, ground = h(x, z), lies = Math.abs(y - ground) < 1, rx = Math.min(9, w * 0.74), rz = Math.min(9, d * 0.74)
  const gx = lies ? (h(x + rx, z) - h(x - rx, z)) / 2 : 0, gz = lies ? (h(x, z + rz) - h(x, z - rz)) / 2 : 0
  return new THREE.Matrix4().set(rx, 0, 0, x, gx, 1, gz, (lies ? ground : y) + 0.06, 0, 0, rz, z, 0, 0, 0, 1)
}

/** The parts of a thing the camera may look through, with a little room round them. */
function veil(p: Prop): THREE.Box3[] {
  const { solid, soft } = PROPS[p.model] as PropDef
  // Crowns are rounder than their boxes.
  return partBoxes(p, [...solid, ...(soft ?? []).map(([x, y, z, w, h, d]): Part => [x, y, z, w * 0.8, h, d * 0.8])])
    .map(({ min, max }) => new THREE.Box3(new THREE.Vector3(min.x, min.y, min.z), new THREE.Vector3(max.x, max.y, max.z)).expandByScalar(0.12))
}

/** Props that hang over water or lie flat get no blob. */
const NO_BLOB: string[] = ['dock', 'bridge', 'boat', 'ramp', 'fence']

interface Placed { model: PropId; matrix: THREE.Matrix4; pos: THREE.Vector3; box: THREE.Box3; /** The box and where its shadow falls. */ shade: THREE.Box3; radius: number; blob: THREE.Matrix4 | null; lamp: boolean; away: number; casts: boolean; seen: boolean; level?: Level
  /** What of it could hide the player, if it is a thing that turns to glass then, and how solid it is now. */
  veil: THREE.Box3[] | null; solid: number }
/** Remembers a duck between frames, to squash it when it bounces. */
interface Hop { vy: number; squash: number; speed: number }

export class Items {
  private props: Placed[]
  private group = new THREE.Group()
  private hops = new Map<number, Hop>()
  /** Below 1 while the picture would go over its budget. */
  private thrift = 1
  private spent = 0
  private hill = band(0xf0ead8, false)
  private zone = band(0xe2603f, true)
  /** Seconds since each dropped gun was let go. */
  private fell = new Map<number, number>()
  private trail = 0
  private level = new Map<string, Level>()
  readonly duck: DuckView

  constructor(scene: THREE.Scene, private map: MapDef) {
    this.duck = new DuckView(scene, map)
    this.props = map.props.map((p) => {
      const [w, h, d] = PROPS[p.model].size
      const pos = new THREE.Vector3(p.pos.x, p.pos.y + h / 2, p.pos.z), radius = Math.hypot(w, h, d) / 2
      return {
        model: p.model, pos, radius, lamp: /lamp|lantern|torch/.test(p.model), away: 0, casts: false, seen: false, solid: 1, box: new THREE.Box3(), shade: new THREE.Box3(),
        matrix: new THREE.Matrix4().makeRotationAxis(UP, (p.rot * Math.PI) / 2).setPosition(p.pos.x, p.pos.y, p.pos.z),
        veil: FADES.has(p.model) ? veil(p) : null,
        blob: NO_BLOB.includes(p.model) ? null : contact(map, p.pos, p.rot % 2 ? d : w, p.rot % 2 ? w : d),
      }
    })
    this.group.add(this.hill, this.zone)
    scene.add(this.group)
  }

  /** Turns what stands between the camera and the player to glass, and back. */
  private fade({ camera, subject, dt }: Frame) {
    const eye = camera.position, ray = new THREE.Ray(eye, new THREE.Vector3().subVectors(subject, eye)), far = ray.direction.length(), at = new THREE.Vector3()
    if (far > 1e-3) ray.direction.divideScalar(far)
    for (const p of this.props) {
      if (!p.veil) continue
      const near = p.pos.distanceToSquared(eye) < 200
      if (!near) { p.solid = 1; continue }
      let want = 1
      for (const b of p.veil) {
        if (b.containsPoint(eye)) { want = 0.12; break }
        if (far > 0.3 && ray.intersectBox(b, at) && at.distanceTo(eye) < far - 0.35) want = 0.28
      }
      p.solid += (want - p.solid) * (1 - Math.exp(-(want < p.solid ? 16 : 7) * dt))
      if (p.solid > 0.985) p.solid = 1
    }
  }

  /** Learns how big the models are. Call when they change. */
  fit(pool: Pool) {
    const sun = sunDirection(this.map.look)
    for (const p of this.props) {
      p.box.copy(pool.box(p.model)!).applyMatrix4(p.matrix)
      // Down to a little below its foot, as the ground may fall away.
      const long = Math.min(45, (p.box.max.y - p.box.min.y + 3) / Math.max(0.15, sun.y))
      p.shade.copy(p.box).union(p.box.clone().translate(sun.clone().multiplyScalar(-long)))
    }
  }

  dispose() {
    this.duck.dispose()
    this.group.removeFromParent()
    release(this.group)
  }

  /** A pool of light on the ground under a lamp, and a halo round it. */
  private shine(p: Placed, fx: Frame['fx']) {
    const foot = p.matrix.elements[13], high = (p.pos.y - foot) * 2
    fx.signs.add({ shape: 'glow', at: new THREE.Vector3(p.pos.x, foot + 0.09, p.pos.z), flat: true, size: 6 + high * 1.4, colour: 0xffb46a, alpha: 0.34, light: true })
    fx.signs.add({ shape: 'glow', at: new THREE.Vector3(p.pos.x, foot + high * 0.9, p.pos.z), size: 2.6, colour: 0xffc27d, alpha: 0.4, light: true })
  }

  /**
   * Draws every prop in view, near ones in full. When that would not fit what is left of the
   * triangle budget, detail comes nearer and the smallest distant things go.
   */
  private drawProps({ camera, frustum, focus, detail: d, pool, fx, walls }: Frame) {
    const lens = apparent(1, d.fov), room = Math.max(d.budget * 0.35, d.budget - (d.used - this.spent))
    const seen = this.props.filter((p) => {
      p.casts = d.shadows > 0 && Math.hypot(p.pos.x - focus.x, p.pos.z - focus.z) - p.radius < d.shadows && frustum.intersectsBox(p.shade)
      p.away = p.pos.distanceTo(camera.position)
      p.seen = frustum.intersectsBox(p.box) && !walls.hides(p.box)
      return p.casts || p.seen
    })
    const plan = (thrift: number, commit: boolean) => {
      let total = 0
      const scaled = { ...d, lodScale: d.lodScale * thrift }
      for (const p of seen) {
        const inView = p.seen
        if (p.radius / Math.max(1, (p.away - p.radius) * lens) < d.smallest / thrift) continue
        const level = d.overview && BUILDINGS.includes(p.model) && thrift > 0.9 ? 1 : levelOf(p.level, p.away - p.radius, scaled)
        if (inView) total += pool.tris(p.model, level)
        if (p.casts) total += pool.tris(p.model, casterOf(level))
        if (!commit) continue
        p.level = level
        if (inView) pool.add(p.model, level, p.matrix, { shadow: p.casts ? casterOf(level) : 0, solid: p.solid })
        else pool.cast(p.model, casterOf(level), p.matrix)
        // Under a real shadow as well: it is what makes a thing stand on the ground.
        if (inView && p.blob && p.away * lens < 120) pool.smudge(p.blob)
      }
      return total
    }
    if (this.map.look.night) for (const p of seen) if (p.lamp && p.away < 110) this.shine(p, fx)
    let need = plan(this.thrift, false)
    while (need > room && this.thrift > 0.12) need = plan((this.thrift *= 0.88), false)
    this.spent = plan(this.thrift, true)
    // Detail comes back slowly, so it does not flicker at the limit.
    if (need < room * 0.86) this.thrift = Math.min(1, this.thrift * 1.01)
  }

  /** Levels for things that move, remembered by key. */
  private pick(key: string, at: THREE.Vector3, camera: THREE.Camera, d: Detail): Level {
    const level = levelOf(this.level.get(key), at.distanceTo(camera.position), d)
    this.level.set(key, level)
    return level
  }

  update(f: Frame) {
    const { view, camera, detail: d, pool, time, dt, fx } = f
    this.fade(f)
    this.drawProps(f)

    const o = new THREE.Object3D(), room = new THREE.Box3(), wide = new THREE.Vector3(2.4, 2.8, 2.4)
    for (const p of view.pickups) {
      if (!p.available) continue
      room.setFromCenterAndSize(o.position.set(p.pos.x, p.pos.y + 0.7, p.pos.z), wide)
      if (!f.frustum.intersectsBox(room) || f.walls.hides(room)) continue
      if (p.rounds !== undefined && p.kind !== 'health') {
        // Dropped by somebody: it falls out of their hands and lies there on its side.
        const age = this.fell.get(p.id) ?? 0, t = Math.min(1, age / 0.4), up = 0.09 + (1 - t * t) * 0.9
        this.fell.set(p.id, age + dt)
        o.position.set(p.pos.x, p.pos.y + up, p.pos.z)
        o.rotation.set(0, p.id * 2.4 + (1 - t) * 3, (Math.PI / 2) * t, 'YXZ')
        o.scale.setScalar(1.15)
        o.updateMatrix()
        o.rotation.order = 'XYZ'
        pool.add(p.kind, this.pick(`pickup${p.id}`, o.position, camera, d), o.matrix)
        fx.signs.add({ shape: 'ring', at: new THREE.Vector3(p.pos.x, p.pos.y + 0.07, p.pos.z), flat: true, size: 1.1, thick: 0.1, alpha: 0.4, colour: 0xf6eedd })
        continue
      }
      o.position.set(p.pos.x, p.pos.y + 0.55 + Math.sin(time * 2.4 + p.id) * 0.13, p.pos.z)
      o.rotation.set(0, time * 1.6 + p.id, p.kind === 'health' ? 0 : 0.25)
      o.scale.setScalar(p.kind === 'health' ? 1 : 1.35)
      o.updateMatrix()
      pool.add(p.kind, this.pick(`pickup${p.id}`, o.position, camera, d), o.matrix)
      fx.signs.add({ shape: 'ring', at: new THREE.Vector3(p.pos.x, p.pos.y + 0.07, p.pos.z), flat: true, size: 1.45 + Math.sin(time * 3 + p.id) * 0.1, thick: 0.2, alpha: 0.7, colour: p.kind === 'health' ? 0xff8c74 : 0x7fe6d4 })
    }

    for (const id of this.fell.keys()) if (!view.pickups.some((p) => p.id === id)) this.fell.delete(id)

    this.trail += dt
    const puff = this.trail > 0.025
    if (puff) this.trail = 0
    for (const r of view.projectiles) {
      o.position.set(r.pos.x, r.pos.y, r.pos.z)
      o.scale.setScalar(1)
      const key = `flying${r.id}`, dir = new THREE.Vector3(r.vel.x, r.vel.y, r.vel.z), speed = dir.length()
      if (r.kind === 'rocket') {
        o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir.normalize())
        o.updateMatrix()
        pool.add('rocket_shell', this.pick(key, o.position, camera, d), o.matrix)
        if (puff) fx.smoke(o.position.addScaledVector(dir, -0.4))
        continue
      }
      // What wind-up ducks throw. A soft light round each, so they can be seen coming.
      if (r.kind === 'cork' || r.kind === 'egg' || r.kind === 'magma' || r.kind === 'taxi') {
        if (r.kind === 'cork') o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir.normalize())
        else o.rotation.set(time * (r.kind === 'taxi' ? 4 : 7) + r.id, r.id, 0)
        o.scale.setScalar(r.kind === 'cork' ? 1.5 : r.kind === 'egg' ? 1.2 : 1)
        o.updateMatrix()
        pool.add(r.kind === 'taxi' ? 'city_taxi' : `${r.kind}_shell`, r.kind === 'taxi' ? 1 : this.pick(key, o.position, camera, d), o.matrix, { shadow: r.kind === 'taxi' ? 2 : 0 })
        fx.signs.add({ shape: 'glow', at: o.position.clone(), size: r.kind === 'taxi' ? 6 : r.kind === 'magma' ? 3 : 1.5, colour: r.kind === 'egg' ? 0xfff3d6 : 0xff7a42, alpha: r.kind === 'taxi' ? 0.3 : 0.7, light: true })
        if (puff && r.kind === 'magma') fx.ember(r.pos)
        else if (puff && r.kind === 'taxi') fx.smoke(o.position)
        continue
      }
      let hop = this.hops.get(r.id)
      if (!hop) this.hops.set(r.id, (hop = { vy: r.vel.y, squash: 0, speed: 0 }))
      // A bounce turns the fall round; harder ones flatten it more.
      if (hop.vy < -1.5 && r.vel.y > hop.vy + 3) {
        hop.squash = -Math.min(0.62, 0.22 + (r.vel.y - hop.vy) * 0.025)
        hop.speed = 0
        fx.dust(o.position, 4)
      }
      hop.vy = r.vel.y
      if (!f.calm) {
        const h = Math.min(dt, 0.033)
        hop.speed += (-hop.squash * 520 - hop.speed * 13) * h
        hop.squash = THREE.MathUtils.clamp(hop.squash + hop.speed * h, -0.65, 0.5)
      } else hop.squash = 0
      const tall = 1 + hop.squash, wide = 1 / Math.sqrt(tall)
      if (r.kind === 'duck') {
        // Ducks keep their heads up, whatever happens.
        o.rotation.set(THREE.MathUtils.clamp(r.vel.y * 0.04, -0.5, 0.5), Math.atan2(-r.vel.x, -r.vel.z), Math.sin(time * 14 + r.id) * 0.18, 'YXZ')
        o.position.y -= 0.2 * (1 - tall)
      } else o.rotation.set(time * speed * 0.8, r.id, 0)
      o.scale.set(wide, tall, wide)
      o.updateMatrix()
      pool.add(r.kind === 'duck' ? 'duck_shell' : 'party_bomb', this.pick(key, o.position, camera, d), o.matrix)
      if (r.kind === 'bomb' && puff) fx.spark({ x: r.pos.x, y: r.pos.y + 0.35, z: r.pos.z })
    }
    for (const id of this.hops.keys()) if (!view.projectiles.some((r) => r.id === id)) this.hops.delete(id)
    o.rotation.order = 'XYZ'

    const { flags, hill, zone } = view.objective
    flags?.forEach((f, i) => {
      const carrier = f.carrier === null ? undefined : view.players.find((p) => p.id === f.carrier)
      o.scale.setScalar(carrier ? 0.6 : 1)
      if (carrier) {
        o.position.set(carrier.pos.x + Math.sin(carrier.yaw) * 0.3, carrier.pos.y + 0.7, carrier.pos.z + Math.cos(carrier.yaw) * 0.3)
        o.rotation.set(0, carrier.yaw - Math.PI / 2, 0)
      } else {
        o.position.set(f.pos.x, f.pos.y, f.pos.z)
        o.rotation.set(0, Math.sin(time * 1.7 + i * 2) * 0.25, 0)
      }
      o.updateMatrix()
      pool.add('flag', this.pick(`flag${i}`, o.position, camera, d), o.matrix, { colour: TEAM_COLOURS[i + 1] })
    })
    this.hill.visible = !!hill
    if (hill) {
      this.hill.position.set(hill.pos.x, Math.max(this.map.heightAt(hill.pos.x, hill.pos.z), hill.pos.y) - 0.2, hill.pos.z)
      this.hill.scale.set(hill.radius, 2.2, hill.radius)
      const c = this.hill.material.uniforms.colour.value as THREE.Color
      c.copy(TEAM_COLOURS[hill.contested ? (Math.floor(time * 4) % 2 ? 1 : 2) : hill.team])
    }
    this.zone.visible = !!zone
    if (zone) {
      this.zone.position.set(zone.x, this.map.waterY, zone.z)
      this.zone.scale.set(zone.radius, 16, zone.radius)
      this.zone.material.uniforms.uTime.value = time
    }
    this.duck.update(view, time, dt, f.calm)
  }
}
