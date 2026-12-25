import { describe, expect, it } from 'vitest'
import { hookTarget } from '../src/shared/anchor.ts'
import { getMap, MAP_IDS } from '../src/shared/maps.ts'
import { blocked, floorUnder } from '../src/shared/movement.ts'
import { Button } from '../src/shared/types.ts'
import {
  buildIntroMap,
  controlLabel,
  findIntroSpots,
  INTRO_STEPS,
  IntroSession,
  parseIntroState,
  STUCK_HINT_SECONDS,
  STUCK_SKIP_SECONDS,
} from '../src/client/intro.ts'

describe('intro copy and constants', () => {
  it('keeps every task prompt at most 8 words', () => {
    for (const s of INTRO_STEPS) {
      const words = s.prompt.trim().split(/\s+/).filter(Boolean)
      expect(words.length, `${s.id}: "${s.prompt}"`).toBeLessThanOrEqual(8)
      expect(words.length, `${s.id} non-empty`).toBeGreaterThanOrEqual(3)
    }
  })

  it('uses the required task order and stuck timers', () => {
    expect(INTRO_STEPS.map((s) => s.id)).toEqual([
      'run', 'jump_slide', 'grapple', 'zipline', 'pickup_aim', 'ducks', 'ability', 'buggy',
    ])
    expect(STUCK_HINT_SECONDS).toBe(12)
    expect(STUCK_SKIP_SECONDS).toBe(25)
  })

  it('parses remembered intro states safely', () => {
    expect(parseIntroState(null)).toBe('unseen')
    expect(parseIntroState('wat')).toBe('unseen')
    expect(parseIntroState('done')).toBe('done')
    expect(parseIntroState('skipped')).toBe('skipped')
    expect(parseIntroState('left')).toBe('left')
  })

  it('formats real bound keys, gamepad buttons and touch labels', () => {
    expect(controlLabel('hook', 'mouse', {})).toBe('E')
    expect(controlLabel('hook', 'mouse', { hook: 'KeyG' })).toBe('G')
    expect(controlLabel('move', 'mouse', {})).toBe('WASD')
    expect(controlLabel('jump', 'mouse', {})).toBe('Space')
    expect(controlLabel('aim', 'mouse', {})).toBe('RMB')
    expect(controlLabel('aim', 'mouse', { aim: 'KeyQ' })).toBe('Q')
    expect(controlLabel('hook', 'pad', {})).toBe('LB')
    expect(controlLabel('ability', 'pad', {})).toBe('RB')
    expect(controlLabel('aim', 'pad', {})).toBe('LT')
    expect(controlLabel('fire', 'pad', {})).toBe('RT')
    expect(controlLabel('hook', 'touch', {})).toBe('Hook')
    expect(controlLabel('aim', 'touch', {})).toBe('Scope')
  })
})

describe('findIntroSpots across every map', () => {
  for (const id of MAP_IDS) {
    it(`finds valid task spots on ${id}`, () => {
      const map = getMap(id)
      const spots = findIntroSpots(map)
      const introMap = buildIntroMap(map, spots)

      // Spawn and flag are dry and unblocked.
      expect(spots.spawn.pos.y).toBeGreaterThan(map.waterY)
      expect(blocked(map, spots.spawn.pos.x, spots.spawn.pos.y + 0.05, spots.spawn.pos.z)).toBe(false)
      expect(spots.flag.y).toBeGreaterThan(map.waterY)
      expect(blocked(map, spots.flag.x, spots.flag.y + 0.05, spots.flag.z)).toBe(false)

      // Roof exists and is high enough to grapple onto.
      const rise = spots.roof.topY - map.heightAt(spots.roof.center.x, spots.roof.center.z)
      expect(rise).toBeGreaterThanOrEqual(3.5)
      expect(rise).toBeLessThanOrEqual(18)
      expect(blocked(map, spots.roof.approach.x, spots.roof.approach.y + 0.05, spots.roof.approach.z)).toBe(false)
      const target = hookTarget(map, {
        pos: spots.roof.approach,
        vel: { x: 0, y: 0, z: 0 },
        yaw: spots.roof.approachYaw,
        pitch: 0.25,
        grounded: true,
      })
      expect(target, `${id} hookTarget from roof approach`).not.toBeNull()

      // Zipline uses map data when present, or a safe synthetic practice cable when absent.
      expect(introMap.ziplines.length).toBeGreaterThan(0)
      if (map.ziplines.length > 0) expect(spots.zipline.synthetic).toBe(false)
      else expect(spots.zipline.synthetic).toBe(true)
      const zStartFloor = floorUnder(introMap, spots.zipline.start.x, spots.zipline.start.y, spots.zipline.start.z)
      expect(spots.zipline.start.y - zStartFloor).toBeGreaterThan(0.5)

      // Gun pickup is dry and not health.
      expect(spots.gunPickup.kind).not.toBe('health')
      expect(spots.gunPickup.pos.y).toBeGreaterThan(map.waterY)

      // Three distinct toy ducks on dry ground.
      expect(spots.ducks.positions).toHaveLength(3)
      for (const d of spots.ducks.positions) {
        expect(d.y).toBeGreaterThan(map.waterY)
        expect(blocked(map, d.x, d.y + 0.05, d.z)).toBe(false)
      }

      // Buggy spawn and wide drive-through gate.
      expect(spots.buggy.gateWidth).toBeGreaterThanOrEqual(7)
      expect(spots.buggy.gateCenter.y).toBeGreaterThan(map.waterY)
      expect(spots.buggy.pos.y).toBeGreaterThan(map.waterY)
    })
  }
})

describe('IntroSession', () => {
  it('runs Harbour Isle with zero shooting bots and tracks mission + ducks', () => {
    const base = getMap('island')
    const session = new IntroSession({ name: 'Rookie', baseMap: base, seed: 7 })
    const s0 = session.view()
    expect(s0.players).toHaveLength(1)
    expect(s0.players[0].id).toBe(session.selfId)
    expect(s0.players[0].bot).toBe(false)
    expect(s0.objective.mission?.goal).not.toBeNull()
    expect(s0.objective.flags).toHaveLength(1)

    // Firing straight ahead during ducks task pops the centre duck and emits confetti event.
    session.spawnDucks()
    session.placePlayer(session.spots.ducks.origin, session.spots.ducks.yaw, -0.02)
    session.setMission(5, session.spots.ducks.positions[1], 3, 0)
    const events: string[] = []
    session.onEvents((evs) => evs.forEach((e) => events.push(e.t)))

    // Step once to apply teleport, wait out weapon switch if pickup grabbed, then aim directly at centre duck and fire.
    const d1 = session.spots.ducks.positions[1]
    const dx = d1.x - session.spots.ducks.origin.x, dz = d1.z - session.spots.ducks.origin.z
    const pitchTo = Math.atan2((d1.y + 0.85) - (session.spots.ducks.origin.y + 1.6), Math.hypot(dx, dz))
    for (let i = 0; i < 10; i++) {
      session.sendInput({ moveX: 0, moveZ: 0, yaw: session.spots.ducks.yaw, pitch: pitchTo, buttons: 0 })
    }
    const before = session.view().projectiles.filter((p) => p.kind === 'duck').length
    expect(before).toBe(3)
    session.sendInput({ moveX: 0, moveZ: 0, yaw: session.spots.ducks.yaw, pitch: pitchTo, buttons: Button.Fire | Button.Aim })
    const after = session.view().projectiles.filter((p) => p.kind === 'duck').length
    expect(after).toBeLessThan(before)
    expect(events).toContain('hit')
    expect(events).toContain('gone')
    expect(session.view().chaos).toBeNull()
  })
})
