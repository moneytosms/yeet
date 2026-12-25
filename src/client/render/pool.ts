// Every model in the world is drawn from here: one batch to see, one that only casts shadows,
// one for the outline round enemies, and soft blobs under things too far for real shadows.
import * as THREE from 'three'
import type { PropId } from '../../shared/types.ts'
import type { Level } from './lod.ts'
import { GUNS } from './models.ts'
import { lit } from './shade.ts'
import { classify, SURFACE_COLOUR, SURFACE_FRAGMENT, SURFACE_NORMAL, SURFACE_VERTEX, SURFACE_VERTEX_MAIN, SURFACES, SPAN } from './grain.ts'
import { FADES } from './near.ts'

/** Seen only by the shadow camera. */
export const CASTER_LAYER = 1

/** How strongly windows, lamps and signs shine by themselves. Set by the map's look. */
export const GLOW = { value: 0.3 }

/** Where your head is, as the camera sees it, and how far round the line to it `cutting` paint leaves everything out, in metres. */
const CUT = { value: new THREE.Vector4() }
/** Makes a material leave that out. */
export function cutOpen(s: THREE.WebGLProgramParametersWithUniforms) {
  s.uniforms.uCut = CUT
  s.fragmentShader = 'uniform vec4 uCut;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    { float far = length( uCut.xyz ), along = dot( -vViewPosition, uCut.xyz / far );
    if ( along < far - 0.5 && distance( -vViewPosition, uCut.xyz / far * along ) < uCut.w ) discard; }`)
}

/**
 * Lambert with vertex colours; the instance colour paints only the team parts, and glowing parts light themselves.
 * With `team` it is for a single model on show in the menus; without, for the world, with its light and surfaces.
 */
export function paintMaterial(team?: { value: THREE.Color }, glass = false, cutting = false): THREE.MeshLambertMaterial {
  // Both sides are drawn: models leave out faces they do not expect to be seen, and a wall with a hole in it is worse than a dark one.
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...(glass && { transparent: true, depthWrite: false, forceSinglePass: true }) })
  m.onBeforeCompile = (s) => {
    if (team) s.uniforms.uTeam = team
    s.uniforms.uGlow = GLOW
    s.vertexShader = 'attribute vec2 mask;\nvarying float vGlow;\nvarying float vLit;\n' + (team ? 'uniform vec3 uTeam;\n' : '') + s.vertexShader.replace('#include <color_vertex>', `
      vGlow = mask.y;
      vLit = 0.0;
      #if defined( USE_COLOR_ALPHA ) || defined( USE_BATCHING_COLOR )
        vColor = vec4( color, 1.0 );
        #ifdef USE_BATCHING_COLOR
          vec4 paint = getBatchingColor( getIndirectIndex( gl_DrawID ) );
          ${team ? '' : 'vPerson = step( 1.9, paint.a ); paint.a -= 2.0 * vPerson;'}
          vColor = vec4( vColor.rgb * mix( vec3( 1.0 ), paint.rgb, mask.x ), min( paint.a, 1.0 ) );
          // Past 1 it is a flash.
          vLit = max( paint.a - 1.0, 0.0 );
        #endif
      #else
        vColor.rgb = color;
      #endif
      ${team ? 'vColor.rgb *= mix( vec3( 1.0 ), uTeam, mask.x );' : ''}
    `)
    s.fragmentShader = 'varying float vGlow;\nvarying float vLit;\nuniform float uGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * vGlow * uGlow + (vColor.rgb * 0.7 + vec3(0.5, 0.4, 0.32)) * vLit;')
    if (cutting) cutOpen(s)
    if (team) return
    s.uniforms.uSurfaces = SURFACES
    s.uniforms.uSpan = { value: SPAN }
    s.vertexShader = 'flat varying float vPerson;\n' + SURFACE_VERTEX + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SURFACE_VERTEX_MAIN)
    s.fragmentShader = 'flat varying float vPerson;\n' + SURFACE_FRAGMENT + '\n' + s.fragmentShader
      .replace('#include <alphamap_fragment>', SURFACE_COLOUR).replace('#include <normal_fragment_maps>', SURFACE_NORMAL)
    lit(s, { person: 'vPerson > 0.5' })
  }
  m.customProgramCacheKey = () => (team ? 'paint-uniform' : 'paint-batch') + cutting
  return m
}

/** A thin warm rim, under a pixel at any distance, so enemies stand out. */
function outlineMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0xf29a72, side: THREE.BackSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float away = -(modelViewMatrix * batchingMatrix * vec4(position, 1.0)).z;
      transformed += normal * away * 0.0011 * smoothstep(7.0, 16.0, away);`)
  }
  return m
}

const shells = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
/** Corners shared between faces, so the pushed-out shell has no gaps. */
function shell(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  let out = shells.get(geo)
  if (out) return out
  const P = geo.attributes.position, I = geo.index!, seen = new Map<number, number>()
  const pos: number[] = [], idx = new Uint32Array(I.count), to = new Uint32Array(P.count)
  for (let i = 0; i < P.count; i++) {
    // Millimetres, packed into one whole number.
    const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 1000) + 65536)
    const key = (x * 131072 + y) * 131072 + z
    let at = seen.get(key)
    if (at === undefined) { seen.set(key, (at = pos.length / 3)); pos.push(P.getX(i), P.getY(i), P.getZ(i)) }
    to[i] = at
  }
  for (let i = 0; i < I.count; i++) idx[i] = to[I.getX(i)]
  out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  out.computeVertexNormals()
  shells.set(geo, out)
  return out
}

/** A BatchedMesh refilled from the front each frame. */
class Fill {
  readonly mesh: THREE.BatchedMesh
  private ids = new Map<string, number>()
  private n = 0
  private shown = 0
  constructor(scene: THREE.Scene, private max: number, material: THREE.Material | THREE.Material[], geos: Map<string, THREE.BufferGeometry>, coloured: boolean) {
    let verts = 0, index = 0
    // Models that borrow from each other share one copy.
    for (const g of new Set(geos.values())) { verts += g.attributes.position.count; index += g.index!.count }
    this.mesh = new THREE.BatchedMesh(max, verts, index, material as THREE.Material)
    // Several materials are drawn one after the other, each over everything.
    if (Array.isArray(material)) material.forEach((_, i) => this.mesh.geometry.addGroup(0, Infinity, i))
    // Whoever fills it leaves out what cannot be seen.
    this.mesh.frustumCulled = this.mesh.perObjectFrustumCulled = false
    const made = new Map<THREE.BufferGeometry, number>()
    for (const [key, g] of geos) {
      let id = made.get(g)
      if (id === undefined) made.set(g, (id = this.mesh.addGeometry(g)))
      this.ids.set(key, id)
    }
    const white = new THREE.Vector4(1, 1, 1, 1)
    for (let i = 0; i < max; i++) {
      this.mesh.addInstance(0)
      this.mesh.setVisibleAt(i, false)
      if (coloured) this.mesh.setColorAt(i, white)
    }
    scene.add(this.mesh)
  }
  begin() { this.n = 0 }
  /** `alpha` below 1 is how solid it is, above 1 how much it lights up (less than 0.9). `person` marks who must always stand out and adds 2. */
  add(key: string, matrix: THREE.Matrix4, colour?: THREE.Color, person = false, alpha = 1) {
    const geo = this.ids.get(key)
    if (geo === undefined || this.n >= this.max) return
    const i = this.n++
    this.mesh.setGeometryIdAt(i, geo)
    this.mesh.setMatrixAt(i, matrix)
    if (colour) this.mesh.setColorAt(i, TINT.set(colour.r, colour.g, colour.b, alpha + (person ? 2 : 0)))
    this.mesh.setVisibleAt(i, true)
  }
  end() {
    for (let i = this.n; i < this.shown; i++) this.mesh.setVisibleAt(i, false)
    this.shown = this.n
    this.mesh.visible = this.n > 0
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.dispose()
  }
}

const TINT = new THREE.Vector4()
const isPerson = (kind: string) => kind.startsWith('soldier_') || kind.startsWith('foe_')

export interface Draw {
  colour?: THREE.Color
  /** Which level casts its shadow; 0 means it casts none. */
  shadow?: 0 | 1 | 2
  outline?: boolean
  /** Below 1 it is drawn as glass, this solid. Players, guns and what stands in the camera's way only. */
  solid?: number
  /** Flashes up when hit, 0 to 1. */
  lit?: number
}

const BLOBS = 512

export class Pool {
  private main!: Fill
  private casters!: Fill
  private outlines!: Fill
  private faded!: Fill
  /** The nearest face first, unseen, so that only that one is painted: clean glass instead of a tangle of insides. */
  private fading = [new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }), paintMaterial(undefined, true)]
  private material = paintMaterial()
  /** The same with a hole in it, for the moments a wall is between you and the camera. Apart, since a shader that can leave things out is slower on phones. */
  private holed = paintMaterial(undefined, false, true)
  private at = new THREE.Vector3()
  private outline = outlineMaterial()
  private counts = new Map<string, number>()
  private bounds = new Map<string, THREE.Box3>()
  /** Both sides cast: models leave out faces nobody sees, and light would come in there. */
  private hidden = new THREE.MeshBasicMaterial({ shadowSide: THREE.DoubleSide })
  private blobs: THREE.InstancedMesh
  private blobCount = 0
  private m = new THREE.Matrix4()

  constructor(private scene: THREE.Scene, private max: number) {
    const size = 64, data = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2)
      data.set([0, 0, 0, Math.round(255 * Math.max(0, 1 - r * r))], (y * size + x) * 4)
    }
    const map = new THREE.DataTexture(data, size, size)
    map.magFilter = map.minFilter = THREE.LinearFilter
    map.needsUpdate = true
    const mat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, BLOBS)
    this.blobs.frustumCulled = false
    this.blobs.renderOrder = 1
    scene.add(this.blobs)
  }

  /** levels holds [full, lod1, lod2] per kind. Kinds listed in outlined can get a rim. */
  load(levels: Map<string, THREE.BufferGeometry[]>, outlined: (kind: string) => boolean) {
    this.main?.dispose()
    this.casters?.dispose()
    this.outlines?.dispose()
    this.faded?.dispose()
    const main = new Map<string, THREE.BufferGeometry>(), cast = new Map<string, THREE.BufferGeometry>(), rim = new Map<string, THREE.BufferGeometry>(), faded = new Map<string, THREE.BufferGeometry>()
    this.counts.clear()
    this.bounds.clear()
    for (const [kind, g] of levels) {
      for (const geo of g) classify(kind, geo)
      g.forEach((geo, i) => { main.set(`${kind}/${i}`, geo); this.counts.set(`${kind}/${i}`, geo.index!.count / 3) })
      const box = new THREE.Box3()
      for (const geo of g) { geo.computeBoundingBox(); box.union(geo.boundingBox!) }
      this.bounds.set(kind, box)
      cast.set(`${kind}/1`, g[1])
      cast.set(`${kind}/2`, g[2])
      if (outlined(kind) || (GUNS as readonly string[]).includes(kind) || kind === 'shield' || kind === 'zip_post' || FADES.has(kind as PropId)) for (const i of [0, 1]) faded.set(`${kind}/${i}`, g[i])
      if (outlined(kind)) for (const i of [0, 1, 2]) rim.set(`${kind}/${i}`, shell(g[i]))
    }
    this.main = new Fill(this.scene, this.max, this.material, main, true)
    this.main.mesh.receiveShadow = true
    this.casters = new Fill(this.scene, this.max, this.hidden, cast, false)
    this.casters.mesh.castShadow = true
    this.casters.mesh.layers.set(CASTER_LAYER)
    this.outlines = new Fill(this.scene, 260, this.outline, rim, false)
    this.faded = new Fill(this.scene, 48, this.fading, faded, true)
    this.faded.mesh.renderOrder = 3
  }

  /** One of everything, so every batch and shader has been used once before play starts. */
  warm(at: THREE.Matrix4) {
    this.add(GUNS[0], 1, at, { shadow: 1 })
    this.add('soldier_trooper:body', 1, at, { outline: true })
    this.add(GUNS[0], 1, at, { solid: 0.5 })
    this.blob(at.elements[12], at.elements[13], at.elements[14], 0.1)
  }

  /** Triangles in one level of a kind. */
  tris(kind: string, level: Level): number { return this.counts.get(`${kind}/${level}`) ?? 0 }

  /** Room a kind takes up at any level, before it is placed. */
  box(kind: string): THREE.Box3 | undefined { return this.bounds.get(kind) }

  dispose() {
    for (const f of [this.main, this.casters, this.outlines, this.faded]) f.dispose()
    for (const m of [this.material, this.holed, this.outline, this.hidden, ...this.fading]) m.dispose()
    this.blobs.removeFromParent()
    this.blobs.geometry.dispose()
    const mat = this.blobs.material as THREE.MeshBasicMaterial
    mat.map!.dispose()
    mat.dispose()
    this.blobs.dispose()
  }

  /** Leaves out whatever is between the camera and `head`, this far round the line. 0 for nothing. */
  cut(camera: THREE.Camera, head: THREE.Vector3, radius: number) {
    this.main.mesh.material = radius ? this.holed : this.material
    if (!radius) return
    const { x, y, z } = this.at.copy(head).applyMatrix4(camera.matrixWorldInverse)
    CUT.value.set(x, y, z, radius)
  }

  begin() {
    this.main.begin()
    this.casters.begin()
    this.outlines.begin()
    this.faded.begin()
    this.blobCount = 0
  }

  add(kind: string, level: Level, matrix: THREE.Matrix4, o: Draw = {}) {
    const key = `${kind}/${level}`
    const solid = o.solid ?? 1, colour = o.colour ?? WHITE
    if (solid < 0.99) { if (solid > 0.02) this.faded.add(`${kind}/${Math.min(1, level)}`, matrix, colour, isPerson(kind), solid) }
    else this.main.add(key, matrix, colour, isPerson(kind), 1 + (o.lit ?? 0))
    if (o.shadow) this.casters.add(`${kind}/${o.shadow}`, matrix)
    if (o.outline && solid > 0.99) this.outlines.add(key, matrix)
  }

  /** Only the shadow, of something out of view. */
  cast(kind: string, level: 1 | 2, matrix: THREE.Matrix4) { this.casters.add(`${kind}/${level}`, matrix) }

  /** A soft round patch of shade on the ground. */
  blob(x: number, y: number, z: number, radius: number) { this.smudge(this.m.makeScale(radius, 1, radius).setPosition(x, y + 0.04, z)) }
  /** The same, lying as this matrix says. */
  smudge(m: THREE.Matrix4) { if (this.blobCount < BLOBS) this.blobs.setMatrixAt(this.blobCount++, m) }

  end() {
    this.main.end()
    this.casters.end()
    this.outlines.end()
    this.faded.end()
    this.blobs.count = this.blobCount
    this.blobs.visible = this.blobCount > 0
    this.blobs.instanceMatrix.needsUpdate = true
  }
}

const WHITE = new THREE.Color(1, 1, 1)
