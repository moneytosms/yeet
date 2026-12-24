import { tdm } from './tdm.ts'
import type { ModeRules } from './index.ts'

export interface InfectionState {}

/** Not built yet: plays like tdm. */
export const infection: ModeRules = { ...tdm }
