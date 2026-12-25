// Scripted runs that measure how smooth moving is: speed lost, speed jumps in one tick, and what the feet do.
// `npx tsx tests/motion-play.ts` prints the table; tests/motion.test.ts holds the limits.
import { TICK_RATE } from '../src/shared/constants.ts'
import { Moved, movePlayer, type Mover } from '../src/shared/movement.ts'
import { Button, type Box, type Input, type MapDef } from '../src/shared/types.ts'
import { TEST_MAP, input } from './helpers.ts'

export const solid = (x: number, y: number, z: number, w: number, h: number, d: number): Box => ({ min: { x: x - w / 2, y, z: z - d / 2 }, max: { x: x + w / 2, y: y + h, z: z + d / 2 } })
export const field = (o: Partial<MapDef> = {}): MapDef => ({ ...TEST_MAP, radius: 300, heightAt: () => 0, boxes: [], ...o })
export const mover = (x: number, y: number, z: number, o: Partial<Mover> = {}): Mover =>
  ({ pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false, hook: null, zip: null, cls: 'trooper', ...o })

export interface Ride {
  p: Mover; ticks: number
  /** Metres a second over the ground: slowest, and at the end. */
  least: number; last: number
  /** Largest change of velocity in one tick that no launch explains, and of the way really travelled. */
  kick: number; jerk: number
  /** The same as `kick`, only while on the rope. */
  yank: number
  /** Largest change of height in one tick. */
  lift: number
  did: number
}
/** Where the body is drawn: a stair climbed in one go is shown over a few ticks. */
const drawn = (p: Mover) => ({ ...p.pos, y: p.pos.y - (p.move?.rise ?? 0) })
/** Plays an input until `until`. `skip` ticks at the start are not measured. */
export function ride(p: Mover, map: MapDef, i: (n: number, p: Mover) => Partial<Input>, max: number, o: { skip?: number; until?: (p: Mover) => boolean } = {}): Ride {
  const r: Ride = { p, ticks: 0, least: Infinity, last: 0, kick: 0, jerk: 0, yank: 0, lift: 0, did: 0 }
  let air = false
  let went: { x: number; y: number; z: number } | null = null
  for (let n = 0; n < max; n++) {
    const hung = p.hook, pos = drawn(p), vel = { ...p.vel }, did = movePlayer(p, input(i(n, p)), map), now = drawn(p), down = !p.grounded || air === false
    air = !p.grounded
    r.did |= did
    r.ticks++
    const go = { x: (now.x - pos.x) * TICK_RATE, y: (now.y - pos.y) * TICK_RATE, z: (now.z - pos.z) * TICK_RATE }
    if (n >= (o.skip ?? 0)) {
      const flat = Math.hypot(go.x, go.z)
      r.least = Math.min(r.least, flat); r.last = flat
      r.lift = Math.max(r.lift, Math.abs(now.y - pos.y))
      if (!(did & (Moved.Jump | Moved.Pad | Moved.Dash | Moved.Hook))) {
        r.kick = Math.max(r.kick, Math.hypot(p.vel.x - vel.x, down ? p.vel.y - vel.y : 0, p.vel.z - vel.z))
        if (hung && p.hook) r.yank = Math.max(r.yank, Math.hypot(p.vel.x - vel.x, p.vel.y - vel.y, p.vel.z - vel.z))
        if (went) r.jerk = Math.max(r.jerk, Math.hypot(go.x - went.x, down ? go.y - went.y : 0, go.z - went.z))
      }
    }
    went = did & (Moved.Jump | Moved.Pad | Moved.Dash | Moved.Hook) ? null : go
    if (process.env.LOG) console.log(n, [now.x, now.y, now.z].map(v => v.toFixed(2)).join(' '), 'v', [p.vel.x, p.vel.y, p.vel.z].map(v => v.toFixed(1)).join(' '), p.hook ? `hook ${p.move!.hookMode} ${[p.hook.x, p.hook.y, p.hook.z].map(v => v.toFixed(1))} L${p.move!.hookLen.toFixed(1)}` : '', p.grounded ? 'G' : '', p.move!.vault ? 'V' : '')
    if (o.until?.(p)) break
  }
  return r
}

const RUN = { moveZ: 1, buttons: Button.Sprint }
/** Into a wall at an angle, whose face is made of many boxes, some of them standing out by a centimetre. */
export const wall = (turn: number) => ride(mover(0, 0, 0), field({ boxes: Array.from({ length: 60 }, (_, n) => solid(n, 0, -3 + (n % 3 ? 0 : 0.01), 1, 3, 1)) }), () => ({ ...RUN, yaw: -turn }), 90, { skip: 22 })
/** Straight past the corner of a house that is `overlap` metres in the way. */
export const corner = (overlap: number) => ride(mover(0, 0, 0), field({ boxes: [solid(-5 - 0.4 + overlap, 0, -10, 10, 3, 8)] }), () => RUN, 70, { skip: 12, until: p => p.pos.z < -13 })
/** Through a door 1.2 m wide in a thin wall, `off` metres beside its middle. */
export const door = (off: number) => ride(mover(off, 0, 0), field({ boxes: [solid(-5.6, 0, -6, 10, 3, 0.3), solid(5.6, 0, -6, 10, 3, 0.3)] }), () => RUN, 60, { skip: 12, until: p => p.pos.z < -8 })
/** Up twelve steps of 25 cm, 35 cm deep. */
export const stairs = () => ride(mover(0, 0, 0), field({ boxes: Array.from({ length: 12 }, (_, n) => solid(0, 0, -5 - n * 0.35 - 2, 4, 0.25 * (n + 1), 4)) }), () => RUN, 50, { skip: 12, until: p => p.pos.z < -10 })
export const kerb = () => ride(mover(0, 0, 0), field({ boxes: [solid(0, 0, -20, 10, 0.5, 30)] }), () => RUN, 40, { skip: 12 })
/** Pushing into an inside corner. */
export const nook = () => ride(mover(0, 0, 0), field({ boxes: [solid(0, 0, -3, 12, 3, 1), solid(3, 0, 0, 1, 3, 12)] }), () => ({ ...RUN, yaw: -0.7 }), 90, { skip: 45 })
/** A running jump at a ledge. Ticks until standing on it. */
export const ledge = (high: number) => ride(mover(0, 0, 0), field({ boxes: [solid(0, 0, -10, 10, high, 10)] }), (n) => ({ ...RUN, buttons: Button.Sprint | (n > 11 && n < 16 ? Button.Jump : 0) }), 70, { until: p => p.grounded && p.pos.y > high - 0.01 })
/** Down a street, held on the hook the whole way. */
export const street = () => {
  const boxes = Array.from({ length: 14 }, (_, n) => [solid(-14, 0, -16 * n, 10, 18, 12), solid(14, 0, -16 * n - 8, 10, 22, 12)]).flat()
  return ride(mover(0, 0, 6), field({ boxes }), () => ({ moveZ: 1, pitch: 0.15, buttons: Button.Sprint | Button.Grapple }), 330, { skip: 2, until: p => p.pos.z < -190 })
}
/** Falling fast, then hooked. */
export const drop = () => ride(mover(0, 26, 0, { grounded: false, vel: { x: 0, y: -28, z: 0 } }), field({ boxes: [solid(0, 30, -12, 8, 6, 8)] }), () => ({ moveZ: 1, pitch: 0.4, buttons: Button.Grapple }), 45)
/** Pulled up to a roof 12 m high. */
export const zip = () => ride(mover(0, 0, 0), field({ boxes: [solid(0, 0, -20, 20, 12, 12)] }), (n, p) => ({ yaw: 0, pitch: Math.atan2(11.8 - 1.6, 14), buttons: n < 2 && !p.hook ? Button.Grapple : 0 }), 90, { until: p => p.grounded && p.pos.y > 11 })
/** Swinging straight at a tall wall. */
export const smack = () => ride(mover(0, 0, 0), field({ boxes: [solid(0, 0, -34, 40, 40, 4), solid(-9, 0, -16, 6, 24, 6)] }), () => ({ moveZ: 1, pitch: 0.3, buttons: Button.Sprint | Button.Grapple }), 120, { skip: 2 })
/** Slides chained into jumps for thirteen seconds: `timed` presses Slide just before every landing instead of holding it. */
export const hops = (timed: boolean) => ride(mover(0, 0, 0), field({}), (n, p) => ({
  moveZ: 1, buttons: Button.Sprint | (!timed || n === 12 || (n > 14 && (p.grounded || (p.vel.y < 0 && p.pos.y < 0.8))) ? Button.Slide : 0) | (n > 14 && p.sliding ? Button.Jump : 0),
}), 400, { skip: 60 })
export const jump = () => {
  const p = mover(0, 0, 0), map = field()
  let up = 0, down = 0, high = 0, n = 0
  do { const y = p.pos.y; movePlayer(p, input({ buttons: n++ ? 0 : Button.Jump }), map); if (p.pos.y > y) up++; else down++; high = Math.max(high, p.pos.y) } while (!p.grounded)
  return { up, down, high }
}

if (process.argv[1]?.endsWith('motion-play.ts')) {
  const only = process.argv[2]
  if (only) { const [k, ...a] = only.split(':'), all: Record<string, (n: number) => Ride> = { ledge, corner, street, zip, smack, drop, door, wall }; all[k](Number(a[0])); process.exit() }
  const say = (name: string, r: Ride) => console.log(`${name.padEnd(22)} ${String(r.ticks).padStart(4)} ticks  slowest ${r.least.toFixed(1).padStart(5)}  end ${r.last.toFixed(1).padStart(5)}  kick ${r.kick.toFixed(1).padStart(5)}  yank ${r.yank.toFixed(1).padStart(5)}  jerk ${r.jerk.toFixed(1).padStart(5)}  lift ${r.lift.toFixed(2)}  at ${[r.p.pos.x, r.p.pos.y, r.p.pos.z].map(v => v.toFixed(1)).join(' ')}`)
  for (const t of [0.4, 0.8, 1.2]) say(`wall ${t} rad`, wall(t))
  for (const o of [0.05, 0.15, 0.25, 0.35]) say(`corner ${o}`, corner(o))
  for (const o of [0, 0.25, 0.4]) say(`door ${o} off`, door(o))
  say('stairs', stairs()); say('kerb', kerb()); say('nook', nook())
  for (const h of [1, 1.3, 1.5]) say(`ledge ${h}`, ledge(h))
  say('street swing', street()); say('fall into rope', drop()); say('zip to roof', zip()); say('swing at wall', smack()); say('slide hops held', hops(false)); say('slide hops timed', hops(true))
  console.log('jump', jump())
}
