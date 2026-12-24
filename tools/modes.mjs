// npm run modes -- [url] : starts each mode solo in a browser, lets bots play for 25 seconds and screenshots it.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const url = process.argv[2] ?? 'http://localhost:8787'
const names = ['Team deathmatch', 'King of the hill', 'Capture the flag', 'Shrinking zone']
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
    for (let k = 0; k < 6 && !(await page.getByText(name, { exact: true }).isVisible()); k++) await page.getByRole('button', { name: 'Next mode' }).click()
    await page.getByRole('button', { name: /solo/i }).click()
    await page.getByRole('button', { name: /engineer/i }).first().click()
    await page.waitForTimeout(25000)
    await page.screenshot({ path: `shots/mode-${n}.png` })
    console.log(name, '|', (await page.locator('#ui').innerText()).replace(/\s+/g, ' ').slice(0, 220))
  } catch (e) { errors++; console.log(name, e.message.split('\n')[0]) }
}))
await browser.close()
process.exit(errors ? 1 : 0)
