import { tdm } from './tdm.ts'
import type { ModeRules } from './index.ts'

export interface MissionState {}

/** Not built yet: plays like tdm. */
export const missions: ModeRules = { ...tdm }
