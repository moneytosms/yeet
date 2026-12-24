import { MODES, TICK_RATE } from '../constants.ts'
import { damage } from '../combat.ts'
import { random } from '../rng.ts'
import type { World } from '../sim.ts'
import type { ModeRules } from './index.ts'

const STAGES = 5
/** One life each makes for short matches, so the circle has to hurry. */
const STAGE_TICKS = 20 * TICK_RATE
/** Radius once the last stage closes, in metres. */
const FINAL_RADIUS = 10
/** Damage a second outside the circle, per stage reached. */
const HURT_PER_STAGE = 2

export interface ZoneState {
  stage: number
  /** Tick the next stage starts. */
  nextAt: number
  /** Centre the circle closes on, picked from the seed. */
  target: { x: number; z: number }
  /** Most players alive at once this match. Two are needed for an early finish. */
  peak: number
}

function circle(w: World) {
  const s = w.modeState.zone!, k = s.stage / STAGES
  return { x: s.target.x * k, z: s.target.z * k, radius: w.map.radius + (FINAL_RADIUS - w.map.radius) * k }
}

/** A random point people can stand and fight on, from the seed: dry, not in lava, not a cliff. */
function pickTarget(w: World): { x: number; z: number } {
  const reach = w.map.radius - FINAL_RADIUS
  for (let n = 0; n < 200; n++) {
    const a = random(w) * Math.PI * 2, d = Math.sqrt(random(w)) * reach
    const x = Math.cos(a) * d, z = Math.sin(a) * d
    const h = w.map.heightAt(x, z), slope = Math.max(Math.abs(w.map.heightAt(x + 2, z) - h), Math.abs(w.map.heightAt(x, z + 2) - h)) / 2
    if (h > w.map.waterY && slope < 1 && !w.map.lava.some(l => Math.hypot(l.pos.x - x, l.pos.z - z) < l.radius + FINAL_RADIUS / 2)) return { x, z }
  }
  return { x: 0, z: 0 }
}

const alive = (w: World) => w.players.filter(p => p.alive)

export const zone: ModeRules = {
  respawns: false,
  start(w) {
    w.modeState.zone = { stage: 0, nextAt: w.tick + STAGE_TICKS, target: pickTarget(w), peak: 0 }
    w.objective = { zone: circle(w) }
  },
  tick(w, ev) {
    const s = w.modeState.zone!
    if (s.stage < STAGES && w.tick >= s.nextAt) {
      s.stage++
      s.nextAt += STAGE_TICKS
      ev.push({ t: 'objective', text: `Zone closing, stage ${s.stage} of ${STAGES}`, team: 0 })
    }
    s.peak = Math.max(s.peak, alive(w).length)
    const c = circle(w)
    w.objective = { zone: c }
    if (w.tick % TICK_RATE === 0) {
      for (const p of alive(w)) {
        if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) > c.radius) damage(w, ev, p, null, HURT_PER_STAGE * s.stage, 'zone')
      }
    }
  },
  onKill(_w, killer) { if (killer) killer.score++ },
  // Joiners can spawn until the first stage closes in.
  joinable: w => w.modeState.zone!.stage === 0,
  finished: w => w.modeState.zone!.peak > 1 && alive(w).length <= MODES.zone.target,
  winner(w) {
    const left = alive(w)
    return left.length === 1 ? { player: left[0].id } : null
  },
}
