import { ISLAND } from '../src/shared/map.ts'
import { describe, expect, test } from 'vitest'
import { aimAssist, aimDistance, aimPoint, direction, lookAt, rayWorld, rebase, screenToYaw, stick, weaponSwitchSteps } from '../src/client/input/logic.ts'
import type { MapDef, Player } from '../src/shared/types.ts'

const map: MapDef = { id: 'island', look: ISLAND.look, places: [], ziplines: [], pads: [], vents: [], lava: [], radius: 90, waterY: -1, heightAt: () => 0, props: [], boxes: [], spawns: [], vehicleSpawns: [], pickups: [], hills: [], flags: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }] }
const wall = { min: { x: -5, y: 0, z: -6 }, max: { x: 5, y: 4, z: -5 } }
const player = (id: number, x: number, z: number, team: 0 | 1 | 2 = 0): Player => ({
  id, team, cls: 'trooper', hook: null, zip: null, hookWait: 0, abilityWait: 0, name: 'p', bot: false, pos: { x, y: 0, z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, grounded: true, sliding: false,
  hp: 100, alive: true, weapon: 'rifle', guns: [], ammo: {}, reloading: false, reload: 0, vehicle: null, seat: 0, kills: 0, deaths: 0, score: 0, lastSeq: 0,
})
/** World movement of an input, using the contract's forward and right. */
const world = (m: { moveX: number; moveZ: number }, yaw: number) => ({
  x: m.moveX * Math.cos(yaw) - m.moveZ * Math.sin(yaw), z: -m.moveX * Math.sin(yaw) - m.moveZ * Math.cos(yaw),
})

describe('movement frames', () => {
  test('top-down movement follows the screen whatever the yaw', () => {
    for (const yaw of [0, 1, -2.5, Math.PI]) {
      const up = world(screenToYaw(0, 1, yaw), yaw)
      expect(up.x).toBeCloseTo(0)
      expect(up.z).toBeCloseTo(-1)
      const right = world(screenToYaw(1, 0, yaw), yaw)
      expect(right.x).toBeCloseTo(1)
      expect(right.z).toBeCloseTo(0)
    }
  })
  test('rebase keeps the world movement', () => {
    const a = world({ moveX: 0.3, moveZ: 0.9 }, 0.4), b = world(rebase(0.3, 0.9, 0.4, 0.9), 0.9)
    expect(b.x).toBeCloseTo(a.x)
    expect(b.z).toBeCloseTo(a.z)
  })
  test('stick has a dead zone, is capped, and sprints past the rim', () => {
    expect(stick(2, 2, 56)).toEqual({ x: 0, y: 0, sprint: false })
    expect(stick(0, -48, 56).sprint).toBe(false)
    expect(stick(0, -56, 56)).toEqual({ x: 0, y: 1, sprint: true })
    expect(stick(100, 0, 56)).toEqual({ x: 1, y: 0, sprint: true })
  })
})

describe('aiming', () => {
  test('lookAt is the inverse of direction', () => {
    const d = direction(0.7, 0.2)
    const a = lookAt({ x: 0, y: 0, z: 0 }, d)
    expect(a.yaw).toBeCloseTo(0.7)
    expect(a.pitch).toBeCloseTo(0.2)
  })
  test('rays stop at walls and ground', () => {
    const from = { x: 0, y: 1.6, z: 0 }
    expect(rayWorld(from, { x: 0, y: 0, z: -1 }, { ...map, boxes: [wall] }, 50)).toBeCloseTo(5)
    expect(rayWorld(from, direction(0, -Math.PI / 4), map, 50)).toBeCloseTo(1.6 * Math.SQRT2, 1)
    expect(rayWorld(from, { x: 0, y: 1, z: 0 }, map, 50)).toBe(50)
  })
  test('the crosshair target ignores things behind the player', () => {
    const behind = { min: { x: -1, y: 0, z: 1 }, max: { x: 1, y: 4, z: 1.5 } }
    const eye = { x: 0, y: 1.6, z: 0 }
    const hit = aimPoint({ x: 0, y: 1.6, z: 3 }, { x: 0, y: 0, z: -1 }, eye, [player(2, 0, -10)], player(1, 0, 0), { ...map, boxes: [behind] })
    expect(hit.z).toBeCloseTo(-9.6)
  })
  test('assist pulls towards a near enemy, without overshooting', () => {
    const self = player(1, 0, 0), foe = player(2, -0.8, -12)
    let a = { yaw: 0, pitch: -0.04 }
    const want = lookAt({ x: 0, y: 1.6, z: 0 }, { x: -0.8, y: 1.15, z: -12 })
    const first = aimAssist(a.yaw, a.pitch, [self, foe], self, map, 1 / 60)
    expect(first.yaw).toBeGreaterThan(0)
    expect(first.yaw).toBeLessThan(want.yaw)
    for (let i = 0; i < 240; i++) a = aimAssist(a.yaw, a.pitch, [self, foe], self, map, 1 / 60)
    expect(a.yaw).toBeCloseTo(want.yaw, 3)
  })
  test('assist ignores teammates, hidden and far-off-crosshair players', () => {
    const still = { yaw: 0, pitch: 0 }
    const self = player(1, 0, 0, 1)
    const run = (p: Player, m = map) => aimAssist(0, 0, [self, p], self, m, 1 / 60)
    expect(run(player(2, -0.5, -12, 1))).toEqual(still)
    expect(run(player(2, -0.5, -12, 2), { ...map, boxes: [wall] })).toEqual(still)
    expect(run(player(2, -6, -12, 2))).toEqual(still)
  })
  test('aimDistance reports distance to enemies and walls under crosshair', () => {
    const eye = { x: 0, y: 1.6, z: 0 }
    const dist = aimDistance({ x: 0, y: 1.6, z: 3 }, { x: 0, y: 0, z: -1 }, eye, [player(2, 0, -25)], player(1, 0, 0), map)
    expect(dist).toBeCloseTo(24.6, 1)
    expect(aimDistance({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, eye, [], player(1, 0, 0), { ...map, boxes: [wall] })).toBeCloseTo(5, 1)
  })
})

describe('weapon switching by number key', () => {
  test('computes Button.Next steps in shared combat order', () => {
    const ammo = { rifle: 30, pistol: 12, duck: 5 }
    // Order: rifle, pistol, duck
    expect(weaponSwitchSteps('rifle', ammo, 1)).toBe(0)
    expect(weaponSwitchSteps('rifle', ammo, 2)).toBe(1)
    expect(weaponSwitchSteps('rifle', ammo, 3)).toBe(2)
    expect(weaponSwitchSteps('duck', ammo, 1)).toBe(1)
    expect(weaponSwitchSteps('rifle', ammo, 4)).toBe(0)
    expect(weaponSwitchSteps('rifle', ammo, 0)).toBe(0)
  })
})
