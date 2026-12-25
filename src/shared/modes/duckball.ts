// Duck ball: two teams, a giant rubber duck (~4 m across), goals at both ends, first to 5 in 5 minutes.
// Everything pushes the duck: running into it a little, shots a little, explosions & air cannon a lot, buggies hardest.
import { BUGGY, CLASSES, DT, goalOf, PLAYER, TICK_RATE } from '../constants.ts'
import { damage, launch } from '../combat.ts'
import { BALL_RADIUS, CORNER_RADIUS, getPitch, GOAL_DEPTH, pitchForward, pitchRight, type Pitch } from '../pitches.ts'
import type { MovingPlayer, World } from '../sim.ts'
import { boxesNear, canSee } from '../space.ts'
import type { GameEvent, Goal, Player, Team, Vec3 } from '../types.ts'
import { resetVehicle } from '../vehicles.ts'
import type { ModeRules } from './index.ts'

const GRAVITY = 18
const BOUNCE_KEEP = 0.68
const WALL_KEEP = 0.78
const AIR_DRAG = 0.18
const GROUND_DRAG = 0.44
const WATER_DRAG = 1.6
const MAX_SPEED = 42
const SUBSTEPS = 2

const STUCK_TICKS = Math.round(3.5 * TICK_RATE)
const RESET_PAUSE_TICKS = Math.round(2.5 * TICK_RATE)
const PARACHUTE_HEIGHT = 18
const PARACHUTE_FALL = 9
const SQUEAK_GAP_TICKS = 4
const TOUCH_GAP_TICKS = 4
const BLOW_CONE = Math.cos(0.42)
const BEND_MAX = (15 * Math.PI) / 180

/** Gently bends horizontal velocity up to 15 degrees towards the goal the pusher attacks (never bends clears backwards). */
function bendTowardsGoal(s: DuckballState, by: Player | undefined | null, pitch: Pitch) {
  if (!by || by.team === 0) return
  const target = pitch.goals[by.team - 1].pos
  const sp = Math.hypot(s.vel.x, s.vel.z)
  if (sp < 2) return
  const tx = target.x - s.pos.x, tz = target.z - s.pos.z
  const tl = Math.hypot(tx, tz)
  if (tl < 1) return
  const vx = s.vel.x / sp, vz = s.vel.z / sp
  const gx = tx / tl, gz = tz / tl
  // Only bend shots/dribbles already aimed generally forward toward the attacking goal.
  if (vx * gx + vz * gz < 0.35) return
  const cur = Math.atan2(vz, vx)
  const want = Math.atan2(gz, gx)
  let diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur))
  diff = Math.max(-BEND_MAX, Math.min(BEND_MAX, diff))
  const next = cur + diff
  s.vel.x = Math.cos(next) * sp
  s.vel.z = Math.sin(next) * sp
}

export interface DuckballState {
  pos: Vec3
  vel: Vec3
  /** Last player who pushed the duck, for goal credit. */
  lastBy: number | null
  /** Tick the ball was last touched by a player, vehicle, shot or explosion. */
  lastTouchTick: number
  /** True once someone has touched the duck since the last kick-off. */
  touched: boolean
  /** True while floating down to the middle on a parachute. */
  parachute: boolean
  /** Ticks the ball has been out of play or still in a corner/pocket. */
  stuckTicks: number
  /** Last anchor position for detecting pinched/wiggling balls that stay put. */
  stillPos: Vec3
  /** Tick the ball resets to center after a goal celebration. 0 when playing. */
  resetAt: number
  /** Last tick a squeak bounce event fired. */
  squeakAt: number
  /** Per-player tick until they can kick/bump the ball again. */
  touchCool: Record<number, number>
  /** Per-vehicle tick until it can ram the ball again. */
  ramCool: Record<number, number>
}

const speedOf = (v: Vec3) => Math.hypot(v.x, v.y, v.z)

function clampSpeed(v: Vec3) {
  const sp = speedOf(v)
  if (sp > MAX_SPEED) {
    const k = MAX_SPEED / sp
    v.x *= k; v.y *= k; v.z *= k
  }
}

function squeak(w: World, ev: GameEvent[], s: DuckballState, impact: number) {
  if (impact < 2.2 || w.tick - s.squeakAt < SQUEAK_GAP_TICKS) return
  s.squeakAt = w.tick
  const power = Math.max(0.1, Math.min(1, impact / 22))
  ev.push({ t: 'bounce', pos: { ...s.pos }, power })
}

/** Drop the duck to the middle on a parachute (or softly for kick-off). */
function dropCenter(w: World, s: DuckballState, pitch: Pitch, high: boolean) {
  const dropY = pitch.center.y + (high ? PARACHUTE_HEIGHT : BALL_RADIUS + 0.4)
  s.pos = { x: pitch.center.x, y: dropY, z: pitch.center.z }
  s.vel = { x: 0, y: high ? -PARACHUTE_FALL : 0, z: 0 }
  s.parachute = high
  s.touched = false
  s.stuckTicks = 0
  s.stillPos = { ...s.pos }
  s.lastBy = null
  s.lastTouchTick = w.tick
}

/** Reset players and buggies to their pitch kick-off spots after a goal. */
function kickoffReset(w: World, pitch: Pitch) {
  for (const v of w.vehicles) resetVehicle(w, v)
  let t1 = 0, t2 = 0
  const s1 = pitch.spawns.filter(sp => sp.team === 1)
  const s2 = pitch.spawns.filter(sp => sp.team === 2)
  for (const p of w.players) {
    p.vehicle = null; p.seat = 0
    if (!p.alive) continue
    const list = p.team === 2 ? s2 : s1
    const idx = p.team === 2 ? t2++ : t1++
    const spot = list[idx % list.length]
    p.pos = { ...spot.pos, y: Math.max(spot.pos.y, w.map.heightAt(spot.pos.x, spot.pos.z)) }
    p.vel = { x: 0, y: 0, z: 0 }
    p.yaw = spot.yaw; p.pitch = 0
    p.grounded = true; p.sliding = false
    p.hook = null; p.zip = null
    ;(p as MovingPlayer).move = undefined
    w.tracks.players.delete(p.id)
  }
}

function publish(w: World, s: DuckballState, pitch: Pitch) {
  w.objective = {
    ball: {
      pos: { ...s.pos },
      vel: { ...s.vel },
      radius: BALL_RADIUS,
      goals: [
        { pos: { ...pitch.goals[0].pos }, yaw: pitch.goals[0].yaw, width: pitch.goals[0].width, height: pitch.goals[0].height },
        { pos: { ...pitch.goals[1].pos }, yaw: pitch.goals[1].yaw, width: pitch.goals[1].width, height: pitch.goals[1].height },
      ],
    },
  }
}

/** Local goal coordinates: depth > 0 means behind the goal line (inside the net). */
function goalCoords(pos: Vec3, g: Goal) {
  const out = pitchForward(g.yaw), right = pitchRight(g.yaw)
  const dx = pos.x - g.pos.x, dz = pos.z - g.pos.z
  return {
    out, right,
    depth: -(dx * out.x + dz * out.z),
    across: dx * right.x + dz * right.z,
    up: pos.y - g.pos.y,
  }
}

/** Bounce off goalposts, crossbar and nets. Returns scoring team (1 or 2) if ball crosses inside. */
function checkGoals(w: World, ev: GameEvent[], s: DuckballState, pitch: Pitch, allowScore: boolean): Team {
  const R = BALL_RADIUS
  for (let i = 0; i < 2; i++) {
    const g = pitch.goals[i]
    const c = goalCoords(s.pos, g)
    const halfW = g.width / 2
    if (Math.abs(c.depth) > GOAL_DEPTH + R + 3 || Math.abs(c.across) > halfW + R + 2) continue

    // Posts (two vertical cylinders at depth = 0, across = +-halfW, height 0..g.height).
    if (c.up >= -R && c.up <= g.height + R * 0.5) {
      for (const side of [-1, 1]) {
        const px = g.pos.x + c.right.x * side * halfW
        const pz = g.pos.z + c.right.z * side * halfW
        const dx = s.pos.x - px, dz = s.pos.z - pz, d = Math.hypot(dx, dz)
        const minD = R + 0.25
        if (d > 1e-5 && d < minD) {
          const nx = dx / d, nz = dz / d
          s.pos.x = px + nx * minD; s.pos.z = pz + nz * minD
          const vn = s.vel.x * nx + s.vel.z * nz
          if (vn < 0) {
            s.vel.x -= nx * vn * 1.55
            s.vel.z -= nz * vn * 1.55
            squeak(w, ev, s, -vn)
          }
        }
      }
    }

    // Crossbar (horizontal bar at depth = 0, y = g.height, across in [-halfW, halfW]).
    if (Math.abs(c.across) <= halfW + 0.2) {
      const distBar = Math.hypot(c.depth, c.up - g.height)
      const minD = R + 0.25
      if (distBar > 1e-5 && distBar < minD) {
        const nDepth = c.depth / distBar, nUp = (c.up - g.height) / distBar
        const nx = -c.out.x * nDepth, ny = nUp, nz = -c.out.z * nDepth
        s.pos.x += nx * (minD - distBar)
        s.pos.y += ny * (minD - distBar)
        s.pos.z += nz * (minD - distBar)
        const vn = s.vel.x * nx + s.vel.y * ny + s.vel.z * nz
        if (vn < 0) {
          s.vel.x -= nx * vn * (1 + WALL_KEEP)
          s.vel.y -= ny * vn * (1 + WALL_KEEP)
          s.vel.z -= nz * vn * (1 + WALL_KEEP)
          squeak(w, ev, s, -vn)
        }
      }
    }

    // Back & side net walls when behind the goal line.
    if (c.depth > 0 && c.up < g.height && Math.abs(c.across) < halfW + R) {
      const backDepth = GOAL_DEPTH - R * 0.5
      if (c.depth > backDepth) {
        const push = c.depth - backDepth
        s.pos.x += c.out.x * push; s.pos.z += c.out.z * push
        const vn = -(s.vel.x * c.out.x + s.vel.z * c.out.z)
        if (vn > 0) {
          s.vel.x += c.out.x * vn * 1.35
          s.vel.z += c.out.z * vn * 1.35
        }
      }
      if (Math.abs(c.across) > halfW - R * 0.55) {
        const side = Math.sign(c.across)
        const push = Math.abs(c.across) - (halfW - R * 0.55)
        s.pos.x -= c.right.x * side * push; s.pos.z -= c.right.z * side * push
        const vn = s.vel.x * c.right.x * side + s.vel.z * c.right.z * side
        if (vn > 0) {
          s.vel.x -= c.right.x * side * vn * 1.35
          s.vel.z -= c.right.z * side * vn * 1.35
        }
      }
      // Score check: goals[0] is where team 1 scores, goals[1] is where team 2 scores.
      if (allowScore && c.depth >= 0 && Math.abs(c.across) <= halfW - 0.15 && c.up >= -R * 0.6 && c.up <= g.height + 0.1) {
        return (i + 1) as Team
      }
    }
  }
  return 0
}

/** Ray-sphere intersection distance, or Infinity on miss. */
function raySphere(o: Vec3, d: Vec3, c: Vec3, r: number): number {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z
  const b = ox * d.x + oy * d.y + oz * d.z
  const cc = ox * ox + oy * oy + oz * oz - r * r
  const disc = b * b - cc
  if (disc < 0) return Infinity
  const t = -b - Math.sqrt(disc)
  return t >= 0 ? t : cc <= 0 ? 0 : Infinity
}

/** Collide sphere against nearby solid map boxes. */
function collideBoxes(w: World, ev: GameEvent[], s: DuckballState) {
  const R = BALL_RADIUS, p = s.pos, v = s.vel
  for (const bi of boxesNear(w.map, p.x, p.z)) {
    const b = w.map.boxes[bi]
    const cx = Math.max(b.min.x, Math.min(b.max.x, p.x))
    const cy = Math.max(b.min.y, Math.min(b.max.y, p.y))
    const cz = Math.max(b.min.z, Math.min(b.max.z, p.z))
    const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz
    const d2 = dx * dx + dy * dy + dz * dz
    if (d2 >= R * R) continue
    let nx: number, ny: number, nz: number, pen: number
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2)
      nx = dx / d; ny = dy / d; nz = dz / d
      pen = R - d
    } else {
      // Sphere center inside box: push out through closest face.
      const faces: [number, number, number, number][] = [
        [p.x - b.min.x, -1, 0, 0], [b.max.x - p.x, 1, 0, 0],
        [p.y - b.min.y, 0, -1, 0], [b.max.y - p.y, 0, 1, 0],
        [p.z - b.min.z, 0, 0, -1], [b.max.z - p.z, 0, 0, 1],
      ]
      const best = faces.reduce((a, f) => (f[0] < a[0] ? f : a))
      nx = best[1]; ny = best[2]; nz = best[3]; pen = best[0] + R
    }
    p.x += nx * pen; p.y += ny * pen; p.z += nz * pen
    const vn = v.x * nx + v.y * ny + v.z * nz
    if (vn < 0) {
      const rest = ny > 0.6 ? BOUNCE_KEEP : WALL_KEEP
      v.x -= nx * vn * (1 + rest)
      v.y -= ny * vn * (1 + rest)
      v.z -= nz * vn * (1 + rest)
      squeak(w, ev, s, -vn)
    }
  }
}

/** Bounce the ball cleanly off the closed inflatable rounded-rectangle perimeter (open at goal mouths). */
function containInPitch(w: World, ev: GameEvent[], s: DuckballState, pitch: Pitch) {
  const R = BALL_RADIUS
  const f = pitchForward(pitch.yaw), r = pitchRight(pitch.yaw)
  const hx = pitch.length / 2, hz = pitch.width / 2
  const cr = Math.min(CORNER_RADIUS, hx * 0.4, hz * 0.4)
  const dx = s.pos.x - pitch.center.x, dz = s.pos.z - pitch.center.z
  const u = dx * f.x + dz * f.z
  const v = dx * r.x + dz * r.z

  // Inside the goal opening (across & height): let the ball pass through into the net.
  const gH = pitch.goals[0].height, halfGW = pitch.goals[0].width / 2
  const goalY = u >= 0 ? pitch.goals[0].pos.y : pitch.goals[1].pos.y
  const inMouth = Math.abs(v) < halfGW - R * 0.2 && s.pos.y - goalY < gH - R * 0.1

  // Rounded-rect interior bounds (center of ball must stay within hx - R, hz - R unless in goal mouth).
  const innerX = hx - cr, innerZ = hz - cr
  const maxCorner = cr - R
  const au = Math.abs(u), av = Math.abs(v)
  let nu = 0, nv = 0, pen = 0

  if (au > innerX && av > innerZ) {
    // Rounded corner quarter-circle: pull ball inside arc so corners funnel smoothly toward goal!
    const cu = au - innerX, cv = av - innerZ
    const d = Math.hypot(cu, cv)
    if (d > maxCorner) {
      nu = -(Math.sign(u) * cu) / d
      nv = -(Math.sign(v) * cv) / d
      pen = d - maxCorner
    }
  } else if (av > hz - R) {
    // Side wall
    nv = -Math.sign(v)
    pen = av - (hz - R)
  } else if (!inMouth && au > hx - R && au < hx + R) {
    // End wall beside the goalposts (keeps misses bouncing back in front of the goal!).
    nu = -Math.sign(u)
    pen = au - (hx - R)
  } else if (au > hx + GOAL_DEPTH + 1) {
    // Failsafe back boundary if somehow behind the net.
    nu = -Math.sign(u)
    pen = au - (hx + GOAL_DEPTH + 1)
  }

  if (pen <= 0) return
  const nx = f.x * nu + r.x * nv
  const nz = f.z * nu + r.z * nv
  s.pos.x += nx * pen
  s.pos.z += nz * pen
  const vn = s.vel.x * nx + s.vel.z * nz
  if (vn < 0) {
    const rest = 0.78
    s.vel.x -= nx * vn * (1 + rest)
    s.vel.z -= nz * vn * (1 + rest)
    // Gentle inward pop off corners/end walls to keep play moving fast.
    if (nu !== 0 || (au > innerX && av > innerZ)) s.vel.y = Math.max(s.vel.y, 1.5)
    squeak(w, ev, s, -vn)
  }
}

/** True when ball is lost way above the arena or in lava. */
function isOutOfPlay(w: World, s: DuckballState, pitch: Pitch): boolean {
  if (s.pos.y > pitch.center.y + 42 || s.pos.y < w.map.waterY - 6) return true
  if (w.map.lava.some(l => Math.hypot(s.pos.x - l.pos.x, s.pos.z - l.pos.z) < l.radius + BALL_RADIUS)) return true
  return false
}

/** True when ball is sitting nearly still (in a corner, wedged against a box, or stranded in water/nowhere). */
function isStuckInCorner(w: World, s: DuckballState, _pitch: Pitch): boolean {
  if (s.parachute || s.resetAt > 0) return false
  const sp = speedOf(s.vel)
  if (sp >= 1.1) return false
  // Stranded in deep water even if nobody touched it recently.
  if (w.map.heightAt(s.pos.x, s.pos.z) < w.map.waterY - 1.0) return true
  if (!s.touched) return false
  return true
}

/** Player-vs-ball and buggy-vs-ball interactions. */
function interactEntities(w: World, ev: GameEvent[], s: DuckballState, pitch: Pitch) {
  const R = BALL_RADIUS
  const ballSp = speedOf(s.vel)

  // Buggies smash the duck hardest!
  for (const v of w.vehicles) {
    if (!v.alive || w.tick < (s.ramCool[v.id] ?? 0)) continue
    const dx = s.pos.x - v.pos.x, dy = s.pos.y - (v.pos.y + 0.8), dz = s.pos.z - v.pos.z
    const dXZ = Math.hypot(dx, dz)
    const minD = R + BUGGY.radius
    if (dXZ >= minD || Math.abs(dy) > R + BUGGY.height * 0.8) continue
    const nx = dXZ > 1e-4 ? dx / dXZ : -Math.sin(v.yaw)
    const nz = dXZ > 1e-4 ? dz / dXZ : -Math.cos(v.yaw)
    const vSp = Math.hypot(v.vel.x, v.vel.z)
    const vhx = vSp > 0.5 ? v.vel.x / vSp : -Math.sin(v.yaw)
    const vhz = vSp > 0.5 ? v.vel.z / vSp : -Math.cos(v.yaw)
    let bx = nx * 0.55 + vhx * 0.45, bz = nz * 0.55 + vhz * 0.45
    const bLen = Math.hypot(bx, bz) || 1
    bx /= bLen; bz /= bLen
    const power = Math.max(18, vSp * 1.7 + 12)
    s.vel.x = bx * power
    s.vel.z = bz * power
    s.vel.y = Math.max(s.vel.y, Math.min(7.5, 3.2 + vSp * 0.2))
    clampSpeed(s.vel)
    s.pos.x = v.pos.x + nx * (minD + 0.15)
    s.pos.z = v.pos.z + nz * (minD + 0.15)
    s.touched = true
    s.lastTouchTick = w.tick
    s.parachute = false
    const driver = w.players.find(p => p.id === v.seats[0])
    if (driver) s.lastBy = driver.id
    bendTowardsGoal(s, driver, pitch)
    v.vel.x *= 0.62; v.vel.z *= 0.62
    s.ramCool[v.id] = w.tick + 6
    squeak(w, ev, s, power)
  }

  // Players running into the duck push & kick it along; fast duck flings players.
  for (const p of w.players) {
    if (!p.alive || p.vehicle !== null) continue
    const dx = s.pos.x - p.pos.x, dz = s.pos.z - p.pos.z
    const dy = s.pos.y - (p.pos.y + PLAYER.height * 0.5)
    const dXZ = Math.hypot(dx, dz)
    const minD = R + PLAYER.radius
    if (dXZ >= minD || Math.abs(dy) > R + PLAYER.height * 0.6) continue
    const nx = dXZ > 1e-4 ? dx / dXZ : -Math.sin(p.yaw)
    const nz = dXZ > 1e-4 ? dz / dXZ : -Math.cos(p.yaw)
    const pushOut = minD - dXZ
    p.pos.x -= nx * pushOut * 0.75
    p.pos.z -= nz * pushOut * 0.75
    if (w.tick < (s.touchCool[p.id] ?? 0)) continue

    if (ballSp > 19 && s.lastBy !== p.id) {
      const last = w.players.find(q => q.id === s.lastBy) ?? null
      launch(w, p, s.vel.x * 0.55, 6.5, s.vel.z * 0.55, last)
      damage(w, ev, p, last, 35, 'ball')
      s.touchCool[p.id] = w.tick + 12
      squeak(w, ev, s, ballSp)
      continue
    }

    const pSp = Math.hypot(p.vel.x, p.vel.z)
    const sprinting = pSp > 7.4
    // Steady dribble push when walking, punchier when sprinting, big kick when sliding!
    const kick = p.sliding ? Math.max(18, pSp * 1.45 + 6) : sprinting ? Math.max(12.5, pSp * 1.2 + 3.5) : Math.max(7.2, pSp * 1.05 + 2.8)
    const rx = pSp > 0.8 ? p.vel.x / pSp : nx, rz = pSp > 0.8 ? p.vel.z / pSp : nz
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw)
    let kx = nx * 0.28 + rx * 0.52 + fx * 0.2, kz = nz * 0.28 + rz * 0.52 + fz * 0.2
    const kLen = Math.hypot(kx, kz) || 1
    kx /= kLen; kz /= kLen
    const keep = p.sliding ? 0.2 : 0.45
    s.vel.x = s.vel.x * keep + kx * kick * (1 - keep * 0.35)
    s.vel.z = s.vel.z * keep + kz * kick * (1 - keep * 0.35)
    s.vel.y = Math.max(s.vel.y, p.sliding ? 4.4 : sprinting ? 2.6 : 1.4)
    bendTowardsGoal(s, p, pitch)
    clampSpeed(s.vel)
    s.touched = true
    s.lastTouchTick = w.tick
    s.parachute = false
    s.lastBy = p.id
    s.touchCool[p.id] = w.tick + (p.sliding ? 8 : TOUCH_GAP_TICKS)
    squeak(w, ev, s, kick)
  }
}

export const duckball: ModeRules = {
  respawns: true,
  respawnSeconds: 2,
  gunPickups: false,
  endless: true,
  guns: (_w, p) => [CLASSES[p.cls].guns[0], 'blower'],
  spawns: w => getPitch(w.map, w.swapped).spawns,
  vehicleSpawns: w => getPitch(w.map, w.swapped).vehicleSpawns,

  start(w) {
    const pitch = getPitch(w.map, w.swapped)
    const s: DuckballState = {
      pos: { x: pitch.center.x, y: pitch.center.y + BALL_RADIUS + 0.2, z: pitch.center.z },
      vel: { x: 0, y: 0, z: 0 },
      lastBy: null,
      lastTouchTick: w.tick,
      touched: false,
      parachute: false,
      stuckTicks: 0,
      stillPos: { x: pitch.center.x, y: pitch.center.y + BALL_RADIUS + 0.2, z: pitch.center.z },
      resetAt: 0,
      squeakAt: -999,
      touchCool: {},
      ramCool: {},
    }
    w.modeState.duckball = s
    publish(w, s, pitch)
  },

  push(w, ev, by, from, dir, reach, power, wide) {
    const s = w.modeState.duckball
    if (!s || w.phase !== 'playing') return
    const pitch = getPitch(w.map, w.swapped)
    const R = BALL_RADIUS

    // Explosion: dir === null (rocket, duck bomb, party bomb). Sends the duck half the pitch!
    if (dir === null) {
      const dx = s.pos.x - from.x, dy = s.pos.y - from.y, dz = s.pos.z - from.z
      const d = Math.hypot(dx, dy, dz)
      const near = 1 - Math.max(0, d - R) / Math.max(0.1, reach)
      if (near <= 0 || !canSee(w.map, from, s.pos)) return
      const len = d || 1
      const impulse = Math.max(16, power * 1.1) * (0.45 + 0.55 * near)
      s.vel.x += (dx / len) * impulse
      s.vel.y += Math.max(0.32, Math.min(0.6, dy / len)) * impulse
      s.vel.z += (dz / len) * impulse
      bendTowardsGoal(s, by, pitch)
      clampSpeed(s.vel)
      s.touched = true; s.lastTouchTick = w.tick; s.parachute = false
      if (by) s.lastBy = by.id
      squeak(w, ev, s, impulse)
      return
    }

    // Air cannon cone shove: sends the duck half the pitch with gentle goal bend!
    if (by && wide) {
      const dx = s.pos.x - from.x, dy = s.pos.y - from.y, dz = s.pos.z - from.z
      const d = Math.hypot(dx, dy, dz)
      const surf = Math.max(0, d - R)
      if (surf > reach) return
      const len = d || 1
      if (surf > 2.0 && (dx * dir.x + dy * dir.y + dz * dir.z) / len < BLOW_CONE) return
      if (!canSee(w.map, from, s.pos)) return
      const falloff = 1 - 0.45 * (surf / reach)
      const impulse = power * 1.05 * falloff
      s.vel.x = s.vel.x * 0.25 + dir.x * impulse
      s.vel.y = Math.max(s.vel.y * 0.4, Math.max(0.12, Math.min(0.38, dir.y + 0.1)) * impulse)
      s.vel.z = s.vel.z * 0.25 + dir.z * impulse
      bendTowardsGoal(s, by, pitch)
      clampSpeed(s.vel)
      s.touched = true; s.lastTouchTick = w.tick; s.parachute = false
      s.lastBy = by.id
      squeak(w, ev, s, impulse)
      return
    }

    // Gun shot ray-sphere hit: pushes the duck a little.
    const t = raySphere(from, dir, s.pos, R)
    if (t === Infinity || t > reach) return
    const impulse = Math.min(9, Math.max(1.2, power * 0.1 + 1.0))
    s.vel.x += dir.x * impulse
    s.vel.y += Math.max(0.14, dir.y + 0.12) * impulse
    s.vel.z += dir.z * impulse
    bendTowardsGoal(s, by, pitch)
    clampSpeed(s.vel)
    s.touched = true; s.lastTouchTick = w.tick; s.parachute = false
    if (by) s.lastBy = by.id
    squeak(w, ev, s, impulse * 1.8)
  },

  tick(w, ev) {
    const s = w.modeState.duckball
    if (!s) return
    const pitch = getPitch(w.map, w.swapped)

    if (s.resetAt > 0) {
      if (w.tick >= s.resetAt) {
        s.resetAt = 0
        dropCenter(w, s, pitch, false)
        kickoffReset(w, pitch)
        ev.push({ t: 'objective', text: 'Kick-off', team: 0 })
      } else {
        s.vel.y -= GRAVITY * DT
        s.vel.x *= 0.92; s.vel.z *= 0.92
        s.pos.x += s.vel.x * DT; s.pos.y += s.vel.y * DT; s.pos.z += s.vel.z * DT
        const groundY = w.map.heightAt(s.pos.x, s.pos.z)
        if (s.pos.y - BALL_RADIUS < groundY) { s.pos.y = groundY + BALL_RADIUS; s.vel.y = Math.max(0, -s.vel.y * 0.35) }
        checkGoals(w, ev, s, pitch, false)
      }
      publish(w, s, pitch)
      return
    }

    const grav = GRAVITY * (w.chaos?.kind === 'moon' ? PLAYER.moon : 1)
    const subDt = DT / SUBSTEPS
    let scored: Team = 0

    for (let k = 0; k < SUBSTEPS; k++) {
      const groundY = w.map.heightAt(s.pos.x, s.pos.z)
      const inWater = s.pos.y - BALL_RADIUS < w.map.waterY && groundY < w.map.waterY
      const grounded = s.pos.y - BALL_RADIUS <= groundY + 0.12

      if (s.parachute) {
        s.vel.x *= 0.98; s.vel.z *= 0.98
        s.vel.y = Math.max(-PARACHUTE_FALL, s.vel.y - grav * 0.4 * subDt)
      } else if (inWater) {
        const depth = Math.min(BALL_RADIUS * 1.4, w.map.waterY - (s.pos.y - BALL_RADIUS))
        s.vel.y += (depth * 26 - grav) * subDt
        const damp = Math.max(0, 1 - WATER_DRAG * subDt)
        s.vel.x *= damp; s.vel.y *= damp; s.vel.z *= damp
      } else {
        s.vel.y -= grav * subDt
        const drag = Math.max(0, 1 - (grounded ? GROUND_DRAG : AIR_DRAG) * subDt)
        s.vel.x *= drag; s.vel.z *= drag
      }

      s.pos.x += s.vel.x * subDt
      s.pos.y += s.vel.y * subDt
      s.pos.z += s.vel.z * subDt

      // Terrain collision & rolling down slopes.
      const h = w.map.heightAt(s.pos.x, s.pos.z)
      if (s.pos.y - BALL_RADIUS < h) {
        const hx = w.map.heightAt(s.pos.x - 0.5, s.pos.z) - w.map.heightAt(s.pos.x + 0.5, s.pos.z)
        const hz = w.map.heightAt(s.pos.x, s.pos.z - 0.5) - w.map.heightAt(s.pos.x, s.pos.z + 0.5)
        const len = Math.hypot(hx, 1, hz)
        const nx = hx / len, ny = 1 / len, nz = hz / len
        s.pos.y = h + BALL_RADIUS
        if (s.parachute) s.parachute = false
        const vn = s.vel.x * nx + s.vel.y * ny + s.vel.z * nz
        if (vn < 0) {
          const rest = -vn > 3.2 ? BOUNCE_KEEP : 0
          s.vel.x -= nx * vn * (1 + rest)
          s.vel.y -= ny * vn * (1 + rest)
          s.vel.z -= nz * vn * (1 + rest)
          squeak(w, ev, s, -vn)
        }
        const slopeAcc = grav * 0.9
        s.vel.x += nx * slopeAcc * subDt
        s.vel.z += nz * slopeAcc * subDt
      }

      collideBoxes(w, ev, s)
      containInPitch(w, ev, s, pitch)
      if (!scored) scored = checkGoals(w, ev, s, pitch, true)
    }

    interactEntities(w, ev, s, pitch)
    clampSpeed(s.vel)

    if (scored) {
      w.teamScores[scored]++
      const scorer = w.players.find(p => p.id === s.lastBy)
      if (scorer && scorer.team === scored) scorer.score++
      s.resetAt = w.tick + RESET_PAUSE_TICKS
      s.stuckTicks = 0
      ev.push({ t: 'goal', team: scored, by: s.lastBy, pos: { ...s.pos } })
      ev.push({ t: 'objective', text: `Team ${scored} scores!`, team: scored })
      publish(w, s, pitch)
      return
    }

    // Never stuck: return to center by parachute if out of play, still, or untouched past 7 s.
    const moved = Math.hypot(s.pos.x - s.stillPos.x, s.pos.y - s.stillPos.y, s.pos.z - s.stillPos.z)
    const anchored = !s.parachute && s.resetAt === 0 && (s.touched || w.map.heightAt(s.pos.x, s.pos.z) < w.map.waterY - 1.0) && moved < 1.1
    const stale = !s.parachute && s.resetAt === 0 && (w.tick - s.lastTouchTick) >= Math.round(7.2 * TICK_RATE)
    if (isOutOfPlay(w, s, pitch) || isStuckInCorner(w, s, pitch) || anchored || stale) {
      if (stale || ++s.stuckTicks >= STUCK_TICKS) {
        dropCenter(w, s, pitch, true)
        ev.push({ t: 'objective', text: 'Duck returned to center', team: 0 })
      }
    } else {
      s.stuckTicks = 0
      s.stillPos = { ...s.pos }
    }

    publish(w, s, pitch)
  },

  onKill() {},
  finished: w => Math.max(w.teamScores[1], w.teamScores[2]) >= goalOf('duckball', w.length).target,
  winner({ teamScores: [, a, b] }) { return a === b ? null : { team: a > b ? 1 : 2 } },
}
