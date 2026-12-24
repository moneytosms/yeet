// A scripted player that crosses a map on the hook alone: looks where it wants to go, holds E, presses again after landing.
import { TICK_RATE } from '../src/shared/constants.ts'
import { Moved, movePlayer, type Mover } from '../src/shared/movement.ts'
import { rayWorld } from '../src/shared/space.ts'
import { Button, type MapDef, type Vec3 } from '../src/shared/types.ts'
import { input } from './helpers.ts'

export interface Trip {
  /** Reached the goal. Seconds, metres along the ground, and metres a second over the whole trip. */
  there: boolean; seconds: number; metres: number; speed: number
  /** Straight-line metres a second towards the goal. */
  gain: number
  hooks: number
  /** Longest flight without touching anything, metres over the ground, and the longest time under 2 m/s. */
  gap: number; stop: number; top: number; high: number
  path: Vec3[]
}

export function swingTo(map: MapDef, from: Vec3, to: Vec3, o: { hook?: boolean; seconds?: number; log?: boolean } = {}): Trip {
  const p: Mover = { pos: { ...from }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false, hook: null, zip: null, cls: 'trooper' }
  const t: Trip = { there: false, seconds: 0, metres: 0, speed: 0, gain: 0, hooks: 0, gap: 0, stop: 0, top: 0, high: 0, path: [] }
  let slow = 0, left = { ...from }, held = false, n = 0
  const togo = () => Math.hypot(to.x - p.pos.x, to.z - p.pos.z)
  for (; n < (o.seconds ?? 40) * TICK_RATE; n++) {
    if (togo() < 8) { t.there = true; break }
    // Straight there, or round whatever is in the way, as anyone would steer.
    const want = Math.atan2(p.pos.x - to.x, p.pos.z - to.z), chest = { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }
    let yaw = want, best = -Infinity
    for (const turn of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.15, -1.15]) {
      const a = want + turn, room = rayWorld(map, chest, { x: -Math.sin(a), y: 0, z: -Math.cos(a) }, 26), score = room - Math.abs(turn) * 14
      if (score > best) { best = score; yaw = a }
    }
    p.yaw += Math.max(-0.12, Math.min(0.12, Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw))))
    if (n === 0) p.yaw = yaw
    let buttons: number = Button.Sprint
    // Pressed again whenever the last throw is over.
    held = o.hook !== false && (held ? p.hook != null || !p.grounded : (p.hookWait ?? 0) === 0)
    if (held) buttons |= Button.Grapple
    const was = { ...p.pos }, did = movePlayer(p, input({ moveZ: 1, yaw: p.yaw, pitch: 0.15, buttons }), map)
    if (did & Moved.Hook) t.hooks++
    t.metres += Math.hypot(p.pos.x - was.x, p.pos.z - was.z)
    slow = Math.hypot(p.pos.x - was.x, p.pos.y - was.y, p.pos.z - was.z) * TICK_RATE < 2 ? slow + 1 : 0
    t.stop = Math.max(t.stop, slow / TICK_RATE)
    t.top = Math.max(t.top, Math.hypot(p.vel.x, p.vel.y, p.vel.z))
    t.high = Math.max(t.high, p.pos.y - map.heightAt(p.pos.x, p.pos.z))
    if (p.grounded) left = { ...p.pos }
    t.gap = Math.max(t.gap, Math.hypot(p.pos.x - left.x, p.pos.z - left.z))
    t.path.push({ ...p.pos })
    if (o.log && n % 4 === 0) console.log(n, [p.pos.x, p.pos.y, p.pos.z].map(v => v.toFixed(1)).join(' '), 'v', [p.vel.x, p.vel.y, p.vel.z].map(v => v.toFixed(1)).join(' '), p.hook ? `hook ${p.move!.hookMode} ${[p.hook.x, p.hook.y, p.hook.z].map(v => v.toFixed(0))} L${p.move!.hookLen.toFixed(1)}` : '', p.grounded ? 'G' : '')
  }
  t.seconds = n / TICK_RATE
  t.speed = t.metres / t.seconds
  t.gain = (Math.hypot(to.x - from.x, to.z - from.z) - togo()) / t.seconds
  return t
}
export const tell = (t: Trip) => `${t.there ? 'there' : 'NOT there'} in ${t.seconds.toFixed(1)} s, ${t.metres.toFixed(0)} m at ${t.speed.toFixed(1)} m/s (${t.gain.toFixed(1)} towards it), ${t.hooks} throws, longest flight ${t.gap.toFixed(0)} m, stopped ${t.stop.toFixed(2)} s, top ${t.top.toFixed(0)} m/s, ${t.high.toFixed(0)} m up`
