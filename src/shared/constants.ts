import type { ChaosKind, ClassId, FoeKind, ModeId, PieceKind, WeaponId, MatchLength } from './types.ts'

/** What the game is called, everywhere it says so. */
export const GAME_NAME = 'Yeet'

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
  walk: 6.5, sprint: 9, slide: 12, aim: 4, accel: 80, stop: 95, airAccel: 30, jump: 9.1, gravity: 23, step: 0.55,
  /** Gravity on the way down, as a share of that on the way up. */
  fall: 1.15,
  /** Share of normal gravity while the chaos event runs, for buggies too. */
  moon: 0.28,
  /** Running speed while the chaos event runs. */
  coffee: 1.6,
}

export const BUGGY = { hp: 250, radius: 1.5, length: 3.8, width: 2, height: 1.5, accel: 20, maxSpeed: 24, turn: 2.2, grip: 6, ramSpeed: 8, respawn: 15,
  /** Fastest take-off from a slope, share of gravity in the air, and top speed off a jump pad. */
  launch: 13, float: 0.75, boost: 34 }

export interface WeaponDef {
  damage: number; headMul: number; pellets: number
  /** Radians a round can stray at any time from the hip, and while aiming. */
  spread: number; aimSpread: number
  /** Added at walking speed, added by each shot, the most shots can add, and seconds for that to shrink by two thirds. */
  move: number; bloom: number; most: number; calm: number
  /** Seconds between shots. */
  interval: number
  mag: number
  /** Rounds carried besides the magazine, at most. */
  spare: number
  /** Seconds to reload an empty gun. With rounds left there is no bolt to pull, see RELOAD. */
  reload: number
  range: number; auto: boolean
  /** Rounds fired per trigger pull, a tenth of a second apart or less. 1 when missing. */
  burst?: number
  /** Magnification while aiming: iron sights, a red dot, or from SCOPE up a scope that fills the screen. None when missing. */
  zoom?: number
  /** Speed given to whoever is hit, away from the shooter. */
  shove?: number
  /** Swung, not fired: uses no rounds and never reloads. Whoever holds it runs 15 percent faster. */
  melee?: boolean
  /** Loaded one round at a time. `reload` is for all of them. */
  shells?: boolean
  /** A power weapon: thrown away once it is quite empty. */
  toy?: boolean
}
/** Shares of a weapon's `reload`: when the new magazine is in, and when it is over if the gun was not empty. */
export const RELOAD = { in: 0.64, topped: 0.8 }
/**
 * The swing of a `bonk`, in seconds: how long it takes, and when it lands. `help` is the reach added for people who get quiet help
 * with aiming, `back` how much more it hurts from behind.
 */
export const SWING = { seconds: 0.55, lands: 0.17, help: 0.35, back: 3 }
/** Sights this strong are looked through; weaker ones are looked along. */
export const SCOPE = 2
/** Steps of the sniper's scope. The first shown is its `zoom`. */
export const SNIPER_ZOOMS = [3, 5, 8]
/** Guns carried at once: two of the class and one found. */
export const CARRY = 3
/** Guns dropped by the fallen: seconds they lie there, and how many at most. */
export const DROP = { seconds: 15, most: 8 }
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  rifle: { damage: 12, headMul: 1.6, pellets: 1, spread: 0, aimSpread: 0, move: 0.014, bloom: 0.009, most: 0.026, calm: 0.2, interval: 0.11, mag: 30, spare: 120, reload: 1.6, range: 120, auto: true, zoom: 1.5 },
  shotgun: { damage: 8, headMul: 1.25, pellets: 9, spread: 0.092, aimSpread: 0.03, move: 0.006, bloom: 0, most: 0, calm: 0.2, interval: 0.8, mag: 6, spare: 24, reload: 2.1, range: 26, auto: false, zoom: 1.25, shove: 7, shells: true },
  sniper: { damage: 85, headMul: 2, pellets: 1, spread: 0.07, aimSpread: 0, move: 0.03, bloom: 0, most: 0, calm: 0.2, interval: 1, mag: 5, spare: 20, reload: 2.4, range: 320, auto: false, zoom: 5, shove: 8 },
  smg: { damage: 10, headMul: 1.4, pellets: 1, spread: 0.002, aimSpread: 0.0065, move: 0.005, bloom: 0.005, most: 0.018, calm: 0.17, interval: 0.075, mag: 45, spare: 180, reload: 1.2, range: 56, auto: true, zoom: 1.3 },
  lmg: { damage: 9, headMul: 1.4, pellets: 1, spread: 0.004, aimSpread: 0.009, move: 0.026, bloom: 0.008, most: 0.034, calm: 0.32, interval: 0.09, mag: 80, spare: 240, reload: 3.2, range: 110, auto: true, zoom: 1.5 },
  burst: { damage: 15, headMul: 1.6, pellets: 1, spread: 0, aimSpread: 0, move: 0.012, bloom: 0.004, most: 0.014, calm: 0.15, interval: 0.42, mag: 27, spare: 108, reload: 1.7, range: 140, auto: true, burst: 3, zoom: 2 },
  pistol: { damage: 22, headMul: 1.8, pellets: 1, spread: 0, aimSpread: 0, move: 0.01, bloom: 0.02, most: 0.03, calm: 0.13, interval: 0.2, mag: 12, spare: 48, reload: 1.1, range: 70, auto: false, zoom: 1.3 },
  duck: { damage: 70, headMul: 1, pellets: 1, spread: 0.01, aimSpread: 0.005, move: 0, bloom: 0, most: 0, calm: 0.2, interval: 0.5, mag: 5, spare: 5, reload: 2.4, range: 200, auto: false, zoom: 1.25, toy: true },
  blower: { damage: 0, headMul: 1, pellets: 1, spread: 0, aimSpread: 0, move: 0, bloom: 0, most: 0, calm: 0.2, interval: 0.7, mag: 8, spare: 8, reload: 1.8, range: 14, auto: true, shove: 22, toy: true },
  claws: { damage: 55, headMul: 1, pellets: 1, spread: 0, aimSpread: 0, move: 0, bloom: 0, most: 0, calm: 0.2, interval: 0.45, mag: 1, spare: 0, reload: 0, range: 2.8, auto: true, shove: 6, melee: true },
  bonk: { damage: 65, headMul: 1, pellets: 1, spread: 0, aimSpread: 0, move: 0, bloom: 0, most: 0, calm: 0.2, interval: 0.55, mag: 1, spare: 0, reload: 0, range: 2.4, auto: true, shove: 9, melee: true },
  rocket: { damage: 95, headMul: 1, pellets: 1, spread: 0, aimSpread: 0, move: 0.01, bloom: 0, most: 0, calm: 0.2, interval: 1, mag: 2, spare: 2, reload: 2.6, range: 200, auto: false, zoom: 1.4, toy: true },
}
/** Quiet help for people: a round this close to a visible enemy counts as a body hit. Angles by the input's two help bits, the most in metres, and the most through the sniper's scope. */
export const HELP = { angles: [0, 0.14, 0.42, 0.6].map((d) => d * Math.PI / 180), most: 0.25, scope: 0.175 * Math.PI / 180 }
export const ROCKET = { speed: 34, radius: 5, selfMul: 0.35, push: 20 }

/** `seconds` is the length of a match, MATCH_SECONDS when missing. */
export const MODES: Record<ModeId, { name: string; teams: boolean; target: number; seconds?: number }> = {
  ffa: { name: 'Free-for-all', teams: false, target: 25 },
  tdm: { name: 'Team deathmatch', teams: true, target: 30 },
  koth: { name: 'King of the hill', teams: true, target: 120 },
  ctf: { name: 'Capture the flag', teams: true, target: 3 },
  zone: { name: 'Shrinking zone', teams: false, target: 1 },
  gungame: { name: 'Gun game', teams: false, target: 10 },
  infection: { name: 'Infection', teams: true, target: 1, seconds: 180 },
  duckball: { name: 'Duck ball', teams: true, target: 5, seconds: 240 },
  missions: { name: 'Missions', teams: true, target: 1, seconds: 900 },
}
/** Modes played to a score, whose matches can be short or long. */
export const LENGTH_MODES: ModeId[] = ['ffa', 'tdm', 'koth', 'ctf', 'duckball']
const SCALE: Record<MatchLength, number> = { short: 0.5, normal: 1, long: 2 }
/** What it takes to win, and seconds until time is up. */
export function goalOf(mode: ModeId, length: MatchLength): { target: number; seconds: number } {
  const { target, seconds = MATCH_SECONDS } = MODES[mode], k = LENGTH_MODES.includes(mode) ? SCALE[length] : 1
  return { target: Math.ceil(target * k), seconds: seconds * k }
}
/** Modes fit to play, in menu order. Add one when it is merged. */
export const OPEN_MODES: ModeId[] = ['ffa', 'tdm', 'koth', 'ctf', 'zone', 'gungame', 'infection', 'duckball', 'missions']
/** Health of each foe, and its size as a standing cylinder. The boss gets more health per player. */
export const FOES: Record<FoeKind, { hp: number; radius: number; height: number }> = {
  nipper: { hp: 40, radius: 0.45, height: 1.1 }, gunner: { hp: 90, radius: 0.5, height: 1.7 }, roller: { hp: 320, radius: 1.2, height: 2.4 },
  flyer: { hp: 55, radius: 0.6, height: 0.9 }, boss: { hp: 1800, radius: 3.5, height: 8 }, nest: { hp: 420, radius: 1.7, height: 2 },
}
/** Building. `most` pieces stand per player and `total` per room; `hold` is what a player can carry, one more every `every` seconds. */
/** Where a room may allow building. Elsewhere it hid people from the zone or the infected, or got in the way. */
export const BUILD_MODES: ModeId[] = ['ffa', 'tdm', 'koth', 'ctf', 'gungame']
export const BUILD = { grid: 3, reach: 7, hp: 150, most: 12, total: 72, hold: 8, every: 4 }
export const PIECE_NAMES: Record<PieceKind, string> = { wall: 'Wall', floor: 'Floor', ramp: 'Ramp' }

export interface ClassDef { name: string; line: string; guns: [WeaponId, WeaponId]; ability: string; abilityLine: string; hp: number; speed: number; cooldown: number }
export const CLASSES: Record<ClassId, ClassDef> = {
  trooper: { name: 'Trooper', line: 'Good at everything, best at parties', guns: ['rifle', 'pistol'], ability: 'Party bomb', abilityLine: 'Throws everyone nearby into the air, you too', hp: 100, speed: 1, cooldown: 12 },
  scout: { name: 'Scout', line: 'Never where you just aimed', guns: ['smg', 'pistol'], ability: 'Double dash', abilityLine: 'Two quick bursts of speed, in the air or on the ground', hp: 95, speed: 1.12, cooldown: 7 },
  sniper: { name: 'Sniper', line: 'One long look, one loud bang', guns: ['sniper', 'pistol'], ability: 'Decoy', abilityLine: 'Sends out a running copy of you that pops in the face of whoever shoots it', hp: 90, speed: 1, cooldown: 14 },
  heavy: { name: 'Heavy', line: 'A slow wall with a loud gun', guns: ['lmg', 'pistol'], ability: 'Shield wall', abilityLine: 'Drops a wall that stops enemy shots', hp: 130, speed: 0.88, cooldown: 16 },
  engineer: { name: 'Engineer', line: 'Lets the furniture do the shooting', guns: ['shotgun', 'pistol'], ability: 'Turret', abilityLine: 'Builds a small gun that watches your back', hp: 105, speed: 1, cooldown: 20 },
  medic: { name: 'Medic', line: 'Patches friends, bothers everyone else', guns: ['burst', 'pistol'], ability: 'Heal field', abilityLine: 'Heals you and your team inside the ring', hp: 100, speed: 1.05, cooldown: 16 },
}
/**
 * The grapple. Seconds: `cooldown` after a zip, `chain` after a good swing, `miss` after hitting nothing, `hold` the longest zip.
 * `pull` and `speed` belong to the zip; `top` is the fastest a swing gets. `tug` and `yank` are the reach for found guns and
 * for enemies, `yankWait` the wait after pulling an enemy.
 */
export const HOOK = { range: 42, pull: 60, speed: 26, cooldown: 1.2, chain: 0.2, miss: 0.3, hold: 2.2, top: 30, tug: 24, yank: 18, yankWait: 5 }
/** `hang` is from the cable down to the feet. */
export const ZIP = { speed: 17, reach: 2.4, hang: 2.1, accel: 30, hop: 8 }
/** First event after `first` seconds, then one every `every`. */
export const CHAOS = { first: 60, every: 75, seconds: 20 }
export const CHAOS_NAMES: Record<ChaosKind, { name: string; line: string }> = {
  moon: { name: 'Moon gravity', line: 'What goes up takes its time' },
  bigheads: { name: 'Big heads', line: 'Impossible to miss, impossible to hide' },
  bumper: { name: 'Bumper cars', line: 'Every hit sends people flying' },
  rockets: { name: 'Rockets for all', line: 'Mind the walls. And the floor' },
  speed: { name: 'Too much coffee', line: 'Everyone is very, very fast' },
}
