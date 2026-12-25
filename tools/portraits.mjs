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

// Team tint and camera angle per class. The figure and its grip are the same as in the lobby.
const SPECS = {
  trooper: { team: '#d4503c', yaw: 222, time: 0.4 },
  scout: { team: '#1f97a2', yaw: 214, time: 0.3 },
  sniper: { team: '#d4503c', yaw: 218, time: 0.2 },
  heavy: { team: '#1f97a2', yaw: 208, time: 0.5 },
  engineer: { team: '#d4503c', yaw: 212, time: 0.4 },
  medic: { team: '#1f97a2', yaw: 216, time: 0.6 },
}

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}canvas{display:block}</style></head>
<body>
<script type="module">
import * as THREE from 'three'
import { Library } from '/src/client/render/models.ts'
import { paintMaterial } from '/src/client/render/pool.ts'
import { buildSoldier, applyClassIdle } from '/src/client/lobby/hero.ts'
import { CLASSES } from '/src/shared/constants.ts'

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
  const gun = CLASSES[cls].guns[0], names = ['soldier_' + cls, gun]
  const models = await (await new Library().load(names, () => {})).full()
  const built = buildSoldier(models[names[0]][0], models[gun][0], paintMaterial({ value: new THREE.Color(spec.team) })), obj = built.root
  applyClassIdle(built, cls, spec.time)

  scene.add(obj)
  obj.updateMatrixWorld(true)

  const fullBox = new THREE.Box3().setFromObject(obj)
  const fullSize = fullBox.getSize(new THREE.Vector3())
  const fullCenter = fullBox.getCenter(new THREE.Vector3())

  // Crop focus vertically to upper body/waist/head/hat so the figure reads big on cards.
  const yHi = fullBox.max.y
  const focusY = THREE.MathUtils.lerp(fullBox.min.y, fullBox.max.y, 0.62)
  const center = new THREE.Vector3(fullCenter.x, focusY, fullCenter.z)
  const spanY = (yHi - fullBox.min.y) * 0.56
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
  const p = 8 * Math.PI / 180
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
  args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'],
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
