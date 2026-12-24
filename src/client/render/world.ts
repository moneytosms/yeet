// One map's land, sea, lava, sky, ground detail and lights.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { MapDef, MapLook } from '../../shared/types.ts'
import { boxesNear } from './near.ts'
import type { Pace } from './pace.ts'
import { GLOW } from './pool.ts'
import { air, clouds, noise, sky, sunDirection } from './sky.ts'
import { extentOf, snap, Terrain, type Reach } from './terrain.ts'

const fogUniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog)
/** Rough brightness of a white surface, for things that are not lit by the lights. */
const daylight = (look: MapLook) => Math.min(1, look.sunPower * 0.22 + look.ambientPower * 0.36)

async function water(map: MapDef, pace: Pace): Promise<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>> {
  // Seabed height relative to the water, for shallows and shore foam.
  const size = 512, half = extentOf(map) + 32, data = new Uint8Array(size * size), { look } = map
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const h = map.heightAt((i / size) * half * 2 - half, (j / size) * half * 2 - half) - map.waterY
      data[j * size + i] = Math.round(THREE.MathUtils.clamp((h + 6) / 8, 0, 1) * 255)
    }
    const wait = pace.rest()
    if (wait) await wait
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat)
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
      void main(){
        vec2 uv = vW.xz / ${half * 2}.0 + 0.5;
        float bed = (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ? texture2D(uBed, uv).r * 8.0 - 6.0 : -6.0;
        float depth = max(-bed, 0.0);
        vec2 p = vW.xz;
        vec2 s = slope(p, vec2(0.8, 0.6), 0.55, 1.3) * 0.09 + slope(p, vec2(-0.3, 0.95), 1.3, 1.9) * 0.045
               + slope(p, vec2(0.95, -0.31), 2.7, 2.6) * 0.018 + slope(p, vec2(-0.7, -0.71), 0.21, 0.8) * 0.14;
        // Flatten far waves so they do not shimmer.
        s *= 1.0 - smoothstep(18.0, 85.0, distance(cameraPosition, vW)) * 0.96;
        vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 c = mix(shallow, deep, smoothstep(0.2, 2.6, depth));
        c *= 0.82 + 0.3 * max(dot(n, uSun), 0.0);
        c = mix(c, sky, fres * 0.7);
        c += glint * pow(max(dot(reflect(-uSun, n), v), 0.0), 90.0);
        float wob = sin(p.x * 1.7 + uTime * 1.1) * sin(p.y * 1.5 - uTime * 0.9);
        float edge = 1.0 - smoothstep(0.08, 0.34 + 0.12 * wob, depth);
        float ring = smoothstep(0.75, 0.95, sin(depth * 9.0 - uTime * 1.8 + wob)) * (1.0 - smoothstep(0.3, 1.1, depth));
        // Only where the bed climbs to a shore: a flat shallow river would break out in spots.
        vec2 climb = vec2(texture2D(uBed, uv + vec2(0.002, 0.0)).r - texture2D(uBed, uv - vec2(0.002, 0.0)).r, texture2D(uBed, uv + vec2(0.0, 0.002)).r - texture2D(uBed, uv - vec2(0.0, 0.002)).r);
        float f = clamp(edge + ring * 0.75, 0.0, 1.0) * smoothstep(0.004, 0.012, length(climb));
        c = mix(c, foam, f);
        gl_FragColor = vec4(c, max(mix(0.55, 0.96, smoothstep(0.0, 1.6, depth)), f));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), mat)
  // A little under the step the land has at exactly this height, or the two flicker through each other.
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
  readonly sun: THREE.DirectionalLight
  private sunDir
  private grass: Scatter
  private pebbles: Scatter
  private flowers: Scatter
  private blades: THREE.Color[]
  private tuftAt = new THREE.Vector2(1e9, 1e9)
  private time = 0
  /** Below 1 while steep, busy ground would take more than its share of triangles. */
  private thrift = 1
  private fog
  /** Set by quality: how far each terrain tier and the grass reach. */
  tiers: Reach = { near: 20, mid: 60, fine: false }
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
    const eye = adapt(look)
    this.sun = new THREE.DirectionalLight(sunTint(look), look.sunPower * SUN_GAIN * eye)
    const hemi = new THREE.HemisphereLight(look.ambientSky, bounce(look), look.ambientPower * eye * (look.night ? NIGHT_GAIN : AMBIENT_GAIN))
    // Cool bounce light from the far side, so shaded faces keep their colour.
    const fill = new THREE.DirectionalLight(look.ambientSky, look.ambientPower * eye * 0.55)
    fill.position.set(-this.sunDir.x, 0.35, -this.sunDir.z)
    const s = this.sun.shadow
    s.camera.near = 1
    s.camera.far = 190
    s.bias = -0.0005
    s.normalBias = 0.07
    s.radius = 3
    this.sky = sky(look)
    this.lava = lava(map)
    this.air = air(look)
    // Flat blades and petals: grass is everywhere, so every triangle counts.
    const flat = (list: THREE.BufferGeometry[]) => mergeGeometries(list)!
    const blade = (x: number, z: number, w: number, h: number, turn: number) => new THREE.PlaneGeometry(w, h).rotateY(turn).translate(x, h / 2, z)
    this.grass = new Scatter(this.group, flat([blade(0, 0, 0.05, 0.3, 0), blade(0.11, 0.06, 0.05, 0.2, 1.2), blade(-0.08, 0.1, 0.05, 0.23, 2.3)]), 1500, THREE.DoubleSide)
    this.pebbles = new Scatter(this.group, new THREE.BoxGeometry(0.16, 0.09, 0.13).translate(0, 0.025, 0), 350)
    const petal = (x: number, y: number, z: number, w: number, d: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z)
    this.flowers = new Scatter(this.group, flat([petal(0, 0.2, 0, 0.13, 0.05), petal(0, 0.201, 0, 0.05, 0.13), petal(0.15, 0.14, 0.11, 0.09, 0.09), petal(-0.1, 0.12, 0.14, 0.08, 0.08)]), 250)
    // Blades match the ground they stand on, a little brighter at the tips.
    const lift = (c: number, by: number) => new THREE.Color(c).multiplyScalar(by)
    this.blades = [lift(look.ground[1], 1.12), lift(look.ground[0], 1.1)]
    this.group.add(this.sky, clouds(look, map.radius), this.sun, this.sun.target, hemi, fill)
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
      const h = map.heightAt(x, z), y = snap(h, this.tiers.fine ? 0.125 : 0.25)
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

  /** load is the last picture's triangles over the budget. focus is the point shadows and fine detail follow. */
  update(camera: THREE.Camera, frustum: THREE.Frustum, focus: THREE.Vector3, zoom: number, dt: number, load: number) {
    this.time += dt
    this.water.material.uniforms.uTime.value = this.time
    if (this.lava) this.lava.material.uniforms.uTime.value = this.time
    if (this.air) this.air.material.uniforms.uTime.value = this.time
    this.sky.position.copy(camera.position)
    // Snap the shadow box to whole texels so edges do not crawl.
    const s = this.sun.shadow, d = this.sunDir
    const texel = (s.camera.right - s.camera.left) / s.mapSize.x
    const right = new THREE.Vector3(d.z, 0, -d.x).normalize(), up = new THREE.Vector3().crossVectors(d, right)
    const t = focus.clone()
    t.addScaledVector(right, Math.round(t.dot(right) / texel) * texel - t.dot(right))
    t.addScaledVector(up, Math.round(t.dot(up) / texel) * texel - t.dot(up))
    this.sun.target.position.copy(t)
    this.sun.position.copy(t).addScaledVector(d, 100)
    if (load > 1) this.thrift = Math.max(0.35, this.thrift * 0.95)
    else if (load < 0.85) this.thrift = Math.min(1, this.thrift * 1.004)
    const { near, mid, fine } = this.tiers
    this.terrain.update(focus, frustum, { near: near * this.thrift, mid: mid * this.thrift, fine }, zoom)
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
