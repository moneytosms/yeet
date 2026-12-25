// npm run solid -- [maps] [lod=0|1|2] [all=1] : is what you see what is solid? Stands a player everywhere they can get to on each map
// and compares the drawn models with the collision boxes, as seen from there. Prints, per kind of prop, with places to go and look:
//   inside  the eye (or the corners of the picture) or the body is within something drawn
//   ghost   something drawn that a player walks or looks into without being stopped (leaves, cloth and water are left out)
//   unseen  a box that sticks out more than 12 cm from anything drawn: an invisible wall, or a wall that is not there to see
//   hole    something you see the back of, which is not drawn: you look through it into or behind it
import { getMap, READY } from '../src/shared/maps.ts'
import { PLAYER } from '../src/shared/constants.ts'
import { PROPS, propBoxes } from '../src/shared/props.ts'
import { boxesNear, rayBox } from '../src/shared/space.ts'
import { triangles } from '../tests/solid-audit.ts'

const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => a.split('=')))
const maps = args.find((a) => !a.includes('='))?.split(',') ?? READY, lod = +(opt.lod ?? 0)
/** Metres between places tried, half the width of the camera's near corner, and how much a box, and a trim without one, may stick out. */
const GAP = 0.5, EYE = 0.17, OUT = 0.12, TRIM = 0.18

/** A tree of boxes over things with bounds `lo`/`hi` (three numbers each), split at the middle one. */
function tree(count, bounds) {
  const items = [...Array(count).keys()]
  const make = (list) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (const i of list) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], bounds(i, k, 0)); hi[k] = Math.max(hi[k], bounds(i, k, 1)) }
    if (list.length <= 4) return { lo, hi, list }
    const k = [0, 1, 2].reduce((a, b) => (hi[b] - lo[b] > hi[a] - lo[a] ? b : a)), mid = (i) => bounds(i, k, 0) + bounds(i, k, 1)
    list.sort((a, b) => mid(a) - mid(b))
    const half = list.length >> 1
    return { lo, hi, a: make(list.slice(0, half)), b: make(list.slice(half)) }
  }
  return count ? make(items) : null
}
const enters = (n, o, d, max) => {
  let near = 0, far = max
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < n.lo[k] || o[k] > n.hi[k]) return Infinity; continue }
    const a = (n.lo[k] - o[k]) / d[k], b = (n.hi[k] - o[k]) / d[k]
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b))
    if (near > far) return Infinity
  }
  return near
}
const overlap = (n, lo, hi) => { for (let k = 0; k < 3; k++) if (n.lo[k] > hi[k] || n.hi[k] < lo[k]) return false; return true }

/** Whether a triangle touches a box: the separating axes. */
function touches(t, c, h) {
  const v = t.map((p) => p.map((x, k) => x - c[k])), e = [0, 1, 2].map((i) => v[(i + 1) % 3].map((x, k) => x - v[i][k]))
  for (let k = 0; k < 3; k++) if (Math.min(v[0][k], v[1][k], v[2][k]) > h[k] || Math.max(v[0][k], v[1][k], v[2][k]) < -h[k]) return false
  const apart = (a) => { const p = v.map((q) => q[0] * a[0] + q[1] * a[1] + q[2] * a[2]), r = h[0] * Math.abs(a[0]) + h[1] * Math.abs(a[1]) + h[2] * Math.abs(a[2]); return Math.min(...p) > r || Math.max(...p) < -r }
  const n = [e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]]
  if (apart(n)) return false
  for (const [x, y, z] of e) if (apart([0, -z, y]) || apart([z, 0, -x]) || apart([-y, x, 0])) return false
  return true
}

const models = new Map()
function model(name) {
  let m = models.get(name)
  if (m) return m
  let tris
  try { tris = triangles(lod ? `${name}.lod${lod}` : name) } catch { tris = triangles(name) }
  tris = tris.filter(([a, b, c]) => { const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 1e-7 })
  const root = tree(tris.length, (i, k, far) => (far ? Math.max : Math.min)(tris[i][0][k], tris[i][1][k], tris[i][2][k]))
  models.set(name, m = { tris, root })
  return m
}

/** First face along the ray, and whether it is turned away. */
function rayModel({ tris, root }, o, d, max) {
  let best = max, back = false
  const visit = (n) => {
    if (enters(n, o, d, best) >= best) return
    if (!n.list) { visit(n.a); visit(n.b); return }
    for (const i of n.list) {
      const [a, b, c] = tris[i], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]
      const px = d[1] * wz - d[2] * wy, py = d[2] * wx - d[0] * wz, pz = d[0] * wy - d[1] * wx, det = ux * px + uy * py + uz * pz
      if (Math.abs(det) < 1e-10) continue
      const sx = o[0] - a[0], sy = o[1] - a[1], sz = o[2] - a[2], u = (sx * px + sy * py + sz * pz) / det
      if (u < -1e-4 || u > 1.0001) continue
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det
      if (v < -1e-4 || u + v > 1.0001) continue
      const t = (wx * qx + wy * qy + wz * qz) / det
      // Two faces in the same place: the one that is drawn counts.
      if (t > 1e-4 && (t < best - 1e-3 || (back && det > 0 && t < best + 1e-3))) { best = t; back = det < 0 }
    }
  }
  if (root) visit(root)
  return [best, back]
}

const turn = (r, x, z) => (r === 0 ? [x, z] : r === 1 ? [z, -x] : r === 2 ? [-x, -z] : [-z, x])

for (const id of maps) {
  const map = getMap(id), t0 = performance.now(), { props, boxes, heightAt } = map
  const own = props.map(propBoxes), ownerOf = new Map()
  own.forEach((list, i) => list.forEach((b) => ownerOf.set(JSON.stringify(b), i)))
  const owners = boxes.map((b) => ownerOf.get(JSON.stringify(b)))
  const placed = props.map((p) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], { root } = model(p.model)
    for (const x of [root.lo[0], root.hi[0]]) for (const z of [root.lo[2], root.hi[2]]) { const [a, b] = turn(p.rot, x, z); lo[0] = Math.min(lo[0], a + p.pos.x); hi[0] = Math.max(hi[0], a + p.pos.x); lo[2] = Math.min(lo[2], b + p.pos.z); hi[2] = Math.max(hi[2], b + p.pos.z) }
    lo[1] = root.lo[1] + p.pos.y; hi[1] = root.hi[1] + p.pos.y
    return { lo, hi, soft: (PROPS[p.model].soft ?? []).map(([x, y, z, w, h, d]) => ({ lo: [x - w / 2, y, z - d / 2], hi: [x + w / 2, y + h, z + d / 2] })) }
  })
  const top = tree(props.length, (i, k, far) => (far ? placed[i].hi : placed[i].lo)[k])
  const local = (p, x, y, z) => { const [a, b] = turn((4 - p.rot) & 3, x - p.pos.x, z - p.pos.z); return [a, y - p.pos.y, b] }
  /** First drawn face along a ray, and the prop it belongs to. */
  const see = (o, d, max) => {
    let best = max, hit = -1, back = false
    const visit = (n) => {
      if (enters(n, o, d, best) >= best) return
      if (!n.list) { visit(n.a); visit(n.b); return }
      for (const i of n.list) {
        if (enters(placed[i], o, d, best) >= best) continue
        const p = props[i], [dx, dz] = turn((4 - p.rot) & 3, d[0], d[2]), [t, b] = rayModel(model(p.model), local(p, ...o), [dx, d[1], dz], best)
        if (t < best) { best = t; hit = i; back = b }
      }
    }
    visit(top)
    return [best, hit, back]
  }
  /** Props with a face inside this box, leaves and cloth left out. */
  const within = (c, h, soft = false) => {
    const lo = c.map((v, k) => v - h[k]), hi = c.map((v, k) => v + h[k]), out = []
    const visit = (n) => {
      if (!overlap(n, lo, hi)) return
      if (!n.list) { visit(n.a); visit(n.b); return }
      for (const i of n.list) if (overlap(placed[i], lo, hi)) {
        const p = props[i], at = local(p, ...c), half = p.rot & 1 ? [h[2], h[1], h[0]] : h, a = at.map((v, k) => v - half[k]), b = at.map((v, k) => v + half[k]), m = model(p.model)
        if (!soft && placed[i].soft.some((s) => overlap(s, a, b))) continue
        const any = (q) => overlap(q, a, b) && (q.list ? q.list.some((t) => touches(m.tris[t], at, half)) : any(q.a) || any(q.b))
        if (any(m.root)) out.push(i)
      }
    }
    visit(top)
    return out
  }
  const free = (x, y, z) => !boxesNear(map, x, z).some((n) => { const { min, max } = boxes[n], r = PLAYER.radius - 1e-3; return x + r > min.x && x - r < max.x && z + r > min.z && z - r < max.z && y + PLAYER.height - 1e-3 > min.y && y + 1e-3 < max.y })
  // Every floor of every column, then all that hang together with the spawns by walking, falling, jumping or the hook.
  const n = Math.ceil((map.radius + 4) / GAP), cols = new Map(), key = (i, j) => (i + n) * (2 * n + 1) + j + n
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const x = i * GAP, z = j * GAP
    if (Math.hypot(x, z) > map.radius + 2) continue
    const land = heightAt(x, z), tops = [land, ...boxesNear(map, x, z).map((q) => boxes[q]).filter(({ min, max }) => max.y > land && x + PLAYER.radius > min.x && x - PLAYER.radius < max.x && z + PLAYER.radius > min.z && z - PLAYER.radius < max.z).map((b) => b.max.y)]
    if (land < map.waterY - 1.2 && tops.length === 1) continue
    cols.set(key(i, j), [...new Set(tops)].filter((y) => free(x, y, z)).map((y) => ({ x, y, z, i, j, in: false })))
  }
  const queue = []
  const reach = (s) => { if (!s.in) { s.in = true; queue.push(s) } }
  for (const s of map.spawns) for (const q of cols.get(key(Math.round(s.pos.x / GAP), Math.round(s.pos.z / GAP))) ?? []) if (Math.abs(q.y - s.pos.y) < 1.5) reach(q)
  const clear = (x, a, b, z) => { for (let y = a; y < b; y += 1.6) if (!free(x, y, z)) return false; return free(x, b, z) }
  while (queue.length) {
    const s = queue.pop()
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const q of cols.get(key(s.i + a, s.j + b)) ?? []) {
      if (q.in) continue
      const up = Math.max(s.y, q.y)
      if (clear(s.x, s.y, up, s.z) && clear(q.x, q.y, up, q.z)) reach(q)
    }
  }
  const spots = [...cols.values()].flat().filter((s) => s.in)
  const found = new Map()
  const note = (kind, what, at, by) => { const k = `${kind} ${what}`, f = found.get(k) ?? { n: 0, worst: 0, at: [] }; found.set(k, f); f.n++; if (by > f.worst) f.worst = by; if (f.at.length < 400) f.at.push([by, at]) }
  const name = (i) => (i === undefined ? 'box without a prop' : props[i].model)
  const RAYS = []
  for (let k = 0; k < 40; k++) { const y = 1 - (2 * k + 1) / 40, r = Math.sqrt(1 - y * y), a = k * 2.399963; RAYS.push([Math.cos(a) * r, y, Math.sin(a) * r]) }
  spots.forEach((s, turnOf) => {
    // Pressed against whatever is near, on every side.
    const tries = [[s.x, s.z]]
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let far = 0
      for (let step = 0.25; step > 0.004; step /= 2) if (free(s.x + a * (far + step), s.y, s.z + b * (far + step))) far += step
      if (far > 0.01 && far < 0.49) tries.push([s.x + a * far, s.z + b * far])
    }
    for (const [x, z] of tries) {
      if (heightAt(x, z) > s.y + 0.6) continue
      for (const h of [PLAYER.eye, 1]) for (const i of within([x, s.y + h, z], [EYE, EYE, EYE])) note('inside', `${name(i)} (eye)`, [x, s.y, z], 1)
      for (const i of within([x, s.y + 1.2, z], [0.22, 0.55, 0.22])) note('inside', `${name(i)} (body)`, [x, s.y, z], 1)
    }
    // Every ray from every fourth place is plenty: walls are seen from many.
    if (turnOf % (opt.all ? 1 : 4)) return
    const o = [s.x, s.y + PLAYER.eye, s.z], eye = { x: o[0], y: o[1], z: o[2] }
    const spin = turnOf * 0.7, c = Math.cos(spin), q = Math.sin(spin)
    for (const [x, y, z] of RAYS) {
      const d = [x * c - z * q, y, x * q + z * c], dir = { x: d[0], y: d[1], z: d[2] }
      let stop = 14, box = -1
      for (const k of nearBoxes(o, d, stop)) { const b = boxes[k], t = rayBox(eye, dir, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z); if (t < stop) { stop = t; box = k } }
      const on = (t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], [t, hit, back] = see(o, d, stop + 1), p = on(t), at = on(stop)
      // Whether the ground is not in between.
      const bare = (far) => { for (let k = 0.3; k < far; k += 0.3) { const q = on(k); if (q[1] < heightAt(q[0], q[2])) return false } return true }
      if (hit >= 0 && p[1] > heightAt(p[0], p[2]) + 0.02) {
        if (back) { if (bare(t)) note('hole', name(hit), [s.x, s.y, s.z, ...p], t) }
        else if (t < stop - TRIM && t > 0.3) {
          const l = local(props[hit], ...p), near = [TRIM, TRIM, TRIM]
          if (!boxesNear(map, p[0], p[2]).some((k) => { const { min, max } = boxes[k]; return p[0] > min.x - TRIM && p[0] < max.x + TRIM && p[1] > min.y - TRIM && p[1] < max.y + TRIM && p[2] > min.z - TRIM && p[2] < max.z + TRIM })
            && !placed[hit].soft.some((q) => overlap(q, l.map((v, k) => v - near[k]), l.map((v, k) => v + near[k])))) note('ghost', name(hit), [s.x, s.y, s.z, ...p], t)
        }
      }
      if (box >= 0 && t > stop && at[1] > heightAt(at[0], at[2]) + 0.05) {
        let out = 0
        for (const r of [OUT, 0.2, 0.3, 0.5, 0.8]) if (within(at, [r, r, r], true).length) break; else out = r
        if (out && bare(stop)) note('unseen', name(owners[box]), [s.x, s.y, s.z, ...at], out)
      }
    }
  })
  function nearBoxes(o, d, max) {
    const out = new Set()
    for (let t = 0; t <= max + 2; t += 2) for (const k of boxesNear(map, o[0] + d[0] * t, o[2] + d[2] * t)) out.add(k)
    return out
  }
  console.log(`\n${id}: ${spots.length} places, ${props.length} props, ${boxes.length} boxes, ${((performance.now() - t0) / 1000).toFixed(1)} s`)
  const fmt = (v) => v.map((x) => +x.toFixed(2)).join(' ')
  for (const [k, f] of [...found].sort((a, b) => a[0].split(' ')[0].localeCompare(b[0].split(' ')[0]) || b[1].n - a[1].n)) {
    const worst = f.at.sort((a, b) => b[0] - a[0]), show = [worst[0], worst[Math.floor(worst.length / 2)]]
    console.log(`  ${k}: ${f.n}x, worst ${f.worst.toFixed(2)} m  at ${show.map((w) => fmt(w[1])).join(' | ')}`)
  }
  if (!found.size) console.log('  nothing wrong')
}
