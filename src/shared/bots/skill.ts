// How good a bot is (difficulty) and what it likes (personality, from the seed).
import type { BotSkill } from '../types.ts'
import type { Way } from './nav.ts'

export type Difficulty = 'easy' | 'normal' | 'hard'

export interface Skill {
  /** Seconds from first sight to acting on it. */
  react: [number, number]
  /** Metres at which it notices people, and through a scope. Nobody shoots further than this. */
  sight: number
  scope: number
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
  /** 0 to 1: how often it does the clever thing, such as reload in cover, go round the side, swing away or dodge. */
  wits: number
  /** Most bots that shoot at one human at a time, this one included. */
  gang: number
}

export const SKILLS: Record<Difficulty, Skill> = {
  easy: { react: [0.7, 1.05], sight: 45, scope: 55, fov: 0.95, turn: 2.8, error: 0.105, wild: 2.4, settle: 1.4, pause: [0.7, 1.3], wits: 0.1, gang: 1 },
  normal: { react: [0.32, 0.46], sight: 80, scope: 120, fov: 1.22, turn: 4.8, error: 0.052, wild: 2, settle: 0.8, pause: [0.3, 0.65], wits: 0.5, gang: 2 },
  hard: { react: [0.2, 0.28], sight: 100, scope: 190, fov: 1.4, turn: 7, error: 0.028, wild: 1.8, settle: 0.5, pause: [0.15, 0.4], wits: 1, gang: 3 },
}

/**
 * The seven others of a solo player, in the order they join. Mostly normal, with somebody to pick on and somebody to respect.
 * In team modes every second one is on the player's side: the hard one is.
 */
export const soloDifficulties = (): Difficulty[] => ['normal', 'normal', 'easy', 'hard', 'normal', 'easy', 'normal']

/** The same seven for a room's setting. */
export function botLevels(skill: BotSkill): Difficulty[] {
  if (skill === 'easy') return Array(7).fill('easy')
  if (skill === 'hard') return ['hard', 'hard', 'normal', 'hard', 'normal', 'hard', 'hard']
  return soloDifficulties()
}

/** Bots people will remember. */
export type Character = 'rusher' | 'lookout' | 'showoff' | 'buddy'
/** By seed: seven seeds in a row hold all four, and so do most teams of every second one. */
const CAST: Character[] = ['rusher', 'buddy', 'lookout', 'showoff', 'buddy', 'rusher', 'showoff', 'lookout']

interface Traits {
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
  /** Seconds between swings that nobody needed. */
  stunts: number
  /** The rest is 0 to 1. Picks fights from high ground. */
  high: number
  /** Goes round the side. */
  flank: number
  /** Runs when somebody gets close, and keeps its distance. */
  wary: number
  /** Stays with a teammate, people first. */
  loyal: number
  /** Goes out of its way for rockets and ducks. */
  toys: number
  /** Slides, spins, and dances over the fallen. */
  tricks: number
  /** Goes after whoever got it last. */
  grudge: number
  /** Times as likely to use its ability. */
  gadget: number
  /** Cost of ziplines, pads, vents, hooks and leaps next to walking: under 1 is out of its way for fun. */
  rides: number
}
const TRAITS: Record<Character, Traits> = {
  rusher: { caution: 18, range: 7, jumpy: 0.5, weave: 0.9, driver: 0.7, stunts: 15, high: 0, flank: 0.3, wary: 0, loyal: 0.2, toys: 0.3, tricks: 0.3, grudge: 1, gadget: 1, rides: 0.8 },
  lookout: { caution: 58, range: 28, jumpy: 0.3, weave: 0.7, driver: 0.2, stunts: 22, high: 0.9, flank: 0.1, wary: 0.7, loyal: 0.2, toys: 0.2, tricks: 0.1, grudge: 0, gadget: 1, rides: 0.7 },
  showoff: { caution: 28, range: 10, jumpy: 1.1, weave: 0.6, driver: 0.9, stunts: 4, high: 0.2, flank: 0.9, wary: 0, loyal: 0, toys: 1, tricks: 1, grudge: 0.2, gadget: 2.5, rides: 0.3 },
  buddy: { caution: 34, range: 13, jumpy: 0.25, weave: 1.1, driver: 0.3, stunts: 18, high: 0.1, flank: 0.2, wary: 0, loyal: 1, toys: 0.2, tricks: 0.4, grudge: 0.3, gadget: 1.5, rides: 0.8 },
}

export interface Persona extends Omit<Traits, 'rides'> {
  character: Character
  ways: Record<Way, number>
}

export function persona(seed: number, random: () => number): Persona {
  const character = CAST[(seed >>> 0) % CAST.length], { rides, ...likes } = TRAITS[character]
  // Two of a kind still differ a little.
  const about = (n: number) => n * (0.8 + random() * 0.4)
  return {
    ...likes, character, caution: about(likes.caution), range: about(likes.range), jumpy: about(likes.jumpy), weave: about(likes.weave), stunts: about(likes.stunts),
    ways: { hop: 1, leap: about((1 + rides) / 2), drop: about(0.9), zip: about(rides * 0.8), pad: about(rides * 0.8), vent: about(rides), hook: about(rides * 1.2) },
  }
}
