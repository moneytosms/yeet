// npm run shot -- <name> "<query>" [width] [height] : screenshots the game into shots/<name>.png and prints page errors.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const [name = 'game', query = '', w = '1280', h = '720'] = process.argv.slice(2)
mkdirSync('shots', { recursive: true })
const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
let errors = 0
try {
  const touch = query.includes('touch=1')
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, hasTouch: touch, isMobile: touch })
  page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log('console:', m.text()) } })
  page.on('pageerror', (e) => { errors++; console.log('page:', e.message) })
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?${query}`)
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 }).catch(() => { errors++; console.log('page never set window.__ready') })
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `shots/${name}.png` })
  console.log(`shots/${name}.png`, JSON.stringify(await page.evaluate(() => window.__stats ?? null)))
} finally { await browser.close(); await server.close() }
process.exit(errors ? 1 : 0)
