// Client-side match awards worked out purely from observed snapshots and events.
import type { GameEvent, Player, Snapshot, Vec3 } from '../../shared/types.ts'

export interface Award {
  id: string
  title: string
  playerId: number
  playerName: string
  stat: string
  line: string
}

interface Stat {
  air: number
  longestShot: number
  falls: number
  ducksTaken: number
  ducksLanded: number
  headshotsLanded: number
  headshotsTaken: number
  hooks: number
  zips: number
  abilities: number
  turretKills: number
  bombKills: number
  damage: number
  deaths: number
  distance: number
}

const empty = (): Stat => ({
  air: 0, longestShot: 0, falls: 0, ducksTaken: 0, ducksLanded: 0,
  headshotsLanded: 0, headshotsTaken: 0, hooks: 0, zips: 0,
  abilities: 0, turretKills: 0, bombKills: 0, damage: 0, deaths: 0, distance: 0,
})

const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

export function createAwardTracker() {
  const stats = new Map<number, Stat>()
  const lastPos = new Map<number, Vec3>()
  const lastWeapon = new Map<number, string>()
  const lastZip = new Map<number, boolean>()

  const get = (id: number) => {
    let s = stats.get(id)
    if (!s) stats.set(id, s = empty())
    return s
  }

  function reset() {
    stats.clear()
    lastPos.clear()
    lastWeapon.clear()
    lastZip.clear()
  }

  function sample(view: Snapshot, dt: number) {
    if (view.phase !== 'playing' || dt <= 0 || dt > 0.5) return
    for (const p of view.players) {
      const s = get(p.id)
      lastWeapon.set(p.id, p.weapon)
      if (!p.alive) {
        lastPos.delete(p.id)
        lastZip.set(p.id, false)
        continue
      }
      if (!p.grounded && p.vehicle === null && p.zip === null) {
        s.air += dt
      }
      const prev = lastPos.get(p.id)
      if (prev) {
        const moved = Math.hypot(p.pos.x - prev.x, p.pos.z - prev.z)
        if (moved < 15) s.distance += moved
      }
      lastPos.set(p.id, { ...p.pos })
      const onZip = p.zip !== null
      if (onZip && !lastZip.get(p.id)) s.zips++
      lastZip.set(p.id, onZip)
    }
  }

  function events(ev: GameEvent[], view: Snapshot | null) {
    for (const e of ev) {
      if (e.t === 'hit' && e.by !== e.to) {
        const by = get(e.by), to = get(e.to)
        by.damage += e.dmg
        if (e.head) { by.headshotsLanded++; to.headshotsTaken++ }
        const attacker = view?.players.find((p) => p.id === e.by)
        if (attacker) {
          const d = dist3(attacker.pos, e.pos)
          if (d > by.longestShot) by.longestShot = d
          if (attacker.weapon === 'duck' || lastWeapon.get(e.by) === 'duck') {
            to.ducksTaken++
            by.ducksLanded++
          }
        }
      } else if (e.t === 'kill') {
        const to = get(e.to)
        to.deaths++
        if (e.weapon === 'fall' || e.weapon === 'lava') to.falls++
        if (e.weapon === 'duck') {
          to.ducksTaken += 2
          if (e.by !== null && e.by !== e.to) get(e.by).ducksLanded++
        }
        if (e.by !== null && e.by !== e.to) {
          const by = get(e.by)
          if (e.weapon === 'turret') by.turretKills++
          if (e.weapon === 'bomb') by.bombKills++
          const attacker = view?.players.find((p) => p.id === e.by)
          const victim = view?.players.find((p) => p.id === e.to)
          if (attacker && victim && e.weapon !== 'zone' && e.weapon !== 'fall' && e.weapon !== 'lava' && e.weapon !== 'buggy') {
            const d = dist3(attacker.pos, victim.pos)
            if (d > by.longestShot) by.longestShot = d
          }
        }
      } else if (e.t === 'hook') {
        get(e.by).hooks++
      } else if (e.t === 'zip') {
        get(e.by).zips++
      } else if (e.t === 'ability') {
        get(e.by).abilities++
      }
    }
  }

  function pick(players: Player[], count = 3): Award[] {
    if (!players.length) return []
    const byId = new Map(players.map((p) => [p.id, p]))
    const active = players.map((p) => ({ p, s: stats.get(p.id) ?? empty() }))
    const top = (score: (s: Stat, p: Player) => number, min = 0.001) => {
      let best: { p: Player; s: Stat; v: number } | null = null
      for (const item of active) {
        const v = score(item.s, item.p)
        if (v < min) continue
        if (!best || v > best.v) best = { ...item, v }
      }
      return best
    }

    const candidates: { id: string; title: string; priority: number; build: () => Award | null }[] = [
      {
        id: 'ducks', title: 'Duck magnet', priority: 10,
        build: () => {
          const b = top((s) => s.ducksTaken, 1)
          return b ? { id: 'ducks', title: 'Duck magnet', playerId: b.p.id, playerName: b.p.name, stat: `${Math.round(b.v)} hits`, line: 'Mostly ducks to the face' } : null
        },
      },
      {
        id: 'falls', title: 'Cliff inspector', priority: 9,
        build: () => {
          const b = top((s) => s.falls, 1)
          return b ? { id: 'falls', title: 'Cliff inspector', playerId: b.p.id, playerName: b.p.name, stat: `${b.v} ${b.v === 1 ? 'fall' : 'falls'}`, line: 'Confirmed gravity still works' } : null
        },
      },
      {
        id: 'longest', title: 'Long distance', priority: 8,
        build: () => {
          const b = top((s) => s.longestShot, 20)
          return b ? { id: 'longest', title: 'Long distance', playerId: b.p.id, playerName: b.p.name, stat: `${Math.round(b.v)} m`, line: 'Sent by registered post' } : null
        },
      },
      {
        id: 'air', title: 'Frequent flyer', priority: 7,
        build: () => {
          const b = top((s) => s.air, 3)
          return b ? { id: 'air', title: 'Frequent flyer', playerId: b.p.id, playerName: b.p.name, stat: `${Math.round(b.v)} s airborne`, line: 'Rarely touched the floor' } : null
        },
      },
      {
        id: 'turret', title: 'Furniture fan', priority: 7,
        build: () => {
          const b = top((s) => s.turretKills, 1)
          return b ? { id: 'turret', title: 'Furniture fan', playerId: b.p.id, playerName: b.p.name, stat: `${b.v} turret`, line: 'Outsourced the shooting' } : null
        },
      },
      {
        id: 'bomb', title: 'Worst host', priority: 6,
        build: () => {
          const b = top((s) => s.bombKills, 1)
          return b ? { id: 'bomb', title: 'Worst host', playerId: b.p.id, playerName: b.p.name, stat: `${b.v} party`, line: 'Threw everyone out' } : null
        },
      },
      {
        id: 'hooks', title: 'Commuter', priority: 5,
        build: () => {
          const b = top((s) => s.hooks + s.zips, 2)
          return b ? { id: 'hooks', title: 'Commuter', playerId: b.p.id, playerName: b.p.name, stat: `${b.v} rides`, line: 'Allergic to walking' } : null
        },
      },
      {
        id: 'headshots', title: 'Head magnet', priority: 4,
        build: () => {
          const b = top((s) => s.headshotsTaken, 2)
          return b ? { id: 'headshots', title: 'Head magnet', playerId: b.p.id, playerName: b.p.name, stat: `${b.v} domed`, line: 'Very easy to spot' } : null
        },
      },
      {
        id: 'damage', title: 'Paperwork', priority: 3,
        build: () => {
          const b = top((s) => s.damage, 1)
          return b ? { id: 'damage', title: 'Paperwork', playerId: b.p.id, playerName: b.p.name, stat: `${Math.round(b.v)} dmg`, line: 'Most mess caused' } : null
        },
      },
      {
        id: 'distance', title: 'Morning jog', priority: 2,
        build: () => {
          const b = top((s) => s.distance, 10)
          return b ? { id: 'distance', title: 'Morning jog', playerId: b.p.id, playerName: b.p.name, stat: `${Math.round(b.v)} m`, line: 'Got the steps in' } : null
        },
      },
      {
        id: 'deaths', title: 'Hospital pass', priority: 1,
        build: () => {
          const b = top((s, p) => Math.max(s.deaths, p.deaths), 1)
          return b ? { id: 'deaths', title: 'Hospital pass', playerId: b.p.id, playerName: b.p.name, stat: `${b.v} down`, line: 'Saw the respawn screen a lot' } : null
        },
      },
    ]

    const chosen: Award[] = []
    const usedPlayers = new Set<number>()
    const built = candidates.sort((a, b) => b.priority - a.priority).map((c) => c.build()).filter((a): a is Award => a !== null)

    // First pass: prefer distinct players so three different people get a laugh.
    for (const a of built) {
      if (chosen.length >= count) break
      if (usedPlayers.has(a.playerId)) continue
      chosen.push(a)
      usedPlayers.add(a.playerId)
    }
    // Second pass: fill remaining slots even if a player wins two.
    for (const a of built) {
      if (chosen.length >= count) break
      if (chosen.some((c) => c.id === a.id)) continue
      chosen.push(a)
    }
    // Final fallback for a zero-event preview/match so the panel never looks broken.
    const fallbacks: Award[] = [
      { id: 'fb-kills', title: 'Loudest gun', playerId: players[0].id, playerName: players[0].name, stat: `${players[0].kills} kills`, line: 'Showed up early' },
      { id: 'fb-deaths', title: 'Soft landing', playerId: (players[1] ?? players[0]).id, playerName: (players[1] ?? players[0]).name, stat: `${(players[1] ?? players[0]).deaths} down`, line: 'Briefly horizontal' },
      { id: 'fb-score', title: 'Participation', playerId: (players[2] ?? players[0]).id, playerName: (players[2] ?? players[0]).name, stat: `${(players[2] ?? players[0]).score} pts`, line: 'Was technically here' },
    ]
    for (const f of fallbacks) {
      if (chosen.length >= count) break
      if (!byId.has(f.playerId)) continue
      chosen.push(f)
    }
    return chosen.slice(0, count)
  }

  return { reset, sample, events, pick }
}
