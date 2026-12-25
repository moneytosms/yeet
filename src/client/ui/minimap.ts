// Minimap: single-canvas heading-up circular radar (132 px laptop / 92 px phone) that expands to a half-screen north-up map on M or tap.
// Redraws at 15 Hz with pre-cached map imagery and zero per-frame DOM allocations.
import { CLASSES, goalOf, MODES } from '../../shared/constants.ts'
import { getMap, MAPS } from '../../shared/maps.ts'
import type { MapDef, MapId, Player, Snapshot, Team } from '../../shared/types.ts'
import { h, text } from './dom.ts'

const DRAW_MS = 1000 / 15
const KILLER_MS = 6500
const SMALL_RANGE_M = 84 // radius of world shown on compact minimap
const PHONE_RANGE_M = 74

const C_INK = '#17261f'
const C_CREAM = '#f6eedd'
const C_PLASTER = '#efe3cc'
const C_TERRA = '#b0502f'
const C_TERRA_HI = '#e07a55'
const C_TEAL = '#3c7871'
const C_TEAL_HI = '#74c0b5'
const C_GREEN = '#1f3b2f'
const C_HEALTH = '#6fd396'
const C_POWER = '#f2b880'

const teamColour = (t: Team, bright = false) =>
  t === 1 ? (bright ? C_TERRA_HI : C_TERRA) : t === 2 ? (bright ? C_TEAL_HI : C_TEAL) : C_CREAM

const defaultHalf = (map: MapDef) => Math.ceil((map.radius + 16) / 8) * 8

interface TopBounds { half: number; radius: number; waterY: number }

let boundsCache: Partial<Record<MapId, TopBounds>> | null = null
let boundsPromise: Promise<void> | null = null
const boundsWaiters = new Set<() => void>()
function loadBounds(cb?: () => void) {
  if (cb) boundsWaiters.add(cb)
  if (boundsPromise) return
  boundsPromise = fetch(`${import.meta.env.BASE_URL}maps/top-bounds.json`)
    .then((r) => (r.ok && !r.headers.get('content-type')?.includes('html') ? r.json() : null))
    .then((data) => {
      if (data && typeof data === 'object') {
        boundsCache = data
        for (const fn of boundsWaiters) fn()
      }
      boundsWaiters.clear()
    })
    .catch(() => { boundsWaiters.clear() })
}

/** Pre-renders a clean painted fallback canvas if the WebP image hasn't loaded yet. */
function makeFallback(map: MapDef, half: number): HTMLCanvasElement {
  const size = 256
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')!
  const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`
  g.fillStyle = hex(map.look.waterDeep)
  g.fillRect(0, 0, size, size)
  const step = 4
  const land = hex(map.look.ground[0])
  const shore = hex(map.look.shore)
  const road = hex(map.look.road)
  const shallow = hex(map.look.waterShallow)
  for (let py = 0; py < size; py += step) {
    const z = ((py + step * 0.5) / size) * half * 2 - half
    for (let px = 0; px < size; px += step) {
      const x = ((px + step * 0.5) / size) * half * 2 - half
      const y = map.heightAt(x, z)
      if (y < map.waterY - 1.5) continue
      if (y < map.waterY) g.fillStyle = shallow
      else if (y < map.waterY + 1.1) g.fillStyle = shore
      else if (map.roadAt && map.roadAt(x, z) > 0.35) g.fillStyle = road
      else g.fillStyle = land
      g.fillRect(px, py, step, step)
    }
  }
  return c
}

export interface MinimapOptions {
  touch: boolean
  now: () => number
  onToggle?: (large: boolean) => void
}

export interface Minimap {
  readonly el: HTMLElement
  readonly large: boolean
  setLarge(on: boolean): void
  toggle(): boolean
  setKiller(pos: { x: number; z: number } | null): void
  update(s: Snapshot, me: Player | undefined, yaw: number): void
  reset(): void
  readonly lastDrawMs: number
}

export function createMinimap(o: MinimapOptions): Minimap {
  const canvas = document.createElement('canvas')
  canvas.className = 'mm-canvas'
  const ctx = canvas.getContext('2d')!

  const mapTitle = h('strong', { class: 'mm-title' })
  const modeCue = h('span', { class: 'mm-cue' }, o.touch ? 'Tap to close' : 'M to close')
  const head = h('div', { class: 'mm-head' }, mapTitle, modeCue)
  const legend = h('div', { class: 'mm-legend' })
  const hintKey = h('span', { class: 'mm-key' }, o.touch ? 'MAP' : 'M')

  const btn = h('button', {
    type: 'button',
    class: 'mm-wrap',
    'aria-label': 'Toggle map',
    'aria-expanded': 'false',
    onclick: (e: Event) => {
      e.stopPropagation()
      toggle()
    },
  }, canvas, hintKey)

  const el = h('div', { class: 'minimap' }, head, btn, legend)
  head.hidden = true
  legend.hidden = true

  let large = false
  let curMapId: MapId | null = null
  let curMap: MapDef | null = null
  let swapped = false
  let mapImg: HTMLImageElement | null = null
  let imgReady = false
  let fallback: HTMLCanvasElement | null = null
  let killerPos: { x: number; z: number } | null = null
  let killerAt = -1e9
  let lastDraw = -1e9
  let lastDrawMs = 0
  let lastCssW = 0
  let lastCssH = 0
  let lastDpr = 1
  let lastLegendKey = ''
  let lastSnap: Snapshot | null = null
  let lastMe: Player | undefined
  let lastYaw = 0

  function redrawNow() {
    lastDraw = -1e9
    if (lastSnap) update(lastSnap, lastMe, lastYaw)
  }
  loadBounds(redrawNow)

  function ensureMap(id: MapId) {
    if (curMapId === id && curMap) return
    curMapId = id
    curMap = getMap(id)
    fallback = makeFallback(curMap, boundsCache?.[id]?.half ?? defaultHalf(curMap))
    imgReady = false
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      if (curMapId === id) {
        imgReady = true
        redrawNow()
      }
    }
    img.src = `${import.meta.env.BASE_URL}maps/${id}-top.webp`
    mapImg = img
    text(mapTitle, MAPS[id].name)
  }

  function updateLegend(s: Snapshot) {
    const key = `${s.mode}|${large}`
    if (key === lastLegendKey) return
    lastLegendKey = key
    const items: [string, string][] = []
    if (MODES[s.mode].teams) items.push(['#74c0b5', 'Team'])
    if (s.mode === 'koth') items.push([C_CREAM, 'Hill'])
    if (s.mode === 'ctf') items.push([C_TERRA_HI, 'Flag'])
    if (s.mode === 'zone') items.push([C_TERRA_HI, 'Zone'])
    if (s.mode === 'duckball') items.push([C_CREAM, 'Duck'])
    if (s.mode === 'missions') items.push([C_TERRA_HI, 'Goal'])
    items.push([C_POWER, 'Gun'], [C_HEALTH, 'Health'], [C_PLASTER, 'Buggy'])
    legend.replaceChildren(...items.map(([c, lbl]) => {
      const dot = h('i', { class: 'mm-sw' })
      dot.style.background = c
      return h('span', { class: 'mm-leg-it' }, dot, lbl)
    }))
  }

  function setLarge(on: boolean) {
    if (large === on) return
    large = on
    el.classList.toggle('large', large)
    head.hidden = !large
    legend.hidden = !large
    hintKey.hidden = large
    btn.setAttribute('aria-expanded', String(large))
    redrawNow()
    o.onToggle?.(large)
  }

  function toggle() {
    setLarge(!large)
    return large
  }

  function setKiller(pos: { x: number; z: number } | null) {
    killerPos = pos ? { x: pos.x, z: pos.z } : null
    killerAt = pos ? o.now() : -1e9
    lastDraw = -1e9
  }

  function reset() {
    killerPos = null
    killerAt = -1e9
    lastDraw = -1e9
    lastLegendKey = ''
  }

  function sizeCanvas() {
    const cssSize = large
      ? Math.round(Math.min(innerHeight * 0.62, innerWidth * 0.52, o.touch ? 248 : 440))
      : (o.touch ? 90 : 132)
    const dpr = Math.min(2, devicePixelRatio || 1)
    if (cssSize !== lastCssW || cssSize !== lastCssH || dpr !== lastDpr) {
      lastCssW = cssSize
      lastCssH = cssSize
      lastDpr = dpr
      canvas.style.width = `${cssSize}px`
      canvas.style.height = `${cssSize}px`
      canvas.width = Math.round(cssSize * dpr)
      canvas.height = Math.round(cssSize * dpr)
    }
    return { w: cssSize, h: cssSize, dpr }
  }

  /** Draws an outward arrow pinned to the inner rim (circle when compact, rounded square when large). */
  function edgeArrow(x: number, y: number, w: number, h: number, color: string, ring = false) {
    const cx = w * 0.5
    const cy = h * 0.5
    const pad = large ? 12 : 9
    const dx = x - cx
    const dy = y - cy
    let ex: number
    let ey: number
    if (!large) {
      const r = cx - pad
      const dist = Math.hypot(dx, dy)
      if (dist <= r) return false
      ex = cx + (dx / dist) * r
      ey = cy + (dy / dist) * r
    } else {
      const limX = cx - pad
      const limY = cy - pad
      if (Math.abs(dx) <= limX && Math.abs(dy) <= limY) return false
      const k = Math.min(limX / (Math.abs(dx) || 1e-6), limY / (Math.abs(dy) || 1e-6))
      ex = cx + dx * k
      ey = cy + dy * k
    }
    const ang = Math.atan2(dy, dx)
    const s = large ? 5.5 : 4.2
    ctx.save()
    ctx.translate(ex, ey)
    ctx.rotate(ang)
    ctx.beginPath()
    ctx.moveTo(s, 0)
    ctx.lineTo(-s * 0.8, -s * 0.72)
    ctx.lineTo(-s * 0.4, 0)
    ctx.lineTo(-s * 0.8, s * 0.72)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.lineWidth = ring ? 1.5 : 1.1
    ctx.strokeStyle = C_INK
    ctx.stroke()
    ctx.restore()
    return true
  }

  function update(s: Snapshot, me: Player | undefined, yaw: number) {
    lastSnap = s
    lastMe = me
    lastYaw = yaw
    const t = o.now()
    if (t - lastDraw < DRAW_MS) return
    lastDraw = t
    const t0 = performance.now()

    ensureMap(s.mapId)
    const map = curMap!
    const half = boundsCache?.[s.mapId]?.half ?? defaultHalf(map)
    if (large) updateLegend(s)

    const { w, h: ch, dpr } = sizeCanvas()
    const cx = w * 0.5
    const cy = ch * 0.5
    const px = me ? me.pos.x : 0
    const pz = me ? me.pos.z : 0
    const range = large ? half * 1.03 : (o.touch ? PHONE_RANGE_M : SMALL_RANGE_M)
    const scale = (w * 0.5) / range // CSS px per world metre
    const rot = large ? 0 : yaw
    const cosR = Math.cos(rot)
    const sinR = Math.sin(rot)
    const toScreen = (wx: number, wz: number): [number, number] => {
      if (large) {
        return [cx + wx * scale, cy + wz * scale]
      }
      const dx = wx - px
      const dz = wz - pz
      return [
        cx + (dx * cosR - dz * sinR) * scale,
        cy + (dx * sinR + dz * cosR) * scale,
      ]
    }
    const inside = (sx: number, sy: number, pad = 2) =>
      sx >= pad && sx <= w - pad && sy >= pad && sy <= ch - pad

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, ch)
    ctx.save()
    if (!large) {
      ctx.beginPath()
      ctx.arc(cx, cy, cx - 0.5, 0, Math.PI * 2)
      ctx.clip()
    }
    // Water backdrop matches map palette so edges never show black/white gaps.
    ctx.fillStyle = `#${map.look.waterDeep.toString(16).padStart(6, '0')}`
    ctx.fillRect(0, 0, w, ch)

    // 1. Base map image (heading-up centered on player when compact, north-up full map when enlarged).
    const src = imgReady && mapImg ? mapImg : fallback
    if (src) {
      ctx.save()
      const worldSpan = half * 2 * scale
      if (large) {
        ctx.drawImage(src, cx - worldSpan * 0.5, cy - worldSpan * 0.5, worldSpan, worldSpan)
      } else {
        ctx.translate(cx, cy)
        ctx.rotate(yaw)
        ctx.drawImage(src, (-half - px) * scale, (-half - pz) * scale, worldSpan, worldSpan)
      }
      ctx.restore()
    }

    // Subtle soft edge darkening inside the compact circular radar for calm contrast.
    if (!large) {
      const grad = ctx.createRadialGradient(cx, cy, cx * 0.58, cx, cy, cx)
      grad.addColorStop(0, 'rgb(23 38 31 / 0)')
      grad.addColorStop(1, 'rgb(15 24 20 / .36)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, ch)
    }

    const compactPhone = !large && o.touch

    // 2. Ziplines, jump pads, vents (hidden on compact phone minimap to stay clean).
    if (!compactPhone && map.ziplines.length) {
      ctx.save()
      ctx.strokeStyle = 'rgb(246 238 221 / .72)'
      ctx.lineWidth = large ? 1.8 : 1.2
      ctx.setLineDash(large ? [5, 4] : [3, 3])
      ctx.beginPath()
      for (const z of map.ziplines) {
        const [ax, ay] = toScreen(z.a.x, z.a.z)
        const [bx, by] = toScreen(z.b.x, z.b.z)
        ctx.moveTo(ax, ay)
        ctx.lineTo(bx, by)
      }
      ctx.stroke()
      ctx.restore()
    }
    if (!compactPhone) for (const p of map.pads) {
      const [sx, sy] = toScreen(p.pos.x, p.pos.z)
      if (!inside(sx, sy, -4)) continue
      ctx.fillStyle = C_TERRA_HI
      ctx.strokeStyle = C_INK
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(sx, sy, large ? 3.4 : 2.1, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    if (!compactPhone) for (const v of map.vents) {
      const [sx, sy] = toScreen(v.pos.x, v.pos.z)
      if (!inside(sx, sy, -6)) continue
      ctx.strokeStyle = C_TEAL_HI
      ctx.lineWidth = large ? 1.6 : 1.1
      ctx.beginPath()
      ctx.arc(sx, sy, Math.max(large ? 3.5 : 2.2, v.radius * scale), 0, Math.PI * 2)
      ctx.stroke()
    }

    // 3. Mode overlays: zone, hill, bases/flags, duckball, mission goal.
    const { hill, flags, zone, ball, mission } = s.objective
    if (zone) {
      const [zx, zy] = toScreen(zone.x, zone.z)
      const zr = Math.max(2, zone.radius * scale)
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, w, ch)
      ctx.arc(zx, zy, zr, 0, Math.PI * 2, true)
      ctx.fillStyle = 'rgb(176 80 47 / .30)'
      ctx.fill('evenodd')
      ctx.strokeStyle = C_TERRA_HI
      ctx.lineWidth = large ? 2.4 : 1.8
      ctx.setLineDash([5, 3])
      ctx.beginPath()
      ctx.arc(zx, zy, zr, 0, Math.PI * 2)
      ctx.stroke()
      // Optional next closing zone ring if supplied on objective.zone.
      const next = (zone as { next?: { x: number; z: number; radius: number } }).next
      if (next) {
        const [nx, ny] = toScreen(next.x, next.z)
        ctx.strokeStyle = 'rgb(246 238 221 / .92)'
        ctx.lineWidth = large ? 1.8 : 1.4
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.arc(nx, ny, Math.max(2, next.radius * scale), 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.restore()
      if (me && Math.hypot(zone.x - me.pos.x, zone.z - me.pos.z) > zone.radius && !inside(zx, zy, 6)) {
        edgeArrow(zx, zy, w, ch, C_TERRA_HI, true)
      }
    }

    if (hill) {
      const [hx, hy] = toScreen(hill.pos.x, hill.pos.z)
      const hr = Math.max(large ? 9 : 6, hill.radius * scale)
      const col = teamColour(hill.team, true)
      if (!edgeArrow(hx, hy, w, ch, col, true)) {
        ctx.save()
        ctx.fillStyle = hill.team === 1 ? 'rgb(224 122 85 / .34)' : hill.team === 2 ? 'rgb(116 192 181 / .34)' : 'rgb(246 238 221 / .26)'
        ctx.beginPath()
        ctx.arc(hx, hy, hr, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = col
        ctx.lineWidth = large ? 2.4 : 1.8
        if (hill.contested) ctx.setLineDash([4, 3])
        ctx.stroke()
        // Progress arc matching optional hill.progress or owning team's score vs target.
        const rawProg = (hill as { progress?: number }).progress
        if (hill.team || typeof rawProg === 'number') {
          const target = Math.max(1, goalOf(s.mode, s.length).target)
          const prog = Math.max(0, Math.min(1, typeof rawProg === 'number' ? rawProg : s.teamScores[hill.team] / target))
          ctx.setLineDash([])
          ctx.strokeStyle = C_CREAM
          ctx.lineWidth = large ? 3 : 2
          ctx.beginPath()
          ctx.arc(hx, hy, hr + 2, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2)
          ctx.stroke()
        }
        ctx.restore()
      }
    }

    if (flags) {
      // Bases (home squares).
      // Teams change ends: a flag at home tells whose base is whose.
      const k = flags.findIndex(f => f.home)
      if (k >= 0) swapped = Math.hypot(flags[k].pos.x - map.flags[k].x, flags[k].pos.z - map.flags[k].z) > 5
      map.flags.forEach((base, n) => {
        const i = swapped ? 1 - n : n
        const [bx, by] = toScreen(base.x, base.z)
        if (!inside(bx, by, 0)) return
        const s0 = large ? 8 : 5.5
        ctx.fillStyle = i === 0 ? 'rgb(224 122 85 / .32)' : 'rgb(116 192 181 / .32)'
        ctx.strokeStyle = teamColour((i + 1) as Team, true)
        ctx.lineWidth = 1.4
        ctx.fillRect(bx - s0 * 0.5, by - s0 * 0.5, s0, s0)
        ctx.strokeRect(bx - s0 * 0.5, by - s0 * 0.5, s0, s0)
      })
      // Live flags (home, carried, or dropped).
      flags.forEach((f, i) => {
        const col = teamColour((i + 1) as Team, true)
        const [fx, fy] = toScreen(f.pos.x, f.pos.z)
        if (!edgeArrow(fx, fy, w, ch, col, true)) {
          ctx.save()
          if (!f.home) {
            const pulse = 0.55 + 0.45 * Math.sin(t * 0.01)
            ctx.strokeStyle = col
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.arc(fx, fy, (large ? 8 : 5.5) + pulse * 2.5, 0, Math.PI * 2)
            ctx.stroke()
          }
          // Pennant icon.
          const sz = large ? 5.5 : 4
          ctx.translate(fx, fy)
          ctx.fillStyle = col
          ctx.strokeStyle = C_INK
          ctx.lineWidth = 1.3
          ctx.beginPath()
          ctx.moveTo(-sz * 0.5, sz)
          ctx.lineTo(-sz * 0.5, -sz)
          ctx.lineTo(sz, -sz * 0.45)
          ctx.lineTo(-sz * 0.5, sz * 0.1)
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
          ctx.restore()
        }
      })
    }

    if (ball) {
      ball.goals.forEach((g, i) => {
        const [gx, gy] = toScreen(g.pos.x, g.pos.z)
        if (!inside(gx, gy, -8)) return
        const gw = Math.max(8, g.width * scale)
        ctx.save()
        ctx.translate(gx, gy)
        ctx.rotate(large ? -g.yaw : yaw - g.yaw)
        ctx.strokeStyle = teamColour((i + 1) as Team, true)
        ctx.lineWidth = large ? 3 : 2
        ctx.beginPath()
        ctx.moveTo(-gw * 0.5, 3)
        ctx.lineTo(-gw * 0.5, -2)
        ctx.lineTo(gw * 0.5, -2)
        ctx.lineTo(gw * 0.5, 3)
        ctx.stroke()
        ctx.restore()
      })
      const [bx, by] = toScreen(ball.pos.x, ball.pos.z)
      if (!edgeArrow(bx, by, w, ch, C_POWER, true)) {
        ctx.fillStyle = C_POWER
        ctx.strokeStyle = C_INK
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.arc(bx, by, large ? 5.5 : 4, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
    }

    if (mission?.goal) {
      const [gx, gy] = toScreen(mission.goal.pos.x, mission.goal.pos.z)
      const gr = Math.max(large ? 8 : 6, mission.goal.radius * scale)
      if (!edgeArrow(gx, gy, w, ch, C_TERRA_HI, true)) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 0.008)
        ctx.strokeStyle = C_TERRA_HI
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(gx, gy, gr + pulse * 2, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = C_CREAM
        ctx.beginPath()
        ctx.arc(gx, gy, large ? 3 : 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 4. Pickups: guns on the ground, and health (only when hurt on compact phone minimap).
    const hurt = !me || me.hp < CLASSES[me.cls].hp * 0.99
    for (const p of s.pickups) {
      if (!p.available) continue
      if (compactPhone && p.kind === 'health' && !hurt) continue
      const [sx, sy] = toScreen(p.pos.x, p.pos.z)
      if (!inside(sx, sy, 2)) continue
      if (p.kind === 'health') {
        const r = large ? 3.8 : compactPhone ? 3.6 : 2.5
        ctx.fillStyle = C_HEALTH
        ctx.strokeStyle = C_INK
        ctx.lineWidth = compactPhone ? 1.2 : 1
        ctx.fillRect(sx - r * 0.42, sy - r, r * 0.84, r * 2)
        ctx.fillRect(sx - r, sy - r * 0.42, r * 2, r * 0.84)
      } else {
        const power = p.kind === 'rocket' || p.kind === 'duck' || p.kind === 'blower'
        const r = large ? (power ? 4.4 : 3.2) : compactPhone ? (power ? 4.0 : 3.2) : (power ? 3.0 : 2.1)
        ctx.save()
        ctx.translate(sx, sy)
        ctx.rotate(Math.PI * 0.25)
        ctx.fillStyle = power ? C_TERRA_HI : C_POWER
        ctx.strokeStyle = C_INK
        ctx.lineWidth = compactPhone ? 1.4 : 1
        ctx.fillRect(-r, -r, r * 2, r * 2)
        ctx.strokeRect(-r, -r, r * 2, r * 2)
        ctx.restore()
      }
    }

    // 5. Buggies (empty or carrying a teammate; hidden on compact phone minimap to cut noise).
    if (!compactPhone) for (const v of s.vehicles) {
      if (!v.alive) continue
      const occupiedEnemy = v.seats.some((pid) => {
        if (pid === null || pid === me?.id) return false
        const p = s.players.find((pl) => pl.id === pid)
        return !!p && (me?.team === 0 || p.team !== me?.team)
      })
      const occupiedAlly = me && v.seats.some((pid) => {
        if (pid === null || pid === me.id) return false
        const p = s.players.find((pl) => pl.id === pid)
        return !!p && me.team !== 0 && p.team === me.team
      })
      if (occupiedEnemy && !occupiedAlly) continue
      const [sx, sy] = toScreen(v.pos.x, v.pos.z)
      if (!inside(sx, sy, 2)) continue
      ctx.save()
      ctx.translate(sx, sy)
      ctx.rotate(large ? -v.yaw : yaw - v.yaw)
      const bw = large ? 5.6 : 3.8
      const bh = large ? 9.5 : 6.4
      ctx.fillStyle = occupiedAlly ? teamColour(me!.team, true) : C_PLASTER
      ctx.strokeStyle = C_INK
      ctx.lineWidth = 1.2
      ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh)
      ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh)
      ctx.fillStyle = C_GREEN
      ctx.fillRect(-bw * 0.35, -bh * 0.3, bw * 0.7, bh * 0.25)
      ctx.restore()
    }

    // 6. Teammates ONLY (strictly NO enemies!).
    if (me && MODES[s.mode].teams && me.team !== 0) {
      const col = teamColour(me.team, true)
      for (const p of s.players) {
        if (p.id === me.id || !p.alive || p.team !== me.team) continue
        const [sx, sy] = toScreen(p.pos.x, p.pos.z)
        if (!edgeArrow(sx, sy, w, ch, col)) {
          const r = large ? 4.8 : compactPhone ? 4.6 : 3.4
          ctx.fillStyle = col
          ctx.strokeStyle = C_INK
          ctx.lineWidth = compactPhone ? 1.8 : 1.5
          ctx.beginPath()
          ctx.arc(sx, sy, r, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          // Subtle elevation caret for teammates notably above or below.
          const dy = p.pos.y - me.pos.y
          if (Math.abs(dy) >= 3) {
            ctx.fillStyle = C_CREAM
            ctx.beginPath()
            if (dy > 0) {
              ctx.moveTo(sx, sy - r - 4)
              ctx.lineTo(sx - 2.6, sy - r - 0.8)
              ctx.lineTo(sx + 2.6, sy - r - 0.8)
            } else {
              ctx.moveTo(sx, sy + r + 4)
              ctx.lineTo(sx - 2.6, sy + r + 0.8)
              ctx.lineTo(sx + 2.6, sy + r + 0.8)
            }
            ctx.closePath()
            ctx.fill()
          }
        }
      }
    }

    // 7. Last killer position, briefly fading after you die.
    if (killerPos && t - killerAt < KILLER_MS) {
      const alpha = Math.max(0, 1 - Math.max(0, t - killerAt - 2500) / (KILLER_MS - 2500))
      const [kx, ky] = toScreen(killerPos.x, killerPos.z)
      ctx.save()
      ctx.globalAlpha = alpha
      if (!edgeArrow(kx, ky, w, ch, '#e85d3c', true)) {
        const s0 = large ? 6 : 4.5
        ctx.strokeStyle = C_INK
        ctx.lineWidth = 3.6
        ctx.beginPath()
        ctx.moveTo(kx - s0, ky - s0); ctx.lineTo(kx + s0, ky + s0)
        ctx.moveTo(kx + s0, ky - s0); ctx.lineTo(kx - s0, ky + s0)
        ctx.stroke()
        ctx.strokeStyle = '#ff7b57'
        ctx.lineWidth = 2
        ctx.stroke()
      }
      ctx.restore()
    }

    // 8. Place names on enlarged map (sorted largest first, greedy collision skip so labels never pile up).
    if (large && map.places.length) {
      ctx.save()
      const fSize = 12
      ctx.font = `800 ${fSize}px 'Shoulders', sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      const placed: [number, number, number, number][] = []
      const padEdge = 22
      const maxLabels = o.touch ? 4 : 8
      const sorted = [...map.places].sort((a, b) => b.radius - a.radius)
      for (const pl of sorted) {
        if (placed.length >= maxLabels) break
        const label = pl.name.toUpperCase()
        const [rawX, ly] = toScreen(pl.pos.x, pl.pos.z)
        if (ly < padEdge || ly > ch - padEdge) continue
        const tw = ctx.measureText(label).width
        const halfW = tw * 0.5 + 5
        const lx = Math.max(padEdge + halfW, Math.min(w - padEdge - halfW, rawX))
        if (lx < padEdge + halfW - 1 || lx > w - padEdge - halfW + 1) continue
        const box: [number, number, number, number] = [lx - halfW, ly - 9, lx + halfW, ly + 9]
        if (placed.some((p) => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])) continue
        placed.push(box)
        ctx.strokeStyle = 'rgb(23 38 31 / .9)'
        ctx.lineWidth = 3.2
        ctx.strokeText(label, lx, ly)
        ctx.fillStyle = C_CREAM
        ctx.fillText(label, lx, ly)
      }
      ctx.restore()
    }

    // 9. Self marker + view cone.
    if (me) {
      const [mx, my] = toScreen(me.pos.x, me.pos.z)
      const coneRot = large ? -yaw : 0
      const coneLen = large ? 30 : (o.touch ? 22 : 30)
      ctx.save()
      ctx.translate(mx, my)
      ctx.rotate(coneRot)
      // View cone wedge (~66 deg horizontal FOV).
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, coneLen, -Math.PI * 0.5 - 0.56, -Math.PI * 0.5 + 0.56)
      ctx.closePath()
      ctx.fillStyle = 'rgb(246 238 221 / .28)'
      ctx.fill()
      // Crisp player chevron.
      const sz = large ? 6.5 : 5
      ctx.beginPath()
      ctx.moveTo(0, -sz * 1.2)
      ctx.lineTo(sz * 0.85, sz * 0.9)
      ctx.lineTo(0, sz * 0.45)
      ctx.lineTo(-sz * 0.85, sz * 0.9)
      ctx.closePath()
      ctx.fillStyle = C_CREAM
      ctx.fill()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = C_INK
      ctx.stroke()
      ctx.restore()
    }

    // 10. Compass letters along the rim (compact mode shows N only for a calmer radar).
    ctx.save()
    const compFont = !large ? 11 : 14
    ctx.font = `800 ${compFont}px 'Shoulders', sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const cPad = large ? 13 : 10
    const cR = w * 0.5 - cPad
    const dirs: [string, number, number][] = !large
      ? [['N', 0, -1]]
      : [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]]
    for (const [ltr, dx, dz] of dirs) {
      const rx = large ? dx : dx * cosR - dz * sinR
      const ry = large ? dz : dx * sinR + dz * cosR
      const k = large ? 1 / Math.max(Math.abs(rx), Math.abs(ry), 1) : 1 / Math.max(Math.hypot(rx, ry), 1)
      const lx = cx + rx * k * cR
      const ly = cy + ry * k * cR
      if (ltr === 'N') {
        ctx.fillStyle = C_TERRA
        ctx.beginPath()
        ctx.arc(lx, ly, large ? 8 : 6.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = 'rgb(23 38 31 / .65)'
        ctx.lineWidth = 1.2
        ctx.stroke()
        ctx.fillStyle = C_CREAM
      } else {
        ctx.strokeStyle = 'rgb(23 38 31 / .8)'
        ctx.lineWidth = 2.6
        ctx.strokeText(ltr, lx, ly)
        ctx.fillStyle = 'rgb(246 238 221 / .92)'
      }
      ctx.fillText(ltr, lx, ly + 0.5)
    }
    ctx.restore()
    ctx.restore()

    lastDrawMs = performance.now() - t0
  }

  return {
    el,
    get large() { return large },
    get lastDrawMs() { return lastDrawMs },
    setLarge,
    toggle,
    setKiller,
    update,
    reset,
  }
}
