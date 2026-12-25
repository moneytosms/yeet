// npm run modes -- [url] : starts each mode solo in a browser, lets bots play for 25 seconds and screenshots it.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const url = process.argv[2] ?? 'http://localhost:8787'
const names = ['Team deathmatch', 'King of the hill', 'Capture the flag', 'Shrinking zone', 'Gun game', 'Infection', 'Duck ball', 'Missions']
mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
let errors = 0
await Promise.all(names.map(async (name, n) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  page.on('pageerror', (e) => { errors++; console.log(name, e.message) })
  try {
    await page.goto(url)
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 })
    await page.locator('input').first().fill('Tester')
    await page.getByRole('button', { name: /engineer/i }).first().click()
    await page.getByRole('button', { name: /first to/i }).first().click()
    await page.locator('[data-mode]', { hasText: name }).first().click()
    await page.getByRole('button', { name: /^play$/i }).last().click()
    await page.waitForTimeout(25000)
    await page.screenshot({ path: `shots/mode-${n}.png` })
    console.log(name, '|', (await page.locator('#ui').innerText()).replace(/\s+/g, ' ').slice(0, 220))
  } catch (e) { errors++; console.log(name, e.message.split('\n').slice(0, 9).join(' ')) }
}))
await browser.close()
process.exit(errors ? 1 : 0)
