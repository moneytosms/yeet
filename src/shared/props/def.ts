// The shape of a prop definition.
/** [centreX, bottomY, centreZ, width, height, depth] in the prop's own space. Origin is ground centre. Front faces +Z. */
export type Part = [number, number, number, number, number, number]
export interface PropDef { size: [number, number, number]; solid: Part[]; stand: boolean
  /** Where the model shows cloth, leaves, rope or water that players pass through on purpose. */
  soft?: Part[] }
