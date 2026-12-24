// Stand-in until the volcano map is built: the first island under another name.
import { ISLAND } from '../map.ts'
import type { MapDef } from '../types.ts'

export const build = (): MapDef => ({ ...ISLAND, id: 'volcano' })
