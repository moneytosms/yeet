// How bot drivers get on:  npx tsx tests/drives.ts [seeds]
import { getMap, READY } from '../src/shared/maps.ts'
import { play } from './bots-play.ts'

const seeds = Number(process.argv[2] ?? 6)
for (const id of READY) {
  let driving = 0, backs = 0, halted = 0, trips = 0
  for (let seed = 1; seed <= seeds; seed++) {
    const was = new Map<number, { dir: number; seat: boolean; slow: number }>()
    play({ mode: 'tdm', seed, map: getMap(id), seconds: 240, each(w, _ev, bots) {
      for (const { p } of bots) {
        const s = was.get(p.id) ?? { dir: 1, seat: false, slow: 0 }, v = w.vehicles.find(v => v.id === p.vehicle)
        was.set(p.id, s)
        if (!v || p.seat !== 0 || !p.alive) { s.seat = false; continue }
        if (!s.seat) { trips++; s.seat = true; s.dir = 1; s.slow = 0 }
        driving++
        const ahead = -v.vel.x * Math.sin(v.yaw) - v.vel.z * Math.cos(v.yaw)
        // Backing on purpose, not the bounce off a wall.
        const gas = w.secrets.get(p.id)!.input!.moveZ
        if (ahead < -1 && gas < 0) { if (s.dir > 0) backs++; s.dir = -1 } else if (ahead > 1) s.dir = 1
        if (Math.abs(ahead) < 1) { if (++s.slow === 45) halted++ } else s.slow = 0
      }
    } })
  }
  const min = driving / 30 / 60
  console.log(`${id}: ${trips} trips, ${min.toFixed(1)} min driven, ${(backs / min).toFixed(1)} backings and ${(halted / min).toFixed(1)} stops of 1.5 s+ a driven minute`)
}
