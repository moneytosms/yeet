// npm run touch : measures real DOM rects/circles across phone & tablet sizes, safe-area insets,
// both hands, button sizes and game states, prints every violation, and saves shots/touch/*.png.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync, rmSync } from 'node:fs'

const OUT = 'shots/touch'
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

const SIZES = [
  [667, 375],
  [740, 360],
  [780, 360],
  [844, 390],
  [915, 412],
  [932, 430],
  [1180, 820],
]

const MIN_HIT = 48
const MIN_GAP = 10
const MIN_EDGE = 12

const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' })
await server.listen()
const base = `http://127.0.0.1:${server.httpServer.address().port}/`
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })

let totalIssues = 0
const allIssues = []
let saved = 0

async function injectSafeArea(page, left, right, top = 0, bottom = 0) {
  await page.evaluate(({ left, right, top, bottom }) => {
    const body = document.body.style
    // Mirrors .is-touch: calc(env(safe-area-inset-*) + 12px).
    body.setProperty('--left', `${left + 12}px`)
    body.setProperty('--right', `${right + 12}px`)
    body.setProperty('--top', `${top + 12}px`)
    body.setProperty('--bottom', `${bottom + 12}px`)
    // Rewrite inline env(safe-area-inset-*) on touch buttons because headless Chromium leaves env() at 0.
    const replaceEnv = (el, prop) => {
      const v = el.style[prop]
      if (!v || !v.includes('env(safe-area-inset-')) return
      el.style[prop] = v
        .replace(/env\(safe-area-inset-left\)/g, `${left}px`)
        .replace(/env\(safe-area-inset-right\)/g, `${right}px`)
        .replace(/env\(safe-area-inset-top\)/g, `${top}px`)
        .replace(/env\(safe-area-inset-bottom\)/g, `${bottom}px`)
    }
    for (const b of document.querySelectorAll('.touch button')) {
      for (const prop of ['left', 'right', 'top', 'bottom']) replaceEnv(b, prop)
    }
  }, { left, right, top, bottom })
}

async function applyTouchSettings(page, { buttonSize = 1, lefty, showBuild = false, building = false } = {}) {
  await page.evaluate(({ buttonSize, lefty, showBuild, building }) => {
    const touch = document.querySelector('.touch')
    if (!touch) return
    if (typeof lefty === 'boolean') touch.classList.toggle('lefty', lefty)
    touch.classList.toggle('building', building)
    // Trigger TouchControls.arrange via resize after setting buttonSize if needed;
    // preview uses default size=1, so resize after updating inline prefs when possible.
    if (showBuild) {
      const b = touch.querySelector('[data-b=build]')
      if (b) b.hidden = false
    }
    if (building) {
      for (const name of ['fire', 'aim', 'reload', 'use', 'weapon', 'ability']) {
        const el = touch.querySelector(`[data-b=${name}]`)
        if (el) el.hidden = true
      }
      for (const name of ['wall', 'floor', 'ramp', 'turn', 'build']) {
        const el = touch.querySelector(`[data-b=${name}]`)
        if (el) el.hidden = false
      }
    }
    // If testing non-default size on preview (where TouchControls isn't exposed), store via prefs before reload.
    void buttonSize
  }, { buttonSize, lefty, showBuild, building })
}

async function measure(page, label, insetLeft, insetRight) {
  const issues = await page.evaluate(({ MIN_HIT, MIN_GAP, MIN_EDGE, insetLeft, insetRight }) => {
    const vw = innerWidth, vh = innerHeight
    const visible = (el) => {
      if (!el || el.hidden) return false
      const st = getComputedStyle(el)
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.05) return false
      const r = el.getBoundingClientRect()
      return r.width > 1 && r.height > 1
    }
    const isCircle = (el) => {
      const st = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      const br = parseFloat(st.borderTopLeftRadius) || 0
      return Math.abs(r.width - r.height) <= 2 && (st.borderTopLeftRadius.includes('%') ? br >= 45 : br >= r.width * 0.45)
    }
    const nameOf = (el) => {
      if (el.dataset.b) return `btn:${el.dataset.b}`
      if (el.classList.contains('w-slot')) return `slot:${el.getAttribute('aria-label') || 'gun'}`
      if (el.classList.contains('respawn-cls')) return `cls:${el.querySelector('.rc-name')?.textContent || '?'}`
      if (el.classList.contains('mm-wrap')) return 'minimap'
      if (el.classList.contains('scope-readout')) return 'scope-readout'
      if (el.classList.contains('btn')) return `tool:${el.textContent?.trim()}`
      return el.className.split(' ')[0] || el.tagName
    }
    const buttons = []
    for (const el of document.querySelectorAll('.touch button, .tools button, .w-slot, .respawn-cls, .mm-wrap, .scope-readout')) {
      if (!visible(el)) continue
      const r = el.getBoundingClientRect()
      const circle = isCircle(el)
      buttons.push({
        name: nameOf(el),
        circle,
        left: r.left, top: r.top, right: r.right, bottom: r.bottom,
        w: r.width, h: r.height,
        cx: r.left + r.width / 2, cy: r.top + r.height / 2, rad: Math.min(r.width, r.height) / 2,
      })
    }

    const found = []
    const safeL = insetLeft + MIN_EDGE, safeR = vw - insetRight - MIN_EDGE
    const safeT = MIN_EDGE, safeB = vh - MIN_EDGE

    // 1. Size & edge / safe-area checks for tappable controls
    for (const b of buttons) {
      if (b.w < MIN_HIT - 0.5 || b.h < MIN_HIT - 0.5) {
        found.push(`SMALL ${b.name}: ${b.w.toFixed(1)}x${b.h.toFixed(1)} (min ${MIN_HIT})`)
      }
      // Large expanded minimap is centered and allowed to span near the top/bottom carefully.
      if (b.name === 'minimap' && document.querySelector('.minimap.large')) continue
      if (b.left < safeL - 0.5) found.push(`EDGE-L ${b.name}: left=${b.left.toFixed(1)} < ${safeL}`)
      if (b.right > safeR + 0.5) found.push(`EDGE-R ${b.name}: right=${b.right.toFixed(1)} > ${safeR}`)
      if (b.top < safeT - 0.5) found.push(`EDGE-T ${b.name}: top=${b.top.toFixed(1)} < ${safeT}`)
      if (b.bottom > safeB + 0.5) found.push(`EDGE-B ${b.name}: bottom=${b.bottom.toFixed(1)} > ${safeB}`)
    }

    // 2. Pairwise gap / overlap between tappable controls (circles as circles, rects as rects)
    const gapBetween = (a, b) => {
      if (a.circle && b.circle) return Math.hypot(a.cx - b.cx, a.cy - b.cy) - (a.rad + b.rad)
      if (a.circle && !b.circle) {
        const qx = Math.max(b.left, Math.min(a.cx, b.right)), qy = Math.max(b.top, Math.min(a.cy, b.bottom))
        return Math.hypot(a.cx - qx, a.cy - qy) - a.rad
      }
      if (!a.circle && b.circle) return gapBetween(b, a)
      const dx = Math.max(0, b.left - a.right, a.left - b.right)
      const dy = Math.max(0, a.top - b.bottom, b.top - a.bottom)
      if (dx === 0 && dy === 0) return -Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top)
      return Math.hypot(dx, dy)
    }
    for (let i = 0; i < buttons.length; i++) {
      for (let j = i + 1; j < buttons.length; j++) {
        const a = buttons[i], b = buttons[j]
        const gap = gapBetween(a, b)
        if (gap < MIN_GAP - 0.5) found.push(`GAP ${a.name} <-> ${b.name}: ${gap.toFixed(1)}px (min ${MIN_GAP})`)
      }
    }

    // 3. Text & info panels must not sit under or overlap any button
    const panels = []
    for (const sel of ['.vitals', '.ammo-card', '.feed-wrap', '.hint', '.top', '.marks', '.chaos-slam', '.gadgets', '.bb-bar', '.bb-why', '.duck-arrow', '.mission']) {
      for (const el of document.querySelectorAll(sel)) {
        if (!visible(el)) continue
        const r = el.getBoundingClientRect()
        if (r.width < 2 || r.height < 2) continue
        // Skip empty feed-wrap
        if (sel === '.feed-wrap' && !el.textContent?.trim()) continue
        panels.push({ name: sel, left: r.left, top: r.top, right: r.right, bottom: r.bottom })
      }
    }
    // Check panel vs buttons (allow slight margin of 0 px overlap)
    const rectCircleOverlap = (p, c) => {
      const qx = Math.max(p.left, Math.min(c.cx, p.right)), qy = Math.max(p.top, Math.min(c.cy, p.bottom))
      return Math.hypot(c.cx - qx, c.cy - qy) < c.rad - 0.5
    }
    const rectRectOverlap = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5
    for (const p of panels) {
      for (const b of buttons) {
        if (p.name === '.top' && b.name.startsWith('tool:')) {
          if (rectRectOverlap(p, b)) found.push(`PANEL ${p.name} overlaps ${b.name}`)
          continue
        }
        // mission sits inside .top
        if (p.name === '.mission' && b.name === 'minimap') continue
        const hit = b.circle ? rectCircleOverlap(p, b) : rectRectOverlap(p, b)
        if (hit) found.push(`PANEL ${p.name} overlaps ${b.name}`)
      }
    }
    // Also check chaos-slam vs feed-wrap and top/marks vs feed-wrap
    for (let i = 0; i < panels.length; i++) {
      for (let j = i + 1; j < panels.length; j++) {
        const a = panels[i], b = panels[j]
        if ((a.name === '.top' && b.name === '.mission') || (a.name === '.mission' && b.name === '.top')) continue
        if (a.name === '.feed-wrap' && (b.name === '.chaos-slam' || b.name === '.top' || b.name === '.marks')) {
          if (rectRectOverlap(a, b)) found.push(`PANEL ${a.name} overlaps ${b.name}`)
        }
        if (b.name === '.feed-wrap' && (a.name === '.chaos-slam' || a.name === '.top' || a.name === '.marks')) {
          if (rectRectOverlap(a, b)) found.push(`PANEL ${a.name} overlaps ${b.name}`)
        }
      }
    }
    return found
  }, { MIN_HIT, MIN_GAP, MIN_EDGE, insetLeft, insetRight })

  if (issues.length) {
    totalIssues += issues.length
    allIssues.push({ label, issues })
    console.log(`FAIL ${label} (${issues.length}):`)
    for (const i of issues) console.log(`  - ${i}`)
  } else {
    console.log(`PASS ${label}`)
  }
}

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` })
  saved++
}

async function runUiCase(name, [w, h], query, opts = {}) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true })
  try {
    if (opts.prefs) {
      await page.addInitScript((p) => localStorage.setItem('prefs', JSON.stringify(p)), opts.prefs)
    }
    await page.goto(`${base}?${query}`)
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 })
    await applyTouchSettings(page, opts)
    if (opts.custom) await page.evaluate(opts.custom)
    if (opts.inset) await injectSafeArea(page, opts.inset[0], opts.inset[1])
    await page.waitForTimeout(180)
    await measure(page, `${name} (${w}x${h})`, opts.inset?.[0] ?? 0, opts.inset?.[1] ?? 0)
    if (opts.save) await shot(page, name)
  } finally {
    await page.close()
  }
}

try {
  // 1. All 7 viewports, standard play + build visible, both default and 47 px safe-area insets
  for (const [w, h] of SIZES) {
    await runUiCase(`play-${w}x${h}`, [w, h], 'ui=play&touch=1&mode=tdm', {
      showBuild: true, save: w === 667 || w === 740 || w === 844 || w === 1180,
    })
    await runUiCase(`notch-${w}x${h}`, [w, h], 'ui=play&touch=1&mode=tdm', {
      showBuild: true, inset: [47, 47], save: w === 667 || w === 844,
    })
  }

  // 2. Both handed layouts (lefty on 667x375 notched, 844x390, 1180x820)
  await runUiCase('lefty-667-notch', [667, 375], 'ui=play&touch=1&lefty=1&mode=tdm', { showBuild: true, inset: [47, 47], save: true })
  await runUiCase('lefty-844', [844, 390], 'ui=play&touch=1&lefty=1&mode=tdm', { showBuild: true, save: true })
  await runUiCase('lefty-1180', [1180, 820], 'ui=play&touch=1&lefty=1&mode=tdm', { showBuild: true, save: true })

  // 3. Key states: building, scoped, dead, map open, chaos slam, pick-up hint
  await runUiCase('building-844', [844, 390], 'ui=play&touch=1&mode=tdm', { building: true, save: true })
  await runUiCase('building-667-notch', [667, 375], 'ui=play&touch=1&mode=tdm', { building: true, inset: [47, 47], save: true })
  await runUiCase('scoped-844', [844, 390], 'ui=scope&touch=1&scope=sniper', { save: true })
  await runUiCase('scoped-lefty-844', [844, 390], 'ui=scope&touch=1&scope=sniper&lefty=1', { save: true })
  await runUiCase('scoped-667-notch', [667, 375], 'ui=scope&touch=1&scope=sniper', { inset: [47, 47], save: true })
  await runUiCase('dead-667-notch', [667, 375], 'ui=play&touch=1&respawn=1', { inset: [47, 47], save: true })
  await runUiCase('dead-844', [844, 390], 'ui=play&touch=1&respawn=1', { save: true })
  await runUiCase('chaos-667-notch', [667, 375], 'ui=play&touch=1&chaos=moon&chaosAge=0.5', { showBuild: true, inset: [47, 47], save: true })
  await runUiCase('chaos-844', [844, 390], 'ui=play&touch=1&chaos=moon&chaosAge=0.5', { showBuild: true, save: true })
  await runUiCase('map-740', [740, 360], 'ui=play&touch=1&mode=tdm', {
    custom: () => document.querySelector('.mm-wrap')?.click(), save: true,
  })
  await runUiCase('map-667-notch', [667, 375], 'ui=play&touch=1&mode=tdm', {
    inset: [47, 47], custom: () => document.querySelector('.mm-wrap')?.click(), save: true,
  })

  // 4. Real game checks: smallest (0.85) & largest (1.3) buttonSize, building, buggy, and modes (missions/boss, duckball, infection, gungame, koth, ctf, zone)
  const gameStates = [
    { name: 'real-min-667', size: [667, 375], q: 'auto=1&touch=1', prefs: { buttonSize: 0.85, camera: 'first', quality: 'low', volume: 0 }, inset: [47, 47], save: true },
    { name: 'real-max-667', size: [667, 375], q: 'auto=1&touch=1', prefs: { buttonSize: 1.3, camera: 'first', quality: 'low', volume: 0 }, inset: [47, 47], save: true },
    { name: 'real-max-844', size: [844, 390], q: 'auto=1&touch=1', prefs: { buttonSize: 1.3, camera: 'third', quality: 'low', volume: 0 }, save: true },
    { name: 'real-max-1180', size: [1180, 820], q: 'auto=1&touch=1', prefs: { buttonSize: 1.3, camera: 'third', quality: 'low', volume: 0 }, save: true },
    { name: 'real-lefty-max-844', size: [844, 390], q: 'auto=1&touch=1', prefs: { buttonSize: 1.3, leftHanded: true, camera: 'third', quality: 'low', volume: 0 }, save: true },
    { name: 'real-mission-844', size: [844, 390], q: 'demo=1&scene=mission&map=island&stage=5&touch=1&quality=low', inset: [47, 47], save: true },
    { name: 'real-mission-667', size: [667, 375], q: 'demo=1&scene=mission&map=island&stage=5&touch=1&quality=low', inset: [47, 47], save: true },
    { name: 'real-buggy-844', size: [844, 390], q: 'demo=1&map=island&drive=1&touch=1&quality=low', save: true },
    { name: 'real-build-844', size: [844, 390], q: 'demo=1&map=island&scene=build&kind=wall&touch=1&quality=low', save: true },
  ]
  for (const st of gameStates) {
    const page = await browser.newPage({ viewport: { width: st.size[0], height: st.size[1] }, hasTouch: true, isMobile: true })
    try {
      await page.addInitScript((p) => {
        localStorage.setItem('map', 'island')
        localStorage.setItem('mode', 'tdm')
        localStorage.setItem('cls', 'engineer')
        localStorage.setItem('name', 'Tester')
        localStorage.setItem('prefs', JSON.stringify(p))
      }, st.prefs ?? { camera: 'third', quality: 'low', volume: 0 })
      await page.goto(`${base}?${st.q}`)
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 })
      if (st.q.startsWith('auto=1')) {
        await page.getByRole('button', { name: /^play$/i }).click()
        await page.waitForSelector('.touch button[data-b=fire]', { timeout: 20000 })
      }
      await page.waitForTimeout(450)
      if (st.inset) await injectSafeArea(page, st.inset[0], st.inset[1])
      await page.waitForTimeout(150)
      await measure(page, `${st.name} (${st.size[0]}x${st.size[1]})`, st.inset?.[0] ?? 0, st.inset?.[1] ?? 0)
      if (st.save) await shot(page, st.name)
    } finally {
      await page.close()
    }
  }

  // 5. All remaining modes via ui=play
  for (const mode of ['ffa', 'koth', 'ctf', 'zone', 'gungame', 'infection', 'duckball']) {
    await runUiCase(`mode-${mode}-667`, [667, 375], `ui=play&touch=1&mode=${mode}`, { showBuild: true, inset: [47, 47], save: mode === 'duckball' || mode === 'infection' || mode === 'gungame' })
  }
} finally {
  await browser.close()
  await server.close()
}

console.log(`\nSaved ${saved} screenshots to ${OUT}/`)
if (totalIssues) {
  console.log(`FAILED: ${totalIssues} issue(s) across ${allIssues.length} case(s).`)
  process.exit(1)
}
console.log('PASSED: zero touch layout issues.')
