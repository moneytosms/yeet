import { ffa } from './ffa.ts'
import type { ModeRules } from './index.ts'

export interface GungameState {}

/** Not built yet: plays like ffa. */
export const gungame: ModeRules = { ...ffa }
