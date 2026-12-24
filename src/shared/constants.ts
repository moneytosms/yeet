import type { ModeId, WeaponId } from './types.ts'

export const TICK_RATE = 30
export const DT = 1 / TICK_RATE
export const SNAPSHOT_RATE = 15
export const INPUT_RATE = 20
export const INTERP_MS = 100
export const REWIND_MS = 250
export const MAX_PLAYERS = 8
export const MATCH_SECONDS = 360
export const RESULTS_SECONDS = 10
export const RESPAWN_SECONDS = 3
export const PICKUP_SECONDS = 20

export const PLAYER = {
  radius: 0.4, height: 1.8, eye: 1.6, hp: 100, headFrom: 1.45,
  walk: 6.5, sprint: 9, slide: 12, aim: 4, accel: 70, airAccel: 22, jump: 8.6, gravity: 23, step: 0.55,
}

export const BUGGY = { hp: 250, radius: 1.5, length: 3.8, width: 2, height: 1.5, accel: 20, maxSpeed: 24, turn: 2.2, grip: 6, ramSpeed: 8, respawn: 15 }

export interface WeaponDef {
  damage: number; headMul: number; pellets: number; spread: number; aimSpread: number
  /** Seconds between shots. */
  interval: number
  mag: number; reload: number; range: number; auto: boolean
}
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  rifle: { damage: 17, headMul: 1.6, pellets: 1, spread: 0.02, aimSpread: 0.006, interval: 0.11, mag: 30, reload: 1.6, range: 120, auto: true },
  shotgun: { damage: 11, headMul: 1.25, pellets: 9, spread: 0.075, aimSpread: 0.055, interval: 0.75, mag: 6, reload: 2.1, range: 32, auto: false },
  sniper: { damage: 80, headMul: 2, pellets: 1, spread: 0.05, aimSpread: 0.0005, interval: 1.25, mag: 5, reload: 2.4, range: 220, auto: false },
  rocket: { damage: 95, headMul: 1, pellets: 1, spread: 0.01, aimSpread: 0.004, interval: 1, mag: 2, reload: 2.6, range: 200, auto: false },
}
export const ROCKET = { speed: 34, radius: 4.5, selfMul: 0.5, push: 13 }

export const MODES: Record<ModeId, { name: string; teams: boolean; target: number }> = {
  ffa: { name: 'Free-for-all', teams: false, target: 25 },
  tdm: { name: 'Team deathmatch', teams: true, target: 50 },
  koth: { name: 'King of the hill', teams: true, target: 120 },
  ctf: { name: 'Capture the flag', teams: true, target: 3 },
  zone: { name: 'Shrinking zone', teams: false, target: 1 },
}
