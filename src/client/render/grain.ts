// What things are made of: small tiling textures drawn in code, and a guess at the material of every face from its colour.
// They only nudge the painted colours: calm up close, gone by the time they would shimmer.
import * as THREE from 'three'

export const LAYER = { plaster: 0, wood: 1, brick: 2, tile: 3, metal: 4, stone: 5, leaves: 6, rock: 7, grass: 8, sand: 9, dirt: 10, asphalt: 11 } as const
/** Metres one picture covers. */
export const SPAN = [3.2, 1.5, 2, 1.8, 2.4, 3, 1.7, 5, 3.4, 4.2, 2.8, 3.6]
const SIZE = 256

const mod = (a: number, n: number) => ((a % n) + n) % n
const rnd = (x: number, y: number, s: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
/** Smooth noise that repeats after px by py cells. */
function soft(u: number, v: number, px: number, py: number, s: number) {
  const x = u * px, y = v * py, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b)
  const at = (p: number, q: number) => rnd(mod(i + p, px), mod(j + q, py), s)
  return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g
}
/** Distances to the two nearest of scattered points, in cells, and which is nearest. */
function cells(u: number, v: number, n: number, s: number): [number, number, number] {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y)
  let a = 9, b = 9, id = 0
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const ci = mod(i + p, n), cj = mod(j + q, n), d = Math.hypot(i + p + 0.15 + 0.7 * rnd(ci, cj, s) - x, j + q + 0.15 + 0.7 * rnd(ci, cj, s + 1) - y)
    if (d < a) { b = a; a = d; id = rnd(ci, cj, s + 2) } else if (d < b) b = d
  }
  return [a, b, id]
}
/** Short tapering strokes strewn about: how high the topmost one stands here, and which it is. */
function blades(u: number, v: number, n: number, s: number): [number, number] {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y)
  let top = 0, id = 0.5
  for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) {
    const ci = mod(i + p, n), cj = mod(j + q, n), turn = rnd(ci, cj, s) * Math.PI * 2, dx = x - i - p - rnd(ci, cj, s + 1), dy = y - j - q - rnd(ci, cj, s + 2)
    const along = (dx * Math.cos(turn) + dy * Math.sin(turn)) / 1.5, off = Math.abs(dy * Math.cos(turn) - dx * Math.sin(turn))
    if (along < 0 || along > 1) continue
    const h = (0.35 + 0.65 * along) * (1 - ramp(0.5, 1, off / (0.3 * (1 - along * 0.8)))) * (0.6 + 0.4 * rnd(ci, cj, s + 3))
    if (h > top) { top = h; id = rnd(ci, cj, s + 4) }
  }
  return [top, id]
}
const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Height and tone, both about 0.5, for each material. */
const DRAW: ((u: number, v: number) => [number, number])[] = [
  // Plaster: trowel marks and slow stains.
  (u, v) => { const t = soft(u + soft(u, v, 5, 5, 3) * 0.08, v, 7, 16, 1), g = soft(u, v, 90, 90, 2); return [t * 0.7 + g * 0.3, 0.5 + (soft(u, v, 4, 3, 4) - 0.5) * 0.34 + (t - 0.5) * 0.24 + (g - 0.5) * 0.1] },
  // Wood: long grain, wandering a little.
  (u, v) => { const w = v + soft(u, v, 3, 4, 5) * 0.05, g = soft(u, w, 3, 26, 6), f = soft(u, w, 7, 80, 7), k = ramp(0.62, 0.9, g); return [0.5 - k * 0.3 + (f - 0.5) * 0.3, 0.52 + (g - 0.5) * 0.75 + (f - 0.5) * 0.4 - k * 0.2] },
  // Brick: courses showing through in places.
  (u, v) => {
    const rows = 10, y = v * rows, r = Math.floor(y), x = u * 5 + (r & 1) * 0.5, c = Math.floor(x), ex = Math.min(x - c, 1 - x + c) / 5, ey = Math.min(y - r, 1 - y + r) / rows
    const joint = ramp(0.003, 0.011, Math.min(ex, ey)), show = ramp(0.42, 0.62, soft(u, v, 4, 4, 8) * 0.75 + soft(u, v, 13, 13, 9) * 0.25)
    return [0.35 + 0.3 * (joint * show + (1 - show)) + soft(u, v, 60, 60, 10) * 0.08, 0.5 + show * ((joint - 1) * 0.34 + (rnd(mod(c, 5), r, 11) - 0.5) * 0.5) + (soft(u, v, 5, 5, 12) - 0.5) * 0.4]
  },
  // Roof tiles: rows with a lip.
  (u, v) => { const y = v * 7, r = Math.floor(y), x = u * 6 + (r & 1) * 0.5, c = Math.floor(x), t = y - r, e = Math.min(x - c, 1 - x + c); return [0.2 + t * 0.5 + ramp(0, 0.1, e) * 0.2, 0.42 + (rnd(mod(c, 6), r, 13) - 0.5) * 0.42 + t * 0.2 - (1 - ramp(0, 0.05, e)) * 0.18 - (1 - ramp(0, 0.1, t)) * 0.3] },
  // Metal: rubbed, with a few long scratches.
  (u, v) => { const s = soft(u, v, 2, 120, 14), b = soft(u, v, 6, 6, 15); return [0.5 + (b - 0.5) * 0.25 + (s - 0.5) * 0.1, 0.5 + (b - 0.5) * 0.5 + (s - 0.5) * 0.28] },
  // Stone and concrete: slow stains and fine grit.
  (u, v) => { const b = soft(u, v, 4, 4, 16), m = soft(u, v, 11, 11, 17), g = soft(u, v, 100, 100, 18); return [0.5 + (g - 0.5) * 0.4 + (m - 0.5) * 0.12, 0.5 + (b - 0.5) * 0.26 + (m - 0.5) * 0.12 + (g - 0.5) * 0.16] },
  // Leaves: overlapping dabs.
  (u, v) => { const [a, b, id] = cells(u, v, 15, 20), [c, , jd] = cells(u + 0.37, v + 0.21, 27, 23), m = soft(u, v, 4, 4, 24); return [0.7 - a * 0.4, 0.5 + (id - 0.5) * 0.18 + (0.45 - a) * 0.3 + (jd - 0.5) * 0.1 + (m - 0.5) * 0.3 - (1 - ramp(0, 0.2, b - a)) * 0.05 - c * 0.05] },
  // Rock: broken into plates.
  (u, v) => { const wu = u + soft(u, v, 9, 9, 28) * 0.03, wv = v + soft(u, v, 9, 9, 29) * 0.03, [, , id] = cells(wu, wv, 5, 26), [, , jd] = cells(wu, wv, 13, 30), m = soft(u, v, 7, 7, 32), f = soft(u, v, 50, 50, 31); return [0.3 + id * 0.3 + jd * 0.14 + m * 0.2, 0.5 + (id - 0.5) * 0.1 + (jd - 0.5) * 0.09 + (m - 0.5) * 0.24 + (f - 0.5) * 0.18] },
  // Grass from above: blades lying every way over each other.
  (u, v) => { const [a, s] = blades(u, v, 22, 34), [b, t] = blades(u + 0.31, v + 0.17, 34, 37), m = soft(u, v, 6, 6, 36), top = Math.max(a, b * 0.8); return [0.25 + top * 0.55, 0.42 + top * 0.3 + ((a >= b * 0.8 ? s : t) - 0.5) * 0.26 + (m - 0.5) * 0.3] },
  // Sand: ripples that come and go.
  (u, v) => { const w = Math.sin((v * 22 + soft(u, v, 4, 4, 38) * 3.2 + soft(u, v, 9, 9, 39)) * Math.PI * 2) * 0.5 + 0.5, m = ramp(0.35, 0.7, soft(u, v, 3, 3, 40)), g = soft(u, v, 110, 110, 41); return [0.4 + w * 0.3 * m + g * 0.12, 0.5 + (w - 0.5) * 0.18 * m + (g - 0.5) * 0.2 + (soft(u, v, 5, 5, 42) - 0.5) * 0.3] },
  // Trodden earth with small stones.
  (u, v) => { const [a, , id] = cells(u, v, 20, 44), p = id > 0.72 ? 1 - ramp(0.16, 0.26, a) : 0, m = soft(u, v, 8, 8, 47), g = soft(u, v, 64, 64, 48); return [0.4 + p * 0.4 + (g - 0.5) * 0.24, 0.5 + p * (id - 0.7) * 1.5 + (m - 0.5) * 0.46 + (g - 0.5) * 0.24] },
  // Asphalt: grit and a mended crack or two.
  (u, v) => { const [a, b] = cells(u + soft(u, v, 12, 12, 50) * 0.05, v, 3, 51), k = 1 - ramp(0.0, 0.025, b - a), g = soft(u, v, 128, 128, 52), m = soft(u, v, 5, 5, 53); return [0.5 + (g - 0.5) * 0.5 - k * 0.4 - a * 0, 0.5 + (g - 0.5) * 0.4 + (m - 0.5) * 0.4 - k * 0.22] },
]
/** How deep each one's relief is. */
const DEPTH = [1, 1.6, 3, 4, 0.9, 2, 3.2, 2.6, 3, 2.6, 2.4, 1.6]

/** Red and green: slope. Blue: tone, a half being none. Alpha: height. Drawn once and kept. */
export const SURFACES = { value: blank() }
function blank() { const t = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, 1); t.needsUpdate = true; return t }
let drawn: Promise<void> | null = null
export function drawSurfaces(rest: () => Promise<void> | void, anisotropy: number): Promise<void> {
  return drawn ??= (async () => {
    const n = SIZE, data = new Uint8Array(n * n * 4 * DRAW.length), h = new Float32Array(n * n), tone = new Float32Array(n * n)
    for (let l = 0; l < DRAW.length; l++) {
      let sum = 0
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) { const k = y * n + x, [a, b] = DRAW[l](x / n, y / n); h[k] = a; tone[k] = b; sum += b }
        const wait = rest()
        if (wait) await wait
      }
      // An even picture must not change the painted colour.
      const off = 0.5 - sum / (n * n)
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const k = y * n + x, o = (l * n * n + k) * 4, dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]
        data[o] = 128 - 127 * Math.max(-1, Math.min(1, dx * DEPTH[l]))
        data[o + 1] = 128 - 127 * Math.max(-1, Math.min(1, dy * DEPTH[l]))
        data[o + 2] = 255 * Math.max(0, Math.min(1, tone[k] + off))
        data[o + 3] = 255 * Math.max(0, Math.min(1, h[k]))
      }
    }
    const t = new THREE.DataArrayTexture(data, n, n, DRAW.length)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = anisotropy
    t.needsUpdate = true
    SURFACES.value.dispose()
    SURFACES.value = t
  })()
}

const GREEN = /palm|pine|bush|jungle|fern|sagebrush|cactus|tree|planter/, RUIN = /ruin|pillar|idol|mouth|temple|arch|statue|altar|totem/, ROCK = /rock|boulder|hoodoo|basalt|^cap|arch_half|mine_cap|goat/, BARE = /^soldier|^foe_|^hat_|:head|shell|bomb|flag|heal_ring|health|shield|hook|zip_handle|duck|key/
const HOUSE = /house|flat|shop|hotel|office|loft|hall|base|mass|edge|villa|cottage|barn|warehouse|tower|spa|station|lab|hut|temple|diner|garage|park|ruin|idol|mouth|windmill/
const hsl = { h: 0, s: 0, l: 0 }, tint = new THREE.Color()

/** Adds what each corner is made of: layer, which way the grain runs, how strongly it shows, and gloss. */
export function classify(kind: string, geo: THREE.BufferGeometry) {
  if (geo.attributes.surf) return
  const P = geo.attributes.position, C = geo.attributes.color, M = geo.attributes.mask, N = geo.attributes.normal, I = geo.index!, surf = new Uint8Array(P.count * 4)
  geo.setAttribute('surf', new THREE.BufferAttribute(surf, 4))
  if (BARE.test(kind)) return
  const gun = !HOUSE.test(kind) && /^(rifle|smg|lmg|burst|shotgun|sniper|pistol|rocket|blower|claws|bonk|turret|buggy|pad|vent|zip)/.test(kind)
  // Triangles that share corners and a side are one face, and are judged as one.
  const own = new Map<string, number[]>(), root: number[] = [], hues: [number, number][] = [], top = (i: number) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
  const id = Array.from({ length: P.count }, (_, i) => {
    const key = [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)].map((v) => Math.round(v * 200)).join()
    // Two paints can meet at one corner: those stay two faces. Shade alone does not part them.
    const same = own.get(key) ?? own.set(key, []).get(key)!, sum = C.getX(i) + C.getY(i) + C.getZ(i) + 1e-4, r = C.getX(i) / sum, b = C.getZ(i) / sum
    let n = same.find((o) => Math.abs(hues[o][0] - r) + Math.abs(hues[o][1] - b) < 0.08)
    if (n === undefined) { same.push((n = root.length)); root.push(n); hues.push([r, b]) }
    return n
  })
  for (let t = 0; t < I.count; t += 3) { const a = top(id[I.getX(t)]); root[top(id[I.getX(t + 1)])] = a; root[top(id[I.getX(t + 2)])] = a }
  // The brightest corner is the nearest to the colour as painted.
  const faces = new Map<number, THREE.Box3>(), paint = new Map<number, number>(), at = new THREE.Vector3()
  for (let i = 0; i < P.count; i++) { const f = top(id[i]); let box = faces.get(f); if (!box) faces.set(f, (box = new THREE.Box3())); box.expandByPoint(at.fromBufferAttribute(P, i)); const p = paint.get(f); if (p === undefined || C.getY(i) > C.getY(p)) paint.set(f, i) }
  // A wall is put together from panels, each shaded on its own. Those in one plane and one paint are brought most of the way to one tone.
  if (HOUSE.test(kind)) {
    const coats = new Map<string, [number, number][]>(), plane = (i: number) => { const n = [N.getX(i), N.getY(i), N.getZ(i)], a = n.findIndex((v) => Math.abs(v) > 0.98); if (a < 0) return ''; const k = [a, n[a] > 0, Math.round([P.getX(i), P.getY(i), P.getZ(i)][a] * 20)].join(), [r, b] = hues[id[i]], paints = coats.get(k) ?? coats.set(k, []).get(k)!; let c = paints.findIndex((q) => Math.abs(q[0] - r) + Math.abs(q[1] - b) < 0.06); if (c < 0) c = paints.push([r, b]) - 1; return k + ',' + c }
    const keys = Array.from({ length: P.count }, (_, i) => plane(i)), top = new Map<string, number>(), sum = (i: number) => C.getX(i) + C.getY(i) + C.getZ(i)
    keys.forEach((k, i) => { if (k) top.set(k, Math.max(top.get(k) ?? 0, sum(i))) })
    keys.forEach((k, i) => { const now = sum(i), most = k ? top.get(k)! : now; if (now < most && now > most * 0.3) { const g = 1 + (most / now - 1) * 0.8 * Math.min(1, (now / most - 0.3) * 6); C.setXYZ(i, Math.min(1, C.getX(i) * g), Math.min(1, C.getY(i) * g), Math.min(1, C.getZ(i) * g)) } })
  }
  for (let t = 0; t < I.count; t += 3) {
    const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)], face = top(id[v[0]]), ext = faces.get(face)!.getSize(at).toArray(), best = paint.get(face)!
    if (M.getX(v[0]) || M.getY(v[0])) continue
    tint.setRGB(C.getX(best), C.getY(best), C.getZ(best)).getHSL(hsl, THREE.SRGBColorSpace)
    const hue = hsl.h * 360, { s, l } = hsl, up = Math.abs(N.getY(v[0]))
    let layer: number = LAYER.plaster, show = 0.5, gloss = 0
    if (hue > 60 && hue < 170 && GREEN.test(kind)) { layer = LAYER.leaves; show = 0.55 }
    else if (ROCK.test(kind) && !(hue > 8 && s > 0.75)) { layer = LAYER.rock; show = 0.75 }
    else if (RUIN.test(kind) && s < 0.5) { layer = LAYER.stone; show = 0.8 }
    else if (gun) { layer = LAYER.metal; show = 0.5; gloss = 0.35 }
    else if (hue > 160 && hue < 190 && l > 0.17 && l < 0.4 && s > 0.17 && s < 0.36) { layer = LAYER.metal; show = 0.2; gloss = 0.9 }
    else if (s < 0.13) { layer = l < 0.42 ? LAYER.metal : LAYER.stone; show = 0.7; gloss = l < 0.42 ? 0.35 : 0 }
    else if ((hue < 24 || hue > 350) && s > 0.24 && HOUSE.test(kind) && (up > 0.35 || Math.min(Math.max(ext[0], ext[2]), ext[1]) > 1)) { layer = up > 0.35 ? LAYER.tile : LAYER.brick; show = 0.75 }
    else if (hue >= 14 && hue < 46 && l < 0.66 && s < 0.62) { layer = LAYER.wood; show = 0.7 }
    else if (hue >= 60 && hue < 200) { gloss = 0.12; show = 0.45 }
    else if (s > 0.6 && l < 0.6) { gloss = 0.15; show = 0.4 }
    // Trims and small pieces stay plain, or they turn to noise.
    const size = Math.max(...ext)
    if (size < 0.25) show *= 0.35
    // A wide floor or wall of one plank's grain is too much of it.
    if (layer === LAYER.wood && [...ext].sort((p, q) => q - p)[1] > 2) show *= 0.5
    // Grain runs along the longer side.
    const flat = Math.abs(N.getX(v[0])) > 0.7 ? 0 : up > 0.7 ? 1 : 2, a = flat === 0 ? 2 : 0, b = flat === 1 ? 2 : 1, turn = ext[b] > ext[a] ? 1 : 0
    const roof = HOUSE.test(kind) && N.getY(v[0]) > 0.9 && Math.min(ext[0], ext[2]) > 3 ? 2 : 0
    for (const i of v) surf.set([layer, turn + roof, 255 * show, 255 * gloss], i * 4)
  }
}

/** Reads a face's surface in its own space, so the pattern goes where the thing goes. */
export const SURFACE_VERTEX = /* glsl */`
  attribute vec4 surf; flat varying vec4 vSurf; varying vec3 vOwn, vOwnN; flat varying vec3 vAxisX, vAxisZ; flat varying float vOwnHue;`
export const SURFACE_VERTEX_MAIN = /* glsl */`
  vSurf = vec4(surf.xy, surf.zw / 255.0); vOwn = position; vOwnN = normal;
  #ifdef USE_BATCHING
    vAxisX = normalize(batchingMatrix[0].xyz); vAxisZ = normalize(batchingMatrix[2].xyz); vOwnHue = fract(sin(dot(floor(batchingMatrix[3].xz + 0.5), vec2(12.99, 78.23))) * 437.55);
  #else
    vAxisX = vec3(1.0, 0.0, 0.0); vAxisZ = vec3(0.0, 0.0, 1.0); vOwnHue = 0.5;
  #endif`
export const SURFACE_FRAGMENT = /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray uSurfaces; flat varying vec4 vSurf; varying vec3 vOwn, vOwnN; flat varying vec3 vAxisX, vAxisZ; flat varying float vOwnHue; vec3 gSlope = vec3(0.0);
  // Not a constant array: some Android drivers read those wrong, which turned every building white.
  uniform float uSpan[${SPAN.length}];`
/** After the colour is known. Leaves the slope for the normal. */
export const SURFACE_COLOUR = /* glsl */`
  if (vSurf.z > 0.01) {
    vec3 side = abs(vOwnN);
    bool isX = side.x > side.y && side.x > side.z, isY = !isX && side.y > side.z;
    vec2 q = isX ? vOwn.zy : isY ? vOwn.xz : vOwn.xy;
    float turned = mod(vSurf.y, 2.0);
    // Every roof has its own cast, so that they stand apart from above.
    if (vSurf.y > 1.5) { diffuseColor.rgb *= vOwnHue < 0.34 ? vec3(1.6, 0.78, 0.58) : vOwnHue < 0.67 ? vec3(0.55, 0.95, 1.05) : vec3(1.35, 1.2, 0.85); }
    if (turned > 0.5) q = q.yx;
    int layer = int(vSurf.x + 0.5);
    vec4 t = texture(uSurfaces, vec3(q / uSpan[layer], float(layer)));
    diffuseColor.rgb *= 1.0 + (t.b - 0.5) * 1.1 * vSurf.z;
    gGloss = vSurf.w * (0.75 + (t.a - 0.5) * 0.8);
    if (uFine > 0.5) {
      vec2 w = (t.rg - 0.5) * vSurf.z;
      if (turned > 0.5) w = w.yx;
      vec3 axisY = vec3(0.0, 1.0, 0.0);
      gSlope = isX ? vAxisZ * w.x + axisY * w.y : isY ? vAxisX * w.x + vAxisZ * w.y : vAxisX * w.x + axisY * w.y;
      // Edges are rubbed a little paler.
      float cut = 1.0 - max(side.x, max(side.y, side.z)) / max(length(vOwnN), 0.001);
      diffuseColor.rgb *= 1.0 + smoothstep(0.02, 0.2, cut) * vSurf.z * 0.22 * t.a;
    }
  }`
export const SURFACE_NORMAL = 'normal = normalize(normal + (viewMatrix * vec4(gSlope, 0.0)).xyz);'
