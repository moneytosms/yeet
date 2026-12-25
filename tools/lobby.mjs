// node tools/lobby.mjs [quality] [map:x,z,y,yaw ...] : the start screen's scene on every map (or at those places) into shots/lobby-*.png,
// wide and at phone size, with a class change on the way. Prints the most triangles and draw calls.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const [quality = 'high', ...places] = process.argv.slice(2)
mkdirSync('shots', { recursive: true })
const PAGE = '<!doctype html><html><body style="margin:0;background:#17261f"><script type="module" src="/tools/art/lobby.ts"></script></body></html>'
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error', plugins: [{ name: 'lobby', configureServer(s) { s.middlewares.use((req, res, next) => { if (!req.url?.startsWith('/__lobby')) return next(); res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(PAGE) }) } }] })
await server.listen()
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
let errors = 0
const maps = places.length ? [...new Set(places.map((p) => p.split(':')[0]))] : ['island', 'volcano', 'canyon', 'city'], CLS = ['trooper', 'scout', 'heavy', 'medic']
try {
  await Promise.all(maps.map(async (map, i) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    page.on('pageerror', (e) => { errors++; console.log('page:', e.message) })
    page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log('console:', m.text()) } })
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__lobby?map=${map}&quality=${quality}&cls=${CLS[i % 4]}`)
    await page.waitForFunction(() => window.lobby, null, { timeout: 40000 })
    const mine = places.filter((p) => p.startsWith(map))
    if (mine.length) for (const [n, p] of mine.entries()) {
      const [x, z, y, yaw] = p.split(':')[1].split(',').map(Number)
      await page.evaluate((s) => window.lobby.move(s), { x, z, y, yaw })
      await page.waitForTimeout(900)
      await page.screenshot({ path: `shots/lobby-try-${map}-${n}.png` })
    } else {
      await page.waitForTimeout(3600)
      await page.screenshot({ path: `shots/lobby-${map}.png` })
      await page.evaluate((c) => window.lobby.stage.setClass(c), CLS[(i + 1) % 4])
      await page.waitForTimeout(260)
      await page.screenshot({ path: `shots/lobby-${map}-swap.png` })
      await page.setViewportSize({ width: 844, height: 390 })
      await page.evaluate(() => window.lobby.resize())
      await page.waitForTimeout(1500)
      await page.screenshot({ path: `shots/lobby-${map}-phone.png` })
    }
    console.log(map, JSON.stringify(await page.evaluate(() => window.lobby.stats())))
    await page.close()
  }))
} finally { await browser.close(); await server.close() }
process.exit(errors ? 1 : 0)
