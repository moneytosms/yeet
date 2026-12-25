// Muzzle flashes, tracers and bullet marks: small shaders on flat cards, one draw call each.
import * as THREE from 'three'
import type { Vec3 } from '../../shared/types.ts'

/** Seconds a muzzle flash stays on screen. */
export const FLASH_SECONDS = 0.05

const LIGHT = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide } as const
const END = '#include <colorspace_fragment>'

/** A soft lick of fire on a card 1 across. No two look the same: `turn` and the place vary it. */
export function flashCard(): { geo: THREE.BufferGeometry; mat: THREE.ShaderMaterial } {
  return {
    geo: new THREE.PlaneGeometry(1, 1),
    mat: new THREE.ShaderMaterial({
      ...LIGHT, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `varying vec2 vP; varying float vSeed;
        void main() {
          vP = uv * 2.0 - 1.0;
          mat4 m = modelMatrix;
          #ifdef USE_INSTANCING
            m = m * instanceMatrix;
          #endif
          vSeed = fract(dot(m[0].xyz, vec3(3.1, 7.7, 5.3)) * 9.0);
          gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
        }`,
      fragmentShader: `varying vec2 vP; varying float vSeed;
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x);
          float tongues = 0.5 + 0.28 * sin(a * 3.0 + vSeed * 40.0) + 0.22 * sin(a * 5.0 - vSeed * 23.0);
          float body = exp(-r * r * mix(26.0, 7.0, tongues)), core = exp(-r * r * 48.0), halo = pow(max(0.0, 1.0 - r), 3.0) * 0.22;
          vec3 c = vec3(1.0, 0.34, 0.07) * (halo + body * 0.75) + vec3(1.0, 0.56, 0.24) * body * body + vec3(1.0, 0.93, 0.78) * core;
          // It covers what is behind it a little, or fire over a green wall turns lime.
          gl_FragColor = vec4(c * smoothstep(1.0, 0.7, r), 1.0);
          ${END}
          gl_FragColor.a = clamp(body * 1.6 + core, 0.0, 1.0) * smoothstep(1.0, 0.7, r);
        }`,
    }),
  }
}

interface Streak { gone: number; from: THREE.Vector3; to: THREE.Vector3; len: number }
/** Metres a second, and the longest streak. */
const SPEED = 300, TAIL = 9

export class Tracers {
  private list: Streak[] = Array.from({ length: 64 }, () => ({ gone: Infinity, from: new THREE.Vector3(), to: new THREE.Vector3(), len: 0 }))
  private next = 0
  private mesh: THREE.InstancedMesh
  private at = new THREE.Matrix4()
  constructor(scene: THREE.Scene) {
    const geo = new THREE.BufferGeometry()
    // x: which side, y: from tail to head.
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.8, 0, 1, 0.8, 0, -1, 1, 0, 1, 1, 0], 3))
    geo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5])
    const mat = new THREE.ShaderMaterial({
      ...LIGHT,
      // The matrix carries the two ends of the streak. It always faces the camera and never gets thinner than a hair.
      vertexShader: `varying vec2 vP;
        void main() {
          vec3 a = (viewMatrix * vec4(instanceMatrix[0].xyz, 1.0)).xyz, b = (viewMatrix * vec4(instanceMatrix[1].xyz, 1.0)).xyz, p = mix(a, b, position.y);
          vec3 side = normalize(cross(b - a, p) + vec3(1e-5));
          vP = position.xy;
          p += side * position.x * max(0.014, -p.z * 0.0013) * smoothstep(0.0, 0.7, position.y);
          gl_Position = projectionMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec2 vP;
        void main() {
          float k = (1.0 - vP.x * vP.x) * vP.y * vP.y * smoothstep(1.0, 0.94, vP.y);
          gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.14), vec3(1.0, 0.86, 0.6), vP.y) * k * 0.9, 1.0);
          ${END}
        }`,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, this.list.length)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    scene.add(this.mesh)
  }
  add(from: Vec3, to: Vec3) {
    const t = this.list[this.next = (this.next + 1) % this.list.length]
    t.from.set(from.x, from.y, from.z)
    t.to.set(to.x, to.y, to.z)
    t.len = t.from.distanceTo(t.to)
    t.gone = 0
  }
  update(dt: number) {
    let n = 0
    for (const t of this.list) {
      if (t.gone > t.len + TAIL) continue
      // Already on its way in the first picture.
      const head = Math.min(t.len, t.gone + 3), tail = Math.max(0, t.gone + 3 - TAIL)
      t.gone += SPEED * dt
      if (tail >= t.len || t.len < 1.5) { t.gone = Infinity; continue }
      const e = this.at.elements, a = tail / t.len, b = head / t.len
      for (const [i, k] of (['x', 'y', 'z'] as const).entries()) { e[i] = t.from[k] + (t.to[k] - t.from[k]) * a; e[4 + i] = t.from[k] + (t.to[k] - t.from[k]) * b }
      this.mesh.setMatrixAt(n++, this.at)
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

const MARKS = 120
export class Marks {
  private mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private born = new THREE.InstancedBufferAttribute(new Float32Array(MARKS), 1)
  private time = 0
  private made = 0
  private at = new THREE.Object3D()
  private tone = new THREE.Color()
  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(1, 1)
    geo.setAttribute('born', this.born)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { uTime: { value: 0 } },
      vertexShader: `attribute float born; uniform float uTime; varying vec2 vP; varying vec3 vTone; varying float vLeft;
        void main() {
          vP = uv * 2.0 - 1.0; vTone = instanceColor; vLeft = 1.0 - smoothstep(7.0, 10.0, uTime - born);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      // A dark hole with a soft, paler rim of what was chipped away.
      fragmentShader: `varying vec2 vP; varying vec3 vTone; varying float vLeft;
        void main() {
          float r = length(vP) * (1.0 + 0.12 * sin(atan(vP.y, vP.x) * 5.0)), hole = smoothstep(0.52, 0.26, r), rim = smoothstep(1.0, 0.4, r) * 0.42;
          gl_FragColor = vec4(mix(vTone * 1.12, vTone * 0.1, hole), max(rim, hole * 0.86) * vLeft);
          #include <tonemapping_fragment>
          ${END}
        }`,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, MARKS)
    this.mesh.setColorAt(0, this.tone)
    this.mesh.frustumCulled = false
    this.wipe()
    scene.add(this.mesh)
  }
  add(p: Vec3, n: Vec3, colour: number, size: number) {
    const o = this.at, i = this.made++ % MARKS
    o.position.set(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012)
    o.lookAt(o.position.x + n.x, o.position.y + n.y, o.position.z + n.z)
    o.rotateZ(Math.random() * 6)
    o.scale.setScalar(size)
    o.updateMatrix()
    this.mesh.setMatrixAt(i, o.matrix)
    this.mesh.setColorAt(i, this.tone.set(colour))
    this.born.setX(i, this.time)
    this.mesh.count = Math.min(MARKS, this.made)
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = this.born.needsUpdate = true
  }
  wipe() { this.mesh.count = this.made = 0 }
  update(dt: number) { this.mesh.material.uniforms.uTime.value = this.time += dt }
}
