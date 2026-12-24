// How good a bot is (difficulty) and what it likes (personality, from the seed).
import type { BotSkill } from '../types.ts'
import type { Way } from './nav.ts'

export type Difficulty = 'easy' | 'normal' | 'hard'

export interface Skill {
  /** Seconds from first sight to acting on it. */
  react: [number, number]
  /** Half field of view, radians. */
  fov: number
  /** Fastest turn, radians a second. */
  turn: number
  /** Aim error once settled, radians, and how many times worse it starts. */
  error: number
  wild: number
  /** Seconds for the extra error to shrink by two thirds. */
  settle: number
  /** Seconds between bursts. */
  pause: [number, number]
}

export const SKILLS: Record<Difficulty, Skill> = {
  easy: { react: [0.4, 0.5], fov: 1.05, turn: 3.2, error: 0.07, wild: 2.2, settle: 1.1, pause: [0.45, 0.9] },
  normal: { react: [0.3, 0.42], fov: 1.22, turn: 4.8, error: 0.052, wild: 2, settle: 0.8, pause: [0.3, 0.65] },
  hard: { react: [0.2, 0.28], fov: 1.4, turn: 7, error: 0.028, wild: 1.8, settle: 0.5, pause: [0.15, 0.4] },
}

/**
 * The seven opponents of a solo player, in the order they join. Mostly easy, so a newcomer lands mid-table.
 * The order shares them evenly between the two teams in team modes.
 */
export const soloDifficulties = (): Difficulty[] => ['normal', 'hard', 'easy', 'easy', 'easy', 'normal', 'easy']

/** The same seven for a room's setting. */
export function botLevels(skill: BotSkill): Difficulty[] {
  if (skill === 'easy') return Array(7).fill('easy')
  if (skill === 'hard') return ['hard', 'hard', 'normal', 'hard', 'normal', 'hard', 'normal']
  return soloDifficulties()
}

/** Bots people will remember. The rest are ordinary. */
export type Character = 'coward' | 'showoff' | 'duck' | 'grudge' | 'plain'
/** By seed, so that seven bots with seeds in a row always include one of each. */
const CAST: Character[] = ['grudge', 'plain', 'showoff', 'coward', 'plain', 'duck', 'plain']

export interface Persona {
  character: Character
  /** Health under which it looks for cover. */
  caution: number
  /** Favourite fighting distance, metres. */
  range: number
  /** Chance per second of a hop while fighting. */
  jumpy: number
  /** Longest run in one strafe direction, seconds. */
  weave: number
  /** Chance it takes a buggy for a long trip. */
  driver: number
  /** Seconds between grapple swings that nobody needed. */
  stunts: number
  ways: Record<Way, number>
}

export function persona(seed: number, random: () => number): Persona {
  const character = CAST[(seed >>> 0) % CAST.length], nerve = random()
  const me: Persona = {
    character,
    caution: 25 + (1 - nerve) * 30,
    range: 8 + (1 - nerve) * 14 + random() * 5,
    jumpy: 0.05 + random() * 0.45,
    weave: 0.6 + random() * 1.1,
    driver: random() * 0.8,
    stunts: 14 + random() * 20,
    // Rides are fun, so everyone overrates them a little, each in their own way.
    ways: { hop: 1, leap: 0.7 + random() * 0.6, drop: 0.7 + random() * 0.6, zip: 0.3 + random() * 0.7, pad: 0.3 + random() * 0.7, vent: 0.4 + random() * 0.6, hook: 0.6 + random() * 0.8 },
  }
  if (character === 'coward') Object.assign(me, { caution: 70, range: 32, jumpy: 1.6, weave: 0.5 })
  if (character === 'showoff') {
    Object.assign(me, { stunts: 4, jumpy: 0.9, range: 9, driver: 0.9 })
    Object.assign(me.ways, { leap: 0.5, zip: 0.2, pad: 0.1, vent: 0.2, hook: 0.3 })
  }
  if (character === 'grudge') Object.assign(me, { caution: 15, range: 7 })
  return me
}
