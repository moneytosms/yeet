// The ground: voxel columns in tiles, coarser with distance, all distant ones in one batch.
import * as THREE from 'three'
import type { MapDef } from '../../shared/types.ts'
import type { Pace } from './pace.ts'

/** Close tiles are 24 m wide, distant ones cover four of those. */
const TILE = 24, BIG = TILE * 2
interface Tier { cell: number; step: number }
/** Voxel width and height step by distance. FINE is what high quality uses up close. */
const FINE: Tier = { cell: 0.375, step: 0.125 }, NEAR: Tier = { cell: 0.5, step: 0.25 }, MID: Tier = { cell: 1.5, step: 0.25 }, FAR: Tier = { cell: 3, step: 0.5 }
/** Close tiles kept before the furthest are dropped. */
const KEEP = 48
export const snap = (h: number, step: number) => Math.round(h / step) * step
export const extentOf = (map: MapDef) => Math.ceil((map.radius + 14) / BIG) * BIG

/** A growing vertex list, reused for every tile. */
class Builder {
  private pos = new Float32Array(3 * 4096)
  private nor = new Int8Array(4 * 4096)
  private col = new Uint8Array(4 * 4096)
  n = 0
  private grow() {
    const more = <T extends Float32Array | Int8Array | Uint8Array>(a: T): T => { const b = new (a.constructor as new (n: number) => T)(a.length * 2); b.set(a); return b }
    this.pos = more(this.pos); this.nor = more(this.nor); this.col = more(this.col)
  }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, shade: number, cliff: number) {
    if (this.n * 3 + 3 > this.pos.length) this.grow()
    const i = this.n++
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z
    this.nor[i * 4] = nx * 127; this.nor[i * 4 + 1] = ny * 127; this.nor[i * 4 + 2] = nz * 127
    this.col[i * 4] = shade * 255; this.col[i * 4 + 1] = cliff * 255; this.col[i * 4 + 3] = 255
  }
  done(): THREE.BufferGeometry | null {
    const n = this.n
    this.n = 0
    if (!n) return null
    const g = new THREE.BufferGeometry(), idx = new Uint32Array(n * 1.5)
    for (let q = 0, v = 0; v < n; v += 4) for (const k of [0, 1, 2, 0, 2, 3]) idx[q++] = v + k
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true))
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    g.computeBoundingSphere()
    return g
  }
}
const out = new Builder()

/** Greedy-meshed voxel columns for one square of land. */
function tileGeometry(map: MapDef, x0: number, z0: number, size: number, { cell, step }: Tier): THREE.BufferGeometry | null {
  const n = Math.round(size / cell), row = n + 2
  const floor = map.waterY - 3
  const h = new Float32Array(row * row)
  let dry = false
  for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) {
    const y = Math.max(floor, snap(map.heightAt(x0 + (i - 0.5) * cell, z0 + (j - 0.5) * cell), step))
    h[j * row + i] = y
    dry ||= y > floor
  }
  if (!dry) return null
  const at = (i: number, j: number) => h[(j + 1) * row + i + 1]
  /** 0 on gentle ground, 1 where it is too steep to grow anything. */
  const steep = (i: number, j: number) => {
    const y = at(i, j), rise = Math.max(Math.abs(at(i + 1, j) - y), Math.abs(at(i - 1, j) - y), Math.abs(at(i, j + 1) - y), Math.abs(at(i, j - 1) - y))
    return Math.max(0, Math.min(1, (rise / cell - 0.9) / 0.9))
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
    let cliff = 1
    for (let b = j; b < j + d; b++) for (let a = i; a < i + w; a++) {
      used[b * n + a] = 1
      if (cliff > 0) cliff = Math.min(cliff, steep(a, b))
    }
    const ax = x0 + i * cell, az = z0 + j * cell, bx = ax + w * cell, bz = az + d * cell
    out.v(ax, y, az, 0, 1, 0, 1, cliff); out.v(ax, y, bz, 0, 1, 0, 1, cliff); out.v(bx, y, bz, 0, 1, 0, 1, cliff); out.v(bx, y, az, 0, 1, 0, 1, cliff)
  }
  // Step faces, merged along runs. Tile edges get a skirt to hide seams between detail levels.
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let a = 0; a < n; a++) {
    const lowAt = (b: number) => {
      const i = dx ? a : b, j = dx ? b : a, y = at(i, j), next = at(i + dx, j + dz)
      const edge = dx > 0 ? i === n - 1 : dx < 0 ? i === 0 : dz > 0 ? j === n - 1 : j === 0
      return edge ? Math.min(next, y - Math.max(0.75, cell, Math.abs(next - y))) : next
    }
    const nextTo = (b: number) => (dx ? at(a + dx, b) : at(b, a + dz))
    for (let b = 0; b < n;) {
      const y = dx ? at(a, b) : at(b, a), low = lowAt(b), next = nextTo(b)
      let len = 1
      while (b + len < n && (dx ? at(a, b + len) : at(b + len, a)) === y && lowAt(b + len) === low && nextTo(b + len) === next) len++
      if (y > floor && low < y) {
        // From the real drop: a skirt must not turn a grassy step at a tile's edge into rock.
        const cliff = Math.max(0, Math.min(1, ((y - next) / cell - 0.9) / 0.9)), s = 0.92 - cliff * 0.18
        const v = (x: number, yy: number, z: number) => out.v(x, yy, z, dx, 0, dz, yy === low ? s : 1, cliff)
        if (dx) {
          const x = x0 + (a + (dx > 0 ? 1 : 0)) * cell, za = z0 + b * cell, zb = za + len * cell
          const [p, q] = dx > 0 ? [zb, za] : [za, zb]
          v(x, low, p); v(x, low, q); v(x, y, q); v(x, y, p)
        } else {
          const z = z0 + (a + (dz > 0 ? 1 : 0)) * cell, xa = x0 + b * cell, xb = xa + len * cell
          const [p, q] = dz > 0 ? [xa, xb] : [xb, xa]
          v(p, low, z); v(q, low, z); v(q, y, z); v(p, y, z)
        }
      }
      b += len
    }
  }
  return out.done()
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

function groundMaterial(map: MapDef, mask: THREE.Texture, extent: number): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true })
  const { ground, shore, road, cliff } = map.look
  const colour = (c: number) => ({ value: new THREE.Color(c) })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uMask: { value: mask }, uBounce: { value: new THREE.Color(map.look.haze).multiplyScalar(map.look.night ? 0.12 : 0.8) }, uWater: { value: map.waterY },
      groundA: colour(ground[0]), groundB: colour(ground[1]), groundC: colour(ground[2]),
      shore: colour(shore), road: colour(road), cliffA: colour(cliff[0]), cliffB: colour(cliff[1]),
    })
    s.vertexShader = 'varying vec3 vW; varying vec3 vN;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vW = position; vN = normal;')
      // Low steps are lit almost like the slope they make up; only real cliffs get a hard side.
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = normalize(mix(vec3(0.0, 1.0, 0.0), objectNormal, 0.3 + 0.7 * color.g));')
    s.fragmentShader = `varying vec3 vW; varying vec3 vN;
      uniform sampler2D uMask; uniform vec3 uBounce; uniform float uWater; uniform vec3 groundA, groundB, groundC, shore, road, cliffA, cliffB;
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
      vec3 base = mix(groundA, groundB, smoothstep(0.3, 0.8, patchy + (fine - 0.5) * 0.4));
      base = mix(base, groundC, smoothstep(0.45, 0.85, vnoise(q * 0.09 + 31.0) + (clump - 0.5) * 0.3) * 0.85);
      // Broad light and dark drifts, and a little less colour than the palette: big fields of it add up.
      base = mix(vec3(dot(base, vec3(0.3, 0.6, 0.1))), base, 0.93) * (0.86 + 0.3 * vnoise(q * 0.045 + 11.0) + (clump - 0.5) * 0.1);
      float above = vW.y - uWater + (fine - 0.5) * 0.7 + (clump - 0.5) * 0.35;
      // Voxel by voxel dithering blends one ground into the next.
      float dither = (grain - 0.5) * detail;
      vec4 mask = texture2D(uMask, (q + ${extent.toFixed(1)}) / ${(extent * 2).toFixed(1)});
      float path = mask.r + ((fine - 0.5) * 0.45 + (clump - 0.5) * 0.25) * (1.0 - abs(mask.r * 2.0 - 1.0) * 0.6);
      base = mix(base, road, smoothstep(0.2, 0.75, path + dither * 0.35));
      float sand = 1.0 - smoothstep(0.75, 1.75, above + dither * 0.55);
      base = mix(base, shore, sand);
      base = mix(base, shore * 0.8, 1.0 - smoothstep(0.15, 0.55, above + dither * 0.2));
      // Rock lies in uneven layers.
      float layer = vnoise(vec2(vW.y * 0.55 + vnoise(q * 0.05) * 5.0, 3.0)) + (vnoise(vec2(q.x + q.y, vW.y * 2.0) * 0.4) - 0.5) * 0.5;
      vec3 rock = mix(cliffA, cliffB, smoothstep(0.35, 0.65, layer + dither * 0.3));
      if (vN.y < 0.5) {
        vec3 side = mix(rock, shore * 0.85, sand);
        // Low steps keep mostly the top colour, so gentle slopes do not read as stripes.
        base = mix(mix(side, base * 0.95, clump > 0.55 ? 0.94 : 0.84), side, vColor.g);
      } else base = mix(base, rock, vColor.g * 0.8 * (1.0 - sand));
      diffuseColor.rgb = base * vColor.r * (1.0 + (grain - 0.5) * 0.11 * detail + (clump - 0.5) * 0.09 * detail + (fine - 0.5) * 0.08);
      float heat = mask.g;
      `).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      // Light thrown back by the land around: the tone curve would turn shaded dark rock black.
      if (vN.y < 0.5) reflectedLight.indirectDiffuse += vColor.g * uBounce * (diffuseColor.rgb * 0.6 + 0.045);`).replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance += vec3(1.0, 0.27, 0.06) * heat * heat * (0.75 + 0.25 * clump);`)
  }
  return m
}

interface Tile { x: number; z: number; mid?: number; near?: THREE.Mesh; fine?: THREE.Mesh; sphere: THREE.Sphere; used: number }
interface Block { x: number; z: number; far: number; sphere: THREE.Sphere; tiles: Tile[] }
export interface Reach { near: number; mid: number; fine: boolean }

export class Terrain {
  private blocks: Block[] = []
  private batch!: THREE.BatchedMesh
  private material!: THREE.MeshLambertMaterial
  private mask!: Awaited<ReturnType<typeof groundMask>>
  private close = new Set<Tile>()
  private frame = 0

  private constructor(private scene: THREE.Scene, private map: MapDef) {}

  static async create(scene: THREE.Scene, map: MapDef, pace: Pace, progress: (done: number) => void): Promise<Terrain> {
    const t = new Terrain(scene, map), extent = extentOf(map)
    t.mask = await groundMask(map, pace)
    t.material = groundMaterial(map, t.mask.tex, extent)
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
        const block: Block = { x: x + TILE, z: z + TILE, far: -1, sphere: far.boundingSphere!, tiles: [] }
        add(far, (id) => { block.far = id })
        for (const [dx, dz] of [[0, 0], [TILE, 0], [0, TILE], [TILE, TILE]]) {
          const mid = tileGeometry(map, x + dx, z + dz, TILE, MID)
          if (!mid) continue
          const tile: Tile = { x: x + dx + TILE / 2, z: z + dz + TILE / 2, sphere: mid.boundingSphere!, used: 0 }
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

  private build(t: Tile, key: 'near' | 'fine') {
    const geo = tileGeometry(this.map, t.x - TILE / 2, t.z - TILE / 2, TILE, key === 'fine' ? FINE : NEAR)
    if (!geo) return
    const mesh = (t[key] = new THREE.Mesh(geo, this.material))
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    this.scene.add(mesh)
    this.close.add(t)
  }

  private drop(t: Tile) {
    for (const key of ['near', 'fine'] as const) {
      t[key]?.removeFromParent()
      t[key]?.geometry.dispose()
      t[key] = undefined
    }
    this.close.delete(t)
  }

  /** zoom above 1 brings distant ground in view closer, as a scope does. */
  update(focus: THREE.Vector3, frustum: THREE.Frustum, reach: Reach, zoom: number) {
    this.frame++
    const key = reach.fine ? 'fine' : 'near'
    const gap = (x: number, z: number, half: number) => Math.hypot(Math.max(Math.abs(focus.x - x) - half, 0), Math.max(Math.abs(focus.z - z) - half, 0)) / zoom
    // One new close tile a frame, unless the player would stand on a coarse one.
    let builds = 1
    for (const b of this.blocks) {
      const seen = frustum.intersectsSphere(b.sphere)
      const split = b.tiles.length > 0 && gap(b.x, b.z, TILE) < reach.mid
      this.batch.setVisibleAt(b.far, seen && !split)
      for (const t of b.tiles) {
        const inView = seen && split && frustum.intersectsSphere(t.sphere)
        const d = split ? gap(t.x, t.z, TILE / 2) : Infinity
        if (inView && d < reach.near && !t[key] && (builds > 0 || d === 0)) { this.build(t, key); builds-- }
        const close = d < reach.near ? t[key] : undefined
        if (t.near) t.near.visible = inView && close === t.near
        if (t.fine) t.fine.visible = inView && close === t.fine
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
    this.material.dispose()
    this.mask.tex.dispose()
  }
}
