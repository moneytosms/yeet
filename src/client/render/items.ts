// Instanced props, pickups, rockets and the mode objectives.
import * as THREE from 'three'
import { PROPS } from '../../shared/props.ts'
import type { MapDef, PropId, Snapshot } from '../../shared/types.ts'
import { TEAM_COLOURS } from './actors.ts'
import type { Effects } from './effects.ts'
import { apparent, pickLevel, type Level } from './lod.ts'
import type { Pool } from './pool.ts'

const UP = new THREE.Vector3(0, 1, 0)

function band(colour: THREE.ColorRepresentation, stripes: boolean): THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial> {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { colour: { value: new THREE.Color(colour) }, uTime: { value: 0 }, uStripes: { value: stripes ? 1 : 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 colour; uniform float uTime, uStripes; varying vec2 vUv; varying vec3 vW;
      void main(){
        float fade = pow(1.0 - vUv.y, uStripes > 0.5 ? 1.6 : 2.2);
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
  /** Props beyond this are not drawn. */
  distance: number
}

/** Full models cast with lod1, everything else with lod2. */
export function levelOf(current: Level | undefined, distance: number, d: Detail): Level {
  return pickLevel(current, apparent(distance, d.fov), d.lodScale)
}
export const casterOf = (level: Level): 1 | 2 => (level === 0 ? 1 : 2)

/** Their far versions lose the roofs' colour, so the menu keeps them a step finer. */
const BUILDINGS: PropId[] = ['house_a', 'house_b', 'tower', 'warehouse']

/** Props that hang over water or lie flat get no blob. */
const NO_BLOB: PropId[] = ['dock', 'bridge', 'boat', 'ramp', 'fence']

interface Placed { model: PropId; matrix: THREE.Matrix4; pos: THREE.Vector3; radius: number; blob: number; level?: Level }

export class Items {
  private props: Placed[]
  private rings: THREE.InstancedMesh
  private hill = band(0xf0ead8, false)
  private zone = band(0xe2603f, true)
  private trail = 0
  private level = new Map<string, Level>()

  constructor(scene: THREE.Scene, private map: MapDef) {
    this.props = map.props.map((p) => {
      const [w, h, d] = PROPS[p.model].size
      return {
        model: p.model,
        matrix: new THREE.Matrix4().makeRotationAxis(UP, (p.rot * Math.PI) / 2).setPosition(p.pos.x, p.pos.y, p.pos.z),
        pos: new THREE.Vector3(p.pos.x, p.pos.y + h / 2, p.pos.z),
        radius: Math.hypot(w, h, d) / 2,
        blob: NO_BLOB.includes(p.model) ? 0 : Math.max(w, d) * 0.68,
      }
    })
    const ring = new THREE.RingGeometry(0.55, 0.72, 16).rotateX(-Math.PI / 2)
    this.rings = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.65, depthWrite: false }), map.pickups.length || 1)
    this.rings.setColorAt(0, new THREE.Color())
    this.rings.frustumCulled = false
    scene.add(this.rings, this.hill, this.zone)
  }

  /** Levels for things that move, remembered by key. */
  private pick(key: string, at: THREE.Vector3, camera: THREE.Camera, d: Detail): Level {
    const level = levelOf(this.level.get(key), at.distanceTo(camera.position), d)
    this.level.set(key, level)
    return level
  }

  update(view: Snapshot, camera: THREE.Camera, focus: THREE.Vector3, d: Detail, pool: Pool, time: number, dt: number, fx: Effects) {
    for (const p of this.props) {
      const away = p.pos.distanceTo(camera.position)
      if (away - p.radius > d.distance) continue
      p.level = d.distance === Infinity && BUILDINGS.includes(p.model) ? 1 : levelOf(p.level, away - p.radius, d)
      const casts = Math.hypot(p.pos.x - focus.x, p.pos.z - focus.z) - p.radius < d.shadows
      pool.add(p.model, p.level, p.matrix, { shadow: casts ? casterOf(p.level) : 0 })
      if (!casts && p.blob) pool.blob(p.pos.x, p.matrix.elements[13], p.pos.z, p.blob)
    }

    const o = new THREE.Object3D(), colour = new THREE.Color()
    let rings = 0
    for (const p of view.pickups) {
      if (!p.available) continue
      o.position.set(p.pos.x, p.pos.y + 0.55 + Math.sin(time * 2.4 + p.id) * 0.13, p.pos.z)
      o.rotation.set(0, time * 1.6 + p.id, p.kind === 'health' ? 0 : 0.25)
      o.scale.setScalar(p.kind === 'health' ? 1 : 1.35)
      o.updateMatrix()
      pool.add(p.kind, this.pick(`pickup${p.id}`, o.position, camera, d), o.matrix)
      if (rings < this.rings.instanceMatrix.count) {
        o.position.set(p.pos.x, p.pos.y + 0.06, p.pos.z)
        o.rotation.set(0, 0, 0)
        o.scale.setScalar(1 + Math.sin(time * 3 + p.id) * 0.08)
        o.updateMatrix()
        this.rings.setMatrixAt(rings, o.matrix)
        this.rings.setColorAt(rings++, colour.set(p.kind === 'health' ? 0xff8c74 : 0x7fe6d4))
      }
    }
    this.rings.count = rings
    this.rings.visible = rings > 0
    this.rings.instanceMatrix.needsUpdate = true
    this.rings.instanceColor!.needsUpdate = true

    this.trail += dt
    const smoke = this.trail > 0.025
    if (smoke) this.trail = 0
    for (const r of view.projectiles) {
      const dir = new THREE.Vector3(r.vel.x, r.vel.y, r.vel.z).normalize()
      o.position.set(r.pos.x, r.pos.y, r.pos.z)
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir)
      o.scale.setScalar(1)
      o.updateMatrix()
      pool.add('rocket_shell', this.pick(`rocket${r.id}`, o.position, camera, d), o.matrix)
      if (smoke) fx.smoke(o.position.addScaledVector(dir, -0.4))
    }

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
  }
}
