// npm run art [-- <name>...] : renders the menu art into public/art with the game's own renderer and models.
// Names are file names without .webp, or a start of one: `mode-`, `map-city`, `class-`. `try-` gives views to choose from, into shots/art only.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'

const wanted = process.argv.slice(2)
mkdirSync('public/art', { recursive: true })
mkdirSync('shots/art', { recursive: true })
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><style>html,body{margin:0;background:transparent;overflow:hidden}canvas{display:block}</style></head><body><script type="module" src="/tools/art/page.ts"></script></body></html>'
const server = await createServer({
  server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error',
  plugins: [{ name: 'art', configureServer(s) { s.middlewares.use((req, res, next) => { if (!req.url?.startsWith('/__art')) return next(); res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(PAGE) }) } }],
})
await server.listen()
const url = `http://127.0.0.1:${server.httpServer.address().port}/__art`
const browser = await chromium.launch({ channel: 'chromium', args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'] })
let failed = 0
const total = {}

async function open(w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  page.on('pageerror', (e) => { failed++; console.error('page:', e.message) })
  page.on('console', (m) => { if (m.type() === 'error') { failed++; console.error('console:', m.text()) } })
  await page.goto(url)
  await page.waitForFunction(() => window.art, null, { timeout: 30000 })
  return page
}
/** Shrinks the picture and lowers the quality until it fits. */
function save(name, png, { w, h, max, q = 84 }) {
  const out = `public/art/${name}.webp`
  for (; ; q -= 6) {
    execFileSync('cwebp', ['-quiet', '-q', String(q), '-alpha_q', '90', '-m', '6', '-sharp_yuv', '-resize', String(w), String(h), png, '-o', out])
    if (statSync(out).size <= max * 1024 || q < 40) break
  }
  const kb = statSync(out).size / 1024
  total[name] = kb
  console.log(`${name.padEnd(22)} ${kb.toFixed(0).padStart(4)} KB  q${q}`)
}

try {
  const list = await open(320, 180), jobs = (await list.evaluate(() => window.art.jobs)).filter((j) => !wanted.length ? j.w : wanted.some((n) => j.name.startsWith(n)))
  await list.close()
  // One page per map, two at a time; what needs no map shares one more.
  const groups = Object.values(Object.groupBy(jobs, (j) => j.map ?? ''))
  await Promise.all([0, 1].map(async () => {
    for (let group; (group = groups.shift());) {
      const page = await open(1920, 1080)
      for (const j of group) {
        await page.setViewportSize({ width: j.rw, height: j.rh })
        await page.evaluate((n) => window.art.take(n), j.name)
        const png = `shots/art/${j.name}.png`
        await page.screenshot({ path: png, omitBackground: true })
        if (j.w) save(j.name, png, j)
      }
      await page.close()
    }
  }))
  console.log('total', Object.values(total).reduce((a, b) => a + b, 0).toFixed(0), 'KB')
} finally { await browser.close(); await server.close() }
process.exit(failed ? 1 : 0)
