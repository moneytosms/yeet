// Models made for the volcano map: full detail, hand-made distant versions, and how full a coarse cell must be to stay solid.
import type { Part } from '../glb.ts'

export const MODELS: Record<string, () => Part> = {}
export const FAR: Record<string, { lod1?: () => Part; lod2?: () => Part }> = {}
export const COVER: Record<string, number> = {}
