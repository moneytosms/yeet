// Plays missions as a person would: through the menu, laptop and phone. Screenshots go to shots/mp-*.png.
import { createServer } from 'vite'
import { chromium } from 'playwright'
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await server.listen()
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const go = async (tag, phone) => {
  const ctx = await b.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } }), p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') console.log(tag, m.text().slice(0, 300)) }); p.on('pageerror', (e) => console.log(tag, 'page:', e.message))
  await p.goto(`http://127.0.0.1:${server.httpServer.address().port}/`)
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 30000 })
  await p.waitForTimeout(500)
  await p.getByRole('button', { name: /missions/i }).first().click({ timeout: 4000 }).catch((e) => console.log(tag, 'no missions card', e.message.slice(0, 200)))
  await p.waitForTimeout(300); await p.screenshot({ path: `shots/mp-${tag}-0.png` })
  await p.getByRole('button', { name: /play now/i }).click()
  await p.getByRole('button', { name: /trooper/i }).first().click()
  await p.waitForTimeout(2500); await p.screenshot({ path: `shots/mp-${tag}-1.png` })
  if (!phone) { await p.mouse.click(640, 360); await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft') }
  await p.waitForTimeout(12000); await p.screenshot({ path: `shots/mp-${tag}-2.png` })
  if (!phone) { await p.keyboard.up('KeyW'); await p.mouse.down() }
  await p.waitForTimeout(8000); await p.screenshot({ path: `shots/mp-${tag}-3.png` })
  console.log(tag, JSON.stringify(await p.evaluate(() => window.__stats)))
}
await Promise.all([go('laptop', false), go('phone', true)])
await b.close(); await server.close(); process.exit(0)
