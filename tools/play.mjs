// npm run play -- [url] [room] : plays the real game in a browser, solo and then two people in one room.
// Screenshots go to shots/play-*.png. Without a url it starts the client alone and checks solo only. 'room' skips the solo runs.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const url = process.argv[2]
mkdirSync('shots', { recursive: true })
let server
if (!url) { server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await server.listen() }
const base = url ?? `http://127.0.0.1:${server.httpServer.address().port}`
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
let errors = 0
async function open(tag, path, phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log(tag, 'console:', m.text()) } })
  page.on('response', (r) => { if (r.status() >= 400) console.log(tag, r.status(), r.url()) })
  page.on('pageerror', (e) => { errors++; console.log(tag, 'page:', e.message) })
  await page.goto(base + path)
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 })
  await page.locator('input').first().fill(tag)
  return page
}
const shot = async (page, name) => { await page.screenshot({ path: `shots/play-${name}.png` }); console.log(name, JSON.stringify(await page.evaluate(() => window.__stats))) }
async function solo(tag, phone) {
  const page = await open(tag, '/', phone)
  await page.waitForTimeout(700); await shot(page, `${tag}-menu`)
  await page.getByRole('button', phone ? { name: 'Next class' } : { name: /scout/i }).first().click()
  await page.getByRole('button', { name: /^play$/i }).click()
  await page.waitForTimeout(1500)
  if (!phone) { await page.mouse.click(640, 360); await page.keyboard.down('KeyW'); await page.mouse.down() }
  await page.waitForTimeout(3000); await shot(page, `${tag}-3s`)
  if (!phone) await page.keyboard.press('KeyV')
  await page.waitForTimeout(6000); await shot(page, `${tag}-9s`)
  await page.close()
}
async function pair() {
  const a = await open('Asha', '/')
  await a.getByRole('button', { name: /^friends$/i }).click()
  await a.getByRole('button', { name: /create room/i }).click()
  await a.waitForURL(/room=/, { timeout: 15000 })
  await a.waitForTimeout(500); await shot(a, 'room')
  const b = await open('Bo', new URL(a.url()).search, true)
  await b.getByRole('button', { name: /join/i }).first().click()
  for (const [p, cls] of [[b, /medic/i], [a, /heavy/i]]) {
    await p.getByRole('button', { name: /^play$/i }).click()
    await p.getByRole('button', { name: cls }).first().click()
  }
  await b.waitForTimeout(3000); await shot(b, 'joined'); await shot(a, 'host')
  for (const p of [a, b]) await p.getByRole('button', { name: 'Scores' }).click()
  await a.waitForTimeout(400); await shot(b, 'scores')
  for (const [p, other] of [[a, 'Bo'], [b, 'Asha']]) if (!(await p.locator('#ui').innerHTML()).includes(other)) { errors++; console.log(`${other} not visible to the other player`) }
}
try {
  // Alone first: the frame rate of the solo runs is worth measuring undisturbed.
  if (!process.argv.includes('room')) await Promise.all([solo('laptop', false), solo('phone', true)])
  if (url) await pair()
} catch (e) { errors++; console.log(e.message) }
finally { await browser.close(); await server?.close() }
console.log(errors ? `${errors} problems` : 'clean')
process.exit(errors ? 1 : 0)
