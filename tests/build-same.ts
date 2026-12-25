// npx tsx tests/build-same.ts [map]: a fingerprint of bot matches with building off. Two versions of the code that print the same play the same.
import { createHash } from 'node:crypto'
import { OPEN_MODES } from '../src/shared/constants.ts'
import { getMap, MAP_IDS } from '../src/shared/maps.ts'
import { play } from './bots-play.ts'

const all = createHash('sha256')
for (const map of MAP_IDS.filter(m => !process.argv[2] || m === process.argv[2])) for (const mode of OPEN_MODES) for (const seed of [1, 2]) {
  const one = createHash('sha256')
  play({ mode, seed, map: getMap(map), seconds: 75, each: (w, ev) => one.update(JSON.stringify([w.rng, ev, w.players.map(p => [p.pos, p.vel, p.hp, p.ammo, p.score]), w.vehicles, w.projectiles, w.objective])) })
  const sum = one.digest('hex')
  all.update(sum)
  console.log(map, mode, seed, sum.slice(0, 16))
}
if (!process.argv[2]) console.log('all', all.digest('hex'))
