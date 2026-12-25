// One map's land, sea, lava, sky, ground detail and lights.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { MapDef, MapLook } from '../../shared/types.ts'
import { boxesNear } from './near.ts'
import type { Occluders } from './occlude.ts'
import type { Pace } from './pace.ts'
import { GLOW } from './pool.ts'
import { air, Clouds, noise, sky, sunDirection } from './sky.ts'
import { extentOf, Terrain, type Reach } from './terrain.ts'

const fogUniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog)
/** Rough brightness of a white surface, for things that are not lit by the lights. */
const daylight = (look: MapLook) => Math.min(1, look.sunPower * 0.22 + look.ambientPower * 0.36)

async function water(map: MapDef, pace: Pace): Promise<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>> {
  // Seabed height relative to the water, for shallows and shore foam.
  const size = 512, half = extentOf(map) + 32, data = new Uint16Array(size * size), { look } = map
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const h = map.heightAt(((i + 0.5) / size) * half * 2 - half, ((j + 0.5) / size) * half * 2 - half) - map.waterY
      data[j * size + i] = THREE.DataUtils.toHalfFloat(THREE.MathUtils.clamp(h, -6, 2))
    }
    const wait = pace.rest()
    if (wait) await wait
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.HalfFloatType)
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  const mat = new THREE.ShaderMaterial({
    fog: true, transparent: true,
    uniforms: {
      ...fogUniforms(), uTime: { value: 0 }, uBed: { value: tex }, uSun: { value: sunDirection(look) },
      shallow: { value: new THREE.Color(look.waterShallow) }, deep: { value: new THREE.Color(look.waterDeep) },
      sky: { value: new THREE.Color(look.skyLow).lerp(new THREE.Color(look.skyTop), 0.6).lerp(new THREE.Color(0xffffff), look.night ? 0 : 0.25) },
      foam: { value: new THREE.Color(0xf4f1e6).multiplyScalar(daylight(look)) }, glint: { value: new THREE.Color(look.sunColour).multiplyScalar(Math.min(1.4, look.sunPower * 0.55)) },
    },
    vertexShader: `#include <fog_pars_vertex>
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      uniform float uTime; uniform sampler2D uBed; uniform vec3 uSun, shallow, deep, sky, foam, glint; varying vec3 vW;
      vec2 slope(vec2 p, vec2 d, float f, float sp){ return d * cos(dot(p, d) * f + uTime * sp) * f; }
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      // Four taps half a texel out: a shoreline without corners.
      float bedAt(vec2 uv){ vec2 o = vec2(0.6, -0.6) / ${size}.0; return 0.25 * (texture2D(uBed, uv + o.xx).r + texture2D(uBed, uv + o.xy).r + texture2D(uBed, uv + o.yx).r + texture2D(uBed, uv + o.yy).r); }
      void main(){
        vec2 p = vW.xz, uv = p / ${half * 2}.0 + 0.5;
        float bed = (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ? bedAt(uv) : -6.0;
        float depth = max(-bed, 0.0), away = distance(cameraPosition, vW);
        vec2 s = slope(p, vec2(0.8, 0.6), 0.55, 1.3) * 0.09 + slope(p, vec2(-0.3, 0.95), 1.3, 1.9) * 0.045
               + slope(p, vec2(0.95, -0.31), 2.7, 2.6) * 0.018 + slope(p, vec2(-0.7, -0.71), 0.21, 0.8) * 0.14;
        s += (vec2(vnoise(p * 1.7 + uTime * 0.6), vnoise(p * 1.7 - uTime * 0.5 + 40.0)) - 0.5) * 0.12;
        // Flatten far waves so they do not shimmer.
        s *= 1.0 - smoothstep(18.0, 85.0, away) * 0.94;
        vec3 n = normalize(vec3(-s.x, 1.0, -s.y)), v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        // Clear over sand, then the shallow colour, then the deep one, with drifts in it.
        vec3 c = mix(shallow, mix(shallow, deep, 0.6), smoothstep(0.4, 1.8, depth));
        c = mix(c, deep, smoothstep(1.4, 5.0, depth + (vnoise(p * 0.05) - 0.5) * 1.6));
        c *= 0.84 + 0.28 * max(dot(n, uSun), 0.0);
        c = mix(c, sky, fres * 0.7);
        c += glint * pow(max(dot(reflect(-uSun, n), v), 0.0), 120.0);
        // Waves run up the sand and slip back, each stretch of beach in its own time.
        float along = vnoise(p * 0.11) * 6.0 + vnoise(p * 0.5) * 1.2, swell = 0.5 + 0.5 * sin(uTime * 0.9 + along);
        float lace = vnoise(p * 3.2 + vec2(uTime * 0.25, -uTime * 0.2)) * 0.6 + vnoise(p * 7.5 - uTime * 0.3) * 0.4;
        float edge = 0.05 + 0.2 * swell, front = smoothstep(edge - 0.05, edge, depth) * (1.0 - smoothstep(edge, edge + 0.1 + 0.3 * lace, depth));
        float roll = fract(depth * 0.9 + uTime * 0.13 + along * 0.16), crest = smoothstep(0.8, 0.97, roll) * smoothstep(1.0, 0.97, roll) * smoothstep(0.42, 0.62, lace) * (1.0 - smoothstep(0.5, 1.7, depth)) * smoothstep(0.2, 0.4, depth);
        // Only where the bed climbs to a shore: a flat shallow river would break out in spots.
        vec2 k = vec2(0.002, 0.0), climb = vec2(texture2D(uBed, uv + k.xy).r - texture2D(uBed, uv - k.xy).r, texture2D(uBed, uv + k.yx).r - texture2D(uBed, uv - k.yx).r);
        float f = clamp(front * (0.55 + 0.45 * lace) + crest * 0.7, 0.0, 1.0) * smoothstep(0.03, 0.1, length(climb)) * (1.0 - smoothstep(120.0, 260.0, away));
        c = mix(c, foam, f);
        // Fades to nothing at the very edge, so land and water never meet in a hard line.
        float body = mix(0.34, 0.9, smoothstep(0.05, 1.5, depth)) + 0.1 * smoothstep(1.4, 3.0, depth);
        gl_FragColor = vec4(c, max(max(body, fres * 0.8) * smoothstep(0.0, 0.16, depth), f));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), mat)
  // A little under its nominal height: flat land at exactly that height would flicker through it.
  mesh.position.y = map.waterY - 0.05
  return mesh
}

/** Every lava pool in one mesh: dark crust plates drifting on a glowing melt. */
function lava(map: MapDef): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null {
  if (!map.lava.length) return null
  const geo = mergeGeometries(map.lava.map((l) => {
    const g = new THREE.CircleGeometry(l.radius, 40).rotateX(-Math.PI / 2).translate(l.pos.x, l.pos.y, l.pos.z)
    // The rim is hottest: 1 at the middle, 0 at the edge, in metres.
    const inner = new Float32Array(g.attributes.position.count).fill(0)
    inner[0] = l.radius
    return g.setAttribute('inner', new THREE.BufferAttribute(inner, 1))
  }))!
  const mat = new THREE.ShaderMaterial({
    fog: true, uniforms: { ...fogUniforms(), uTime: { value: 0 } },
    vertexShader: `#include <fog_pars_vertex>
      attribute float inner; varying vec3 vW; varying float vIn;
      void main(){ vW = position; vIn = inner; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      uniform float uTime; varying vec3 vW; varying float vIn;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 q = (floor(vW.xz * 4.0) + 0.5) / 4.0;
        vec2 flow = vec2(uTime * 0.16, uTime * 0.09);
        float bend = vnoise(q * 0.3 + flow * 0.6);
        // Plates: cracks open where two slow noises cross.
        float a = vnoise(q * 0.55 + flow + bend * 1.4), b = vnoise(q * 1.3 - flow * 1.2 + 9.0);
        float crack = 1.0 - smoothstep(0.02, 0.17, abs(a - 0.5) * (0.6 + b * 0.7));
        float heat = max(crack, (1.0 - smoothstep(0.25, 1.4, vIn + (b - 0.5) * 0.9)) * 0.9);
        heat = max(heat, smoothstep(0.6, 0.85, vnoise(q * 0.12 - flow * 0.5)) * 0.75);
        heat *= 0.85 + 0.15 * sin(uTime * 1.7 + bend * 9.0);
        vec3 crust = mix(vec3(0.075, 0.03, 0.025), vec3(0.22, 0.05, 0.02), b);
        vec3 melt = mix(vec3(1.0, 0.13, 0.015), vec3(2.1, 0.82, 0.16), smoothstep(0.45, 1.0, heat));
        gl_FragColor = vec4(mix(crust, melt, smoothstep(0.08, 0.5, heat)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  return new THREE.Mesh(geo, mat)
}

/** One instanced kind of ground detail. */
class Scatter {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>
  private n = 0
  private o = new THREE.Object3D()
  private c = new THREE.Color()
  constructor(scene: THREE.Object3D, geo: THREE.BufferGeometry, private max: number, side: THREE.Side = THREE.FrontSide) {
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ side }), max)
    this.mesh.setColorAt(0, this.c)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.count = 0
    scene.add(this.mesh)
  }
  /** Lets the tips move in the wind. Returns its clock. */
  wind(): { value: number } {
    const time = { value: 0 }, m = this.mesh.material
    m.vertexColors = true
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = time
      s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <project_vertex>', `
        vec2 root = instanceMatrix[3].xz;
        float gust = sin(uTime * 1.7 + root.x * 0.5 + root.y * 0.35) + 0.5 * sin(uTime * 4.1 + root.x * 1.9);
        transformed.xz += vec2(0.05, 0.03) * gust * smoothstep(0.0, 0.3, transformed.y);
        #include <project_vertex>`)
        // Both sides of a blade are lit from above, like the ground it stands on.
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
    }
    return time
  }
  begin() { this.n = 0 }
  add(x: number, y: number, z: number, turn: number, size: number, colour: THREE.ColorRepresentation) {
    if (this.n >= this.max) return
    this.o.position.set(x, y, z)
    this.o.rotation.y = turn
    this.o.scale.setScalar(size)
    this.o.updateMatrix()
    this.mesh.setMatrixAt(this.n, this.o.matrix)
    this.mesh.setColorAt(this.n++, this.c.set(colour))
  }
  end() {
    this.mesh.count = this.n
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }
}

/** One small colour grade: a touch more contrast and colour, warm lights over cool shade. It rides on the tone curve, so it costs no extra pass. */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  vec3 c = sqrt(clamp(NeutralToneMapping(color), 0.0, 1.0));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  float l = dot(c, vec3(0.21, 0.72, 0.07));
  c = mix(vec3(l), c, 1.07) + mix(vec3(-0.012, 0.004, 0.008), vec3(0.014, 0.004, -0.012), smoothstep(0.1, 0.8, l));
  c = max(c, 0.0);
  return c * c;
}`)
/** How each map is exposed and how strong its sun stands against the sky. */
const GRADES: Partial<Record<MapDef['id'], { exposure: number; sun: number; sky: number }>> = {
  island: { exposure: 1.05, sun: 1.1, sky: 1 }, volcano: { exposure: 1.06, sun: 1.12, sky: 1 },
  canyon: { exposure: 0.99, sun: 1.1, sky: 0.94 }, city: { exposure: 1.12, sun: 1, sky: 1.05 },
}
export const grade = (map: MapDef) => GRADES[map.id] ?? { exposure: 1.02, sun: 1, sky: 1 }

/** Looks are written against plain light sums; these bring them to what the tone curve needs. */
const SUN_GAIN = 1.05, AMBIENT_GAIN = 1.8, NIGHT_GAIN = 2.5

const bright = (c: THREE.Color) => c.r * 0.21 + c.g * 0.72 + c.b * 0.07
/** The tone curve crushes dark ground, so by day dark maps get up to half as much light again, as an eye would adapt. */
export function adapt(look: MapLook) {
  const land = [...look.ground, ...look.cliff].reduce((sum, c) => sum + bright(new THREE.Color(c)), 0) / (look.ground.length + look.cliff.length)
  return look.night ? 1 : Math.min(1.5, Math.max(1, Math.sqrt(0.16 / land)))
}
/** A strongly tinted sun would drain every other colour from what it lights, so the tint has a limit. */
export function sunTint(look: MapLook) {
  const c = new THREE.Color(look.sunColour), least = Math.max(c.r, c.g, c.b) * 0.46
  return c.setRGB(Math.max(c.r, least), Math.max(c.g, least), Math.max(c.b, least))
}
/** Light from below. By day it stays bright enough to see into tunnels and under roofs. */
export function bounce(look: MapLook) {
  const c = new THREE.Color(look.ambientGround)
  return look.night ? c : c.multiplyScalar(Math.max(1, 0.19 / bright(c)))
}

export class World {
  /** Everything here belongs to this map and goes with it. */
  private group = new THREE.Group()
  private terrain!: Terrain
  private water!: Awaited<ReturnType<typeof water>>
  private lava
  private sky
  private air
  private clouds
  readonly sun: THREE.DirectionalLight
  private sunDir
  private grass: Scatter
  private pebbles: Scatter
  private flowers: Scatter
  private blades: THREE.Color[]
  private tuftAt = new THREE.Vector2(1e9, 1e9)
  private time = 0
  private sway: { value: number }[] = []
  /** Below 1 while steep, busy ground would take more than its share of triangles. */
  private thrift = 1
  private fog
  /** Set by quality: how far each terrain tier and the grass reach. */
  tiers: Reach = { near: 20, mid: 60, far: Infinity }
  tufts = 20

  static async create(scene: THREE.Scene, map: MapDef, pace: Pace, progress: (done: number) => void): Promise<World> {
    const w = new World(scene, map)
    w.water = await water(map, pace)
    progress(0.2)
    w.terrain = await Terrain.create(scene, map, pace, (done) => progress(0.2 + done * 0.8))
    w.group.add(w.water)
    scene.add(w.group)
    scene.fog = w.fog
    GLOW.value = map.look.night ? 1.7 : 0.35
    return w
  }

  private constructor(private scene: THREE.Scene, private map: MapDef) {
    const { look } = map
    this.fog = new THREE.Fog(look.haze, look.hazeFrom, look.hazeTo)
    this.sunDir = sunDirection(look)
    const eye = adapt(look), g = grade(map)
    this.sun = new THREE.DirectionalLight(sunTint(look), look.sunPower * SUN_GAIN * eye * g.sun)
    const hemi = new THREE.HemisphereLight(look.ambientSky, bounce(look), look.ambientPower * eye * g.sky * (look.night ? NIGHT_GAIN : AMBIENT_GAIN))
    // Cool bounce light from the far side, so shaded faces keep their colour.
    const fill = new THREE.DirectionalLight(look.ambientSky, look.ambientPower * eye * 0.55)
    fill.position.set(-this.sunDir.x, 0.35, -this.sunDir.z)
    const s = this.sun.shadow
    s.camera.near = 1
    s.camera.far = 190
    s.bias = -0.0005
    s.normalBias = 0.07
    s.radius = 4
    this.sky = sky(look)
    this.lava = lava(map)
    this.air = air(map)
    this.clouds = new Clouds(look, map.radius)
    // Single leaning triangles, lit as the ground is: grass is everywhere, so every triangle counts.
    const flat = (list: THREE.BufferGeometry[]) => mergeGeometries(list)!
    const blades = (n: number, spread: number, tall: number) => {
      const pos: number[] = [], nor: number[] = [], col: number[] = []
      for (let i = 0; i < n; i++) {
        const a = i * 2.4, r = spread * Math.sqrt((i + 0.3) / n), x = Math.cos(a) * r, z = Math.sin(a) * r, t = a * 1.7, h = tall * (0.6 + 0.4 * noise(i, 3)), w = 0.026
        pos.push(x - Math.cos(t) * w, -0.03, z - Math.sin(t) * w, x + Math.cos(t) * w, -0.03, z + Math.sin(t) * w, x * 1.7 + Math.sin(t) * 0.05, h, z * 1.7 + Math.cos(t) * 0.05)
        nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0)
        col.push(0.74, 0.74, 0.74, 0.74, 0.74, 0.74, 1.22, 1.22, 1.1)
      }
      const g = new THREE.BufferGeometry()
      for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3))
      return g
    }
    this.grass = new Scatter(this.group, blades(9, 0.17, 0.3), 1700, THREE.DoubleSide)
    this.sway.push(this.grass.wind())
    this.pebbles = new Scatter(this.group, new THREE.IcosahedronGeometry(0.085, 0).scale(1.1, 0.6, 0.85).translate(0, 0.02, 0), 350)
    const petal = (x: number, y: number, z: number, w: number, d: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z)
    this.flowers = new Scatter(this.group, flat([petal(0, 0.2, 0, 0.13, 0.05), petal(0, 0.201, 0, 0.05, 0.13), petal(0.15, 0.14, 0.11, 0.09, 0.09), petal(-0.1, 0.12, 0.14, 0.08, 0.08)]), 250)
    // Blades match the ground they stand on, a little brighter at the tips.
    const lift = (c: number, by: number) => new THREE.Color(c).multiplyScalar(by)
    this.blades = [lift(look.ground[1], 1.12), lift(look.ground[0], 1.1)]
    this.group.add(this.sky, this.clouds.mesh, this.sun, this.sun.target, hemi, fill)
    if (this.lava) this.group.add(this.lava)
    if (this.air) this.group.add(this.air)
  }

  setShadows(mapSize: number, reach: number) {
    const s = this.sun.shadow
    this.sun.castShadow = mapSize > 0
    if (!mapSize) return
    if (s.mapSize.x !== mapSize) { s.mapSize.set(mapSize, mapSize); s.map?.dispose(); s.map = null }
    s.camera.left = s.camera.bottom = -reach
    s.camera.right = s.camera.top = reach
    s.camera.updateProjectionMatrix()
  }

  private placeDetails(cx: number, cz: number) {
    this.tuftAt.set(cx, cz)
    const { map } = this, { look } = map, gap = 0.75, r = this.tufts, boxes = boxesNear(map.boxes, cx, cz, r)
    for (const s of [this.grass, this.pebbles, this.flowers]) s.begin()
    for (let gz = Math.floor((cz - r) / gap); gz * gap < cz + r; gz++) for (let gx = Math.floor((cx - r) / gap); gx * gap < cx + r; gx++) {
      const n = noise(gx, gz)
      if (n > 0.42) continue
      const x = (gx + noise(gz, gx)) * gap, z = (gz + noise(gx + 7, gz)) * gap
      if (Math.hypot(x - cx, z - cz) > r) continue
      const h = map.heightAt(x, z), y = h
      if (y < map.waterY + 0.25 || Math.abs(map.heightAt(x + 0.5, z) - h) + Math.abs(map.heightAt(x, z + 0.5) - h) > 0.6) continue
      if (map.lava.some((l) => Math.hypot(x - l.pos.x, z - l.pos.z) < l.radius + 1.5 && y < l.pos.y + 3)) continue
      if (boxes.some((b) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.min.y < y + 0.5 && b.max.y > y - 0.5)) continue
      const road = this.terrain.road(x, z), turn = n * 40, size = 0.7 + noise(gx, gz + 3) * 0.8
      const grassy = y > map.waterY + 1.6 && road < 0.24
      // Flowers and tufts gather in drifts.
      const drift = noise(Math.floor(x / 5), Math.floor(z / 5))
      const stone = () => this.pebbles.add(x, y, z, turn, size, road > 0.24 ? look.road : n % 0.02 < 0.01 ? look.cliff[1] : look.shore)
      if (!grassy) { if (n < 0.09 && road < 0.75) stone() }
      else if (drift > 0.72 && n < 0.09 * look.tufts) this.flowers.add(x, y, z, turn, size, drift > 0.9 ? 0xd9694f : drift > 0.81 ? 0xf4efdc : 0xe58f9d)
      else if (n < 0.014 + (1 - look.tufts) * 0.03) stone()
      else if (n < (0.14 + drift * 0.28) * look.tufts) this.grass.add(x, y, z, turn, size, this.blades[n < 0.2 ? 0 : 1])
    }
    for (const s of [this.grass, this.pebbles, this.flowers]) s.end()
  }

  /** The menu view looks across the whole map, so push the haze back. */
  haze(far: boolean) {
    const { hazeFrom, hazeTo } = this.map.look, r = this.map.radius
    this.fog.near = far ? Math.max(hazeFrom, r * 1.5) : hazeFrom
    this.fog.far = far ? Math.max(hazeTo, r * 5) : hazeTo
  }

  /** Whether the ground between the camera and your head is left out. */
  cut(on: boolean) { this.terrain.cut(on) }

  /** load is the last picture's triangles over the budget. focus is the point shadows and fine detail follow. */
  update(camera: THREE.Camera, frustum: THREE.Frustum, walls: Occluders, focus: THREE.Vector3, zoom: number, dt: number, load: number) {
    this.time += dt
    this.water.material.uniforms.uTime.value = this.terrain.time.value = this.time
    for (const b of this.sway) b.value = this.time
    if (this.lava) this.lava.material.uniforms.uTime.value = this.time
    if (this.air) this.air.material.uniforms.uTime.value = this.time
    this.sky.position.copy(camera.position)
    this.clouds.update(frustum)
    // Snap the shadow box to whole texels so edges do not crawl.
    const s = this.sun.shadow, d = this.sunDir
    const texel = (s.camera.right - s.camera.left) / s.mapSize.x
    const right = new THREE.Vector3(d.z, 0, -d.x).normalize(), up = new THREE.Vector3().crossVectors(d, right)
    const t = focus.clone()
    t.addScaledVector(right, Math.round(t.dot(right) / texel) * texel - t.dot(right))
    t.addScaledVector(up, Math.round(t.dot(up) / texel) * texel - t.dot(up))
    this.sun.target.position.copy(t)
    this.sun.position.copy(t).addScaledVector(d, 100)
    if (load > 1) this.thrift = Math.max(0.35, this.thrift * 0.85)
    else if (load < 0.85) this.thrift = Math.min(1, this.thrift * 1.002)
    const { near, mid, far } = this.tiers
    this.terrain.update(focus, frustum, walls, { near: near * this.thrift, mid: mid * this.thrift, far: far * this.thrift }, zoom)
    for (const s of [this.grass, this.pebbles, this.flowers]) s.mesh.visible = this.tufts > 0 && s.mesh.count > 0
    if (this.tufts > 0 && Math.hypot(this.tuftAt.x - focus.x, this.tuftAt.y - focus.z) > 4) this.placeDetails(focus.x, focus.z)
  }

  refresh() { this.tuftAt.set(1e9, 1e9) }

  dispose() {
    this.terrain.dispose()
    this.group.removeFromParent()
    this.scene.fog = null
    ;(this.water.material.uniforms.uBed.value as THREE.Texture).dispose()
    this.sun.dispose()
    release(this.group)
  }
}

/** Frees the GPU side of everything under an object. */
export function release(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.geometry.dispose()
    for (const mat of [m.material].flat()) mat.dispose()
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose()
  })
}
