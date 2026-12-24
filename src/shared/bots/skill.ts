// How good a bot is (difficulty) and what it likes (personality, from the seed).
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

export interface Persona {
  /** 0 hangs back, 1 charges. */
  nerve: number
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
}

export function persona(random: () => number): Persona {
  const nerve = random()
  return {
    nerve,
    caution: 25 + (1 - nerve) * 30,
    range: 8 + (1 - nerve) * 16 + random() * 5,
    jumpy: 0.05 + random() * 0.45,
    weave: 0.6 + random() * 1.1,
    driver: random() * 0.8,
  }
}
