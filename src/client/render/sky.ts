// Sky, sun or moon, stars, clouds and whatever drifts in the air. All colours come from the map's look.
import * as THREE from 'three'
import type { Box, MapDef, MapLook } from '../../shared/types.ts'

export function noise(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}

export const sunDirection = (look: MapLook) => new THREE.Vector3(look.sun.x, look.sun.y, look.sun.z).normalize()

export function sky(look: MapLook): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uSun: { value: sunDirection(look) }, uNight: { value: look.night ? 1 : 0 }, sunColour: { value: new THREE.Color(look.sunColour) },
      haze: { value: new THREE.Color(look.haze) }, low: { value: new THREE.Color(look.skyLow) }, top: { value: new THREE.Color(look.skyTop) },
    },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uSun, haze, low, top, sunColour; uniform float uNight; varying vec3 vD;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      void main(){ vec3 d = normalize(vD);
        vec3 c = mix(haze, low, smoothstep(-0.02, 0.1, d.y));
        c = mix(c, mix(low, top, 0.6), smoothstep(0.06, 0.3, d.y)); c = mix(c, top, smoothstep(0.22, 0.8, d.y));
        float s = max(dot(d, uSun), 0.0);
        if (uNight < 0.5) c += sunColour * (pow(s, 8.0) * 0.14 + pow(s, 700.0) * 1.4 + smoothstep(0.9993, 0.9996, s) * 3.0);
        else {
          // A round moon with darker seas, and stars that thin out towards the horizon.
          vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), up = cross(side, uSun);
          vec2 m = vec2(dot(d, side), dot(d, up));
          float moon = smoothstep(0.044, 0.042, length(m)) * step(0.0, dot(d, uSun));
          c += sunColour * pow(s, 60.0) * 0.12;
          c = mix(c, sunColour * (1.1 - 0.3 * step(0.62, hash(vec3(floor(m * 60.0), 2.0)))), moon);
          vec3 cell = floor(d * 150.0);
          c += vec3(0.9, 0.95, 1.0) * step(0.9972, hash(cell)) * smoothstep(0.08, 0.5, d.y) * (0.35 + 0.65 * hash(cell + 7.0)) * (1.0 - moon);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), mat)
  m.frustumCulled = false
  return m
}

/** Ten banks of round puffs. Only those in view are drawn. */
export class Clouds {
  readonly mesh: THREE.InstancedMesh
  private banks: { sphere: THREE.Sphere; puffs: THREE.Matrix4[] }[] = []
  private shown = ''
  constructor(look: MapLook, radius: number) {
    const colour = new THREE.Color(look.skyLow).lerp(new THREE.Color(look.night ? look.skyTop : 0xffffff), look.night ? 0.55 : look.air === 'ash' || look.air === 'rain' ? 0.1 : 0.55)
    // Round puffs with a flat, shaded underside.
    const puff = new THREE.SphereGeometry(0.5, 12, 5), P = puff.attributes.position, tone: number[] = []
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i), l = look.night ? 1 : THREE.MathUtils.lerp(0.8, 1.04, THREE.MathUtils.smoothstep(y, -0.3, 0.3))
      P.setY(i, Math.max(-0.16, y))
      tone.push(l, l, Math.min(1.04, l * 1.03))
    }
    puff.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3))
    this.mesh = new THREE.InstancedMesh(puff, new THREE.MeshBasicMaterial({ color: colour, fog: false, vertexColors: true }), 70)
    const o = new THREE.Object3D()
    for (let c = 0; c < 10; c++) {
      const a = c * 0.63 + noise(c, 1), r = Math.max(230, radius + 110) + noise(c, 2) * 120, y = 62 + radius * 0.12 + noise(c, 3) * 60
      const puffs: THREE.Matrix4[] = []
      for (let p = 0; p < 7; p++) {
        const t = p - 3, big = 13 + (3 - Math.abs(t)) * 5 + noise(p, c) * 7
        o.position.set(Math.cos(a) * r - Math.sin(a) * t * 9, y, Math.sin(a) * r + Math.cos(a) * t * 9)
        o.rotation.y = -a
        o.scale.set(big, big * (0.55 + noise(c, p) * 0.3), big * 1.25)
        o.updateMatrix()
        puffs.push(o.matrix.clone())
      }
      this.banks.push({ sphere: new THREE.Sphere(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 62), puffs })
    }
    this.mesh.frustumCulled = false
  }

  update(frustum: THREE.Frustum) {
    const seen = this.banks.filter((b) => frustum.intersectsSphere(b.sphere)), key = seen.map((b) => this.banks.indexOf(b)).join()
    if (key === this.shown) return
    this.shown = key
    seen.flatMap((b) => b.puffs).forEach((m, i) => this.mesh.setMatrixAt(i, m))
    this.mesh.count = seen.length * 7
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** Metres of the box of air round the camera that the specks fill. */
const AIR = 36
const KINDS = {
  ash: { count: 420, fall: 0.9, wind: [0.7, 0.3], size: [0.05, 0.05], sway: 0.7 },
  dust: { count: 260, fall: 0.12, wind: [2.6, 0.9], size: [0.035, 0.035], sway: 0.5 },
  rain: { count: 900, fall: 21, wind: [2.2, 0.6], size: [0.012, 0.75], sway: 0 },
} as const

/** The height of the highest roof over every square metre, so that nothing falls indoors. */
function roofs(boxes: Box[], radius: number) {
  const n = Math.ceil(radius) * 2, tops = new Float32Array(n * n).fill(-1e3), cell = (v: number) => Math.min(n, Math.max(0, Math.round(v + n / 2)))
  for (const { min, max } of boxes) for (let z = cell(min.z); z < cell(max.z); z++) for (let x = cell(min.x); x < cell(max.x); x++) tops[z * n + x] = Math.max(tops[z * n + x], max.y)
  const map = new THREE.DataTexture(tops, n, n, THREE.RedFormat, THREE.FloatType)
  map.needsUpdate = true
  return { map, n }
}

/** Flakes, dust or rain that surround the camera wherever it goes. Moves on the GPU. */
export function air({ look, boxes, radius }: MapDef): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null {
  if (look.air === 'none') return null
  const k = KINDS[look.air], geo = new THREE.InstancedBufferGeometry(), seed = new Float32Array(k.count * 4)
  const quad = new THREE.PlaneGeometry(1, 1)
  geo.setAttribute('position', quad.attributes.position)
  geo.setIndex(quad.index)
  for (let i = 0; i < seed.length; i++) seed[i] = noise(i, 17)
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4))
  geo.instanceCount = k.count
  const roof = roofs(boxes, radius), colour = new THREE.Color(look.air === 'ash' ? 0xb9b2a8 : look.air === 'dust' ? look.haze : 0xbcd3dc)
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, colour: { value: colour }, uFall: { value: k.fall }, uWind: { value: new THREE.Vector2(...k.wind) },
      uSize: { value: new THREE.Vector2(...k.size) }, uSway: { value: k.sway }, uRoofs: { value: roof.map }, uWide: { value: roof.n }, uEmber: { value: look.air === 'ash' ? 0.14 : 0 }, uRain: { value: look.air === 'rain' ? 1 : 0 },
    },
    vertexShader: `attribute vec4 seed; uniform float uTime, uFall, uSway, uEmber, uRain; uniform vec2 uWind, uSize; uniform sampler2D uRoofs; uniform float uWide; varying float vA; varying float vHot;
      void main(){
        float own = 0.7 + seed.w * 0.6;
        vec3 at = seed.xyz * ${AIR}.0 + vec3(uWind.x, -uFall, uWind.y) * uTime * own + vec3(sin(uTime * own + seed.x * 40.0), 0.0, cos(uTime * 0.8 * own + seed.z * 40.0)) * uSway;
        vec3 rel = mod(at - cameraPosition, ${AIR}.0) - ${AIR / 2}.0;
        vec3 w = cameraPosition + rel;
        vHot = step(seed.w, uEmber);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = mix(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), normalize(vec3(-uWind.x, uFall, -uWind.y)), uRain);
        float away = length(rel);
        vec2 over = w.xz / uWide + 0.5;
        bool dry = all(lessThan(abs(over - 0.5), vec2(0.5))) && w.y < texture2D(uRoofs, over).r;
        w += (right * position.x * uSize.x + up * position.y * uSize.y) * (0.7 + seed.y * 0.7);
        vA = (1.0 - smoothstep(${AIR * 0.3}, ${AIR / 2}.0, away)) * smoothstep(0.6, 2.0, away) * (dry ? 0.0 : 1.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `uniform vec3 colour; uniform float uRain; varying float vA; varying float vHot;
      void main(){ gl_FragColor = vec4(mix(colour, vec3(2.4, 0.7, 0.15), vHot), vA * mix(0.75, 0.34, uRain));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  return mesh
}
