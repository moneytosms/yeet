// Crosses every map on the hook alone, between spawns, and adds up speed, stops and the hardest knocks. By hand: npx tsx tests/swing-measure.ts [map]
import { getMap, MAP_IDS } from '../src/shared/maps.ts'
import type { MapId } from '../src/shared/types.ts'
import { TICK_RATE } from '../src/shared/constants.ts'
import { swingTo } from './swing-play.ts'

for (const id of (process.argv[2] ? [process.argv[2]] : MAP_IDS) as MapId[]) {
  const map = getMap(id), n = map.spawns.length
  let there = 0, trips = 0, gain = 0, metres = 0, seconds = 0, hooks = 0, stop = 0, hard = 0, hits = 0
  for (let k = 0; k < 16; k++) {
    const a = map.spawns[k % n].pos, b = map.spawns[(k * 5 + 3 + (n >> 1)) % n].pos
    if (Math.hypot(a.x - b.x, a.z - b.z) < 50) continue
    const t = swingTo(map, a, b, { seconds: 25 })
    trips++; there += +t.there; gain += t.gain; metres += t.metres; seconds += t.seconds; hooks += t.hooks; stop += t.stop
    for (let i = 2; i < t.path.length; i++) {
      const v = (j: number) => Math.hypot(t.path[j].x - t.path[j - 1].x, t.path[j].z - t.path[j - 1].z) * TICK_RATE
      const lost = v(i - 1) - v(i)
      if (lost > 7) hits++
      hard = Math.max(hard, lost)
    }
  }
  console.log(`${id}: ${there}/${trips} there, ${(gain / trips).toFixed(1)} m/s towards it, ${(metres / seconds).toFixed(1)} m/s flown, ${(hooks / seconds).toFixed(2)} throws/s, longest stop ${(stop / trips).toFixed(2)} s on average, ${(hits / seconds * 60).toFixed(1)} smacks a minute, hardest ${hard.toFixed(1)} m/s`)
}
