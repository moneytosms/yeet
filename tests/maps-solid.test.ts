// What you see is what stops you: every model on the canyon and volcano maps against its solid boxes, and how buildings stand.
import { expect, test } from 'vitest'
import { build as canyon } from '../src/shared/maps/canyon.ts'
import { build as volcano } from '../src/shared/maps/volcano.ts'
import { PLAYER } from '../src/shared/constants.ts'
import { propBoxes } from '../src/shared/props.ts'
import { CANYON_PROPS } from '../src/shared/props/canyon.ts'
import { VOLCANO_PROPS } from '../src/shared/props/volcano.ts'
import type { Box, PropId } from '../src/shared/types.ts'
import { audit, say } from './solid-audit.ts'

test.each([...Object.keys(CANYON_PROPS), ...Object.keys(VOLCANO_PROPS)] as PropId[])('%s is solid where it looks solid, and only there', (id) => {
  const { ghost, wall } = audit(id)
  expect.soft(ghost.map(say), 'seen, but walked through').toEqual([])
  expect(wall.map(say), 'solid, but not seen').toEqual([])
})

/** Legs on a slope, halls on uneven rock, and a temple with its back corner in the mountain. */
const DEEP: Partial<Record<PropId, number>> = { stilt_hut: 1.1, station: 0.8, temple: 1.6 }
const HOUSES = /^(hotel|shop|house|cottage|barn|hut|stilt_hut|tiki_bar|spa_house|lab$|station|temple)/
/** Metres two boxes share, or the gap between them, on the ground. Null when one passes over the other. */
const apart = (a: Box, b: Box) => {
  const over = (k: 'x' | 'y' | 'z') => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k])
  if (over('y') < 0.05) return null
  return over('x') > 0 && over('z') > 0 ? -Math.min(over('x'), over('z')) : Math.hypot(Math.max(0, -over('x')), Math.max(0, -over('z')))
}
test.each([['canyon', canyon], ['volcano', volcano]] as const)('buildings on the %s map stand level, apart from their neighbours, with room to pass', (_, build) => {
  const { props, heightAt } = build(), all = props.map(p => ({ p, boxes: propBoxes(p) }))
  for (const { p, boxes } of all) {
    if (!HOUSES.test(p.model)) continue
    const name = `${p.model} at ${p.pos.x}, ${p.pos.z}`, low = boxes.filter(b => b.min.y < p.pos.y + 0.1 && b.max.y > p.pos.y + 2 && b.max.y - b.min.y < 5.7)
    if (p.model !== 'lab') for (const b of low) for (const [x, z] of [[b.min.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z], [b.max.x, b.min.z]]) {
      const land = Math.max(heightAt(x, z), ...all.flatMap(o => o.p === p ? [] : o.boxes).filter(o => x >= o.min.x && x <= o.max.x && z >= o.min.z && z <= o.max.z && o.max.y < p.pos.y + 0.7).map(o => o.max.y))
      expect.soft(land - p.pos.y, `${name} is sunk`).toBeLessThan(DEEP[p.model] ?? PLAYER.step)
      expect.soft(p.pos.y - land, `${name} floats`).toBeLessThan(PLAYER.step)
    }
    for (const o of all) {
      if (o.p === p || /^(mine_cap|cap|lab_deck|ramp)/.test(o.p.model)) continue
      const near = boxes.flatMap(a => o.boxes.map(b => apart(a, b))).filter(d => d !== null), d = Math.min(...near)
      expect.soft(d, `${name} runs into ${o.p.model}`).toBeGreaterThan(-0.05)
    }
  }
})
