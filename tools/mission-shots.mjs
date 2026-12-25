// node tools/mission-shots.mjs name="map=city&stage=5&auto=1" ... : several pictures of missions at once into shots/. The switches are in src/client/mission-demo.ts.
import { createServer } from 'vite'
import { chromium } from 'playwright'
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await server.listen()
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
await Promise.all(process.argv.slice(2).map(async (a) => {
  const i = a.indexOf('='), name = a.slice(0, i), q = a.slice(i + 1), touch = q.includes('touch=1')
  const p = await b.newPage(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } })
  p.on('console', (m) => { if (m.type() === 'error') console.log(name, 'console:', m.text().slice(0, 300)) }); p.on('pageerror', (e) => console.log(name, 'page:', e.message))
  await p.goto(`http://127.0.0.1:${server.httpServer.address().port}/?demo=1&scene=mission&${q}`)
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 25000 }).catch(() => console.log(name, 'not ready'))
  const n = +(new URLSearchParams(q).get('n') ?? 1), gap = +(new URLSearchParams(q).get('gap') ?? 1200)
  for (let k = 0; k < n; k++) { await p.waitForTimeout(gap); await p.screenshot({ path: `shots/${name}${n > 1 ? '-' + k : ''}.png` }) }
  console.log(name, JSON.stringify(await p.evaluate(() => window.__stats)))
  await p.close()
}))
await b.close(); await server.close(); process.exit(0)
