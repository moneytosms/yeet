// How everything in the world is lit: the baked light of bake.ts, the shadow map near the player, lamps, and the haze.
// Any Lambert material joins in with lit(). The numbers are shared, so changing map changes them all at once.
import * as THREE from 'three'
import type { MapDef, MapLook, Vec3 } from '../../shared/types.ts'
import { CELL, STOREY, type Baked } from './bake.ts'
import { sunDirection } from './sky.ts'

const volume = (data: Uint8Array, nx: number, ny: number, nz: number, filter: THREE.MagnificationTextureFilter) => {
  // Layers lie one over the other, so the texture's depth is height.
  const t = new THREE.Data3DTexture(data, nx, nz, ny)
  t.minFilter = t.magFilter = filter
  t.needsUpdate = true
  return t
}

/** Open sky everywhere, for when there is no map. */
const DAY = new Uint8Array([255, 255, 0, 0]), AIRY = new Uint8Array([255, 255, 255, 255])

export const SHADE = {
  uLight: { value: volume(DAY, 1, 1, 1, THREE.LinearFilter) }, uWalls: { value: volume(AIRY, 1, 1, 1, THREE.NearestFilter) },
  uFrom: { value: new THREE.Vector3() }, uCells: { value: new THREE.Vector3(1, 1, 1) },
  /** Lamplight colours. */
  uWarm: { value: new THREE.Color() }, uCool: { value: new THREE.Color() },
  /** What is left in a room without windows. */
  uGloom: { value: new THREE.Color() },
  /** Sun and sky on a white wall, for what is not lit by the lights. */
  uSunLight: { value: new THREE.Color() }, uSkyLight: { value: new THREE.Color() },
  uRim: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunGlow: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uSkyGloss: { value: new THREE.Color() },
  /** Haze: from, to, how much lies low, and how high that reaches; w above 0. */
  uAir: { value: new THREE.Vector4(70, 260, 0, 10) }, uSea: { value: 0 },
  /** 1 on high: surface relief and gloss. */
  uFine: { value: 1 },
}

/** How each map breathes: low mist (share per 100 m), its depth in metres, and how much the sun colours the haze. */
const MIST: Partial<Record<MapDef['id'], [number, number, number]>> = { island: [0.1, 7, 0.5], volcano: [0.24, 16, 0.75], canyon: [0.2, 14, 0.5], city: [0.45, 7, 0.0] }
export const mistOf = (map: MapDef) => MIST[map.id] ?? [0.1, 8, 0.4]

export function setShade(map: MapDef, baked: Baked) {
  const { look } = map, { nx, ny, nz } = baked
  SHADE.uLight.value.dispose()
  SHADE.uWalls.value.dispose()
  SHADE.uLight.value = volume(baked.light, nx, ny, nz, THREE.LinearFilter)
  SHADE.uWalls.value = volume(baked.walls, nx, ny, nz, THREE.NearestFilter)
  SHADE.uFrom.value.set(baked.from.x, baked.from.y, baked.from.z)
  SHADE.uCells.value.set(nx, ny, nz)
  SHADE.uWarm.value.setRGB(1, 0.62, 0.32).multiplyScalar(look.night ? 9 : 4)
  SHADE.uCool.value.setRGB(0.3, 0.95, 0.8).multiplyScalar(look.night ? 7 : 3)
  SHADE.uGloom.value.set(look.night ? 0x8a8470 : 0xd2c2ae).multiplyScalar(look.night ? 0.9 : 1.9)
  SHADE.uSunDir.value.copy(sunDirection(look))
  const [low, high, glow] = mistOf(map)
  hazeOf(look, SHADE.uHaze.value)
  SHADE.uSunGlow.value.set(look.sunColour).multiplyScalar(look.night ? 0.25 : 1.15).lerp(SHADE.uHaze.value, 1 - glow)
  SHADE.uSkyGloss.value.set(look.skyLow).lerp(new THREE.Color(look.skyTop), 0.5)
  SHADE.uRim.value.set(look.night ? 0x9fd8cc : 0xfff0d8)
  SHADE.uAir.value.set(look.hazeFrom, look.hazeTo, low / 100, high)
  SHADE.uSea.value = map.waterY
}
export const hazeOf = (look: MapLook, out = new THREE.Color()) => out.set(look.haze)

/** The light at one point, as the shader would find it: sky and sun 0 to 1, and lamps as a colour. */
export function lightAt(b: Baked, p: Vec3): { sky: number; sun: number; lamp: THREE.Color } {
  const i = THREE.MathUtils.clamp(Math.round((p.x - b.from.x) / CELL), 0, b.nx - 1), j = THREE.MathUtils.clamp(Math.round((p.y - b.from.y) / STOREY), 0, b.ny - 1), k = THREE.MathUtils.clamp(Math.round((p.z - b.from.z) / CELL), 0, b.nz - 1)
  const id = (j * b.nx * b.nz + k * b.nx + i) * 4, v = [0, 1, 2, 3].map((n) => b.light[id + n] / 255)
  return { sky: v[0], sun: v[1], lamp: SHADE.uWarm.value.clone().multiplyScalar(v[2] ** 2).add(SHADE.uCool.value.clone().multiplyScalar(v[3] ** 2)) }
}

export const HAZE = /* glsl */`
  uniform vec3 uHaze, uSunGlow, uSunDir; uniform vec4 uAir; uniform float uSea;
  /** Distance, a little mist in the low ground, and warmer towards the sun. */
  vec3 hazed(vec3 c, vec3 at) {
    vec3 ray = at - cameraPosition; float away = length(ray); ray /= max(away, 0.001);
    float f = smoothstep(uAir.x, uAir.y, away);
    float drop = exp(-max(min(at.y, cameraPosition.y) - uSea, 0.0) / uAir.w);
    f = 1.0 - (1.0 - f) * exp(-max(away - 6.0, 0.0) * uAir.z * drop);
    return mix(c, mix(uHaze, uSunGlow, pow(max(dot(ray, uSunDir), 0.0), 6.0) * 0.7), f);
  }`

export const FIELD = /* glsl */`
  precision highp sampler3D;
  uniform sampler3D uLight, uWalls; uniform vec3 uFrom, uCells;
  /**
   * Sky, sun, warm and cool lamplight at a point. Walls between cells keep each side's light to itself.
   * An upright face beside a door also asks alpha, which carries the wall on across the doorway: 4 bits along x, 4 along z.
   */
  vec4 lightField(vec3 at, bool upright) {
    vec3 g = clamp((at - uFrom) / vec3(${CELL}, ${STOREY}, ${CELL}), vec3(0.0), uCells - 1.0), i = min(floor(g), max(uCells - 2.0, 0.0)), f = g - i;
    ivec3 b = ivec3(i), r = ivec3(g + 0.5);
    // Which storey first, then which side of the walls on that storey.
    float wall = texelFetch(uWalls, ivec3(r.x, r.z, b.y), 0).g;
    if (wall < 0.998) { f.y = step(wall, f.y); r.y = b.y + int(f.y); }
    vec4 t = texelFetch(uWalls, ivec3(b.x, r.z, r.y), 0); float on = floor(floor(t.a * 255.0 + 0.5) / 16.0);
    wall = t.r > 0.998 && upright && on < 15.0 ? on / 14.0 : t.r;
    if (wall < 0.998) { f.x = step(wall, f.x); r.x = b.x + int(f.x); }
    t = texelFetch(uWalls, ivec3(r.x, b.z, r.y), 0); on = mod(floor(t.a * 255.0 + 0.5), 16.0);
    wall = t.b > 0.998 && upright && on < 15.0 ? on / 14.0 : t.b;
    if (wall < 0.998) f.z = step(wall, f.z);
    return texture(uLight, ((i + f + 0.5) / uCells).xzy);
  }`

interface Options {
  /** GLSL for an extra factor on the shadow of the sky, in scope of the fragment. */
  open?: string
  /** GLSL true for people, who must always be seen. */
  person?: string
}

/** Adds the world's light to a Lambert shader about to be compiled. */
export function lit(s: THREE.WebGLProgramParametersWithUniforms, o: Options = {}) {
  Object.assign(s.uniforms, SHADE)
  s.vertexShader = 'varying vec3 vAt;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec4 litAt = vec4(transformed, 1.0);
    #ifdef USE_BATCHING
      litAt = batchingMatrix * litAt;
    #endif
    #ifdef USE_INSTANCING
      litAt = instanceMatrix * litAt;
    #endif
    vAt = (modelMatrix * litAt).xyz;`)
  s.fragmentShader = 'varying vec3 vAt;\nuniform vec3 uWarm, uCool, uGloom, uRim, uSkyGloss; uniform float uFine; float gGloss = 0.0;\n' + FIELD + HAZE + '\n' + s.fragmentShader
    .replace('#include <lights_fragment_end>', `
      vec3 worldN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
      vec4 air = lightField(vAt + worldN * 0.14, abs(worldN.y) < 0.5);
      float open = air.x * mix(air.x, 1.0, 0.75), beam = smoothstep(0.2, 0.62, air.y);
      ${o.open ?? ''}
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        // The shadow map near by; what was baked beyond it. Where the bake is sure there is no sun, no stray beam gets in.
        vec2 rim = abs(vDirectionalShadowCoord[0].xy * 2.0 - 1.0);
        float edge = receiveShadow ? smoothstep(0.8, 0.97, max(rim.x, rim.y)) : 1.0;
        reflectedLight.directDiffuse *= mix(smoothstep(0.0, 0.06, air.y), beam, edge);
      #else
        reflectedLight.directDiffuse *= beam;
      #endif
      vec3 lamps = uWarm * air.z * air.z + uCool * air.w * air.w;
      irradiance = irradiance * open + uGloom * (1.0 - open) + lamps * (0.8 + 0.2 * worldN.y);
      vec3 toEye = normalize(cameraPosition - vAt);
      float graze = 1.0 - max(dot(worldN, toEye), 0.0);
      ${o.person ? `if (${o.person}) {
        // People never sink into the dark, and stand off whatever is behind them.
        // The further off, the more: at forty metres they are a few points wide.
        float off = smoothstep(12.0, 45.0, distance(cameraPosition, vAt));
        irradiance = max(irradiance, uGloom * 1.5 + 0.3) * (1.0 + 0.35 * off);
        totalEmissiveRadiance += uRim * mix(graze * graze * graze, graze, off * 0.6) * (0.3 + 0.35 * open) * (0.35 + diffuseColor.rgb) + diffuseColor.rgb * off * 0.16;
      }` : ''}
      if (gGloss > 0.01) {
        float mirror = 0.05 + 0.95 * graze * graze * graze * graze;
        totalEmissiveRadiance += gGloss * mirror * (uSkyGloss * open * (0.55 + 0.45 * worldN.y) + lamps * 0.35);
        #if NUM_DIR_LIGHTS > 0
          vec3 halfway = normalize(uSunDir + toEye);
          totalEmissiveRadiance += gGloss * reflectedLight.directDiffuse * pow(max(dot(worldN, halfway), 0.0), 60.0) * 6.0;
        #endif
      }
      #include <lights_fragment_end>`)
    .replace('#include <tonemapping_fragment>', `gl_FragColor.rgb = ${o.person ? `mix(gl_FragColor.rgb, hazed(gl_FragColor.rgb, vAt), ${o.person} ? 0.55 : 1.0)` : 'hazed(gl_FragColor.rgb, vAt)'};\n#include <tonemapping_fragment>`)
    .replace('#include <fog_fragment>', '')
}
