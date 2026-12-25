// node tools/lan.mjs [seconds] [app] : hosts in the desktop app, joins with four browsers and three bots over the LAN address,
// then closes the host. `app` is a packaged build; without it Electron runs this folder. Needs `npm run build` first.
// `app` 'android' hosts in the debug build on the phone or emulator that adb sees. An emulator is behind its own router, so
// adb forwards a port to it and a small relay offers that on this machine's LAN address.
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { connect, createServer } from 'node:net'
import { networkInterfaces } from 'node:os'
import { _electron, chromium } from 'playwright'
const [seconds = '20', app] = process.argv.slice(2)
mkdirSync('shots', { recursive: true })
const GPU = [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist']
let problems = 0, watching = true
const problem = (...m) => { problems++; console.log('PROBLEM', ...m) }
const watch = (page, tag) => {
  page.on('console', (m) => { if (watching && m.type() === 'error') problem(tag, 'console:', m.text()) })
  page.on('pageerror', (e) => problem(tag, 'page:', e.message))
}
const SHORT = 12000
const ready = (page) => page.waitForFunction(() => window.__ready === true, null, { timeout: 25000 })
/** Frame times over a while, ms. */
const frames = (page, ms) => page.evaluate((ms) => new Promise((done) => {
  const all = [], from = performance.now()
  let last = from
  const next = (t) => { all.push(t - last); last = t; t - from < ms ? requestAnimationFrame(next) : done(all) }
  requestAnimationFrame(next)
}), ms)
const stat = (all) => { const s = all.slice(2).sort((a, b) => a - b); return `median ${s[s.length >> 1].toFixed(1)} p95 ${s[Math.floor(s.length * 0.95)].toFixed(1)} max ${s.at(-1).toFixed(0)}` }

const ID = 'com.islandshooter.game', android = app === 'android'
const adb = (...args) => execFileSync(`${process.env.ANDROID_HOME}/platform-tools/adb`, args, { encoding: 'utf8' }).trim()
let host, close
if (android) {
  adb('shell', 'am', 'force-stop', ID)
  adb('shell', 'pm', 'grant', ID, 'android.permission.ACCESS_LOCAL_NETWORK')
  adb('shell', 'am', 'start', '-n', `${ID}/.MainActivity`)
  const wait = (ms) => new Promise((done) => setTimeout(done, ms))
  while (!adb('shell', `pidof ${ID} || true`)) await wait(500)
  await wait(3000)
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${adb('shell', 'pidof', ID)}`)
  host = (await chromium.connectOverCDP('http://127.0.0.1:9333')).contexts()[0].pages()[0]
  close = async () => { adb('shell', 'am', 'force-stop', ID) }
  // The page's own screenshots leave out the 3D view there.
  host.screenshot = async ({ path }) => writeFileSync(path, execFileSync(`${process.env.ANDROID_HOME}/platform-tools/adb`, ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }))
} else {
  const electron = await _electron.launch({ executablePath: app, args: [...(app ? [] : ['.']), '--ozone-platform-hint=auto', `--user-data-dir=/tmp/yeet-lan-check-${process.pid}`] })
  host = await electron.firstWindow()
  close = () => electron.close()
}
host.setDefaultTimeout(SHORT)
watch(host, 'host')
await ready(host)
await host.getByLabel('Your name').fill('Asha')
await host.getByRole('button', { name: /^(play with )?friends$/i }).click()
await host.waitForTimeout(500)
await host.screenshot({ path: 'shots/lan-sheet.png' })
await host.getByRole('button', { name: /host on this/i }).click()
let address = (await host.locator('.lan-address').textContent({ timeout: 20000 })).trim()
console.log('hosting at', address)
if (android) {
  adb('forward', 'tcp:8777', `tcp:${address.split(':')[1]}`)
  const here = Object.values(networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal).address
  createServer((s) => { s.setNoDelay(true); const t = connect(8777, '127.0.0.1').setNoDelay(true); s.pipe(t).pipe(s); s.on('error', () => t.destroy()); t.on('error', () => s.destroy()) }).listen(8778, here)
  address = `${here}:8778`
}
await host.waitForTimeout(1500)
await host.screenshot({ path: 'shots/lan-host.png' })
await host.getByRole('button', { name: 'Got it' }).click()
await host.screenshot({ path: 'shots/lan-room.png' })

const browser = await chromium.launch({ channel: 'chromium', args: GPU })
const guests = await Promise.all(['Bo', 'Cai', 'Dee', 'Eli'].map(async (name, n) => {
  const phone = n % 2 === 1
  const ctx = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } })
  // No internet: only the host may be asked for anything.
  await ctx.route((url) => url.host !== address, (r) => { problem(name, 'asked outside:', r.request().url()); return r.abort() })
  const page = await ctx.newPage()
  page.setDefaultTimeout(SHORT)
  watch(page, name)
  const from = performance.now()
  await page.goto(`http://${address}`)
  await ready(page).catch(async (e) => { await page.screenshot({ path: `shots/lan-stuck-${name}.png` }); throw e })
  console.log(name, `loaded in ${((performance.now() - from) / 1000).toFixed(1)} s, secure context: ${await page.evaluate(() => isSecureContext)}`)
  if (!n) await page.screenshot({ path: 'shots/lan-guest-menu.png' })
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: /join game/i }).click()
  return page
}))
await Promise.all([host, ...guests].map(async (page) => {
  await page.getByRole('button', { name: /^play$/i }).click()
  await page.getByRole('button', { name: /scout/i }).first().click()
}))
const code = new URL(guests[0].url()).searchParams.get('room')
const bots = spawn('node', ['tools/netbot.mjs', `http://${address}`, '3', seconds, code], { stdio: 'inherit' })
await host.waitForTimeout(Number(seconds) * 500)
for (const [tag, page] of [['host', host], ['guest', guests[0]]]) console.log(tag, 'frame ms:', stat(await frames(page, 5000)))
await guests[1].screenshot({ path: 'shots/lan-guest-phone.png' })
await host.screenshot({ path: 'shots/lan-host-play.png' })
if (bots.exitCode === null) await new Promise((done) => bots.on('exit', done))
if (bots.exitCode) problem('bots failed')
await host.keyboard.down('Tab')
await host.waitForTimeout(300)
await host.screenshot({ path: 'shots/lan-scores.png' })
watching = false
await close()
for (const [n, page] of guests.entries()) {
  const said = await page.locator('.lan-ended p').textContent({ timeout: 20000 }).catch(() => '')
  console.log('guest', n, 'was told:', said)
}
await guests[0].screenshot({ path: 'shots/lan-host-left.png' })
await browser.close()
console.log(problems ? `${problems} problems` : 'clean')
process.exit(problems ? 1 : 0)
