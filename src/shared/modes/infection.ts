import { CLASSES, TICK_RATE, WEAPONS } from '../constants.ts'
import { random } from '../rng.ts'
import type { World } from '../sim.ts'
import type { Player, Team, WeaponId } from '../types.ts'
import type { ModeRules } from './index.ts'

export const INFECTED_TEAM: Team = 1
export const SURVIVOR_TEAM: Team = 2
export const HEAD_START_SECONDS = 10
export const SURVIVE_POINT_SECONDS = 10
export const LAST_STAND_SECONDS = 30
/** Lower health than survivors; tuned against full bot matches across all four maps. */
export const INFECTED_HP = 80
export const LAST_STAND_BONUS_HP = 80
export const INFECT_POINTS = 5
export const SURVIVE_POINTS = 1

export interface InfectionState {
  started: boolean
  infectAt: number
  nextPointAt: number
  /** Starting infected picked this match. */
  initial: number[]
  /** Starting infected from the previous match, excluded so nobody goes twice in a row. */
  lastInitial: number[]
  /** Player who triggered the last-survivor moment, if any. */
  lastStandId: number | null
  lastStandUntil: number
  lastStandSaved: { weapon: WeaponId; ammo: Player['ammo'] } | null
}

function pickInitial(w: World, prev: number[], count: number): Player[] {
  const fresh = w.players.filter(p => !prev.includes(p.id))
  const pool = fresh.length >= count ? [...fresh] : [...w.players]
  const picked: Player[] = []
  while (picked.length < count && pool.length) {
    const idx = Math.floor(random(w) * pool.length)
    picked.push(pool.splice(idx, 1)[0])
  }
  return picked
}

function turnInfected(w: World, p: Player) {
  if (p.vehicle !== null) {
    const v = w.vehicles.find(v => v.id === p.vehicle)
    if (v?.seats[p.seat] === p.id) v.seats[p.seat] = null
    p.vehicle = null; p.seat = 0; p.grounded = false
  }
  p.team = INFECTED_TEAM
  p.weapon = 'claws'
  p.ammo = { claws: WEAPONS.claws.mag }
  p.reloading = false
  p.hp = Math.min(p.hp, INFECTED_HP)
  const sec = w.secrets.get(p.id)
  if (sec) sec.burst = sec.click = sec.reload = 0
}

export const infection: ModeRules = {
  respawns: true,
  joinable: () => true,
  gunPickups: false,
  chaos: false,
  canDrive: (_w, p) => p.team !== INFECTED_TEAM,
  start(w) {
    const lastInitial = w.modeState.infection?.initial ?? []
    w.modeState.infection = {
      started: false,
      infectAt: w.tick + HEAD_START_SECONDS * TICK_RATE,
      nextPointAt: w.tick + (HEAD_START_SECONDS + SURVIVE_POINT_SECONDS) * TICK_RATE,
      initial: [],
      lastInitial,
      lastStandId: null,
      lastStandUntil: 0,
      lastStandSaved: null,
    }
    w.teamScores = [0, 0, w.players.length]
  },
  team(w, p) {
    const s = w.modeState.infection
    if (!s?.started) return SURVIVOR_TEAM
    if (p.team === INFECTED_TEAM || p.team === SURVIVOR_TEAM) return p.team
    return INFECTED_TEAM
  },
  guns(w, p) {
    if (p.team === INFECTED_TEAM) return ['claws']
    const s = w.modeState.infection
    const base = [...CLASSES[p.cls].guns]
    if (s && s.lastStandId === p.id && w.tick < s.lastStandUntil) return ['rocket', ...base]
    return base
  },
  tick(w, ev) {
    const s = w.modeState.infection
    if (!s) return

    // Keep infected health capped on every spawn and class switch.
    for (const p of w.players) {
      if (p.team === INFECTED_TEAM && p.alive && p.hp > INFECTED_HP) p.hp = INFECTED_HP
    }

    if (!s.started && w.tick >= s.infectAt) {
      s.started = true
      if (w.players.length >= 2) {
        const count = w.players.length >= 5 ? 2 : 1
        const chosen = pickInitial(w, s.lastInitial, count)
        s.initial = chosen.map(p => p.id)
        for (const p of chosen) turnInfected(w, p)
        const names = chosen.map(p => p.name).join(' and ')
        ev.push({ t: 'objective', text: `${names} ${chosen.length > 1 ? 'are' : 'is'} infected!`, team: INFECTED_TEAM })
      }
      s.nextPointAt = w.tick + SURVIVE_POINT_SECONDS * TICK_RATE
    }

    const infected = w.players.filter(p => p.team === INFECTED_TEAM)
    const survivors = w.players.filter(p => p.team === SURVIVOR_TEAM)
    w.teamScores[1] = infected.length
    w.teamScores[2] = survivors.length

    if (!s.started) return

    // Points for each 10 seconds survived.
    while (w.tick >= s.nextPointAt) {
      s.nextPointAt += SURVIVE_POINT_SECONDS * TICK_RATE
      for (const p of survivors) p.score += SURVIVE_POINTS
    }

    // Last survivor moment: announced, extra health, and rockets for 30 s.
    if (s.lastStandId === null && survivors.length === 1 && infected.length >= 1 && w.players.length >= 3) {
      const last = survivors[0]
      s.lastStandId = last.id
      s.lastStandUntil = w.tick + LAST_STAND_SECONDS * TICK_RATE
      if (last.alive) {
        last.hp = Math.min(250, last.hp + LAST_STAND_BONUS_HP)
        s.lastStandSaved = { weapon: last.weapon, ammo: { ...last.ammo } }
        last.ammo = { rocket: WEAPONS.rocket.mag, ...last.ammo }
        last.weapon = 'rocket'
        last.reloading = false
        const sec = w.secrets.get(last.id)
        if (sec) sec.burst = sec.click = sec.reload = 0
      }
      ev.push({ t: 'objective', text: `Last survivor: ${last.name}!`, team: SURVIVOR_TEAM })
    }

    if (s.lastStandId !== null && s.lastStandSaved && w.tick >= s.lastStandUntil) {
      const last = w.players.find(p => p.id === s.lastStandId)
      if (last && last.alive && last.team === SURVIVOR_TEAM) {
        delete last.ammo.rocket
        if (last.weapon === 'rocket') {
          last.weapon = s.lastStandSaved.weapon === 'rocket' ? CLASSES[last.cls].guns[0] : s.lastStandSaved.weapon
          last.reloading = false
        }
      }
      s.lastStandSaved = null
    }
  },
  onKill(w, killer, victim) {
    const s = w.modeState.infection
    if (!s?.started) return
    if (victim.team === SURVIVOR_TEAM && killer?.team === INFECTED_TEAM) {
      victim.team = INFECTED_TEAM
      killer.score += INFECT_POINTS
      if (s.lastStandId === victim.id) s.lastStandSaved = null
    }
  },
  finished(w) {
    const s = w.modeState.infection
    if (!s?.started) return false
    const infected = w.players.filter(p => p.team === INFECTED_TEAM).length
    const survivors = w.players.filter(p => p.team === SURVIVOR_TEAM).length
    return infected > 0 && survivors === 0
  },
  winner(w) {
    const infected = w.players.filter(p => p.team === INFECTED_TEAM).length
    const survivors = w.players.filter(p => p.team === SURVIVOR_TEAM).length
    if (survivors > 0) return { team: SURVIVOR_TEAM }
    if (infected > 0) return { team: INFECTED_TEAM }
    return null
  },
}
