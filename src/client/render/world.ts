// Terrain, water, sky, clouds, grass tufts and lights.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { MapDef } from '../../shared/types.ts'

export const HAZE = new THREE.Color(0xe9d6c2)
const SUN_DIR = new THREE.Vector3(0.62, 0.55, 0.42).normalize()
const CHUNK = 24, EXTENT = 96
/** Voxel width and height step by distance. FINE is what high quality uses up close. */
const FINE = { cell: 0.375, step: 0.125 }, NEAR = { cell: 0.5, step: 0.25 }, MID = { cell: 1.5, step: 0.25 }, FAR = { cell: 3, step: 0.5 }
const snap = (h: number, step: number) => Math.round(h / step) * step

function noise(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** Greedy-meshed voxel columns for one square of land. */
function chunkGeometry(map: MapDef, x0: number, z0: number, { cell, step }: typeof NEAR): THREE.BufferGeometry | null {
  const n = Math.round(CHUNK / cell)
  const floor = map.waterY - 3
  const h = new Float32Array((n + 2) * (n + 2))
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    h[(j + 1) * (n + 2) + i + 1] = Math.max(floor, snap(map.heightAt(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell), step))
  }
  const at = (i: number, j: number) => h[(j + 1) * (n + 2) + i + 1]
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []
  const quad = (p: number[][], nx: number, ny: number, nz: number, shade: number[]) => {
    const b = pos.length / 3
    p.forEach((v, k) => { pos.push(...v); nor.push(nx, ny, nz); col.push(shade[k], shade[k], shade[k]) })
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const used = new Uint8Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const y = at(i, j)
    if (used[j * n + i] || y <= floor) continue
    let w = 1, d = 1
    while (i + w < n && !used[j * n + i + w] && at(i + w, j) === y) w++
    grow: while (j + d < n) {
      for (let k = i; k < i + w; k++) if (used[(j + d) * n + k] || at(k, j + d) !== y) break grow
      d++
    }
    for (let b = j; b < j + d; b++) used.fill(1, b * n + i, b * n + i + w)
    const ax = x0 + i * cell, az = z0 + j * cell, bx = ax + w * cell, bz = az + d * cell
    quad([[ax, y, az], [ax, y, bz], [bx, y, bz], [bx, y, az]], 0, 1, 0, [1, 1, 1, 1])
  }
  // Step faces, merged along runs. Chunk edges get a skirt to hide seams between detail levels.
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let a = 0; a < n; a++) {
      let b = 0
      while (b < n) {
        const i = dx ? a : b, j = dx ? b : a
        const edge = (dx === 1 && i === n - 1) || (dx === -1 && i === 0) || (dz === 1 && j === n - 1) || (dz === -1 && j === 0)
        const y = at(i, j), low = Math.min(at(i + dx, j + dz), edge ? y - 0.75 : Infinity)
        let len = 1
        while (b + len < n) {
          const i2 = dx ? a : b + len, j2 = dx ? b + len : a
          if (at(i2, j2) !== y || Math.min(at(i2 + dx, j2 + dz), edge ? y - 0.75 : Infinity) !== low) break
          len++
        }
        if (y > floor && low < y) {
          const s = [0.75, 0.75, 1, 1]
          if (dx) {
            const x = x0 + (i + (dx > 0 ? 1 : 0)) * cell, za = z0 + b * cell, zb = za + len * cell
            const [p, q] = dx > 0 ? [zb, za] : [za, zb]
            quad([[x, low, p], [x, low, q], [x, y, q], [x, y, p]], dx, 0, 0, s)
          } else {
            const z = z0 + (j + (dz > 0 ? 1 : 0)) * cell, xa = x0 + b * cell, xb = xa + len * cell
            const [p, q] = dz > 0 ? [xa, xb] : [xb, xa]
            quad([[p, low, z], [q, low, z], [q, y, z], [p, y, z]], 0, 0, dz, s)
          }
        }
        b += len
      }
    }
  }
  if (!idx.length) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

const MASK = 256
/** Where the roads run, as a picture the ground shader reads. */
function pathMask(map: MapDef): { tex: THREE.CanvasTexture; data: Uint8ClampedArray } {
  const size = MASK, c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!, image = g.createImageData(size, size), { data } = image
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    const v = 255 * (map.roadAt?.(((x + 0.5) / size) * EXTENT * 2 - EXTENT, ((z + 0.5) / size) * EXTENT * 2 - EXTENT) ?? 0)
    data.set([v, v, v, 255], (z * size + x) * 4)
  }
  g.putImageData(image, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.flipY = false
  return { tex, data }
}

function terrainMaterial(map: MapDef, mask: THREE.Texture): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true })
  const lin = (c: number) => new THREE.Color(c)
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uMask: { value: mask }, uWater: { value: map.waterY },
      grassA: { value: lin(0x7cab45) }, grassB: { value: lin(0x9cbb52) }, grassC: { value: lin(0x669444) },
      sandA: { value: lin(0xdcc394) }, pathA: { value: lin(0xc29d72) }, soil: { value: lin(0x86603f) }, rock: { value: lin(0x8c857a) },
    })
    s.vertexShader = 'varying vec3 vW; varying vec3 vN;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vW = position; vN = normal;')
    s.fragmentShader = `varying vec3 vW; varying vec3 vN;
      uniform sampler2D uMask; uniform float uWater; uniform vec3 grassA, grassB, grassC, sandA, pathA, soil, rock;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(vec3(i,1.0)), hash(vec3(i+vec2(1,0),1.0)), f.x), mix(hash(vec3(i+vec2(0,1),1.0)), hash(vec3(i+vec2(1,1),1.0)), f.x), f.y); }
      ` + s.fragmentShader.replace('#include <color_fragment>', `
      // Fine voxels close up, coarser with distance so far ground does not shimmer.
      float dist = length(vViewPosition);
      float size = dist < 14.0 ? 8.0 : 4.0;
      vec3 cell = floor((vW - vN * 0.02) * size);
      vec2 q = (cell.xz + 0.5) / size;
      float grain = hash(cell);
      float detail = 1.0 - smoothstep(16.0, 60.0, dist);
      float patchy = vnoise(q * 0.16), fine = vnoise(q * 0.9), clump = vnoise(q * 2.6);
      vec3 grass = mix(grassA, grassB, smoothstep(0.3, 0.8, patchy + (fine - 0.5) * 0.4));
      grass = mix(grass, grassC, smoothstep(0.45, 0.85, vnoise(q * 0.09 + 31.0) + (clump - 0.5) * 0.3) * 0.85);
      float above = vW.y - uWater + (fine - 0.5) * 0.7 + (clump - 0.5) * 0.35;
      // Voxel by voxel dithering blends one ground into the next.
      float dither = (grain - 0.5) * detail;
      float path = texture2D(uMask, (q + ${EXTENT}.0) / ${EXTENT * 2}.0).r + (fine - 0.5) * 0.45 + (clump - 0.5) * 0.25;
      vec3 base = mix(grass, pathA, smoothstep(0.2, 0.75, path + dither * 0.35));
      float sand = 1.0 - smoothstep(0.75, 1.75, above + dither * 0.55);
      base = mix(base, sandA, sand);
      base = mix(base, sandA * 0.8, 1.0 - smoothstep(0.15, 0.55, above + dither * 0.2));
      if (vN.y < 0.5) {
        vec3 side = mix(mix(soil, rock, smoothstep(0.45, 0.65, vnoise(vec2(q.x + q.y, vW.y) * 0.4))), sandA * 0.85, sand);
        // Low steps keep mostly the top colour, so gentle slopes do not read as stripes.
        base = mix(side, base * 0.86, clump > 0.55 ? 0.85 : 0.68);
      }
      diffuseColor.rgb = base * vColor.rgb * (1.0 + (grain - 0.5) * 0.11 * detail + (clump - 0.5) * 0.09 * detail + (fine - 0.5) * 0.08);
      `)
  }
  return m
}

const fogUniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog)

function water(map: MapDef): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  // Seabed height relative to the water, for shallows and shore foam.
  const size = 512, half = 128, data = new Uint8Array(size * size)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const h = map.heightAt((i / size) * half * 2 - half, (j / size) * half * 2 - half) - map.waterY
    data[j * size + i] = Math.round(THREE.MathUtils.clamp((h + 6) / 8, 0, 1) * 255)
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  const mat = new THREE.ShaderMaterial({
    fog: true, transparent: true,
    uniforms: {
      ...fogUniforms(), uTime: { value: 0 }, uBed: { value: tex }, uSun: { value: SUN_DIR },
      shallow: { value: new THREE.Color(0x55c4b4) }, deep: { value: new THREE.Color(0x17687f) },
      sky: { value: new THREE.Color(0xbfdde4) }, foam: { value: new THREE.Color(0xf4f1e6) },
    },
    vertexShader: `#include <fog_pars_vertex>
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      uniform float uTime; uniform sampler2D uBed; uniform vec3 uSun, shallow, deep, sky, foam; varying vec3 vW;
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
        c += vec3(1.0, 0.82, 0.58) * pow(max(dot(reflect(-uSun, n), v), 0.0), 90.0) * 1.4;
        float wob = sin(p.x * 1.7 + uTime * 1.1) * sin(p.y * 1.5 - uTime * 0.9);
        float edge = 1.0 - smoothstep(0.08, 0.34 + 0.12 * wob, depth);
        float ring = smoothstep(0.75, 0.95, sin(depth * 9.0 - uTime * 1.8 + wob)) * (1.0 - smoothstep(0.3, 1.1, depth));
        float f = clamp(edge + ring * 0.75, 0.0, 1.0);
        c = mix(c, foam, f);
        gl_FragColor = vec4(c, max(mix(0.55, 0.96, smoothstep(0.0, 1.6, depth)), f));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), mat)
  mesh.position.y = map.waterY
  return mesh
}

function sky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR }, haze: { value: HAZE }, mid: { value: new THREE.Color(0xa9d0db) }, top: { value: new THREE.Color(0x4a8dbb) } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uSun, haze, mid, top; varying vec3 vD;
      void main(){ vec3 d = normalize(vD);
        vec3 c = mix(haze, mid, smoothstep(0.0, 0.18, d.y)); c = mix(c, top, smoothstep(0.15, 0.75, d.y));
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.66, 0.4) * (pow(s, 8.0) * 0.16 + pow(s, 700.0) * 1.6 + smoothstep(0.9993, 0.9996, s) * 3.0);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), mat)
  m.frustumCulled = false
  return m
}

function clouds(): THREE.InstancedMesh {
  const mat = new THREE.MeshBasicMaterial({ color: 0xfbeee0, fog: false })
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 70)
  const o = new THREE.Object3D()
  let k = 0
  for (let c = 0; c < 10; c++) {
    const a = c * 0.63 + noise(c, 1), r = 230 + noise(c, 2) * 120, y = 62 + noise(c, 3) * 60
    for (let p = 0; p < 7; p++) {
      const t = p - 3
      o.position.set(Math.cos(a) * r - Math.sin(a) * t * 9, y + (noise(c, p) * 4 - Math.abs(t)), Math.sin(a) * r + Math.cos(a) * t * 9)
      o.rotation.y = -a
      o.scale.set(10 + noise(p, c) * 8, 4 + (3 - Math.abs(t)) * 2.2, 12 + noise(c + p, 5) * 6)
      o.updateMatrix()
      mesh.setMatrixAt(k++, o.matrix)
    }
  }
  mesh.frustumCulled = false
  return mesh
}

/** One instanced kind of ground detail. */
class Scatter {
  readonly mesh: THREE.InstancedMesh
  private n = 0
  private o = new THREE.Object3D()
  private c = new THREE.Color()
  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, private max: number, side: THREE.Side = THREE.FrontSide) {
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ side }), max)
    this.mesh.setColorAt(0, this.c)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.count = 0
    scene.add(this.mesh)
  }
  begin() { this.n = 0 }
  add(x: number, y: number, z: number, turn: number, size: number, colour: number) {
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

export class World {
  /** Close-up geometry is built the first time it is needed. */
  private chunks: { x: number; z: number; mid: THREE.Mesh; far: THREE.Mesh; near?: THREE.Mesh; fine?: THREE.Mesh }[] = []
  private ground: THREE.Material
  private scene: THREE.Scene
  private water
  private sky = sky()
  readonly sun = new THREE.DirectionalLight(0xffd8ac, 2.7)
  readonly hemi = new THREE.HemisphereLight(0xd3e9f7, 0xb39d76, 2.15)
  private grass: Scatter
  private pebbles: Scatter
  private flowers: Scatter
  private tuftAt = new THREE.Vector2(1e9, 1e9)
  private mask
  private time = 0
  private fog = new THREE.Fog(HAZE, 45, 270)
  /** Set by quality: how far each terrain tier and the grass reach. */
  tiers = { near: 20, mid: 60, fine: false }
  tufts = 20

  constructor(scene: THREE.Scene, private map: MapDef) {
    this.scene = scene
    this.mask = pathMask(map)
    this.ground = terrainMaterial(map, this.mask.tex)
    for (let z = -EXTENT; z < EXTENT; z += CHUNK) for (let x = -EXTENT; x < EXTENT; x += CHUNK) {
      const mid = this.mesh(x, z, MID), far = this.mesh(x, z, FAR)
      if (mid && far) this.chunks.push({ x: x + CHUNK / 2, z: z + CHUNK / 2, mid, far })
    }
    this.water = water(map)
    // Flat blades and petals: grass is everywhere, so every triangle counts.
    const flat = (list: THREE.BufferGeometry[]) => mergeGeometries(list)!
    const blade = (x: number, z: number, w: number, h: number, turn: number) => new THREE.PlaneGeometry(w, h).rotateY(turn).translate(x, h / 2, z)
    this.grass = new Scatter(scene, flat([blade(0, 0, 0.05, 0.3, 0), blade(0.11, 0.06, 0.05, 0.2, 1.2), blade(-0.08, 0.1, 0.05, 0.23, 2.3)]), 1500, THREE.DoubleSide)
    const stone = new THREE.BoxGeometry(0.16, 0.09, 0.13).translate(0, 0.025, 0)
    this.pebbles = new Scatter(scene, stone, 350)
    const petal = (x: number, y: number, z: number, w: number, d: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z)
    this.flowers = new Scatter(scene, flat([petal(0, 0.2, 0, 0.13, 0.05), petal(0, 0.201, 0, 0.05, 0.13), petal(0.15, 0.14, 0.11, 0.09, 0.09), petal(-0.1, 0.12, 0.14, 0.08, 0.08)]), 250)
    // Cool bounce light from the far side, so shaded faces keep their colour.
    const fill = new THREE.DirectionalLight(0xbfd8ee, 0.7)
    fill.position.set(-SUN_DIR.x, 0.35, -SUN_DIR.z)
    scene.add(fill)
    this.sun.shadow.camera.near = 1
    this.sun.shadow.camera.far = 140
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.04
    this.sun.shadow.radius = 3
    this.sun.castShadow = true
    scene.add(this.water, this.sky, clouds(), this.sun, this.sun.target, this.hemi)
    scene.fog = this.fog
  }

  private mesh(x: number, z: number, tier: typeof NEAR): THREE.Mesh | undefined {
    const g = chunkGeometry(this.map, x, z, tier)
    if (!g) return undefined
    const mesh = new THREE.Mesh(g, this.ground)
    mesh.receiveShadow = true
    mesh.visible = false
    this.scene.add(mesh)
    return mesh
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
    const gap = 0.75, r = this.tufts
    for (const s of [this.grass, this.pebbles, this.flowers]) s.begin()
    for (let gz = Math.floor((cz - r) / gap); gz * gap < cz + r; gz++) for (let gx = Math.floor((cx - r) / gap); gx * gap < cx + r; gx++) {
      const n = noise(gx, gz)
      if (n > 0.42) continue
      const x = (gx + noise(gz, gx)) * gap, z = (gz + noise(gx + 7, gz)) * gap
      if (Math.hypot(x - cx, z - cz) > r) continue
      const y = snap(this.map.heightAt(x, z), (this.tiers.fine ? FINE : NEAR).step)
      if (y < this.map.waterY + 0.25) continue
      if (this.map.boxes.some((b) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.min.y < y + 0.5)) continue
      const px = Math.floor(((x + EXTENT) / (EXTENT * 2)) * MASK), pz = Math.floor(((z + EXTENT) / (EXTENT * 2)) * MASK)
      const path = this.mask.data[(pz * MASK + px) * 4] ?? 0
      const turn = n * 40, size = 0.7 + noise(gx, gz + 3) * 0.8
      const grassy = y > this.map.waterY + 1.6 && path < 60
      // Flowers and tufts gather in drifts.
      const drift = noise(Math.floor(x / 5), Math.floor(z / 5))
      if (!grassy) { if (n < 0.09) this.pebbles.add(x, y, z, turn, size, n < 0.045 ? 0xa59d8f : path > 60 ? 0x9a8468 : 0xcbb89a) }
      else if (drift > 0.72 && n < 0.09) this.flowers.add(x, y, z, turn, size, drift > 0.9 ? 0xd9694f : drift > 0.81 ? 0xf4efdc : 0xe58f9d)
      else if (n < 0.014) this.pebbles.add(x, y, z, turn, size, 0x9d988c)
      else if (n < 0.14 + drift * 0.28) this.grass.add(x, y, z, turn, size, n < 0.2 ? 0x9dc054 : 0x82ab45)
    }
    for (const s of [this.grass, this.pebbles, this.flowers]) s.end()
  }

  /** The menu view looks across the whole island, so push the haze back. */
  haze(far: boolean) {
    this.fog.near = far ? 140 : 45
    this.fog.far = far ? 520 : 270
  }

  /** focus is the point shadows and fine detail follow. */
  update(camera: THREE.Camera, focus: THREE.Vector3, dt: number) {
    this.time += dt
    this.water.material.uniforms.uTime.value = this.time
    this.sky.position.copy(camera.position)
    // Snap the shadow box to whole texels so edges do not crawl.
    const s = this.sun.shadow
    const texel = (s.camera.right - s.camera.left) / s.mapSize.x
    const right = new THREE.Vector3(SUN_DIR.z, 0, -SUN_DIR.x).normalize(), up = new THREE.Vector3().crossVectors(SUN_DIR, right)
    const t = focus.clone()
    t.addScaledVector(right, Math.round(t.dot(right) / texel) * texel - t.dot(right))
    t.addScaledVector(up, Math.round(t.dot(up) / texel) * texel - t.dot(up))
    this.sun.target.position.copy(t)
    this.sun.position.copy(t).addScaledVector(SUN_DIR, 60)
    const { near, mid, fine } = this.tiers
    for (const c of this.chunks) {
      const dx = Math.max(Math.abs(focus.x - c.x) - CHUNK / 2, 0), dz = Math.max(Math.abs(focus.z - c.z) - CHUNK / 2, 0)
      const d = Math.hypot(dx, dz)
      let show = d < mid ? c.mid : c.far
      if (d < near) show = (fine ? c.fine ??= this.mesh(c.x - CHUNK / 2, c.z - CHUNK / 2, FINE) : c.near ??= this.mesh(c.x - CHUNK / 2, c.z - CHUNK / 2, NEAR)) ?? c.mid
      for (const m of [c.near, c.fine, c.mid, c.far]) if (m) m.visible = m === show
    }
    for (const s of [this.grass, this.pebbles, this.flowers]) s.mesh.visible = this.tufts > 0 && s.mesh.count > 0
    if (this.tufts > 0 && this.tuftAt.distanceTo(new THREE.Vector2(focus.x, focus.z)) > 4) this.placeDetails(focus.x, focus.z)
  }

  refresh() { this.tuftAt.set(1e9, 1e9) }
}
