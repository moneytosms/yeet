// Walks and jumps about every map like a person with the forward key down, and lists where that goes wrong:  npx tsx tests/walk.ts [map...]
import { blocked, movePlayer, type Mover } from '../src/shared/movement.ts'
import { getMap, READY } from '../src/shared/maps.ts'
import { random } from '../src/shared/rng.ts'
import { boxesNear } from '../src/shared/space.ts'
import { Button, type MapDef, type MapId } from '../src/shared/types.ts'
import { input } from './helpers.ts'

const body = (x: number, y: number, z: number): Mover => ({ pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false, cls: 'trooper', weapon: 'rifle', hook: null, zip: null })
const clone = (m: Mover): Mover => ({ ...m, pos: { ...m.pos }, vel: { ...m.vel }, move: m.move && { ...m.move } })
/** How far 20 ticks of walking gets from here, turned by `turn`. */
function reach(map: MapDef, m: Mover, yaw: number, buttons = 0, ticks = 20) {
  const p = clone(m)
  for (let t = 0; t < ticks; t++) movePlayer(p, input({ moveZ: 1, yaw, buttons: t % 12 < 6 ? buttons : buttons & ~Button.Jump }), map)
  return { p, far: Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) }
}

for (const id of (process.argv.slice(2).length ? process.argv.slice(2) : READY) as MapId[]) {
  const map = getMap(id), seed = { rng: 11 }, found: Record<string, string[]> = { catch: [], stuck: [], thrown: [] }, seen = new Set<string>()
  const note = (kind: string, m: Mover, more = '') => {
    const key = `${kind} ${Math.round(m.pos.x / 3)} ${Math.round(m.pos.y / 3)} ${Math.round(m.pos.z / 3)}`
    if (!seen.has(key)) { seen.add(key); found[kind].push(`${m.pos.x.toFixed(1)},${m.pos.y.toFixed(1)},${m.pos.z.toFixed(1)} ${more}`) }
  }
  // Start beside solid things, where the trouble is.
  let walks = 0
  for (let n = 0; walks < 6000 && n < 60000; n++) {
    const b = map.boxes[Math.floor(random(seed) * map.boxes.length)], a = random(seed) * Math.PI * 2
    const x = (b.min.x + b.max.x) / 2 + Math.sin(a) * (2 + random(seed) * 4), z = (b.min.z + b.max.z) / 2 + Math.cos(a) * (2 + random(seed) * 4)
    let y = map.heightAt(x, z)
    for (const k of boxesNear(map, x, z)) { const o = map.boxes[k]; if (x > o.min.x && x < o.max.x && z > o.min.z && z < o.max.z && o.max.y > y && o.max.y <= b.max.y + 0.1) y = o.max.y }
    if (y <= map.waterY || blocked(map, x, y, z) || Math.hypot(x, z) > map.radius) continue
    walks++
    const m = body(x, y, z), yaw = a + (random(seed) - 0.5), buttons = [0, Button.Sprint, Button.Sprint, Button.Sprint | Button.Jump][walks % 4]
    let slow = 0
    for (let t = 0; t < 75; t++) {
      const was = { ...m.vel }, at = { ...m.pos }
      const did = movePlayer(m, input({ moveZ: 1, yaw, buttons: t % 20 < 10 ? buttons : buttons & ~Button.Jump }), map)
      const kick = Math.hypot(m.vel.x - was.x, m.vel.z - was.z)
      if (!did && (m.vel.y - was.y > 9 || (kick > 7 && Math.hypot(m.vel.x, m.vel.z) > Math.hypot(was.x, was.z)))) note('thrown', m, `dv ${kick.toFixed(1)} up ${(m.vel.y - was.y).toFixed(1)}`)
      slow = Math.hypot(m.pos.x - at.x, m.pos.z - at.z) < 0.03 && m.grounded ? slow + 1 : 0
      if (slow !== 12) continue
      // Stopped. A small change of heading that gets well away means something small was in the way.
      const free = [-0.3, 0.3].map(d => reach(map, m, yaw + d, buttons).far)
      if (Math.max(...free) > 2.5) note('catch', m, `yaw ${yaw.toFixed(2)} frees ${free.map(f => f.toFixed(1))}`)
      let best = 0
      for (let k = 0; k < 8 && best < 1.2; k++) best = Math.max(best, reach(map, m, k * Math.PI / 4, 0).far, reach(map, m, k * Math.PI / 4, Button.Jump, 30).far)
      if (best < 1.2) note('stuck', m, `best ${best.toFixed(1)}`)
    }
  }
  console.log(`${id}: ${walks} walks; ${Object.entries(found).map(([k, v]) => `${k} ${v.length}`).join(', ')}`)
  for (const [k, v] of Object.entries(found)) for (const l of v.slice(0, 12)) console.log(`  ${k} ${l}`)
}
