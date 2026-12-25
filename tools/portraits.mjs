// node tools/portraits.mjs : renders public/models/soldier_<class>.glb with its primary gun
// in Three.js inside Playwright to transparent public/portraits/<class>.webp (2x, < 40 KB each).
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

const OUT_DIR = resolve('public/portraits')
const MAX_BYTES = 40 * 1024
// Target output pixel dimensions (2x for ~120x136 logical card portrait box).
const OUT_W = 280
const OUT_H = 320
const RENDER_W = 560
const RENDER_H = 640

// One pose, gun, team tint and framing tweak per class so each joke and weapon reads clearly.
const SPECS = {
  trooper: {
    gun: 'rifle',
    gunScale: 1.05,
    team: '#d4503c',
    yaw: 222,
    pitch: 8,
    pose: {
      body: [-0.03, 0.12, 0],
      head: [-0.05, -0.26, 0.04],
      // Rifle held diagonally across chest in clean 3/4 profile
      arm_r: [1.18, 0.25, -0.26],
      arm_l: [1.08, -0.62, 0.22],
      leg_l: [0.22, 0, -0.04],
      leg_r: [-0.18, 0, 0.04],
      gun: [-1.18, -0.95, 0.22],
      gunPos: [0.02, -0.02, -0.04],
    },
    frame: { minY: 0.56, maxY: 1.04, pad: 0.05 },
  },
  scout: {
    gun: 'smg',
    gunScale: 1.0, // real SMG model from origin/main
    team: '#1f97a2',
    yaw: 138,
    pitch: 9,
    pose: {
      body: [0.22, -0.14, 0.05],
      head: [-0.2, 0.28, -0.06],
      // Gun held low-right so goggles and snorkel stay wide open
      arm_r: [0.85, -0.28, -0.24],
      arm_l: [0.65, 0.12, 0.42],
      leg_l: [0.62, 0, -0.08],
      leg_r: [-0.5, 0, 0.08],
      gun: [-0.55, 0.55, -0.18],
      gunPos: [-0.02, -0.02, -0.04],
    },
    frame: { minY: 0.56, maxY: 1.04, pad: 0.05 },
  },
  sniper: {
    gun: 'sniper',
    gunScale: 0.9,
    team: '#d4503c',
    yaw: 218,
    pitch: 7,
    pose: {
      body: [0.04, 0.14, 0],
      head: [-0.04, -0.24, 0.05],
      // Sniper rifle angled diagonally up-across so the figure stays big AND the barrel reads
      arm_r: [1.08, 0.06, -0.22],
      arm_l: [1.08, -0.62, 0.2],
      leg_l: [0.22, 0, -0.05],
      leg_r: [-0.16, 0, 0.06],
      gun: [-0.68, -0.92, 0.35],
      gunPos: [0.04, -0.02, -0.06],
    },
    frame: { minY: 0.58, maxY: 1.04, pad: 0.05 },
  },
  heavy: {
    gun: 'lmg',
    gunScale: 1.05, // real LMG model from origin/main
    team: '#1f97a2',
    yaw: 208,
    pitch: 7,
    pose: {
      body: [-0.04, 0.06, -0.02],
      head: [0.02, -0.16, 0.09],
      // Big LMG slung diagonally across the fridge front
      arm_r: [0.95, 0.22, -0.32],
      arm_l: [0.92, -0.58, 0.12],
      leg_l: [0.12, 0, -0.12],
      leg_r: [-0.1, 0, 0.12],
      gun: [-0.72, -1.08, 0.22],
      gunPos: [0.06, -0.02, -0.06],
    },
    frame: { minY: 0.55, maxY: 1.04, pad: 0.05 },
  },
  engineer: {
    gun: 'shotgun',
    gunScale: 1.08,
    team: '#d4503c',
    yaw: 212,
    pitch: 8,
    pose: {
      body: [-0.06, 0.08, 0.02],
      head: [-0.06, -0.22, -0.06],
      // Shotgun resting cockily upright over the right shoulder
      arm_r: [1.18, -0.18, -0.28],
      arm_l: [0.42, 0.25, 0.36],
      leg_l: [0.14, 0, -0.08],
      leg_r: [-0.14, 0, 0.08],
      gun: [-0.28, -0.35, -0.14],
      gunPos: [0.02, 0.0, -0.04],
    },
    frame: { minY: 0.55, maxY: 1.05, pad: 0.04 },
  },
  medic: {
    gun: 'burst',
    gunScale: 1.0, // real burst rifle model from origin/main
    team: '#1f97a2',
    yaw: 146,
    pitch: 10,
    pose: {
      body: [0.05, -0.1, -0.02],
      head: [-0.08, 0.22, 0.07],
      // Burst rifle held clearly across chest, off-arm relaxed near belt
      arm_r: [1.05, -0.1, -0.22],
      arm_l: [0.7, 0.38, 0.22],
      leg_l: [0.28, 0, -0.05],
      leg_r: [-0.22, 0, 0.05],
      gun: [-1.08, 1.05, -0.18],
      gunPos: [-0.02, -0.02, -0.04],
    },
    frame: { minY: 0.54, maxY: 1.04, pad: 0.05 },
  },
}

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}canvas{display:block}</style></head>
<body>
<script type="module">
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loader = new GLTFLoader()
const load = (n) => fetch('/models/' + n + '.glb').then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then((b) => loader.parseAsync(b, '')).then((g) => g.scene)

window.renderPortrait = async (cls, spec, rw, rh, ow, oh, maxBytes) => {
  const canvas = document.createElement('canvas')
  canvas.width = rw; canvas.height = rh
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(rw, rh, false)
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08

  const scene = new THREE.Scene()
  const obj = await load('soldier_' + cls)
  const gun = await load(spec.gun)
  gun.scale.setScalar(spec.gunScale)

  const setRot = (name, r) => {
    const n = obj.getObjectByName(name)
    if (n && r) n.rotation.set(r[0], r[1], r[2], 'YXZ')
  }
  setRot('body', spec.pose.body)
  setRot('head', spec.pose.head)
  setRot('arm_r', spec.pose.arm_r)
  setRot('arm_l', spec.pose.arm_l)
  setRot('leg_l', spec.pose.leg_l)
  setRot('leg_r', spec.pose.leg_r)

  const hand = obj.getObjectByName('hand')
  if (hand) {
    gun.rotation.set(spec.pose.gun[0], spec.pose.gun[1], spec.pose.gun[2], 'YXZ')
    gun.position.set(spec.pose.gunPos[0], spec.pose.gunPos[1], spec.pose.gunPos[2])
    hand.add(gun)
  }

  obj.traverse((o) => {
    if (!o.isMesh) return
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) {
      if (m && m.name === 'team') m.color.set(spec.team)
      if (m && 'roughness' in m) m.roughness = Math.max(0.45, m.roughness ?? 0.85)
    }
  })

  scene.add(obj)
  obj.updateMatrixWorld(true)

  const fullBox = new THREE.Box3().setFromObject(obj)
  const fullSize = fullBox.getSize(new THREE.Vector3())
  const fullCenter = fullBox.getCenter(new THREE.Vector3())

  // Crop focus vertically to upper body/waist/head/hat so the figure reads big on cards.
  const yLo = fullBox.min.y + fullSize.y * (1 - spec.frame.maxY)
  const yHi = fullBox.max.y
  const focusY = THREE.MathUtils.lerp(fullBox.min.y, fullBox.max.y, 0.62)
  const center = new THREE.Vector3(fullCenter.x, focusY, fullCenter.z)
  const spanY = (yHi - fullBox.min.y) * spec.frame.minY
  const span = Math.max(spanY * 1.15, fullSize.x * 0.85, fullSize.z * 0.85)

  // Warm key light, cool rim/fill light, soft hemisphere ambient.
  scene.add(new THREE.HemisphereLight('#d6eceb', '#9e7d5a', 1.75))
  const key = new THREE.DirectionalLight('#ffdfb0', 3.4)
  const ka = (spec.yaw + 42) * Math.PI / 180
  key.position.set(center.x + Math.sin(ka) * 4, center.y + 3.2, center.z + Math.cos(ka) * 4)
  key.target.position.copy(center)
  scene.add(key, key.target)
  const rim = new THREE.DirectionalLight('#c4e8ea', 1.25)
  const ra = (spec.yaw - 135) * Math.PI / 180
  rim.position.set(center.x + Math.sin(ra) * 4, center.y + 1.8, center.z + Math.cos(ra) * 4)
  rim.target.position.copy(center)
  scene.add(rim, rim.target)

  const cam = new THREE.PerspectiveCamera(26, rw / rh, 0.05, 40)
  const a = spec.yaw * Math.PI / 180
  const p = spec.pitch * Math.PI / 180
  const dist = (span / Math.sin(13 * Math.PI / 180)) * 0.72
  cam.position.set(
    center.x + Math.sin(a) * Math.cos(p) * dist,
    center.y + Math.sin(p) * dist,
    center.z + Math.cos(a) * Math.cos(p) * dist,
  )
  cam.lookAt(center)

  renderer.render(scene, cam)

  // Auto-crop transparent margins, keeping figure anchored at the bottom edge so cards crop neatly at the waist.
  const src = document.createElement('canvas')
  src.width = rw; src.height = rh
  const sg = src.getContext('2d')
  sg.drawImage(canvas, 0, 0)
  const img = sg.getImageData(0, 0, rw, rh).data
  let minX = rw, maxX = -1, minY = rh, maxY = -1
  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      if (img[(y * rw + x) * 4 + 3] > 10) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const padX = Math.round((maxX - minX + 1) * 0.06)
  const padTop = Math.round((maxY - minY + 1) * 0.05)
  const sx = Math.max(0, minX - padX)
  const sy = Math.max(0, minY - padTop)
  const sw = Math.min(rw - sx, (maxX - minX + 1) + padX * 2)
  // Crop off the bottom ~22% (lower boots/shins) so the torso, headgear and gun read huge.
  const rawH = Math.min(rh - sy, (maxY - minY + 1) + padTop)
  const sh = Math.round(rawH * 0.82)

  const out = document.createElement('canvas')
  out.width = ow; out.height = oh
  const og = out.getContext('2d')
  og.clearRect(0, 0, ow, oh)
  const scale = Math.min(ow / sw, oh / sh)
  const dw = Math.round(sw * scale)
  const dh = Math.round(sh * scale)
  const dx = Math.round((ow - dw) / 2)
  const dy = oh - dh // flush to bottom so the head breaks out the top cleanly
  og.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh)

  // Step down WebP quality until cleanly under maxBytes.
  let dataUrl = ''
  let bytes = Infinity
  let usedQ = 0.86
  for (const q of [0.88, 0.82, 0.76, 0.7, 0.64, 0.56, 0.48]) {
    dataUrl = out.toDataURL('image/webp', q)
    const b64 = dataUrl.split(',')[1]
    bytes = Math.floor(b64.length * 3 / 4)
    usedQ = q
    if (bytes <= maxBytes) break
  }

  renderer.dispose()
  return { dataUrl, bytes, q: usedQ, crop: { sx, sy, sw, sh, dw, dh } }
}
</script>
</body>
</html>`

mkdirSync(OUT_DIR, { recursive: true })
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' })
await server.listen()
const url = `http://127.0.0.1:${server.httpServer.address().port}/__portraits.html`
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})

try {
  const page = await browser.newPage({ viewport: { width: RENDER_W, height: RENDER_H } })
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()) })
  page.on('pageerror', (e) => console.error('page:', e.message))
  const transformed = (await server.transformIndexHtml('/__portraits.html', HTML))
    .replace(/<script type="module" src="\/@vite\/client"><\/script>\s*/g, '')
  await page.route('**/__portraits.html', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: transformed }))
  await page.goto(url)
  await page.waitForFunction(() => typeof window.renderPortrait === 'function', null, { timeout: 20000 })

  for (const [cls, spec] of Object.entries(SPECS)) {
    const res = await page.evaluate(
      ([c, s, rw, rh, ow, oh, max]) => window.renderPortrait(c, s, rw, rh, ow, oh, max),
      [cls, spec, RENDER_W, RENDER_H, OUT_W, OUT_H, MAX_BYTES],
    )
    const b64 = res.dataUrl.split(',')[1]
    const outPath = resolve(OUT_DIR, `${cls}.webp`)
    writeFileSync(outPath, Buffer.from(b64, 'base64'))
    const size = statSync(outPath).size
    console.log(`${cls}.webp  ${(size / 1024).toFixed(1)} KB  (q=${res.q})`)
    if (size > MAX_BYTES) throw new Error(`${cls}.webp exceeds ${MAX_BYTES} bytes (${size})`)
  }
} finally {
  await browser.close()
  await server.close()
}
