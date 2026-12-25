// Where the camera goes while somebody runs, jumps, slides and swings about without looking where they are going.
import * as THREE from 'three'
import { expect, test } from 'vitest'
import { CameraRig } from '../src/client/render/camera.ts'
import { lightBoxes } from '../src/client/render/near.ts'
import { DT } from '../src/shared/constants.ts'
import { getMap, READY } from '../src/shared/maps.ts'
import { movePlayer, type Mover } from '../src/shared/movement.ts'
import { boxesNear } from '../src/shared/space.ts'
import { Button, type MapDef, type MapId, type Player, type Snapshot } from '../src/shared/types.ts'

const dice = (n: number) => () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 2 ** 32 }
const player = (map: MapDef, n: number): Player => {
  const s = map.spawns[n % map.spawns.length]
  return { id: 1, name: '', team: 0, cls: 'trooper', weapon: 'rifle', hook: null, zip: null, hookWait: 0, abilityWait: 0, bot: false, pos: { ...s.pos }, vel: { x: 0, y: 0, z: 0 }, yaw: s.yaw, pitch: 0, grounded: true, sliding: false, hp: 100, alive: true, guns: ['rifle'], ammo: { rifle: 9 }, reloading: false, reload: 0, vehicle: null, seat: 0, kills: 0, deaths: 0, score: 0, lastSeq: 0 } as Player
}

/** Runs one player for a while and looks at every picture. */
function run(id: MapId, mode: 'first' | 'third', n: number, seconds = 15) {
  const map = getMap(id), rig = new CameraRig(), roll = dice(n * 977 + 5), light = mode === 'third' ? lightBoxes(map) : new Set(), p = player(map, n), cam = { mode, yaw: p.yaw, pitch: 0, aiming: false }
  rig.setMap(map)
  rig.camera.aspect = 2.1
  const was = { ...p.pos }, view = { vehicles: [] } as unknown as Snapshot, corner = new THREE.Vector3(), seen: ({ cam: THREE.Vector3; body: THREE.Vector3 } | null)[] = []
  let buttons = 0, moveX = 0, moveZ = 1, turn = 0, aim = 0, inside = '', close = 0, cut = 0, longest = 0
  for (let t = 0; t < seconds * 30; t++) {
    if (t % 20 === 0) {
      aim = (roll() - 0.5) * 3; moveX = roll() < 0.3 ? roll() * 2 - 1 : 0; moveZ = roll() < 0.12 ? -1 : 1
      buttons = Button.Sprint | (roll() < 0.35 ? Button.Jump : 0) | (roll() < 0.2 ? Button.Slide : 0) | (roll() < 0.3 ? Button.Grapple : 0)
      cam.aiming = roll() < 0.2
    }
    // Nobody swims for long.
    if (map.waterY - p.pos.y > 1.2) { Object.assign(p, player(map, n + t)); seen.push(null) }
    Object.assign(was, p.pos)
    movePlayer(p as Mover, { seq: t, viewTick: t, moveX, moveZ, yaw: cam.yaw, pitch: cam.pitch, buttons }, map)
    for (const k of [0.5, 1]) {
      // A hand on a mouse does not change speed at once.
      turn += (aim - turn) * 0.15
      cam.yaw += turn * DT / 2
      cam.pitch += (Math.sin(t / 25) * 0.5 - cam.pitch) * 0.05
      const at = { x: was.x + (p.pos.x - was.x) * k, y: was.y + (p.pos.y - was.y) * k, z: was.z + (p.pos.z - was.z) * k }
      rig.update(view, { ...p, pos: at }, cam, DT / 2)
      // On its way in past a corner, with the wall between cut open.
      cut = rig.cut ? cut + 1 : 0
      longest = Math.max(longest, cut)
      if (!rig.cut) for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
        corner.set(x, y, -1).unproject(rig.camera)
        for (const i of boxesNear(map, corner.x, corner.z)) {
          const b = map.boxes[i]
          if (!light.has(b) && corner.x > b.min.x && corner.x < b.max.x && corner.y > b.min.y && corner.y < b.max.y && corner.z > b.min.z && corner.z < b.max.z) inside ||= `${t / 30} s at ${Object.values(at).map((v) => v.toFixed(2))}, eye ${rig.camera.position.toArray().map((v) => v.toFixed(2))}`
        }
        if (corner.y < map.heightAt(corner.x, corner.z)) inside ||= `${t / 30} s under the ground at ${corner.toArray().map((v) => v.toFixed(2))}, feet ${Object.values(at).map((v) => v.toFixed(2))}`
      }
      if (rig.shown < 0.5) close++
      seen.push({ cam: rig.camera.position.clone(), body: new THREE.Vector3(at.x, at.y + 1.6, at.z) })
    }
  }
  let jolts = 0, pumps = 0
  for (let i = 2; i < seen.length; i++) {
    const [a, b, c] = [seen[i - 2], seen[i - 1], seen[i]]
    if (!a || !b || !c || b.body.distanceTo(c.body) > 3) continue
    if (c.cam.clone().add(a.cam).addScaledVector(b.cam, -2).length() * 60 > 6) jolts++
    if (Math.abs(c.cam.distanceTo(c.body) - b.cam.distanceTo(b.body)) * 60 > 12) pumps++
  }
  return { jolts, pumps, inside, longest: longest / 60, close: close / seen.length }
}

test.each(READY.flatMap((id) => (['first', 'third'] as const).map((mode) => [id, mode] as const)))('on %s in %s person the camera is calm and never inside anything', (id, mode) => {
  const runs = [...Array(12).keys()].map((n) => run(id, mode, n)), mean = (k: 'jolts' | 'pumps' | 'close') => runs.reduce((s, r) => s + r[k], 0) / runs.length
  if (process.env.SHOW) console.log(id, mode, 'jolts', runs.map((r) => r.jolts).join(' '), 'pumps', runs.map((r) => r.pumps).join(' '), 'hidden', mean('close').toFixed(3))
  expect(runs.map((r) => r.inside).filter(Boolean)).toEqual([])
  expect(Math.max(...runs.map((r) => r.longest))).toBeLessThan(0.5)
  // Somebody running blindly into every wall there is: a real match has far fewer.
  expect(mean('jolts')).toBeLessThan(15)
  if (mode === 'third') expect(mean('pumps')).toBeLessThan(9)
})
