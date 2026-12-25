// Smoke, dust, fire and sparks: soft round billows that face the camera, lit by the sun and lamps around them.
// On high they are drawn at half size after the rest (post.ts), so they can thin out where they meet a wall.
import * as THREE from 'three'
import type { Vec3 } from '../../shared/types.ts'
import { FIELD, HAZE, SHADE } from './shade.ts'

export interface Puff { life: number; max: number; size: number; grow: number; gravity: number; drag: number; pos: THREE.Vector3; vel: THREE.Vector3; color: THREE.Color; /** 1 while still on fire. */ heat: number; seed: number; away: number }

/** What post.ts lends them on high: how far things behind are. */
export const BEHIND = { uDepth: { value: null as THREE.Texture | null }, uLens: { value: new THREE.Vector4() }, uSoft: { value: 0 } }

const VERTEX = /* glsl */`
  attribute vec4 place, tint, more;
  varying vec2 vP; varying vec4 vTint, vMore; varying vec3 vAt, vLight, vAir; varying float vFar, vSize;
  ${FIELD}
  uniform vec3 uWarm, uCool, uGloom, uSunLight, uSkyLight;
  void main() {
    vP = position.xy * 2.0; vTint = tint; vMore = more; vSize = place.w;
    vec4 eye = viewMatrix * vec4(place.xyz, 1.0); eye.xy += position.xy * 2.0 * place.w; vFar = -eye.z;
    vAt = cameraPosition + (vec4(eye.xyz, 0.0) * viewMatrix).xyz;
    // One look at the light for the whole puff.
    vec4 air = lightField(place.xyz, false); float open = air.x * mix(air.x, 1.0, 0.75);
    vLight = uSunLight * smoothstep(0.2, 0.62, air.y);
    vAir = uSkyLight * open + uGloom * 0.32 * (1.0 - open) + (uWarm * air.z * air.z + uCool * air.w * air.w) * 0.32;
    gl_Position = projectionMatrix * eye;
  }`
const NOISE = /* glsl */`
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float billow(vec2 p){ return vnoise(p) * 0.55 + vnoise(p * 2.1 + 7.0) * 0.3 + vnoise(p * 4.3 + 19.0) * 0.15; }`
const FRAGMENT = /* glsl */`
  varying vec2 vP; varying vec4 vTint, vMore; varying vec3 vAt, vLight, vAir; varying float vFar, vSize;
  uniform highp sampler2D uDepth; uniform vec4 uLens; uniform float uSoft; uniform vec2 uView;
  ${HAZE} ${NOISE}
  /** more: seed, age 0 to 1, heat. */
  float density(vec2 p) { vec2 q = p * 1.7 + vMore.x * vec2(37.0, 91.0) + vec2(0.0, -vMore.y * 0.9); return 1.0 - length(p) * 1.15 + (billow(q) - 0.5) * 1.25; }
  void main() {
    float near = 1.0;
    if (uSoft > 0.5) {
      float d = texture2D(uDepth, gl_FragCoord.xy / uView).r, behind = uLens.z * uLens.w / (uLens.w - d * (uLens.w - uLens.z));
      near = clamp((behind - vFar) / max(vSize * 0.55, 0.05) + 0.12, 0.0, 1.0);
    }
    near *= smoothstep(0.15, 0.9, vFar);
    float r = length(vP), thick = density(vP), a = smoothstep(0.05, 0.5, thick) * smoothstep(1.0, 0.72, r) * vTint.a * near;
    if (a < 0.004) discard;
    vec3 n = vec3(vP, sqrt(max(0.0, 1.0 - min(r * r, 1.0)))), sun = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
    // Less smoke towards the sun means more light comes through.
    float lit = clamp(dot(n, sun) * 0.42 + 0.5 + (thick - density(vP + sun.xy * 0.28)) * 1.1, 0.0, 1.0), up = 0.6 + 0.4 * (vec4(n, 0.0) * viewMatrix).y;
    vec3 c = vTint.rgb * (vLight * lit + vAir * up);
    float hot = clamp(vMore.z * (0.55 + thick * 0.9), 0.0, 1.0);
    c = mix(c, mix(vec3(0.9, 0.1, 0.01), mix(vec3(2.0, 0.52, 0.09), vec3(3.2, 1.9, 0.8), smoothstep(0.62, 0.95, hot)), smoothstep(0.15, 0.6, hot)), smoothstep(0.05, 0.4, hot));
    gl_FragColor = vec4(hazed(c, vAt), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * a, a);
  }`
const SPARK = /* glsl */`
  varying vec2 vP; varying vec4 vTint;
  void main() {
    float r = length(vP), core = exp(-r * r * 26.0), halo = pow(max(0.0, 1.0 - r), 2.5);
    gl_FragColor = vec4((vTint.rgb * (halo * 0.5 + core * 1.4) + core * 0.6) * vTint.a, 1.0);
    #include <colorspace_fragment>
  }`

export class Smoke {
  private bits: Puff[]
  private next = 0
  private place; private tint; private more
  private live: Puff[] = []
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  /** `sparks` shine and only add light; others are smoke. */
  constructor(max: number, private sparks: boolean) {
    this.bits = Array.from({ length: max }, () => ({ life: 0, max: 1, size: 0.1, grow: 0, gravity: 0, drag: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), color: new THREE.Color(), heat: 0, seed: Math.random(), away: 0 }))
    const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), list = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)
    geo.index = quad.index
    geo.setAttribute('position', quad.attributes.position)
    geo.setAttribute('place', (this.place = list()))
    geo.setAttribute('tint', (this.tint = list()))
    geo.setAttribute('more', (this.more = list()))
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...SHADE, ...BEHIND, uView: { value: new THREE.Vector2(1, 1) } }, vertexShader: VERTEX, fragmentShader: sparks ? SPARK : FRAGMENT, transparent: true, depthWrite: false,
      ...(sparks ? { blending: THREE.AdditiveBlending } : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }),
    }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 4
  }
  emit(p: Vec3, color: number, size: number, life: number, spread: number, up: number, gravity: number, grow = 0, drag = 1, heat = 0): Puff {
    const b = this.bits[this.next = (this.next + 1) % this.bits.length]
    b.pos.set(p.x, p.y, p.z)
    b.vel.set((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread + up, (Math.random() - 0.5) * spread)
    b.color.set(color).multiplyScalar(0.88 + Math.random() * 0.24)
    b.size = size * (0.6 + Math.random() * 0.8)
    b.life = b.max = life * (0.7 + Math.random() * 0.6)
    b.gravity = gravity; b.grow = grow; b.drag = drag; b.heat = heat
    return b
  }
  update(dt: number, camera: THREE.Camera) {
    const { live, place, tint, more } = this
    live.length = 0
    for (const b of this.bits) {
      if (b.life <= 0) continue
      b.life -= dt
      b.vel.y -= b.gravity * dt
      b.vel.multiplyScalar(Math.max(0, 1 - b.drag * dt))
      b.pos.addScaledVector(b.vel, dt)
      b.away = b.pos.distanceToSquared(camera.position)
      live.push(b)
    }
    if (!this.sparks) live.sort((a, b) => b.away - a.away)
    live.forEach((b, i) => {
      const t = 1 - Math.max(0, b.life / b.max), wide = b.size * (1 + b.grow * (1 - (1 - t) ** 3))
      place.setXYZW(i, b.pos.x, b.pos.y, b.pos.z, this.sparks ? wide * 1.6 * (1 - t * 0.6) : wide)
      tint.setXYZW(i, b.color.r, b.color.g, b.color.b, this.sparks ? Math.min(1, (1 - t) * 2.5) : Math.min(1, t * 12 + 0.35) * Math.min(1, (1 - t) * 1.5))
      more.setXYZW(i, b.seed, t, b.heat * Math.max(0, 1 - t * 2.1), 0)
    })
    this.mesh.geometry.instanceCount = live.length
    this.mesh.visible = live.length > 0
    for (const a of [place, tint, more]) { a.clearUpdateRanges(); a.addUpdateRange(0, live.length * 4); a.needsUpdate = true }
  }
}
