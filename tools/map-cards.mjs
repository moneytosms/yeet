// node tools/map-cards.mjs [map...] : captures hero 960x540 webp cards into public/maps/<id>.webp (<= 120 KB each).
// Rerun whenever maps change to refresh start-screen and room-screen map cards.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

const MAX_BYTES = 120 * 1024
const WIDTH = 960
const HEIGHT = 540

// Best showcase camera framing per map.
// mode 'orbit' uses the high circling overview; mode 'perch' stands at a curated hero angle with full detail.
const SHOTS = {
  island:  { mode: 'perch', x: 78,  y: 28, z: 74,  yaw: 0.78,  pitch: -0.26, fov: 56 },
  volcano: { mode: 'perch', x: -115, y: 58, z: 108, yaw: -0.82, pitch: -0.28, fov: 54 },
  canyon:  { mode: 'perch', x: -12, y: 40, z: 102, yaw: -0.1,  pitch: -0.28, fov: 58 },
  city:    { mode: 'perch', x: 86,  y: 44, z: 96,  yaw: 0.72,  pitch: -0.26, fov: 56 },
}

const wanted = process.argv.slice(2).filter((id) => Object.hasOwn(SHOTS, id))
const ids = wanted.length ? wanted : Object.keys(SHOTS)

mkdirSync('public/maps', { recursive: true })
mkdirSync('shots', { recursive: true })

// Serve a tiny scratch route that mounts createRenderer directly with zero players or HUD
// and places the camera at each map's hero viewpoint with full LOD detail.
const captureHtml = `<!doctype html>
<html><head><meta charset="utf-8"><link rel="icon" href="data:,"><style>
html,body{margin:0;height:100%;overflow:hidden;background:#17261f}
canvas{display:block;width:100vw;height:100vh}
</style></head>
<body><canvas id="c"></canvas>
<script type="module">
import { getMap } from '/src/shared/maps.ts'
import { createRenderer } from '/src/client/render/index.ts'
import { CameraRig } from '/src/client/render/camera.ts'

// Patch CameraRig.prototype.update so we can place the camera anywhere with full detail and no players.
let targetCam = null
const origUpdate = CameraRig.prototype.update
CameraRig.prototype.update = function(...args) {
  if (!targetCam) return origUpdate.apply(this, args)
  const c = this.camera
  c.fov = targetCam.fov
  c.position.set(targetCam.x, targetCam.y, targetCam.z)
  c.rotation.order = 'YXZ'
  c.rotation.set(targetCam.pitch, targetCam.yaw, 0)
  c.updateProjectionMatrix()
  c.updateMatrixWorld()
  this.focus.set(targetCam.x * 0.25, targetCam.y * 0.25, targetCam.z * 0.25)
  this.zoom = 1
  this.scoped = false
  this.tight = false
  this.shown = 0
}

const params = new URLSearchParams(location.search)
const mapId = params.get('map') || 'island'
const mode = params.get('mode') || 'perch'
const fov = Number(params.get('fov') || 55)
const yaw = Number(params.get('yaw') || 0.7)
const pitch = Number(params.get('pitch') || -0.26)
const x = Number(params.get('x') || 80)
const y = Number(params.get('y') || 34)
const z = Number(params.get('z') || 80)

const map = getMap(mapId)
const canvas = document.getElementById('c')
const renderer = await createRenderer(canvas, map)
renderer.setQuality('high')
renderer.reduceMotion = true
await renderer.ready

const emptyView = {
  tick: 60, mapId, mode: 'ffa', phase: 'playing', timeLeft: 360,
  teamScores: [0, 0, 0], winner: null,
  players: [{
    id: 1, name: 'Cam', bot: false, team: 0, cls: 'trooper',
    pos: { x, y: -80, z }, vel: { x: 0, y: 0, z: 0 }, yaw, pitch,
    grounded: true, sliding: false, hook: null, zip: null, hookWait: 0, abilityWait: 0,
    hp: 100, alive: false, weapon: 'rifle', ammo: { rifle: 30 }, reloading: false,
    vehicle: null, seat: 0, kills: 0, deaths: 0, score: 0, lastSeq: 0,
  }],
  vehicles: map.vehicleSpawns.map((s, i) => ({
    id: i + 1, pos: { ...s.pos }, yaw: s.yaw, vel: { x: 0, y: 0, z: 0 }, hp: 250, alive: true, seats: [null, null],
  })),
  projectiles: [],
  pickups: map.pickups.map((p, i) => ({ id: i + 1, kind: p.kind, pos: { ...p.pos }, available: true })),
  gadgets: [], foes: [], build: false, pieces: [], chaos: null, objective: {},
}

if (mode === 'perch') targetCam = { x, y, z, yaw, pitch, fov }
for (let i = 0; i < 8; i++) {
  if (mode === 'orbit') renderer.orbit(emptyView, yaw, i === 0 ? 0.5 : 0.016)
  else renderer.frame(emptyView, 1, { mode: 'first', yaw, pitch, aiming: false }, i === 0 ? 0.5 : 0.016)
}
// Wait two animation frames so shadows and instanced LODs settle cleanly.
await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
for (let i = 0; i < 4; i++) {
  if (mode === 'orbit') renderer.orbit(emptyView, yaw, 0.016)
  else renderer.frame(emptyView, 1, { mode: 'first', yaw, pitch, aiming: false }, 0.016)
}
window.__cardReady = true
</script></body></html>`

const server = await createServer({
  server: { port: 0, host: '127.0.0.1', hmr: false },
  logLevel: 'error',
  plugins: [{
    name: 'map-card-route',
    configureServer(srv) {
      srv.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/__map_card__')) return next()
        res.setHeader('content-type', 'text/html; charset=utf-8')
        res.end(captureHtml)
      })
    },
  }],
})
await server.listen()
const port = server.httpServer.address().port
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})

let failed = 0
try {
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 2,
  })
  page.on('pageerror', (e) => { console.error('page error:', e.message); failed++ })
  page.on('console', (m) => { if (m.type() === 'error') { console.error('console error:', m.text()); failed++ } })

  for (const id of ids) {
    const s = SHOTS[id]
    const qs = new URLSearchParams({
      map: id, mode: s.mode, x: String(s.x), y: String(s.y), z: String(s.z),
      yaw: String(s.yaw), pitch: String(s.pitch), fov: String(s.fov),
    })
    await page.goto(`http://127.0.0.1:${port}/__map_card__?${qs}`)
    await page.waitForFunction(() => window.__cardReady === true, null, { timeout: 30000 })
    const pngPath = join('shots', `card-${id}.png`)
    const webpPath = join('public/maps', `${id}.webp`)
    await page.screenshot({ path: pngPath })

    // Encode crisp 960x540 webp, stepping quality down if needed to stay under 120 KB.
    let q = 84
    let bytes = 0
    while (q >= 40) {
      execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-resize', String(WIDTH), String(HEIGHT), pngPath, '-o', webpPath])
      bytes = statSync(webpPath).size
      if (bytes <= MAX_BYTES) break
      q -= 6
    }
    if (bytes > MAX_BYTES) {
      console.error(`FAIL ${id}: ${bytes} bytes > ${MAX_BYTES}`)
      failed++
    } else {
      console.log(`ok   ${webpPath}  ${(bytes / 1024).toFixed(1)} KB  q=${q}`)
    }
    rmSync(pngPath, { force: true })
  }
} finally {
  await browser.close()
  await server.close()
}
process.exit(failed ? 1 : 0)
