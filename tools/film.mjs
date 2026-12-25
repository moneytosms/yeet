// npm run film -- <map> [seconds] [key=value ...] : a bot plays your side of a real solo match while it is filmed.
// Keys: cam=third|first  cls=trooper|scout|sniper|heavy|engineer|medic  mode=ffa|tdm|...  touch=1  size=1280x720  quality=low|medium|high  name=<file>
// Writes shots/film/<name>.mp4, a contact sheet <name>.jpg (one picture every half second) and frames in <name>/, and prints
// how smooth it was. Times in the report are seconds into the film, so a jolt at 7.4 can be looked up in the frames.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
const [map = 'island', seconds = '20', ...rest] = process.argv.slice(2)
const o = { cam: 'third', cls: 'trooper', mode: 'ffa', size: '1280x720', quality: 'auto', ...Object.fromEntries(rest.map((r) => r.split('='))) }
const name = o.name ?? `${map}-${o.cam}-${o.cls}`, dir = `shots/film/${name}`, [w, h] = o.size.split('x').map(Number)
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' })
await server.listen()
const mac = process.platform === 'darwin'
const browser = await chromium.launch({ channel: 'chromium', args: [...(mac ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'] })
let errors = 0
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: !!o.touch, isMobile: !!o.touch })
  page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log('console:', m.text().slice(0, 300)) } })
  page.on('pageerror', (e) => { errors++; console.log('page:', (e.stack ?? e.message).slice(0, 300)) })
  await page.addInitScript((o) => {
    localStorage.setItem('map', o.map); localStorage.setItem('mode', o.mode); localStorage.setItem('cls', o.cls); localStorage.setItem('name', 'Tester')
    for (const k of ['hint:grapple', 'hint:ability', 'eyes']) localStorage.setItem(k, '1')
    localStorage.setItem('prefs', JSON.stringify({ ...JSON.parse(localStorage.getItem('prefs') ?? '{}'), camera: o.cam, quality: o.quality, volume: 0 }))
  }, { ...o, map })
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?auto=1${o.touch ? '&touch=1' : ''}`)
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 })
  await page.getByRole('button', { name: /^play$/i }).click()
  await page.waitForFunction(() => window.__film?.length > 5, null, { timeout: 30000 })
  // Without a captured mouse the game asks for a click over the picture.
  await page.addStyleTag({ content: '.capture,.click-to-play,[class*=lock-hint]{display:none!important}' })
  const cdp = await page.context().newCDPSession(page), frames = []
  cdp.on('Page.screencastFrame', (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
  await page.evaluate(() => { window.__film.length = 0 })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 82, everyNthFrame: 2 })
  await page.waitForTimeout(+seconds * 1000)
  await cdp.send('Page.stopScreencast')
  const film = await page.evaluate(() => window.__film)
  const stats = await page.evaluate(() => window.__stats)
  const t0 = frames[0].t
  let list = ''
  frames.forEach((f, i) => {
    const file = `${(f.t - t0).toFixed(2).padStart(6, '0')}.jpg`
    writeFileSync(`${dir}/${file}`, Buffer.from(f.data, 'base64'))
    list += `file '${file}'\nduration ${Math.max(0.01, (frames[i + 1]?.t ?? f.t + 0.033) - f.t).toFixed(3)}\n`
  })
  writeFileSync(`${dir}/list.txt`, list)
  const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a])
  ff('-f', 'concat', '-i', `${dir}/list.txt`, '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', `shots/film/${name}.mp4`)
  ff('-i', `shots/film/${name}.mp4`, '-vf', `fps=2,scale=480:-2,tile=5x${Math.ceil(+seconds * 2 / 5)}`, '-frames:v', '1', '-q:v', '3', `shots/film/${name}.jpg`)
  writeFileSync(`${dir}/film.json`, JSON.stringify(film))
  // Columns: time, camera xyz, camera direction xyz, body xyz, alive, driving, hooked.
  const gaps = [], jolts = [], pumps = [], knocks = [], spins = []
  const turned = (p, q) => Math.acos(Math.max(-1, Math.min(1, p[4] * q[4] + p[5] * q[5] + p[6] * q[6])))
  for (let i = 2; i < film.length; i++) {
    const [a, b, c] = [film[i - 2], film[i - 1], film[i]], d1 = (b[0] - a[0]) / 1000, d2 = (c[0] - b[0]) / 1000
    gaps.push(d2 * 1000)
    if (d1 < 0.004 || d2 < 0.004 || d1 > 0.05 || d2 > 0.05 || !a[10] || !c[10] || a[11] !== c[11]) continue
    if (Math.hypot(c[7] - b[7], c[8] - b[8], c[9] - b[9]) > 3) continue
    const back = (f) => Math.hypot(f[1] - f[7], f[2] - f[8] - 1.6, f[3] - f[9]), at = ((c[0] - film[0][0]) / 1000).toFixed(2)
    // Camera speed changing by this many metres a second within one picture is felt as a jolt.
    const kick = Math.hypot(...[1, 2, 3].map((k) => (c[k] - b[k]) / d2 - (b[k] - a[k]) / d1))
    // Whipping round swings a camera behind you by itself, so that is counted apart.
    if (kick > 6) (Math.max(turned(a, b), turned(b, c)) > 0.05 ? spins : jolts).push([at, +kick.toFixed(1)])
    // The same for the body, which the camera can only follow. Landing is meant to be felt, so only over the ground.
    const knock = Math.hypot(...[7, 9].map((k) => (c[k] - b[k]) / d2 - (b[k] - a[k]) / d1))
    if (knock > 6) knocks.push([at, +knock.toFixed(1)])
    const pump = Math.abs(back(c) - back(b)) / d2
    if (pump > 12) pumps.push([at, +pump.toFixed(1)])
  }
  gaps.sort((a, b) => a - b)
  const q = (p) => gaps[Math.floor(gaps.length * p)]?.toFixed(1)
  const show = (l) => l.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, v]) => `${t}s:${v}`).join(' ')
  console.log(`${name}: picture time ms median ${q(0.5)} p95 ${q(0.95)} p99 ${q(0.99)}; ${stats.triangles} triangles, ${stats.calls} calls, ${stats.quality}`)
  console.log(`  jolts (camera speed jumps > 6 m/s): ${jolts.length} in ${seconds}s, and ${spins.length} while spinning  worst ${show(jolts)}`)
  console.log(`  body knocks (same, over the ground): ${knocks.length}  worst ${show(knocks)}`)
  console.log(`  zoom pumping (camera to body > 12 m/s): ${pumps.length}  worst ${show(pumps)}`)
  console.log(`  shots/film/${name}.mp4  ${name}.jpg  ${name}/ (${frames.length} frames)`)
} finally { await browser.close(); await server.close() }
process.exit(errors ? 1 : 0)
