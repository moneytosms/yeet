// Picks low, medium or high from measured frame time.
export interface Level {
  name: 'low' | 'medium' | 'high'
  pixelRatio: number
  shadowSize: number
  /** Metres round the player that cast real shadows. */
  shadowReach: number
  /** Below 1 switches to coarser models sooner. */
  lodScale: number
  /** Finest terrain within this many metres, then middle, then coarse. */
  near: number
  mid: number
  /** Beyond this the land is coarser still. */
  far: number
  /** Radius of pebbles and flowers; 0 for none. */
  tufts: number
  /** Radius of grass. */
  grass: number
  /** Props that look smaller than this are not drawn: radius over distance. */
  smallest: number
  /** Most triangles in one picture, shadows included. */
  triangles: number
}

export const LEVELS: Level[] = [
  { name: 'low', pixelRatio: 0.8, shadowSize: 0, shadowReach: 0, lodScale: 0.75, near: 8, mid: 36, far: 70, tufts: 0, grass: 0, smallest: 0.012, triangles: 62_000 },
  { name: 'medium', pixelRatio: 1.25, shadowSize: 1024, shadowReach: 24, lodScale: 0.85, near: 10, mid: 42, far: 90, tufts: 14, grass: 13, smallest: 0.007, triangles: 85_000 },
  { name: 'high', pixelRatio: 1.5, shadowSize: 2048, shadowReach: 35, lodScale: 1.1, near: 19, mid: 66, far: 190, tufts: 26, grass: 34, smallest: 0.0035, triangles: 330_000 },
]

export class Quality {
  private sum = 0
  private n = 0
  private good = 0
  private warmup = 2
  private ceiling: number
  private auto = true
  private readonly start: number
  /** top is the best level auto may reach: phones stop at medium. */
  constructor(public index: number, private top = LEVELS.length - 1) {
    this.start = index
    this.ceiling = top
  }

  /** Fix a level by name, or go back to following frame time. */
  set(name: 'auto' | Level['name']) {
    this.auto = name === 'auto'
    this.index = this.auto ? this.start : LEVELS.findIndex((l) => l.name === name)
    this.ceiling = this.top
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
