// The ground: a smooth surface in tiles, coarser with distance, all distant ones in one batch.
import { cutOpen } from './pool.ts'
import * as THREE from 'three'
import type { MapDef, MapLook } from '../../shared/types.ts'
import type { Occluders } from './occlude.ts'
import type { Pace } from './pace.ts'
import { lit } from './shade.ts'
import { LAYER, SPAN, SURFACES } from './grain.ts'

/** Close tiles are 24 m wide, distant ones cover four of those. */
const TILE = 24, BIG = TILE * 2
/** Metres between corners. The land itself is a 1 m or half metre grid, so NEAR stands exactly where feet do. */
const NEAR = 0.5, MID = 1, FAR = 3, VAST = 6
/** Close tiles kept before the furthest are dropped. */
const KEEP = 48
export const extentOf = (map: MapDef) => Math.ceil((map.radius + 14) / BIG) * BIG

/** Largest square, in cells, that flat land is drawn with. */
const WIDEST = 8
/**
 * Big squares where the land is even, single cells where it is not, then a skirt round the rim that hides seams between
 * detail levels. A square takes in every corner its neighbours put on its sides, so there are no cracks.
 */
function indexOf(n: number, cell: number, pos: Float32Array, nor: Int8Array, col: Uint8Array): THREE.BufferAttribute {
  const idx: number[] = [], row = n + 1, rim = row * row, used = new Uint8Array(rim), squares: [number, number, number][] = []
  const slack = Math.min(0.3, Math.max(0.008, cell * cell * 0.015))
  const even = (i: number, j: number, s: number) => {
    const a = j * row + i, b = a + s, c = a + s * row, d = c + s
    for (let v = 0; v <= s; v++) for (let u = 0; u <= s; u++) {
      const k = a + v * row + u, p = u / s, q = v / s
      const off = (list: ArrayLike<number>, size: number, at: number) => Math.abs((list[a * size + at] * (1 - p) + list[b * size + at] * p) * (1 - q) + (list[c * size + at] * (1 - p) + list[d * size + at] * p) * q - list[k * size + at])
      if (off(pos, 3, 1) > slack || off(nor, 4, 0) > 7 || off(nor, 4, 2) > 7 || off(col, 4, 0) > 8 || off(col, 4, 1) > 12) return false
    }
    return true
  }
  const cut = (i: number, j: number, s: number) => {
    if (s > 1 && !even(i, j, s)) { const h = s / 2; cut(i, j, h); cut(i + h, j, h); cut(i, j + h, h); cut(i + h, j + h, h); return }
    squares.push([i, j, s])
    for (const k of [j * row + i, j * row + i + s, (j + s) * row + i, (j + s) * row + i + s]) used[k] = 1
  }
  for (let j = 0; j < n; j += WIDEST) for (let i = 0; i < n; i += WIDEST) cut(i, j, WIDEST)
  for (const [i, j, s] of squares) {
    const a = j * row + i, b = a + s, c = a + s * row, d = c + s, round: number[] = []
    for (let k = 0; k < s; k++) if (used[a + k * row]) round.push(a + k * row)
    for (let k = 0; k < s; k++) if (used[c + k]) round.push(c + k)
    for (let k = 0; k < s; k++) if (used[d - k * row]) round.push(d - k * row)
    for (let k = 0; k < s; k++) if (used[b - k]) round.push(b - k)
    // Turned every other cell, so slopes show no grain.
    if (round.length === 4) { if ((i / s + j / s) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b) }
    else { const mid = a + (s / 2) * row + s / 2; round.forEach((v, k) => idx.push(mid, v, round[(k + 1) % round.length])) }
  }
  const edge = rimOf(n), seen = [...edge.keys()].filter((k) => used[edge[k]])
  seen.forEach((k, at) => { const next = seen[(at + 1) % seen.length]; idx.push(edge[k], edge[next], rim + k, edge[next], rim + next, rim + k) })
  return new THREE.BufferAttribute(new Uint32Array(idx), 1)
}
/** The corners along the rim, in order round it. */
function rimOf(n: number): number[] {
  const row = n + 1, k = [...Array(n).keys()]
  return [...k.map((i) => i), ...k.map((j) => j * row + n), ...k.map((i) => n * row + n - i), ...k.map((j) => (n - j) * row)]
}

/** One square of smooth land. Colour red is how open the spot is, green how much of a stream bed it is. */
function tileGeometry(map: MapDef, x0: number, z0: number, size: number, cell: number): THREE.BufferGeometry | null {
  const n = Math.round(size / cell), row = n + 1, edge = rimOf(n), count = row * row + edge.length
  const floor = map.waterY - 5, H = (x: number, z: number) => Math.max(floor, map.heightAt(x, z))
  const pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), col = new Uint8Array(count * 4), up = new THREE.Vector3()
  let dry = false
  for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) {
    const x = x0 + i * cell, z = z0 + j * cell, y = H(x, z), k = j * row + i
    dry ||= y > floor
    // Sampled the same way at every level, so nothing changes shade when detail comes and goes.
    up.set(H(x - 0.5, z) - H(x + 0.5, z), 1, H(x, z - 0.5) - H(x, z + 0.5))
    const wide = [H(x - 1.8, z), H(x + 1.8, z), H(x, z - 1.8), H(x, z + 1.8)], hollow = (wide[0] + wide[1] + wide[2] + wide[3]) / 4 - y
    const over = y - map.waterY, level = Math.hypot(up.x, up.z) < 0.03
    up.normalize()
    pos.set([x, y, z], k * 3)
    nor.set([up.x * 127, up.y * 127, up.z * 127], k * 4)
    col.set([255 * Math.max(0.5, Math.min(1, 0.92 - hollow * 0.2)), level && over > -0.02 && over < 0.25 && hollow > 0.02 ? 255 : 0, 0, 255], k * 4)
  }
  if (!dry) return null
  edge.forEach((v, k) => {
    const to = row * row + k
    pos.set([pos[v * 3], pos[v * 3 + 1] - Math.max(0.6, cell * 0.8), pos[v * 3 + 2]], to * 3)
    nor.set(nor.subarray(v * 4, v * 4 + 4), to * 4)
    col.set(col.subarray(v * 4, v * 4 + 4), to * 4)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true))
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true))
  g.setIndex(indexOf(n, cell, pos, nor, col))
  g.computeBoundingBox()
  return g
}

/** Red: where the roads run. Green: how much light the lava throws here. */
async function groundMask(map: MapDef, pace: Pace): Promise<{ tex: THREE.DataTexture; data: Uint8Array; size: number; extent: number }> {
  const extent = extentOf(map), size = extent > 120 ? 512 : 256, data = new Uint8Array(size * size * 4)
  const at = (i: number) => ((i + 0.5) / size) * extent * 2 - extent
  // Asking for roads can be slow, so look closely only where a coarse grid finds one or the lava is near.
  const block = 4, n = size / block, coarse = new Uint8Array((n + 1) * (n + 1))
  const { roadAt } = map
  if (roadAt) for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) coarse[j * (n + 1) + i] = 255 * roadAt(at(i * block), at(j * block))
    const wait = pace.rest()
    if (wait) await wait
  }
  for (let bj = 0; bj < n; bj++) {
    for (let bi = 0; bi < n; bi++) {
      const c = [0, 1, n + 1, n + 2].map((k) => coarse[bj * (n + 1) + bi + k]), plain = c.every((v) => v === c[0])
      const x0 = at((bi + 0.5) * block), z0 = at((bj + 0.5) * block), hot = map.lava.filter((l) => Math.hypot(x0 - l.pos.x, z0 - l.pos.z) < l.radius + 16)
      for (let j = bj * block; j < (bj + 1) * block; j++) for (let i = bi * block; i < (bi + 1) * block; i++) {
        const x = at(i), z = at(j), k = (j * size + i) * 4
        data[k] = plain ? c[0] : 255 * roadAt!(x, z)
        for (const l of hot) {
          const away = Math.max(0, Math.hypot(x - l.pos.x, z - l.pos.z) - l.radius), off = Math.max(0, Math.abs(map.heightAt(x, z) - l.pos.y) - 1.5)
          data[k + 1] = Math.max(data[k + 1], 255 * Math.exp(-(away + off) / 4))
        }
        data[k + 3] = 255
      }
    }
    const wait = pace.rest()
    if (wait) await wait
  }
  const tex = new THREE.DataTexture(data, size, size)
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return { tex, data, size, extent }
}

/** The colour of open ground before paths, sand and rock. Grass blades ask for the same, so they grow out of it. */
export const TURF = /* glsl */`
  uniform vec3 groundA, groundB, groundC;
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  vec3 turf(vec2 q) {
    float mid = vnoise(q * 0.8);
    vec3 c = mix(groundA, groundB, smoothstep(0.25, 0.8, vnoise(q * 0.13) + (mid - 0.5) * 0.35));
    c = mix(c, groundC, smoothstep(0.45, 0.85, vnoise(q * 0.08 + 31.0) + (mid - 0.5) * 0.3) * 0.8);
    // Broad light and dark drifts, and a little less colour than the palette: big fields of it add up.
    return mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.9) * (0.86 + 0.28 * vnoise(q * 0.045 + 11.0));
  }`
const colour = (c: number) => ({ value: new THREE.Color(c) })
export const turfColours = ({ ground }: MapLook) => ({ groundA: colour(ground[0]), groundB: colour(ground[1]), groundC: colour(ground[2]) })

/** How the cliffs of each map lie: beds per metre, how much they wander, how far a ledge stands out. */
const BEDS: Partial<Record<MapDef['id'], [number, number, number]>> = { canyon: [0.62, 2.6, 1], volcano: [0.5, 3.4, 0.7], island: [0.8, 1.6, 0.6], city: [1.1, 0, 0.8] }

function groundMaterial(map: MapDef, mask: THREE.Texture, extent: number, time: { value: number }, cutting = false): THREE.MeshLambertMaterial {
  // Cut open it may be seen from below for a moment, and must not be a window there.
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: cutting ? THREE.DoubleSide : THREE.FrontSide }), hot = map.lava.length > 0, { look } = map, { shore, road, cliff, night } = look, [beds, wander, ledge] = BEDS[map.id] ?? [0.8, 1.6, 0.7]
  const n = (v: number) => v.toFixed(3), turfy = look.tufts > 0.5 ? LAYER.grass : LAYER.sand
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      ...turfColours(look), shore: colour(shore), road: colour(road), cliffA: colour(cliff[0]), cliffB: colour(cliff[1]), shallow: colour(look.waterShallow),
      uMask: { value: mask }, uTime: time, uSurfaces: SURFACES,
    })
    s.vertexShader = 'varying vec3 vN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vN = normal;')
    s.fragmentShader = `varying vec3 vN;
      precision highp sampler2DArray;
      uniform sampler2DArray uSurfaces; uniform sampler2D uMask; uniform float uTime; uniform vec3 shore, road, cliffA, cliffB, shallow;
      ${TURF}
      float gRock, gWet, gEmber = 0.0; vec3 gSlope;
      vec4 surface(vec2 q, float layer, float span, vec2 dx, vec2 dy) { return textureGrad(uSurfaces, vec3(q / span, layer), dx / span, dy / span); }
      ` + s.fragmentShader.replace('#include <color_fragment>', `
      vec2 q = vAt.xz, dx = dFdx(q), dy = dFdy(q);
      float above = vAt.y - uSea, mid = vnoise(q * 0.8), clump = vnoise(q * 2.4 + 7.0);
      vec4 mask = texture2D(uMask, (q + ${extent.toFixed(1)}) / ${(extent * 2).toFixed(1)});
      // Each kind of ground gives way to the next where it lies lower, so borders are ragged but never blurred.
      vec4 g = surface(q, ${turfy}.0, ${n(SPAN[turfy])}, dx, dy), e = surface(q, ${night ? LAYER.asphalt : LAYER.dirt}.0, ${n(SPAN[night ? LAYER.asphalt : LAYER.dirt])}, dx, dy), d = surface(q, ${LAYER.sand}.0, ${n(SPAN[LAYER.sand])}, dx, dy);
      float rough = (mid - 0.5) * 0.5 + (clump - 0.5) * 0.35 + (g.a - e.a) * 0.5;
      float path = ${night ? '1.0' : 'smoothstep(0.4, 0.56, mask.r + rough * 0.42)'}, sand = 1.0 - smoothstep(1.08, 1.34, above + rough * 0.8);
      gRock = 1.0 - smoothstep(0.6, 0.78, vN.y + (clump - 0.5) * 0.1 + (g.a - 0.5) * 0.12);
      // Far off, the same picture over and over would show as rows.
      vec3 base = turf(q) * (1.0 + (g.b - 0.5) * mix(1.15, 0.15, smoothstep(12.0, 50.0, distance(cameraPosition, vAt))));
      // Worn turf along the edge of a path.
      ${night ? '' : 'base = mix(base, mix(base, road, 0.45), smoothstep(0.12, 0.42, mask.r + rough * 0.4));'}
      vec3 worn = ${night ? 'turf(q)' : 'road'};
      ${hot ? `// Ash, rust and black sand by turns, with moss creeping in where nobody walks.
      float drift = vnoise(q * 0.07 + 3.0) + (mid - 0.5) * 0.3, rusty = vnoise(q * 0.11 + 40.0) + (clump - 0.5) * 0.25;
      worn = mix(worn, cliffB * 0.92, smoothstep(0.5, 0.72, drift) * 0.65);
      worn = mix(worn, vec3(0.42, 0.2, 0.12), smoothstep(0.56, 0.8, rusty) * 0.5);
      path *= 1.0 - smoothstep(0.6, 0.7, vnoise(q * 0.16 + 17.0) + rough * 0.3) * (1.0 - smoothstep(0.75, 1.0, mask.r - rough * 0.2) * 0.55);` : ''}
      base = mix(base, worn * (0.92 + 0.16 * mid) * (1.0 + (e.b - 0.5) * 0.9), path);
      base = mix(base, shore * (0.94 + 0.12 * mid) * (1.0 + (d.b - 0.5) * 0.8), sand);
      gSlope = mix(mix(vec3(g.r - 0.5, 0.0, g.g - 0.5) * 0.9, vec3(e.r - 0.5, 0.0, e.g - 0.5) * 0.8, path), vec3(d.r - 0.5, 0.0, d.g - 0.5) * 0.8, sand);
      if (gRock > 0.01) {
        // Beds of rock, each its own colour, with a pale lip and a dark seam under it.
        float lie = vAt.y * ${n(beds)} + (vnoise(q * 0.035) + vnoise(q * 0.11 + 5.0) * 0.4) * ${n(wander)}, wide = fwidth(lie), bed = floor(lie), t = lie - bed;
        float thin = lie * 3.0 + 0.5 * hash(vec2(bed, 3.0)), thinBed = floor(thin), far = smoothstep(0.25, 0.9, wide), soft = max(wide, 0.02);
        float tone = mix(hash(vec2(bed, 1.0)), 0.5, far), fine = mix(hash(vec2(thinBed, 2.0)), 0.5, smoothstep(0.1, 0.35, wide));
        vec3 rock = mix(cliffA, cliffB, smoothstep(0.2, 0.8, tone * 0.8 + fine * 0.2)) * (0.88 + 0.24 * fine);
        float lip = smoothstep(0.86 - soft, 0.9 + soft, t) * (1.0 - far), seam = (1.0 - smoothstep(0.02, 0.1 + soft, t)) * (1.0 - far);
        // Where the face lies back the beds run out: a seam there would be a broad black smear.
        float steep = smoothstep(0.35, 0.95, gRock) * (1.0 - smoothstep(0.55, 0.7, vN.y));
        lip *= steep; seam *= steep;
        rock *= 1.0 + (lip * 0.2 - seam * 0.42) * ${n(ledge)};
        ${hot ? `// Here and there the mountain still glows between its beds.
        gEmber = seam * smoothstep(0.74, 0.88, vnoise(q * 0.09 + 60.0) + (clump - 0.5) * 0.25) * smoothstep(0.35, 0.7, vnoise(vec2(q.x + q.y, vAt.y) * 0.6)) * (0.7 + 0.3 * sin(uTime * 1.3 + q.x * 0.3));` : ''}
        // Seen from two sides, so nothing stretches down a steep face.
        vec2 w = vN.xz * vN.xz; w *= w; w /= w.x + w.y + 0.0001;
        vec2 h = vec2(dFdx(vAt.y), dFdy(vAt.y));
        vec4 px = surface(vAt.zy, ${LAYER.rock}.0, ${n(SPAN[LAYER.rock])}, vec2(dx.y, h.x), vec2(dy.y, h.y)), pz = surface(vAt.xy, ${LAYER.rock}.0, ${n(SPAN[LAYER.rock])}, vec2(dx.x, h.x), vec2(dy.x, h.y));
        vec4 p = px * w.x + pz * w.y;
        rock *= 1.0 + (p.b - 0.5) * 0.95;
        vec3 rs = vec3((pz.r - 0.5) * w.y, (px.g - 0.5) * w.x + (pz.g - 0.5) * w.y, (px.r - 0.5) * w.x) * 1.3;
        rs.y += (lip * 0.9 - seam * 0.7) * ${n(ledge)};
        base = mix(base, mix(rock, shore * 0.85, sand * 0.5), gRock);
        gSlope = mix(gSlope, rs, gRock);
      }
      // The tide line is dark and shiny; a stream bed always is.
      float film = vColor.g * smoothstep(0.3, 0.7, 0.75 + (mid - 0.5) * 0.9);
      gWet = max(film, (1.0 - smoothstep(0.04, 0.42, above + rough * 0.16)) * (1.0 - gRock));
      ${night ? 'gWet = max(gWet, (0.3 + 0.7 * smoothstep(0.42, 0.62, vnoise(q * 0.22 + 4.0) + (0.5 - e.a) * 0.5)) * smoothstep(0.93, 0.99, vN.y));' : ''}
      base = mix(base * (1.0 - gWet * 0.36), mix(shore * 0.5, shallow, 0.62), film * 0.75);
      gSlope *= 1.0 - gWet * 0.85;
      diffuseColor.rgb = base * vColor.r;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      // Rock breaks into facets.
      if (gRock > 0.01) normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), gRock * 0.45));
      normal = normalize(normal + (viewMatrix * vec4(gSlope, 0.0)).xyz);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.27, 0.06) * mask.g * mask.g * (0.5 + 0.3 * clump) + vec3(1.9, 0.42, 0.06) * gEmber;')
      .replace('#include <opaque_fragment>', `
      if (gWet > 0.02) {
        vec3 eye = normalize(cameraPosition - vAt), wn = normalize(vec3((vnoise(q * 3.0 + vec2(uTime * 0.7, uTime * 0.3)) - 0.5) * 0.16, 1.0, (vnoise(q * 3.0 - vec2(uTime * 0.4, uTime * 0.8)) - 0.5) * 0.16));
        float shine = pow(1.0 - max(dot(eye, wn), 0.0), 4.0);
        vec3 back = reflect(-eye, wn);
        outgoingLight += gWet * (uSkyGloss * open * (0.04 + shine * 0.6) + reflectedLight.directDiffuse * pow(max(dot(back, uSunDir), 0.0), 70.0) * 4.0);
        ${night ? `// Lamps and signs, drawn out along the wet street: the baked light met on the way.
        vec4 a = lightField(vAt + back * vec3(2.5, 1.0, 2.5) + vec3(0.0, 0.6, 0.0), false), b = lightField(vAt + back * 6.0 + vec3(0.0, 1.0, 0.0), false);
        a = a * a; b = b * b;
        outgoingLight += gWet * (0.05 + shine * 0.9) * (uWarm * (a.z * 0.6 + b.z) + uCool * (a.w * 0.6 + b.w)) * 0.5;` : ''}
      }
      #include <opaque_fragment>`)
    lit(s)
    if (cutting) cutOpen(s)
  }
  m.customProgramCacheKey = () => `ground-${map.id}-${cutting}`
  return m
}

interface Tile { x: number; z: number; mid?: number; near?: THREE.Mesh; box: THREE.Box3; used: number }
interface Block { x: number; z: number; far: number; vast: number; box: THREE.Box3; tiles: Tile[] }
export interface Reach { near: number; mid: number; far: number }

export class Terrain {
  private blocks: Block[] = []
  private batch!: THREE.BatchedMesh
  private whole!: THREE.MeshLambertMaterial
  private holed!: THREE.MeshLambertMaterial
  private material!: THREE.MeshLambertMaterial
  private mask!: Awaited<ReturnType<typeof groundMask>>
  private close = new Set<Tile>()
  private frame = 0
  /** Seconds, for what glitters. */
  readonly time = { value: 0 }

  private constructor(private scene: THREE.Scene, private map: MapDef) {}

  static async create(scene: THREE.Scene, map: MapDef, pace: Pace, progress: (done: number) => void): Promise<Terrain> {
    const t = new Terrain(scene, map), extent = extentOf(map)
    t.mask = await groundMask(map, pace)
    t.material = t.whole = groundMaterial(map, t.mask.tex, extent, t.time)
    t.holed = groundMaterial(map, t.mask.tex, extent, t.time, true)
    progress(0.35)
    const made: { geo: THREE.BufferGeometry; put: (id: number) => void }[] = []
    let verts = 0, index = 0
    const add = (geo: THREE.BufferGeometry, put: (id: number) => void) => {
      made.push({ geo, put })
      verts += geo.attributes.position.count
      index += geo.index!.count
    }
    for (let z = -extent; z < extent; z += BIG) {
      for (let x = -extent; x < extent; x += BIG) {
        const far = tileGeometry(map, x, z, BIG, FAR)
        if (!far) continue
        const block: Block = { x: x + TILE, z: z + TILE, far: -1, vast: -1, box: far.boundingBox!, tiles: [] }
        add(far, (id) => { block.far = id })
        add(tileGeometry(map, x, z, BIG, VAST) ?? far, (id) => { block.vast = id })
        for (const [dx, dz] of [[0, 0], [TILE, 0], [0, TILE], [TILE, TILE]]) {
          const mid = tileGeometry(map, x + dx, z + dz, TILE, MID)
          if (!mid) continue
          const tile: Tile = { x: x + dx + TILE / 2, z: z + dz + TILE / 2, box: mid.boundingBox!, used: 0 }
          add(mid, (id) => { tile.mid = id })
          block.tiles.push(tile)
        }
        t.blocks.push(block)
        const wait = pace.rest()
        if (wait) await wait
      }
      progress(0.35 + 0.6 * (z + extent + BIG) / (extent * 2))
    }
    t.batch = new THREE.BatchedMesh(made.length, verts, index, t.material)
    t.batch.frustumCulled = t.batch.perObjectFrustumCulled = false
    t.batch.receiveShadow = true
    const still = new THREE.Matrix4()
    for (const { geo, put } of made) {
      const id = t.batch.addInstance(t.batch.addGeometry(geo))
      t.batch.setMatrixAt(id, still)
      t.batch.setVisibleAt(id, false)
      put(id)
    }
    scene.add(t.batch)
    return t
  }

  /** 0 to 1. */
  road(x: number, z: number): number {
    const { data, size, extent } = this.mask
    const i = Math.floor(((x + extent) / (extent * 2)) * size), j = Math.floor(((z + extent) / (extent * 2)) * size)
    return (data[(j * size + i) * 4] ?? 0) / 255
  }

  /** Whether what is between the camera and your head is left out. */
  cut(on: boolean) {
    this.batch.material = this.material = on ? this.holed : this.whole
    for (const t of this.close) t.near!.material = this.material
  }

  private build(t: Tile) {
    const geo = tileGeometry(this.map, t.x - TILE / 2, t.z - TILE / 2, TILE, NEAR)
    if (!geo) return
    t.near = new THREE.Mesh(geo, this.material)
    t.near.receiveShadow = true
    t.near.frustumCulled = false
    this.scene.add(t.near)
    this.close.add(t)
  }

  private drop(t: Tile) {
    t.near?.removeFromParent()
    t.near?.geometry.dispose()
    t.near = undefined
    this.close.delete(t)
  }

  /** zoom above 1 brings distant ground in view closer, as a scope does. */
  update(focus: THREE.Vector3, frustum: THREE.Frustum, walls: Occluders, reach: Reach, zoom: number) {
    this.frame++
    const gap = (x: number, z: number, half: number) => Math.hypot(Math.max(Math.abs(focus.x - x) - half, 0), Math.max(Math.abs(focus.z - z) - half, 0)) / zoom
    // One new close tile a frame, unless the player would stand on a coarse one.
    let builds = 1
    for (const b of this.blocks) {
      const seen = frustum.intersectsBox(b.box) && !walls.hides(b.box), away = gap(b.x, b.z, TILE)
      const split = b.tiles.length > 0 && away < reach.mid
      this.batch.setVisibleAt(b.far, seen && !split && away < reach.far)
      this.batch.setVisibleAt(b.vast, seen && !split && away >= reach.far)
      for (const t of b.tiles) {
        const inView = seen && split && frustum.intersectsBox(t.box) && !walls.hides(t.box)
        const d = split ? gap(t.x, t.z, TILE / 2) : Infinity
        if (inView && d < reach.near && !t.near && (builds > 0 || d === 0)) { this.build(t); builds-- }
        const close = d < reach.near ? t.near : undefined
        if (t.near) t.near.visible = inView && !!close
        if (close) t.used = this.frame
        this.batch.setVisibleAt(t.mid!, inView && !close)
      }
    }
    if (this.close.size > KEEP) this.drop([...this.close].reduce((a, b) => (b.used < a.used ? b : a)))
  }

  dispose() {
    for (const t of [...this.close]) this.drop(t)
    this.batch.removeFromParent()
    this.batch.dispose()
    this.whole.dispose()
    this.holed.dispose()
    this.mask.tex.dispose()
  }
}
