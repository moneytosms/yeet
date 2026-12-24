// node tools/sheet.mjs <out> <png...> : puts screenshots side by side, two per row, into shots/<out>.png.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const [out, ...files] = process.argv.slice(2)
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 100 } })
await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr">${files.map((f) => `<img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}`)
await p.screenshot({ path: `shots/${out}.png`, fullPage: true })
await b.close()
