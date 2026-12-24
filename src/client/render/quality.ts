// Picks low, medium or high from measured frame time.
export interface Level { name: 'low' | 'medium' | 'high'; pixelRatio: number; shadowSize: number; shadowReach: number; terrain: number; props: number; tufts: boolean }

export const LEVELS: Level[] = [
  { name: 'low', pixelRatio: 0.8, shadowSize: 0, shadowReach: 20, terrain: 12, props: 90, tufts: false },
  { name: 'medium', pixelRatio: 1.25, shadowSize: 1024, shadowReach: 24, terrain: 18, props: 140, tufts: true },
  { name: 'high', pixelRatio: 2, shadowSize: 2048, shadowReach: 30, terrain: 24, props: 240, tufts: true },
]

export class Quality {
  private sum = 0
  private n = 0
  private good = 0
  private warmup = 2
  private ceiling = LEVELS.length - 1
  private auto = true
  private readonly start: number
  constructor(public index: number) { this.start = index }

  /** Fix a level by name, or go back to following frame time. */
  set(name: 'auto' | Level['name']) {
    this.auto = name === 'auto'
    this.index = this.auto ? this.start : LEVELS.findIndex((l) => l.name === name)
    this.ceiling = LEVELS.length - 1
    this.sum = this.n = this.good = 0
    this.warmup = 2
  }
  get level() { return LEVELS[this.index] }

  /** Feed each frame's length in seconds; true when the level changed. */
  sample(dt: number): boolean {
    // Hitches from loading or a hidden tab say nothing about the GPU.
    if (!this.auto || dt > 0.2) return false
    if (this.warmup > 0) { this.warmup -= dt; return false }
    this.sum += dt
    this.n++
    if (this.sum < 2) return false
    const avg = this.sum / this.n
    this.sum = this.n = 0
    if (avg > 0.021 && this.index > 0) {
      this.ceiling = --this.index
      this.good = 0
      this.warmup = 1
      return true
    }
    this.good = avg < 0.0175 ? this.good + 1 : 0
    if (this.good >= 4 && this.index < this.ceiling) {
      this.index++
      this.good = 0
      this.warmup = 1
      return true
    }
    return false
  }
}
