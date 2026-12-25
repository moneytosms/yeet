// node tools/slow.mjs <map> [quality] [match|boss] [seconds] : frame times on a phone-sized page with the processor slowed four times, from the built game.
// A bot plays for you, so everything a real match does is in there. Run `npm run build` first; one at a time, or the numbers mean nothing.
import { chromium } from 'playwright'
import { preview } from 'vite'
const [map = 'island', quality = 'medium', kind = 'match', seconds = '20'] = process.argv.slice(2)
setTimeout(() => { console.log(map, kind, 'gave up after 75 s'); process.exit(1) }, 75000)
const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.5 })
page.on('pageerror', (e) => console.log('page:', e.message))
const cdp = await page.context().newCDPSession(page)
await cdp.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.RATE ?? 4) })
await page.addInitScript(() => {
  window.__long = []; window.__frames = []
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]) }).observe({ type: 'longtask', buffered: true })
  // Work per frame is what the page itself needs; gaps are what a player sees.
  let last = 0
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (f) => raf((t) => { const a = performance.now(); f(t); window.__frames.push([t, last ? t - last : 0, performance.now() - a, window.__stats?.triangles ?? 0, window.__stats?.calls ?? 0, window.__stats?.quality]); last = t })
})
const q = kind === 'boss' ? 'stage=5' : 'mode=tdm'
const base = `http://127.0.0.1:${server.httpServer.address().port}`
await page.goto(`${base}/?demo=1&scene=mission&map=${map}&${q}&auto=1&touch=1${quality === 'auto' ? '' : `&quality=${quality}`}`)
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000, polling: 250 })
const ready = await page.evaluate(() => performance.now())
await page.waitForTimeout(+seconds * 1000)
const r = await page.evaluate((from) => {
  const f = window.__frames.filter((x) => x[0] > from + 500), at = (k, p) => { const s = f.map((x) => x[k]).sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] * 10) / 10 }
  const levels = []; for (const x of f) if (levels.at(-1)?.[1] !== x[5]) levels.push([Math.round((x[0] - from) / 1000), x[5]])
  window.__first = window.__frames.filter((x) => x[0] > from - 3000 && x[0] < from + 3500 && x[1] > 40).map((x) => [Math.round(x[0] - from), Math.round(x[1]), Math.round(x[2])]).join(' ')
  return { first: window.__first, gap: [at(1, 0.5), at(1, 0.95), at(1, 1)], work: [at(2, 0.5), at(2, 0.95), at(2, 1)], triangles: at(3, 1), calls: at(4, 1), worst: f.slice().sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => [Math.round((x[0] - from) / 100) / 10, Math.round(x[1])]), levels, loading: window.__long.filter((l) => l[0] < from).map((l) => l[1]).sort((a, b) => b - a).slice(0, 4) }
}, ready)
console.log(map.padEnd(8), quality, kind, `ready ${(ready / 1000).toFixed(1)} s`, JSON.stringify(r))
await b.close(); process.exit(0)
