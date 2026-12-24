// npm run tour -- <map> [class] [seconds] [url] : plays solo on a map with a grapple-happy scripted player. Shots in shots/tour-<map>-*.png.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const [map = 'island', cls = 'Scout', seconds = '24', url] = process.argv.slice(2)
const NAMES = { island: 'Harbour Isle', volcano: 'Mount Grumble', canyon: 'Twin Gulch', city: 'Neon Heights' }
mkdirSync('shots', { recursive: true })
let server
if (!url) { server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await server.listen() }
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
let errors = 0
const seen = new Set()
const bad = (m) => { errors++; if (!seen.has(m)) { seen.add(m); console.log(m.slice(0, 300)) } }
page.on('console', (m) => { if (m.type() === 'error') bad(m.text()) })
page.on('pageerror', (e) => bad(e.stack ?? e.message))
try {
  await page.goto(url ?? `http://127.0.0.1:${server.httpServer.address().port}`)
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 })
  await page.locator('input').first().fill('Tester')
  const name = page.getByText(NAMES[map], { exact: true })
  for (let k = 0; k < 6 && !(await name.isVisible()); k++) await page.getByRole('button', { name: 'Next map' }).click()
  const start = Date.now()
  await page.getByRole('button', { name: /solo/i }).click()
  await page.getByRole('button', { name: new RegExp(cls, 'i') }).first().click({ timeout: 20000 })
  await page.waitForFunction(() => /\d:\d\d/.test(document.querySelector('#ui').innerText), null, { timeout: 20000 })
  console.log(`playing after ${((Date.now() - start) / 1000).toFixed(1)} s`)
  await page.mouse.click(640, 360)
  await page.keyboard.down('KeyW')
  const fps = [], tri = [], calls = []
  for (let t = 0, n = 0; t < +seconds; t += 3, n++) {
    await page.mouse.move(640 + (n % 2 ? 160 : -120), 340 - (n % 3) * 40, { steps: 8 })
    await page.keyboard.down('KeyE'); await page.waitForTimeout(900); await page.keyboard.up('KeyE')
    await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up()
    if (n % 3 === 1) await page.keyboard.press('KeyQ')
    await page.waitForTimeout(700)
    const s = await page.evaluate(() => window.__stats)
    fps.push(s.fps); tri.push(s.triangles); calls.push(s.calls)
    await page.screenshot({ path: `shots/tour-${map}-${n}.png` })
  }
  console.log(map, `fps ${Math.min(...fps)}-${Math.max(...fps)}  triangles up to ${Math.max(...tri)}  calls up to ${Math.max(...calls)}`)
} catch (e) { bad(e.message); await page.screenshot({ path: `shots/tour-${map}-fail.png` }) }
finally { await browser.close(); await server?.close() }
console.log(errors ? `${errors} problems` : 'clean')
process.exit(errors ? 1 : 0)
