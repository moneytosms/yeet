// Every model in the world is drawn from here: one batch to see, one that only casts shadows,
// one for the outline round enemies, and soft blobs under things too far for real shadows.
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Level } from './lod.ts'

/** Seen only by the shadow camera. */
export const CASTER_LAYER = 1

/** Lambert with vertex colours; the instance colour paints only the team parts. */
export function paintMaterial(team?: { value: THREE.Color }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true })
  m.onBeforeCompile = (s) => {
    if (team) s.uniforms.uTeam = team
    s.vertexShader = 'attribute float team;\n' + (team ? 'uniform vec3 uTeam;\n' : '') + s.vertexShader.replace('#include <color_vertex>', `
      #if defined( USE_COLOR_ALPHA ) || defined( USE_BATCHING_COLOR )
        vColor = vec4( color, 1.0 );
        #ifdef USE_BATCHING_COLOR
          vColor.rgb *= mix( vec3( 1.0 ), getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb, team );
        #endif
      #else
        vColor.rgb = color;
      #endif
      ${team ? 'vColor.rgb *= mix( vec3( 1.0 ), uTeam, team );' : ''}
    `)
  }
  m.customProgramCacheKey = () => (team ? 'paint-uniform' : 'paint-batch')
  return m
}

/** A pale rim, about a pixel and a half wide at any distance, so enemies stand out. */
function outlineMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0xf6ead2, side: THREE.BackSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float away = -(modelViewMatrix * batchingMatrix * vec4(position, 1.0)).z;
      transformed += normal * away * 0.0021 * smoothstep(7.0, 16.0, away);`)
  }
  return m
}

/** Normals shared between faces, so the pushed-out shell has no gaps at voxel corners. */
function shell(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const bare = new THREE.BufferGeometry()
  bare.setAttribute('position', geo.attributes.position)
  bare.setIndex(geo.index)
  const out = mergeVertices(bare, 1e-3)
  out.computeVertexNormals()
  return out
}

/** A BatchedMesh refilled from the front each frame. */
class Fill {
  readonly mesh: THREE.BatchedMesh
  private ids = new Map<string, number>()
  private n = 0
  private shown = 0
  constructor(scene: THREE.Scene, private max: number, material: THREE.Material, geos: Map<string, THREE.BufferGeometry>, coloured: boolean) {
    let verts = 0, index = 0
    for (const g of geos.values()) { verts += g.attributes.position.count; index += g.index!.count }
    this.mesh = new THREE.BatchedMesh(max, verts, index, material)
    this.mesh.frustumCulled = false
    for (const [key, g] of geos) this.ids.set(key, this.mesh.addGeometry(g))
    const white = new THREE.Vector4(1, 1, 1, 1)
    for (let i = 0; i < max; i++) {
      this.mesh.addInstance(0)
      this.mesh.setVisibleAt(i, false)
      if (coloured) this.mesh.setColorAt(i, white as unknown as THREE.Color)
    }
    scene.add(this.mesh)
  }
  has(key: string) { return this.ids.has(key) }
  begin() { this.n = 0 }
  add(key: string, matrix: THREE.Matrix4, colour?: THREE.Color) {
    const geo = this.ids.get(key)
    if (geo === undefined || this.n >= this.max) return
    const i = this.n++
    this.mesh.setGeometryIdAt(i, geo)
    this.mesh.setMatrixAt(i, matrix)
    if (colour) this.mesh.setColorAt(i, colour)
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

export interface Draw {
  colour?: THREE.Color
  /** Which level casts its shadow; 0 means it casts none. */
  shadow?: 0 | 1 | 2
  outline?: boolean
}

const BLOBS = 512

export class Pool {
  private main!: Fill
  private casters!: Fill
  private outlines!: Fill
  private material = paintMaterial()
  private outline = outlineMaterial()
  private hidden = new THREE.MeshBasicMaterial()
  private blobs: THREE.InstancedMesh
  private blobCount = 0
  private m = new THREE.Matrix4()

  constructor(private scene: THREE.Scene, private max: number) {
    const size = 64, data = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2)
      data.set([0, 0, 0, Math.round(255 * Math.max(0, 1 - r * r) ** 1.5)], (y * size + x) * 4)
    }
    const map = new THREE.DataTexture(data, size, size)
    map.magFilter = map.minFilter = THREE.LinearFilter
    map.needsUpdate = true
    const mat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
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
    const main = new Map<string, THREE.BufferGeometry>(), cast = new Map<string, THREE.BufferGeometry>(), rim = new Map<string, THREE.BufferGeometry>()
    for (const [kind, g] of levels) {
      g.forEach((geo, i) => main.set(`${kind}/${i}`, geo))
      cast.set(`${kind}/1`, g[1])
      cast.set(`${kind}/2`, g[2])
      if (outlined(kind)) for (const i of [0, 1, 2]) rim.set(`${kind}/${i}`, shell(g[Math.max(1, i)]))
    }
    this.main = new Fill(this.scene, this.max, this.material, main, true)
    this.main.mesh.receiveShadow = true
    this.casters = new Fill(this.scene, this.max, this.hidden, cast, false)
    this.casters.mesh.castShadow = true
    this.casters.mesh.layers.set(CASTER_LAYER)
    this.outlines = new Fill(this.scene, 80, this.outline, rim, false)
  }

  begin() {
    this.main.begin()
    this.casters.begin()
    this.outlines.begin()
    this.blobCount = 0
  }

  add(kind: string, level: Level, matrix: THREE.Matrix4, o: Draw = {}) {
    const key = `${kind}/${level}`
    this.main.add(key, matrix, o.colour ?? WHITE)
    if (o.shadow) this.casters.add(`${kind}/${o.shadow}`, matrix)
    if (o.outline) this.outlines.add(key, matrix)
  }

  /** A soft round patch of shade on the ground. */
  blob(x: number, y: number, z: number, radius: number) {
    if (this.blobCount >= BLOBS) return
    this.m.makeScale(radius, 1, radius).setPosition(x, y + 0.04, z)
    this.blobs.setMatrixAt(this.blobCount++, this.m)
  }

  end() {
    this.main.end()
    this.casters.end()
    this.outlines.end()
    this.blobs.count = this.blobCount
    this.blobs.visible = this.blobCount > 0
    this.blobs.instanceMatrix.needsUpdate = true
  }
}

const WHITE = new THREE.Color(1, 1, 1)
