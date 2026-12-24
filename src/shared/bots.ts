import { Brain } from './bots/brain.ts'
import type { Difficulty } from './bots/skill.ts'
import type { Bot } from './sim.ts'

export type { Difficulty }
export { botLevels, soloDifficulties } from './bots/skill.ts'
export function createBot(seed: number, d: Difficulty): Bot { return new Brain(seed, d) }
