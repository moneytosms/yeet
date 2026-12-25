// Two gloved hands with forearms for first person. The right one closes round the grip every gun shares,
// the left one is drawn round its own origin, which goes to the gun's `hold` point.
import { Forge, skin, type V3 } from '../forge.ts'
import * as p from '../palette.ts'

const glove = skin('glove', '#8c8478', 0.8, 0, 1.1), palm = skin('rubber', p.rubber, 0.9, 0, 1.2, 1.1), cloth = skin('team', '#cfcfcf', 0.95), strap = skin('polymer', p.rubber, 0.8, 0, 1.4, 1.2)

/** A forearm from the wrist back to somewhere below the camera, and `on` past the elbow so a wide swing never shows its end. */
function arm(g: Forge, wrist: V3, elbow: V3, on = 1) {
  const at = (t: number, up = 0): V3 => [wrist[0] + (elbow[0] - wrist[0]) * t, wrist[1] + (elbow[1] - wrist[1]) * t + up, wrist[2] + (elbow[2] - wrist[2]) * t]
  g.sweep([at(-0.02), at(0.06), at(0.14)], [2.5, 2.9, 3.4], glove, { wide: [1.25, 1.15, 1.1], n: 18 })
  g.sweep([at(0.075), at(0.115)], [3.15, 3.35], strap, { wide: [1.14, 1.12], n: 18, blunt: true, steps: 1 })
  // Rolled cuff, then a sleeve with a few folds
  g.sweep([at(0.13), at(0.2)], [4, 4.1], cloth, { wide: [1.08, 1.08], n: 20, steps: 2 })
  g.sweep([at(0.18), at(0.3), at(0.42), at(0.55), at(0.7), at(1), ...(on > 1 ? [at(on)] : [])], [3.7, 4.2, 4, 4.5, 4.4, 5.2, 5.4], cloth, { wide: [1.08], n: 20, steps: 3 })
}
/** Finger bones with a padded knuckle. */
function finger(g: Forge, points: V3[], r: number) {
  g.sweep(points, points.map((_, i) => r * (1 - 0.06 * i)), glove, { n: 11, steps: 3 })
}

export function hands(): Forge {
  const g = new Forge('hands', 3)
  g.part('right')
  // Back of the hand sits behind and to the right of the grip
  g.sweep([[1.6, 1.6, -2.6], [2, -1.6, -3.3], [1.7, -5, -4.6]], [2.1, 2.5, 2.2], glove, { wide: [0.95, 0.95, 0.95], n: 18 })
  g.sweep([[3.1, 0.9, -1.4], [3.4, -2, -2], [3, -4.8, -3]], [0.8, 1, 0.8], palm, { wide: [1.5, 1.6, 1.4], n: 12 })
  // Three fingers round the front, one along the trigger, the thumb over the left side
  for (let i = 0; i < 3; i++) { const y = -0.9 - i * 2, f = -i * 0.55; finger(g, [[2.7, y + 0.3, f - 2], [2.9, y, f + 1.2], [1.6, y - 0.1, f + 2.9], [-0.8, y - 0.1, f + 2.7], [-2.2, y, f + 1]], 1.06 - i * 0.05) }
  finger(g, [[2.8, 1.6, -1.8], [2.7, 2.1, 1.4], [2, 2.3, 3.8], [0.4, 2.4, 4.9]], 0.98)
  finger(g, [[1.2, 1.2, -3.8], [-1.2, 2, -3.4], [-2.4, 2.2, -1], [-2.6, 2, 1.4]], 1.12)
  arm(g, [1.9, -4.4, -5.4], [15, -21, -40], 2.4)
  g.part('left')
  // Palm up under the fore-end, fingers up the right side, thumb up the left
  g.sweep([[-1.4, -1.9, -4.4], [-0.6, -2.1, -0.6], [-0.2, -1.9, 3.4]], [1.7, 1.8, 1.5], glove, { wide: [1.7, 1.9, 1.8], n: 18 })
  for (let i = 0; i < 4; i++) { const f = 3.6 - i * 2.05, r = 1.02 - (i === 3 ? 0.12 : 0); finger(g, [[1, -2, f - 0.4], [3.1, -1.5, f], [4, 0.6, f + 0.2], [3.4, 2.4, f + 0.3]], r) }
  finger(g, [[-2.4, -1.6, -2.8], [-3.9, -0.2, -0.8], [-4, 1.7, 1.2], [-3.5, 2.7, 2.6]], 1.15)
  arm(g, [-2, -3, -6], [-15, -22, -38])
  return g
}
