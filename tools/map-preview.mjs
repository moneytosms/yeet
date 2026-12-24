// node tools/map-preview.mjs [name] : draws the island from above into shots/<name>.png and prints route times and sight lines.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { ISLAND, roadAt } from '../src/shared/map.ts'
import { createNav, explore } from '../src/shared/map/nav.ts'
import { along, ROADS } from '../src/shared/map/roads.ts'
import { propBoxes } from '../src/shared/props.ts'
import { addPlayer, canSee, createWorld, movePlayer, step } from '../src/shared/sim.ts'
import { Button } from '../src/shared/types.ts'

const name = process.argv[2] ?? 'map', SCALE = 8, HALF = 104, size = HALF * 2 * SCALE
const px = (v) => ((v + HALF) * SCALE).toFixed(1)
const { heightAt, waterY, places: PLACES } = ISLAND

// Ground: height colour with hill shading, contour lines every metre and roads.
const STEP = 0.5, cells = []
for (let z = -HALF; z < HALF; z += STEP) for (let x = -HALF; x < HALF; x += STEP) {
  const h = heightAt(x, z), light = 1 + (heightAt(x + 1, z + 1) - h) * -0.22
  let c = h < waterY ? [70 + h * 6, 140 + h * 8, 160 + h * 6] : h < 0.6 ? [226, 208, 160] : [120 + h * 9, 158 + h * 4, 92 + h * 8]
  const road = h > waterY ? roadAt(x, z) : 0
  c = c.map((v, n) => v + ([196, 160, 118][n] - v) * road * 0.85)
  if (h > waterY && Math.floor(h) !== Math.floor(heightAt(x + STEP, z))) c = c.map((v) => v * 0.85)
  cells.push(...c.map((v) => Math.max(0, Math.min(255, Math.round(v * light)))), 255)
}
const COLOR = { house_a: '#c8553d', house_b: '#8f3b2e', tower: '#333', warehouse: '#5b7f95', container: '#d98324', crate: '#8a5a2b', barrel: '#a33', wall: '#555', fence: '#7a5c3a', sandbags: '#b89b5e', rock_a: '#777', rock_b: '#999', dock: '#6b4a2b', boat: '#f4f1e8', ramp: '#e8c547', bridge: '#6b4a2b', palm: '#2f8f4e', pine: '#1f5a38', bush: '#6fae4a', lamp: '#fff' }
const TEAM = ['#111', '#0a9396', '#d00063']
let svg = ''
const text = (x, z, s, px2 = 13, fill = '#111') => { svg += `<text x="${px(x)}" y="${px(z)}" font-size="${px2}" fill="${fill}" stroke="#fff" stroke-width="3" paint-order="stroke" text-anchor="middle">${s}</text>` }
for (const p of [...ISLAND.props].sort((a, b) => a.pos.y - b.pos.y)) {
  if (['palm', 'pine', 'bush'].includes(p.model)) { svg += `<circle cx="${px(p.pos.x)}" cy="${px(p.pos.z)}" r="${(p.model === 'bush' ? 0.9 : 1.8) * SCALE}" fill="${COLOR[p.model]}" opacity=".7"/>`; continue }
  for (const b of propBoxes(p)) svg += `<rect x="${px(b.min.x)}" y="${px(b.min.z)}" width="${(b.max.x - b.min.x) * SCALE}" height="${(b.max.z - b.min.z) * SCALE}" fill="${COLOR[p.model]}" stroke="#222" stroke-width=".8" opacity="${p.model === 'warehouse' && b.min.y > 3 ? 0.45 : 0.95}"/>`
}
const arrow = (s, c, r) => { const x = s.pos.x - Math.sin(s.yaw) * r, z = s.pos.z - Math.cos(s.yaw) * r; svg += `<circle cx="${px(s.pos.x)}" cy="${px(s.pos.z)}" r="${r * 4}" fill="${c}" stroke="#fff" stroke-width="2"/><line x1="${px(s.pos.x)}" y1="${px(s.pos.z)}" x2="${px(x)}" y2="${px(z)}" stroke="${c}" stroke-width="3"/>` }
ISLAND.spawns.forEach((s, n) => { arrow(s, TEAM[s.team], 1.6); text(s.pos.x, s.pos.z + 2.4, n, 11) })
ISLAND.vehicleSpawns.forEach((s) => { arrow(s, '#ff6b00', 2.6); text(s.pos.x, s.pos.z + 3, 'buggy') })
for (const h of ISLAND.hills) svg += `<circle cx="${px(h.pos.x)}" cy="${px(h.pos.z)}" r="${h.radius * SCALE}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="8 6"/>`
for (const p of ISLAND.pickups) { svg += `<rect x="${px(p.pos.x - 0.8)}" y="${px(p.pos.z - 0.8)}" width="13" height="13" fill="${p.kind === 'health' ? '#e63946' : '#ffd60a'}" stroke="#000" stroke-width="2"/>`; text(p.pos.x, p.pos.z - 1.2, p.kind, 12) }
ISLAND.flags.forEach((f, n) => text(f.x, f.z + 0.8, `⚑${n + 1}`, 26, TEAM[n + 1]))
for (const p of PLACES) text(p.pos.x, p.pos.z - p.radius + 3, p.name, 24)
for (let v = -100; v <= 100; v += 20) { text(v, -101, v, 11); text(-101, v, v, 11) }

mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ channel: 'chromium' })
const page = await browser.newPage({ viewport: { width: size, height: size } })
await page.setContent(`<body style="margin:0;font-family:sans-serif"><canvas width="${size / 4}" height="${size / 4}" style="position:absolute;width:${size}px"></canvas><svg width="${size}" height="${size}" style="position:absolute">${svg}</svg>`)
await page.evaluate(({ b64, n }) => {
  const bytes = Uint8ClampedArray.from(atob(b64), (c) => c.charCodeAt(0))
  document.querySelector('canvas').getContext('2d').putImageData(new ImageData(bytes, n, n), 0, 0)
}, { b64: Buffer.from(cells).toString('base64'), n: size / 4 })
await page.screenshot({ path: `shots/${name}.png` })
await browser.close()
console.log(`shots/${name}.png  props ${ISLAND.props.length}/450  boxes ${ISLAND.boxes.length}/900`)

// Walks a path with the real movement code. Returns seconds, or null when it gets stuck.
const nav = createNav(ISLAND)
function walk(path, tries = 3) {
  const m = { pos: { ...path[0] }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false }
  let at = 1, tick = 0, since = 0
  const goal = path.at(-1)
  while (at < path.length) {
    const to = path[at], dx = to.x - m.pos.x, dz = to.z - m.pos.z
    if (Math.hypot(dx, dz) < 0.7 && Math.abs(to.y - m.pos.y) < 1) { at++; since = 0; continue }
    const jump = to.y - m.pos.y > 0.56 || since % 30 > 26
    movePlayer(m, { seq: ++tick, moveX: 0, moveZ: Math.min(1, Math.hypot(dx, dz)), yaw: Math.atan2(-dx, -dz), pitch: 0, buttons: (Math.hypot(dx, dz) > 0.9 ? Button.Sprint : 0) | (jump ? Button.Jump : 0), viewTick: 0 }, ISLAND)
    if (++since > 90 && tries-- > 0) { path = explore(nav, m.pos).reach(goal) ?? path; at = 1; since = 0 } // fell off something: plan again
    if (since > 90) { console.log(`  walker stuck at ${m.pos.x.toFixed(1)}, ${m.pos.y.toFixed(1)}, ${m.pos.z.toFixed(1)} going to ${JSON.stringify(to)}`); return null }
  }
  return tick / 30
}
const spots = Object.fromEntries(PLACES.map((p) => [p.name, p.pos]))
spots['Harbour Town'] = ISLAND.flags[0]; spots['Container Yard'] = ISLAND.flags[1]; spots['Lookout Hill'] = ISLAND.hills[0].pos
console.log('\nSprint seconds between places, real movement (stuck = walker lost):')
const names = Object.keys(spots)
for (const [n, a] of names.entries()) {
  const from = explore(nav, spots[a])
  console.log(a.padEnd(16), names.slice(0, n).map((b) => { const p = from.reach(spots[b]); return `${b.split(' ')[0]} ${p ? (walk(p)?.toFixed(0) ?? 'stuck') : 'none'}` }).join('  '))
}
for (const [n, f] of ISLAND.flags.entries()) {
  const t = ISLAND.spawns.filter((s) => s.team).map((s) => ({ team: s.team, s: walk(explore(nav, s.pos).reach(f) ?? [f]) }))
  for (const team of [1, 2]) console.log(`flag ${n + 1} from team ${team} spawns:`, t.filter((q) => q.team === team).map((q) => q.s?.toFixed(0) ?? 'stuck').join(' '))
}

// Drives each road with a simple driver in the real simulation.
console.log('\nBuggy per road:')
for (const road of ROADS) for (const back of [false, true]) {
  const line = along(road.points, 3); if (back) line.reverse()
  const w = createWorld({ mode: 'ffa', seed: 1, map: ISLAND }), id = addPlayer(w, { name: 'driver', bot: false }), v = w.vehicles[0], p = w.players[0]
  w.vehicles.length = 1
  v.pos = { x: line[0].x, y: heightAt(line[0].x, line[0].z) + 0.3, z: line[0].z }; v.yaw = Math.atan2(line[0].x - line[1].x, line[0].z - line[1].z)
  v.seats[0] = id; p.vehicle = v.id; p.seat = 0
  let at = 1, tick = 0, air = 0, high = 0, stuck = 0, lost = null
  while (at < line.length) {
    const t = line[Math.min(at + 1, line.length - 1)], dx = t.x - v.pos.x, dz = t.z - v.pos.z
    // A jump can carry the buggy past several points.
    const next = line.findLastIndex((q, n) => n >= at && n < at + 8 && Math.hypot(q.x - v.pos.x, q.z - v.pos.z) < 4)
    if (next >= 0) { at = next + 1; stuck = 0; continue }
    const turn = Math.atan2(Math.sin(Math.atan2(-dx, -dz) - v.yaw), Math.cos(Math.atan2(-dx, -dz) - v.yaw)), speed = Math.hypot(v.vel.x, v.vel.z)
    step(w, new Map([[id, { seq: ++tick, moveX: Math.max(-1, Math.min(1, -turn * 3)), moveZ: Math.abs(turn) > 0.5 && speed > 10 ? -0.5 : 1, yaw: 0, pitch: 0, buttons: 0, viewTick: 0 }]]))
    const gap = v.pos.y - heightAt(v.pos.x, v.pos.z); if (gap > 0.4) air++; high = Math.max(high, gap)
    if (++stuck > 120) { lost = `stuck near ${v.pos.x.toFixed(0)}, ${v.pos.z.toFixed(0)}`; break }
  }
  const metres = line.length * 3
  console.log(`${road.name}${back ? ' reversed' : ''}: ${metres} m, ${lost ?? `${(tick / 30).toFixed(1)} s, on foot ${(metres / 9).toFixed(0)} s sprinting`}, ${(air / 30).toFixed(1)} s in the air, top ${high.toFixed(1)} m`)
}

// Share of open ground each standing spot can shoot at. No spot should own the island.
const ground = []
for (let x = -84; x <= 84; x += 6) for (let z = -84; z <= 84; z += 6) if (heightAt(x, z) > waterY + 0.3) ground.push({ x, y: heightAt(x, z) + 1.2, z })
const views = [], reachable = explore(nav, ISLAND.flags[0])
for (let x = -84; x <= 84; x += 4) for (let z = -84; z <= 84; z += 4) for (const y of floorsAt(x, z)) if (reachable.reach({ x, y, z })) {
  views.push({ x, y, z, share: ground.filter((g) => canSee(ISLAND, { x, y: y + 1.6, z }, g)).length / ground.length })
}
function floorsAt(x, z) { return [heightAt(x, z), ...ISLAND.boxes.filter((b) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z).map((b) => b.max.y)].filter((y) => y > waterY && !ISLAND.boxes.some((b) => x > b.min.x - 0.4 && x < b.max.x + 0.4 && z > b.min.z - 0.4 && z < b.max.z + 0.4 && y + 1.8 > b.min.y && y < b.max.y - 0.01)) }
views.sort((a, b) => b.share - a.share)
console.log('\nBest views (share of island in sight):')
const seen = []
for (const v of views) if (seen.length < 10 && !seen.some((s) => Math.hypot(s.x - v.x, s.z - v.z) < 14)) seen.push(v)
for (const v of seen) console.log(`${(v.share * 100).toFixed(0)}% at ${v.x}, ${v.z}, height ${v.y.toFixed(1)}`)
console.log(`median ${(views[views.length >> 1].share * 100).toFixed(0)}%`)
