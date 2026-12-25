import { describe, expect, test } from 'vitest'
import { performance } from 'node:perf_hooks'
import { Button } from '../src/shared/types.ts'
import { MODES, TICK_RATE } from '../src/shared/constants.ts'
import { getMap, READY } from '../src/shared/maps.ts'
import { damage, explode } from '../src/shared/combat.ts'
import { BALL_RADIUS, findPitch, getPitch, pitchForward, validatePitch } from '../src/shared/pitches.ts'
import { addPlayer, createWorld, snapshot } from '../src/shared/sim.ts'
import { play } from './bots-play.ts'
import { aimAt, only, put, run } from './helpers.ts'
import { flatMap, world } from './modes-helpers.ts'

describe('Duck ball pitches', () => {
  test('finds and validates a playable pitch on every ready map', () => {
    for (const id of READY) {
      const map = getMap(id)
      const pitch = getPitch(map)
      expect(() => validatePitch(map, pitch)).not.toThrow()
      expect(pitch.goals).toHaveLength(2)
      expect(pitch.spawns.filter(s => s.team === 1)).toHaveLength(4)
      expect(pitch.spawns.filter(s => s.team === 2)).toHaveLength(4)
      expect(pitch.vehicleSpawns).toHaveLength(4)
      // Each goal yaw must point back onto the pitch towards center.
      for (const g of pitch.goals) {
        const out = pitchForward(g.yaw)
        const dot = out.x * (pitch.center.x - g.pos.x) + out.z * (pitch.center.z - g.pos.z)
        expect(dot).toBeGreaterThan(0)
        expect(g.width).toBe(14)
        expect(g.height).toBe(7)
      }
      console.log(
        `pitch ${id}: center (${pitch.center.x.toFixed(1)}, ${pitch.center.z.toFixed(1)}) yaw=${Math.round(pitch.yaw * 180 / Math.PI)}° `
        + `size=${pitch.length.toFixed(0)}x${pitch.width.toFixed(0)} y=[${pitch.stats.minY.toFixed(1)},${pitch.stats.maxY.toFixed(1)}] `
        + `wet=${Math.round(pitch.stats.wetShare * 100)}% deep=${Math.round(pitch.stats.deepShare * 100)}% blk=${Math.round(pitch.stats.blockedShare * 100)}%`,
      )
    }
  })

  test('validatePitch fails loudly when a pitch becomes blocked', () => {
    const map = flatMap()
    const pitch = findPitch(map)
    const g = pitch.goals[0]
    const blocked = {
      ...map,
      boxes: [{ min: { x: g.pos.x - 4, y: g.pos.y, z: g.pos.z - 4 }, max: { x: g.pos.x + 4, y: g.pos.y + 8, z: g.pos.z + 4 } }],
    }
    expect(() => validatePitch(blocked, pitch)).toThrow(/blocked/i)
  })
})

describe('Duck ball rules & physics', () => {
  test('everyone spawns with air cannon as second gun, no ground guns, 4-min match, and respawns in 2 s', () => {
    const { w, p: [a] } = world('duckball', [1, 2])
    expect(a.ammo.blower).toBeDefined()
    expect(Object.keys(a.ammo)).toHaveLength(2)
    expect(w.vehicles).toHaveLength(4)
    expect(MODES.duckball.seconds).toBe(240)
    expect(w.pickups.every(k => k.kind === 'health' || !k.available)).toBe(true)
    damage(w, [], a, null, 1000, 'fall')
    expect(a.alive).toBe(false)
    run(w, 2 * TICK_RATE - 1)
    expect(a.alive).toBe(false)
    run(w, 1)
    expect(a.alive).toBe(true)
  })

  test('running into, shooting, blowing, exploding and ramming all push the duck in order', () => {
    const { w, p: [a] } = world('duckball', [1, 2])
    const s = w.modeState.duckball!
    const pitch = getPitch(w.map)

    // Shooting pushes a little
    s.pos = { x: pitch.center.x, y: BALL_RADIUS, z: pitch.center.z }
    s.vel = { x: 0, y: 0, z: 0 }
    put(a, pitch.center.x - 10, 0, pitch.center.z, -Math.PI / 2)
    a.weapon = 'rifle'
    const aim = aimAt(a, { pos: { x: s.pos.x, y: s.pos.y - 1, z: s.pos.z } } as typeof a)
    const evShot = run(w, 1, [[a, { buttons: Button.Fire, yaw: aim.yaw, pitch: aim.pitch }]])
    const shotSpeed = Math.hypot(s.vel.x, s.vel.z)
    expect(shotSpeed).toBeGreaterThan(0.5)
    expect(only(evShot, 'bounce').length).toBeGreaterThanOrEqual(1)

    // Air cannon pushes much harder
    s.pos = { x: pitch.center.x, y: BALL_RADIUS, z: pitch.center.z }
    s.vel = { x: 0, y: 0, z: 0 }
    s.squeakAt = -999
    put(a, pitch.center.x - 5, 0, pitch.center.z, -Math.PI / 2)
    a.weapon = 'blower'
    w.secrets.get(a.id)!.wait = 0
    const evBlow = run(w, 1, [[a, { buttons: Button.Fire, yaw: aim.yaw, pitch: aim.pitch }]])
    const blowSpeed = Math.hypot(s.vel.x, s.vel.z)
    expect(blowSpeed).toBeGreaterThan(shotSpeed * 2.5)
    expect(only(evBlow, 'bounce').length).toBeGreaterThanOrEqual(1)

    // Explosion launches it hard
    s.pos = { x: pitch.center.x, y: BALL_RADIUS, z: pitch.center.z }
    s.vel = { x: 0, y: 0, z: 0 }
    s.squeakAt = -999
    const evBoom: ReturnType<typeof run> = []
    explode(w, evBoom, { x: pitch.center.x - 2.5, y: 1, z: pitch.center.z }, a, 'rocket')
    expect(Math.hypot(s.vel.x, s.vel.y, s.vel.z)).toBeGreaterThan(15)
    expect(only(evBoom, 'bounce').length).toBeGreaterThanOrEqual(1)

    // Buggy rams it hardest
    s.pos = { x: pitch.center.x, y: BALL_RADIUS, z: pitch.center.z }
    s.vel = { x: 0, y: 0, z: 0 }
    const v = w.vehicles[0]
    v.pos = { x: pitch.center.x - 3.2, y: 0, z: pitch.center.z }
    v.vel = { x: 18, y: 0, z: 0 }
    v.yaw = -Math.PI / 2
    run(w, 2)
    expect(Math.hypot(s.vel.x, s.vel.z)).toBeGreaterThan(22)
  })

  test('bounces off walls, rolls down slopes, and floats on water', () => {
    // Wall bounce
    const walled = { ...flatMap(), boxes: [{ min: { x: 10, y: 0, z: -20 }, max: { x: 12, y: 10, z: 20 } }] }
    const { w } = world('duckball', [1, 2], { map: walled })
    const s = w.modeState.duckball!
    s.pos = { x: 7, y: BALL_RADIUS, z: 0 }
    s.vel = { x: 15, y: 0, z: 0 }
    const ev = run(w, 8)
    expect(s.vel.x).toBeLessThan(0)
    expect(only(ev, 'bounce').length).toBeGreaterThan(0)

    // Slope roll
    const sloped = { ...flatMap(), heightAt: (x: number) => -x * 0.25 }
    const w2 = world('duckball', [1, 2], { map: sloped }).w
    const s2 = w2.modeState.duckball!
    const p2 = getPitch(sloped)
    s2.pos = { x: p2.center.x, y: p2.center.y + BALL_RADIUS, z: p2.center.z }
    s2.vel = { x: 0, y: 0, z: 0 }
    run(w2, 30)
    expect(s2.pos.x).toBeGreaterThan(p2.center.x + 1)
    expect(s2.vel.x).toBeGreaterThan(0.5)

    // Water floating
    const sea = { ...flatMap(), heightAt: (x: number) => (x < 25 ? 0 : -6), waterY: -1 }
    const w3 = createWorld({ mode: 'duckball', seed: 1, map: sea })
    const s3 = w3.modeState.duckball!
    s3.pos = { x: 50, y: 2, z: 0 }
    s3.vel = { x: 0, y: -10, z: 0 }
    run(w3, 90)
    expect(s3.pos.y).toBeGreaterThan(sea.waterY)
  })

  test('closed inflatable barrier keeps ball in play and bounces it back off rounded corners', () => {
    const { w } = world('duckball', [1, 2])
    const s = w.modeState.duckball!
    const pitch = getPitch(w.map)
    const f = pitchForward(pitch.yaw)
    const r = { x: Math.cos(pitch.yaw), z: -Math.sin(pitch.yaw) }
    // Shoot hard into the side barrier: bounces back inward instead of leaving play.
    s.pos = { x: pitch.center.x + r.x * (pitch.width / 2 - BALL_RADIUS - 0.5), y: BALL_RADIUS, z: pitch.center.z + r.z * (pitch.width / 2 - BALL_RADIUS - 0.5) }
    s.vel = { x: r.x * 20, y: 0, z: r.z * 20 }
    const ev = run(w, 5)
    expect(s.vel.x * r.x + s.vel.z * r.z).toBeLessThan(0)
    expect(only(ev, 'bounce').length).toBeGreaterThan(0)

    // Still in a corner returns to center by parachute.
    s.parachute = false
    s.touched = true
    s.pos = { x: pitch.center.x + f.x * (pitch.length * 0.42), y: BALL_RADIUS, z: pitch.center.z + f.z * (pitch.length * 0.42) }
    s.vel = { x: 0, y: 0, z: 0 }
    s.stillPos = { ...s.pos }
    s.stuckTicks = 0
    s.lastTouchTick = w.tick
    run(w, Math.round(4 * TICK_RATE))
    expect(s.parachute).toBe(true)
    expect(Math.hypot(s.pos.x - pitch.center.x, s.pos.z - pitch.center.z)).toBeLessThan(1)
  })

  test('goal scores, emits goal event, resets for kick-off, and first to 5 ends match', () => {
    const { w, p: [a] } = world('duckball', [1, 2])
    const s = w.modeState.duckball!
    const pitch = getPitch(w.map)
    const g0 = pitch.goals[0]
    const out = pitchForward(g0.yaw)
    s.lastBy = a.id
    s.pos = { x: g0.pos.x + out.x * 1.5, y: g0.pos.y + BALL_RADIUS, z: g0.pos.z + out.z * 1.5 }
    s.vel = { x: -out.x * 14, y: 0, z: -out.z * 14 }
    const ev = run(w, 15)
    expect(only(ev, 'goal')).toHaveLength(1)
    expect(only(ev, 'goal')[0].team).toBe(1)
    expect(w.teamScores).toEqual([0, 1, 0])
    expect(a.score).toBe(1)

    // After celebration pause, ball resets to center
    run(w, 80)
    expect(Math.hypot(s.pos.x - pitch.center.x, s.pos.z - pitch.center.z)).toBeLessThan(1)

    // 5th goal finishes the match
    w.teamScores[1] = MODES.duckball.target - 1
    s.pos = { x: g0.pos.x + out.x * 1.5, y: g0.pos.y + BALL_RADIUS, z: g0.pos.z + out.z * 1.5 }
    s.vel = { x: -out.x * 14, y: 0, z: -out.z * 14 }
    const evEnd = run(w, 15)
    expect(only(evEnd, 'phase')).toEqual([{ t: 'phase', phase: 'results' }])
    expect(w.winner).toEqual({ team: 1 })
  })

  test('simulation is deterministic and ball tick stays well under 0.3 ms', () => {
    const map = getMap('island')
    const sim = (seed: number) => {
      const w = createWorld({ mode: 'duckball', seed, map })
      for (let i = 0; i < 4; i++) addPlayer(w, { name: `P${i}`, bot: false })
      const t0 = performance.now()
      run(w, 300)
      const ms = (performance.now() - t0) / 300
      return { ball: snapshot(w).objective.ball!, ms }
    }
    const r1 = sim(42), r2 = sim(42)
    expect(r1.ball.pos).toEqual(r2.ball.pos)
    expect(r1.ball.vel).toEqual(r2.ball.vel)
    expect(r1.ms).toBeLessThan(0.3)
  })
})

describe('Duck ball bot matches across all four maps', () => {
  test('full 4-minute bot matches hit 4-9 goals avg on every map with both teams scoring and <8 s no-touch', () => {
    const results: string[] = []
    for (const id of READY) {
      const map = getMap(id)
      const mapGoals: number[] = []
      let t1 = 0, t2 = 0, maxGap = 0
      for (const seed of [1, 2, 3, 4, 5]) {
        let goals = 0, maxBallStill = 0, ballStillTicks = 0
        let lastBall = { x: 0, y: 0, z: 0 }
        const r = play({
          mode: 'duckball',
          seed,
          map,
          seconds: MODES.duckball.seconds,
          each(w, ev) {
            goals += ev.filter(e => e.t === 'goal').length
            const s = w.modeState.duckball
            if (s && s.resetAt === 0) maxGap = Math.max(maxGap, (w.tick - s.lastTouchTick) / TICK_RATE)
            const b = w.objective.ball
            if (!b) return
            if (Math.hypot(b.pos.x - lastBall.x, b.pos.y - lastBall.y, b.pos.z - lastBall.z) < 0.08) {
              ballStillTicks++
              maxBallStill = Math.max(maxBallStill, ballStillTicks / TICK_RATE)
            } else {
              ballStillTicks = 0
              lastBall = { ...b.pos }
            }
          },
        })
        mapGoals.push(goals)
        t1 += r.w.teamScores[1]
        t2 += r.w.teamScores[2]
        results.push(`${id} s=${seed}: goals=${goals} (${r.w.teamScores[1]}:${r.w.teamScores[2]}) ballStill=${maxBallStill.toFixed(1)}s botStill=${r.still.toFixed(1)}s mean=${r.mean.toFixed(2)}ms`)
      }
      const avg = mapGoals.reduce((a, b) => a + b, 0) / mapGoals.length
      console.log(`=== ${id} avg=${avg.toFixed(1)} T1:T2=${t1}:${t2} maxNoTouch=${maxGap.toFixed(1)}s ===`)
      expect(avg).toBeGreaterThanOrEqual(4)
      expect(avg).toBeLessThanOrEqual(9)
      expect(t1).toBeGreaterThan(0)
      expect(t2).toBeGreaterThan(0)
      expect(maxGap).toBeLessThan(8)
    }
    for (const line of results) console.log(' ', line)
  }, 180_000)
})
