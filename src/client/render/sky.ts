// Sky, sun or moon, stars, clouds and whatever drifts in the air. All colours come from the map's look.
import * as THREE from 'three'
import type { Box, MapDef, MapLook } from '../../shared/types.ts'
import { SHADE } from './shade.ts'

export function noise(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}

export const sunDirection = (look: MapLook) => new THREE.Vector3(look.sun.x, look.sun.y, look.sun.z).normalize()

/** Width and height of the painted clouds, and how high up the sky they reach, in radians. */
const PANO = [2048, 512], RISE = 1.25

/** Clouds painted once, all round the horizon: heaped puffs with flat feet, wisps above. Red: how lit, green: wisps, alpha: puffs. */
function paintClouds(gl: THREE.WebGLRenderer, look: MapLook): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(PANO[0], PANO[1], { depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  const puffs: THREE.Vector4[] = [], sun = sunDirection(look)
  for (let c = 0; c < 13; c++) {
    const az = (c / 13 + noise(c, 1) * 0.05) * Math.PI * 2, wide = 0.1 + noise(c, 2) * 0.17, foot = 0.07 + noise(c, 3) ** 1.5 * 0.5
    for (let p = 0; p < 11; p++) {
      const t = (p / 10) * 2 - 1, big = wide * (0.2 + 0.24 * noise(c, p + 20)) * (1.15 - t * t * 0.8)
      puffs.push(new THREE.Vector4(az + t * wide, foot + big * 0.35 + (1 - t * t) * wide * 0.32 * noise(p, c + 40), big, foot))
    }
  }
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { puffs: { value: puffs }, uSun: { value: new THREE.Vector2(Math.atan2(sun.z, sun.x), Math.asin(sun.y)) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform vec4 puffs[${puffs.length}]; uniform vec2 uSun; varying vec2 vUv;
      float hash(vec2 p){ p.x = mod(p.x, 512.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      // n is how many steps go round the sky, so that both ends meet.
      float vnoise(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); float a = mod(i.x, n), b = mod(i.x + 1.0, n); return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x), mix(hash(vec2(a, i.y + 1.0)), hash(vec2(b, i.y + 1.0)), f.x), f.y); }
      float fbm(vec2 p, float n){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p, n); p *= 2.0; n *= 2.0; a *= 0.5; } return s; }
      void main(){
        float az = vUv.x * 6.28319, el = vUv.y * ${RISE};
        vec2 at = vec2(vUv.x * 64.0, el * 10.0);
        // Ragged by a little noise, so the puffs are not balls.
        vec2 w = (vec2(fbm(at, 64.0), fbm(at + 71.0, 64.0)) - 0.5) * 0.05 + (vec2(vnoise(at * 6.0, 384.0), vnoise(at * 6.0 + 9.0, 384.0)) - 0.5) * 0.008;
        float body = 0.0, top = -1.0, light = 0.0, weight = 0.0;
        for (int i = 0; i < ${puffs.length}; i++) {
          vec4 p = puffs[i]; float dx = az + w.x - p.x; dx -= 6.28319 * floor(dx / 6.28319 + 0.5); dx *= cos(el);
          vec2 d = vec2(dx, el + w.y - p.y) / p.z; float r = dot(d, d);
          float foot = smoothstep(p.w - 0.004, p.w + 0.016, el + w.y * 0.35);
          body = max(body, (1.0 - smoothstep(0.62, 1.05, r)) * foot);
          if (r < 1.0) {
            float h = sqrt(1.0 - r), k = exp(h * p.z * 60.0); float turn = uSun.x - p.x; vec3 l = normalize(vec3(sin(turn) * 0.6, 0.75, 0.25 + 0.35 * -cos(turn)));
            light += k * (dot(vec3(d, h), l) * 0.5 + 0.5) * (0.62 + 0.38 * smoothstep(0.0, 0.09, el - p.w)); weight += k;
          }
        }
        float wisp = smoothstep(0.5, 0.86, fbm(vec2(vUv.x * 16.0 + fbm(at * 0.5, 32.0) * 1.4, el * 9.0), 16.0) ) * smoothstep(0.25, 0.6, el) * (1.0 - smoothstep(0.95, ${RISE}, el));
        gl_FragColor = vec4(weight > 0.0 ? light / weight : 0.7, wisp, 0.0, body);
      }`,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), was = gl.getRenderTarget()
  quad.frustumCulled = false
  scene.add(quad)
  gl.setRenderTarget(target)
  gl.render(scene, new THREE.Camera())
  gl.setRenderTarget(was)
  quad.geometry.dispose()
  mat.dispose()
  return target
}

export interface Sky { mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; dispose(): void }
export function sky(gl: THREE.WebGLRenderer, look: MapLook): Sky {
  const clouds = paintClouds(gl, look), white = new THREE.Color(look.sunColour).lerp(new THREE.Color(0xffffff), 0.55), low = new THREE.Color(look.skyLow), top = new THREE.Color(look.skyTop)
  const { night, air } = look
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      ...SHADE, sunColour: { value: new THREE.Color(look.sunColour) }, low: { value: low }, top: { value: top }, uClouds: { value: clouds.texture }, uTime: { value: 0 },
      bright: { value: night ? low.clone().multiplyScalar(1.5) : air === 'ash' ? white.clone().multiplyScalar(0.8) : white.multiplyScalar(1.08) },
      shaded: { value: night ? top.clone().multiplyScalar(1.3) : low.clone().lerp(top, air === 'ash' ? 0.62 : 0.42).multiplyScalar(air === 'ash' ? 0.62 : 0.86) },
    },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uHaze, uSunGlow, uSunDir, low, top, sunColour, bright, shaded; uniform sampler2D uClouds; uniform float uTime; varying vec3 vD;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      void main(){ vec3 d = normalize(vD);
        float s = max(dot(d, uSunDir), 0.0), up = max(d.y, 0.0);
        // The same haze the land fades into, then low sky, then high sky.
        vec3 haze = mix(uHaze, uSunGlow, pow(s, 6.0) * 0.7);
        vec3 c = mix(low, top, 1.0 - exp(-up * 3.4));
        c = mix(haze, c, 1.0 - exp(-up * 11.0));
        ${night ? `
        // A round moon with darker seas and a wide ring of light, and stars that thin out towards the horizon.
        vec3 side = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), over = cross(side, uSunDir);
        vec2 m = vec2(dot(d, side), dot(d, over));
        float moon = smoothstep(0.05, 0.0485, length(m)) * step(0.0, dot(d, uSunDir)), seas = smoothstep(0.012, 0.018, length(m - vec2(0.012, 0.01))) * smoothstep(0.008, 0.013, length(m + vec2(0.016, 0.014)));
        c += sunColour * (pow(s, 40.0) * 0.1 + pow(s, 400.0) * 0.16);
        vec3 cell = d * 130.0, id = floor(cell); float star = step(0.9962, hash(id)) * (1.0 - smoothstep(0.05, 0.42, length(fract(cell) - 0.5)));
        c += vec3(0.85, 1.0, 0.98) * star * smoothstep(0.1, 0.5, d.y) * (0.4 + 0.9 * hash(id + 7.0)) * (1.0 - moon);
        c = mix(c, sunColour * (1.25 - 0.28 * (1.0 - seas)), moon);` : `
        c += sunColour * (pow(s, 7.0) * 0.16 + pow(s, 60.0) * 0.22 + pow(s, 900.0) * 1.2 + smoothstep(0.9990, 0.9994, s) * 6.0);`}
        float around = atan(d.z, d.x) / 6.28319, el = asin(clamp(d.y, -1.0, 1.0)) / ${RISE};
        if (el > 0.0 && el < 1.0) {
          vec2 uv = vec2(around + uTime * 0.0004, el), gx = dFdx(uv), gy = dFdy(uv);
          // Where the circle closes, the step in the angle is not a real one.
          gx.x = fract(gx.x + 0.5) - 0.5; gy.x = fract(gy.x + 0.5) - 0.5;
          vec4 t = textureGrad(uClouds, uv, gx, gy);
          vec3 puff = mix(shaded, bright, smoothstep(0.32, 0.86, t.r)) + sunColour * pow(s, 10.0) * ${night ? '0.1' : '0.3'};
          c = mix(c, mix(c, bright, ${night ? '0.35' : '0.75'}), t.g * 0.6);
          c = mix(c, mix(puff, haze, exp(-up * 9.0) * 0.75), t.a * ${night ? '0.75' : '0.96'});
        }
        ${night ? `
        // The rest of the city across the water, two rows deep, with some lights still on.
        if (d.y < 0.2) for (int k = 0; k < 2; k++) {
          float n = k == 0 ? 150.0 : 96.0, a = (around + 0.5) * n + float(k) * 0.4, id = floor(a), f = fract(a), tall = (k == 0 ? 0.05 : 0.02) + (k == 0 ? 0.075 : 0.055) * pow(hash(vec3(id, 3.0, float(k))), 2.0) * (0.6 + 0.8 * hash(vec3(floor(id / 7.0), 5.0, 1.0)));
          float inside = step(0.04, f) * step(d.y, tall);
          c = mix(c, uHaze * (k == 0 ? 0.62 : 0.36), inside);
          vec2 w = vec2(f * 7.0, d.y * (k == 0 ? 210.0 : 150.0)), wi = floor(w), wf = fract(w);
          float on = step(0.74, hash(vec3(wi, id + float(k) * 50.0))) * step(0.25, wf.x) * step(wf.x, 0.8) * step(0.3, wf.y) * step(wf.y, 0.78) * step(d.y, tall - 0.006) * step(0.004, d.y);
          c += inside * on * mix(vec3(1.0, 0.62, 0.3), vec3(0.5, 0.95, 0.85), step(0.8, hash(vec3(id, wi.y, 9.0)))) * (k == 0 ? 0.35 : 0.7);
        }` : ''}
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), mat)
  mesh.frustumCulled = false
  return { mesh, dispose: () => clouds.dispose() }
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
