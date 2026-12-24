// node tools/map-image.mjs [mapId ...] : renders each map straight from above with the real Three.js renderer
// into public/maps/<id>-top.webp (1024x1024, <= 200 KB) plus public/maps/top-bounds.json with the world half-span.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync, statSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { MAP_IDS } from '../src/shared/maps.ts'

const OUT_DIR = resolve('public/maps')
const BOUNDS_PATH = resolve(OUT_DIR, 'top-bounds.json')
const SIZE = 1024
const MAX_BYTES = 200 * 1024

const requested = process.argv.slice(2).filter((id) => MAP_IDS.includes(id))
const targets = requested.length ? requested : MAP_IDS

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><style>html,body{margin:0;background:#17261f}canvas{display:block}</style></head>
<body>
<script type="module">
import * as THREE from 'three'
import { getMap } from '/src/shared/maps.ts'
import { Library, modelsFor } from '/src/client/render/models.ts'
import { World } from '/src/client/render/world.ts'
import { Pool, CASTER_LAYER } from '/src/client/render/pool.ts'
import { Items } from '/src/client/render/items.ts'
import { Routes } from '/src/client/render/routes.ts'
import { kinds } from '/src/client/render/actors.ts'
import { Effects } from '/src/client/render/effects.ts'
import { Near } from '/src/client/render/near.ts'
import { createPace } from '/src/client/render/pace.ts'

window.renderTopMap = async (mapId, size, maxBytes) => {
  const map = getMap(mapId)
  // Match terrain framing tightly around playable land so minimap pixels go to terrain, not empty sea.
  const half = Math.ceil((map.radius + 16) / 8) * 8

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  gl.setPixelRatio(1)
  gl.setSize(size, size, false)
  gl.toneMapping = THREE.NeutralToneMapping
  gl.toneMappingExposure = map.look.night ? 1.08 : mapId === 'canyon' ? 0.86 : 1.02
  gl.shadowMap.enabled = true
  gl.shadowMap.type = THREE.PCFShadowMap
  gl.setClearColor(map.look.waterDeep, 1)

  const scene = new THREE.Scene()
  const fx = new Effects(scene)
  const library = new Library()
  const { models, full } = await library.load(modelsFor(map), () => {})
  const whole = await full().catch(() => models)

  const pace = createPace()
  const world = await World.create(scene, map, pace, () => {})

  const pool = new Pool(scene, map.props.length + map.pads.length + map.vents.length + map.ziplines.length * 2 + 80)
  const items = new Items(scene, map)
  const routes = new Routes(scene, map)
  const near = new Near(map, half * 2)

  pool.load(kinds(whole), () => false)
  pool.shown.value = 1
  routes.load(whole)
  world.sun.shadow.camera.layers.enable(CASTER_LAYER)

  // Disable fog, hide sky dome, clouds and drifting air so nothing obscures the top-down picture.
  scene.fog = null
  scene.traverse((o) => {
    if (o.isMesh) {
      const m = o.material
      if (m && m.side === THREE.BackSide) o.visible = false
      if (o.isInstancedMesh && m && m.isMeshBasicMaterial && !m.fog) o.visible = false
      if (o.renderOrder === 4) o.visible = false
      // Kill sun specular hotspot on water so the ocean corner stays flat and clean.
      if (m && m.uniforms && m.uniforms.glint) m.uniforms.glint.value.setRGB(0, 0, 0)
    }
    if (o.isHemisphereLight && map.look.night) {
      o.intensity *= 1.35
    }
    if (o.isDirectionalLight && map.look.night) {
      o.intensity *= 1.1
    }
  })

  // Crisp shadows across the entire map from above.
  world.setShadows(2048, half * 1.15)
  world.sun.shadow.camera.far = 600
  world.sun.shadow.camera.updateProjectionMatrix()
  world.tiers = { near: 0, mid: Infinity, fine: false }
  world.tufts = 0
  world.haze(true)
  scene.fog = null
  world.refresh()

  // Straight down, North (-Z) is UP on the image, East (+X) is RIGHT.
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 900)
  cam.up.set(0, 0, -1)
  cam.position.set(0, 380, 0)
  cam.lookAt(0, 0, 0)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()

  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
  )
  const focus = new THREE.Vector3(0, 0, 0)
  const view = {
    tick: 0, mapId: map.id, mode: 'ffa', phase: 'playing', timeLeft: 0,
    teamScores: [0, 0, 0], winner: null, players: [], vehicles: [], projectiles: [],
    pickups: [], gadgets: [], foes: [], build: false, pieces: [], chaos: null, objective: {},
  }
  const detail = { fov: 40, lodScale: 1, shadows: half * 1.15, smallest: 0, budget: 2_000_000, used: 0, overview: true }
  const frame = { view, selfId: -1, cam: { mode: 'top', yaw: 0, pitch: 0, aiming: false }, time: 1.5, dt: 0, camera: cam, frustum, focus, detail, pool, fx, near, calm: true, hidden: false }

  // Warm terrain tiles across the whole map by running two updates.
  world.update(cam, frustum, focus, 1, 0.016, 0)
  scene.fog = null
  // Also make sure all terrain tiles are generated and ready.
  await new Promise((r) => setTimeout(r, 80))
  world.update(cam, frustum, focus, 1, 0.016, 0)
  scene.fog = null

  pool.begin()
  routes.update(frame)
  items.update(frame)
  pool.end()
  fx.update(0, cam)

  gl.render(scene, cam)

  // Encode WebP under maxBytes, stepping quality down gently if needed.
  let dataUrl = ''
  let bytes = Infinity
  let usedQ = 0.86
  for (const q of [0.88, 0.82, 0.76, 0.7, 0.64, 0.58, 0.52, 0.46, 0.4]) {
    dataUrl = canvas.toDataURL('image/webp', q)
    const b64 = dataUrl.split(',')[1]
    bytes = Math.floor((b64.length * 3) / 4)
    usedQ = q
    if (bytes <= maxBytes) break
  }

  world.dispose()
  items.dispose()
  routes.dispose()
  pool.dispose()
  gl.dispose()

  return { dataUrl, bytes, q: usedQ, half, radius: map.radius, waterY: map.waterY, props: map.props.length }
}
</script>
</body>
</html>`

mkdirSync(OUT_DIR, { recursive: true })
const bounds = existsSync(BOUNDS_PATH) ? JSON.parse(readFileSync(BOUNDS_PATH, 'utf8')) : {}

const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' })
await server.listen()
const url = `http://127.0.0.1:${server.httpServer.address().port}/__map_image.html`
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})

try {
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } })
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()) })
  page.on('pageerror', (e) => console.error('page:', e.message))
  const transformed = (await server.transformIndexHtml('/__map_image.html', HTML))
    .replace(/<script type="module" src="\/@vite\/client"><\/script>\s*/g, '')
  await page.route('**/__map_image.html', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: transformed }))
  await page.goto(url)
  await page.waitForFunction(() => typeof window.renderTopMap === 'function', null, { timeout: 25000 })

  for (const id of targets) {
    const res = await page.evaluate(([m, s, max]) => window.renderTopMap(m, s, max), [id, SIZE, MAX_BYTES])
    const b64 = res.dataUrl.split(',')[1]
    const outPath = resolve(OUT_DIR, `${id}-top.webp`)
    writeFileSync(outPath, Buffer.from(b64, 'base64'))
    const sizeBytes = statSync(outPath).size
    bounds[id] = { half: res.half, radius: res.radius, waterY: res.waterY }
    console.log(`${id}-top.webp  ${(sizeBytes / 1024).toFixed(1)} KB  q=${res.q}  half=${res.half}m (covers ${res.half * 2}x${res.half * 2}m)  props=${res.props}`)
    if (sizeBytes > MAX_BYTES) throw new Error(`${id}-top.webp exceeds ${MAX_BYTES} bytes (${sizeBytes})`)
  }
  writeFileSync(BOUNDS_PATH, JSON.stringify(bounds, null, 2) + '\n')
  console.log(`wrote ${BOUNDS_PATH}`)
} finally {
  await browser.close()
  await server.close()
}
