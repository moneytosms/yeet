// Instanced props, pickups, rockets and the mode objectives.
import * as THREE from 'three'
import { PROPS } from '../../shared/props.ts'
import type { MapDef, PropId, Snapshot } from '../../shared/types.ts'
import { TEAM_COLOURS } from './actors.ts'
import type { Effects } from './effects.ts'
import { Batch, flat, type Model } from './models.ts'
import type { StandName } from './standins.ts'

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

export class Items {
  private props = new Map<PropId, { batch: Batch; list: { matrix: THREE.Matrix4; at: THREE.Sphere }[] }>()
  private health: Batch
  private rockets: Batch
  private flags: Batch
  private rings: THREE.InstancedMesh
  private hill = band(0xf0ead8, false)
  private zone = band(0xe2603f, true)
  private frustum = new THREE.Frustum()
  private trail = 0
  /** Set by quality. */
  distance = 200

  constructor(scene: THREE.Scene, models: Record<StandName, Model>, private map: MapDef) {
    for (const id of new Set(map.props.map((p) => p.model))) {
      const [w, h, d] = PROPS[id].size
      const list = map.props.filter((p) => p.model === id).map((p) => ({
        matrix: new THREE.Matrix4().makeRotationAxis(UP, (p.rot * Math.PI) / 2).setPosition(p.pos.x, p.pos.y, p.pos.z),
        at: new THREE.Sphere(new THREE.Vector3(p.pos.x, p.pos.y + h / 2, p.pos.z), Math.hypot(w, h, d) / 2),
      }))
      this.props.set(id, { batch: new Batch(scene, flat(models[id]), list.length), list })
    }
    this.health = new Batch(scene, flat(models.health), map.pickups.length, false)
    this.rockets = new Batch(scene, flat(models.rocket_shell), 24, false)
    this.flags = new Batch(scene, flat(models.flag), 2)
    const ring = new THREE.RingGeometry(0.55, 0.72, 24).rotateX(-Math.PI / 2)
    this.rings = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.65, depthWrite: false }), map.pickups.length)
    this.rings.setColorAt(0, new THREE.Color())
    this.rings.frustumCulled = false
    scene.add(this.rings, this.hill, this.zone)
  }

  update(view: Snapshot, camera: THREE.Camera, guns: Map<string, Batch>, time: number, dt: number, fx: Effects) {
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const grown = new THREE.Sphere()
    for (const { batch, list } of this.props.values()) {
      batch.begin()
      for (const { matrix, at } of list) {
        if (at.center.distanceTo(camera.position) > this.distance) continue
        // The margin keeps shadows from things just off screen.
        grown.copy(at).radius += 4
        if (this.frustum.intersectsSphere(grown)) batch.add(matrix)
      }
      batch.end()
    }

    const o = new THREE.Object3D(), colour = new THREE.Color()
    this.health.begin()
    let rings = 0
    for (const p of view.pickups) {
      if (!p.available) continue
      o.position.set(p.pos.x, p.pos.y + 0.55 + Math.sin(time * 2.4 + p.id) * 0.13, p.pos.z)
      o.rotation.set(0, time * 1.6 + p.id, p.kind === 'health' ? 0 : 0.25)
      o.scale.setScalar(p.kind === 'health' ? 1 : 1.35)
      o.updateMatrix()
      if (p.kind === 'health') this.health.add(o.matrix)
      else guns.get(p.kind)!.add(o.matrix)
      if (rings < this.rings.instanceMatrix.count) {
        o.position.set(p.pos.x, p.pos.y + 0.06, p.pos.z)
        o.rotation.set(0, 0, 0)
        o.scale.setScalar(1 + Math.sin(time * 3 + p.id) * 0.08)
        o.updateMatrix()
        this.rings.setMatrixAt(rings, o.matrix)
        this.rings.setColorAt(rings++, colour.set(p.kind === 'health' ? 0xff8c74 : 0x7fe6d4))
      }
    }
    this.health.end()
    this.rings.count = rings
    this.rings.visible = rings > 0
    this.rings.instanceMatrix.needsUpdate = true
    this.rings.instanceColor!.needsUpdate = true

    this.rockets.begin()
    this.trail += dt
    const smoke = this.trail > 0.025
    if (smoke) this.trail = 0
    for (const r of view.projectiles) {
      const dir = new THREE.Vector3(r.vel.x, r.vel.y, r.vel.z).normalize()
      o.position.set(r.pos.x, r.pos.y, r.pos.z)
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir)
      o.scale.setScalar(1)
      o.updateMatrix()
      this.rockets.add(o.matrix)
      if (smoke) fx.smoke(o.position.addScaledVector(dir, -0.4))
    }
    this.rockets.end()

    const { flags, hill, zone } = view.objective
    this.flags.begin()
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
      this.flags.add(o.matrix, TEAM_COLOURS[i + 1])
    })
    this.flags.end()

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
