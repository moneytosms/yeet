// The ways up: zipline cables and posts, jump pads and columns of rising air. All must read from far away.
import * as THREE from 'three'
import type { MapDef, Vec3 } from '../../shared/types.ts'
import type { Frame } from './actors.ts'
import { levelOf } from './items.ts'
import { joint, type Models } from './models.ts'
import { floorBelow } from './near.ts'
import { release } from './world.ts'

const PAD = 0xff7f4a, AIR = 0x9af0e2
const vec = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z)
/** The post model holds its cable this high. */
const POST = 2.85

/** Striped cables, two crossed ribbons each, never thinner than about a pixel. */
function cables(map: MapDef): THREE.Mesh | null {
  if (!map.ziplines.length) return null
  const pos: number[] = [], out: number[] = [], along: number[] = [], idx: number[] = []
  for (const { a, b } of map.ziplines) {
    const from = vec(a), to = vec(b), dir = to.clone().sub(from), len = dir.length()
    dir.normalize()
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), up = new THREE.Vector3().crossVectors(side, dir)
    for (const s of [side, up]) {
      const n = pos.length / 3
      for (const [p, t] of [[from, 0], [to, len]] as const) for (const k of [-1, 1]) { pos.push(p.x, p.y, p.z); out.push(s.x * k, s.y * k, s.z * k); along.push(t) }
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('out', new THREE.Float32BufferAttribute(out, 3))
  geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1))
  geo.setIndex(idx)
  const light = map.look.night ? 1.1 : 0.9
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), a: { value: new THREE.Color(0xf6ead2).multiplyScalar(light) }, b: { value: new THREE.Color(0xe2603f).multiplyScalar(light) } },
    vertexShader: `#include <fog_pars_vertex>
      attribute vec3 out_; attribute float along; varying float vT;
      void main(){ vT = along; vec4 mvPosition = viewMatrix * vec4(position, 1.0);
        float thick = max(0.035, length(mvPosition.xyz) * 0.0011);
        mvPosition = viewMatrix * vec4(position + out_ * thick, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`.replaceAll('out_', 'side'),
    fragmentShader: `#include <fog_pars_fragment>
      uniform vec3 a, b; varying float vT;
      void main(){ gl_FragColor = vec4(mix(a, b, step(0.72, fract(vT / 2.4))), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  geo.setAttribute('side', geo.attributes.out)
  geo.deleteAttribute('out')
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  return mesh
}

/** Glowing columns over pads and vents, streaked with rising air. */
function columns(map: MapDef): THREE.InstancedMesh<THREE.CylinderGeometry, THREE.ShaderMaterial> | null {
  const list = [
    ...map.pads.map((p) => ({ pos: p.pos, radius: p.radius * 0.8, height: 5, colour: PAD, strength: 0.8 })),
    ...map.vents.map((v) => ({ pos: v.pos, radius: v.radius, height: v.top - v.pos.y + 1, colour: AIR, strength: 0.55 })),
  ]
  if (!list.length) return null
  const geo = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0)
  geo.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((c) => [c.height, c.strength])), 2))
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute vec2 kind; varying vec2 vUv, vKind; varying vec3 vC, vN, vTo;
      void main(){ vUv = uv; vKind = kind; vC = instanceColor; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vN = vec3(position.x, 0.0, position.z); vTo = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv, vKind; varying vec3 vC, vN, vTo;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
      /** Smooth noise that meets itself after n steps round. */
      float vnoise(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); float a = mod(i.x, n), b = mod(i.x + 1.0, n);
        return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x), mix(hash(vec2(a, i.y + 1.0)), hash(vec2(b, i.y + 1.0)), f.x), f.y); }
      void main(){
        float y = vUv.y * vKind.x;
        // Thick in the middle, nothing at the sides: light in the air, not a glass tube.
        float body = pow(abs(dot(normalize(vN.xz), normalize(vTo.xz + 1e-4))), 1.8);
        float rise = vnoise(vec2(vUv.x * 14.0, y * 0.32 - uTime * 1.3), 14.0) * 0.6 + vnoise(vec2(vUv.x * 34.0, y * 0.5 - uTime * 2.1), 34.0) * 0.4;
        float streak = smoothstep(0.5, 0.88, rise);
        float fade = pow(max(1.0 - vUv.y, 0.0), 1.3), foot = exp(-y * 1.6);
        float a = body * vKind.y * (fade * (0.12 + streak * 0.34) + foot * 0.42) * smoothstep(0.6, 3.0, length(vTo.xz));
        gl_FragColor = vec4(mix(vC, vec3(1.0), 0.2 + streak * 0.35), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4()
  list.forEach((c, i) => {
    mesh.setMatrixAt(i, m.makeScale(c.radius, c.height, c.radius).setPosition(c.pos.x, c.pos.y, c.pos.z))
    mesh.setColorAt(i, new THREE.Color(c.colour))
  })
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return mesh
}

export class Routes {
  private group = new THREE.Group()
  private columns
  private still: { kind: 'pad' | 'vent' | 'zip_post'; matrix: THREE.Matrix4; at: THREE.Vector3; solid: number }[] = []

  /** Height of a vent's fan. */
  private blades = 0

  load(models: Models) { if (models.vent) this.blades = joint(models.vent[0], 'blades').pivot.y }

  constructor(scene: THREE.Scene, private map: MapDef) {
    this.columns = columns(map)
    const lines = cables(map)
    if (lines) this.group.add(lines)
    if (this.columns) this.group.add(this.columns)
    scene.add(this.group)
    const place = (kind: 'pad' | 'vent' | 'zip_post', p: Vec3, turn: number, scale: THREE.Vector3) => {
      const at = vec(p)
      this.still.push({ kind, at, solid: 1, matrix: new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), scale) })
    }
    for (const p of map.pads) place('pad', p.pos, Math.atan2(-p.vel.x, -p.vel.z), new THREE.Vector3(1, 1, 1).setScalar(p.radius).setY(1))
    for (const p of map.vents) place('vent', p.pos, 0, new THREE.Vector3(1, 1, 1).setScalar(p.radius).setY(1))
    // Each end hangs from a post that stands on whatever is under it, stretched to fit.
    for (const { a, b } of map.ziplines) for (const [end, other] of [[a, b], [b, a]]) {
      const floor = floorBelow(map, end.x, end.y, end.z)
      // Some maps stand their own posts.
      const own = map.props.some((p) => (p.model as string) === 'zip_post' && Math.hypot(p.pos.x - end.x, p.pos.z - end.z) < 3)
      if (!own && end.y - floor < 9) place('zip_post', { x: end.x, y: floor, z: end.z }, Math.atan2(end.x - other.x, end.z - other.z), new THREE.Vector3(1, (end.y - floor) / POST, 1))
    }
  }

  update({ camera, frustum, detail, pool, time, fx, calm, subject, dt }: Frame) {
    const eye = camera.position, dx = subject.x - eye.x, dz = subject.z - eye.z, long = dx * dx + dz * dz
    if (this.columns) this.columns.material.uniforms.uTime.value = calm ? time * 0.4 : time
    for (const s of this.still) {
      if (!frustum.intersectsSphere(new THREE.Sphere(s.at, 4))) continue
      const away = s.at.distanceTo(camera.position)
      const level = levelOf(undefined, away - 1, detail)
      if (s.kind === 'zip_post') {
        // A post between the camera and you is seen through.
        const t = Math.min(1, ((s.at.x - eye.x) * dx + (s.at.z - eye.z) * dz) / (long || 1)), before = long > 0.1 && t > 0 && Math.hypot(eye.x + dx * t - s.at.x, eye.z + dz * t - s.at.z) < 0.6
        s.solid += ((before ? 0.25 : 1) - s.solid) * (1 - Math.exp(-(before ? 16 : 7) * dt))
        if (s.solid > 0.985) s.solid = 1
      }
      if (s.kind !== 'vent') { pool.add(s.kind, level, s.matrix, { solid: s.solid }); continue }
      pool.add('vent:base', level, s.matrix)
      pool.add('vent:blades', level, new THREE.Matrix4().makeRotationY(time * 9).setPosition(0, this.blades, 0).premultiply(s.matrix))
    }
    // Rings fly off each pad along the way it throws.
    for (const p of this.map.pads) {
      if (Math.hypot(p.pos.x - camera.position.x, p.pos.z - camera.position.z) > 130) continue
      for (let i = 0; i < 4; i++) {
        const t = ((time * 0.55 + i / 4) % 1) * 0.42
        const at = new THREE.Vector3(p.pos.x + p.vel.x * t, p.pos.y + 0.25 + p.vel.y * t - 11 * t * t, p.pos.z + p.vel.z * t)
        fx.signs.add({ shape: 'ring', at, along: vec(p.vel).normalize(), size: p.radius * 1.7 * (1 - t), thick: 0.13, alpha: 0.95 * (1 - t / 0.42), colour: PAD })
      }
    }
  }

  dispose() {
    this.group.removeFromParent()
    release(this.group)
  }
}
