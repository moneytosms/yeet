import { expect, test } from 'vitest'
import { PROPS, propBoxes } from '../src/shared/props.ts'
import type { PropId } from '../src/shared/types.ts'

test('solid parts stay inside each prop footprint, turned or not', () => {
  for (const [model, def] of Object.entries(PROPS)) for (const rot of [0, 1, 2, 3] as const)
    for (const b of propBoxes({ model: model as PropId, pos: { x: 0, y: 0, z: 0 }, rot })) {
      const [w, h, d] = rot % 2 ? [def.size[2], def.size[1], def.size[0]] : def.size
      expect(Math.max(-b.min.x, b.max.x), model).toBeLessThanOrEqual(w / 2 + 1e-6)
      expect(Math.max(-b.min.z, b.max.z), model).toBeLessThanOrEqual(d / 2 + 1e-6)
      expect(b.max.y, model).toBeLessThanOrEqual(h + 1e-6)
    }
})
