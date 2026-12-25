// Grass round the player: clumps of curved, tapering blades in the colour of the ground they stand on, shrinking away with distance.
import * as THREE from 'three'
import type { MapDef } from '../../shared/types.ts'
import { boxesNear } from './near.ts'
import { lit } from './shade.ts'
import { noise } from './sky.ts'
import { TURF, turfColours, type Terrain } from './terrain.ts'

/** Metres along one patch, and clumps tried in it. */
const PATCH = 6, TRIES = 150
interface Patch { box: THREE.Box3; data: Float32Array; near: number }

/** Blades of two bends, or one from the light version. */
function clump(blades: number, bends: number): THREE.InstancedBufferGeometry {
  const pos: number[] = [], up: number[] = [], idx: number[] = []
  for (let i = 0; i < blades; i++) {
    const a = i * 2.4 + 0.4, r = 0.3 * Math.sqrt((i + 0.4) / blades), x = Math.cos(a) * r, z = Math.sin(a) * r, t = a * 1.7, h = 0.2 + 0.2 * noise(i, 3), w = 0.021, lean = 0.05 + 0.12 * noise(i, 8), first = pos.length / 3
    for (let b = 0; b <= bends; b++) {
      const k = b / bends, wide = w * (1 - k ** 1.6), off = lean * k * k, y = h * (k - 0.12 * k * k) - (b ? 0 : 0.03)
      const mx = x + Math.sin(t) * off, mz = z + Math.cos(t) * off
      if (b === bends) { pos.push(mx, y, mz); up.push(k) }
      else { pos.push(mx - Math.cos(t) * wide, y, mz + Math.sin(t) * wide, mx + Math.cos(t) * wide, y, mz - Math.sin(t) * wide); up.push(k, k) }
    }
    for (let b = 0; b < bends - 1; b++) { const v = first + b * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2) }
    const v = first + (bends - 1) * 2
    idx.push(v, v + 1, v + 2)
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('high', new THREE.Float32BufferAttribute(up, 1))
  g.setIndex(idx)
  return g
}

export class Grass {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshLambertMaterial>
  private patches = new Map<string, Patch>()
  private spots!: THREE.InstancedBufferAttribute
  private shown = ''
  private time = { value: 0 }
  private reach = { value: 0 }
  private max = 0

  constructor(private map: MapDef, private terrain: Terrain) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, turfColours(map.look), { uTime: this.time, uReach: this.reach })
      s.vertexShader = `attribute vec4 spot; attribute float high; uniform float uTime, uReach; varying float vHigh;\n${TURF}\n` + s.vertexShader
        .replace('#include <color_vertex>', 'vColor.rgb = turf(spot.xz) * (0.72 + 0.62 * high) * (0.92 + 0.16 * fract(spot.w * 7.0)); vHigh = high;')
        .replace('#include <begin_vertex>', `
        float own = fract(spot.w), turn = spot.w * 6.2832, c = cos(turn), sn = sin(turn), away = distance(spot.xz, cameraPosition.xz);
        // Thins out blade by blade instead of ending in a line.
        float grown = (0.75 + 0.6 * fract(spot.w * 3.7)) * smoothstep(1.0, 0.72, away / (uReach * (0.45 + 0.55 * own)));
        vec3 transformed = vec3(position.x * c - position.z * sn, position.y, position.x * sn + position.z * c) * grown;
        float gust = sin(uTime * 1.7 + spot.x * 0.5 + spot.z * 0.35) + 0.5 * sin(uTime * 4.1 + spot.x * 1.9);
        transformed.xz += vec2(0.06, 0.035) * gust * high * high * grown;
        transformed += spot.xyz;`)
      // Both sides are lit from above, as the ground is, and light comes through the tips.
      s.fragmentShader = 'varying float vHigh;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;')
      lit(s)
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += reflectedLight.directDiffuse * vHigh * 0.45 * pow(max(dot(-toEye, uSunDir), 0.0), 3.0);\n#include <opaque_fragment>')
    }
    this.mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), m)
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** reach in metres, 0 for none; fine for blades that bend twice. */
  set(reach: number, fine: boolean) {
    this.reach.value = reach
    this.shown = ''
    this.patches.clear()
    this.mesh.visible = false
    if (!reach) return
    this.mesh.geometry.dispose()
    this.mesh.geometry = clump(fine ? 7 : 5, fine ? 2 : 1)
    this.max = Math.ceil((Math.PI * (reach + PATCH) ** 2) / PATCH ** 2) * TRIES
    this.spots = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4)
    this.spots.setUsage(THREE.DynamicDrawUsage)
    this.mesh.geometry.setAttribute('spot', this.spots)
  }

  private grow(px: number, pz: number): Patch {
    const { map, terrain } = this, { look, waterY } = map, x0 = px * PATCH, z0 = pz * PATCH, out: number[] = [], boxes = boxesNear(map.boxes, x0 + PATCH / 2, z0 + PATCH / 2, PATCH / 2 + 0.3)
    const box = new THREE.Box3()
    for (let i = 0; i < TRIES * look.tufts; i++) {
      const x = x0 + noise(px * 31 + i, pz) * PATCH, z = z0 + noise(pz * 17 + i, px + 5) * PATCH, own = noise(i, px + pz * 3)
      // Drifts of longer grass with bare turf between.
      if (terrain.road(x, z) > 0.1 + own * 0.2 || noise(Math.floor(x / 1.7), Math.floor(z / 1.7)) < 0.22) continue
      const y = map.heightAt(x, z)
      if (y < waterY + 1.5 + own * 0.4 || Math.abs(map.heightAt(x + 0.5, z) - y) + Math.abs(map.heightAt(x, z + 0.5) - y) > 0.62) continue
      if (map.lava.some((l) => Math.hypot(x - l.pos.x, z - l.pos.z) < l.radius + 1.5 && y < l.pos.y + 3)) continue
      // Nothing grows through a floor, nor under a roof.
      if (boxes.some((b) => x > b.min.x - 0.1 && x < b.max.x + 0.1 && z > b.min.z - 0.1 && z < b.max.z + 0.1 && b.min.y < y + 5 && b.max.y > y - 0.5)) continue
      out.push(x, y, z, own + Math.floor(noise(i, 9) * 8))
      box.expandByPoint(new THREE.Vector3(x, y, z))
    }
    return { box: box.expandByScalar(0.6), data: new Float32Array(out), near: 0 }
  }

  update(focus: THREE.Vector3, frustum: THREE.Frustum, time: number) {
    const reach = this.reach.value
    if (!reach) return
    this.time.value = time
    const cx = Math.floor(focus.x / PATCH), cz = Math.floor(focus.z / PATCH), r = Math.ceil(reach / PATCH), seen: [string, Patch][] = []
    // A few new patches a frame, nearest first; all at once when there are none.
    let grow = this.patches.size ? 2 : Infinity
    for (let ring = 0; ring <= r; ring++) for (let z = cz - ring; z <= cz + ring; z++) for (let x = cx - ring; x <= cx + ring; x += Math.abs(z - cz) === ring ? 1 : Math.max(1, ring * 2)) {
      const away = Math.hypot(Math.max(Math.abs((x + 0.5) * PATCH - focus.x) - PATCH / 2, 0), Math.max(Math.abs((z + 0.5) * PATCH - focus.z) - PATCH / 2, 0))
      if (away > reach) continue
      const key = `${x},${z}`
      let p = this.patches.get(key)
      if (!p) { if (grow-- <= 0) continue; this.patches.set(key, (p = this.grow(x, z))) }
      if (p.data.length && frustum.intersectsBox(p.box)) seen.push([key, p])
    }
    if (this.patches.size > (r * 2 + 4) ** 2) for (const key of this.patches.keys()) { const [x, z] = key.split(',').map(Number); if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > r + 1) this.patches.delete(key) }
    const list = seen.map((s) => s[0]).join(' ')
    if (list === this.shown) return
    this.shown = list
    let n = 0
    for (const [, p] of seen) { if ((n + p.data.length) / 4 > this.max) break; (this.spots.array as Float32Array).set(p.data, n); n += p.data.length }
    this.spots.clearUpdateRanges()
    this.spots.addUpdateRange(0, n)
    this.spots.needsUpdate = true
    this.mesh.geometry.instanceCount = n / 4
    this.mesh.visible = n > 0
  }
}
