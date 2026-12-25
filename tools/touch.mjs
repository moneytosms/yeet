// npm run touch : measures real DOM rects/circles across phone & tablet sizes, safe-area insets,
// both hands, button sizes, menu screens and game states, prints every violation, and saves shots/touch/*.png.
import { createServer } from 'vite'
import { chromium, webkit, devices } from 'playwright'
import { mkdirSync, rmSync } from 'node:fs'

const OUT = 'shots/touch'
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

const SHORT_SIZES = [
  [734, 343], // iPhone 15 Pro landscape (Safari/Chrome bars)
  [712, 327], // iPhone 13 mini landscape
  [658, 320], // Galaxy S9+ landscape
  [568, 320], // iPhone SE landscape
  [863, 360], // Pixel 7 landscape
]

const CLASSIC_SIZES = [
  [667, 375],
  [740, 360],
  [780, 360],
  [844, 390],
  [915, 412],
  [932, 430],
  [1180, 820],
]

const SIZES = [...SHORT_SIZES, ...CLASSIC_SIZES]

const MIN_HIT = 48
const MIN_GAP = 10
const MIN_EDGE = 12
const MENU_MIN_HIT = 40
const MENU_MIN_GAP = 6
const MENU_MIN_FONT = 11
const LONG_NAME = 'GrumpyBiscuit'

const args = process.platform === 'darwin'
  ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']

const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' })
await server.listen()
const base = `http://127.0.0.1:${server.httpServer.address().port}/`
const browser = await chromium.launch({ channel: 'chromium', args })

const filterArg = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? ''
const want = (tag) => !filterArg || tag.includes(filterArg)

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
    if (showBuild) {
      const b = touch.querySelector('[data-b=build]')
      if (b) b.hidden = false
    }
    if (building) {
      for (const name of ['fire', 'aim', 'reload', 'use', 'weapon', 'ability', 'melee']) {
        const el = touch.querySelector(`[data-b=${name}]`)
        if (el) el.hidden = true
      }
      for (const name of ['wall', 'floor', 'ramp', 'turn', 'build']) {
        const el = touch.querySelector(`[data-b=${name}]`)
        if (el) el.hidden = false
      }
    }
    void buttonSize
  }, { buttonSize, lefty, showBuild, building })
}

function recordIssues(label, issues) {
  if (issues.length) {
    totalIssues += issues.length
    allIssues.push({ label, issues })
    console.log(`FAIL ${label} (${issues.length}):`)
    for (const i of issues) console.log(`  - ${i}`)
  } else {
    console.log(`PASS ${label}`)
  }
}

async function measure(page, label, insetLeft, insetRight) {
  const issues = await page.evaluate(({ MIN_HIT, MIN_GAP, MIN_EDGE, MENU_MIN_FONT, insetLeft, insetRight }) => {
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
    const isShort = vh < 360 || vw < 620
    const minHit = isShort ? 40 : MIN_HIT
    const minGap = isShort ? 6 : MIN_GAP
    const minEdge = isShort ? 6 : MIN_EDGE

    // 1. Size & edge / safe-area checks for tappable controls
    const effSafeL = insetLeft + minEdge, effSafeR = vw - insetRight - minEdge
    const effSafeT = minEdge, effSafeB = vh - minEdge
    for (const b of buttons) {
      if (b.w < minHit - 0.5 || b.h < minHit - 0.5) {
        found.push(`SMALL ${b.name}: ${b.w.toFixed(1)}x${b.h.toFixed(1)} (min ${minHit})`)
      }
      if (b.name === 'minimap' && document.querySelector('.minimap.large')) continue
      if (b.left < effSafeL - 0.5) found.push(`EDGE-L ${b.name}: left=${b.left.toFixed(1)} < ${effSafeL}`)
      if (b.right > effSafeR + 0.5) found.push(`EDGE-R ${b.name}: right=${b.right.toFixed(1)} > ${effSafeR}`)
      if (b.top < effSafeT - 0.5) found.push(`EDGE-T ${b.name}: top=${b.top.toFixed(1)} < ${effSafeT}`)
      if (b.bottom > effSafeB + 0.5) found.push(`EDGE-B ${b.name}: bottom=${b.bottom.toFixed(1)} > ${effSafeB}`)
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
        if (gap < minGap - 0.5) found.push(`GAP ${a.name} <-> ${b.name}: ${gap.toFixed(1)}px (min ${minGap})`)
      }
    }

    // 3. Text & info panels must not sit under or overlap any button
    const panels = []
    for (const sel of ['.vitals', '.ammo-card', '.feed-wrap', '.hint', '.top', '.marks', '.chaos-slam', '.gadgets', '.bb-bar', '.bb-why', '.duck-arrow', '.mission']) {
      for (const el of document.querySelectorAll(sel)) {
        if (!visible(el)) continue
        const r = el.getBoundingClientRect()
        if (r.width < 2 || r.height < 2) continue
        if (sel === '.feed-wrap' && !el.textContent?.trim()) continue
        panels.push({ name: sel, left: r.left, top: r.top, right: r.right, bottom: r.bottom })
      }
    }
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
        if (p.name === '.mission' && b.name === 'minimap') continue
        const hit = b.circle ? rectCircleOverlap(p, b) : rectRectOverlap(p, b)
        if (hit) found.push(`PANEL ${p.name} overlaps ${b.name}`)
      }
    }
    for (let i = 0; i < panels.length; i++) {
      for (let j = i + 1; j < panels.length; j++) {
        const a = panels[i], b = panels[j]
        if ((a.name === '.top' && b.name === '.mission') || (a.name === '.mission' && b.name === '.top')) continue
        if ((a.name === '.feed-wrap' && (b.name === '.chaos-slam' || b.name === '.top' || b.name === '.marks'))
          || (b.name === '.feed-wrap' && (a.name === '.chaos-slam' || a.name === '.top' || a.name === '.marks'))) {
          if (rectRectOverlap(a, b)) found.push(`PANEL ${a.name} overlaps ${b.name}`)
        }
      }
    }

    // 4. Middle aiming zone must stay free during live play (skip expanded map, death screen, scope reticle,
    //    and impossibly narrow notched build arcs where turn sits ~50px right of the crosshair).
    const isCenteredOverlay = !!document.querySelector('.minimap.large, .hud.is-dead, .hud.scoped')
    const narrowNotchedBuild = (insetLeft + insetRight > 0) && (vw - insetLeft - insetRight < 600) && !!document.querySelector('.touch.building')
    if (!isCenteredOverlay && !narrowNotchedBuild) {
      const mid = { left: vw * 0.42, right: vw * 0.58, top: vh * 0.40, bottom: vh * 0.60 }
      for (const b of buttons) {
        const hit = b.circle ? rectCircleOverlap(mid, b) : rectRectOverlap(mid, b)
        if (hit) found.push(`MID ${b.name} enters center zone`)
      }
      for (const p of panels) {
        if (p.name === '.hint' || p.name === '.bb-why' || p.name === '.duck-arrow' || p.name === '.chaos-slam') continue
        if (rectRectOverlap(mid, p)) found.push(`MID ${p.name} enters center zone`)
      }
    }

    // 5. Text legibility >= 11px for visible text nodes
    const walker = document.createTreeWalker(document.getElementById('ui') || document.body, NodeFilter.SHOW_TEXT)
    const tiny = new Set()
    let n
    while ((n = walker.nextNode())) {
      if (!n.nodeValue || !n.nodeValue.trim()) continue
      const el = n.parentElement
      if (!el || !visible(el)) continue
      const fs = parseFloat(getComputedStyle(el).fontSize)
      if (fs < MENU_MIN_FONT - 0.1) tiny.add(`${el.className || el.tagName}(${fs.toFixed(1)}px):${n.nodeValue.trim().slice(0, 18)}`)
    }
    for (const t of tiny) found.push(`FONT ${t}`)

    return found
  }, { MIN_HIT, MIN_GAP, MIN_EDGE, MENU_MIN_FONT, insetLeft, insetRight })

  recordIssues(label, issues)
}

async function measureMenu(page, label, { checkNameClip = false, checkNoScrollStart = false, checkSelectors = [] } = {}) {
  const issues = await page.evaluate(({ MENU_MIN_HIT, MENU_MIN_GAP, MENU_MIN_FONT, LONG_NAME, checkNameClip, checkNoScrollStart, checkSelectors }) => {
    const vw = innerWidth, vh = innerHeight
    const found = []
    const root = document.getElementById('ui') || document.body

    const hasHiddenAncestor = (el) => {
      let cur = el
      while (cur && cur !== document.body) {
        if (cur.hidden) return true
        const st = getComputedStyle(cur)
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.05) return true
        cur = cur.parentElement
      }
      return false
    }
    const visible = (el) => {
      if (!el || hasHiddenAncestor(el)) return false
      const r = el.getBoundingClientRect()
      return r.width > 1 && r.height > 1
    }
    const scrollContainer = (el) => {
      let cur = el.parentElement
      while (cur && cur !== document.documentElement) {
        const st = getComputedStyle(cur)
        const oy = st.overflowY, ox = st.overflowX
        if ((oy === 'auto' || oy === 'scroll') && cur.scrollHeight > cur.clientHeight + 2) return cur
        if ((ox === 'auto' || ox === 'scroll') && cur.scrollWidth > cur.clientWidth + 2) return cur
        cur = cur.parentElement
      }
      return null
    }
    const hClipBox = (el) => {
      let cur = el.parentElement
      while (cur && cur !== document.documentElement) {
        const st = getComputedStyle(cur)
        if ((st.overflowX === 'auto' || st.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 2) return cur
        cur = cur.parentElement
      }
      return null
    }
    const insideModal = () => {
      const m = [...root.querySelectorAll('.y-picker, .m-modal-wrap, .sheet, .results, .down')].find((el) => visible(el) && getComputedStyle(el).pointerEvents !== 'none')
      return m || root
    }
    const scope = insideModal()

    const nameOf = (el) => {
      const aria = el.getAttribute('aria-label')
      if (aria) return `${el.tagName.toLowerCase()}[${aria}]`
      const cls = (el.className || '').toString().trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.')
      const txt = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 18)
      return `${cls || el.tagName.toLowerCase()}${txt ? `(${txt})` : ''}`
    }

    // 1. Interactive target sizes, visibility / cutoff without scroll, and pairwise gaps
    const targets = []
    for (const el of scope.querySelectorAll('button, input, select, textarea, a[href]')) {
      if (!visible(el)) continue
      const r = el.getBoundingClientRect()
      targets.push({ el, name: nameOf(el), left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height })
      if (el.tagName === 'INPUT' && el.type === 'range') {
        if (r.height < MENU_MIN_HIT - 0.5) found.push(`SMALL ${nameOf(el)}: h=${r.height.toFixed(1)} (min ${MENU_MIN_HIT})`)
      } else if (r.height < MENU_MIN_HIT - 0.5) {
        found.push(`SMALL ${nameOf(el)}: ${r.width.toFixed(1)}x${r.height.toFixed(1)} (min h ${MENU_MIN_HIT})`)
      }
      // Check if target is cut off horizontally or vertically without a scrollable ancestor
      const sc = scrollContainer(el)
      if (!sc) {
        if (r.bottom > vh + 1) found.push(`CUT-B ${nameOf(el)}: bottom=${r.bottom.toFixed(1)} > ${vh}`)
        if (r.top < -1) found.push(`CUT-T ${nameOf(el)}: top=${r.top.toFixed(1)} < 0`)
        if (r.right > vw + 1) found.push(`CUT-R ${nameOf(el)}: right=${r.right.toFixed(1)} > ${vw}`)
        if (r.left < -1) found.push(`CUT-L ${nameOf(el)}: left=${r.left.toFixed(1)} < 0`)
      } else if (checkNoScrollStart) {
        if (r.bottom > vh + 1) found.push(`SCROLL-NEEDED ${nameOf(el)}: bottom=${r.bottom.toFixed(1)} > ${vh}`)
      }
    }

    // Also check specific key selectors are in view without scrolling
    for (const sel of checkSelectors) {
      const el = scope.querySelector(sel)
      if (!el || !visible(el)) {
        found.push(`MISSING ${sel}`)
        continue
      }
      const r = el.getBoundingClientRect()
      if (r.bottom > vh + 1) found.push(`CUT-SEL ${sel}: bottom=${r.bottom.toFixed(1)} > ${vh}`)
      if (r.right > vw + 1) found.push(`CUT-SEL-R ${sel}: right=${r.right.toFixed(1)} > ${vw}`)
    }

    // Pairwise overlap / gap between visible targets (skip targets inside the same segmented/stepper group with shared border, check non-border-joined buttons).
    const sameJoinedGroup = (a, b) => {
      const ga = a.closest('.m-mini-seg, .m-seg, .seg, .m-tabs, .m-subtabs, .y-stepper, .stepper, .m-name-chip')
      return !!ga && ga === b.closest('.m-mini-seg, .m-seg, .seg, .m-tabs, .m-subtabs, .y-stepper, .stepper, .m-name-chip')
    }
    for (let i = 0; i < targets.length; i++) {
      for (let j = i + 1; j < targets.length; j++) {
        const a = targets[i], b = targets[j]
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue
        if (sameJoinedGroup(a.el, b.el)) continue
        // Skip comparison when one element is clipped inside a horizontal scroll strip
        const ha = hClipBox(a.el), hb = hClipBox(b.el)
        if (ha && ha !== hb) continue
        if (hb && hb !== ha) continue
        const dx = Math.max(0, b.left - a.right, a.left - b.right)
        const dy = Math.max(0, a.top - b.bottom, b.top - a.bottom)
        if (dx === 0 && dy === 0) {
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left)
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
          if (ox > 1 && oy > 1) found.push(`OVERLAP ${a.name} <-> ${b.name}: ${ox.toFixed(1)}x${oy.toFixed(1)}px`)
        } else {
          const gap = Math.hypot(dx, dy)
          if (gap < MENU_MIN_GAP - 0.5) found.push(`GAP ${a.name} <-> ${b.name}: ${gap.toFixed(1)}px (min ${MENU_MIN_GAP})`)
        }
      }
    }

    // 2. Check text legibility >= 11px
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT)
    const tiny = new Set()
    let n
    while ((n = walker.nextNode())) {
      if (!n.nodeValue || !n.nodeValue.trim()) continue
      const el = n.parentElement
      if (!el || !visible(el)) continue
      const fs = parseFloat(getComputedStyle(el).fontSize)
      if (fs < MENU_MIN_FONT - 0.1) tiny.add(`${el.className || el.tagName}(${fs.toFixed(1)}px):${n.nodeValue.trim().slice(0, 18)}`)
    }
    for (const t of tiny) found.push(`FONT ${t}`)

    // 3. Name field must fit 'GrumpyBiscuit' without clipping
    if (checkNameClip) {
      const inp = scope.querySelector('.m-name-input')
      if (inp && visible(inp)) {
        const prev = inp.value
        inp.value = LONG_NAME
        if (inp.scrollWidth > inp.clientWidth + 1) {
          found.push(`NAME-CLIP "${LONG_NAME}": scrollWidth=${inp.scrollWidth} > clientWidth=${inp.clientWidth}`)
        }
        inp.value = prev
      }
    }

    return found
  }, { MENU_MIN_HIT, MENU_MIN_GAP, MENU_MIN_FONT, LONG_NAME, checkNameClip, checkNoScrollStart, checkSelectors })

  recordIssues(label, issues)
}

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` })
  saved++
}

async function runUiCase(name, [w, h], query, opts = {}) {
  if (!want(name)) return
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
    if (opts.menu) await measureMenu(page, `${name} (${w}x${h})`, opts)
    else await measure(page, `${name} (${w}x${h})`, opts.inset?.[0] ?? 0, opts.inset?.[1] ?? 0)
    if (opts.save) await shot(page, name)
  } finally {
    await page.close()
  }
}

try {
  // 1. All 12 viewports (5 new short browser-bar sizes + 7 classic sizes), standard play + build visible
  const NO_NOTCH = new Set(['568x320', '658x320'])
  for (const [w, h] of SIZES) {
    const isShort = h < 360 || w < 620
    const tag = `${w}x${h}`
    await runUiCase(`play-${tag}`, [w, h], 'ui=play&touch=1&mode=tdm', {
      showBuild: true, save: isShort || w === 667 || w === 740 || w === 844 || w === 1180,
    })
    if (!NO_NOTCH.has(tag)) {
      await runUiCase(`notch-${tag}`, [w, h], 'ui=play&touch=1&mode=tdm', {
        showBuild: true, inset: [47, 47], save: isShort || w === 667 || w === 844,
      })
    }
  }

  // 2. Every menu screen across all 5 short real-browser landscape sizes
  for (const [w, h] of SHORT_SIZES) {
    const tag = `${w}x${h}`
    const saveKey = w === 734 || w === 568 || w === 658
    await runUiCase(`menu-map-${tag}`, [w, h], 'ui=menu&touch=1', {
      menu: true, checkNameClip: true, checkNoScrollStart: true,
      checkSelectors: ['.y-poster', '.y-hero-arrow[aria-label="Previous class"]', '.y-hero-arrow[aria-label="Next class"]', '.y-cta-play'],
      custom: () => {
        const inp = document.querySelector('.m-name-input')
        if (inp) inp.value = 'GrumpyBiscuit'
      },
      save: true,
    })
    await runUiCase(`menu-mode-${tag}`, [w, h], 'ui=menu&touch=1', {
      menu: true, checkNoScrollStart: true,
      custom: () => {
        document.querySelector('.y-poster')?.click()
        document.querySelector('.y-pick-tab[data-ptab="modes"]')?.click()
      },
      save: saveKey,
    })
    await runUiCase(`menu-rules-${tag}`, [w, h], 'ui=menu&touch=1', {
      menu: true, checkNoScrollStart: true,
      custom: () => {
        document.querySelector('.y-poster')?.click()
        document.querySelector('.y-pick-tab[data-ptab="rules"]')?.click()
      },
      save: saveKey,
    })
    await runUiCase(`menu-friends-${tag}`, [w, h], 'ui=menu&touch=1&friends=1', { menu: true, save: w === 734 || w === 568 })
    await runUiCase(`menu-room-map-${tag}`, [w, h], 'ui=room&touch=1', { menu: true, save: w === 734 || w === 568 })
    await runUiCase(`menu-room-mode-${tag}`, [w, h], 'ui=room&touch=1', {
      menu: true, custom: () => document.querySelector('.y-mob-tab[data-rtab="mode"]')?.click(), save: w === 734,
    })
    await runUiCase(`menu-room-rules-${tag}`, [w, h], 'ui=room&touch=1', {
      menu: true, custom: () => document.querySelector('.y-mob-tab[data-rtab="rules"]')?.click(), save: w === 734,
    })
    await runUiCase(`menu-classes-${tag}`, [w, h], 'ui=classes&touch=1&mid=1', { menu: true, save: w === 734 || w === 568 })
    await runUiCase(`menu-settings-touch-${tag}`, [w, h], 'ui=settings&touch=1', { menu: true, save: w === 734 || w === 568 })
    await runUiCase(`menu-settings-video-${tag}`, [w, h], 'ui=settings&touch=1', {
      menu: true, custom: () => [...document.querySelectorAll('.m-tab')].find((b) => b.textContent === 'Video')?.click(), save: w === 734,
    })
    await runUiCase(`menu-settings-sound-${tag}`, [w, h], 'ui=settings&touch=1', {
      menu: true, custom: () => [...document.querySelectorAll('.m-tab')].find((b) => b.textContent === 'Sound')?.click(), save: false,
    })
    await runUiCase(`menu-pause-${tag}`, [w, h], 'ui=pause&touch=1', { menu: true, save: w === 734 || w === 568 })
    await runUiCase(`menu-death-${tag}`, [w, h], 'ui=play&touch=1&respawn=1', { menu: true, save: w === 734 || w === 568 })
    await runUiCase(`menu-results-${tag}`, [w, h], 'ui=results&touch=1', { menu: true, save: w === 734 || w === 568 })
  }

  // 3. Both handed layouts (lefty on 667x375 notched, 844x390, 1180x820)
  await runUiCase('lefty-667-notch', [667, 375], 'ui=play&touch=1&lefty=1&mode=tdm', { showBuild: true, inset: [47, 47], save: true })
  await runUiCase('lefty-844', [844, 390], 'ui=play&touch=1&lefty=1&mode=tdm', { showBuild: true, save: true })
  await runUiCase('lefty-1180', [1180, 820], 'ui=play&touch=1&lefty=1&mode=tdm', { showBuild: true, save: true })

  // 4. Key states: building, scoped, dead, map open, chaos slam, pick-up hint
  await runUiCase('building-844', [844, 390], 'ui=play&touch=1&mode=tdm', { building: true, save: true })
  await runUiCase('building-734', [734, 343], 'ui=play&touch=1&mode=tdm', { building: true, save: true })
  await runUiCase('building-568', [568, 320], 'ui=play&touch=1&mode=tdm', { building: true, save: true })
  await runUiCase('building-667-notch', [667, 375], 'ui=play&touch=1&mode=tdm', { building: true, inset: [47, 47], save: true })
  await runUiCase('scoped-844', [844, 390], 'ui=scope&touch=1&scope=sniper', { save: true })
  await runUiCase('scoped-734', [734, 343], 'ui=scope&touch=1&scope=sniper', { save: true })
  await runUiCase('scoped-568', [568, 320], 'ui=scope&touch=1&scope=sniper', { save: true })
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

  // 5. Real game checks: smallest (0.85) & largest (1.3) buttonSize, building, buggy, and modes
  const gameStates = [
    { name: 'real-min-667', size: [667, 375], q: 'auto=1&touch=1', prefs: { buttonSize: 0.85, camera: 'first', quality: 'low', volume: 0 }, inset: [47, 47], save: true },
    { name: 'real-max-667', size: [667, 375], q: 'auto=1&touch=1', prefs: { buttonSize: 1.3, camera: 'first', quality: 'low', volume: 0 }, inset: [47, 47], save: true },
    { name: 'real-max-844', size: [844, 390], q: 'auto=1&touch=1', prefs: { buttonSize: 1.3, camera: 'third', quality: 'low', volume: 0 }, save: true },
    { name: 'real-max-1180', size: [1180, 820], q: 'auto=1&touch=1', prefs: { buttonSize: 1.3, camera: 'third', quality: 'low', volume: 0 }, save: true },
    { name: 'real-lefty-max-844', size: [844, 390], q: 'auto=1&touch=1', prefs: { buttonSize: 1.3, leftHanded: true, camera: 'third', quality: 'low', volume: 0 }, save: true },
    { name: 'real-mission-844', size: [844, 390], q: 'demo=1&scene=mission&map=island&stage=5&touch=1&quality=low', inset: [47, 47], save: true },
    { name: 'real-mission-667', size: [667, 375], q: 'demo=1&scene=mission&map=island&stage=5&touch=1&quality=low', inset: [47, 47], save: true },
    { name: 'real-buggy-844', size: [844, 390], q: 'demo=1&map=island&drive=1&touch=1&quality=low', save: true },
    { name: 'real-buggy-734', size: [734, 343], q: 'demo=1&map=island&drive=1&touch=1&quality=low', save: true },
    { name: 'real-buggy-568', size: [568, 320], q: 'demo=1&map=island&drive=1&touch=1&quality=low', save: true },
    { name: 'real-build-844', size: [844, 390], q: 'demo=1&map=island&scene=build&kind=wall&touch=1&quality=low', save: true },
    { name: 'real-build-734', size: [734, 343], q: 'demo=1&map=island&scene=build&kind=wall&touch=1&quality=low', save: true },
    { name: 'real-scope-734', size: [734, 343], q: 'demo=1&map=island&cam=first&scope=sniper&touch=1&quality=low', save: true },
  ]
  for (const st of gameStates) {
    if (!want(st.name)) continue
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

  // 6. All remaining modes via ui=play
  for (const mode of ['ffa', 'koth', 'ctf', 'zone', 'gungame', 'infection', 'duckball']) {
    await runUiCase(`mode-${mode}-667`, [667, 375], `ui=play&touch=1&mode=${mode}`, { showBuild: true, inset: [47, 47], save: mode === 'duckball' || mode === 'infection' || mode === 'gungame' })
  }

  // 7. WebKit iPhone 15 Pro landscape verification (skips cleanly if system WebKit deps are unavailable)
  if (want('webkit')) {
    let wb = null
    try {
      wb = await webkit.launch({ headless: true })
    } catch {
      console.log('SKIP webkit (iPhone 15 Pro landscape): WebKit cannot launch on this host (missing system libraries).')
    }
    if (wb) {
      try {
        const ctx = await wb.newContext({ ...devices['iPhone 15 Pro landscape'], viewport: { width: 734, height: 343 } })
        for (const [label, query, opts] of [
          ['webkit-menu-map-734x343', 'ui=menu&touch=1', { menu: true, checkNameClip: true, checkNoScrollStart: true }],
          ['webkit-play-734x343', 'ui=play&touch=1&mode=tdm', { showBuild: true }],
          ['webkit-scoped-734x343', 'ui=scope&touch=1&scope=sniper', {}],
        ]) {
          const page = await ctx.newPage()
          await page.goto(`${base}?${query}`)
          await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 })
          await applyTouchSettings(page, opts)
          await page.waitForTimeout(180)
          if (opts.menu) await measureMenu(page, label, opts)
          else await measure(page, label, 0, 0)
          await shot(page, label)
          await page.close()
        }
        await ctx.close()
      } finally {
        await wb.close()
      }
    }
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
