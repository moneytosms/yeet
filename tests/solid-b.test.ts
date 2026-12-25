import { expect, test } from 'vitest'
import { getMap } from '../src/shared/maps.ts'
import { propBoxes } from '../src/shared/props.ts'
import { CITY_PROPS } from '../src/shared/props/city.ts'
import { ISLAND_PROPS } from '../src/shared/props/island.ts'
import type { PropId } from '../src/shared/types.ts'
import { audit, say } from './solid-audit.ts'

const NAMES = [...Object.keys(CITY_PROPS), ...Object.keys(ISLAND_PROPS)] as PropId[]
/** Paint and rugs lie flat on a floor that belongs to the storey below. */
const flat = (b: { min: number[]; max: number[] }) => b.max[1] - b.min[1] < 0.06

test.each(NAMES)('%s is as solid as it looks', name => {
  const { ghost, wall } = audit(name)
  expect(ghost.filter(b => !flat(b)).map(say), 'seen but walked through').toEqual([])
  expect(wall.map(say), 'solid but not seen').toEqual([])
})

// The crane, stairs, docks and boats are meant to touch what they lean on.
const LEAN = /mast|jib|dock|boat|escape|plank|deck|skybridge/
test.each(['city', 'island'] as const)('nothing on the %s map stands inside something else', id => {
  const { props } = getMap(id), own = props.map(propBoxes), bad: string[] = []
  props.forEach((p, i) => {
    for (let j = i + 1; j < props.length; j++) {
      const q = props[j]
      if (LEAN.test(p.model) || LEAN.test(q.model) || p.model === q.model && /lamp|frame|park|rock/.test(p.model)) continue
      const deep = Math.max(...own[i].map(a => Math.max(...own[j].map(b => Math.min(...(['x', 'y', 'z'] as const).map(k => Math.min(a.max[k] - b.min[k], b.max[k] - a.min[k])))))))
      if (deep > 0.2) bad.push(`${p.model} at ${Object.values(p.pos).map(v => v.toFixed(1))} in ${q.model} by ${deep.toFixed(2)}`)
    }
  })
  expect(bad).toEqual([])
})

test('most buildings can be entered', () => {
  for (const id of ['city', 'island'] as const) {
    // The lowest storey of every building.
    const ground = getMap(id).props.filter(p => (id === 'city' ? p.pos.y === 4 : true) && /^(city_(shop|diner|wash|garage|hall|hotel|frame|park|base|mass_a)|house_.|villa|tower|warehouse)$/.test(p.model))
    const shut = ground.filter(p => /base|mass_a|house_b/.test(p.model))
    expect(shut.length / ground.length, `${shut.length} of ${ground.length} shut on ${id}`).toBeLessThan(0.3)
  }
})
