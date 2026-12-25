// node assets/sheet.mjs [only=text] or [name "query" [width] [height]]: contact sheets into shots/. No arguments renders every model from two angles.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
const only = process.argv[2]?.match(/^only=(.*)/)?.[1]
const [name, query, w = '1600', h = '900'] = only ? [] : process.argv.slice(2)
const lods = (...names) => `m=${names.flatMap((n) => [n, n + '.lod1', n + '.lod2']).join(',')}&a=35&cols=3`
const classes = ['trooper', 'scout', 'sniper', 'heavy', 'engineer', 'medic'].map((n) => 'soldier_' + n)
const guns = ['pistol', 'smg', 'burst', 'rifle', 'shotgun', 'lmg', 'sniper', 'rocket', 'duck', 'blower']
const jobs = name ? [[name, query, +w, +h]] : [
  ['models-houses', 'm=house_a,house_b', 1600, 1500], ['models-tower', 'm=tower,warehouse', 1600, 1700],
  ['models-shore', 'm=dock,boat,bridge', 1600, 1700], ['models-cargo', 'm=container,crate,barrel', 1600, 1700],
  ['models-walls', 'm=wall,fence,sandbags,ramp', 1600, 1800], ['models-plants', 'm=palm,pine,bush', 1600, 1900],
  ['models-rocks', 'm=rock_a,rock_b,lamp', 1600, 1700], ['models-soldier', 'm=soldier_trooper&a=205,25', 1600, 900],
  ['models-guns', `m=${guns}&a=125&cols=2&near=1.45&p=14`, 1600, 2000], ['models-guns-back', `m=${guns}&a=305&cols=2&near=1.45&p=14`, 1600, 2000], ['models-shells', 'm=rocket_shell,duck_shell&a=215,40&near=1.3', 1400, 1100], ['models-buggy', 'm=buggy&a=215,40&near=1.15', 1600, 800], ['models-gear', 'm=health,flag', 1600, 1200],
  ['models-squad', 'm=soldier_trooper&a=215,140&pose=rifle&team=c4583c&near=1.2', 1600, 900], ['models-inside', 'm=house_a,warehouse&a=0,180&p=6&near=1.5', 1600, 1300],
  ['toys-a', 'm=turret,party_bomb,hook&a=215,40&near=1.25&team=d4503c', 1400, 1900], ['toys-b', 'm=shield,zip_post&a=205,25&near=1.2&team=1f97a2&p=14', 1600, 1500], ['toys-c', 'm=pad,vent,heal_ring,zip_handle&a=205,35&near=1.3&p=34&team=d4503c', 1500, 1900],
  ['toys-lod', lods('turret', 'shield', 'pad', 'vent', 'zip_post', 'party_bomb', 'hook', 'zip_handle').replace('a=35', 'a=215') + '&near=1.3', 1300, 2400],
  ['class-front', `m=${classes}&a=205&cols=3&p=12&pose=rifle&team=d4503c&near=1.15`, 1800, 1600], ['class-back', `m=${classes}&a=30&cols=3&p=14&pose=rifle&team=1f97a2&near=1.15`, 1800, 1600],
  ['class-lod', lods(...classes).replace('a=35', 'a=215'), 1200, 2400], ['class-far', `m=${classes.flatMap((n) => [n, n + '.lod1', n + '.lod2'])}&a=215&cols=9&p=6&near=0.25&team=d4503c`, 1800, 500],
  ['lod-buildings', lods('house_a', 'house_b', 'tower', 'warehouse'), 1500, 1700], ['lod-shore', lods('dock', 'boat', 'bridge', 'container'), 1500, 1600],
  ['lod-plants', lods('palm', 'pine', 'bush', 'lamp'), 1500, 1700], ['lod-small', lods('crate', 'barrel', 'wall', 'rock_a', 'rock_b'), 1500, 1800],
  ['lod-cover', lods('sandbags', 'fence', 'ramp'), 1500, 1200], ['lod-actors', lods('soldier_trooper', 'buggy').replace('a=35', 'a=215'), 1500, 1000], ['lod-guns', lods(...guns, 'rocket_shell', 'duck_shell').replace('a=35', 'a=125') + '&near=1.7', 1500, 2600],
].filter(([file]) => !only || file.includes(only))
mkdirSync('shots', { recursive: true })
const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
let errors = 0
try {
  const draw = async ([file, search, width, height]) => {
    const page = await browser.newPage({ viewport: { width, height } })
    const failed = new Promise((_, no) => page.on('pageerror', no))
    try {
      await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/assets/preview.html?${search}`)
      await Promise.race([failed, page.waitForFunction(() => window.__ready > 0, null, { timeout: 20000 })])
      await page.screenshot({ path: `shots/${file}.png` })
      console.log(`shots/${file}.png`)
    } catch (e) { errors++; console.log(file, e.message) }
    await page.close()
  }
  const work = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await draw(j) }
  await Promise.all([work(), work(), work()])
} finally { await browser.close(); await server.close() }
process.exit(errors ? 1 : 0)
