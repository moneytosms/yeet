// The picture's last steps on high: the scene in full range with clean edges, soft contact shade worked out from its
// depth at half size, a glow round what is brighter than white, then the tone curve. Other levels draw straight to the screen.
import * as THREE from 'three'
import { BEHIND, type Smoke } from './smoke.ts'

const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
/** Sizes of glow: a quarter of the picture, then each half the last. */
const RINGS = 4

const DEPTH = /* glsl */`
  uniform highp sampler2D uDepth; uniform vec4 uLens;
  /** Metres from the eye. Lens: how much a unit of screen widens per metre, then near and far. */
  float metres(vec2 uv) { float d = texture2D(uDepth, uv).r; return uLens.z * uLens.w / (uLens.w - d * (uLens.w - uLens.z)); }
  vec3 place(vec2 uv, float m) { return vec3((uv * 2.0 - 1.0) * uLens.xy * m, -m); }`

export class Post {
  private scene!: THREE.WebGLRenderTarget
  private shade = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, format: THREE.RGFormat, type: THREE.HalfFloatType }))
  private glow = Array.from({ length: RINGS }, () => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType }))
  private smoke = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType })
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private stage = new THREE.Scene()
  private eye = new THREE.Camera()
  private lens = BEHIND.uLens
  private depth = BEHIND.uDepth
  private fog = { uSmoke: { value: this.smoke.texture }, uSmoky: { value: 0 } }
  private occlude; private blur; private down; private up; private finish

  constructor(private gl: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false
    this.stage.add(this.quad)
    const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more })
    const { lens: uLens, depth: uDepth } = this
    this.occlude = pass({ uLens, uDepth, uSize: { value: new THREE.Vector2() }, uFull: { value: new THREE.Vector2() } }, `${DEPTH}
      uniform vec2 uSize, uFull;
      /** A point on what is seen there, exactly where its depth was measured: a hair off, and level ground shades itself. The quarter keeps points that fall between two texels from wavering. */
      vec3 seenAt(vec2 uv) { uv = (floor(uv * uFull + 0.25) + 0.5) / uFull; return place(uv, metres(uv)); }
      void main(){
        vec3 p = seenAt(vUv); float m = -p.z;
        if (m > 60.0) { gl_FragColor = vec4(1.0, m, 0.0, 1.0); return; }
        vec2 px = 1.0 / uFull;
        // The flatter of the two sides, so edges get a normal of their own.
        vec3 r = seenAt(vUv + vec2(px.x, 0.0)) - p, l = p - seenAt(vUv - vec2(px.x, 0.0));
        vec3 t = seenAt(vUv + vec2(0.0, px.y)) - p, b = p - seenAt(vUv - vec2(0.0, px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b)), v = normalize(-p);
        // A pattern that evens out over four by four points, which is what the blur gathers.
        vec2 cell = floor(mod(gl_FragCoord.xy, 4.0)); float noise = fract(cell.x * 0.25 + cell.y * 0.4375 + 0.03), jump = fract(cell.y * 0.25 + cell.x * 0.5625 + 0.1);
        // Depth is coarse far off: let flat ground there off lightly.
        const float REACH = 1.1; float lean = 0.02 + m * 0.004;
        float wide = min(REACH / (m * uLens.y) * 0.5, 0.22), seen = 0.0;
        for (int s = 0; s < 3; s++) {
          float a = (float(s) + noise) * 1.04720; vec3 dir = vec3(cos(a), sin(a), 0.0);
          vec3 side = dir - v * dot(dir, v), axis = normalize(cross(dir, v)), flat3 = n - axis * dot(n, axis);
          float len = length(flat3), g = sign(dot(side, flat3)) * acos(clamp(dot(flat3, v) / max(len, 0.0001), -1.0, 1.0));
          float h1 = -1.0, h2 = -1.0;
          for (int k = 1; k <= 4; k++) {
            float f = (float(k) - 1.0 + jump) / 4.0; f = f * f + 0.012; vec2 o = dir.xy * vec2(uSize.y / uSize.x, 1.0) * f * wide;
            vec3 q = seenAt(vUv + o) - p, w = seenAt(vUv - o) - p; float dq = length(q), dw = length(w);
            h1 = max(h1, mix(-1.0, dot(q, v) / dq - lean, smoothstep(REACH, REACH * 0.3, dq)));
            h2 = max(h2, mix(-1.0, dot(w, v) / dw - lean, smoothstep(REACH, REACH * 0.3, dw)));
          }
          float a1 = g + min(acos(h1) - g, 1.5708), a2 = g + max(-acos(h2) - g, -1.5708);
          seen += len * 0.25 * ((-cos(2.0 * a1 - g) + cos(g) + 2.0 * a1 * sin(g)) + (-cos(2.0 * a2 - g) + cos(g) + 2.0 * a2 * sin(g)));
        }
        gl_FragColor = vec4(mix(clamp(seen / 3.0, 0.0, 1.0), 1.0, smoothstep(26.0, 60.0, m)), m, 0.0, 1.0);
      }`)
    this.blur = pass({ uFrom: { value: null }, uStep: { value: new THREE.Vector2() } }, `uniform sampler2D uFrom; uniform vec2 uStep;
      void main(){
        vec2 c = texture2D(uFrom, vUv).rg; float sum = c.r * 0.28, all = 0.28;
        // Ground seen at a low angle falls away fast without being an edge: go by how far off the slope a neighbour is.
        float on = texture2D(uFrom, vUv + uStep).g - c.g, back = c.g - texture2D(uFrom, vUv - uStep).g, lean = abs(on) < abs(back) ? on : back;
        for (int i = 1; i <= 3; i++) for (int s = -1; s <= 1; s += 2) {
          vec2 t = texture2D(uFrom, vUv + uStep * float(i * s)).rg; float w = (0.3 - 0.06 * float(i)) * exp(-abs(t.g - c.g - lean * float(i * s)) * 14.0 / (0.25 + c.g * 0.12));
          sum += t.r * w; all += w;
        }
        gl_FragColor = vec4(sum / all, c.g, 0.0, 1.0);
      }`)
    this.down = pass({ uFrom: { value: null }, uPixel: { value: new THREE.Vector2() }, uFirst: { value: 0 }, ...this.fog }, `uniform sampler2D uFrom, uSmoke; uniform float uSmoky; uniform vec2 uPixel; uniform float uFirst;
      vec3 at(vec2 o){ vec3 c = texture2D(uFrom, vUv + o * uPixel).rgb; if (uFirst > 0.5) { c = clamp(c, 0.0, 12.0); if (uSmoky > 0.5) { vec4 s = texture2D(uSmoke, vUv + o * uPixel); c = c * (1.0 - s.a) + s.rgb; } float m = max(c.r, max(c.g, c.b)); c *= smoothstep(1.15, 2.4, m); c /= 1.0 + m * 0.35; } return c; }
      void main(){ gl_FragColor = vec4((at(vec2(-1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0)) + at(vec2(1.0))) * 0.25, 1.0); }`)
    this.up = pass({ uFrom: { value: null }, uPixel: { value: new THREE.Vector2() } }, `uniform sampler2D uFrom; uniform vec2 uPixel;
      void main(){ vec3 c = texture2D(uFrom, vUv).rgb * 4.0; vec2 o = uPixel;
        c += (texture2D(uFrom, vUv + vec2(o.x, 0.0)).rgb + texture2D(uFrom, vUv - vec2(o.x, 0.0)).rgb + texture2D(uFrom, vUv + vec2(0.0, o.y)).rgb + texture2D(uFrom, vUv - vec2(0.0, o.y)).rgb) * 2.0;
        c += texture2D(uFrom, vUv + o).rgb + texture2D(uFrom, vUv - o).rgb + texture2D(uFrom, vUv + vec2(o.x, -o.y)).rgb + texture2D(uFrom, vUv + vec2(-o.x, o.y)).rgb;
        gl_FragColor = vec4(c / 16.0, 1.0); }`, { blending: THREE.AdditiveBlending, transparent: true })
    this.finish = pass({ uLens, uDepth, uScene: { value: null }, uShade: { value: null }, uGlow: { value: null }, uHalf: { value: new THREE.Vector2() }, uBloom: { value: 0.2 }, ...this.fog }, `${DEPTH}
      uniform sampler2D uScene, uShade, uGlow, uSmoke; uniform float uSmoky; uniform vec2 uHalf; uniform float uBloom;
      void main(){
        vec3 c = texture2D(uScene, vUv).rgb;
        // Shade comes from the half-size neighbours at the same depth, so it stops at edges.
        float m = metres(vUv), sum = 0.0, all = 0.0; vec2 g = vUv * uHalf - 0.5, i = floor(g), f = g - i;
        for (int k = 0; k < 4; k++) {
          vec2 o = vec2(k & 1, k >> 1), t = texture2D(uShade, (i + o + 0.5) / uHalf).rg; float w = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) + 0.02;
          w /= 0.02 + abs(t.g - m) / m; sum += t.r * w; all += w;
        }
        float ao = sum / all, light = dot(c, vec3(0.21, 0.72, 0.07));
        // Sunlight fills corners that the sky cannot see.
        ao = mix(ao, 1.0, 0.4 * smoothstep(0.35, 1.1, light));
        c *= pow(vec3(ao), vec3(1.0, 1.1, 1.18));
        if (uSmoky > 0.5) { vec4 s = texture2D(uSmoke, vUv); c = c * (1.0 - s.a) + s.rgb; }
        c += texture2D(uGlow, vUv).rgb * uBloom;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Under one step of grey, so wide skies show no bands.
        gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      }`, { toneMapped: true })
  }

  /** Whether this graphics card can draw brighter than white. */
  static works = (gl: THREE.WebGLRenderer) => gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float')

  set bloom(v: number) { this.finish.uniforms.uBloom.value = v }

  private fit() {
    const { x: w, y: h } = this.gl.getDrawingBufferSize(new THREE.Vector2())
    if (this.scene?.width === w && this.scene.height === h) return
    this.scene?.dispose()
    this.scene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) })
    for (const t of this.shade) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    this.smoke.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    this.glow.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))))
  }

  private run(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat
    this.gl.setRenderTarget(to)
    this.gl.render(this.stage, this.eye)
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, smoke: Smoke['mesh']) {
    const { gl, shade, glow } = this, auto = gl.autoClear
    this.fit()
    gl.setRenderTarget(this.scene)
    gl.autoClear = true
    gl.render(scene, camera)
    gl.autoClear = false
    const shadows = gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate = false
    const high = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom
    this.lens.value.set(high * camera.aspect, high, camera.near, camera.far)
    this.depth.value = this.scene.depthTexture
    this.fog.uSmoky.value = smoke.visible ? 1 : 0
    if (smoke.visible) {
      smoke.material.uniforms.uView.value.set(this.smoke.width, this.smoke.height)
      const back = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha()
      gl.setRenderTarget(this.smoke)
      gl.setClearColor(0, 0)
      gl.clear()
      gl.render(smoke, camera)
      gl.setClearColor(back, alpha)
    }
    this.occlude.uniforms.uSize.value.set(shade[0].width, shade[0].height)
    this.occlude.uniforms.uFull.value.set(this.scene.width, this.scene.height)
    this.run(this.occlude, shade[0])
    const b = this.blur.uniforms
    b.uFrom.value = shade[0].texture; b.uStep.value.set(1 / shade[0].width, 0)
    this.run(this.blur, shade[1])
    b.uFrom.value = shade[1].texture; b.uStep.value.set(0, 1 / shade[0].height)
    this.run(this.blur, shade[0])
    let from = this.scene
    for (const t of glow) {
      const d = this.down.uniforms
      d.uFrom.value = from.texture; d.uPixel.value.set(1 / from.width, 1 / from.height); d.uFirst.value = from === this.scene ? 1 : 0
      this.run(this.down, t)
      from = t
    }
    for (let i = RINGS - 1; i > 0; i--) {
      const u = this.up.uniforms
      u.uFrom.value = glow[i].texture; u.uPixel.value.set(1 / glow[i].width, 1 / glow[i].height)
      this.run(this.up, glow[i - 1])
    }
    const f = this.finish.uniforms
    f.uScene.value = this.scene.texture; f.uShade.value = shade[0].texture; f.uGlow.value = glow[0].texture; f.uHalf.value.set(shade[0].width, shade[0].height)
    this.run(this.finish, null)
    gl.shadowMap.autoUpdate = shadows
    gl.autoClear = auto
  }

  dispose() {
    this.scene?.depthTexture?.dispose()
    for (const t of [this.scene, this.smoke, ...this.shade, ...this.glow]) t?.dispose()
    for (const m of [this.occlude, this.blur, this.down, this.up, this.finish]) m.dispose()
    this.quad.geometry.dispose()
  }
}
