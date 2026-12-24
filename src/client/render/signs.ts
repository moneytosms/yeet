// Flat shapes on small cards, all drawn in one call: impact stars, rings, glows and light pools.
// Whoever wants one adds it every frame.
import * as THREE from 'three'

const SHAPES = { glow: 0, ring: 1, star: 2 }
export interface Sign {
  shape: keyof typeof SHAPES
  at: THREE.Vector3
  /** Width in metres. */
  size?: number
  colour: number
  alpha?: number
  /** Ring: width of the line, as a share of the radius. */
  thick?: number
  turn?: number
  /** Lies on the ground, or faces along a direction. Otherwise it faces the camera. */
  flat?: boolean
  along?: THREE.Vector3
  /** Adds light instead of covering. */
  light?: boolean
  /** Metres to push away from the camera, to layer cards. */
  back?: number
}

const MAX = 500
const FORWARD = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)

export class Signs {
  private list: Sign[] = []
  private mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private tone: THREE.InstancedBufferAttribute
  private form: THREE.InstancedBufferAttribute

  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(1, 1)
    this.tone = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
    this.form = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3)
    geo.setAttribute('tone', this.tone)
    geo.setAttribute('form', this.form)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
      // Colour comes ready multiplied, so covering and adding light can share a call.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 tone; attribute vec3 form; varying vec4 vTone; varying vec3 vForm; varying vec2 vP;
        void main(){ vTone = tone; vForm = form; vP = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec4 vTone; varying vec3 vForm; varying vec2 vP;
        void main(){
          float r = length(vP), a;
          if (vForm.x < 0.5) a = pow(max(0.0, 1.0 - r), 2.0);
          else if (vForm.x < 1.5) a = smoothstep(1.0, 0.97, r) * smoothstep(1.0 - vForm.y - 0.03, 1.0 - vForm.y, r);
          else {
            // Nine uneven points.
            float k = atan(vP.y, vP.x) / 6.2832 * 9.0, i = floor(k), f = abs(fract(k) - 0.5) * 2.0;
            float tip = 0.72 + 0.28 * fract(sin(i * 12.9) * 43.7);
            a = step(r, mix(tip, 0.42, f));
          }
          a *= vTone.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vTone.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vForm.z));
        }`,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    this.mesh.count = 0
    scene.add(this.mesh)
  }

  add(sign: Sign) { if (this.list.length < MAX) this.list.push(sign) }

  end(camera: THREE.Camera) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), roll = new THREE.Quaternion()
    this.list.forEach((g, i) => {
      q.copy(g.flat ? DOWN : g.along ? q.setFromUnitVectors(FORWARD, g.along) : camera.quaternion)
      if (g.turn) q.multiply(roll.setFromAxisAngle(FORWARD, g.turn))
      p.copy(g.at)
      if (g.back) p.addScaledVector(s.copy(p).sub(camera.position).normalize(), g.back)
      this.mesh.setMatrixAt(i, m.compose(p, q, s.setScalar(g.size ?? 1)))
      c.set(g.colour)
      this.tone.setXYZW(i, c.r, c.g, c.b, g.alpha ?? 1)
      this.form.setXYZ(i, SHAPES[g.shape], g.thick ?? 0.15, g.light ? 1 : 0)
    })
    this.mesh.count = this.list.length
    this.mesh.visible = this.mesh.count > 0
    this.mesh.instanceMatrix.needsUpdate = this.tone.needsUpdate = this.form.needsUpdate = true
    this.list.length = 0
  }
}
